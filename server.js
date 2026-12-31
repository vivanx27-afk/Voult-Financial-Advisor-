const express = require('express');
const fs = require('fs');
const path = require('path');

// Load .env locally when available (Node 21.7+)
const envPath = path.join(__dirname, '.env');
if (typeof process.loadEnvFile === 'function' && fs.existsSync(envPath)) {
  try {
    process.loadEnvFile(envPath);
  } catch {
    // Ignore malformed .env error here; missing vars surface clearly in API responses
  }
}

const app = express();
app.set('trust proxy', 1);
app.use(express.static(path.join(__dirname, 'public')));

app.all('/api/register', require('./api/register'));
app.all('/api/login', require('./api/login'));
app.all('/api/state', require('./api/state'));
app.all('/api/account', require('./api/account'));
app.all('/api/news', require('./api/news'));
app.all('/api/markets', require('./api/markets'));

const port = process.env.PORT || 3000;
app.listen(port, () => console.log('http://localhost:' + port));
