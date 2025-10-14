const fs = require('fs');
const path = require('path');

const CACHE_DIR = path.join(__dirname, '../../cache');
const CACHE_TTL_DAYS = parseInt(process.env.CACHE_TTL_DAYS || '7');

// Ensure cache directory exists
if (!fs.existsSync(CACHE_DIR)) {
  fs.mkdirSync(CACHE_DIR, { recursive: true });
}

class CacheService {
  static getCacheKey(companyName) {
    return companyName.toLowerCase().replace(/[^a-z0-9]/g, '_');
  }

  static getCachePath(key) {
    return path.join(CACHE_DIR, `${key}.json`);
  }

  static async get(companyName) {
    if (process.env.ENABLE_CACHE !== 'true') return null;

    const key = this.getCacheKey(companyName);
    const cachePath = this.getCachePath(key);

    if (!fs.existsSync(cachePath)) return null;

    const data = JSON.parse(fs.readFileSync(cachePath, 'utf8'));
    const cacheAge = Date.now() - new Date(data.timestamp).getTime();
    const maxAge = CACHE_TTL_DAYS * 24 * 60 * 60 * 1000;

    if (cacheAge > maxAge) {
      fs.unlinkSync(cachePath);
      return null;
    }

    console.log(`✅ Cache hit for ${companyName}`);
    return { research: data.research, timestamp: data.timestamp, key};
  }

  static async set(companyName, research) {
    if (process.env.ENABLE_CACHE !== 'true') return;

    const key = this.getCacheKey(companyName);
    const cachePath = this.getCachePath(key);

    const data = {
      company: companyName,
      timestamp: new Date().toISOString(),
      research
    };

    fs.writeFileSync(cachePath, JSON.stringify(data, null, 2));
    console.log(`💾 Cached research for ${companyName}`);
  }

  static async stats() {
    const files = fs.readdirSync(CACHE_DIR).filter(f => f.endsWith('.json'));
    return {
      total_cached: files.length,
      cache_enabled: process.env.ENABLE_CACHE === 'true'
    };
  }

  static async delete(companyOrKey){
    const key = this.getCacheKey(companyOrKey);
    const p = this.getCachePath(key);
    if (fs.existsSync(p)) fs.unlinkSync(p);
  }
  
  static async clearAll() {
    const files = fs.readdirSync(CACHE_DIR).filter(f => f.endsWith('.json'));
    files.forEach(f => fs.unlinkSync(path.join(CACHE_DIR, f)));
    return files.length;
  }
}

module.exports = CacheService;