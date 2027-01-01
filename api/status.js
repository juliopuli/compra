import { hasServerApiKey } from './_gemini.js';

export default function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }
  return res.status(200).json({
    ok: true,
    hasServerApiKey: hasServerApiKey(),
    defaultModel: process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite',
  });
}
