import React, { useState } from 'react';
import {
  Smartphone,
  KeyRound,
  CheckCircle2,
  ExternalLink,
  Play,
  Wifi,
  Save,
  Copy,
} from 'lucide-react';
import type { AppSettings, AppStatus } from '../types';
import { saveApiKey, updateSettings } from '../api';
import { copyTextToClipboard, triggerIosRemindersShortcut } from '../utils/iosReminders';

interface SettingsViewProps {
  status: AppStatus;
  onStatusRefresh: () => Promise<void>;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  status,
  onStatusRefresh,
  onNotify,
}) => {
  const [shortcutName, setShortcutName] = useState(status.settings.shortcutName);
  const [remindersListName, setRemindersListName] = useState(status.settings.remindersListName);
  const [model, setModel] = useState(status.settings.model);
  const [includeLowStock, setIncludeLowStock] = useState(status.settings.includeLowStock);
  const [savingSettings, setSavingSettings] = useState(false);

  const [apiKeyInput, setApiKeyInput] = useState('');
  const [savingKey, setSavingKey] = useState(false);

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const next: Partial<AppSettings> = {
        shortcutName,
        remindersListName,
        model,
        includeLowStock,
      };
      await updateSettings(next);
      await onStatusRefresh();
      onNotify('Ajustes guardados correctamente', 'success');
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'Error al guardar ajustes', 'error');
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleSaveApiKey(e: React.FormEvent) {
    e.preventDefault();
    setSavingKey(true);
    try {
      await saveApiKey(apiKeyInput.trim());
      setApiKeyInput('');
      await onStatusRefresh();
      onNotify('GEMINI_API_KEY actualizada y guardada en .env', 'success');
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'No se pudo guardar la clave', 'error');
    } finally {
      setSavingKey(false);
    }
  }

  function handleTestShortcut() {
    triggerIosRemindersShortcut(shortcutName, [
      { name: 'Leche (prueba)', quantity: '1 cartón' },
      { name: 'Huevos (prueba)', quantity: '1 docena' },
    ]);
    onNotify(`Ejecutando Atajo "${shortcutName}"...`, 'info');
  }

  async function handleCopyUrl(url: string) {
    const ok = await copyTextToClipboard(url);
    onNotify(ok ? `Copiado: ${url}` : 'No se pudo copiar', ok ? 'success' : 'error');
  }

  return (
    <div className="space-y-5 pb-10">
      {/* iPhone Reminders Shortcut Section */}
      <section className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-slate-200/80">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
            <Smartphone className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-900">Recordatorios de iPhone</h2>
            <p className="text-xs text-slate-500">Integración directa mediante Atajos de iOS</p>
          </div>
        </div>

        {/* Step-by-step guide */}
        <div className="mt-4 rounded-2xl bg-slate-50 p-4 ring-1 ring-slate-200/70">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Cómo configurarlo una sola vez (30 segundos)
          </h3>
          <ol className="mt-2.5 space-y-2.5 text-xs text-slate-700">
            <li className="flex gap-2.5">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-blue-600 text-[11px] font-bold text-white">
                1
              </span>
              <span>
                Abre la app <strong>Atajos (Shortcuts)</strong> en tu iPhone, pulsa <strong>+</strong> y llámalo exactamente{' '}
                <code className="rounded bg-white px-1.5 py-0.5 font-semibold text-blue-700 ring-1 ring-slate-200">
                  {shortcutName || 'Añadir a Lista Compra'}
                </code>
              </span>
            </li>
            <li className="flex gap-2.5">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-blue-600 text-[11px] font-bold text-white">
                2
              </span>
              <span>
                Añade estas 3 acciones en orden:
                <div className="mt-1.5 space-y-1 rounded-xl bg-white p-2.5 font-mono text-[11px] text-slate-700 ring-1 ring-slate-200">
                  <div>
                    1. <strong>Dividir texto</strong>: <em>Entrada del atajo</em> por <em>Nuevas líneas</em>
                  </div>
                  <div>
                    2. <strong>Repetir con cada elemento</strong> de <em>Texto dividido</em>
                  </div>
                  <div className="pl-3 text-blue-700">
                    ↳ <strong>Añadir nuevo recordatorio</strong>: <em>Elemento repetido</em> en la lista{' '}
                    <strong>{remindersListName || 'Compra'}</strong>
                  </div>
                  <div>3. <strong>Fin de repetición</strong></div>
                </div>
              </span>
            </li>
            <li className="flex gap-2.5">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-blue-600 text-[11px] font-bold text-white">
                3
              </span>
              <span>
                Pulsa el botón de abajo desde tu iPhone para comprobar que los productos entran en tu lista de Recordatorios.
              </span>
            </li>
          </ol>

          <button
            type="button"
            onClick={handleTestShortcut}
            className="mt-3.5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-700"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            Probar Atajo en iPhone
          </button>
        </div>

        {/* Shortcut & Preferences Form */}
        <form onSubmit={handleSaveSettings} className="mt-4 space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate-600">
              Nombre exacto del Atajo en iPhone
            </label>
            <input
              type="text"
              value={shortcutName}
              onChange={(e) => setShortcutName(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-emerald-500 focus:bg-white"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-600">
                Nombre de tu lista en Recordatorios
              </label>
              <input
                type="text"
                value={remindersListName}
                onChange={(e) => setRemindersListName(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-emerald-500 focus:bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600">Modelo de Gemini</label>
              <select
                value={model}
                onChange={(e) => setModel(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-emerald-500 focus:bg-white"
              >
                <option value="gemini-2.5-flash">gemini-2.5-flash (Rápido y económico)</option>
                <option value="gemini-2.5-pro">gemini-2.5-pro (Máxima precisión)</option>
              </select>
            </div>
          </div>

          <label className="flex cursor-pointer items-center justify-between rounded-2xl bg-slate-50 px-3.5 py-3">
            <span className="text-xs font-medium text-slate-700">
              Marcar automáticamente productos con "Queda poco"
            </span>
            <input
              type="checkbox"
              checked={includeLowStock}
              onChange={(e) => setIncludeLowStock(e.target.checked)}
              className="h-4 w-4 accent-emerald-600"
            />
          </label>

          <button
            type="submit"
            disabled={savingSettings}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            {savingSettings ? 'Guardando...' : 'Guardar preferencias'}
          </button>
        </form>
      </section>

      {/* Gemini API Key Section */}
      <section className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-slate-200/80">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
              <KeyRound className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">Gemini API Key</h2>
              <p className="text-xs text-slate-500">Para análisis visual real de tus fotos</p>
            </div>
          </div>
          {status.hasApiKey ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Activa
            </span>
          ) : (
            <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700">
              Modo Demo
            </span>
          )}
        </div>

        <form onSubmit={handleSaveApiKey} className="mt-4 space-y-2.5">
          <input
            type="password"
            placeholder={
              status.hasApiKey
                ? '•••••••••••••••••••• (pega una nueva para cambiarla)'
                : 'AIzaSy...'
            }
            value={apiKeyInput}
            onChange={(e) => setApiKeyInput(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-emerald-500 focus:bg-white"
          />
          <div className="flex items-center justify-between gap-2">
            <a
              href="https://aistudio.google.com/apikey"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:underline"
            >
              Conseguir API key gratis en Google AI Studio
              <ExternalLink className="h-3 w-3" />
            </a>
            <button
              type="submit"
              disabled={savingKey || !apiKeyInput.trim()}
              className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              {savingKey ? 'Guardando...' : 'Guardar clave'}
            </button>
          </div>
        </form>
      </section>

      {/* Local Network Access for iPhone */}
      {status.networkUrls.length > 0 && (
        <section className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-slate-200/80">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-slate-100 text-slate-700">
              <Wifi className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">Abrir en tu iPhone</h2>
              <p className="text-xs text-slate-500">
                Conecta tu iPhone al mismo Wi-Fi, abre esta dirección en Safari y pulsa Compartir → "Añadir a pantalla de inicio".
              </p>
            </div>
          </div>

          <div className="mt-3 space-y-2">
            {status.networkUrls.map((url) => (
              <div
                key={url}
                className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-xs font-mono text-slate-700 ring-1 ring-slate-200"
              >
                <span className="truncate">{url}</span>
                <button
                  type="button"
                  onClick={() => handleCopyUrl(url)}
                  className="ml-2 shrink-0 rounded-lg p-1.5 text-slate-500 hover:bg-slate-200 hover:text-slate-900"
                  aria-label="Copiar URL"
                >
                  <Copy className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
