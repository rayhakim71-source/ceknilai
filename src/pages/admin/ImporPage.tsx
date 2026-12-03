// ATURAN BAKU: lihat designSystem. UI harus selalu minimalis, bersih, dan tanpa teks petunjuk.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { AutoTextarea } from '../../components/shared/AutoTextarea';
import { useToast } from '../../components/shared/ToastProvider';
import {
  applyImportRows,
  deleteSavedCsv,
  fetchSavedCsvContent,
  fetchSavedCsvs,
  previewImportRows,
  saveCsvToServer,
} from '../../services/api';
import type { ImportPreviewResult, ImportRowInput, SavedCsvSummary } from '../../types/portal';

interface ImporPageProps {
  primaryColor: string;
}

type TargetField =
  | 'nisn'
  | 'nama'
  | 'kelas'
  | 'mataPelajaran'
  | 'namaUjian'
  | 'nilai'
  | 'tanggal';

const TARGET_FIELDS: Array<{ key: TargetField; label: string; required: boolean }> = [
  { key: 'nisn', label: 'NISN *', required: true },
  { key: 'nama', label: 'Nama *', required: true },
  { key: 'kelas', label: 'Kelas *', required: true },
  { key: 'mataPelajaran', label: 'Mata Pelajaran', required: false },
  { key: 'namaUjian', label: 'Nama Ujian', required: false },
  { key: 'nilai', label: 'Nilai *', required: true },
  { key: 'tanggal', label: 'Tanggal', required: false },
];

function formatCsvDate(iso: string): string {
  if (!iso) return '';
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

function parseDelimitedText(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
  if (!clean) return [];

  const firstLine = clean.split('\n')[0] || '';
  const tabCount = (firstLine.match(/\t/g) || []).length;
  const semiCount = (firstLine.match(/;/g) || []).length;
  const commaCount = (firstLine.match(/,/g) || []).length;
  const delimiter = tabCount >= semiCount && tabCount >= commaCount && tabCount > 0
    ? '\t'
    : semiCount > commaCount
      ? ';'
      : ',';

  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    const next = clean[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\n') {
      row.push(cell.trim());
      if (row.some((c) => c !== '')) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  row.push(cell.trim());
  if (row.some((c) => c !== '')) rows.push(row);

  return rows;
}

function guessMapping(headers: string[]): Record<TargetField, number> {
  const findIdx = (patterns: string[]) =>
    headers.findIndex((h) => {
      const lower = h.toLowerCase();
      return patterns.some((p) => lower.includes(p));
    });

  return {
    nisn: findIdx(['nisn']),
    nama: findIdx(['nama siswa', 'nama']),
    kelas: findIdx(['kelas', 'rombel']),
    mataPelajaran: findIdx(['mata pelajaran', 'mapel', 'pelajaran']),
    namaUjian: findIdx(['nama ujian', 'ujian', 'judul']),
    nilai: findIdx(['nilai', 'skor', 'score']),
    tanggal: findIdx(['tanggal', 'tgl', 'timestamp', 'date']),
  };
}

export function ImporPage({ primaryColor }: ImporPageProps) {
  const { showToast } = useToast();
  const fileRef = useRef<HTMLInputElement | null>(null);

  const [tab, setTab] = useState<'csv' | 'paste'>('csv');
  const [fileName, setFileName] = useState('');
  const [rawText, setRawText] = useState('');
  const [isCsvSaved, setIsCsvSaved] = useState(false);
  const [savingCsv, setSavingCsv] = useState(false);
  const [savedCsvs, setSavedCsvs] = useState<SavedCsvSummary[]>([]);
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [mapping, setMapping] = useState<Record<TargetField, number>>({
    nisn: -1,
    nama: -1,
    kelas: -1,
    mataPelajaran: -1,
    namaUjian: -1,
    nilai: -1,
    tanggal: -1,
  });

  const [preview, setPreview] = useState<ImportPreviewResult | null>(null);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState('');

  const loadSavedCsvs = useCallback(async () => {
    try {
      const list = await fetchSavedCsvs();
      setSavedCsvs(list);
    } catch {
      // ignore initial list failure
    }
  }, []);

  useEffect(() => {
    void loadSavedCsvs();
  }, [loadSavedCsvs]);

  const parsed = useMemo(() => {
    const table = parseDelimitedText(rawText);
    if (table.length < 2) {
      return { headers: [] as string[], dataRows: [] as string[][] };
    }
    return {
      headers: table[0],
      dataRows: table.slice(1),
    };
  }, [rawText]);

  useEffect(() => {
    if (parsed.headers.length > 0) {
      setMapping(guessMapping(parsed.headers));
    }
  }, [parsed.headers]);

  const mappedRows: ImportRowInput[] = useMemo(() => {
    if (parsed.dataRows.length === 0) return [];
    const normalizeImportNisn = (raw: string): string => {
      let s = String(raw || '').trim().replace(/^'+/, '').trim();
      if (/^\d{8,9}$/.test(s)) {
        s = s.padStart(10, '0');
      }
      return s;
    };
    return parsed.dataRows.map((row) => ({
      nisn: mapping.nisn >= 0 ? normalizeImportNisn(row[mapping.nisn] || '') : '',
      nama: mapping.nama >= 0 ? row[mapping.nama] || '' : '',
      kelas: mapping.kelas >= 0 ? row[mapping.kelas] || '' : '',
      mataPelajaran: mapping.mataPelajaran >= 0 ? row[mapping.mataPelajaran] || 'Bahasa Inggris' : 'Bahasa Inggris',
      namaUjian: mapping.namaUjian >= 0 ? row[mapping.namaUjian] || 'Asesmen Sumatif Akhir Semester' : 'Asesmen Sumatif Akhir Semester',
      nilai: mapping.nilai >= 0 ? Number(row[mapping.nilai] || '') : Number.NaN,
      tanggal: mapping.tanggal >= 0 ? (row[mapping.tanggal] || '').slice(0, 10) : '',
    }));
  }, [parsed.dataRows, mapping]);

  useEffect(() => {
    let active = true;
    if (mappedRows.length === 0) {
      setPreview(null);
      return;
    }
    previewImportRows(mappedRows)
      .then((res) => {
        if (active) setPreview(res);
      })
      .catch(() => {
        if (active) setPreview(null);
      });
    return () => {
      active = false;
    };
  }, [mappedRows]);

  const handleFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    if (!file.name.toLowerCase().endsWith('.csv') && file.type !== 'text/csv') {
      setError('Gunakan berkas CSV');
      return;
    }
    const content = await file.text();
    setFileName(file.name);
    setRawText(content);
    setIsCsvSaved(false);
  };

  const handleClear = () => {
    setFileName('');
    setRawText('');
    setIsCsvSaved(false);
    setPreview(null);
    setError('');
  };

  const handleSaveCsv = async () => {
    if (!rawText.trim()) {
      setError('Belum ada data');
      return;
    }
    setSavingCsv(true);
    setError('');
    try {
      const targetName = fileName || `data-${new Date().toISOString().slice(0, 10)}.csv`;
      const saved = await saveCsvToServer({ fileName: targetName, content: rawText });
      setSavedCsvs((prev) => [
        {
          id: saved.id,
          fileName: saved.fileName,
          rowCount: saved.rowCount,
          uploadedAt: saved.uploadedAt,
        },
        ...prev,
      ]);
      setFileName(saved.fileName);
      setIsCsvSaved(true);
      showToast('Berhasil disimpan');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan');
    } finally {
      setSavingCsv(false);
    }
  };

  const handleOpenSavedCsv = async (id: string) => {
    setOpeningId(id);
    setError('');
    try {
      const detail = await fetchSavedCsvContent(id);
      setTab('csv');
      setFileName(detail.fileName);
      setRawText(detail.content);
      setIsCsvSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat');
    } finally {
      setOpeningId(null);
    }
  };

  const handleDeleteSavedCsv = async (id: string) => {
    setDeletingId(id);
    try {
      await deleteSavedCsv(id);
      setSavedCsvs((prev) => prev.filter((item) => item.id !== id));
      showToast('Berhasil dihapus');
    } catch {
      showToast('Gagal menghapus', 'error');
    } finally {
      setDeletingId(null);
    }
  };

  const handleCommitImport = async () => {
    if (mappedRows.length === 0) {
      setError('Belum ada data');
      return;
    }
    setImporting(true);
    setError('');
    try {
      await applyImportRows(mappedRows);
      showToast('Berhasil disimpan');
      handleClear();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengimpor');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold font-[Poppins]" style={{ color: primaryColor }}>
        Impor
      </h1>

      <section className="bg-white rounded-[10px] border border-slate-200 p-5 space-y-5">
        <div className="inline-flex rounded-[10px] border border-slate-200 bg-slate-50 p-1">
          <button
            type="button"
            onClick={() => setTab('csv')}
            className={`min-h-[40px] px-4 rounded-[8px] text-sm font-medium transition-colors whitespace-nowrap ${
              tab === 'csv' ? 'bg-white text-[#0F172A] shadow-sm' : 'text-slate-600 hover:text-[#0F172A]'
            }`}
          >
            Unggah CSV
          </button>
          <button
            type="button"
            onClick={() => setTab('paste')}
            className={`min-h-[40px] px-4 rounded-[8px] text-sm font-medium transition-colors whitespace-nowrap ${
              tab === 'paste' ? 'bg-white text-[#0F172A] shadow-sm' : 'text-slate-600 hover:text-[#0F172A]'
            }`}
          >
            Tempel Tabel
          </button>
        </div>

        {tab === 'csv' ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <input
                ref={fileRef}
                type="file"
                accept=".csv,text/csv"
                onChange={handleFilePick}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="min-h-[44px] px-5 rounded-[10px] border border-slate-300 bg-white text-sm font-medium text-[#0F172A] hover:bg-slate-50"
              >
                Pilih Dokumen
              </button>
              {fileName && (
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium text-[#0F172A]">{fileName}</span>
                  <button
                    type="button"
                    onClick={handleClear}
                    aria-label="Hapus berkas"
                    className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-[10px] text-red-600 hover:bg-red-50"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>

            {rawText.trim() !== '' && (
              <button
                type="button"
                disabled={savingCsv || isCsvSaved}
                onClick={() => void handleSaveCsv()}
                className="w-full sm:w-auto min-h-[44px] px-5 rounded-[10px] bg-[#F59E0B] text-sm font-semibold text-[#0F172A] hover:bg-[#D97706] hover:text-white transition-colors disabled:opacity-50"
              >
                Simpan
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <label htmlFor="paste-table" className="text-sm font-medium text-[#0F172A]">
                Data Tabel
              </label>
              {rawText && (
                <button
                  type="button"
                  onClick={handleClear}
                  className="min-h-[36px] px-3 rounded-[8px] text-sm font-medium text-red-600 hover:bg-red-50"
                >
                  Kosongkan
                </button>
              )}
            </div>
            <AutoTextarea
              id="paste-table"
              value={rawText}
              onChange={(val) => {
                setRawText(val);
                setIsCsvSaved(false);
              }}
              rows={3}
            />
            {rawText.trim() !== '' && (
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={savingCsv || isCsvSaved}
                  onClick={() => void handleSaveCsv()}
                  className="w-full sm:w-auto min-h-[44px] px-5 rounded-[10px] bg-[#F59E0B] text-sm font-semibold text-[#0F172A] hover:bg-[#D97706] hover:text-white transition-colors disabled:opacity-50"
                >
                  Simpan
                </button>
              </div>
            )}
          </div>
        )}

        {error && <p className="text-sm font-medium text-red-600">{error}</p>}
      </section>

      {savedCsvs.length > 0 && (
        <section className="bg-white rounded-[10px] border border-slate-200 p-5 space-y-3">
          <h2 className="text-base font-semibold text-[#0F172A] font-[Poppins]">Berkas Tersimpan</h2>
          <div className="divide-y divide-slate-200">
            {savedCsvs.map((item) => (
              <div
                key={item.id}
                className="py-3 first:pt-1 last:pb-1 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#0F172A] truncate">{item.fileName}</p>
                  <p className="text-xs text-slate-500 tabular-nums">
                    {item.rowCount} baris · {formatCsvDate(item.uploadedAt)}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={openingId === item.id}
                    onClick={() => void handleOpenSavedCsv(item.id)}
                    className="min-h-[40px] px-3.5 rounded-[10px] border border-slate-300 bg-white text-sm font-medium text-[#0F172A] hover:bg-slate-50 disabled:opacity-50"
                  >
                    Buka
                  </button>
                  <button
                    type="button"
                    disabled={deletingId === item.id}
                    onClick={() => void handleDeleteSavedCsv(item.id)}
                    aria-label="Hapus berkas"
                    className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-[10px] text-red-600 hover:bg-red-50 disabled:opacity-50"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {parsed.headers.length > 0 && (
        <section className="bg-white rounded-[10px] border border-slate-200 p-5 space-y-5">
          <h2 className="text-lg font-semibold text-[#0F172A] font-[Poppins]">Pemetaan Kolom</h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {TARGET_FIELDS.map((field) => (
              <div key={field.key}>
                <label
                  htmlFor={`map-${field.key}`}
                  className="block text-sm font-medium text-[#0F172A] mb-1"
                >
                  {field.label}
                </label>
                <select
                  id={`map-${field.key}`}
                  value={mapping[field.key]}
                  onChange={(e) =>
                    setMapping((prev) => ({ ...prev, [field.key]: Number(e.target.value) }))
                  }
                  className="w-full min-h-[48px] px-3 text-base rounded-[10px] border border-slate-300 bg-white text-[#0F172A]"
                >
                  <option value={-1}>-</option>
                  {parsed.headers.map((header, idx) => (
                    <option key={`${header}-${idx}`} value={idx}>
                      {header}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>

          {preview && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-200">
              <div className="p-3 rounded-[10px] bg-slate-50 border border-slate-200">
                <p className="text-xs text-slate-600">Siswa Baru</p>
                <p className="text-xl font-bold text-[#0F172A] tabular-nums">{preview.addedStudents}</p>
              </div>
              <div className="p-3 rounded-[10px] bg-slate-50 border border-slate-200">
                <p className="text-xs text-slate-600">Nilai Baru</p>
                <p className="text-xl font-bold text-[#0F172A] tabular-nums">{preview.addedGrades}</p>
              </div>
              <div className="p-3 rounded-[10px] bg-slate-50 border border-slate-200">
                <p className="text-xs text-slate-600">Diperbarui</p>
                <p className="text-xl font-bold text-[#0F172A] tabular-nums">{preview.updatedGrades}</p>
              </div>
              <div className="p-3 rounded-[10px] bg-slate-50 border border-slate-200">
                <p className="text-xs text-slate-600">Dilewati</p>
                <p className="text-xl font-bold text-red-600 tabular-nums">{preview.skipped}</p>
              </div>
            </div>
          )}

          <div className="flex justify-end pt-2">
            <button
              type="button"
              disabled={importing || mappedRows.length === 0}
              onClick={() => void handleCommitImport()}
              className="w-full sm:w-auto min-h-[48px] px-6 rounded-[10px] bg-[#F59E0B] text-base font-semibold text-[#0F172A] hover:bg-[#D97706] hover:text-white transition-colors disabled:opacity-60"
            >
              Impor
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
