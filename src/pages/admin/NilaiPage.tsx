// ATURAN BAKU: lihat designSystem. UI harus selalu minimalis, bersih, dan tanpa teks petunjuk.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { AutoTextarea } from '../../components/shared/AutoTextarea';
import { ConfirmDialog, ModalDialog } from '../../components/shared/ModalDialog';
import { Pagination } from '../../components/shared/Pagination';
import { useToast } from '../../components/shared/ToastProvider';
import {
  deleteGrade,
  fetchExams,
  fetchGrades,
  fetchStudents,
  upsertGrade,
} from '../../services/api';
import type { EnrichedGradeRecord, ExamRecord, StudentRecord } from '../../types/portal';

interface NilaiPageProps {
  primaryColor: string;
}

const PAGE_SIZE = 12;

export function NilaiPage({ primaryColor }: NilaiPageProps) {
  const { showToast } = useToast();

  const initialParams = new URLSearchParams(window.location.search);
  const [search, setSearch] = useState(initialParams.get('q') || '');
  const [examFilter, setExamFilter] = useState(initialParams.get('ujian') || '');
  const [classFilter, setClassFilter] = useState(initialParams.get('kelas') || '');
  const [sortBy, setSortBy] = useState(initialParams.get('sort') || 'nama-asc');
  const [page, setPage] = useState(Math.max(1, Number(initialParams.get('page') || 1)));

  const [grades, setGrades] = useState<EnrichedGradeRecord[]>([]);
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [exams, setExams] = useState<ExamRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [nisn, setNisn] = useState('');
  const [idUjian, setIdUjian] = useState('');
  const [nilai, setNilai] = useState('');
  const [catatan, setCatatan] = useState('');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams();
    if (search) params.set('q', search);
    if (examFilter) params.set('ujian', examFilter);
    if (classFilter) params.set('kelas', classFilter);
    if (sortBy !== 'nama-asc') params.set('sort', sortBy);
    if (page > 1) params.set('page', String(page));
    const qs = params.toString();
    window.history.replaceState(null, '', `${window.location.pathname}${qs ? `?${qs}` : ''}`);
  }, [search, examFilter, classFilter, sortBy, page]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const [gList, sList, eList] = await Promise.all([
        fetchGrades(),
        fetchStudents(),
        fetchExams(),
      ]);
      setGrades(gList);
      setStudents(sList);
      setExams(eList);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const classOptions = useMemo(() => {
    return Array.from(new Set(students.map((s) => s.kelas))).sort((a, b) => a.localeCompare(b));
  }, [students]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = grades.filter((g) => {
      if (examFilter && g.idUjian !== examFilter) return false;
      if (classFilter && g.kelasSiswa !== classFilter) return false;
      if (q && !g.namaSiswa.toLowerCase().includes(q) && !g.nisn.includes(q)) return false;
      return true;
    });
    list.sort((a, b) => {
      if (sortBy === 'nilai-desc') return b.nilai - a.nilai;
      if (sortBy === 'nilai-asc') return a.nilai - b.nilai;
      if (sortBy === 'tanggal-desc') return b.tanggalUjian.localeCompare(a.tanggalUjian);
      return a.namaSiswa.localeCompare(b.namaSiswa);
    });
    return list;
  }, [grades, search, examFilter, classFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginated = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, safePage]);

  const openAdd = () => {
    setIsEditing(false);
    setNisn(students[0]?.nisn || '');
    setIdUjian(exams[0]?.id || '');
    setNilai('');
    setCatatan('');
    setFormError('');
    setFormOpen(true);
  };

  const openEdit = (item: EnrichedGradeRecord) => {
    setIsEditing(true);
    setNisn(item.nisn);
    setIdUjian(item.idUjian);
    setNilai(String(item.nilai));
    setCatatan(item.catatan);
    setFormError('');
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(nilai);
    if (!nisn || !idUjian || nilai.trim() === '' || Number.isNaN(num) || num < 0 || num > 100) {
      setFormError('Nilai wajib antara 0 dan 100');
      return;
    }

    setSaving(true);
    setFormError('');
    try {
      await upsertGrade({ nisn, idUjian, nilai: num, catatan });
      setFormOpen(false);
      showToast('Berhasil disimpan');
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal menyimpan');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!confirmDeleteId) return;
    setDeleting(true);
    try {
      await deleteGrade(confirmDeleteId);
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
          Nilai
        </h1>
        <button
          type="button"
          onClick={openAdd}
          className="min-h-[44px] px-5 rounded-[10px] bg-[#F59E0B] text-sm font-semibold text-[#0F172A] hover:bg-[#D97706] hover:text-white transition-colors"
        >
          Tambah Nilai
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-white p-4 rounded-[10px] border border-slate-200">
        <div>
          <label htmlFor="nilai-search" className="block text-sm font-medium text-[#0F172A] mb-1">
            Cari
          </label>
          <input
            id="nilai-search"
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Ahmad Fauzan"
            className="w-full min-h-[48px] px-3.5 text-base rounded-[10px] border border-slate-300 bg-white text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#3B5BDB]"
          />
        </div>

        <div>
          <label htmlFor="nilai-filter-ujian" className="block text-sm font-medium text-[#0F172A] mb-1">
            Ujian
          </label>
          <select
            id="nilai-filter-ujian"
            value={examFilter}
            onChange={(e) => {
              setExamFilter(e.target.value);
              setPage(1);
            }}
            className="w-full min-h-[48px] px-3 text-base rounded-[10px] border border-slate-300 bg-white text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#3B5BDB]"
          >
            <option value="">Semua</option>
            {exams.map((ex) => (
              <option key={ex.id} value={ex.id}>
                {ex.namaUjian}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="nilai-filter-kelas" className="block text-sm font-medium text-[#0F172A] mb-1">
            Kelas
          </label>
          <select
            id="nilai-filter-kelas"
            value={classFilter}
            onChange={(e) => {
              setClassFilter(e.target.value);
              setPage(1);
            }}
            className="w-full min-h-[48px] px-3 text-base rounded-[10px] border border-slate-300 bg-white text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#3B5BDB]"
          >
            <option value="">Semua</option>
            {classOptions.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="nilai-sort" className="block text-sm font-medium text-[#0F172A] mb-1">
            Urutkan
          </label>
          <select
            id="nilai-sort"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="w-full min-h-[48px] px-3 text-base rounded-[10px] border border-slate-300 bg-white text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#3B5BDB]"
          >
            <option value="nama-asc">Nama A-Z</option>
            <option value="nilai-desc">Nilai Tertinggi</option>
            <option value="nilai-asc">Nilai Terendah</option>
            <option value="tanggal-desc">Ujian Terbaru</option>
          </select>
        </div>
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-16 bg-white rounded-[10px] border border-slate-200 animate-pulse" />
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
          <div className="space-y-3 md:hidden">
            {paginated.map((item) => (
              <div
                key={item.id}
                className="bg-white rounded-[10px] border border-slate-200 p-4 flex items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-0.5">
                  <p className="text-base font-semibold text-[#0F172A] truncate">{item.namaSiswa}</p>
                  <p className="text-sm text-slate-600 truncate">
                    {item.kelasSiswa} · {item.namaUjian}
                  </p>
                  {item.catatan && (
                    <p className="text-sm text-slate-500 truncate">{item.catatan}</p>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-xl font-bold tabular-nums" style={{ color: primaryColor }}>
                    {item.nilai}
                  </span>
                  <button
                    type="button"
                    onClick={() => openEdit(item)}
                    aria-label={`Ubah nilai ${item.namaSiswa}`}
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-[10px] text-slate-600 hover:bg-slate-100"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(item.id)}
                    aria-label={`Hapus nilai ${item.namaSiswa}`}
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-[10px] text-red-600 hover:bg-red-50"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="hidden md:block bg-white rounded-[10px] border border-slate-200 overflow-hidden">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-sm font-semibold text-[#0F172A]">
                  <th className="py-3.5 px-4">Nama</th>
                  <th className="py-3.5 px-4">Kelas</th>
                  <th className="py-3.5 px-4">Ujian</th>
                  <th className="py-3.5 px-4 text-right">Nilai</th>
                  <th className="py-3.5 px-4">Catatan</th>
                  <th className="py-3.5 px-4 text-right w-28">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {paginated.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-medium text-[#0F172A]">{item.namaSiswa}</td>
                    <td className="py-3 px-4 text-slate-700">{item.kelasSiswa}</td>
                    <td className="py-3 px-4 text-slate-700">{item.namaUjian}</td>
                    <td className="py-3 px-4 text-right font-semibold tabular-nums" style={{ color: primaryColor }}>
                      {item.nilai}
                    </td>
                    <td className="py-3 px-4 text-slate-600">{item.catatan}</td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEdit(item)}
                          aria-label={`Ubah nilai ${item.namaSiswa}`}
                          className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-[8px] text-slate-600 hover:bg-slate-100"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(item.id)}
                          aria-label={`Hapus nilai ${item.namaSiswa}`}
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
        title={isEditing ? 'Ubah Nilai' : 'Tambah Nilai'}
        hasUnsavedChanges={Boolean(nilai || catatan)}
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
              form="nilai-form"
              disabled={saving}
              className="w-full sm:w-auto min-h-[48px] px-6 rounded-[10px] bg-[#F59E0B] text-base font-semibold text-[#0F172A] hover:bg-[#D97706] hover:text-white disabled:opacity-60"
            >
              Simpan
            </button>
          </div>
        }
      >
        <form id="nilai-form" onSubmit={handleSave} className="space-y-4">
          <div>
            <label htmlFor="form-nilai-siswa" className="block text-sm font-medium text-[#0F172A] mb-1.5">
              Siswa *
            </label>
            <select
              id="form-nilai-siswa"
              value={nisn}
              disabled={isEditing}
              onChange={(e) => setNisn(e.target.value)}
              className="w-full min-h-[48px] px-3 text-base rounded-[10px] border border-slate-300 bg-white text-[#0F172A] disabled:bg-slate-100"
            >
              {students.map((s) => (
                <option key={s.id} value={s.nisn}>
                  {s.nama} ({s.kelas} · {s.nisn})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="form-nilai-ujian" className="block text-sm font-medium text-[#0F172A] mb-1.5">
              Ujian *
            </label>
            <select
              id="form-nilai-ujian"
              value={idUjian}
              disabled={isEditing}
              onChange={(e) => setIdUjian(e.target.value)}
              className="w-full min-h-[48px] px-3 text-base rounded-[10px] border border-slate-300 bg-white text-[#0F172A] disabled:bg-slate-100"
            >
              {exams.map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {ex.namaUjian} ({ex.mataPelajaran})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="form-nilai-angka" className="block text-sm font-medium text-[#0F172A] mb-1.5">
              Nilai *
            </label>
            <input
              id="form-nilai-angka"
              type="number"
              min={0}
              max={100}
              value={nilai}
              onChange={(e) => {
                setNilai(e.target.value);
                if (formError) setFormError('');
              }}
              placeholder="85"
              className="w-full min-h-[48px] px-3.5 text-base rounded-[10px] border border-slate-300 bg-white text-[#0F172A] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#3B5BDB]"
            />
          </div>

          <div>
            <label htmlFor="form-nilai-catatan" className="block text-sm font-medium text-[#0F172A] mb-1.5">
              Catatan
            </label>
            <AutoTextarea
              id="form-nilai-catatan"
              value={catatan}
              onChange={setCatatan}
            />
          </div>

          {formError && <p className="text-sm font-medium text-red-600">{formError}</p>}
        </form>
      </ModalDialog>

      <ConfirmDialog
        open={confirmDeleteId !== null}
        title="Hapus nilai?"
        onCancel={() => setConfirmDeleteId(null)}
        onConfirm={() => void handleDelete()}
        busy={deleting}
      />
    </div>
  );
}
