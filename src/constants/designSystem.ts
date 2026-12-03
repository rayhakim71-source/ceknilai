// ATURAN BAKU: lihat designSystem. UI harus selalu minimalis, bersih, dan tanpa teks petunjuk.

/**
 * ATURAN DESAIN PERMANEN (WAJIB DIPATUHI PADA SETIAP PERUBAHAN)
 *
 * 1. Prinsip: Minimalis, bersih, ringkas, dan jelas, tampil seperti produk jadi yang profesional.
 * 2. Tanpa teks panjang: Dilarang paragraf instruksi, tips, teks bantuan, atau penjelasan fungsi
 *    di seluruh tampilan, formulir, dan pengaturan, termasuk penjelasan teknis (Drive, Apps Script,
 *    spreadsheet, format, atau batas ukuran file).
 * 3. Teks hanya label singkat 1-3 kata. Placeholder dikosongkan atau berisi contoh isi murni.
 * 4. Tombol aksi (Simpan, Hapus, Kosongkan) tegas, langsung, dan fungsional dengan kata kerja singkat.
 * 5. Setiap kolom gambar selalu punya tombol "Hapus Gambar" berikon tempat sampah di samping pratinjau.
 * 6. Judul dan subjudul yang bersifat opsional boleh dikosongkan tanpa overlay penutup.
 * 7. Semua kolom edit/teks multi-baris otomatis membesar ke bawah mengikuti isi tanpa bilah gulir internal.
 * 8. Tidak ada gambar bawaan yang ditulis mati di kode atau komponen; bila kosong tampilkan kerangka netral.
 * 9. Tidak ada tombol pengalih tema terang/gelap. Notifikasi hasil aksi tampil hanya 500 ms lalu hilang sendiri.
 * 10. Di HP: header hanya berisi logo dan/atau nama; menu berupa sidebar tersembunyi yang dibuka tombol
 *     120x25px berikon hamburger di tepi kiri tengah layar, tidak ikut ter-scroll, layar belakang terkunci
 *     saat terbuka, dan ketuk di luar untuk menutup.
 * 11. Dilarang pill badge, chip, atau kotak berbingkai menyerupai tombol yang tidak bisa diklik;
 *     dilarang ikon dekoratif tanpa fungsi; ikon hanya untuk kontrol interaktif fungsional.
 * 12. Visual bersih: spasi lega, tanpa elemen dekoratif, tampilan HP 360-430px rapi tanpa elemen tersembunyi.
 */

export const DESIGN_SYSTEM = {
  colors: {
    primary: '#1E3A8A',
    secondary: '#3B5BDB',
    accent: '#F59E0B',
    background: '#F8FAFC',
    surface: '#FFFFFF',
    text: '#0F172A',
    mutedText: '#475569',
    border: '#E2E8F0',
    danger: '#DC2626',
    success: '#16A34A',
  },
  typography: {
    headingFont: "'Poppins', sans-serif",
    bodyFont: "'Inter', sans-serif",
  },
  radius: '10px',
  toastDurationMs: 500,
  mobileSidebarTrigger: {
    widthPx: 25,
    heightPx: 120,
  },
  minTouchTargetPx: 44,
  minInputHeightPx: 48,
  sessionTimeoutMs: 30 * 60 * 1000,
  uploadLimits: {
    maxBytes: 2 * 1024 * 1024,
    allowedMimeTypes: ['image/jpeg', 'image/png'] as const,
  },
} as const;
