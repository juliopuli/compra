import type {
  AppSettings,
  BaselineItem,
  BaselinePhoto,
  ScanItem,
  ServerStatus,
} from './types';

async function handleJson<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Error HTTP ${res.status}`);
  }
  return data as T;
}

export async function fetchServerStatus(): Promise<ServerStatus> {
  try {
    const res = await fetch('/api/status');
    return await handleJson<ServerStatus>(res);
  } catch {
    return { ok: false, hasServerApiKey: false, defaultModel: 'gemini-3.5-flash-lite' };
  }
}

export async function callAnalyzeBaselineApi(params: {
  photos: BaselinePhoto[];
  existingItems: BaselineItem[];
  settings: AppSettings;
}): Promise<{
  demo: boolean;
  items: { name: string; category?: string; quantity?: string; notes?: string }[];
  notes: string;
}> {
  const res = await fetch('/api/analyze-baseline', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      photos: params.photos.map((p) => ({
        dataUrl: p.url,
        zone: p.zone,
        label: p.label,
      })),
      existingItems: params.existingItems,
      model: params.settings.model,
      apiKey: params.settings.customApiKey?.trim() || undefined,
    }),
  });
  return handleJson(res);
}

export async function callScanFridgeApi(params: {
  baselinePhotos: BaselinePhoto[];
  currentPhotoDataUrls: string[];
  baselineItems: BaselineItem[];
  settings: AppSettings;
}): Promise<{
  demo: boolean;
  summary: string;
  missing: ScanItem[];
  low: ScanItem[];
  present: ScanItem[];
}> {
  const res = await fetch('/api/scan', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      // Limit to max 4 reference photos per request to stay well within Vercel's 4.5MB limit
      baselinePhotos: params.baselinePhotos.slice(0, 4).map((p) => ({
        dataUrl: p.url,
        zone: p.zone,
        label: p.label,
      })),
      currentPhotos: params.currentPhotoDataUrls.map((dataUrl) => ({ dataUrl })),
      baselineItems: params.baselineItems,
      model: params.settings.model,
      apiKey: params.settings.customApiKey?.trim() || undefined,
    }),
  });
  return handleJson(res);
}
