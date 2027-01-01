import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import os from 'os';
import { fileURLToPath } from 'url';
import { v4 as uuidv4 } from 'uuid';
import {
  UPLOADS_DIR,
  ensureDataDirs,
  readDb,
  writeDb,
  deleteUploadFile,
  getUploadPath,
} from './storage.js';
import { analyzeBaselinePhotos, compareFridgeState, hasApiKey } from './gemini.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const ENV_PATH = path.join(ROOT_DIR, '.env');
const PORT = Number(process.env.PORT || 3001);

ensureDataDirs();

const app = express();
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use('/uploads', express.static(UPLOADS_DIR));

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '.jpg').toLowerCase() || '.jpg';
    cb(null, `${Date.now()}-${uuidv4().slice(0, 8)}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 15 * 1024 * 1024, files: 8 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Solo se permiten archivos de imagen'));
    }
  },
});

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

// Status & configuration
app.get('/api/status', (_req, res) => {
  const db = readDb();
  res.json({
    ok: true,
    hasApiKey: hasApiKey(),
    settings: db.settings,
    baselinePhotosCount: db.photos.length,
    baselineItemsCount: db.items.filter((i) => i.active !== false).length,
    networkUrls: getLocalNetworkUrls(PORT),
  });
});

// Get baseline photos & items
app.get('/api/baseline', (_req, res) => {
  const db = readDb();
  res.json({
    photos: db.photos,
    items: db.items,
  });
});

// Upload one or more baseline reference photos
app.post('/api/baseline/photos', upload.array('photos', 8), async (req, res) => {
  try {
    const files = req.files || [];
    if (files.length === 0) {
      return res.status(400).json({ error: 'No se recibieron fotos' });
    }

    const zone = req.body.zone || 'General';
    const label = req.body.label || '';
    const autoAnalyze = req.body.autoAnalyze !== 'false';

    const db = readDb();
    const newPhotos = files.map((file) => ({
      id: uuidv4(),
      filename: file.filename,
      url: `/uploads/${file.filename}`,
      zone,
      label,
      createdAt: new Date().toISOString(),
    }));

    db.photos.push(...newPhotos);

    let analysis = null;
    if (autoAnalyze) {
      const photoEntries = newPhotos.map((p) => ({
        ...p,
        filePath: getUploadPath(p.filename),
      }));
      analysis = await analyzeBaselinePhotos(photoEntries, db.items, db.settings.model);

      const existingLower = new Set(db.items.map((i) => i.name.trim().toLowerCase()));
      for (const detected of analysis.items) {
        const cleanName = String(detected.name || '').trim();
        if (!cleanName || existingLower.has(cleanName.toLowerCase())) continue;
        existingLower.add(cleanName.toLowerCase());
        db.items.push({
          id: uuidv4(),
          name: cleanName,
          category: detected.category || 'Otros',
          quantity: detected.quantity || '1 ud',
          notes: detected.notes || '',
          active: true,
          source: analysis.demo ? 'demo' : 'ai',
        });
      }
    }

    writeDb(db);
    res.json({
      photos: db.photos,
      items: db.items,
      analysis,
    });
  } catch (err) {
    console.error('Error uploading baseline photos:', err);
    res.status(500).json({ error: err.message || 'Error al procesar las fotos base' });
  }
});

// Update baseline photo metadata
app.patch('/api/baseline/photos/:id', (req, res) => {
  const db = readDb();
  const photo = db.photos.find((p) => p.id === req.params.id);
  if (!photo) return res.status(404).json({ error: 'Foto no encontrada' });
  if (typeof req.body.zone === 'string') photo.zone = req.body.zone;
  if (typeof req.body.label === 'string') photo.label = req.body.label;
  writeDb(db);
  res.json({ photo, photos: db.photos });
});

// Delete baseline photo
app.delete('/api/baseline/photos/:id', (req, res) => {
  const db = readDb();
  const idx = db.photos.findIndex((p) => p.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Foto no encontrada' });
  const [removed] = db.photos.splice(idx, 1);
  deleteUploadFile(removed.filename);
  writeDb(db);
  res.json({ photos: db.photos });
});

// Replace/update baseline items list
app.put('/api/baseline/items', (req, res) => {
  const { items } = req.body;
  if (!Array.isArray(items)) {
    return res.status(400).json({ error: 'Se esperaba un array de items' });
  }
  const db = readDb();
  db.items = items.map((item) => ({
    id: item.id || uuidv4(),
    name: String(item.name || '').trim(),
    category: item.category || 'Otros',
    quantity: item.quantity || '1 ud',
    notes: item.notes || '',
    active: item.active !== false,
    source: item.source || 'manual',
  })).filter((i) => i.name.length > 0);
  writeDb(db);
  res.json({ items: db.items });
});

// Re-analyze all baseline photos with Gemini
app.post('/api/baseline/analyze', async (req, res) => {
  try {
    const db = readDb();
    if (db.photos.length === 0) {
      return res.status(400).json({ error: 'Sube al menos una foto de referencia primero' });
    }
    const replaceExisting = req.body?.replace === true;
    const photoEntries = db.photos.map((p) => ({
      ...p,
      filePath: getUploadPath(p.filename),
    }));

    const analysis = await analyzeBaselinePhotos(
      photoEntries,
      replaceExisting ? [] : db.items,
      db.settings.model
    );

    if (replaceExisting) {
      db.items = [];
    }

    const existingLower = new Set(db.items.map((i) => i.name.trim().toLowerCase()));
    let addedCount = 0;
    for (const detected of analysis.items) {
      const cleanName = String(detected.name || '').trim();
      if (!cleanName || existingLower.has(cleanName.toLowerCase())) continue;
      existingLower.add(cleanName.toLowerCase());
      db.items.push({
        id: uuidv4(),
        name: cleanName,
        category: detected.category || 'Otros',
        quantity: detected.quantity || '1 ud',
        notes: detected.notes || '',
        active: true,
        source: analysis.demo ? 'demo' : 'ai',
      });
      addedCount++;
    }

    writeDb(db);
    res.json({
      items: db.items,
      addedCount,
      demo: analysis.demo,
      notes: analysis.notes,
    });
  } catch (err) {
    console.error('Error analyzing baseline:', err);
    res.status(500).json({ error: err.message || 'Error al analizar las fotos base' });
  }
});

// Scan current fridge photo(s) and compare against baseline
app.post('/api/scan', upload.array('photos', 6), async (req, res) => {
  try {
    const files = req.files || [];
    if (files.length === 0) {
      return res.status(400).json({ error: 'Haz o sube al menos una foto actual de la nevera' });
    }

    const db = readDb();
    if (db.photos.length === 0 && db.items.length === 0) {
      return res.status(400).json({
        error: 'Primero añade al menos una foto de referencia o productos en "Mi Nevera".',
      });
    }

    const baselinePhotos = db.photos.map((p) => ({
      ...p,
      filePath: getUploadPath(p.filename),
    }));

    const currentPhotos = files.map((file) => ({
      filename: file.filename,
      url: `/uploads/${file.filename}`,
      filePath: getUploadPath(file.filename),
    }));

    const result = await compareFridgeState({
      baselinePhotos,
      currentPhotos,
      baselineItems: db.items,
      model: db.settings.model,
    });

    const scanEntry = {
      id: uuidv4(),
      createdAt: new Date().toISOString(),
      demo: result.demo,
      photoUrls: currentPhotos.map((p) => p.url),
      filenames: currentPhotos.map((p) => p.filename),
      summary: result.summary,
      missing: result.missing,
      low: result.low,
      present: result.present,
    };

    db.history.unshift(scanEntry);
    // Keep last 15 scans and clean up older scan photos
    if (db.history.length > 15) {
      const removedScans = db.history.splice(15);
      for (const old of removedScans) {
        for (const fname of old.filenames || []) {
          deleteUploadFile(fname);
        }
      }
    }

    writeDb(db);
    res.json({ scan: scanEntry });
  } catch (err) {
    console.error('Error scanning fridge:', err);
    res.status(500).json({ error: err.message || 'Error al analizar la foto actual' });
  }
});

// History
app.get('/api/history', (_req, res) => {
  const db = readDb();
  res.json({ history: db.history });
});

app.delete('/api/history/:id', (req, res) => {
  const db = readDb();
  const idx = db.history.findIndex((h) => h.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Escaneo no encontrado' });
  const [removed] = db.history.splice(idx, 1);
  for (const fname of removed.filenames || []) {
    deleteUploadFile(fname);
  }
  writeDb(db);
  res.json({ history: db.history });
});

// Settings
app.put('/api/settings', (req, res) => {
  const db = readDb();
  const { shortcutName, remindersListName, model, includeLowStock } = req.body || {};
  if (typeof shortcutName === 'string' && shortcutName.trim()) {
    db.settings.shortcutName = shortcutName.trim();
  }
  if (typeof remindersListName === 'string' && remindersListName.trim()) {
    db.settings.remindersListName = remindersListName.trim();
  }
  if (typeof model === 'string' && model.trim()) {
    db.settings.model = model.trim();
  }
  if (typeof includeLowStock === 'boolean') {
    db.settings.includeLowStock = includeLowStock;
  }
  writeDb(db);
  res.json({ settings: db.settings });
});

// Save GEMINI_API_KEY locally into .env
app.post('/api/apikey', (req, res) => {
  try {
    const apiKey = String(req.body?.apiKey || '').trim();
    process.env.GEMINI_API_KEY = apiKey;

    let envContent = '';
    if (fs.existsSync(ENV_PATH)) {
      envContent = fs.readFileSync(ENV_PATH, 'utf-8');
    }
    if (/^GEMINI_API_KEY=/m.test(envContent)) {
      envContent = envContent.replace(/^GEMINI_API_KEY=.*$/m, `GEMINI_API_KEY=${apiKey}`);
    } else {
      envContent = `${envContent.trimEnd()}\nGEMINI_API_KEY=${apiKey}\n`.trimStart();
    }
    fs.writeFileSync(ENV_PATH, envContent, 'utf-8');

    res.json({ ok: true, hasApiKey: hasApiKey() });
  } catch (err) {
    res.status(500).json({ error: err.message || 'No se pudo guardar la clave API' });
  }
});

// Serve built frontend in production
const DIST_DIR = path.join(ROOT_DIR, 'dist');
if (fs.existsSync(DIST_DIR)) {
  app.use(express.static(DIST_DIR));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/uploads')) return next();
    res.sendFile(path.join(DIST_DIR, 'index.html'));
  });
}

app.use((err, _req, res, _next) => {
  console.error('Unhandled error:', err);
  res.status(400).json({ error: err.message || 'Error en la petición' });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`\n🧊 Nevera Lista API escuchando en http://localhost:${PORT}`);
  const lanUrls = getLocalNetworkUrls(PORT);
  if (lanUrls.length > 0) {
    console.log(`📱 Acceso desde tu iPhone (misma Wi-Fi): ${lanUrls.join(', ')}`);
  }
  console.log(`🤖 Gemini API Key: ${hasApiKey() ? 'Configurada ✓' : 'No configurada (Modo Demo activo)'}\n`);
});
