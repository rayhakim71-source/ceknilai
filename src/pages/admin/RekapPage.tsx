// ATURAN BAKU: lihat designSystem. UI harus selalu minimalis, bersih, dan tanpa teks petunjuk.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { fetchExams, fetchGrades, fetchStudents } from '../../services/api';
import type { EnrichedGradeRecord, ExamRecord, StudentRecord } from '../../types/portal';

interface RekapPageProps {
  primaryColor: string;
  schoolName: string;
}

export function RekapPage({ primaryColor, schoolName }: RekapPageProps) {
  const initialParams = new URLSearchParams(window.location.search);
  const [mode, setMode] = useState<'ujian' | 'kelas'>(
    initialParams.get('mode') === 'kelas' ? 'kelas' : 'ujian'
  );
  const [selectedExamId, setSelectedExamId] = useState(initialParams.get('ujian') || '');
  const [selectedClass, setSelectedClass] = useState(initialParams.get('kelas') || '');

  const [exams, setExams] = useState<ExamRecord[]>([]);
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [grades, setGrades] = useState<EnrichedGradeRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const [eList, sList, gList] = await Promise.all([
        fetchExams(),
        fetchStudents(),
        fetchGrades(),
      ]);
      setExams(eList);
      setStudents(sList);
      setGrades(gList);
      if (!selectedExamId && eList.length > 0) setSelectedExamId(eList[0].id);
      const classes = Array.from(new Set(sList.map((s) => s.kelas))).sort();
      if (!selectedClass && classes.length > 0) setSelectedClass(classes[0]);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [selectedExamId, selectedClass]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const params = new URLSearchParams();
    params.set('mode', mode);
    if (mode === 'ujian' && selectedExamId) params.set('ujian', selectedExamId);
    if (mode === 'kelas' && selectedClass) params.set('kelas', selectedClass);
    window.history.replaceState(null, '', `${window.location.pathname}?${params.toString()}`);
  }, [mode, selectedExamId, selectedClass]);

  const classOptions = useMemo(() => {
    return Array.from(new Set(students.map((s) => s.kelas))).sort((a, b) => a.localeCompare(b));
  }, [students]);

  const rows = useMemo(() => {
    return grades
      .filter((g) => (mode === 'ujian' ? g.idUjian === selectedExamId : g.kelasSiswa === selectedClass))
      .sort((a, b) => a.namaSiswa.localeCompare(b.namaSiswa) || a.namaUjian.localeCompare(b.namaUjian));
  }, [grades, mode, selectedExamId, selectedClass]);

  const stats = useMemo(() => {
    if (rows.length === 0) return { avg: 0, max: 0, min: 0 };
    const values = rows.map((r) => r.nilai);
    const sum = values.reduce((acc, v) => acc + v, 0);
    return {
      avg: Math.round((sum / values.length) * 10) / 10,
      max: Math.max(...values),
      min: Math.min(...values),
    };
  }, [rows]);

  const activeTitle = useMemo(() => {
    if (mode === 'ujian') {
      return exams.find((e) => e.id === selectedExamId)?.namaUjian || 'Rekap';
    }
    return selectedClass ? `Kelas ${selectedClass}` : 'Rekap';
  }, [mode, exams, selectedExamId, selectedClass]);

  const handleDownloadCsv = () => {
    const headers = ['NISN', 'Nama', 'Kelas', 'Ujian', 'Mata Pelajaran', 'Tanggal', 'Nilai'];
    const csvRows = rows.map((r) =>
      [r.nisn, r.namaSiswa, r.kelasSiswa, r.namaUjian, r.mataPelajaran, r.tanggalUjian, String(r.nilai)]
        .map((cell) => `"${String(cell).replace(/"/g, '""')}"`)
        .join(',')
    );
    const content = '\uFEFF' + [headers.join(','), ...csvRows].join('\n');
    const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `rekap-${activeTitle.toLowerCase().replace(/\s+/g, '-')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 no-print">
        <h1 className="text-2xl font-bold font-[Poppins]" style={{ color: primaryColor }}>
          Rekap
        </h1>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={rows.length === 0}
            onClick={handleDownloadCsv}
            className="min-h-[44px] px-4 rounded-[10px] border border-slate-300 bg-white text-sm font-medium text-[#0F172A] hover:bg-slate-50 disabled:opacity-50"
          >
            Unduh CSV
          </button>
          <button
            type="button"
            disabled={rows.length === 0}
            onClick={() => window.print()}
            className="min-h-[44px] px-4 rounded-[10px] bg-[#F59E0B] text-sm font-semibold text-[#0F172A] hover:bg-[#D97706] hover:text-white disabled:opacity-50"
          >
            Cetak
          </button>
        </div>
      </div>

      {/* Print Header */}
      <div className="hidden print:block pb-4 border-b border-slate-300">
        <p className="text-lg font-bold">{schoolName}</p>
        <p className="text-base font-semibold">Rekap Nilai · {activeTitle}</p>
      </div>

      <div className="bg-white rounded-[10px] border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-end gap-4 no-print">
        <div>
          <span className="block text-sm font-medium text-[#0F172A] mb-1">Kelompok</span>
          <div className="inline-flex rounded-[10px] border border-slate-200 bg-slate-50 p-1">
            <button
              type="button"
              onClick={() => setMode('ujian')}
              className={`min-h-[40px] px-4 rounded-[8px] text-sm font-medium whitespace-nowrap ${
                mode === 'ujian' ? 'bg-white text-[#0F172A] shadow-sm' : 'text-slate-600'
              }`}
            >
              Per Ujian
            </button>
            <button
              type="button"
              onClick={() => setMode('kelas')}
              className={`min-h-[40px] px-4 rounded-[8px] text-sm font-medium whitespace-nowrap ${
                mode === 'kelas' ? 'bg-white text-[#0F172A] shadow-sm' : 'text-slate-600'
              }`}
            >
              Per Kelas
            </button>
          </div>
        </div>

        <div className="flex-1">
          <label htmlFor="rekap-selector" className="block text-sm font-medium text-[#0F172A] mb-1">
            {mode === 'ujian' ? 'Ujian' : 'Kelas'}
          </label>
          {mode === 'ujian' ? (
            <select
              id="rekap-selector"
              value={selectedExamId}
              onChange={(e) => setSelectedExamId(e.target.value)}
              className="w-full min-h-[48px] px-3 text-base rounded-[10px] border border-slate-300 bg-white text-[#0F172A]"
            >
              {exams.map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {ex.namaUjian}
                </option>
              ))}
            </select>
          ) : (
            <select
              id="rekap-selector"
              value={selectedClass}
              onChange={(e) => setSelectedClass(e.target.value)}
              className="w-full min-h-[48px] px-3 text-base rounded-[10px] border border-slate-300 bg-white text-[#0F172A]"
            >
              {classOptions.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {loading ? (
        <div className="h-40 bg-white rounded-[10px] border border-slate-200 animate-pulse" />
      ) : error ? (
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
      ) : (
        <>
          <div className="grid grid-cols-3 gap-3 lg:gap-4">
            <div className="bg-white rounded-[10px] border border-slate-200 p-4">
              <p className="text-xs sm:text-sm text-slate-600">Rata-rata</p>
              <p className="text-xl lg:text-2xl font-bold text-[#0F172A] tabular-nums">{stats.avg}</p>
            </div>
            <div className="bg-white rounded-[10px] border border-slate-200 p-4">
              <p className="text-xs sm:text-sm text-slate-600">Tertinggi</p>
              <p className="text-xl lg:text-2xl font-bold text-[#0F172A] tabular-nums">{stats.max}</p>
            </div>
            <div className="bg-white rounded-[10px] border border-slate-200 p-4">
              <p className="text-xs sm:text-sm text-slate-600">Terendah</p>
              <p className="text-xl lg:text-2xl font-bold text-[#0F172A] tabular-nums">{stats.min}</p>
            </div>
          </div>

          {rows.length === 0 ? (
            <div className="bg-white rounded-[10px] border border-slate-200 p-10 text-center">
              <p className="text-base font-medium text-slate-600">Belum ada data</p>
            </div>
          ) : (
            <>
              <div className="space-y-3 md:hidden print:hidden">
                {rows.map((r) => (
                  <div
                    key={r.id}
                    className="bg-white rounded-[10px] border border-slate-200 p-4 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-base font-semibold text-[#0F172A] truncate">{r.namaSiswa}</p>
                      <p className="text-sm text-slate-600 truncate">
                        {r.kelasSiswa} · {r.namaUjian}
                      </p>
                    </div>
                    <span className="text-xl font-bold tabular-nums shrink-0" style={{ color: primaryColor }}>
                      {r.nilai}
                    </span>
                  </div>
                ))}
              </div>

              <div className="hidden md:block print:block bg-white rounded-[10px] border border-slate-200 overflow-hidden">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-sm font-semibold text-[#0F172A]">
                      <th className="py-3 px-4">NISN</th>
                      <th className="py-3 px-4">Nama</th>
                      <th className="py-3 px-4">Kelas</th>
                      <th className="py-3 px-4">Ujian</th>
                      <th className="py-3 px-4 text-right">Nilai</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-sm">
                    {rows.map((r) => (
                      <tr key={r.id}>
                        <td className="py-2.5 px-4 font-mono tabular-nums text-slate-700">{r.nisn}</td>
                        <td className="py-2.5 px-4 font-medium text-[#0F172A]">{r.namaSiswa}</td>
                        <td className="py-2.5 px-4 text-slate-700">{r.kelasSiswa}</td>
                        <td className="py-2.5 px-4 text-slate-700">{r.namaUjian}</td>
                        <td className="py-2.5 px-4 text-right font-semibold tabular-nums" style={{ color: primaryColor }}>
                          {r.nilai}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
