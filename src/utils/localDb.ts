import type { AppSettings, BaselineItem, BaselinePhoto, ScanRecord } from '../types';

const DB_NAME = 'nevera-lista-db';
const DB_VERSION = 1;
const STORE_NAME = 'kv';

export const DEFAULT_SETTINGS: AppSettings = {
  shortcutName: 'Añadir a Lista Compra',
  remindersListName: 'Compra',
  model: 'gemini-3.5-flash-lite',
  includeLowStock: true,
  customApiKey: '',
};

export interface LocalStoreData {
  photos: BaselinePhoto[];
  items: BaselineItem[];
  history: ScanRecord[];
  settings: AppSettings;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbGet<T>(key: string, fallback: T): Promise<T> {
  try {
    const db = await openDb();
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(key);
      req.onsuccess = () => resolve(req.result !== undefined ? (req.result as T) : fallback);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return fallback;
  }
}

async function idbSet<T>(key: string, value: T): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.put(value, key);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

export async function loadAllLocalData(): Promise<LocalStoreData> {
  const [photos, items, history, rawSettings] = await Promise.all([
    idbGet<BaselinePhoto[]>('photos', []),
    idbGet<BaselineItem[]>('items', []),
    idbGet<ScanRecord[]>('history', []),
    idbGet<Partial<AppSettings>>('settings', {}),
  ]);

  const mergedSettings: AppSettings = {
    ...DEFAULT_SETTINGS,
    ...rawSettings,
  };

  // Auto-migrate deprecated Gemini 2.x models saved in IndexedDB
  if (
    !mergedSettings.model ||
    mergedSettings.model.startsWith('gemini-2.5-') ||
    mergedSettings.model.startsWith('gemini-2.0-')
  ) {
    mergedSettings.model = DEFAULT_SETTINGS.model;
    saveLocalSettings(mergedSettings).catch(() => {});
  }

  return {
    photos,
    items,
    history,
    settings: mergedSettings,
  };
}

export async function saveLocalPhotos(photos: BaselinePhoto[]): Promise<void> {
  await idbSet('photos', photos);
}

export async function saveLocalItems(items: BaselineItem[]): Promise<void> {
  await idbSet('items', items);
}

export async function saveLocalHistory(history: ScanRecord[]): Promise<void> {
  await idbSet('history', history.slice(0, 15));
}

export async function saveLocalSettings(settings: AppSettings): Promise<void> {
  await idbSet('settings', settings);
}
