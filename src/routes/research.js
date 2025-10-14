// src/routes/research.js
const express = require('express');
const router = express.Router();
const axios = require('axios');
const CacheService = require('../services/cacheService');
const logger = require('../utils/logger');
const rateLimiter = require('../middleware/rateLimiter');

const YOU_API_KEY = process.env.YOU_API_KEY;
const YOU_SEARCH_URL = process.env.YOU_SEARCH_URL;
const YOU_RESEARCH_URL = process.env.YOU_RESEARCH_URL;

// Apply rate limiting to all research routes
router.use(rateLimiter);

// Main research endpoint
router.post('/company', async (req, res) => {
  const startTime = Date.now();
  const { companyName, industry, currentERP, competitors, executives } = req.body;

  if (!companyName) {
    return res.status(400).json({ 
      error: 'Company name is required' 
    });
  }

  try {
    // Check cache first
    const cached = await CacheService.get(companyName);
    if (cached) {
      logger.info(`Served cached research for ${companyName}`);
      return res.json({
        ...cached,
        cached: true,
        cache_age: cached.timestamp
      });
    }

    logger.info(`Starting research for ${companyName}`);

    // Run research modules in parallel
    const [
      profile,
      techStack,
      news,
      growthSignals,
      painPoints
    ] = await Promise.all([
      findCompanyProfile(companyName),
      detectTechStack(companyName, currentERP),
      findRecentNews(companyName),
      findGrowthSignals(companyName),
      findPainPoints(companyName, industry)
    ]);

    // Generate talking points based on findings
    const talkingPoints = await generateTalkingPoints({
      companyName,
      profile,
      techStack,
      news,
      growthSignals,
      painPoints,
      industry
    });

    const research = {
      company: profile,
      currentTech: techStack,
      recentNews: news,
      growthSignals,
      painPoints,
      talkingPoints,
      metadata: {
        researched_at: new Date().toISOString(),
        research_time_ms: Date.now() - startTime,
        cached: false
      }
    };

    // Cache the results
    await CacheService.set(companyName, research);

    logger.info(`Completed research for ${companyName} in ${Date.now() - startTime}ms`);
    
    res.json(research);

  } catch (error) {
    logger.error(`Research failed for ${companyName}:`, error);
    res.status(500).json({
      error: 'Research failed',
      message: error.message,
      company: companyName
    });
  }
});

// Quick tech stack check endpoint (faster, cheaper)
router.post('/quick-check', async (req, res) => {
  const { companyName } = req.body;

  if (!companyName) {
    return res.status(400).json({ error: 'Company name is required' });
  }

  try {
    const techStack = await detectTechStack(companyName);
    res.json({
      company: companyName,
      erp: techStack.erp,
      confidence: techStack.confidence_score,
      top_indicator: techStack.indicators[0]
    });
  } catch (error) {
    logger.error(`Quick check failed for ${companyName}:`, error);
    res.status(500).json({ error: 'Quick check failed', message: error.message });
  }
});

// Batch research endpoint (process multiple companies)
router.post('/batch', async (req, res) => {
  const { companies } = req.body;

  if (!Array.isArray(companies) || companies.length === 0) {
    return res.status(400).json({ 
      error: 'Companies array is required' 
    });
  }

  if (companies.length > 10) {
    return res.status(400).json({ 
      error: 'Maximum 10 companies per batch request' 
    });
  }

  try {
    logger.info(`Starting batch research for ${companies.length} companies`);

    const results = await Promise.allSettled(
      companies.map(async (company) => {
        try {
          // Check cache first
          const cached = await CacheService.get(company.name);
          if (cached) {
            return { company: company.name, ...cached, cached: true };
          }

          // Do minimal research for batch
          const [techStack, news] = await Promise.all([
            detectTechStack(company.name),
            findRecentNews(company.name)
          ]);

          const result = {
            company: company.name,
            currentTech: techStack,
            recentNews: news.slice(0, 3),
            cached: false
          };

          // Cache for future
          await CacheService.set(company.name, result);
          
          return result;
        } catch (error) {
          return { 
            company: company.name, 
            error: error.message 
          };
        }
      })
    );

    const processed = results.map(result => 
      result.status === 'fulfilled' ? result.value : result.reason
    );

    res.json({
      total: companies.length,
      successful: processed.filter(r => !r.error).length,
      failed: processed.filter(r => r.error).length,
      results: processed
    });

  } catch (error) {
    logger.error('Batch research failed:', error);
    res.status(500).json({ error: 'Batch research failed', message: error.message });
  }
});

// Deep dive research (uses expensive Research API + livecrawl)
router.post('/deep-dive', async (req, res) => {
  const { companyName, industry } = req.body;

  if (!companyName) {
    return res.status(400).json({ error: 'Company name is required' });
  }

  try {
    logger.info(`Starting deep dive research for ${companyName}`);

    // Use You.com Research API for comprehensive analysis
    const researchQuery = `
      Provide a comprehensive analysis of ${companyName}:
      1. Current technology stack and ERP system
      2. Recent business developments and growth signals
      3. Key pain points and challenges
      4. Decision maker backgrounds
      5. Competitive positioning in ${industry || 'their industry'}
      6. Digital transformation readiness
      
      Include specific citations and dates where possible.
    `;

    const researchResponse = await axios.post(YOU_RESEARCH_URL, {
      query: researchQuery
    }, {
      headers: {
        'X-API-Key': YOU_API_KEY,
        'Content-Type': 'application/json'
      }
    });

    // Also get detailed web results with livecrawl
    const detailedSearch = await axios.get(YOU_SEARCH_URL, {
      params: {
        query: `${companyName} company profile technology ERP`,
        count: 10,
        livecrawl: 'always'
      },
      headers: {
        'X-API-Key': YOU_API_KEY
      }
    });

    const deepDive = {
      company: companyName,
      ai_analysis: researchResponse.data.answer,
      sources: researchResponse.data.search_results,
      detailed_sources: detailedSearch.data.hits,
      metadata: {
        research_depth: 'deep',
        researched_at: new Date().toISOString()
      }
    };

    res.json(deepDive);

  } catch (error) {
    logger.error(`Deep dive failed for ${companyName}:`, error);
    res.status(500).json({ 
      error: 'Deep dive research failed', 
      message: error.message 
    });
  }
});

// Export research report
router.post('/export', async (req, res) => {
  const { companyName, format = 'json' } = req.body;

  if (!companyName) {
    return res.status(400).json({ error: 'Company name is required' });
  }

  try {
    const research = await CacheService.get(companyName);
    
    if (!research) {
      return res.status(404).json({ 
        error: 'No research found for this company',
        suggestion: 'Run research first using POST /api/research/company'
      });
    }

    if (format === 'json') {
      res.json(research);
    } else if (format === 'pdf') {
      // TODO: Implement PDF generation
      res.status(501).json({ 
        error: 'PDF export not yet implemented',
        available_formats: ['json']
      });
    } else {
      res.status(400).json({ 
        error: 'Invalid format',
        available_formats: ['json', 'pdf']
      });
    }

  } catch (error) {
    logger.error(`Export failed for ${companyName}:`, error);
    res.status(500).json({ error: 'Export failed', message: error.message });
  }
});

// Research helper functions (from previous implementation)
async function findCompanyProfile(companyName) {
  const response = await axios.get(YOU_SEARCH_URL, {
    params: {
      query: `${companyName} company profile headquarters revenue employees`,
      count: 5,
      safesearch: 'moderate'
    },
    headers: { 'X-API-Key': YOU_API_KEY }
  });

  const hits = response.data.hits || [];
  
  return {
    name: companyName,
    sources: hits.slice(0, 3).map(hit => ({
      title: hit.title,
      url: hit.url,
      snippet: hit.description
    }))
  };
}

async function detectTechStack(companyName, hintERP = null) {
  const queries = [
    `${companyName} ERP system`,
    `site:linkedin.com "${companyName}" ERP`,
    `site:indeed.com "${companyName}" ERP job`
  ];

  const searchPromises = queries.map(query => 
    axios.get(YOU_SEARCH_URL, {
      params: { query, count: 5 },
      headers: { 'X-API-Key': YOU_API_KEY }
    }).catch(err => ({ data: { hits: [] } }))
  );

  const results = await Promise.all(searchPromises);
  const erpMentions = {};
  const indicators = [];

  const erpSystems = [
    'Dynamics 365', 'Dynamics', 'Business Central', 'NAV',
    'SAP', 'Oracle', 'NetSuite', 'Sage', 'QuickBooks',
    'Infor', 'Epicor', 'Microsoft Dynamics'
  ];

  results.forEach(response => {
    const hits = response.data.hits || [];
    hits.forEach(hit => {
      const content = `${hit.title} ${hit.description}`.toLowerCase();
      
      erpSystems.forEach(erp => {
        if (content.includes(erp.toLowerCase())) {
          erpMentions[erp] = (erpMentions[erp] || 0) + 1;
          
          indicators.push({
            source: hit.url.includes('linkedin') ? 'LinkedIn' : 
                   hit.url.includes('indeed') ? 'Job posting' : 'Web search',
            text: hit.description,
            confidence: hit.url.includes('linkedin') || hit.url.includes('indeed') ? 'High' : 'Medium',
            url: hit.url,
            erp: erp
          });
        }
      });
    });
  });

  const sortedMentions = Object.entries(erpMentions).sort(([,a], [,b]) => b - a);
  const likelyERP = sortedMentions[0]?.[0] || hintERP || 'Unknown';

  return {
    erp: likelyERP,
    indicators: indicators.filter(i => i.erp === likelyERP).slice(0, 5),
    confidence_score: erpMentions[likelyERP] || 0,
    all_mentions: erpMentions
  };
}

async function findRecentNews(companyName) {
  const response = await axios.get(YOU_SEARCH_URL, {
    params: {
      query: `${companyName} news`,
      count: 10,
      freshness: 'month'
    },
    headers: { 'X-API-Key': YOU_API_KEY }
  }).catch(err => ({ data: { hits: [] } }));

  const hits = response.data.hits || [];
  
  return hits.slice(0, 5).map(hit => ({
    headline: hit.title,
    date: hit.page_age || 'Recent',
    source: new URL(hit.url).hostname,
    url: hit.url,
    snippet: hit.description
  }));
}

async function findGrowthSignals(companyName) {
  const signals = [];
  
  const queries = [
    `${companyName} hiring OR jobs`,
    `${companyName} expansion OR growth OR funding`,
    `${companyName} acquisition OR merger`
  ];

  const searchPromises = queries.map(query =>
    axios.get(YOU_SEARCH_URL, {
      params: { query, count: 3, freshness: 'year' },
      headers: { 'X-API-Key': YOU_API_KEY }
    }).catch(err => ({ data: { hits: [] } }))
  );

  const results = await Promise.all(searchPromises);
  
  results.forEach(response => {
    response.data.hits?.forEach(hit => {
      signals.push(`${hit.title} (${hit.page_age || 'Recent'})`);
    });
  });

  return signals.slice(0, 10);
}

async function findPainPoints(companyName, industry) {
  const response = await axios.get(YOU_SEARCH_URL, {
    params: {
      query: `"${companyName}" challenges OR problems OR issues`,
      count: 5
    },
    headers: { 'X-API-Key': YOU_API_KEY }
  }).catch(err => ({ data: { hits: [] } }));

  const painPoints = [];
  
  response.data.hits?.forEach(hit => {
    const content = hit.description?.toLowerCase() || '';
    const painKeywords = ['difficult', 'slow', 'manual', 'outdated', 'limited', 'issue', 'problem', 'challenge'];
    
    if (painKeywords.some(keyword => content.includes(keyword))) {
      painPoints.push({
        point: hit.description,
        source: new URL(hit.url).hostname,
        date: hit.page_age,
        url: hit.url
      });
    }
  });

  return painPoints.slice(0, 5);
}

async function generateTalkingPoints(data) {
  const context = `
Company: ${data.companyName}
Industry: ${data.industry || 'Unknown'}
Current ERP: ${data.techStack.erp}
Recent News: ${data.news.map(n => n.headline).join('; ')}
Growth Signals: ${data.growthSignals.slice(0, 3).join('; ')}
Pain Points: ${data.painPoints.map(p => p.point).join('; ')}

Based on this research, generate 4-5 specific, actionable talking points for a sales call to sell Dynamics 365 Business Central. 
Each talking point should:
1. Reference specific information about this company
2. Connect their situation to BC's capabilities
3. Be conversational and natural
4. Focus on business value, not features

Format as a numbered list.
`;

  try {
    const response = await axios.post(YOU_RESEARCH_URL, {
      query: context
    }, {
      headers: {
        'X-API-Key': YOU_API_KEY,
        'Content-Type': 'application/json'
      }
    });

    const answer = response.data.answer || '';
    const points = answer
      .split('\n')
      .filter(line => line.trim().match(/^\d+\./) || line.trim().startsWith('-'))
      .map(line => line.replace(/^[-\d.]+\s*/, '').trim())
      .filter(point => point.length > 20);

    return points.length > 0 ? points : [
      `${data.companyName} is currently using ${data.techStack.erp}, which may have scaling limitations`,
      'Recent growth signals suggest they need more robust systems',
      'Business Central can address their multi-location needs',
      'Cloud-based solution reduces IT overhead'
    ];

  } catch (error) {
    logger.error('Talking points generation failed:', error);
    return [
      `${data.companyName} is currently using ${data.techStack.erp}`,
      'Recent news indicates growth opportunities',
      'Business Central offers modern cloud capabilities',
      'Strong partner ecosystem for implementation'
    ];
  }
}

module.exports = router;