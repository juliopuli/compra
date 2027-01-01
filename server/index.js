import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import path from 'path';
import fs from 'fs';
import os from 'os';
import { fileURLToPath } from 'url';
import statusHandler from '../api/status.js';
import analyzeBaselineHandler from '../api/analyze-baseline.js';
import scanHandler from '../api/scan.js';
import { hasServerApiKey } from '../api/_gemini.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const PORT = Number(process.env.PORT || 3001);

const app = express();
app.use(cors());
app.use(express.json({ limit: '15mb' }));

// Reuse the exact same handlers used by Vercel Serverless Functions
app.get('/api/status', (req, res) => statusHandler(req, res));
app.post('/api/analyze-baseline', (req, res) => analyzeBaselineHandler(req, res));
app.post('/api/scan', (req, res) => scanHandler(req, res));

// Serve built frontend in production
const DIST_DIR = path.join(ROOT_DIR, 'dist');
if (fs.existsSync(DIST_DIR)) {
  app.use(express.static(DIST_DIR));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.sendFile(path.join(DIST_DIR, 'index.html'));
  });
}

function getLocalNetworkUrls(port) {
  const interfaces = os.networkInterfaces();
  const urls = [];
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name] || []) {
      if (iface.family === 'IPv4' && !iface.internal) {
        urls.push(`http://${iface.address}:${port}`);
      }
    }
  }
  return urls;
}

app.listen(PORT, '0.0.0.0', () => {
  console.log(`\n🧊 Nevera Lista servidor local escuchando en http://localhost:${PORT}`);
  const lanUrls = getLocalNetworkUrls(PORT);
  if (lanUrls.length > 0) {
    console.log(`📱 Acceso local Wi-Fi: ${lanUrls.join(', ')}`);
  }
  console.log(`🤖 GEMINI_API_KEY: ${hasServerApiKey() ? 'Configurada ✓' : 'No configurada (Modo Demo o clave desde Ajustes)'}\n`);
});
