export type UserRole = 'admin' | 'superadmin';

export interface StudentRecord {
  id: string;
  nisn: string;
  nama: string;
  kelas: string;
}

export interface PublicStudentMatch {
  id: string;
  nama: string;
  kelas: string;
}

export interface ExamRecord {
  id: string;
  namaUjian: string;
  mataPelajaran: string;
  tanggal: string;
  kelas: string[];
  dirilis: boolean;
}

export interface GradeRecord {
  id: string;
  nisn: string;
  idUjian: string;
  nilai: number;
  catatan: string;
}

export interface StudentGradeItem {
  idUjian: string;
  namaUjian: string;
  mataPelajaran: string;
  tanggal: string;
  nilai: number;
  catatan: string;
}

export interface StudentGradeCardResult {
  nama: string;
  kelas: string;
  maskedNisn: string;
  grades: StudentGradeItem[];
}

export type LogoSource = '' | 'drive' | 'tautan';

export interface PublicSettings {
  namaSekolah: string;
  logoSumber: LogoSource;
  logoNilai: string;
  logoNamaFile: string;
  warnaUtama: string;
  appsScriptUrl: string;
}

export interface SheetNamesConfig {
  siswa: string;
  ujian: string;
  nilai: string;
  pengaturan: string;
  akun: string;
  log: string;
}

export interface SyncTimestamps {
  siswa: string;
  ujian: string;
  nilai: string;
}

export interface StaffSettings extends PublicSettings {
  appsScriptToken: string;
  driveFolderId: string;
  spreadsheetId: string;
  sheetNames: SheetNamesConfig;
  lastSync: SyncTimestamps;
}

export interface ActivityLogRecord {
  id: string;
  peran: UserRole;
  aksi: string;
  waktu: string;
}

export interface DashboardSummary {
  totalSiswa: number;
  totalUjian: number;
  ujianDirilis: number;
  ujianBelumDirilis: number;
  siswaPerKelas: Array<{ kelas: string; jumlah: number }>;
}

export interface EnrichedGradeRecord {
  id: string;
  nisn: string;
  namaSiswa: string;
  kelasSiswa: string;
  idUjian: string;
  namaUjian: string;
  mataPelajaran: string;
  tanggalUjian: string;
  nilai: number;
  catatan: string;
}

export interface ImportRowInput {
  nisn: string;
  nama: string;
  kelas: string;
  mataPelajaran: string;
  namaUjian: string;
  nilai: number;
  tanggal: string;
}

export interface ImportPreviewResult {
  addedStudents: number;
  addedExams: number;
  addedGrades: number;
  updatedGrades: number;
  skipped: number;
}

export interface SavedCsvSummary {
  id: string;
  fileName: string;
  rowCount: number;
  uploadedAt: string;
}

export interface SavedCsvDetail extends SavedCsvSummary {
  content: string;
}

