// ATURAN BAKU: lihat designSystem. UI harus selalu minimalis, bersih, dan tanpa teks petunjuk.
import React, { useCallback, useEffect, useState } from 'react';
import { ClassBarChart } from '../../components/shared/ClassBarChart';
import { fetchDashboard } from '../../services/api';
import type { DashboardSummary } from '../../types/portal';

interface DasborPageProps {
  primaryColor: string;
}

export function DasborPage({ primaryColor }: DasborPageProps) {
  const [data, setData] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const res = await fetchDashboard();
      setData(res);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-8 w-36 bg-slate-200 rounded-[8px] animate-pulse" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 bg-white rounded-[10px] border border-slate-200 animate-pulse" />
          ))}
        </div>
        <div className="h-52 bg-white rounded-[10px] border border-slate-200 animate-pulse" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="bg-white rounded-[10px] border border-slate-200 p-8 text-center space-y-4">
        <p className="text-base font-medium text-[#0F172A]">Gagal memuat</p>
        <button
          type="button"
          onClick={() => void load()}
          className="min-h-[44px] px-5 rounded-[10px] border border-slate-300 text-sm font-medium text-[#0F172A] hover:bg-slate-50"
        >
          Coba Lagi
        </button>
      </div>
    );
  }

  const cards = [
    { label: 'Jumlah Siswa', value: data.totalSiswa },
    { label: 'Jumlah Ujian', value: data.totalUjian },
    { label: 'Ujian Dirilis', value: data.ujianDirilis },
    { label: 'Belum Dirilis', value: data.ujianBelumDirilis },
  ];

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold font-[Poppins]" style={{ color: primaryColor }}>
        Dasbor
      </h1>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {cards.map((card) => (
          <div
            key={card.label}
            className="bg-white rounded-[10px] border border-slate-200 shadow-sm p-4 lg:p-5 space-y-2"
          >
            <p className="text-sm text-slate-600">{card.label}</p>
            <p className="text-2xl lg:text-3xl font-bold text-[#0F172A] tabular-nums">
              {card.value}
            </p>
          </div>
        ))}
      </div>

      <section className="bg-white rounded-[10px] border border-slate-200 shadow-sm p-5 lg:p-6 space-y-4">
        <h2 className="text-lg font-semibold text-[#0F172A] font-[Poppins]">Siswa per Kelas</h2>
        <ClassBarChart data={data.siswaPerKelas} primaryColor={primaryColor} />
      </section>
    </div>
  );
}
