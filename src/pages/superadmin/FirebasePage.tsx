// ATURAN BAKU: lihat designSystem. UI harus selalu minimalis, bersih, dan tanpa teks petunjuk.
import React from 'react';

interface FirebasePageProps {
  primaryColor: string;
}

export function FirebasePage({ primaryColor }: FirebasePageProps) {
  return (
    <div className="max-w-xl space-y-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold font-[Poppins]" style={{ color: primaryColor }}>
          Firebase
        </h1>
        <span className="text-sm font-medium text-slate-500">Belum aktif</span>
      </div>

      <div className="bg-white rounded-[10px] border border-slate-200 p-5 lg:p-6 space-y-4 opacity-60">
        <div>
          <label htmlFor="fb-project" className="block text-sm font-medium text-[#0F172A] mb-1.5">
            ID Proyek
          </label>
          <input
            id="fb-project"
            type="text"
            disabled
            value=""
            readOnly
            className="w-full min-h-[48px] px-3.5 text-base rounded-[10px] border border-slate-300 bg-slate-100 text-slate-500 cursor-not-allowed"
          />
        </div>

        <div>
          <label htmlFor="fb-collection" className="block text-sm font-medium text-[#0F172A] mb-1.5">
            Koleksi
          </label>
          <input
            id="fb-collection"
            type="text"
            disabled
            value=""
            readOnly
            className="w-full min-h-[48px] px-3.5 text-base rounded-[10px] border border-slate-300 bg-slate-100 text-slate-500 cursor-not-allowed"
          />
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="button"
            disabled
            className="w-full sm:w-auto min-h-[48px] px-6 rounded-[10px] bg-slate-300 text-base font-semibold text-slate-600 cursor-not-allowed"
          >
            Sinkronkan
          </button>
        </div>
      </div>
    </div>
  );
}
