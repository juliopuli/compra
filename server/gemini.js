import fs from 'fs';
import path from 'path';
import { GoogleGenAI } from '@google/genai';

function getMimeType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.png') return 'image/png';
  if (ext === '.webp') return 'image/webp';
  if (ext === '.heic') return 'image/heic';
  if (ext === '.heif') return 'image/heif';
  return 'image/jpeg';
}

function fileToInlinePart(filePath) {
  const data = fs.readFileSync(filePath).toString('base64');
  return {
    inlineData: {
      data,
      mimeType: getMimeType(filePath),
    },
  };
}

function getClient() {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) return null;
  return new GoogleGenAI({ apiKey });
}

export function hasApiKey() {
  return Boolean((process.env.GEMINI_API_KEY || '').trim());
}

function extractJson(text) {
  if (!text) throw new Error('Respuesta vacía del modelo');
  const trimmed = text.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const match = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (match) {
      return JSON.parse(match[1].trim());
    }
    const firstBrace = trimmed.indexOf('{');
    const lastBrace = trimmed.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace !== -1) {
      return JSON.parse(trimmed.slice(firstBrace, lastBrace + 1));
    }
    throw new Error('No se pudo interpretar el JSON de Gemini');
  }
}

export async function analyzeBaselinePhotos(photoEntries, existingItems = [], model = 'gemini-2.5-flash') {
  const ai = getClient();

  if (!ai) {
    return {
      demo: true,
      items: [
        { name: 'Leche entera', category: 'Lácteos', quantity: '2 cartones', notes: 'Puerta de la nevera' },
        { name: 'Huevos', category: 'Huevos y Carnes', quantity: '1 docena', notes: 'Huevera superior' },
        { name: 'Yogures naturales', category: 'Lácteos', quantity: 'Pack de 4', notes: 'Balda superior' },
        { name: 'Tomates', category: 'Frutas y Verduras', quantity: '6 uds', notes: 'Cajón inferior' },
        { name: 'Queso fresco', category: 'Embutidos y Quesos', quantity: '1 envase', notes: 'Balda media' },
        { name: 'Pechuga de pavo', category: 'Embutidos y Quesos', quantity: '1 paquete', notes: 'Balda media' },
        { name: 'Zumo de naranja', category: 'Bebidas', quantity: '1 botella', notes: 'Puerta' },
        { name: 'Mantequilla', category: 'Lácteos', quantity: '1 pastilla', notes: 'Puerta superior' },
      ],
      notes: 'Modo demostración activo (sin GEMINI_API_KEY). Añade tu clave de Gemini en Ajustes para analizar tus fotos reales.',
    };
  }

  const contents = [];
  contents.push({
    text: `Eres un asistente experto en organización del hogar y cocina en España.
Analiza las siguientes fotos de REFERENCIA de una nevera "llena" o en su estado habitual.
Tu objetivo es extraer una lista limpia y útil de los productos básicos que suele haber en esta nevera para usarla como inventario base.

Reglas:
1. Responde SOLO con un objeto JSON válido.
2. Usa nombres naturales y claros en español (ej: "Leche", "Huevos", "Yogures", "Tomates", "Queso rallado", "Zumo de naranja").
3. Clasifica cada producto en una de estas categorías exactas:
   - "Lácteos"
   - "Frutas y Verduras"
   - "Huevos y Carnes"
   - "Embutidos y Quesos"
   - "Bebidas"
   - "Salsas y Condimentos"
   - "Otros"
4. Incluye una cantidad habitual aproximada ("1 cartón", "1 docena", "1 bolsa", "1 bote", etc.) y una nota breve opcional de dónde se suele guardar.
5. Si ya existen productos en la lista base actual, no los dupliques con nombres casi iguales; solo devuelve productos claramente visibles en las fotos.

Lista base actual (referencia para evitar duplicados):
${JSON.stringify(existingItems.map((i) => i.name))}

Formato JSON esperado:
{
  "items": [
    {
      "name": "Leche",
      "category": "Lácteos",
      "quantity": "2 cartones",
      "notes": "Puerta inferior"
    }
  ],
  "notes": "Breve comentario general sobre las fotos analizadas"
}`,
  });

  for (const photo of photoEntries) {
    if (fs.existsSync(photo.filePath)) {
      contents.push({ text: `Foto de referencia (${photo.zone || 'General'}${photo.label ? ` - ${photo.label}` : ''}):` });
      contents.push(fileToInlinePart(photo.filePath));
    }
  }

  const response = await ai.models.generateContent({
    model,
    contents,
    config: {
      responseMimeType: 'application/json',
      temperature: 0.2,
    },
  });

  const parsed = extractJson(response.text);
  return {
    demo: false,
    items: Array.isArray(parsed.items) ? parsed.items : [],
    notes: parsed.notes || '',
  };
}

export async function compareFridgeState({
  baselinePhotos,
  currentPhotos,
  baselineItems,
  model = 'gemini-2.5-flash',
}) {
  const ai = getClient();
  const activeItems = baselineItems.filter((i) => i.active !== false);

  if (!ai) {
    const sampleMissing = activeItems.slice(0, Math.min(3, activeItems.length)).map((item) => ({
      name: item.name,
      category: item.category || 'Otros',
      quantity: item.quantity || '1 ud',
      confidence: 'alta',
      reason: 'Simulado (Modo demo): no aparece en la foto actual',
    }));

    const sampleLow = activeItems.slice(3, Math.min(5, activeItems.length)).map((item) => ({
      name: item.name,
      category: item.category || 'Otros',
      quantity: item.quantity || '1 ud',
      confidence: 'media',
      reason: 'Simulado (Modo demo): parece quedar poca cantidad',
    }));

    const samplePresent = activeItems.slice(5).map((item) => ({
      name: item.name,
      category: item.category || 'Otros',
      reason: 'Simulado (Modo demo): visible en la nevera',
    }));

    return {
      demo: true,
      summary:
        'Análisis en modo demostración. Configura tu GEMINI_API_KEY en Ajustes para comparar tus fotos reales con Gemini Vision.',
      missing:
        sampleMissing.length > 0
          ? sampleMissing
          : [
              {
                name: 'Leche',
                category: 'Lácteos',
                quantity: '2 cartones',
                confidence: 'alta',
                reason: 'Simulado (Modo demo)',
              },
              {
                name: 'Huevos',
                category: 'Huevos y Carnes',
                quantity: '1 docena',
                confidence: 'alta',
                reason: 'Simulado (Modo demo)',
              },
            ],
      low: sampleLow,
      present: samplePresent,
    };
  }

  const contents = [];
  contents.push({
    text: `Eres un asistente experto en visión por ordenador para hacer la lista de la compra comparando el estado de una nevera.

Vas a recibir:
1. La LISTA BASE DE BÁSICOS que el usuario suele tener en su nevera.
2. FOTOS DE REFERENCIA de la nevera cuando está llena / bien surtida (si las hay).
3. FOTOS ACTUALES de cómo está la nevera HOY.

Tu tarea:
Compara cuidadosamente las FOTOS ACTUALES frente a la LISTA BASE y las FOTOS DE REFERENCIA.
Determina qué productos:
- "missing": FALTAN claramente en las fotos actuales (o su hueco está vacío).
- "low": QUEDAN POCOS / están a punto de acabarse (ej. queda 1 yogur, envase casi vacío, pocos huevos).
- "present": SÍ están presentes en buena cantidad en las fotos actuales.

Reglas importantes:
- Revisa cada producto de la LISTA BASE. Si también ves algo importante que estaba claramente en las FOTOS DE REFERENCIA y ahora falta aunque no estuviera en la lista base, inclúyelo en "missing".
- Si un producto de la lista base podría estar oculto en un cajón cerrado que no se ve en la foto actual, pon confidence "baja" y explícalo brevemente en "reason".
- Usa español natural y conciso.
- Responde SOLO con JSON válido con este formato exacto:
{
  "summary": "Resumen en 1-2 frases de lo que falta en la nevera",
  "missing": [
    {
      "name": "Leche",
      "category": "Lácteos",
      "quantity": "2 cartones",
      "confidence": "alta",
      "reason": "El espacio habitual en la puerta está vacío"
    }
  ],
  "low": [
    {
      "name": "Huevos",
      "category": "Huevos y Carnes",
      "quantity": "1 docena",
      "confidence": "media",
      "reason": "Solo se ven 2 huevos en la huevera"
    }
  ],
  "present": [
    {
      "name": "Tomates",
      "category": "Frutas y Verduras",
      "reason": "Se ven varios tomates en el cajón"
    }
  ]
}

LISTA BASE DEL USUARIO:
${JSON.stringify(
  activeItems.map((i) => ({
    name: i.name,
    category: i.category,
    quantity: i.quantity,
    notes: i.notes,
  })),
  null,
  2
)}`,
  });

  if (baselinePhotos.length > 0) {
    contents.push({ text: '=== FOTOS DE REFERENCIA (NEVERA LLENA / HABITUAL) ===' });
    for (const photo of baselinePhotos) {
      if (fs.existsSync(photo.filePath)) {
        contents.push({ text: `Referencia (${photo.zone || 'General'}${photo.label ? ` - ${photo.label}` : ''}):` });
        contents.push(fileToInlinePart(photo.filePath));
      }
    }
  }

  contents.push({ text: '=== FOTOS ACTUALES (ESTADO DE LA NEVERA HOY) ===' });
  for (let i = 0; i < currentPhotos.length; i++) {
    const photo = currentPhotos[i];
    if (fs.existsSync(photo.filePath)) {
      contents.push({ text: `Foto actual #${i + 1}:` });
      contents.push(fileToInlinePart(photo.filePath));
    }
  }

  const response = await ai.models.generateContent({
    model,
    contents,
    config: {
      responseMimeType: 'application/json',
      temperature: 0.2,
    },
  });

  const parsed = extractJson(response.text);
  return {
    demo: false,
    summary: parsed.summary || 'Análisis completado.',
    missing: Array.isArray(parsed.missing) ? parsed.missing : [],
    low: Array.isArray(parsed.low) ? parsed.low : [],
    present: Array.isArray(parsed.present) ? parsed.present : [],
  };
}
