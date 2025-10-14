const express = require('express');
const router = express.Router();
const axios = require('axios');
const CacheService = require('../services/cacheService');
const rateLimiter = require('../middleware/rateLimiter');

const YOU_API_KEY = process.env.YOU_API_KEY;
const YOU_SEARCH_URL = process.env.YOU_SEARCH_URL;
const YOU_RESEARCH_URL = process.env.YOU_RESEARCH_URL;

// Apply rate limiting
router.use(rateLimiter);

// ========================================
// HELPER FUNCTIONS
// ========================================

async function findCompanyProfile(companyName) {
  console.log(`🔍 Searching profile for ${companyName}...`);
  
  const response = await axios.get(YOU_SEARCH_URL, {
    params: {
      query: `${companyName} company profile headquarters revenue`,
      count: 5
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

async function detectTechStack(companyName) {
  console.log(`🔧 Detecting tech stack for ${companyName}...`);
  
  const queries = [
    `${companyName} ERP system`,
    `site:linkedin.com "${companyName}" ERP`,
    `site:indeed.com "${companyName}" ERP software`
  ];

  const searchPromises = queries.map(query => 
    axios.get(YOU_SEARCH_URL, {
      params: { query, count: 5 },
      headers: { 'X-API-Key': YOU_API_KEY }
    }).catch(() => ({ data: { hits: [] } }))
  );

  const results = await Promise.all(searchPromises);
  
  const erpSystems = [
    'Dynamics 365', 'Business Central', 'Dynamics',
    'SAP', 'Oracle', 'NetSuite', 'Sage', 'QuickBooks'
  ];
  
  const erpMentions = {};
  const indicators = [];

  results.forEach(response => {
    const hits = response.data.hits || [];
    hits.forEach(hit => {
      const content = `${hit.title} ${hit.description}`.toLowerCase();
      
      erpSystems.forEach(erp => {
        if (content.includes(erp.toLowerCase())) {
          erpMentions[erp] = (erpMentions[erp] || 0) + 1;
          
          indicators.push({
            source: hit.url.includes('linkedin') ? 'LinkedIn' : 
                   hit.url.includes('indeed') ? 'Job Posting' : 'Web',
            text: hit.description?.substring(0, 150) + '...',
            confidence: hit.url.includes('linkedin') || hit.url.includes('indeed') ? 'High' : 'Medium',
            url: hit.url
          });
        }
      });
    });
  });

  const sortedMentions = Object.entries(erpMentions).sort(([,a], [,b]) => b - a);
  const likelyERP = sortedMentions[0]?.[0] || 'Unknown';

  return {
    erp: likelyERP,
    indicators: indicators.slice(0, 5),
    confidence_score: erpMentions[likelyERP] || 0
  };
}

async function findRecentNews(companyName) {
  console.log(`📰 Finding news for ${companyName}...`);
  
  const response = await axios.get(YOU_SEARCH_URL, {
    params: {
      query: `${companyName} news`,
      count: 5,
      freshness: 'month'
    },
    headers: { 'X-API-Key': YOU_API_KEY }
  }).catch(() => ({ data: { hits: [] } }));

  const hits = response.data.hits || [];
  
  return hits.map(hit => ({
    headline: hit.title,
    date: hit.page_age || 'Recent',
    source: new URL(hit.url).hostname,
    url: hit.url
  }));
}

async function findGrowthSignals(companyName) {
  console.log(`📈 Finding growth signals for ${companyName}...`);
  
  const queries = [
    `${companyName} hiring expansion`,
    `${companyName} funding growth`
  ];

  const searchPromises = queries.map(query =>
    axios.get(YOU_SEARCH_URL, {
      params: { query, count: 3 },
      headers: { 'X-API-Key': YOU_API_KEY }
    }).catch(() => ({ data: { hits: [] } }))
  );

  const results = await Promise.all(searchPromises);
  const signals = [];
  
  results.forEach(response => {
    response.data.hits?.forEach(hit => {
      signals.push(`${hit.title} (${hit.page_age || 'Recent'})`);
    });
  });

  return signals.slice(0, 8);
}

async function findPainPoints(companyName, industry) {
  console.log(`💢 Finding pain points for ${companyName}...`);
  
  const response = await axios.get(YOU_SEARCH_URL, {
    params: {
      query: `"${companyName}" challenges OR problems`,
      count: 5
    },
    headers: { 'X-API-Key': YOU_API_KEY }
  }).catch(() => ({ data: { hits: [] } }));

  const painPoints = [];
  const painKeywords = ['difficult', 'slow', 'manual', 'outdated', 'limited'];
  
  response.data.hits?.forEach(hit => {
    const content = hit.description?.toLowerCase() || '';
    
    if (painKeywords.some(keyword => content.includes(keyword))) {
      painPoints.push({
        point: hit.description,
        source: new URL(hit.url).hostname,
        date: hit.page_age
      });
    }
  });

  return painPoints.slice(0, 5);
}

async function generateTalkingPoints(data) {
  console.log(`💡 Generating talking points...`);
  
  const context = `Company: ${data.companyName}
Industry: ${data.industry || 'Unknown'}
Current ERP: ${data.techStack.erp}
Recent News: ${data.news.map(n => n.headline).slice(0, 2).join('; ')}

Generate 4 specific talking points for selling Dynamics 365 Business Central to this company.`;

  try {
    const response = await axios.post(YOU_RESEARCH_URL, {
      query: context
    }, {
      headers: {
        'X-API-Key': YOU_API_KEY,
        'Content-Type': 'application/json'
      },
      timeout: 30000
    });

    const answer = response.data.answer || '';
    const points = answer
      .split('\n')
      .filter(line => line.trim().match(/^\d+\./) || line.trim().startsWith('-'))
      .map(line => line.replace(/^[-\d.]+\s*/, '').trim())
      .filter(point => point.length > 20);

    return points.length > 0 ? points : [
      `Currently using ${data.techStack.erp} - may benefit from BC's modern capabilities`,
      'Cloud-based solution reduces IT overhead and enables remote work',
      'Strong partner ecosystem for industry-specific customizations',
      'Seamless integration with Microsoft 365 and Power Platform'
    ];

  } catch (error) {
    console.error('Talking points generation failed:', error.message);
    return [
      `Currently using ${data.techStack.erp} - modernization opportunity`,
      'BC offers cloud flexibility and scalability',
      'Integration with Microsoft ecosystem',
      'Lower total cost of ownership'
    ];
  }
}

// ========================================
// API ENDPOINTS
// ========================================

// Main research endpoint
router.post('/company', async (req, res) => {
  const startTime = Date.now();
  const { companyName, industry } = req.body;

  if (!companyName) {
    return res.status(400).json({ error: 'Company name is required' });
  }

  try {
    console.log(`\n${'='.repeat(50)}`);
    console.log(`Starting research for: ${companyName}`);
    console.log(`${'='.repeat(50)}\n`);

    // Check cache
    const cached = await CacheService.get(companyName);
    if (cached) {
      console.log(`✅ Returning cached results`);
      return res.json({ ...cached, cached: true });
    }

    // Run research in parallel
    const [profile, techStack, news, growthSignals, painPoints] = await Promise.all([
      findCompanyProfile(companyName),
      detectTechStack(companyName),
      findRecentNews(companyName),
      findGrowthSignals(companyName),
      findPainPoints(companyName, industry)
    ]);

    // Generate talking points
    const talkingPoints = await generateTalkingPoints({
      companyName,
      industry,
      techStack,
      news,
      painPoints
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

    // Cache results
    await CacheService.set(companyName, research);

    console.log(`\n✅ Research complete in ${Date.now() - startTime}ms\n`);
    
    res.json(research);

  } catch (error) {
    console.error(`❌ Research failed:`, error.message);
    res.status(500).json({
      error: 'Research failed',
      message: error.message,
      company: companyName
    });
  }
});

// Quick tech stack check
router.post('/quick-check', async (req, res) => {
  const { companyName } = req.body;

  if (!companyName) {
    return res.status(400).json({ error: 'Company name required' });
  }

  try {
    const techStack = await detectTechStack(companyName);
    res.json({
      company: companyName,
      erp: techStack.erp,
      confidence: techStack.confidence_score
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;