// ATURAN BAKU: lihat designSystem. UI harus selalu minimalis, bersih, dan tanpa teks petunjuk.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { checkStudentGrades, searchStudents } from '../services/api';
import type { PublicStudentMatch, StudentGradeCardResult } from '../types/portal';

interface CekNilaiPageProps {
  primaryColor: string;
  appsScriptUrl?: string;
}

function formatDateId(dateStr: string): string {
  if (!dateStr) return '';
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export function CekNilaiPage({ primaryColor, appsScriptUrl }: CekNilaiPageProps) {
  const [query, setQuery] = useState('');
  const [matches, setMatches] = useState<PublicStudentMatch[]>([]);
  const [hasSearched, setHasSearched] = useState(false);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState(false);

  const [selectedStudent, setSelectedStudent] = useState<PublicStudentMatch | null>(null);
  const [nisn, setNisn] = useState('');
  const [showNisn, setShowNisn] = useState(false);
  const [nisnError, setNisnError] = useState('');
  const [checking, setChecking] = useState(false);

  const [resultCard, setResultCard] = useState<StudentGradeCardResult | null>(null);
  const searchAbortRef = useRef<AbortController | null>(null);

  const executeSearch = useCallback(async (term: string) => {
    const clean = term.trim();
    if (searchAbortRef.current) {
      searchAbortRef.current.abort();
      searchAbortRef.current = null;
    }

    if (clean.length < 3) {
      setMatches([]);
      setHasSearched(false);
      setSearchError(false);
      setSearching(false);
      return;
    }

    const controller = new AbortController();
    searchAbortRef.current = controller;
    setSearching(true);
    setSearchError(false);
    try {
      const list = await searchStudents(clean, {
        signal: controller.signal,
        appsScriptUrl,
      });
      if (controller.signal.aborted) return;
      setMatches(list);
      setHasSearched(true);
    } catch (err) {
      if (controller.signal.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
        return;
      }
      setSearchError(true);
      setMatches([]);
    } finally {
      if (searchAbortRef.current === controller) {
        setSearching(false);
      }
    }
  }, [appsScriptUrl]);

  useEffect(() => {
    if (selectedStudent || resultCard) return;
    const clean = query.trim();
    if (clean.length < 3) {
      if (searchAbortRef.current) {
        searchAbortRef.current.abort();
        searchAbortRef.current = null;
      }
      setMatches([]);
      setHasSearched(false);
      setSearchError(false);
      setSearching(false);
      return;
    }
    const timer = window.setTimeout(() => {
      void executeSearch(clean);
    }, 250);
    return () => {
      window.clearTimeout(timer);
    };
  }, [query, selectedStudent, resultCard, executeSearch]);

  useEffect(() => {
    return () => {
      if (searchAbortRef.current) {
        searchAbortRef.current.abort();
      }
    };
  }, []);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void executeSearch(query);
  };

  const handleSelectStudent = (student: PublicStudentMatch) => {
    setSelectedStudent(student);
    setNisn('');
    setShowNisn(false);
    setNisnError('');
  };

  const handleOpenGrades = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStudent) return;
    const cleanNisn = nisn.trim();
    if (!cleanNisn) {
      setNisnError('NISN wajib diisi');
      return;
    }

    setChecking(true);
    setNisnError('');
    try {
      const data = await checkStudentGrades(selectedStudent.id, cleanNisn, appsScriptUrl);
      setResultCard(data);
    } catch (err) {
      setNisnError(err instanceof Error ? err.message : 'NISN salah');
    } finally {
      setChecking(false);
    }
  };

  const handleReset = () => {
    setResultCard(null);
    setSelectedStudent(null);
    setNisn('');
    setShowNisn(false);
    setNisnError('');
    setQuery('');
    setMatches([]);
    setHasSearched(false);
    setSearchError(false);
  };

  return (
    <div className="max-w-xl mx-auto py-2 lg:py-6">
      <h1
        className="text-2xl lg:text-3xl font-bold mb-6 font-[Poppins]"
        style={{ color: primaryColor }}
      >
        Cek Nilai
      </h1>

      {resultCard ? (
        <section className="bg-white rounded-[10px] border border-slate-200 shadow-sm p-5 lg:p-6 space-y-5">
          <div className="pb-4 border-b border-slate-200 space-y-1">
            <h2 className="text-xl font-semibold text-[#0F172A] font-[Poppins]">
              {resultCard.nama}
            </h2>
            <div className="flex flex-wrap items-center gap-2 text-sm text-slate-600 tabular-nums">
              <span>{resultCard.kelas}</span>
              <span aria-hidden="true">·</span>
              <span>{resultCard.maskedNisn}</span>
            </div>
          </div>

          {resultCard.grades.length === 0 ? (
            <div className="py-8 text-center">
              <p className="text-base font-medium text-slate-600">Belum ada nilai</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {resultCard.grades.map((item) => (
                <div
                  key={item.idUjian}
                  className="py-4 first:pt-1 last:pb-1 flex items-start justify-between gap-4"
                >
                  <div className="min-w-0 space-y-1">
                    <h3 className="text-base font-semibold text-[#0F172A]">{item.namaUjian}</h3>
                    <div className="flex flex-wrap items-center gap-2 text-sm text-slate-600">
                      <span>{item.mataPelajaran}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatDateId(item.tanggal)}</span>
                    </div>
                    {item.catatan && (
                      <p className="text-sm text-slate-600 pt-0.5">{item.catatan}</p>
                    )}
                  </div>
                  <div
                    className="text-2xl font-bold tabular-nums shrink-0"
                    style={{ color: primaryColor }}
                  >
                    {item.nilai}
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="pt-2 flex justify-end">
            <button
              type="button"
              onClick={handleReset}
              className="w-full sm:w-auto min-h-[48px] px-6 rounded-[10px] border border-slate-300 bg-white text-base font-medium text-[#0F172A] hover:bg-slate-50 transition-colors"
            >
              Tutup
            </button>
          </div>
        </section>
      ) : (
        <section className="bg-white rounded-[10px] border border-slate-200 shadow-sm p-5 lg:p-6 space-y-5">
          {!selectedStudent ? (
            <>
              <form onSubmit={handleSearchSubmit} className="space-y-3">
                <label htmlFor="student-name-search" className="block text-sm font-medium text-[#0F172A]">
                  Nama
                </label>
                <div className="flex flex-col sm:flex-row gap-3">
                  <input
                    id="student-name-search"
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Budi Santoso"
                    autoComplete="off"
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    className="flex-1 min-h-[48px] px-3.5 text-base rounded-[10px] border border-slate-300 bg-white text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#3B5BDB]"
                  />
                  <button
                    type="submit"
                    className="min-h-[48px] px-6 rounded-[10px] bg-[#F59E0B] text-[#0F172A] font-semibold text-base hover:bg-[#D97706] hover:text-white transition-colors shrink-0"
                  >
                    Cari
                  </button>
                </div>
              </form>

              {searching && (
                <div className="space-y-2 pt-2">
                  <div className="h-12 rounded-[10px] bg-slate-100 animate-pulse" />
                  <div className="h-12 rounded-[10px] bg-slate-100 animate-pulse" />
                  <div className="h-12 rounded-[10px] bg-slate-100 animate-pulse" />
                </div>
              )}

              {!searching && searchError && (
                <div className="py-4 flex items-center justify-between gap-3 border-t border-slate-200">
                  <span className="text-sm font-medium text-red-600">Gagal memuat</span>
                  <button
                    type="button"
                    onClick={() => void executeSearch(query)}
                    className="min-h-[44px] px-4 rounded-[10px] border border-slate-300 text-sm font-medium text-[#0F172A] hover:bg-slate-50"
                  >
                    Coba Lagi
                  </button>
                </div>
              )}

              {!searching && !searchError && hasSearched && matches.length === 0 && (
                <div className="py-5 text-center border-t border-slate-200">
                  <p className="text-base font-medium text-slate-600">Nama tidak ditemukan</p>
                </div>
              )}

              {!searching && !searchError && matches.length > 0 && (
                <div className="divide-y divide-slate-200 border-t border-slate-200 pt-1">
                  {matches.map((student) => (
                    <button
                      key={student.id}
                      type="button"
                      onClick={() => handleSelectStudent(student)}
                      className="w-full min-h-[48px] py-3 px-2 flex items-center justify-between gap-4 text-left hover:bg-slate-50 rounded-[8px] transition-colors"
                    >
                      <span className="text-base font-medium text-[#0F172A] truncate">
                        {student.nama}
                      </span>
                      <span className="text-sm font-medium text-slate-600 shrink-0">
                        {student.kelas}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </>
          ) : (
            <form onSubmit={handleOpenGrades} className="space-y-5">
              <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-200">
                <div className="min-w-0">
                  <h2 className="text-lg font-semibold text-[#0F172A] truncate">
                    {selectedStudent.nama}
                  </h2>
                  <p className="text-sm text-slate-600">{selectedStudent.kelas}</p>
                </div>
                <button
                  type="button"
                  onClick={handleReset}
                  className="min-h-[44px] px-4 rounded-[10px] border border-slate-300 text-sm font-medium text-[#0F172A] hover:bg-slate-50 shrink-0"
                >
                  Tutup
                </button>
              </div>

              <div>
                <label htmlFor="student-nisn" className="block text-sm font-medium text-[#0F172A] mb-1.5">
                  NISN *
                </label>
                <div className="relative">
                  <input
                    id="student-nisn"
                    type={showNisn ? 'text' : 'password'}
                    inputMode="numeric"
                    value={nisn}
                    onChange={(e) => {
                      setNisn(e.target.value);
                      if (nisnError) setNisnError('');
                    }}
                    placeholder="0091234501"
                    autoFocus
                    className="w-full min-h-[48px] pl-3.5 pr-12 text-base rounded-[10px] border border-slate-300 bg-white text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#3B5BDB]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNisn((prev) => !prev)}
                    aria-label={showNisn ? 'Sembunyikan NISN' : 'Lihat NISN'}
                    className="absolute right-1 top-1/2 -translate-y-1/2 min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-500 hover:text-[#0F172A]"
                  >
                    {showNisn ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                  </button>
                </div>
                {nisnError && <p className="mt-1.5 text-sm font-medium text-red-600">{nisnError}</p>}
              </div>

              <button
                type="submit"
                disabled={checking}
                className="w-full min-h-[48px] px-6 rounded-[10px] bg-[#F59E0B] text-[#0F172A] font-semibold text-base hover:bg-[#D97706] hover:text-white transition-colors disabled:opacity-60"
              >
                Buka Nilai
              </button>
            </form>
          )}
        </section>
      )}
    </div>
  );
}
