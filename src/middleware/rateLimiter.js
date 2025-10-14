const requestCounts = new Map();

const rateLimiter = (req, res, next) => {
  const identifier = req.ip || 'unknown';
  const now = Date.now();
  const windowMs = 60 * 60 * 1000; // 1 hour
  const maxRequests = parseInt(process.env.MAX_REQUESTS_PER_HOUR || '100');

  if (!requestCounts.has(identifier)) {
    requestCounts.set(identifier, []);
  }

  const timestamps = requestCounts.get(identifier).filter(time => now - time < windowMs);
  
  if (timestamps.length >= maxRequests) {
    return res.status(429).json({
      error: 'Rate limit exceeded',
      message: `Max ${maxRequests} requests per hour`
    });
  }

  timestamps.push(now);
  requestCounts.set(identifier, timestamps);
  
  next();
};

module.exports = rateLimiter;