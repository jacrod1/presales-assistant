const express = require('express');
const router = express.Router();
const CacheService = require('../services/cacheService');

// Get cache stats
router.get('/stats', async (req, res) => {
  try {
    const stats = await CacheService.stats();
    res.json(stats);
  } catch (error) {
    res.status(500).json({ error: 'Failed to get stats' });
  }
});

// Get cached research
router.get('/:company', async (req, res) => {
  try {
    const cached = await CacheService.get(req.params.company);
    
    if (!cached) {
      return res.status(404).json({ 
        error: 'No cached research found',
        company: req.params.company
      });
    }
    
    res.json(cached);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;