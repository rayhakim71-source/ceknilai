// ATURAN BAKU: lihat designSystem. UI harus selalu minimalis, bersih, dan tanpa teks petunjuk.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pagination } from '../../components/shared/Pagination';
import { fetchLogs } from '../../services/api';
import type { ActivityLogRecord } from '../../types/portal';

interface LogPageProps {
  primaryColor: string;
}

const PAGE_SIZE = 15;

function formatLogTime(iso: string): string {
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

export function LogPage({ primaryColor }: LogPageProps) {
  const [logs, setLogs] = useState<ActivityLogRecord[]>([]);
  const [roleFilter, setRoleFilter] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const list = await fetchLogs();
      setLogs(list);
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
    return logs.filter((l) => {
      if (roleFilter && l.peran !== roleFilter) return false;
      if (q && !l.aksi.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [logs, roleFilter, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginated = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, safePage]);

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold font-[Poppins]" style={{ color: primaryColor }}>
        Log
      </h1>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-white p-4 rounded-[10px] border border-slate-200">
        <div>
          <label htmlFor="log-search" className="block text-sm font-medium text-[#0F172A] mb-1">
            Cari
          </label>
          <input
            id="log-search"
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Merilis ujian"
            className="w-full min-h-[48px] px-3.5 text-base rounded-[10px] border border-slate-300 bg-white text-[#0F172A]"
          />
        </div>

        <div>
          <label htmlFor="log-role" className="block text-sm font-medium text-[#0F172A] mb-1">
            Peran
          </label>
          <select
            id="log-role"
            value={roleFilter}
            onChange={(e) => {
              setRoleFilter(e.target.value);
              setPage(1);
            }}
            className="w-full min-h-[48px] px-3 text-base rounded-[10px] border border-slate-300 bg-white text-[#0F172A]"
          >
            <option value="">Semua</option>
            <option value="admin">Admin</option>
            <option value="superadmin">Superadmin</option>
          </select>
        </div>
      </div>

      {loading ? (
        <div className="space-y-2">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-14 bg-white rounded-[10px] border border-slate-200 animate-pulse" />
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
          <div className="space-y-2 md:hidden">
            {paginated.map((item) => (
              <div
                key={item.id}
                className="bg-white rounded-[10px] border border-slate-200 p-4 space-y-1"
              >
                <p className="text-base font-medium text-[#0F172A]">{item.aksi}</p>
                <p className="text-sm text-slate-600 tabular-nums">
                  {item.peran === 'superadmin' ? 'Superadmin' : 'Admin'} · {formatLogTime(item.waktu)}
                </p>
              </div>
            ))}
          </div>

          <div className="hidden md:block bg-white rounded-[10px] border border-slate-200 overflow-hidden">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-sm font-semibold text-[#0F172A]">
                  <th className="py-3.5 px-4">Waktu</th>
                  <th className="py-3.5 px-4">Peran</th>
                  <th className="py-3.5 px-4">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {paginated.map((item) => (
                  <tr key={item.id}>
                    <td className="py-3 px-4 tabular-nums text-slate-600 whitespace-nowrap">
                      {formatLogTime(item.waktu)}
                    </td>
                    <td className="py-3 px-4 font-medium text-[#0F172A] whitespace-nowrap">
                      {item.peran === 'superadmin' ? 'Superadmin' : 'Admin'}
                    </td>
                    <td className="py-3 px-4 text-[#0F172A]">{item.aksi}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <Pagination page={safePage} totalPages={totalPages} onPageChange={setPage} />
        </>
      )}
    </div>
  );
}
