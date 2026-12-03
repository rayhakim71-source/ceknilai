import type {
  ActivityLogRecord,
  ExamRecord,
  GradeRecord,
  StaffSettings,
  StudentRecord,
} from '../src/types/portal.ts';

export const SEED_STUDENTS: StudentRecord[] = [
  { id: 'stu-01', nisn: '0091234501', nama: 'Ahmad Fauzan', kelas: '9A' },
  { id: 'stu-02', nisn: '0091234502', nama: 'Aisyah Putri', kelas: '9A' },
  { id: 'stu-03', nisn: '0091234503', nama: 'Bagas Pratama', kelas: '9A' },
  { id: 'stu-04', nisn: '0091234504', nama: 'Bunga Citra', kelas: '9A' },
  { id: 'stu-05', nisn: '0091234505', nama: 'Cahya Nugraha', kelas: '9A' },
  { id: 'stu-06', nisn: '0091234506', nama: 'Dina Kartika', kelas: '9A' },
  { id: 'stu-07', nisn: '0091234507', nama: 'Eko Saputra', kelas: '9A' },
  { id: 'stu-08', nisn: '0091234508', nama: 'Fajar Ramadhan', kelas: '9A' },
  { id: 'stu-09', nisn: '0091234509', nama: 'Gita Permata', kelas: '9A' },
  { id: 'stu-10', nisn: '0091234510', nama: 'Putra Pratama', kelas: '9A' },
  { id: 'stu-11', nisn: '0091234511', nama: 'Hana Kusuma', kelas: '9B' },
  { id: 'stu-12', nisn: '0091234512', nama: 'Ilham Maulana', kelas: '9B' },
  { id: 'stu-13', nisn: '0091234513', nama: 'Intan Sari', kelas: '9B' },
  { id: 'stu-14', nisn: '0091234514', nama: 'Joko Prasetyo', kelas: '9B' },
  { id: 'stu-15', nisn: '0091234515', nama: 'Kartika Dewi', kelas: '9B' },
  { id: 'stu-16', nisn: '0091234516', nama: 'Lutfi Hakim', kelas: '9B' },
  { id: 'stu-17', nisn: '0091234517', nama: 'Maya Sari', kelas: '9B' },
  { id: 'stu-18', nisn: '0091234518', nama: 'Naufal Hidayat', kelas: '9B' },
  { id: 'stu-19', nisn: '0091234519', nama: 'Putra Mahendra', kelas: '9B' },
  { id: 'stu-20', nisn: '0091234520', nama: 'Rafi Akbar', kelas: '9B' },
  { id: 'stu-21', nisn: '0091234521', nama: 'Rani Wulandari', kelas: '9C' },
  { id: 'stu-22', nisn: '0091234522', nama: 'Rizky Aditya', kelas: '9C' },
  { id: 'stu-23', nisn: '0091234523', nama: 'Salsa Bila', kelas: '9C' },
  { id: 'stu-24', nisn: '0091234524', nama: 'Tari Anggraini', kelas: '9C' },
  { id: 'stu-25', nisn: '0091234525', nama: 'Umar Faruq', kelas: '9C' },
  { id: 'stu-26', nisn: '0091234526', nama: 'Vina Amelia', kelas: '9C' },
  { id: 'stu-27', nisn: '0091234527', nama: 'Wahyu Setiawan', kelas: '9C' },
  { id: 'stu-28', nisn: '0091234528', nama: 'Yuda Pratama', kelas: '9C' },
  { id: 'stu-29', nisn: '0091234529', nama: 'Zahra Nabila', kelas: '9C' },
  { id: 'stu-30', nisn: '0091234530', nama: 'Nadia Rahmawati', kelas: '9C' },
];

export const SEED_EXAMS: ExamRecord[] = [
  {
    id: 'exm-01',
    namaUjian: 'Asesmen Sumatif Akhir Semester',
    mataPelajaran: 'Bahasa Inggris',
    tanggal: '2026-12-01',
    kelas: ['9A', '9B', '9C'],
    dirilis: true,
  },
];

export function buildSeedGrades(): GradeRecord[] {
  const grades: GradeRecord[] = [];
  const baseScores = [88, 92, 76, 84, 79, 95, 68, 81, 90, 74, 86, 62, 91, 77, 83, 72, 94, 85, 66, 89, 93, 78, 87, 71, 80, 96, 64, 82, 90, 75];

  SEED_EXAMS.forEach((exam, examIdx) => {
    SEED_STUDENTS.forEach((student, stuIdx) => {
      const raw = baseScores[(stuIdx + examIdx * 7) % baseScores.length] + (examIdx % 2 === 0 ? 2 : -3);
      const nilai = Math.max(55, Math.min(100, raw));
      grades.push({
        id: `grd-${exam.id}-${student.id}`,
        nisn: student.nisn,
        idUjian: exam.id,
        nilai,
        catatan: nilai < 70 ? 'Perlu penguatan materi' : '',
      });
    });
  });

  return grades;
}

export const INITIAL_SETTINGS: StaffSettings = {
  namaSekolah: 'SMPN 1 Bengkalis',
  logoSumber: '',
  logoNilai: '',
  logoNamaFile: '',
  warnaUtama: '#1E3A8A',
  appsScriptUrl: 'https://script.google.com/macros/s/AKfycbzVVTyweBkgV0LoagqbDoYQUeIwR-KxB8Kh8tUR43yQFtEkrPzGTbHG9EiTKItV1ds9qg/exec',
  appsScriptToken: '',
  driveFolderId: '',
  spreadsheetId: '',
  sheetNames: {
    siswa: 'Siswa',
    ujian: 'Ujian',
    nilai: 'Nilai',
    pengaturan: 'Pengaturan',
    akun: 'Akun',
    log: 'Log',
  },
  lastSync: {
    siswa: '',
    ujian: '',
    nilai: '',
  },
};

export const INITIAL_LOGS: ActivityLogRecord[] = [
  {
    id: 'log-01',
    peran: 'superadmin',
    aksi: 'Inisialisasi portal SMPN 1 Bengkalis',
    waktu: '2026-11-18T08:00:00.000Z',
  },
  {
    id: 'log-02',
    peran: 'admin',
    aksi: 'Merilis ujian Asesmen Sumatif Akhir Semester',
    waktu: '2026-11-18T09:15:00.000Z',
  },
];
