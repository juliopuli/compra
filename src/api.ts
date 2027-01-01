import type { AppSettings, AppStatus, BaselineItem, BaselinePhoto, ScanRecord } from './types';
import { compressImageFile } from './utils/imageCompress';

async function handleJson<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Error HTTP ${res.status}`);
  }
  return data as T;
}

export async function fetchStatus(): Promise<AppStatus> {
  const res = await fetch('/api/status');
  return handleJson<AppStatus>(res);
}

export async function fetchBaseline(): Promise<{ photos: BaselinePhoto[]; items: BaselineItem[] }> {
  const res = await fetch('/api/baseline');
  return handleJson(res);
}

export async function uploadBaselinePhotos(
  files: File[],
  options: { zone: string; label?: string; autoAnalyze?: boolean }
): Promise<{
  photos: BaselinePhoto[];
  items: BaselineItem[];
  analysis: { demo: boolean; notes: string; items: unknown[] } | null;
}> {
  const form = new FormData();
  for (const file of files) {
    const compressed = await compressImageFile(file);
    form.append('photos', compressed);
  }
  form.append('zone', options.zone);
  if (options.label) form.append('label', options.label);
  form.append('autoAnalyze', String(options.autoAnalyze ?? true));

  const res = await fetch('/api/baseline/photos', {
    method: 'POST',
    body: form,
  });
  return handleJson(res);
}

export async function deleteBaselinePhoto(id: string): Promise<{ photos: BaselinePhoto[] }> {
  const res = await fetch(`/api/baseline/photos/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  return handleJson(res);
}

export async function saveBaselineItems(items: BaselineItem[]): Promise<{ items: BaselineItem[] }> {
  const res = await fetch('/api/baseline/items', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ items }),
  });
  return handleJson(res);
}

export async function reanalyzeBaseline(replace = false): Promise<{
  items: BaselineItem[];
  addedCount: number;
  demo: boolean;
  notes: string;
}> {
  const res = await fetch('/api/baseline/analyze', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ replace }),
  });
  return handleJson(res);
}

export async function scanCurrentFridge(files: File[]): Promise<{ scan: ScanRecord }> {
  const form = new FormData();
  for (const file of files) {
    const compressed = await compressImageFile(file);
    form.append('photos', compressed);
  }
  const res = await fetch('/api/scan', {
    method: 'POST',
    body: form,
  });
  return handleJson(res);
}

export async function fetchHistory(): Promise<{ history: ScanRecord[] }> {
  const res = await fetch('/api/history');
  return handleJson(res);
}

export async function deleteHistoryItem(id: string): Promise<{ history: ScanRecord[] }> {
  const res = await fetch(`/api/history/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  return handleJson(res);
}

export async function updateSettings(settings: Partial<AppSettings>): Promise<{ settings: AppSettings }> {
  const res = await fetch('/api/settings', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(settings),
  });
  return handleJson(res);
}

export async function saveApiKey(apiKey: string): Promise<{ ok: boolean; hasApiKey: boolean }> {
  const res = await fetch('/api/apikey', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ apiKey }),
  });
  return handleJson(res);
}
