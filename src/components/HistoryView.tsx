import React from 'react';
import { Clock, Trash2, ArrowUpRight, History } from 'lucide-react';
import type { ScanRecord } from '../types';
import { deleteHistoryItem } from '../api';

interface HistoryViewProps {
  history: ScanRecord[];
  onHistoryChange: (history: ScanRecord[]) => void;
  onOpenScan: (scan: ScanRecord) => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  history,
  onHistoryChange,
  onOpenScan,
  onNotify,
}) => {
  async function handleDelete(id: string) {
    try {
      const res = await deleteHistoryItem(id);
      onHistoryChange(res.history);
      onNotify('Escaneo eliminado del historial', 'info');
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'Error al eliminar', 'error');
    }
  }

  function formatDate(iso: string) {
    try {
      return new Intl.DateTimeFormat('es-ES', {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(iso));
    } catch {
      return iso;
    }
  }

  if (history.length === 0) {
    return (
      <div className="rounded-3xl bg-white p-8 text-center shadow-sm ring-1 ring-slate-200/80">
        <History className="mx-auto h-10 w-10 text-slate-300" />
        <h2 className="mt-3 text-base font-semibold text-slate-800">Sin escaneos recientes</h2>
        <p className="mt-1 text-sm text-slate-500">
          Aquí se guardarán tus últimos análisis de la nevera para que puedas recuperar o reenviar cualquier lista.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3 pb-8">
      {history.map((scan) => (
        <article
          key={scan.id}
          className="rounded-3xl bg-white p-4 shadow-sm ring-1 ring-slate-200/80"
        >
          <div className="flex gap-3">
            {scan.photoUrls[0] && (
              <img
                src={scan.photoUrls[0]}
                alt="Escaneo"
                className="h-16 w-16 shrink-0 rounded-2xl object-cover ring-1 ring-slate-200"
              />
            )}
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-400">
                  <Clock className="h-3.5 w-3.5" />
                  {formatDate(scan.createdAt)}
                </span>
                <button
                  type="button"
                  onClick={() => handleDelete(scan.id)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  aria-label="Eliminar escaneo"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
              <p className="mt-1 line-clamp-2 text-sm text-slate-700">{scan.summary}</p>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <div className="flex gap-1.5">
                  <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-600">
                    {scan.missing.length} faltan
                  </span>
                  {scan.low.length > 0 && (
                    <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700">
                      {scan.low.length} poco
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onOpenScan(scan)}
                  className="inline-flex items-center gap-1 rounded-full bg-slate-900 px-3 py-1 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  Abrir lista
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        </article>
      ))}
    </div>
  );
};
