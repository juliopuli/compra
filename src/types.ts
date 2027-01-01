export type Category =
  | 'Lácteos'
  | 'Frutas y Verduras'
  | 'Huevos y Carnes'
  | 'Embutidos y Quesos'
  | 'Bebidas'
  | 'Salsas y Condimentos'
  | 'Otros';

export const CATEGORIES: Category[] = [
  'Lácteos',
  'Frutas y Verduras',
  'Huevos y Carnes',
  'Embutidos y Quesos',
  'Bebidas',
  'Salsas y Condimentos',
  'Otros',
];

export const FRIDGE_ZONES = [
  'General',
  'Puerta',
  'Baldas superiores',
  'Baldas inferiores',
  'Cajón verduras',
  'Congelador',
];

export interface BaselinePhoto {
  id: string;
  url: string; // base64 JPEG dataUrl stored in IndexedDB
  zone: string;
  label: string;
  createdAt: string;
}

export interface BaselineItem {
  id: string;
  name: string;
  category: Category | string;
  quantity: string;
  notes: string;
  active: boolean;
  source?: 'ai' | 'manual' | 'demo';
}

export interface ScanItem {
  name: string;
  category: string;
  quantity?: string;
  confidence?: 'alta' | 'media' | 'baja' | string;
  reason?: string;
}

export interface ScanRecord {
  id: string;
  createdAt: string;
  demo?: boolean;
  photoUrls: string[];
  summary: string;
  missing: ScanItem[];
  low: ScanItem[];
  present: ScanItem[];
}

export interface AppSettings {
  shortcutName: string;
  remindersListName: string;
  model: string;
  includeLowStock: boolean;
  customApiKey?: string;
}

export interface ServerStatus {
  ok: boolean;
  hasServerApiKey: boolean;
  defaultModel: string;
}
