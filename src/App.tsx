import React, { useCallback, useEffect, useState } from 'react';
import { Camera, Refrigerator, History, Settings } from 'lucide-react';
import type { AppStatus, BaselineItem, BaselinePhoto, ScanRecord } from './types';
import { fetchBaseline, fetchHistory, fetchStatus } from './api';
import { ScanView } from './components/ScanView';
import { BaselineView } from './components/BaselineView';
import { HistoryView } from './components/HistoryView';
import { SettingsView } from './components/SettingsView';

type Tab = 'scan' | 'baseline' | 'history' | 'settings';

export function App() {
  const [tab, setTab] = useState<Tab>('scan');
  const [status, setStatus] = useState<AppStatus | null>(null);
  const [photos, setPhotos] = useState<BaselinePhoto[]>([]);
  const [items, setItems] = useState<BaselineItem[]>([]);
  const [history, setHistory] = useState<ScanRecord[]>([]);
  const [activeScan, setActiveScan] = useState<ScanRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' | 'info' } | null>(
    null
  );

  const notify = useCallback((msg: string, type: 'success' | 'error' | 'info' = 'info') => {
    setToast({ msg, type });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(id);
  }, [toast]);

  const refreshStatus = useCallback(async () => {
    const s = await fetchStatus();
    setStatus(s);
  }, []);

  useEffect(() => {
    async function loadAll() {
      try {
        const [s, b, h] = await Promise.all([fetchStatus(), fetchBaseline(), fetchHistory()]);
        setStatus(s);
        setPhotos(b.photos);
        setItems(b.items);
        setHistory(h.history);
        if (h.history.length > 0) {
          setActiveScan(h.history[0]);
        }
        // If user has no baseline yet, start on Mi Nevera so setup is obvious
        if (b.photos.length === 0 && b.items.length === 0) {
          setTab('baseline');
        }
      } catch (err) {
        notify(
          err instanceof Error ? err.message : 'No se pudo conectar con el servidor',
          'error'
        );
      } finally {
        setLoading(false);
      }
    }
    loadAll();
  }, [notify]);

  const hasBaseline = photos.length > 0 || items.some((i) => i.active !== false);

  const navItems: { id: Tab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'scan', label: 'Escanear', icon: Camera },
    { id: 'baseline', label: 'Mi Nevera', icon: Refrigerator },
    { id: 'history', label: 'Historial', icon: History },
    { id: 'settings', label: 'Ajustes', icon: Settings },
  ];

  return (
    <div className="min-h-dvh bg-slate-100/90 text-slate-900">
      {/* Sticky top header */}
      <header className="sticky top-0 z-30 border-b border-slate-200/70 bg-white/85 backdrop-blur-xl pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex max-w-xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-emerald-600 text-white shadow-sm">
              <Refrigerator className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-bold tracking-tight text-slate-900 leading-tight">
                Nevera Lista
              </h1>
              <p className="text-[11px] font-medium text-slate-500">
                {items.filter((i) => i.active !== false).length} básicos · {photos.length} foto
                {photos.length === 1 ? '' : 's'} base
              </p>
            </div>
          </div>

          {status && !status.hasApiKey && (
            <button
              type="button"
              onClick={() => setTab('settings')}
              className="rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-semibold text-amber-800 hover:bg-amber-200"
            >
              Modo Demo
            </button>
          )}
        </div>
      </header>

      {/* Toast notification */}
      {toast && (
        <div className="fixed left-1/2 top-16 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2">
          <div
            className={`rounded-2xl px-4 py-3 text-sm font-medium shadow-lg ring-1 backdrop-blur-md ${
              toast.type === 'error'
                ? 'bg-rose-600 text-white ring-rose-500'
                : toast.type === 'success'
                ? 'bg-slate-900 text-white ring-slate-800'
                : 'bg-white/95 text-slate-800 ring-slate-200'
            }`}
          >
            {toast.msg}
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="mx-auto max-w-xl px-4 pt-4 pb-24">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-20 text-slate-400">
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-emerald-600 border-t-transparent" />
            <p className="mt-3 text-sm">Cargando tu nevera...</p>
          </div>
        ) : (
          <>
            {tab === 'scan' && status && (
              <ScanView
                hasBaseline={hasBaseline}
                settings={status.settings}
                activeScan={activeScan}
                onScanComplete={(scan) => {
                  setActiveScan(scan);
                  setHistory((prev) => [scan, ...prev]);
                }}
                onGoToBaseline={() => setTab('baseline')}
                onGoToSettings={() => setTab('settings')}
                onNotify={notify}
              />
            )}

            {tab === 'baseline' && (
              <BaselineView
                photos={photos}
                items={items}
                onDataChange={(nextPhotos, nextItems) => {
                  setPhotos(nextPhotos);
                  setItems(nextItems);
                }}
                onNotify={notify}
              />
            )}

            {tab === 'history' && (
              <HistoryView
                history={history}
                onHistoryChange={setHistory}
                onOpenScan={(scan) => {
                  setActiveScan(scan);
                  setTab('scan');
                }}
                onNotify={notify}
              />
            )}

            {tab === 'settings' && status && (
              <SettingsView
                status={status}
                onStatusRefresh={refreshStatus}
                onNotify={notify}
              />
            )}
          </>
        )}
      </main>

      {/* Bottom Tab Bar (iOS style) */}
      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200/80 bg-white/90 backdrop-blur-xl pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto grid max-w-xl grid-cols-4 px-2 py-1.5">
          {navItems.map(({ id, label, icon: Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`flex flex-col items-center justify-center gap-0.5 rounded-2xl py-1.5 transition ${
                  active ? 'text-emerald-600' : 'text-slate-400 hover:text-slate-600'
                }`}
              >
                <Icon className={`h-5 w-5 ${active ? 'stroke-[2.4]' : 'stroke-[1.8]'}`} />
                <span className="text-[11px] font-semibold">{label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

export default App;
