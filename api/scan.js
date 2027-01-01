import { compareFridgeDataUrls } from './_gemini.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }
  try {
    const {
      baselinePhotos = [],
      currentPhotos = [],
      baselineItems = [],
      model = 'gemini-3.5-flash-lite',
      apiKey,
    } = req.body || {};

    if (!Array.isArray(currentPhotos) || currentPhotos.length === 0) {
      return res.status(400).json({ error: 'Se requiere al menos una foto actual de la nevera' });
    }
    if (baselinePhotos.length === 0 && baselineItems.length === 0) {
      return res.status(400).json({
        error: 'Primero añade al menos una foto de referencia o básicos en "Mi Nevera".',
      });
    }

    const result = await compareFridgeDataUrls({
      baselinePhotos,
      currentPhotos,
      baselineItems,
      model,
      apiKey,
    });
    return res.status(200).json(result);
  } catch (err) {
    console.error('scan error:', err);
    return res.status(500).json({ error: err.message || 'Error al analizar el estado actual' });
  }
}
