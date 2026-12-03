// ATURAN BAKU: lihat designSystem. UI harus selalu minimalis, bersih, dan tanpa teks petunjuk.
import React from 'react';

interface ClassBarChartProps {
  data: Array<{ kelas: string; jumlah: number }>;
  primaryColor: string;
}

export function ClassBarChart({ data, primaryColor }: ClassBarChartProps) {
  if (data.length === 0) {
    return (
      <div className="py-10 text-center text-sm font-medium text-slate-500">
        Belum ada data
      </div>
    );
  }

  const maxCount = Math.max(...data.map((d) => d.jumlah), 1);

  return (
    <div className="w-full space-y-3">
      {data.map((item) => {
        const pct = Math.round((item.jumlah / maxCount) * 100);
        return (
          <div key={item.kelas} className="grid grid-cols-[64px_1fr_44px] items-center gap-3">
            <span className="text-sm font-medium text-[#0F172A] truncate">{item.kelas}</span>
            <div className="h-7 w-full bg-slate-100 rounded-[8px] overflow-hidden">
              <div
                className="h-full rounded-[8px] transition-all duration-300"
                style={{
                  width: `${Math.max(pct, 6)}%`,
                  backgroundColor: primaryColor,
                }}
              />
            </div>
            <span className="text-sm font-semibold text-[#0F172A] text-right tabular-nums">
              {item.jumlah}
            </span>
          </div>
        );
      })}
    </div>
  );
}
