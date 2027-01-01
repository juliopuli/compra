import React, { useRef, useState } from 'react';
import {
  Camera,
  ImagePlus,
  Sparkles,
  Trash2,
  Plus,
  Check,
  Edit3,
  X,
  RefreshCw,
  Refrigerator,
} from 'lucide-react';
import type { AppSettings, BaselineItem, BaselinePhoto } from '../types';
import { CATEGORIES, FRIDGE_ZONES } from '../types';
import { callAnalyzeBaselineApi } from '../api';
import { compressImageToDataUrl } from '../utils/imageCompress';

interface BaselineViewProps {
  photos: BaselinePhoto[];
  items: BaselineItem[];
  settings: AppSettings;
  onPhotosChange: (photos: BaselinePhoto[]) => Promise<void>;
  onItemsChange: (items: BaselineItem[]) => Promise<void>;
  onDataChange: (photos: BaselinePhoto[], items: BaselineItem[]) => Promise<void>;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

function mergeDetectedItems(
  existing: BaselineItem[],
  detected: { name: string; category?: string; quantity?: string; notes?: string }[],
  demo: boolean
): { merged: BaselineItem[]; addedCount: number } {
  const existingLower = new Set(existing.map((i) => i.name.trim().toLowerCase()));
  const next = [...existing];
  let addedCount = 0;

  for (const item of detected) {
    const cleanName = String(item.name || '').trim();
    if (!cleanName || existingLower.has(cleanName.toLowerCase())) continue;
    existingLower.add(cleanName.toLowerCase());
    next.push({
      id: `ai-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: cleanName,
      category: item.category || 'Otros',
      quantity: item.quantity || '1 ud',
      notes: item.notes || '',
      active: true,
      source: demo ? 'demo' : 'ai',
    });
    addedCount++;
  }

  return { merged: next, addedCount };
}

export const BaselineView: React.FC<BaselineViewProps> = ({
  photos,
  items,
  settings,
  onPhotosChange,
  onItemsChange,
  onDataChange,
  onNotify,
}) => {
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  const [selectedZone, setSelectedZone] = useState('General');
  const [uploading, setUploading] = useState(false);
  const [reanalyzing, setReanalyzing] = useState(false);

  // Add item form
  const [addingItem, setAddingItem] = useState(false);
  const [newName, setNewName] = useState('');
  const [newQty, setNewQty] = useState('1 ud');
  const [newCategory, setNewCategory] = useState<string>('Lácteos');
  const [newNotes, setNewNotes] = useState('');

  // Edit item state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<Partial<BaselineItem>>({});

  async function handleFilesSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    setUploading(true);
    try {
      const compressedDataUrls = await Promise.all(
        files.slice(0, 6).map((f) => compressImageToDataUrl(f))
      );

      const newPhotos: BaselinePhoto[] = compressedDataUrls.map((dataUrl, idx) => ({
        id: `photo-${Date.now()}-${idx}`,
        url: dataUrl,
        zone: selectedZone,
        label: '',
        createdAt: new Date().toISOString(),
      }));

      const nextPhotos = [...photos, ...newPhotos];
      await onPhotosChange(nextPhotos);

      const analysis = await callAnalyzeBaselineApi({
        photos: newPhotos,
        existingItems: items,
        settings,
      });

      const { merged } = mergeDetectedItems(items, analysis.items, analysis.demo);
      await onDataChange(nextPhotos, merged);

      if (analysis.demo) {
        onNotify('Fotos guardadas en tu dispositivo. Lista rellenada en modo demo.', 'info');
      } else {
        onNotify(
          `Foto${files.length > 1 ? 's' : ''} guardada${files.length > 1 ? 's' : ''} y básicos actualizados con IA.`,
          'success'
        );
      }
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'Error al procesar las fotos', 'error');
    } finally {
      setUploading(false);
    }
  }

  async function handleDeletePhoto(id: string) {
    const next = photos.filter((p) => p.id !== id);
    await onPhotosChange(next);
    onNotify('Foto de referencia eliminada', 'info');
  }

  async function handleReanalyze() {
    if (photos.length === 0) return;
    setReanalyzing(true);
    try {
      const analysis = await callAnalyzeBaselineApi({
        photos: photos.slice(0, 4),
        existingItems: items,
        settings,
      });
      const { merged, addedCount } = mergeDetectedItems(items, analysis.items, analysis.demo);
      await onItemsChange(merged);
      onNotify(
        addedCount > 0
          ? `Se añadieron ${addedCount} básicos nuevos desde tus fotos.`
          : 'Tus fotos ya estaban al día, no se detectaron básicos nuevos.',
        'success'
      );
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'Error al re-analizar', 'error');
    } finally {
      setReanalyzing(false);
    }
  }

  async function handleAddManualItem(e: React.FormEvent) {
    e.preventDefault();
    const clean = newName.trim();
    if (!clean) return;

    const next: BaselineItem[] = [
      {
        id: `manual-${Date.now()}`,
        name: clean,
        category: newCategory,
        quantity: newQty.trim() || '1 ud',
        notes: newNotes.trim(),
        active: true,
        source: 'manual',
      },
      ...items,
    ];
    setNewName('');
    setNewQty('1 ud');
    setNewNotes('');
    setAddingItem(false);
    await onItemsChange(next);
    onNotify(`"${clean}" añadido a tu lista base`, 'success');
  }

  function startEdit(item: BaselineItem) {
    setEditingId(item.id);
    setEditDraft({ ...item });
  }

  async function saveEdit() {
    if (!editingId) return;
    const next = items.map((item) =>
      item.id === editingId
        ? {
            ...item,
            name: (editDraft.name || item.name).trim(),
            quantity: (editDraft.quantity || '').trim() || '1 ud',
            category: editDraft.category || item.category,
            notes: (editDraft.notes || '').trim(),
          }
        : item
    );
    setEditingId(null);
    await onItemsChange(next);
  }

  async function toggleActive(id: string) {
    const next = items.map((i) => (i.id === id ? { ...i, active: !i.active } : i));
    await onItemsChange(next);
  }

  async function removeItem(id: string) {
    const next = items.filter((i) => i.id !== id);
    await onItemsChange(next);
  }

  const grouped = CATEGORIES.map((cat) => ({
    category: cat,
    items: items.filter((i) => (i.category || 'Otros') === cat),
  })).filter((g) => g.items.length > 0);

  const otherItems = items.filter((i) => !CATEGORIES.includes(i.category as never));
  if (otherItems.length > 0) {
    grouped.push({ category: 'Otros', items: otherItems });
  }

  const activeCount = items.filter((i) => i.active !== false).length;

  return (
    <div className="space-y-6 pb-8">
      {/* Photos Section */}
      <section className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-slate-200/80">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Fotos de referencia</h2>
            <p className="mt-0.5 text-sm text-slate-500">
              Sube 1 o varias fotos de tu nevera llena. Se guardan de forma privada en tu dispositivo.
            </p>
          </div>
          {photos.length > 0 && (
            <button
              type="button"
              onClick={handleReanalyze}
              disabled={reanalyzing}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-100 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${reanalyzing ? 'animate-spin' : ''}`} />
              Re-analizar
            </button>
          )}
        </div>

        {/* Zone selector */}
        <div className="mt-4 flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          {FRIDGE_ZONES.map((zone) => (
            <button
              key={zone}
              type="button"
              onClick={() => setSelectedZone(zone)}
              className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium transition ${
                selectedZone === zone
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {zone}
            </button>
          ))}
        </div>

        {/* Upload buttons */}
        <div className="mt-3 grid grid-cols-2 gap-2.5">
          <button
            type="button"
            disabled={uploading}
            onClick={() => cameraInputRef.current?.click()}
            className="flex items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition active:scale-[0.98] hover:bg-emerald-700 disabled:opacity-60"
          >
            <Camera className="h-4 w-4" />
            {uploading ? 'Analizando...' : 'Hacer foto'}
          </button>
          <button
            type="button"
            disabled={uploading}
            onClick={() => galleryInputRef.current?.click()}
            className="flex items-center justify-center gap-2 rounded-2xl bg-slate-100 px-4 py-3 text-sm font-semibold text-slate-800 transition active:scale-[0.98] hover:bg-slate-200 disabled:opacity-60"
          >
            <ImagePlus className="h-4 w-4" />
            Galería
          </button>
        </div>

        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={handleFilesSelected}
        />
        <input
          ref={galleryInputRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={handleFilesSelected}
        />

        {/* Photo grid */}
        {photos.length === 0 ? (
          <div className="mt-4 flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-8 text-center">
            <Refrigerator className="h-9 w-9 text-slate-300" />
            <p className="mt-2 text-sm font-medium text-slate-700">Aún no hay fotos de referencia</p>
            <p className="mt-1 max-w-xs text-xs text-slate-500">
              Haz una foto de tu nevera después de hacer la compra y la IA detectará automáticamente tus básicos.
            </p>
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
            {photos.map((photo) => (
              <div
                key={photo.id}
                className="group relative overflow-hidden rounded-2xl bg-slate-100 aspect-[4/3] ring-1 ring-slate-200"
              >
                <img
                  src={photo.url}
                  alt={photo.zone}
                  className="h-full w-full object-cover"
                  loading="lazy"
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 via-black/30 to-transparent p-2.5">
                  <span className="inline-block rounded-full bg-white/20 px-2 py-0.5 text-[11px] font-medium text-white backdrop-blur-sm">
                    {photo.zone || 'General'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeletePhoto(photo.id)}
                  aria-label="Eliminar foto"
                  className="absolute right-2 top-2 rounded-full bg-black/55 p-1.5 text-white backdrop-blur-sm transition hover:bg-rose-600"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Baseline Items Section */}
      <section className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-slate-200/80">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Básicos de mi nevera</h2>
            <p className="text-xs text-slate-500">
              {activeCount} activos de {items.length} productos · Edita o desactiva los que no necesites
            </p>
          </div>
          <button
            type="button"
            onClick={() => setAddingItem((v) => !v)}
            className="inline-flex items-center gap-1 rounded-full bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <Plus className="h-3.5 w-3.5" />
            Añadir
          </button>
        </div>

        {addingItem && (
          <form
            onSubmit={handleAddManualItem}
            className="mt-4 space-y-2.5 rounded-2xl bg-slate-50 p-3.5 ring-1 ring-slate-200"
          >
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <input
                type="text"
                required
                placeholder="Producto (ej. Leche semidesnatada)"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-emerald-500"
              />
              <input
                type="text"
                placeholder="Cantidad habitual (ej. 2 cartones)"
                value={newQty}
                onChange={(e) => setNewQty(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-emerald-500"
              />
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <select
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-emerald-500"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
              <input
                type="text"
                placeholder="Ubicación o nota (opcional)"
                value={newNotes}
                onChange={(e) => setNewNotes(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-emerald-500"
              />
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setAddingItem(false)}
                className="rounded-xl px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-200"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="rounded-xl bg-emerald-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                Guardar básico
              </button>
            </div>
          </form>
        )}

        {items.length === 0 ? (
          <div className="mt-4 rounded-2xl bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">
            <Sparkles className="mx-auto mb-2 h-6 w-6 text-emerald-500" />
            Cuando subas fotos de tu nevera llena, aquí aparecerá tu inventario editable. También puedes añadir productos manualmente.
          </div>
        ) : (
          <div className="mt-4 space-y-5">
            {grouped.map((group) => (
              <div key={group.category}>
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                  {group.category}
                </h3>
                <div className="divide-y divide-slate-100 rounded-2xl border border-slate-100 bg-slate-50/40">
                  {group.items.map((item) => {
                    const isEditing = editingId === item.id;
                    if (isEditing) {
                      return (
                        <div key={item.id} className="space-y-2 p-3 bg-white rounded-2xl">
                          <div className="grid grid-cols-2 gap-2">
                            <input
                              type="text"
                              value={editDraft.name || ''}
                              onChange={(e) => setEditDraft({ ...editDraft, name: e.target.value })}
                              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm"
                            />
                            <input
                              type="text"
                              value={editDraft.quantity || ''}
                              onChange={(e) => setEditDraft({ ...editDraft, quantity: e.target.value })}
                              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm"
                            />
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <select
                              value={editDraft.category || 'Otros'}
                              onChange={(e) => setEditDraft({ ...editDraft, category: e.target.value })}
                              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm"
                            >
                              {CATEGORIES.map((c) => (
                                <option key={c} value={c}>
                                  {c}
                                </option>
                              ))}
                            </select>
                            <input
                              type="text"
                              placeholder="Nota..."
                              value={editDraft.notes || ''}
                              onChange={(e) => setEditDraft({ ...editDraft, notes: e.target.value })}
                              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm"
                            />
                          </div>
                          <div className="flex justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                            >
                              <X className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={saveEdit}
                              className="rounded-lg bg-emerald-600 px-3 py-1 text-xs font-semibold text-white"
                            >
                              Guardar
                            </button>
                          </div>
                        </div>
                      );
                    }

                    return (
                      <div
                        key={item.id}
                        className={`flex items-center gap-3 px-3 py-2.5 transition ${
                          item.active === false ? 'opacity-50' : ''
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => toggleActive(item.id)}
                          aria-label={item.active === false ? 'Activar producto' : 'Desactivar producto'}
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition ${
                            item.active !== false
                              ? 'border-emerald-600 bg-emerald-600 text-white'
                              : 'border-slate-300 bg-white'
                          }`}
                        >
                          {item.active !== false && <Check className="h-3 w-3 stroke-[3]" />}
                        </button>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span
                              className={`truncate text-sm font-medium ${
                                item.active === false ? 'line-through text-slate-400' : 'text-slate-900'
                              }`}
                            >
                              {item.name}
                            </span>
                            {item.quantity && (
                              <span className="shrink-0 rounded-md bg-slate-200/70 px-1.5 py-0.5 text-[11px] font-medium text-slate-600">
                                {item.quantity}
                              </span>
                            )}
                          </div>
                          {item.notes && (
                            <p className="truncate text-xs text-slate-400">{item.notes}</p>
                          )}
                        </div>

                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() => startEdit(item)}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200/60 hover:text-slate-700"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeItem(item.id)}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
