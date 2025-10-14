require('dotenv').config();
const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));

// Health check
app.get('/health', (req, res) => {
  res.json({ 
    status: 'healthy', 
    timestamp: new Date().toISOString(),
    api_configured: !!process.env.YOU_API_KEY
  });
});

// Routes
const researchRoutes = require('./routes/research');
const cacheRoutes = require('./routes/cache');

app.use('/api/research', researchRoutes);
app.use('/api/cache', cacheRoutes);

// Error handling
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ 
    error: 'Internal server error', 
    message: err.message 
  });
});

// Start server
app.listen(PORT, () => {
  console.log(`🚀 Server running on http://localhost:${PORT}`);
  console.log(`📊 Environment: ${process.env.NODE_ENV}`);
  console.log(`🔑 API Key: ${process.env.YOU_API_KEY ? '✓ Configured' : '✗ Missing'}`);
});

module.exports = app;