import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  ActivityLogRecord,
  DashboardSummary,
  EnrichedGradeRecord,
  ExamRecord,
  GradeRecord,
  ImportPreviewResult,
  ImportRowInput,
  PublicSettings,
  PublicStudentMatch,
  SavedCsvDetail,
  SavedCsvSummary,
  StaffSettings,
  StudentGradeCardResult,
  StudentRecord,
  UserRole,
} from '../src/types/portal.ts';
import {
  INITIAL_LOGS,
  INITIAL_SETTINGS,
  SEED_EXAMS,
  SEED_STUDENTS,
  buildSeedGrades,
} from './seedData.ts';

interface AccountHash {
  peran: UserRole;
  salt: string;
  hash: string;
}

function hashWithSalt(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function createHashedAccount(peran: UserRole, initialPassword: string): AccountHash {
  const salt = crypto.randomBytes(16).toString('hex');
  return {
    peran,
    salt,
    hash: hashWithSalt(initialPassword, salt),
  };
}

function verifyPasswordHash(password: string, account: AccountHash): boolean {
  const candidate = hashWithSalt(password, account.salt);
  const bufA = Buffer.from(candidate, 'hex');
  const bufB = Buffer.from(account.hash, 'hex');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function normalizeStoredNisn(raw: unknown): string {
  let s = String(raw ?? '').trim().replace(/^'+/, '').trim();
  if (/^\d{8,9}$/.test(s)) {
    s = s.padStart(10, '0');
  }
  return s;
}

const BASE_DATA_DIR =
  process.env.VERCEL === '1'
    ? path.join('/tmp', 'cns-portal-data')
    : path.resolve(process.cwd(), 'data');
const STATE_FILE = path.join(BASE_DATA_DIR, 'portal-state.json');
const CSV_DIR = path.join(BASE_DATA_DIR, 'csv');

interface PersistedState {
  students?: StudentRecord[];
  exams?: ExamRecord[];
  grades?: GradeRecord[];
  settings?: StaffSettings;
  logs?: ActivityLogRecord[];
  accounts?: AccountHash[];
  uploadedImages?: Array<[string, string]>;
  savedCsvs?: SavedCsvDetail[];
}

class PortalDataStore {
  private students: StudentRecord[] = [...SEED_STUDENTS];
  private exams: ExamRecord[] = SEED_EXAMS.map((e) => ({ ...e, kelas: [...e.kelas] }));
  private grades: GradeRecord[] = buildSeedGrades();
  private settings: StaffSettings = {
    ...INITIAL_SETTINGS,
    appsScriptUrl: (process.env.APPS_SCRIPT_URL || INITIAL_SETTINGS.appsScriptUrl || '').trim(),
    appsScriptToken: (process.env.APPS_SCRIPT_TOKEN || INITIAL_SETTINGS.appsScriptToken || '').trim(),
    sheetNames: { ...INITIAL_SETTINGS.sheetNames },
    lastSync: { ...INITIAL_SETTINGS.lastSync },
  };
  private logs: ActivityLogRecord[] = [...INITIAL_LOGS];
  private accounts: AccountHash[] = [
    createHashedAccount('admin', 'admin123'),
    createHashedAccount('superadmin', 'superadmin123'),
  ];
  private uploadedImages: Map<string, string> = new Map();
  private savedCsvs: SavedCsvDetail[] = [];

  constructor() {
    this.loadFromDisk();
  }

  private loadFromDisk(): void {
    try {
      if (!fs.existsSync(STATE_FILE)) return;
      const raw = fs.readFileSync(STATE_FILE, 'utf8');
      const parsed = JSON.parse(raw) as PersistedState;
      if (Array.isArray(parsed.students)) {
        this.students = parsed.students.map((s) => ({ ...s, nisn: normalizeStoredNisn(s.nisn) }));
      }
      if (Array.isArray(parsed.exams)) {
        this.exams = parsed.exams;
      }
      if (Array.isArray(parsed.grades)) {
        this.grades = parsed.grades.map((g) => ({ ...g, nisn: normalizeStoredNisn(g.nisn) }));
      }
      if (parsed.settings) {
        this.settings = {
          ...this.settings,
          ...parsed.settings,
          sheetNames: { ...this.settings.sheetNames, ...(parsed.settings.sheetNames || {}) },
          lastSync: { ...this.settings.lastSync, ...(parsed.settings.lastSync || {}) },
        };
      }
      if (Array.isArray(parsed.logs)) {
        this.logs = parsed.logs;
      }
      if (Array.isArray(parsed.accounts) && parsed.accounts.length > 0) {
        this.accounts = parsed.accounts;
      }
      if (Array.isArray(parsed.uploadedImages)) {
        this.uploadedImages = new Map(parsed.uploadedImages);
      }
      if (Array.isArray(parsed.savedCsvs)) {
        this.savedCsvs = parsed.savedCsvs;
      }
    } catch {
      // ignore corrupted or unreadable state file
    }
  }

  private persist(): void {
    try {
      const dir = path.dirname(STATE_FILE);
      fs.mkdirSync(dir, { recursive: true });
      const payload: PersistedState = {
        students: this.students,
        exams: this.exams,
        grades: this.grades,
        settings: this.settings,
        logs: this.logs,
        accounts: this.accounts,
        uploadedImages: Array.from(this.uploadedImages.entries()),
        savedCsvs: this.savedCsvs,
      };
      const tmp = `${STATE_FILE}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(payload), 'utf8');
      fs.renameSync(tmp, STATE_FILE);
    } catch {
      // ignore write errors in read-only runtimes
    }
  }

  getPublicSettings(): PublicSettings {
    return {
      namaSekolah: this.settings.namaSekolah,
      logoSumber: this.settings.logoSumber,
      logoNilai: this.settings.logoNilai,
      logoNamaFile: this.settings.logoNamaFile,
      warnaUtama: this.settings.warnaUtama,
      appsScriptUrl: this.settings.appsScriptUrl,
    };
  }

  getStaffSettings(): StaffSettings {
    return {
      ...this.settings,
      sheetNames: { ...this.settings.sheetNames },
      lastSync: { ...this.settings.lastSync },
    };
  }

  updateSettings(partial: Partial<StaffSettings>, role: UserRole): StaffSettings {
    if (typeof partial.namaSekolah === 'string' && partial.namaSekolah.trim()) {
      this.settings.namaSekolah = partial.namaSekolah.trim();
    }
    if (partial.logoSumber !== undefined) {
      this.settings.logoSumber = partial.logoSumber;
    }
    if (partial.logoNilai !== undefined) {
      this.settings.logoNilai = partial.logoNilai;
    }
    if (partial.logoNamaFile !== undefined) {
      this.settings.logoNamaFile = partial.logoNamaFile;
    }
    if (typeof partial.warnaUtama === 'string' && /^#[0-9A-Fa-f]{6}$/.test(partial.warnaUtama)) {
      this.settings.warnaUtama = partial.warnaUtama;
    }
    if (partial.appsScriptUrl !== undefined) {
      this.settings.appsScriptUrl = partial.appsScriptUrl.trim();
    }
    if (partial.appsScriptToken !== undefined) {
      this.settings.appsScriptToken = partial.appsScriptToken.trim();
    }
    if (partial.driveFolderId !== undefined) {
      this.settings.driveFolderId = partial.driveFolderId.trim();
    }
    if (partial.spreadsheetId !== undefined) {
      this.settings.spreadsheetId = partial.spreadsheetId.trim();
    }
    if (partial.sheetNames) {
      this.settings.sheetNames = {
        ...this.settings.sheetNames,
        ...partial.sheetNames,
      };
    }
    if (partial.lastSync) {
      this.settings.lastSync = {
        ...this.settings.lastSync,
        ...partial.lastSync,
      };
    }
    this.addLog(role, 'Memperbarui pengaturan');
    return this.getStaffSettings();
  }

  saveLocalUploadedImage(fileId: string, dataUri: string): void {
    this.uploadedImages.set(fileId, dataUri);
    this.persist();
  }

  getLocalUploadedImage(fileId: string): string | null {
    return this.uploadedImages.get(fileId) || null;
  }

  deleteLocalUploadedImage(fileId: string): void {
    this.uploadedImages.delete(fileId);
    this.persist();
  }

  replaceRemoteData(payload: {
    siswa?: StudentRecord[];
    ujian?: ExamRecord[];
    nilai?: GradeRecord[];
    pengaturan?: Partial<PublicSettings>;
  }): void {
    if (Array.isArray(payload.siswa) && payload.siswa.length > 0) {
      this.students = payload.siswa.map((s) => ({ ...s, nisn: normalizeStoredNisn(s.nisn) }));
    }
    if (Array.isArray(payload.ujian) && payload.ujian.length > 0) {
      this.exams = payload.ujian;
    }
    if (Array.isArray(payload.nilai)) {
      this.grades = payload.nilai.map((g) => ({ ...g, nisn: normalizeStoredNisn(g.nisn) }));
    }
    if (payload.pengaturan) {
      if (payload.pengaturan.namaSekolah) this.settings.namaSekolah = payload.pengaturan.namaSekolah;
      if (payload.pengaturan.warnaUtama) this.settings.warnaUtama = payload.pengaturan.warnaUtama;
      if (payload.pengaturan.logoSumber !== undefined) this.settings.logoSumber = payload.pengaturan.logoSumber;
      if (payload.pengaturan.logoNilai !== undefined) this.settings.logoNilai = payload.pengaturan.logoNilai;
      if (payload.pengaturan.logoNamaFile !== undefined) this.settings.logoNamaFile = payload.pengaturan.logoNamaFile;
    }
    this.persist();
  }

  // Public student search: returns max 5 items with ONLY id, nama, kelas (never nisn)
  searchPublicStudents(query: string): PublicStudentMatch[] {
    const clean = query.trim().toLowerCase();
    const compact = clean.split('.').join('').split(' ').join('');
    if (clean.length < 3 && compact.length < 3) return [];
    const matches: PublicStudentMatch[] = [];
    for (const s of this.students) {
      const lower = s.nama.toLowerCase();
      const lowerCompact = lower.split('.').join('').split(' ').join('');
      if (lower.includes(clean) || (compact.length >= 3 && lowerCompact.includes(compact))) {
        matches.push({ id: s.id, nama: s.nama, kelas: s.kelas });
        if (matches.length >= 5) break;
      }
    }
    return matches;
  }

  // Server-side NISN verification returning ONLY released grades for that student
  checkStudentGrades(studentId: string, nisnInput: string): { ok: boolean; data?: StudentGradeCardResult; error?: string } {
    const nisnClean = nisnInput.trim();
    const student = this.students.find((s) => s.id === studentId);
    const storedNisn = student ? normalizeStoredNisn(student.nisn) : '';
    if (!student || !nisnClean || storedNisn !== nisnClean) {
      return { ok: false, error: 'NISN salah' };
    }

    const releasedExamMap = new Map<string, ExamRecord>();
    for (const exam of this.exams) {
      if (exam.dirilis) {
        releasedExamMap.set(exam.id, exam);
      }
    }

    const items = this.grades
      .filter((g) => g.nisn === student.nisn && releasedExamMap.has(g.idUjian))
      .map((g) => {
        const exam = releasedExamMap.get(g.idUjian)!;
        return {
          idUjian: exam.id,
          namaUjian: exam.namaUjian,
          mataPelajaran: exam.mataPelajaran,
          tanggal: exam.tanggal,
          nilai: g.nilai,
          catatan: g.catatan,
        };
      })
      .sort((a, b) => b.tanggal.localeCompare(a.tanggal));

    const maskedNisn =
      student.nisn.length >= 6
        ? `${student.nisn.slice(0, 4)}••••${student.nisn.slice(-2)}`
        : '••••';

    return {
      ok: true,
      data: {
        nama: student.nama,
        kelas: student.kelas,
        maskedNisn,
        grades: items,
      },
    };
  }

  verifyLogin(password: string): UserRole | null {
    for (const acc of this.accounts) {
      if (verifyPasswordHash(password, acc)) {
        return acc.peran;
      }
    }
    return null;
  }

  changePassword(params: {
    targetRole: UserRole;
    oldPassword?: string;
    newPassword: string;
    bySuperadmin: boolean;
    actorRole: UserRole;
  }): { ok: boolean; error?: string } {
    if (!params.newPassword || params.newPassword.length < 8) {
      return { ok: false, error: 'Kata sandi minimal 8 karakter' };
    }
    const idx = this.accounts.findIndex((a) => a.peran === params.targetRole);
    if (idx === -1) {
      return { ok: false, error: 'Peran tidak ditemukan' };
    }
    if (!params.bySuperadmin) {
      if (!params.oldPassword || !verifyPasswordHash(params.oldPassword, this.accounts[idx])) {
        return { ok: false, error: 'Kata sandi lama salah' };
      }
    }
    this.accounts[idx] = createHashedAccount(params.targetRole, params.newPassword);
    this.addLog(params.actorRole, `Mengubah kata sandi ${params.targetRole}`);
    return { ok: true };
  }

  getDashboardSummary(): DashboardSummary {
    const classCounts = new Map<string, number>();
    for (const s of this.students) {
      classCounts.set(s.kelas, (classCounts.get(s.kelas) || 0) + 1);
    }
    const siswaPerKelas = Array.from(classCounts.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([kelas, jumlah]) => ({ kelas, jumlah }));

    const ujianDirilis = this.exams.filter((e) => e.dirilis).length;
    return {
      totalSiswa: this.students.length,
      totalUjian: this.exams.length,
      ujianDirilis,
      ujianBelumDirilis: this.exams.length - ujianDirilis,
      siswaPerKelas,
    };
  }

  listStudents(): StudentRecord[] {
    return [...this.students];
  }

  createStudent(input: { nisn: string; nama: string; kelas: string }, actor: UserRole): { ok: boolean; data?: StudentRecord; error?: string } {
    const nisn = input.nisn.trim();
    const nama = input.nama.trim();
    const kelas = input.kelas.trim();
    if (!/^\d{10}$/.test(nisn)) {
      return { ok: false, error: 'NISN wajib 10 digit angka' };
    }
    if (!nama || !kelas) {
      return { ok: false, error: 'Semua kolom wajib diisi' };
    }
    if (this.students.some((s) => s.nisn === nisn)) {
      return { ok: false, error: 'NISN sudah terdaftar' };
    }
    const record: StudentRecord = {
      id: `stu-${crypto.randomUUID().slice(0, 8)}`,
      nisn,
      nama,
      kelas,
    };
    this.students.push(record);
    this.addLog(actor, `Menambah siswa ${nama}`);
    return { ok: true, data: record };
  }

  updateStudent(id: string, input: { nisn: string; nama: string; kelas: string }, actor: UserRole): { ok: boolean; data?: StudentRecord; error?: string } {
    const idx = this.students.findIndex((s) => s.id === id);
    if (idx === -1) return { ok: false, error: 'Siswa tidak ditemukan' };
    const nisn = input.nisn.trim();
    const nama = input.nama.trim();
    const kelas = input.kelas.trim();
    if (!/^\d{10}$/.test(nisn)) {
      return { ok: false, error: 'NISN wajib 10 digit angka' };
    }
    if (!nama || !kelas) {
      return { ok: false, error: 'Semua kolom wajib diisi' };
    }
    if (this.students.some((s) => s.nisn === nisn && s.id !== id)) {
      return { ok: false, error: 'NISN sudah terdaftar' };
    }
    const oldNisn = this.students[idx].nisn;
    const updated: StudentRecord = { id, nisn, nama, kelas };
    this.students[idx] = updated;
    if (oldNisn !== nisn) {
      this.grades = this.grades.map((g) => (g.nisn === oldNisn ? { ...g, nisn } : g));
    }
    this.addLog(actor, `Mengubah siswa ${nama}`);
    return { ok: true, data: updated };
  }

  deleteStudents(ids: string[], actor: UserRole): number {
    const idSet = new Set(ids);
    const removedStudents = this.students.filter((s) => idSet.has(s.id));
    if (removedStudents.length === 0) return 0;
    const removedNisns = new Set(removedStudents.map((s) => s.nisn));
    this.students = this.students.filter((s) => !idSet.has(s.id));
    this.grades = this.grades.filter((g) => !removedNisns.has(g.nisn));
    this.addLog(actor, `Menghapus ${removedStudents.length} siswa`);
    return removedStudents.length;
  }

  listExams(): ExamRecord[] {
    return this.exams.map((e) => ({ ...e, kelas: [...e.kelas] }));
  }

  createExam(input: { namaUjian: string; mataPelajaran: string; tanggal: string; kelas: string[] }, actor: UserRole): { ok: boolean; data?: ExamRecord; error?: string } {
    const namaUjian = input.namaUjian.trim();
    const mataPelajaran = 'Bahasa Inggris';
    const tanggal = input.tanggal.trim();
    const kelas = input.kelas.map((k) => k.trim()).filter(Boolean);
    if (!namaUjian || !tanggal || kelas.length === 0) {
      return { ok: false, error: 'Semua kolom wajib diisi' };
    }
    const exam: ExamRecord = {
      id: `exm-${crypto.randomUUID().slice(0, 8)}`,
      namaUjian,
      mataPelajaran,
      tanggal,
      kelas,
      dirilis: false,
    };
    this.exams.push(exam);
    this.addLog(actor, `Menambah ujian ${namaUjian}`);
    return { ok: true, data: exam };
  }

  updateExam(id: string, input: { namaUjian: string; mataPelajaran: string; tanggal: string; kelas: string[]; dirilis?: boolean }, actor: UserRole): { ok: boolean; data?: ExamRecord; error?: string } {
    const idx = this.exams.findIndex((e) => e.id === id);
    if (idx === -1) return { ok: false, error: 'Ujian tidak ditemukan' };
    const namaUjian = input.namaUjian.trim();
    const mataPelajaran = 'Bahasa Inggris';
    const tanggal = input.tanggal.trim();
    const kelas = input.kelas.map((k) => k.trim()).filter(Boolean);
    if (!namaUjian || !tanggal || kelas.length === 0) {
      return { ok: false, error: 'Semua kolom wajib diisi' };
    }
    const updated: ExamRecord = {
      id,
      namaUjian,
      mataPelajaran,
      tanggal,
      kelas,
      dirilis: input.dirilis ?? this.exams[idx].dirilis,
    };
    this.exams[idx] = updated;
    this.addLog(actor, `Mengubah ujian ${namaUjian}`);
    return { ok: true, data: updated };
  }

  toggleExamRelease(id: string, dirilis: boolean, actor: UserRole): { ok: boolean; data?: ExamRecord; error?: string } {
    const idx = this.exams.findIndex((e) => e.id === id);
    if (idx === -1) return { ok: false, error: 'Ujian tidak ditemukan' };
    this.exams[idx] = { ...this.exams[idx], dirilis };
    this.addLog(actor, `${dirilis ? 'Merilis' : 'Menutup'} ujian ${this.exams[idx].namaUjian}`);
    return { ok: true, data: this.exams[idx] };
  }

  deleteExam(id: string, actor: UserRole): boolean {
    const target = this.exams.find((e) => e.id === id);
    if (!target) return false;
    this.exams = this.exams.filter((e) => e.id !== id);
    this.grades = this.grades.filter((g) => g.idUjian !== id);
    this.addLog(actor, `Menghapus ujian ${target.namaUjian}`);
    return true;
  }

  listRawGrades(): GradeRecord[] {
    return [...this.grades];
  }

  listEnrichedGrades(): EnrichedGradeRecord[] {
    const studentMap = new Map(this.students.map((s) => [s.nisn, s]));
    const examMap = new Map(this.exams.map((e) => [e.id, e]));
    return this.grades
      .map((g) => {
        const stu = studentMap.get(g.nisn);
        const exm = examMap.get(g.idUjian);
        if (!stu || !exm) return null;
        return {
          id: g.id,
          nisn: g.nisn,
          namaSiswa: stu.nama,
          kelasSiswa: stu.kelas,
          idUjian: g.idUjian,
          namaUjian: exm.namaUjian,
          mataPelajaran: exm.mataPelajaran,
          tanggalUjian: exm.tanggal,
          nilai: g.nilai,
          catatan: g.catatan,
        };
      })
      .filter((x): x is EnrichedGradeRecord => x !== null);
  }

  upsertGrade(input: { nisn: string; idUjian: string; nilai: number; catatan?: string }, actor: UserRole): { ok: boolean; data?: GradeRecord; error?: string } {
    const nisn = input.nisn.trim();
    const idUjian = input.idUjian.trim();
    const nilai = Number(input.nilai);
    const catatan = (input.catatan || '').trim();
    const stu = this.students.find((s) => s.nisn === nisn);
    const exm = this.exams.find((e) => e.id === idUjian);
    if (!stu) return { ok: false, error: 'Siswa tidak ditemukan' };
    if (!exm) return { ok: false, error: 'Ujian tidak ditemukan' };
    if (Number.isNaN(nilai) || nilai < 0 || nilai > 100) {
      return { ok: false, error: 'Nilai wajib antara 0 dan 100' };
    }
    const existingIdx = this.grades.findIndex((g) => g.nisn === nisn && g.idUjian === idUjian);
    if (existingIdx >= 0) {
      const updated = { ...this.grades[existingIdx], nilai, catatan };
      this.grades[existingIdx] = updated;
      this.addLog(actor, `Memperbarui nilai ${stu.nama} (${exm.namaUjian})`);
      return { ok: true, data: updated };
    }
    const created: GradeRecord = {
      id: `grd-${crypto.randomUUID().slice(0, 8)}`,
      nisn,
      idUjian,
      nilai,
      catatan,
    };
    this.grades.push(created);
    this.addLog(actor, `Menambah nilai ${stu.nama} (${exm.namaUjian})`);
    return { ok: true, data: created };
  }

  deleteGrade(id: string, actor: UserRole): boolean {
    const idx = this.grades.findIndex((g) => g.id === id);
    if (idx === -1) return false;
    this.grades.splice(idx, 1);
    this.addLog(actor, 'Menghapus nilai');
    return true;
  }

  previewImport(rows: ImportRowInput[]): ImportPreviewResult {
    const existingNisns = new Set(this.students.map((s) => s.nisn));
    const newNisns = new Set<string>();
    const existingExamKeys = new Set(
      this.exams.map((e) => `${e.namaUjian.toLowerCase()}::${e.mataPelajaran.toLowerCase()}`)
    );
    const newExamKeys = new Set<string>();

    let addedStudents = 0;
    let addedExams = 0;
    let addedGrades = 0;
    let updatedGrades = 0;
    let skipped = 0;

    for (const row of rows) {
      const nisn = normalizeStoredNisn(row.nisn);
      const nama = (row.nama || '').trim();
      const kelas = (row.kelas || '').trim();
      const mapel = 'Bahasa Inggris';
      const ujian = (row.namaUjian || '').trim() || 'Asesmen Sumatif Akhir Semester';
      const nilai = Number(row.nilai);

      if (!/^\d{10}$/.test(nisn) || !nama || !kelas || Number.isNaN(nilai) || nilai < 0 || nilai > 100) {
        skipped++;
        continue;
      }

      if (!existingNisns.has(nisn) && !newNisns.has(nisn)) {
        newNisns.add(nisn);
        addedStudents++;
      }

      const exKey = `${ujian.toLowerCase()}::${mapel.toLowerCase()}`;
      let examObj = this.exams.find(
        (e) => e.namaUjian.toLowerCase() === ujian.toLowerCase() && e.mataPelajaran.toLowerCase() === mapel.toLowerCase()
      );
      if (!examObj && !newExamKeys.has(exKey)) {
        newExamKeys.add(exKey);
        addedExams++;
      }

      if (examObj && this.grades.some((g) => g.nisn === nisn && g.idUjian === examObj!.id)) {
        updatedGrades++;
      } else {
        addedGrades++;
      }
    }

    return { addedStudents, addedExams, addedGrades, updatedGrades, skipped };
  }

  applyImport(rows: ImportRowInput[], actor: UserRole): ImportPreviewResult {
    let addedStudents = 0;
    let addedExams = 0;
    let addedGrades = 0;
    let updatedGrades = 0;
    let skipped = 0;

    for (const row of rows) {
      const nisn = normalizeStoredNisn(row.nisn);
      const nama = (row.nama || '').trim();
      const kelas = (row.kelas || '').trim();
      const mapel = 'Bahasa Inggris';
      const ujian = (row.namaUjian || '').trim() || 'Asesmen Sumatif Akhir Semester';
      const tanggal = (row.tanggal || '').trim() || new Date().toISOString().slice(0, 10);
      const nilai = Number(row.nilai);

      if (!/^\d{10}$/.test(nisn) || !nama || !kelas || Number.isNaN(nilai) || nilai < 0 || nilai > 100) {
        skipped++;
        continue;
      }

      const existingStudent = this.students.find((s) => s.nisn === nisn);
      if (!existingStudent) {
        this.students.push({
          id: `stu-${crypto.randomUUID().slice(0, 8)}`,
          nisn,
          nama,
          kelas,
        });
        addedStudents++;
      } else if (existingStudent.nama !== nama || existingStudent.kelas !== kelas) {
        existingStudent.nama = nama;
        existingStudent.kelas = kelas;
      }

      let exam = this.exams.find(
        (e) => e.namaUjian.toLowerCase() === ujian.toLowerCase() && e.mataPelajaran.toLowerCase() === mapel.toLowerCase()
      );
      if (!exam) {
        exam = {
          id: `exm-${crypto.randomUUID().slice(0, 8)}`,
          namaUjian: ujian,
          mataPelajaran: mapel,
          tanggal,
          kelas: [kelas],
          dirilis: false,
        };
        this.exams.push(exam);
        addedExams++;
      } else if (!exam.kelas.includes(kelas)) {
        exam.kelas.push(kelas);
      }

      const gradeIdx = this.grades.findIndex((g) => g.nisn === nisn && g.idUjian === exam!.id);
      if (gradeIdx >= 0) {
        this.grades[gradeIdx] = { ...this.grades[gradeIdx], nilai };
        updatedGrades++;
      } else {
        this.grades.push({
          id: `grd-${crypto.randomUUID().slice(0, 8)}`,
          nisn,
          idUjian: exam.id,
          nilai,
          catatan: '',
        });
        addedGrades++;
      }
    }

    this.addLog(actor, `Mengimpor ${addedGrades + updatedGrades} data nilai`);
    return { addedStudents, addedExams, addedGrades, updatedGrades, skipped };
  }

  listSavedCsvs(): SavedCsvSummary[] {
    return this.savedCsvs.map(({ id, fileName, rowCount, uploadedAt }) => ({
      id,
      fileName,
      rowCount,
      uploadedAt,
    }));
  }

  saveCsvFile(
    input: { fileName: string; content: string },
    actor: UserRole
  ): { ok: boolean; data?: SavedCsvDetail; error?: string } {
    const rawName = path.basename(String(input.fileName || '').trim()) || 'data.csv';
    const safeName = rawName.replace(/[^a-zA-Z0-9._ -]/g, '_');
    const finalName = safeName.toLowerCase().endsWith('.csv') ? safeName : `${safeName}.csv`;
    const content = String(input.content || '').replace(/^\uFEFF/, '');
    if (!content.trim()) {
      return { ok: false, error: 'Berkas CSV kosong' };
    }
    const nonEmptyLines = content
      .replace(/\r\n/g, '\n')
      .replace(/\r/g, '\n')
      .split('\n')
      .filter((l) => l.trim() !== '');
    const rowCount = Math.max(0, nonEmptyLines.length - 1);
    const id = `csv-${crypto.randomUUID().slice(0, 8)}`;
    const record: SavedCsvDetail = {
      id,
      fileName: finalName,
      rowCount,
      uploadedAt: new Date().toISOString(),
      content,
    };

    try {
      fs.mkdirSync(CSV_DIR, { recursive: true });
      fs.writeFileSync(path.join(CSV_DIR, `${id}-${finalName}`), content, 'utf8');
    } catch {
      // keep saved inside portal state even if filesystem write fails
    }

    this.savedCsvs.unshift(record);
    if (this.savedCsvs.length > 50) {
      this.savedCsvs = this.savedCsvs.slice(0, 50);
    }
    this.addLog(actor, `Menyimpan CSV ${finalName}`);
    return { ok: true, data: record };
  }

  getSavedCsvFile(id: string): SavedCsvDetail | null {
    return this.savedCsvs.find((item) => item.id === id) || null;
  }

  deleteSavedCsvFile(id: string, actor: UserRole): boolean {
    const idx = this.savedCsvs.findIndex((item) => item.id === id);
    if (idx === -1) return false;
    const [removed] = this.savedCsvs.splice(idx, 1);
    try {
      const targetPath = path.join(CSV_DIR, `${removed.id}-${removed.fileName}`);
      if (fs.existsSync(targetPath)) {
        fs.unlinkSync(targetPath);
      }
    } catch {
      // ignore disk cleanup error
    }
    this.addLog(actor, `Menghapus CSV ${removed.fileName}`);
    return true;
  }

  listLogs(): ActivityLogRecord[] {
    return [...this.logs].sort((a, b) => b.waktu.localeCompare(a.waktu));
  }

  addLog(peran: UserRole, aksi: string): void {
    this.logs.unshift({
      id: `log-${crypto.randomUUID().slice(0, 8)}`,
      peran,
      aksi,
      waktu: new Date().toISOString(),
    });
    if (this.logs.length > 500) {
      this.logs = this.logs.slice(0, 500);
    }
    this.persist();
  }
}

export const dataStore = new PortalDataStore();
