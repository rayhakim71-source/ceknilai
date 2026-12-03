// ATURAN BAKU: lihat designSystem. UI harus selalu minimalis, bersih, dan tanpa teks petunjuk.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useToast } from '../../components/shared/ToastProvider';
import { buildAppsScriptCode } from '../../constants/appsScriptTemplate';
import {
  fetchStaffSettings,
  pullRemoteData,
  saveStaffSettings,
  syncCollection,
  testSyncConnection,
} from '../../services/api';
import type { SheetNamesConfig, StaffSettings } from '../../types/portal';

interface SinkronisasiPageProps {
  primaryColor: string;
}

const DRAFT_SYNC_KEY = 'cns_draft_sinkronisasi';

function formatSyncTime(iso: string): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function SinkronisasiPage({ primaryColor }: SinkronisasiPageProps) {
  const { showToast } = useToast();

  const [saved, setSaved] = useState<StaffSettings | null>(null);
  const [appsScriptUrl, setAppsScriptUrl] = useState('');
  const [appsScriptToken, setAppsScriptToken] = useState('');
  const [driveFolderId, setDriveFolderId] = useState('');
  const [spreadsheetId, setSpreadsheetId] = useState('');
  const [sheetNames, setSheetNames] = useState<SheetNamesConfig>({
    siswa: 'Siswa',
    ujian: 'Ujian',
    nilai: 'Nilai',
    pengaturan: 'Pengaturan',
    akun: 'Akun',
    log: 'Log',
  });

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [saving, setSaving] = useState(false);

  const [connectionStatus, setConnectionStatus] = useState<'' | 'Terhubung' | 'Gagal'>('');
  const [connectionError, setConnectionError] = useState('');
  const [testing, setTesting] = useState(false);
  const [syncingKey, setSyncingKey] = useState<string | null>(null);
  const [pulling, setPulling] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const data = await fetchStaffSettings();
      setSaved(data);

      let draft: Partial<StaffSettings> | null = null;
      try {
        const raw = localStorage.getItem(DRAFT_SYNC_KEY);
        if (raw) draft = JSON.parse(raw) as Partial<StaffSettings>;
      } catch {
        draft = null;
      }

      setAppsScriptUrl(draft?.appsScriptUrl ?? data.appsScriptUrl);
      setAppsScriptToken(draft?.appsScriptToken ?? data.appsScriptToken);
      setDriveFolderId(draft?.driveFolderId ?? data.driveFolderId);
      setSpreadsheetId(draft?.spreadsheetId ?? data.spreadsheetId);
      setSheetNames(draft?.sheetNames ?? data.sheetNames);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const hasChanges = Boolean(
    saved &&
      (appsScriptUrl !== saved.appsScriptUrl ||
        appsScriptToken !== saved.appsScriptToken ||
        driveFolderId !== saved.driveFolderId ||
        spreadsheetId !== saved.spreadsheetId ||
        JSON.stringify(sheetNames) !== JSON.stringify(saved.sheetNames))
  );

  useEffect(() => {
    if (!saved) return;
    if (hasChanges) {
      try {
        localStorage.setItem(
          DRAFT_SYNC_KEY,
          JSON.stringify({
            appsScriptUrl,
            appsScriptToken,
            driveFolderId,
            spreadsheetId,
            sheetNames,
          })
        );
      } catch {
        // ignore
      }
    } else {
      try {
        localStorage.removeItem(DRAFT_SYNC_KEY);
      } catch {
        // ignore
      }
    }
  }, [saved, hasChanges, appsScriptUrl, appsScriptToken, driveFolderId, spreadsheetId, sheetNames]);

  const scriptCode = useMemo(
    () =>
      buildAppsScriptCode({
        token: appsScriptToken,
        driveFolderId,
        spreadsheetId,
        sheets: sheetNames,
      }),
    [appsScriptToken, driveFolderId, spreadsheetId, sheetNames]
  );

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(scriptCode);
      showToast('Berhasil disalin');
    } catch {
      showToast('Gagal menyalin', 'error');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!saved) return;
    const patch: Partial<StaffSettings> = {};
    if (appsScriptUrl !== saved.appsScriptUrl) patch.appsScriptUrl = appsScriptUrl.trim();
    if (appsScriptToken !== saved.appsScriptToken) patch.appsScriptToken = appsScriptToken.trim();
    if (driveFolderId !== saved.driveFolderId) patch.driveFolderId = driveFolderId.trim();
    if (spreadsheetId !== saved.spreadsheetId) patch.spreadsheetId = spreadsheetId.trim();
    if (JSON.stringify(sheetNames) !== JSON.stringify(saved.sheetNames)) {
      patch.sheetNames = sheetNames;
    }

    setSaving(true);
    try {
      const updated = await saveStaffSettings(patch);
      setSaved(updated);
      try {
        localStorage.removeItem(DRAFT_SYNC_KEY);
      } catch {
        // ignore
      }
      showToast('Berhasil disimpan');
    } catch {
      showToast('Gagal menyimpan', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleTestConnection = async () => {
    setTesting(true);
    setConnectionError('');
    try {
      const res = await testSyncConnection({
        appsScriptUrl,
        appsScriptToken,
      });
      setConnectionStatus(res.connected ? 'Terhubung' : 'Gagal');
      if (!res.connected && res.error) {
        setConnectionError(res.error);
      }
    } catch {
      setConnectionStatus('Gagal');
      setConnectionError('Gagal terhubung');
    } finally {
      setTesting(false);
    }
  };

  const handleSyncCollection = async (collection: 'siswa' | 'ujian' | 'nilai') => {
    setSyncingKey(collection);
    try {
      const res = await syncCollection(collection);
      setSaved((prev) =>
        prev
          ? {
              ...prev,
              lastSync: { ...prev.lastSync, [collection]: res.syncedAt },
            }
          : prev
      );
      showToast('Berhasil disinkronkan');
    } catch {
      showToast('Gagal sinkronisasi', 'error');
    } finally {
      setSyncingKey(null);
    }
  };

  const handlePull = async () => {
    setPulling(true);
    try {
      await pullRemoteData();
      showToast('Berhasil disimpan');
    } catch {
      showToast('Gagal sinkronisasi', 'error');
    } finally {
      setPulling(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-5">
        <div className="h-8 w-44 bg-slate-200 rounded-[8px] animate-pulse" />
        <div className="h-64 bg-white rounded-[10px] border border-slate-200 animate-pulse" />
      </div>
    );
  }

  if (error || !saved) {
    return (
      <div className="bg-white rounded-[10px] border border-slate-200 p-8 text-center space-y-4">
        <p className="text-base font-medium text-[#0F172A]">Gagal memuat</p>
        <button
          type="button"
          onClick={() => void load()}
          className="min-h-[44px] px-5 rounded-[10px] border border-slate-300 text-sm font-medium text-[#0F172A]"
        >
          Coba Lagi
        </button>
      </div>
    );
  }

  const collections: Array<{ key: 'siswa' | 'ujian' | 'nilai'; label: string }> = [
    { key: 'siswa', label: 'Siswa' },
    { key: 'ujian', label: 'Ujian' },
    { key: 'nilai', label: 'Nilai' },
  ];

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold font-[Poppins]" style={{ color: primaryColor }}>
        Sinkronisasi
      </h1>

      {/* 1. Kotak Kode */}
      <section className="bg-white rounded-[10px] border border-slate-200 p-5 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-[#0F172A] font-[Poppins]">Kode</h2>
          <button
            type="button"
            onClick={() => void handleCopyCode()}
            className="min-h-[44px] px-4 rounded-[10px] border border-slate-300 bg-white text-sm font-medium text-[#0F172A] hover:bg-slate-50"
          >
            Salin Kode
          </button>
        </div>

        <pre className="w-full max-h-72 overflow-auto rounded-[10px] bg-slate-900 text-slate-100 p-4 text-xs font-mono leading-relaxed">
          <code>{scriptCode}</code>
        </pre>
      </section>

      {/* 2. Kolom Pengaturan & Tombol Simpan */}
      <form
        onSubmit={handleSave}
        className="bg-white rounded-[10px] border border-slate-200 p-5 space-y-4"
      >
        <h2 className="text-base font-semibold text-[#0F172A] font-[Poppins]">Konfigurasi</h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="md:col-span-2">
            <label htmlFor="sync-url" className="block text-sm font-medium text-[#0F172A] mb-1">
              URL Web App
            </label>
            <input
              id="sync-url"
              type="url"
              value={appsScriptUrl}
              onChange={(e) => setAppsScriptUrl(e.target.value)}
              placeholder="https://script.google.com/macros/s/.../exec"
              className="w-full min-h-[48px] px-3.5 text-base rounded-[10px] border border-slate-300 bg-white text-[#0F172A]"
            />
          </div>

          <div>
            <label htmlFor="sync-token" className="block text-sm font-medium text-[#0F172A] mb-1">
              Token
            </label>
            <input
              id="sync-token"
              type="password"
              value={appsScriptToken}
              onChange={(e) => setAppsScriptToken(e.target.value)}
              className="w-full min-h-[48px] px-3.5 text-base rounded-[10px] border border-slate-300 bg-white text-[#0F172A]"
            />
          </div>

          <div>
            <label htmlFor="sync-folder" className="block text-sm font-medium text-[#0F172A] mb-1">
              ID Folder Drive
            </label>
            <input
              id="sync-folder"
              type="text"
              value={driveFolderId}
              onChange={(e) => setDriveFolderId(e.target.value)}
              className="w-full min-h-[48px] px-3.5 text-base rounded-[10px] border border-slate-300 bg-white text-[#0F172A]"
            />
          </div>

          <div className="md:col-span-2">
            <label htmlFor="sync-ss" className="block text-sm font-medium text-[#0F172A] mb-1">
              ID Spreadsheet
            </label>
            <input
              id="sync-ss"
              type="text"
              value={spreadsheetId}
              onChange={(e) => setSpreadsheetId(e.target.value)}
              className="w-full min-h-[48px] px-3.5 text-base rounded-[10px] border border-slate-300 bg-white text-[#0F172A]"
            />
          </div>
        </div>

        <div className="pt-2 border-t border-slate-200 space-y-3">
          <h3 className="text-sm font-semibold text-[#0F172A]">Nama Sheet</h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {(
              [
                ['siswa', 'Siswa'],
                ['ujian', 'Ujian'],
                ['nilai', 'Nilai'],
                ['pengaturan', 'Pengaturan'],
                ['akun', 'Akun'],
                ['log', 'Log'],
              ] as Array<[keyof SheetNamesConfig, string]>
            ).map(([key, label]) => (
              <div key={key}>
                <label htmlFor={`sheet-${key}`} className="block text-xs font-medium text-slate-600 mb-1">
                  {label}
                </label>
                <input
                  id={`sheet-${key}`}
                  type="text"
                  value={sheetNames[key]}
                  onChange={(e) =>
                    setSheetNames((prev) => ({ ...prev, [key]: e.target.value }))
                  }
                  className="w-full min-h-[44px] px-3 text-sm rounded-[10px] border border-slate-300 bg-white text-[#0F172A]"
                />
              </div>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <div className="flex items-center gap-3">
            <button
              type="button"
              disabled={testing}
              onClick={() => void handleTestConnection()}
              className="min-h-[44px] px-4 rounded-[10px] border border-slate-300 bg-white text-sm font-medium text-[#0F172A] hover:bg-slate-50 disabled:opacity-50"
            >
              Uji Koneksi
            </button>
            {connectionStatus && (
              <span
                className={`text-sm font-semibold ${
                  connectionStatus === 'Terhubung' ? 'text-green-700' : 'text-red-600'
                }`}
              >
                {connectionStatus}
                {connectionStatus === 'Gagal' && connectionError ? ` (${connectionError})` : ''}
              </span>
            )}
          </div>

          <button
            type="submit"
            disabled={!hasChanges || saving}
            className="w-full sm:w-auto min-h-[48px] px-6 rounded-[10px] bg-[#F59E0B] text-base font-semibold text-[#0F172A] hover:bg-[#D97706] hover:text-white transition-colors disabled:opacity-50"
          >
            Simpan
          </button>
        </div>
      </form>

      {/* 3. Koleksi Data */}
      <section className="bg-white rounded-[10px] border border-slate-200 p-5 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-[#0F172A] font-[Poppins]">Data</h2>
          <button
            type="button"
            disabled={pulling}
            onClick={() => void handlePull()}
            className="min-h-[44px] px-4 rounded-[10px] border border-slate-300 bg-white text-sm font-medium text-[#0F172A] hover:bg-slate-50 disabled:opacity-50"
          >
            Tarik Data
          </button>
        </div>

        <div className="divide-y divide-slate-200">
          {collections.map((col) => (
            <div
              key={col.key}
              className="py-3.5 first:pt-1 last:pb-1 flex items-center justify-between gap-4"
            >
              <div className="min-w-0">
                <p className="text-base font-medium text-[#0F172A]">{col.label}</p>
                <p className="text-xs text-slate-500 tabular-nums">
                  {formatSyncTime(saved.lastSync[col.key])}
                </p>
              </div>
              <button
                type="button"
                disabled={syncingKey === col.key}
                onClick={() => void handleSyncCollection(col.key)}
                className="min-h-[44px] px-4 rounded-[10px] border border-slate-300 bg-white text-sm font-medium text-[#0F172A] hover:bg-slate-50 disabled:opacity-50 shrink-0"
              >
                Sinkronkan
              </button>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
