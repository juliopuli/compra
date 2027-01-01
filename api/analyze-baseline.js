import { analyzeBaselineDataUrls } from './_gemini.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }
  try {
    const { photos = [], existingItems = [], model = 'gemini-3.5-flash-lite', apiKey } = req.body || {};
    if (!Array.isArray(photos) || photos.length === 0) {
      return res.status(400).json({ error: 'Se requiere al menos una foto de referencia' });
    }
    const result = await analyzeBaselineDataUrls({ photos, existingItems, model, apiKey });
    return res.status(200).json(result);
  } catch (err) {
    console.error('analyze-baseline error:', err);
    return res.status(500).json({ error: err.message || 'Error al analizar las fotos base' });
  }
}
