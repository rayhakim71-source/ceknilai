// ATURAN BAKU: lihat designSystem. UI harus selalu minimalis, bersih, dan tanpa teks petunjuk.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { ConfirmDialog, ModalDialog } from '../../components/shared/ModalDialog';
import { Pagination } from '../../components/shared/Pagination';
import { useToast } from '../../components/shared/ToastProvider';
import {
  createExam,
  deleteExam,
  fetchExams,
  fetchStudents,
  toggleExamRelease,
  updateExam,
} from '../../services/api';
import type { ExamRecord } from '../../types/portal';

interface UjianPageProps {
  primaryColor: string;
}

const PAGE_SIZE = 10;

export function UjianPage({ primaryColor }: UjianPageProps) {
  const { showToast } = useToast();

  const initialParams = new URLSearchParams(window.location.search);
  const [search, setSearch] = useState(initialParams.get('q') || '');
  const [statusFilter, setStatusFilter] = useState(initialParams.get('status') || '');
  const [sortBy, setSortBy] = useState(initialParams.get('sort') || 'tanggal-desc');
  const [page, setPage] = useState(Math.max(1, Number(initialParams.get('page') || 1)));

  const [exams, setExams] = useState<ExamRecord[]>([]);
  const [availableClasses, setAvailableClasses] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ExamRecord | null>(null);
  const [namaUjian, setNamaUjian] = useState('');
  const [mataPelajaran, setMataPelajaran] = useState('Bahasa Inggris');
  const [tanggal, setTanggal] = useState('');
  const [selectedClasses, setSelectedClasses] = useState<string[]>([]);
  const [customClass, setCustomClass] = useState('');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams();
    if (search) params.set('q', search);
    if (statusFilter) params.set('status', statusFilter);
    if (sortBy !== 'tanggal-desc') params.set('sort', sortBy);
    if (page > 1) params.set('page', String(page));
    const qs = params.toString();
    window.history.replaceState(null, '', `${window.location.pathname}${qs ? `?${qs}` : ''}`);
  }, [search, statusFilter, sortBy, page]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const [examList, studentList] = await Promise.all([fetchExams(), fetchStudents()]);
      setExams(examList);
      const cls = new Set<string>();
      studentList.forEach((s) => cls.add(s.kelas));
      examList.forEach((e) => e.kelas.forEach((k) => cls.add(k)));
      setAvailableClasses(Array.from(cls).sort((a, b) => a.localeCompare(b)));
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = exams.filter((e) => {
      if (statusFilter === 'dirilis' && !e.dirilis) return false;
      if (statusFilter === 'belum' && e.dirilis) return false;
      if (
        q &&
        !e.namaUjian.toLowerCase().includes(q) &&
        !e.mataPelajaran.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });

    list.sort((a, b) => {
      if (sortBy === 'tanggal-asc') return a.tanggal.localeCompare(b.tanggal);
      if (sortBy === 'nama-asc') return a.namaUjian.localeCompare(b.namaUjian);
      return b.tanggal.localeCompare(a.tanggal);
    });
    return list;
  }, [exams, search, statusFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginated = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, safePage]);

  const openAdd = () => {
    setEditing(null);
    setNamaUjian('');
    setMataPelajaran('Bahasa Inggris');
    setTanggal(new Date().toISOString().slice(0, 10));
    setSelectedClasses(availableClasses);
    setCustomClass('');
    setFormError('');
    setFormOpen(true);
  };

  const openEdit = (exam: ExamRecord) => {
    setEditing(exam);
    setNamaUjian(exam.namaUjian);
    setMataPelajaran('Bahasa Inggris');
    setTanggal(exam.tanggal);
    setSelectedClasses([...exam.kelas]);
    setCustomClass('');
    setFormError('');
    setFormOpen(true);
  };

  const toggleClassItem = (cls: string) => {
    setSelectedClasses((prev) =>
      prev.includes(cls) ? prev.filter((c) => c !== cls) : [...prev, cls]
    );
  };

  const addCustomClass = () => {
    const clean = customClass.trim();
    if (!clean) return;
    if (!availableClasses.includes(clean)) {
      setAvailableClasses((prev) => [...prev, clean].sort((a, b) => a.localeCompare(b)));
    }
    if (!selectedClasses.includes(clean)) {
      setSelectedClasses((prev) => [...prev, clean]);
    }
    setCustomClass('');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!namaUjian.trim() || !mataPelajaran.trim() || !tanggal.trim() || selectedClasses.length === 0) {
      setFormError('Semua kolom wajib diisi');
      return;
    }

    setSaving(true);
    setFormError('');
    try {
      if (editing) {
        await updateExam(editing.id, {
          namaUjian: namaUjian.trim(),
          mataPelajaran: mataPelajaran.trim(),
          tanggal: tanggal.trim(),
          kelas: selectedClasses,
        });
      } else {
        await createExam({
          namaUjian: namaUjian.trim(),
          mataPelajaran: mataPelajaran.trim(),
          tanggal: tanggal.trim(),
          kelas: selectedClasses,
        });
      }
      setFormOpen(false);
      showToast('Berhasil disimpan');
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal menyimpan');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleRelease = async (exam: ExamRecord) => {
    try {
      await toggleExamRelease(exam.id, !exam.dirilis);
      showToast('Berhasil disimpan');
      await load();
    } catch {
      showToast('Gagal mengubah status', 'error');
    }
  };

  const handleDelete = async () => {
    if (!confirmDeleteId) return;
    setDeleting(true);
    try {
      await deleteExam(confirmDeleteId);
      setConfirmDeleteId(null);
      showToast('Berhasil dihapus');
      await load();
    } catch {
      showToast('Gagal menghapus', 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold font-[Poppins]" style={{ color: primaryColor }}>
          Ujian
        </h1>

        <button
          type="button"
          onClick={openAdd}
          className="min-h-[44px] px-5 rounded-[10px] bg-[#F59E0B] text-sm font-semibold text-[#0F172A] hover:bg-[#D97706] hover:text-white transition-colors"
        >
          Tambah Ujian
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-white p-4 rounded-[10px] border border-slate-200">
        <div>
          <label htmlFor="ujian-search" className="block text-sm font-medium text-[#0F172A] mb-1">
            Cari
          </label>
          <input
            id="ujian-search"
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Asesmen Sumatif Akhir Semester"
            className="w-full min-h-[48px] px-3.5 text-base rounded-[10px] border border-slate-300 bg-white text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#3B5BDB]"
          />
        </div>

        <div>
          <label htmlFor="ujian-status" className="block text-sm font-medium text-[#0F172A] mb-1">
            Status
          </label>
          <select
            id="ujian-status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="w-full min-h-[48px] px-3 text-base rounded-[10px] border border-slate-300 bg-white text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#3B5BDB]"
          >
            <option value="">Semua</option>
            <option value="dirilis">Dirilis</option>
            <option value="belum">Belum dirilis</option>
          </select>
        </div>

        <div>
          <label htmlFor="ujian-sort" className="block text-sm font-medium text-[#0F172A] mb-1">
            Urutkan
          </label>
          <select
            id="ujian-sort"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="w-full min-h-[48px] px-3 text-base rounded-[10px] border border-slate-300 bg-white text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#3B5BDB]"
          >
            <option value="tanggal-desc">Terbaru</option>
            <option value="tanggal-asc">Terlama</option>
            <option value="nama-asc">Nama A-Z</option>
          </select>
        </div>
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-20 bg-white rounded-[10px] border border-slate-200 animate-pulse" />
          ))}
        </div>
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
      ) : paginated.length === 0 ? (
        <div className="bg-white rounded-[10px] border border-slate-200 p-10 text-center">
          <p className="text-base font-medium text-slate-600">Belum ada data</p>
        </div>
      ) : (
        <>
          {/* Mobile Cards */}
          <div className="space-y-3 md:hidden">
            {paginated.map((exam) => (
              <div
                key={exam.id}
                className="bg-white rounded-[10px] border border-slate-200 p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-base font-semibold text-[#0F172A]">{exam.namaUjian}</p>
                    <p className="text-sm text-slate-600">
                      {exam.mataPelajaran} · {exam.tanggal}
                    </p>
                    <p className="text-sm text-slate-600 pt-0.5">
                      {exam.kelas.join(', ')} ·{' '}
                      <span className={exam.dirilis ? 'text-green-700 font-medium' : 'text-slate-600'}>
                        {exam.dirilis ? 'Dirilis' : 'Belum dirilis'}
                      </span>
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => void handleToggleRelease(exam)}
                    className={`min-h-[44px] px-4 rounded-[10px] text-sm font-semibold transition-colors ${
                      exam.dirilis
                        ? 'border border-slate-300 text-[#0F172A] hover:bg-slate-50'
                        : 'text-white'
                    }`}
                    style={!exam.dirilis ? { backgroundColor: primaryColor } : undefined}
                  >
                    {exam.dirilis ? 'Tutup' : 'Rilis'}
                  </button>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEdit(exam)}
                      aria-label={`Ubah ${exam.namaUjian}`}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-[10px] text-slate-600 hover:bg-slate-100"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(exam.id)}
                      aria-label={`Hapus ${exam.namaUjian}`}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-[10px] text-red-600 hover:bg-red-50"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Desktop Table */}
          <div className="hidden md:block bg-white rounded-[10px] border border-slate-200 overflow-hidden">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-sm font-semibold text-[#0F172A]">
                  <th className="py-3.5 px-4">Nama Ujian</th>
                  <th className="py-3.5 px-4">Mata Pelajaran</th>
                  <th className="py-3.5 px-4">Tanggal</th>
                  <th className="py-3.5 px-4">Kelas</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {paginated.map((exam) => (
                  <tr key={exam.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-medium text-[#0F172A]">{exam.namaUjian}</td>
                    <td className="py-3 px-4 text-slate-700">{exam.mataPelajaran}</td>
                    <td className="py-3 px-4 tabular-nums text-slate-700">{exam.tanggal}</td>
                    <td className="py-3 px-4 text-slate-700">{exam.kelas.join(', ')}</td>
                    <td className="py-3 px-4">
                      <span className={exam.dirilis ? 'text-green-700 font-medium' : 'text-slate-600'}>
                        {exam.dirilis ? 'Dirilis' : 'Belum dirilis'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handleToggleRelease(exam)}
                          className={`min-h-[38px] px-3.5 rounded-[8px] text-xs font-semibold transition-colors ${
                            exam.dirilis
                              ? 'border border-slate-300 text-[#0F172A] hover:bg-slate-50'
                              : 'text-white'
                          }`}
                          style={!exam.dirilis ? { backgroundColor: primaryColor } : undefined}
                        >
                          {exam.dirilis ? 'Tutup' : 'Rilis'}
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(exam)}
                          aria-label={`Ubah ${exam.namaUjian}`}
                          className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-[8px] text-slate-600 hover:bg-slate-100"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(exam.id)}
                          aria-label={`Hapus ${exam.namaUjian}`}
                          className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-[8px] text-red-600 hover:bg-red-50"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <Pagination page={safePage} totalPages={totalPages} onPageChange={setPage} />
        </>
      )}

      <ModalDialog
        open={formOpen}
        title={editing ? 'Ubah Ujian' : 'Tambah Ujian'}
        hasUnsavedChanges={Boolean(namaUjian)}
        onClose={() => setFormOpen(false)}
        footer={
          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="w-full sm:w-auto min-h-[48px] px-5 rounded-[10px] border border-slate-300 bg-white text-base font-medium text-[#0F172A] hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="submit"
              form="ujian-form"
              disabled={saving}
              className="w-full sm:w-auto min-h-[48px] px-6 rounded-[10px] bg-[#F59E0B] text-base font-semibold text-[#0F172A] hover:bg-[#D97706] hover:text-white disabled:opacity-60"
            >
              Simpan
            </button>
          </div>
        }
      >
        <form id="ujian-form" onSubmit={handleSave} className="space-y-4">
          <div>
            <label htmlFor="form-nama-ujian" className="block text-sm font-medium text-[#0F172A] mb-1.5">
              Nama Ujian *
            </label>
            <input
              id="form-nama-ujian"
              type="text"
              value={namaUjian}
              onChange={(e) => {
                setNamaUjian(e.target.value);
                if (formError) setFormError('');
              }}
              placeholder="Asesmen Sumatif Akhir Semester"
              className="w-full min-h-[48px] px-3.5 text-base rounded-[10px] border border-slate-300 bg-white text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#3B5BDB]"
            />
          </div>

          <div>
            <label htmlFor="form-mapel" className="block text-sm font-medium text-[#0F172A] mb-1.5">
              Mata Pelajaran *
            </label>
            <input
              id="form-mapel"
              type="text"
              value={mataPelajaran}
              readOnly
              className="w-full min-h-[48px] px-3.5 text-base rounded-[10px] border border-slate-300 bg-slate-100 text-slate-700 cursor-default"
            />
          </div>

          <div>
            <label htmlFor="form-tanggal" className="block text-sm font-medium text-[#0F172A] mb-1.5">
              Tanggal *
            </label>
            <input
              id="form-tanggal"
              type="date"
              value={tanggal}
              onChange={(e) => {
                setTanggal(e.target.value);
                if (formError) setFormError('');
              }}
              className="w-full min-h-[48px] px-3.5 text-base rounded-[10px] border border-slate-300 bg-white text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#3B5BDB]"
            />
          </div>

          <div className="space-y-2">
            <span className="block text-sm font-medium text-[#0F172A]">Kelas *</span>
            <div className="flex flex-wrap gap-2">
              {availableClasses.map((cls) => {
                const active = selectedClasses.includes(cls);
                return (
                  <button
                    key={cls}
                    type="button"
                    onClick={() => toggleClassItem(cls)}
                    className={`min-h-[44px] px-4 rounded-[10px] border text-sm font-medium transition-colors ${
                      active
                        ? 'text-white border-transparent'
                        : 'bg-white border-slate-300 text-[#0F172A] hover:bg-slate-50'
                    }`}
                    style={active ? { backgroundColor: primaryColor } : undefined}
                  >
                    {cls}
                  </button>
                );
              })}
            </div>
            <div className="flex gap-2 pt-1">
              <input
                type="text"
                value={customClass}
                onChange={(e) => setCustomClass(e.target.value)}
                placeholder="9D"
                aria-label="Kelas tambahan"
                className="flex-1 min-h-[44px] px-3 text-base rounded-[10px] border border-slate-300 bg-white text-[#0F172A]"
              />
              <button
                type="button"
                onClick={addCustomClass}
                className="min-h-[44px] px-4 rounded-[10px] border border-slate-300 text-sm font-medium text-[#0F172A] hover:bg-slate-50"
              >
                Tambah
              </button>
            </div>
          </div>

          {formError && <p className="text-sm font-medium text-red-600">{formError}</p>}
        </form>
      </ModalDialog>

      <ConfirmDialog
        open={confirmDeleteId !== null}
        title="Hapus ujian?"
        onCancel={() => setConfirmDeleteId(null)}
        onConfirm={() => void handleDelete()}
        busy={deleting}
      />
    </div>
  );
}
