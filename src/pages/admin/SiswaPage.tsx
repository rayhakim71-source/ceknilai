// ATURAN BAKU: lihat designSystem. UI harus selalu minimalis, bersih, dan tanpa teks petunjuk.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { ConfirmDialog, ModalDialog } from '../../components/shared/ModalDialog';
import { Pagination } from '../../components/shared/Pagination';
import { useToast } from '../../components/shared/ToastProvider';
import {
  bulkDeleteStudents,
  createStudent,
  fetchStudents,
  updateStudent,
} from '../../services/api';
import type { StudentRecord } from '../../types/portal';

interface SiswaPageProps {
  primaryColor: string;
}

const PAGE_SIZE = 10;

export function SiswaPage({ primaryColor }: SiswaPageProps) {
  const { showToast } = useToast();

  const initialParams = new URLSearchParams(window.location.search);
  const [search, setSearch] = useState(initialParams.get('q') || '');
  const [classFilter, setClassFilter] = useState(initialParams.get('kelas') || '');
  const [sortBy, setSortBy] = useState(initialParams.get('sort') || 'nama-asc');
  const [page, setPage] = useState(Math.max(1, Number(initialParams.get('page') || 1)));

  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<StudentRecord | null>(null);
  const [nisn, setNisn] = useState('');
  const [nama, setNama] = useState('');
  const [kelas, setKelas] = useState('');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const [confirmDeleteIds, setConfirmDeleteIds] = useState<string[] | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams();
    if (search) params.set('q', search);
    if (classFilter) params.set('kelas', classFilter);
    if (sortBy !== 'nama-asc') params.set('sort', sortBy);
    if (page > 1) params.set('page', String(page));
    const qs = params.toString();
    const targetUrl = `${window.location.pathname}${qs ? `?${qs}` : ''}`;
    window.history.replaceState(null, '', targetUrl);
  }, [search, classFilter, sortBy, page]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const list = await fetchStudents();
      setStudents(list);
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
    const list = students.filter((s) => {
      if (classFilter && s.kelas !== classFilter) return false;
      if (q && !s.nama.toLowerCase().includes(q) && !s.nisn.includes(q)) return false;
      return true;
    });
    list.sort((a, b) => {
      if (sortBy === 'nama-desc') return b.nama.localeCompare(a.nama);
      if (sortBy === 'kelas') return a.kelas.localeCompare(b.kelas) || a.nama.localeCompare(b.nama);
      if (sortBy === 'nisn') return a.nisn.localeCompare(b.nisn);
      return a.nama.localeCompare(b.nama);
    });
    return list;
  }, [students, search, classFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginated = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, safePage]);

  const openAdd = () => {
    setEditing(null);
    setNisn('');
    setNama('');
    setKelas('');
    setFormError('');
    setFormOpen(true);
  };

  const openEdit = (student: StudentRecord) => {
    setEditing(student);
    setNisn(student.nisn);
    setNama(student.nama);
    setKelas(student.kelas);
    setFormError('');
    setFormOpen(true);
  };

  const hasUnsaved = editing
    ? nisn !== editing.nisn || nama !== editing.nama || kelas !== editing.kelas
    : Boolean(nisn || nama || kelas);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanNisn = nisn.trim();
    const cleanNama = nama.trim();
    const cleanKelas = kelas.trim();

    if (!/^\d{10}$/.test(cleanNisn)) {
      setFormError('NISN wajib 10 digit angka');
      return;
    }
    if (!cleanNama || !cleanKelas) {
      setFormError('Semua kolom wajib diisi');
      return;
    }

    setSaving(true);
    setFormError('');
    try {
      if (editing) {
        await updateStudent(editing.id, { nisn: cleanNisn, nama: cleanNama, kelas: cleanKelas });
      } else {
        await createStudent({ nisn: cleanNisn, nama: cleanNama, kelas: cleanKelas });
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

  const handleDeleteConfirm = async () => {
    if (!confirmDeleteIds || confirmDeleteIds.length === 0) return;
    setDeleting(true);
    try {
      await bulkDeleteStudents(confirmDeleteIds);
      setSelectedIds((prev) => prev.filter((id) => !confirmDeleteIds.includes(id)));
      setConfirmDeleteIds(null);
      showToast('Berhasil dihapus');
      await load();
    } catch {
      showToast('Gagal menghapus', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const allVisibleSelected =
    paginated.length > 0 && paginated.every((item) => selectedIds.includes(item.id));

  const toggleSelectAllVisible = () => {
    if (allVisibleSelected) {
      const visibleSet = new Set(paginated.map((p) => p.id));
      setSelectedIds((prev) => prev.filter((id) => !visibleSet.has(id)));
    } else {
      const next = new Set(selectedIds);
      paginated.forEach((p) => next.add(p.id));
      setSelectedIds(Array.from(next));
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold font-[Poppins]" style={{ color: primaryColor }}>
          Siswa
        </h1>

        <div className="flex items-center gap-2">
          {selectedIds.length > 0 && (
            <button
              type="button"
              onClick={() => setConfirmDeleteIds(selectedIds)}
              className="min-h-[44px] px-4 rounded-[10px] bg-red-600 text-sm font-semibold text-white hover:bg-red-700 transition-colors"
            >
              Hapus ({selectedIds.length})
            </button>
          )}
          <button
            type="button"
            onClick={openAdd}
            className="min-h-[44px] px-5 rounded-[10px] bg-[#F59E0B] text-sm font-semibold text-[#0F172A] hover:bg-[#D97706] hover:text-white transition-colors"
          >
            Tambah Siswa
          </button>
        </div>
      </div>

      {/* Pencarian dan Filter */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-white p-4 rounded-[10px] border border-slate-200">
        <div>
          <label htmlFor="siswa-search" className="block text-sm font-medium text-[#0F172A] mb-1">
            Cari
          </label>
          <input
            id="siswa-search"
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
          <label htmlFor="siswa-filter-kelas" className="block text-sm font-medium text-[#0F172A] mb-1">
            Kelas
          </label>
          <select
            id="siswa-filter-kelas"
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
          <label htmlFor="siswa-sort" className="block text-sm font-medium text-[#0F172A] mb-1">
            Urutkan
          </label>
          <select
            id="siswa-sort"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="w-full min-h-[48px] px-3 text-base rounded-[10px] border border-slate-300 bg-white text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#3B5BDB]"
          >
            <option value="nama-asc">Nama A-Z</option>
            <option value="nama-desc">Nama Z-A</option>
            <option value="kelas">Kelas</option>
            <option value="nisn">NISN</option>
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
          {/* Mobile Cards */}
          <div className="space-y-3 md:hidden">
            {paginated.map((s) => (
              <div
                key={s.id}
                className="bg-white rounded-[10px] border border-slate-200 p-4 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <input
                    type="checkbox"
                    checked={selectedIds.includes(s.id)}
                    onChange={() => toggleSelect(s.id)}
                    aria-label={`Pilih ${s.nama}`}
                    className="w-5 h-5 rounded accent-[#1E3A8A] shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="text-base font-semibold text-[#0F172A] truncate">{s.nama}</p>
                    <p className="text-sm text-slate-600 tabular-nums">
                      {s.kelas} · {s.nisn}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEdit(s)}
                    aria-label={`Ubah ${s.nama}`}
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-[10px] text-slate-600 hover:bg-slate-100"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteIds([s.id])}
                    aria-label={`Hapus ${s.nama}`}
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-[10px] text-red-600 hover:bg-red-50"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Desktop Table */}
          <div className="hidden md:block bg-white rounded-[10px] border border-slate-200 overflow-hidden">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-sm font-semibold text-[#0F172A]">
                  <th className="py-3.5 px-4 w-12">
                    <input
                      type="checkbox"
                      checked={allVisibleSelected}
                      onChange={toggleSelectAllVisible}
                      aria-label="Pilih semua"
                      className="w-4 h-4 rounded accent-[#1E3A8A]"
                    />
                  </th>
                  <th className="py-3.5 px-4">NISN</th>
                  <th className="py-3.5 px-4">Nama</th>
                  <th className="py-3.5 px-4">Kelas</th>
                  <th className="py-3.5 px-4 text-right w-28">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {paginated.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(s.id)}
                        onChange={() => toggleSelect(s.id)}
                        aria-label={`Pilih ${s.nama}`}
                        className="w-4 h-4 rounded accent-[#1E3A8A]"
                      />
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-slate-700">{s.nisn}</td>
                    <td className="py-3 px-4 font-medium text-[#0F172A]">{s.nama}</td>
                    <td className="py-3 px-4 text-slate-700">{s.kelas}</td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEdit(s)}
                          aria-label={`Ubah ${s.nama}`}
                          className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-[8px] text-slate-600 hover:bg-slate-100"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteIds([s.id])}
                          aria-label={`Hapus ${s.nama}`}
                          className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-[8px] text-red-600 hover:bg-red-50"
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
        title={editing ? 'Ubah Siswa' : 'Tambah Siswa'}
        hasUnsavedChanges={hasUnsaved}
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
              form="siswa-form"
              disabled={saving}
              className="w-full sm:w-auto min-h-[48px] px-6 rounded-[10px] bg-[#F59E0B] text-base font-semibold text-[#0F172A] hover:bg-[#D97706] hover:text-white disabled:opacity-60"
            >
              Simpan
            </button>
          </div>
        }
      >
        <form id="siswa-form" onSubmit={handleSave} className="space-y-4">
          <div>
            <label htmlFor="form-nisn" className="block text-sm font-medium text-[#0F172A] mb-1.5">
              NISN *
            </label>
            <input
              id="form-nisn"
              type="text"
              inputMode="numeric"
              maxLength={10}
              value={nisn}
              onChange={(e) => {
                setNisn(e.target.value.replace(/\D/g, ''));
                if (formError) setFormError('');
              }}
              placeholder="0091234501"
              className="w-full min-h-[48px] px-3.5 text-base rounded-[10px] border border-slate-300 bg-white text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#3B5BDB]"
            />
          </div>

          <div>
            <label htmlFor="form-nama" className="block text-sm font-medium text-[#0F172A] mb-1.5">
              Nama *
            </label>
            <input
              id="form-nama"
              type="text"
              value={nama}
              onChange={(e) => {
                setNama(e.target.value);
                if (formError) setFormError('');
              }}
              placeholder="Ahmad Fauzan"
              className="w-full min-h-[48px] px-3.5 text-base rounded-[10px] border border-slate-300 bg-white text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#3B5BDB]"
            />
          </div>

          <div>
            <label htmlFor="form-kelas" className="block text-sm font-medium text-[#0F172A] mb-1.5">
              Kelas *
            </label>
            <input
              id="form-kelas"
              type="text"
              value={kelas}
              onChange={(e) => {
                setKelas(e.target.value);
                if (formError) setFormError('');
              }}
              placeholder="9A"
              className="w-full min-h-[48px] px-3.5 text-base rounded-[10px] border border-slate-300 bg-white text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#3B5BDB]"
            />
          </div>

          {formError && <p className="text-sm font-medium text-red-600">{formError}</p>}
        </form>
      </ModalDialog>

      <ConfirmDialog
        open={confirmDeleteIds !== null}
        title={
          confirmDeleteIds && confirmDeleteIds.length > 1
            ? `Hapus ${confirmDeleteIds.length} siswa?`
            : 'Hapus siswa?'
        }
        onCancel={() => setConfirmDeleteIds(null)}
        onConfirm={() => void handleDeleteConfirm()}
        busy={deleting}
      />
    </div>
  );
}
