// ATURAN BAKU: lihat designSystem. UI harus selalu minimalis, bersih, dan tanpa teks petunjuk.
import React from 'react';

interface NotFoundPageProps {
  primaryColor: string;
  onGoHome: () => void;
}

export function NotFoundPage({ primaryColor, onGoHome }: NotFoundPageProps) {
  return (
    <div className="max-w-md mx-auto py-16 text-center space-y-5">
      <p className="text-5xl font-bold tabular-nums font-[Poppins]" style={{ color: primaryColor }}>
        404
      </p>
      <h1 className="text-xl font-semibold text-[#0F172A] font-[Poppins]">
        Halaman tidak ditemukan
      </h1>
      <button
        type="button"
        onClick={onGoHome}
        className="min-h-[48px] px-6 rounded-[10px] bg-[#F59E0B] text-[#0F172A] font-semibold text-base hover:bg-[#D97706] hover:text-white transition-colors"
      >
        Kembali ke Beranda
      </button>
    </div>
  );
}
