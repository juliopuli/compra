import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  ImagePlus,
  Sparkles,
  Check,
  Plus,
  X,
  Copy,
  Share2,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ListChecks,
  ExternalLink,
} from 'lucide-react';
import type { AppSettings, BaselineItem, BaselinePhoto, ScanRecord } from '../types';
import { callScanFridgeApi } from '../api';
import { compressImageToDataUrl } from '../utils/imageCompress';
import {
  copyTextToClipboard,
  formatShoppingText,
  triggerIosRemindersShortcut,
} from '../utils/iosReminders';

interface SelectableShoppingItem {
  id: string;
  name: string;
  quantity?: string;
  category?: string;
  reason?: string;
  status: 'missing' | 'low' | 'manual';
  selected: boolean;
}

interface ScanViewProps {
  hasBaseline: boolean;
  baselinePhotos: BaselinePhoto[];
  baselineItems: BaselineItem[];
  settings: AppSettings;
  activeScan: ScanRecord | null;
  onScanComplete: (scan: ScanRecord) => void;
  onGoToBaseline: () => void;
  onGoToSettings: () => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export const ScanView: React.FC<ScanViewProps> = ({
  hasBaseline,
  baselinePhotos,
  baselineItems,
  settings,
  activeScan,
  onScanComplete,
  onGoToBaseline,
  onGoToSettings,
  onNotify,
}) => {
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);

  const [pendingFiles, setPendingFiles] = useState<{ file: File; preview: string }[]>([]);
  const [scanning, setScanning] = useState(false);
  const [shoppingItems, setShoppingItems] = useState<SelectableShoppingItem[]>([]);
  const [manualInput, setManualInput] = useState('');
  const [showPresent, setShowPresent] = useState(false);

  useEffect(() => {
    if (!activeScan) {
      setShoppingItems([]);
      return;
    }
    const items: SelectableShoppingItem[] = [
      ...activeScan.missing.map((m, idx) => ({
        id: `m-${idx}-${m.name}`,
        name: m.name,
        quantity: m.quantity,
        category: m.category,
        reason: m.reason,
        status: 'missing' as const,
        selected: true,
      })),
      ...activeScan.low.map((l, idx) => ({
        id: `l-${idx}-${l.name}`,
        name: l.name,
        quantity: l.quantity,
        category: l.category,
        reason: l.reason,
        status: 'low' as const,
        selected: settings.includeLowStock,
      })),
    ];
    setShoppingItems(items);
  }, [activeScan, settings.includeLowStock]);

  function handleSelectFiles(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    const added = files.map((file) => ({
      file,
      preview: URL.createObjectURL(file),
    }));
    setPendingFiles((prev) => [...prev, ...added].slice(0, 4));
  }

  function removePending(idx: number) {
    setPendingFiles((prev) => {
      const target = prev[idx];
      if (target) URL.revokeObjectURL(target.preview);
      return prev.filter((_, i) => i !== idx);
    });
  }

  async function handleRunScan() {
    if (pendingFiles.length === 0) return;
    setScanning(true);
    try {
      const currentPhotoDataUrls = await Promise.all(
        pendingFiles.map((p) => compressImageToDataUrl(p.file))
      );

      const res = await callScanFridgeApi({
        baselinePhotos,
        currentPhotoDataUrls,
        baselineItems,
        settings,
      });

      pendingFiles.forEach((p) => URL.revokeObjectURL(p.preview));
      setPendingFiles([]);

      const scanRecord: ScanRecord = {
        id: `scan-${Date.now()}`,
        createdAt: new Date().toISOString(),
        demo: res.demo,
        photoUrls: currentPhotoDataUrls.slice(0, 2),
        summary: res.summary,
        missing: res.missing,
        low: res.low,
        present: res.present,
      };

      onScanComplete(scanRecord);
      onNotify('¡Análisis listo! Revisa tu lista y envíala a Recordatorios.', 'success');
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'Error al analizar la nevera', 'error');
    } finally {
      setScanning(false);
    }
  }

  function toggleItem(id: string) {
    setShoppingItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, selected: !item.selected } : item))
    );
  }

  function handleAddManual(e: React.FormEvent) {
    e.preventDefault();
    const clean = manualInput.trim();
    if (!clean) return;
    setShoppingItems((prev) => [
      ...prev,
      {
        id: `manual-${Date.now()}`,
        name: clean,
        status: 'manual',
        selected: true,
      },
    ]);
    setManualInput('');
  }

  const selectedItems = shoppingItems.filter((i) => i.selected);

  function handleSendToReminders() {
    if (selectedItems.length === 0) {
      onNotify('Selecciona al menos un producto para enviar', 'info');
      return;
    }
    triggerIosRemindersShortcut(settings.shortcutName, selectedItems);
    onNotify(
      `Abriendo Atajo "${settings.shortcutName}" con ${selectedItems.length} productos...`,
      'success'
    );
  }

  async function handleCopy() {
    if (selectedItems.length === 0) return;
    const text = formatShoppingText(selectedItems);
    const ok = await copyTextToClipboard(text);
    onNotify(ok ? 'Lista copiada al portapapeles' : 'No se pudo copiar', ok ? 'success' : 'error');
  }

  async function handleShare() {
    if (selectedItems.length === 0) return;
    const text = formatShoppingText(selectedItems);
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'Lista de la compra',
          text,
        });
        return;
      } catch {
        return;
      }
    }
    await handleCopy();
  }

  return (
    <div className="space-y-5 pb-28">
      {!hasBaseline && (
        <div className="rounded-3xl bg-amber-50 p-4 ring-1 ring-amber-200">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div className="flex-1">
              <h3 className="text-sm font-semibold text-amber-950">
                Configura primero tu nevera base
              </h3>
              <p className="mt-0.5 text-xs text-amber-800">
                Sube al menos una foto de tu nevera llena (o añade tus básicos) para que la IA sepa qué suele haber.
              </p>
              <button
                type="button"
                onClick={onGoToBaseline}
                className="mt-2.5 rounded-full bg-amber-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
              >
                Ir a Mi Nevera
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Capture card */}
      <section className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-slate-200/80">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">¿Qué falta hoy?</h2>
          <p className="mt-0.5 text-sm text-slate-500">
            Haz 1 o varias fotos de cómo está tu nevera ahora.
          </p>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2.5">
          <button
            type="button"
            disabled={scanning}
            onClick={() => cameraRef.current?.click()}
            className="flex flex-col items-center justify-center gap-1.5 rounded-2xl bg-emerald-600 px-4 py-4 text-white shadow-sm transition active:scale-[0.98] hover:bg-emerald-700 disabled:opacity-60"
          >
            <Camera className="h-6 w-6" />
            <span className="text-sm font-semibold">Hacer foto</span>
          </button>
          <button
            type="button"
            disabled={scanning}
            onClick={() => galleryRef.current?.click()}
            className="flex flex-col items-center justify-center gap-1.5 rounded-2xl bg-slate-100 px-4 py-4 text-slate-800 transition active:scale-[0.98] hover:bg-slate-200 disabled:opacity-60"
          >
            <ImagePlus className="h-6 w-6" />
            <span className="text-sm font-semibold">Subir fotos</span>
          </button>
        </div>

        <input
          ref={cameraRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={handleSelectFiles}
        />
        <input
          ref={galleryRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={handleSelectFiles}
        />

        {pendingFiles.length > 0 && (
          <div className="mt-4 space-y-3">
            <div className="flex gap-2.5 overflow-x-auto pb-1">
              {pendingFiles.map((item, idx) => (
                <div
                  key={item.preview}
                  className="relative h-24 w-24 shrink-0 overflow-hidden rounded-2xl ring-1 ring-slate-200"
                >
                  <img src={item.preview} alt="Foto actual" className="h-full w-full object-cover" />
                  <button
                    type="button"
                    onClick={() => removePending(idx)}
                    className="absolute right-1 top-1 rounded-full bg-black/60 p-1 text-white"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>

            <button
              type="button"
              disabled={scanning || !hasBaseline}
              onClick={handleRunScan}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-slate-900 px-4 py-3.5 text-sm font-semibold text-white shadow-sm transition active:scale-[0.99] hover:bg-slate-800 disabled:opacity-50"
            >
              <Sparkles className={`h-4 w-4 ${scanning ? 'animate-pulse text-emerald-400' : 'text-emerald-400'}`} />
              {scanning
                ? 'Comparando con tu nevera base...'
                : `Analizar ${pendingFiles.length} foto${pendingFiles.length > 1 ? 's' : ''} con IA`}
            </button>
          </div>
        )}
      </section>

      {/* Active Scan Results */}
      {activeScan && (
        <section className="space-y-4">
          <div className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-slate-200/80">
            {activeScan.demo && (
              <div className="mb-3 flex items-center justify-between gap-2 rounded-xl bg-indigo-50 px-3 py-2 text-xs text-indigo-800">
                <span>Modo demo activo (sin API key de Gemini)</span>
                <button
                  type="button"
                  onClick={onGoToSettings}
                  className="font-semibold underline"
                >
                  Configurar
                </button>
              </div>
            )}

            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900">Lista sugerida</h3>
                <p className="mt-1 text-sm text-slate-600">{activeScan.summary}</p>
              </div>
              <span className="shrink-0 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                {selectedItems.length} selec.
              </span>
            </div>

            <div className="mt-4 divide-y divide-slate-100 rounded-2xl border border-slate-100">
              {shoppingItems.length === 0 ? (
                <div className="p-5 text-center text-sm text-slate-500">
                  ¡Tu nevera parece completa! No falta ningún básico.
                </div>
              ) : (
                shoppingItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => toggleItem(item.id)}
                    className="flex w-full items-start gap-3 px-3.5 py-3 text-left transition hover:bg-slate-50"
                  >
                    <span
                      className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition ${
                        item.selected
                          ? 'border-emerald-600 bg-emerald-600 text-white'
                          : 'border-slate-300 bg-white'
                      }`}
                    >
                      {item.selected && <Check className="h-3 w-3 stroke-[3]" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`text-sm font-medium ${
                            item.selected ? 'text-slate-900' : 'text-slate-400 line-through'
                          }`}
                        >
                          {item.name}
                        </span>
                        {item.quantity && (
                          <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600">
                            {item.quantity}
                          </span>
                        )}
                        {item.status === 'missing' && (
                          <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-semibold text-rose-600">
                            Falta
                          </span>
                        )}
                        {item.status === 'low' && (
                          <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700">
                            Queda poco
                          </span>
                        )}
                        {item.status === 'manual' && (
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                            Extra
                          </span>
                        )}
                      </div>
                      {item.reason && (
                        <p className="mt-0.5 text-xs text-slate-500">{item.reason}</p>
                      )}
                    </div>
                  </button>
                ))
              )}
            </div>

            <form onSubmit={handleAddManual} className="mt-3 flex gap-2">
              <input
                type="text"
                placeholder="Añadir algo más (ej. Papel cocina)..."
                value={manualInput}
                onChange={(e) => setManualInput(e.target.value)}
                className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-emerald-500 focus:bg-white"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center rounded-xl bg-slate-900 px-3.5 py-2 text-white hover:bg-slate-800"
              >
                <Plus className="h-4 w-4" />
              </button>
            </form>

            <div className="mt-5 space-y-2.5">
              <button
                type="button"
                disabled={selectedItems.length === 0}
                onClick={handleSendToReminders}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-blue-600 px-4 py-3.5 text-sm font-semibold text-white shadow-sm transition active:scale-[0.98] hover:bg-blue-700 disabled:opacity-50"
              >
                <ListChecks className="h-5 w-5" />
                Añadir {selectedItems.length} a Recordatorios de iPhone
                <ExternalLink className="h-3.5 w-3.5 opacity-80" />
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={selectedItems.length === 0}
                  onClick={handleCopy}
                  className="flex items-center justify-center gap-1.5 rounded-xl bg-slate-100 px-3 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-200 disabled:opacity-50"
                >
                  <Copy className="h-3.5 w-3.5" />
                  Copiar texto
                </button>
                <button
                  type="button"
                  disabled={selectedItems.length === 0}
                  onClick={handleShare}
                  className="flex items-center justify-center gap-1.5 rounded-xl bg-slate-100 px-3 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-200 disabled:opacity-50"
                >
                  <Share2 className="h-3.5 w-3.5" />
                  Compartir
                </button>
              </div>

              <p className="text-center text-[11px] text-slate-400">
                Usa el Atajo <span className="font-medium text-slate-600">"{settings.shortcutName}"</span>.{' '}
                <button type="button" onClick={onGoToSettings} className="underline text-blue-600">
                  Ver cómo configurarlo
                </button>
              </p>
            </div>
          </div>

          {activeScan.present.length > 0 && (
            <div className="rounded-3xl bg-white p-4 shadow-sm ring-1 ring-slate-200/80">
              <button
                type="button"
                onClick={() => setShowPresent((v) => !v)}
                className="flex w-full items-center justify-between text-left"
              >
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  <span className="text-sm font-semibold text-slate-800">
                    Detectados en la nevera ({activeScan.present.length})
                  </span>
                </div>
                {showPresent ? (
                  <ChevronUp className="h-4 w-4 text-slate-400" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-slate-400" />
                )}
              </button>

              {showPresent && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {activeScan.present.map((p, idx) => (
                    <span
                      key={`${p.name}-${idx}`}
                      title={p.reason}
                      className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800"
                    >
                      {p.name}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
};
