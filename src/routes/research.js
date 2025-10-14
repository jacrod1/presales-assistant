// routes/research.js
const express = require('express');
const axios = require('axios');
const router = express.Router();

const CacheService = require('../services/cacheService');
const logger = require('../utils/logger');
const rateLimiter = require('../middleware/rateLimiter');

// ---- ENV ----
const YOU_API_KEY = process.env.YOU_API_KEY; // same key for Search + Agents
const YOU_AGENTS_URL = process.env.YOU_AGENTS_URL; // Advanced Agen
const YOU_LEGACY_SEARCH_URL = process.env.YOU_SEARCH_URL;   // legacy

const ENABLE_DEEP_RESEARCH = process.env.ENABLE_DEEP_RESEARCH !== 'false'; // keep enabled by default

// Safety checks
if (!YOU_API_KEY) {
  logger.warn('YOU_API_KEY is not set — live searches/agents will fallback.');
}

router.use(rateLimiter);

// -----------------------------
// Helpers: You.com Search (simple POST)
// -----------------------------

// --- tiny util to safely parse JSON from agent output ---
function safeJsonParse(str, fallback = null) {
  try { return JSON.parse(str); } catch { return fallback; }
}

function normalizeYouResults(res) {
  // Support all shapes we've seen
  const web =
    res?.results?.web ||
    res?.web ||
    res?.hits ||
    [];

  const news =
    res?.results?.news ||
    res?.news ||
    [];

  return { web, news };
}

function host(u) {
  try { return new URL(u).hostname; } catch { return ''; }
}

function textOf(item) {
  return item?.snippet || item?.description || item?.title || '';
}

// -----------------------------
// youSearch
// -----------------------------

async function youSearch(query, opts = {}) {
  const { count = 8, freshness= 'week', country='US'} = opts;
  try {
    const { data } = await axios.get(YOU_LEGACY_SEARCH_URL, {
      params: {query, count },
        headers: {
          'x-api-key': YOU_API_KEY,
          'Content-Type': 'application/json'
        },
        timeout: 15000,
        validateStatus: s => s < 500
      }
    );
    if (data) return data;
  } catch (e) {
    if (e?.response?.status && e.response.status !== 403) {
      console.error('[youSearch:legacy] failed', e.response.status);
    }
  }
}

// -----------------------------
// Section builders - profileCompany
// -----------------------------
async function profileCompany(companyName) {
  const q = `${companyName} company profile about`;
  const res = await youSearch(q, { count: 5 });

  //Debug
  console.log(`[DEBUG] profileCompany(${companyName}) raw:`, JSON.stringify(res, null, 2));

  const { web, news } = normalizeYouResults(res);
  const best = news?.[0] || web?.[0] || null;

  return {
    name: companyName,
    domain: best?.url ? new URL(best.url).hostname : undefined,
    snippet: best?.snippet || best?.title || ''
  };
}

// -----------------------------
// Section builders - getCompanyNews
// -----------------------------
async function getCompanyNews(companyName) {
  const q = ` give me the most recent press releases for ${companyName}`;
  const res = await youSearch(q, { count: 8, freshness: 'month' });

  //Debug
  console.log(`[DEBUG] getCompanyNews(${companyName}) raw:`, JSON.stringify(res, null, 2));
  
  const { web, news } = normalizeYouResults(res);
  const items = (news?.length ? news: web).slice(0,8);

  return items.map(x => ({
    headline: x.title || x.headline || x.snippet || '',
    url: x.url,
    source: x.source || (x.url ? new URL(x.url).hostname : ''),
    date: x.page_age || undefined
  }));
}

// -----------------------------
// Section builders - detectTechStack
// -----------------------------
async function detectTechStack(companyName) {
  // heuristic indicators from search snippets
  const q = `what ERP system is ${companyName} using?  check job postings, forums, and press releases.`;
  const res = await youSearch(q, { count: 50 });

  //Debug
  console.log(`[DEBUG] detectTechStack(${companyName}) raw:`, JSON.stringify(res, null, 2));

  const { web } = normalizeYouResults(res);

  const CANDIDATES = [
    'Dynamics 365 Business Central',
    'Dynamics 365 Finance',
    'Dynamics 365',
    'Business Central',
    'Microsoft Dynamics',
    'SAP',
    'Oracle',
    'NetSuite',
    'Sage',
    'QuickBooks',
    'Infor',
    'Epicor'
  ];

  const counts = {};
  const indicators = [];

  const confFromUrl = (u) => {
    const h = host(u);
    if (/(linkedin|indeed|workday|greenhouse|lever)\./i.test(h)) return 'High';
    if (/(news|prweb|bloomberg|yahoo|reuters|wsj|ft)\./i.test(h)) return 'Medium';
    return 'Low';
  };

  web.forEach (w => {
    const title = w?.title || '';
    const body = textOf(w);
    const blob = `${title} ${body}`.toLowerCase();

    CANDIDATES.forEach(erp => {
      if (blob.includes(erp.toLowerCase())) {
        counts[erp] = (counts[erp] || 0) + 1;
        indicators.push({
          sorce: host(w.url) || 'web',
          text: body || title,
          url: w.url,
          erp,
          confidence: confFromUrl(w.url)
        });
      }
    });
  });

  const sorted = Object.entries(counts).sort((a,b) => b[1] - a[1]);
  let erp = sorted[0]?.[0] || 'Unknown';

  if (erp === 'Microsoft Dynamics') erp = 'Dynamics 365 (unspecified)';
  if (erp === 'Business Central') erp = 'Dynamics 365 Business Central';

  const topIndicators = indicators
    .filter(i => i.erp === erp)
    .slice(0, 6);

    return {
      erp,
      stack: [],
      indicators: topIndicators,
      confidence_score: counts[erp] || 0,
      all_mentions: counts
    };
}

// -----------------------------
// Section builders - findGrowthSignals
// -----------------------------
async function findGrowthSignals(companyName) {
  const q = `is ${companyName} growing?  check press releases and job postings and other things that might give me recent and accurate info`;
  const res = await youSearch(q, { count: 8 });

  //Debug
  console.log(`[DEBUG] findGrowthSignals(${companyName}) raw:`, JSON.stringify(res, null, 2));

  const { web, news } = normalizeYouResults(res);
  const items = (web?.length ? web : news).slice(0, 8);

  return items
    .map(w => {
      const src = host(w.url);
      const url = w?.url
      const title = w?.title || textOf(w) || 'Job/Expansion';
      const date = w?.page_age ? ` (${w.page_age})` : '';
    return { title, url, src, date };
  })
  .filter(Boolean)
  .slice(0,8);
}

// -----------------------------
// Section builders - extractPainPoints
// -----------------------------
async function extractPainPoints(companyName) {
  const q = `${companyName} issues challenges problems complaints forum`;
  const res = await youSearch(q, { count: 8, freshness: 'year' });

  //Debug
  console.log(`[DEBUG] extractPainPoints(${companyName}) raw:`, JSON.stringify(res, null, 2));

  const { web, news } = normalizeYouResults(res);
  const items = (web?.length ? web : news).slice(0, 8);

  const painKeywords = ['difficult', 'slow', 'manual', 'outdate', 'limited', 'issue', 'problem', 'challenge', 'complaint', 'support'];

  return items.map(w => {
    const txt = textOf(w);
    return {
      point: (txt || w?.title || '').slice(0, 220),
      url: w.url,
      source: host(w.url),
      date: w?.page_age
    };
  }).filter(p => {
    const t = (p.point || '').toLowerCase();
    return painKeywords.some(k => t.includes(k));
  }).slice(0, 6);
}

// -----------------------------
// Talking Points
// -----------------------------
function localTalkingPointsFallback(data) {
  const company = data.companyName;
  const erp = data?.techStack?.erp || 'their current system';
  const signal = (data.growthSignals || [])[0];
  const pain = (data.painPoints || []).map(p => p.point).find(Boolean);
  const news = (data.news || []).slice(0, 2).map(n => n.headline).filter(Boolean);
  return [
    `${company}: migrate from ${erp} to Business Central to unify finance + ops and standardize processes (faster close, fewer reconciliations).`,
    signal ? `Recent activity (“${signal}”) hints at scale/hiring — BC’s approvals & workflows keep throughput high without extra headcount.`
           : `As you scale, BC’s approvals & workflows reduce swivel-chair work and control risk.`,
    pain   ? `We’ve seen similar pain (“${pain}”). BC centralizes master data and automates handoffs across sales, purchasing, inventory, and finance.`
           : `BC removes swivel-chair work by centralizing master data and automating handoffs across sales, purchasing, inventory, and finance.`,
    news.length ? `Given: ${news.join('; ')}. Phase rollout: Finance first (30–60 days), then Inventory/Projects — incremental value, low disruption.`
                : `Phase rollout: Finance first (30–60 days), then Inventory/Projects — incremental value, low disruption.`
  ];
}

// -----------------------------
// Talking Points
// -----------------------------
async function generateTalkingPoints(data) {
  const input = `
You are a sales strategist preparing for a discovery call.

Company: ${data.companyName}
Current ERP: ${data?.techStack?.erp || 'Unknown'}
Recent News: ${(data.news || []).map(n => n.headline).slice(0,5).join('; ')}
Growth Signals: ${(data.growthSignals || []).slice(0,5).join('; ')}
Pain Points: ${(data.painPoints || []).map(p => p.point).slice(0,5).join('; ')}

Task: Generate exactly 4-5 specific, actionable talking points to sell Dynamics 365 Business Central.
Constraints:
- Reference the company context above.
- Tie each point to a business outcome (not features).
- Tone: conversational.
- Output strictly as a numbered list (1. … 2. …).
`.trim();

try {
  const { data: resp } = await axios.post(
    YOU_AGENTS_URL,
    { agent: 'advanced', input },
      {
        headers: {
          'Authorization': `Bearer ${YOU_API_KEY}`,
          'Content-Type': 'application/json'
        },
        timeout: 100000
      }
  );

  if (!resp || !resp.output) {
    throw new Error('No output field in response from You.com Agents API');
  }

  const answer = resp.output.toString();

  const points = answer
    .split('\n')
    .map(l => l.trim())
    .filter(l => /^\d+\./.test(l))
    .map(l => l.replace(/^\d+\.\s*/, ''))
    .filter(Boolean);

  if (!points.length) {
    throw new Error('Agent response did not contain numbered talking points');
  }

  return points;
} catch (err) {
  logger.error('[Talking Points][Advanced Agent] failed:', {
    status: err?.response?.status,
    message: err.message,
    response: err?.response?.data || null
  });
  console.error('[Talking Points] generation failed:', err.message);

  return [];
}
}
// -----------------------------
// Deep-Dive (live crawl synthesis, no research API)
// -----------------------------
router.post('/deep-dive', async (req, res) => {
  if (!ENABLE_DEEP_RESEARCH) return res.status(501).json({ error: 'Deep research disabled.' });
  try {
    const { companyName } = req.body;
    if (!companyName) return res.status(400).json({ error: 'companyName is required' });

    const [profile, techStack, news, growthSignals, painPoints] = await Promise.all([
      profileCompany(companyName),
      detectTechStack(companyName),
      getCompanyNews(companyName),
      findGrowthSignals(companyName),
      extractPainPoints(companyName)
    ]);

    const summary = [];
    if (profile?.name || profile?.domain) {
      summary.push(`Company profile: ${profile?.name || companyName}${profile?.domain ? ` (${profile.domain})` : ''}.`);
    }
    if (techStack?.erp || (techStack?.stack && techStack.stack.length)) {
      summary.push(
        `Technology: ERP=${techStack?.erp || 'Unknown'}${techStack?.stack?.length ? `; Notables: ${techStack.stack.slice(0,6).join(', ')}` : ''}.`
      );
    }
    if (growthSignals?.length) {
      summary.push(`Growth signals (${growthSignals.length}): ${growthSignals.slice(0,5).join(' • ')}.`);
    }
    if (painPoints?.length) {
      const ptxt = painPoints.map(p => p.point || p).filter(Boolean).slice(0,5).join(' • ');
      if (ptxt) summary.push(`Potential pain points: ${ptxt}.`);
    }
    if (news?.length) {
      const top = news.slice(0,3).map(n => n.headline).filter(Boolean);
      if (top.length) summary.push(`Recent news: ${top.join(' | ')}`);
    }

    const citations = [];
    (news || []).forEach(n => citations.push({ title: n.headline || n.title, url: n.url }));
    (techStack?.indicators || []).forEach(i => citations.push({ title: i.text || i.source, url: i.url }));

    const deepDive = {
      ai_analysis: summary.join('\n'),
      sources: citations.filter(s => s?.url).slice(0, 40),
      detailed_sources: citations.filter(s => s?.url).slice(0, 40)
    };

    res.json(deepDive);
  } catch (e) {
    logger.error('Deep dive failed:', e);
    res.status(500).json({ error: 'Deep dive failed', message: e?.message });
  }
});

// -----------------------------
// Main research orchestrator
// -----------------------------
router.post('/company', async (req, res) => {
  const { companyName } = req.body;
  if (!companyName) return res.status(400).json({ error: 'companyName is required' });

  try {
    // Try cache
    const cached = await CacheService.get(companyName); // {research,timestamp}
    if (cached?.research) {
      logger.info(`Served cached research for ${companyName}`);
      const ageMs = Date.now() - new Date(cached.timestamp).getTime();
      return res.json({
        ...cached.research,
        metadata: { ...(cached.research.metadata || {}), cached: true, cache_timestamp: cached.timestamp, cache_age_ms: ageMs }
      });
    }

    // Live crawl
    const [profile, techStack, news, growthSignals, painPoints] = await Promise.all([
      profileCompany(companyName),
      detectTechStack(companyName),
      getCompanyNews(companyName),
      findGrowthSignals(companyName),
      extractPainPoints(companyName)
    ]);

    const talkingPoints = await generateTalkingPoints({
      companyName,
      industry: profile?.industry,
      techStack,
      news,
      growthSignals,
      painPoints
    });

    const research = {
      company: profile,
      currentTech: techStack,
      news,
      growthSignals,
      painPoints,
      talkingPoints,
      metadata: { cached: false, generated_at: new Date().toISOString() }
    };

    // Cache only when we have talking points
    if (talkingPoints?.length) {
      await CacheService.set(companyName, research);
    } else {
      logger.warn(`Skipped cache write for ${companyName} (no talking points)`);
    }

    res.json(research);
  } catch (e) {
    logger.error('[research/company] failed:', e);
    res.status(500).json({ error: 'Research failed', message: e?.message });
  }
});

// -----------------------------
// Cache controls
// -----------------------------
router.delete('/cache', async (req, res) => {
  const { key } = req.query;
  if (!key) return res.status(400).json({ error: 'key is required' });
  try {
    await CacheService.delete(key);
    res.json({ ok: true, cleared: key });
  } catch (e) {
    logger.error('Cache delete failed', e);
    res.status(500).json({ error: e.message });
  }
});

router.delete('/cache/all', async (_req, res) => {
  try {
    const count = await CacheService.clearAll();
    res.json({ ok: true, cleared_files: count });
  } catch (e) {
    logger.error('Cache clearAll failed', e);
    res.status(500).json({ error: e.message });
  }
});

router.get('/cache/stats', async (_req, res) => {
  const s = await CacheService.stats();
  res.json(s);
});

module.exports = router;
