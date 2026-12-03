import crypto from 'node:crypto';
import express from 'express';
import type { Express, Request, Response, NextFunction } from 'express';
import type { UserRole } from '../src/types/portal.ts';
import { dataStore } from './dataStore.ts';
import {
  isValidAppsScriptUrl,
  pingAppsScript,
  remoteAppendLog,
  remoteBulkImport,
  remoteChangePassword,
  remoteCheckGrades,
  remoteDeleteDriveFile,
  remoteDeleteExam,
  remoteDeleteGrade,
  remoteDeleteStudents,
  remoteGetDriveImage,
  remoteGetPublicSettings,
  remoteReadAll,
  remoteSaveSettings,
  remoteSearchStudents,
  remoteSyncCollection,
  remoteUploadLogo,
  remoteUpsertExam,
  remoteUpsertGrade,
  remoteUpsertStudent,
  remoteVerifyLogin,
} from './appsScriptClient.ts';

const SESSION_TIMEOUT_MS = 30 * 60 * 1000;
const SESSION_COOKIE = 'cns_session';
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

interface SessionEntry {
  id: string;
  role: UserRole;
  exp: number;
}

const revokedSessionIds = new Set<string>();
let lastRemoteRefreshAt = 0;

export async function refreshFromRemoteIfStale(): Promise<void> {
  const settings = dataStore.getStaffSettings();
  if (!isValidAppsScriptUrl(settings.appsScriptUrl)) return;
  const now = Date.now();
  if (now - lastRemoteRefreshAt < 10000) return;
  lastRemoteRefreshAt = now;
  const pulled = await remoteReadAll(settings).catch(() => null);
  if (pulled) {
    dataStore.replaceRemoteData(pulled);
  }
}

function signSessionPayload(entry: SessionEntry): string {
  const encoded = Buffer.from(JSON.stringify(entry), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifySessionToken(rawCookie: string): SessionEntry | null {
  const parts = rawCookie.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  const bufA = Buffer.from(sig);
  const bufB = Buffer.from(expected);
  if (bufA.length !== bufB.length || !crypto.timingSafeEqual(bufA, bufB)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionEntry;
    if (!parsed || !parsed.id || (parsed.role !== 'admin' && parsed.role !== 'superadmin')) return null;
    if (revokedSessionIds.has(parsed.id)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function parseCookies(req: Request): Record<string, string> {
  const header = req.headers.cookie;
  if (!header) return {};
  const result: Record<string, string> = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      const k = part.slice(0, idx).trim();
      const v = decodeURIComponent(part.slice(idx + 1).trim());
      result[k] = v;
    }
  }
  return result;
}

function isHttpsRequest(req: Request): boolean {
  return req.secure || req.headers['x-forwarded-proto'] === 'https';
}

function setSessionCookie(req: Request, res: Response, signedValue: string): void {
  const isHttps = isHttpsRequest(req);
  res.cookie(SESSION_COOKIE, signedValue, {
    httpOnly: true,
    secure: isHttps,
    sameSite: isHttps ? 'none' : 'lax',
    partitioned: isHttps,
    maxAge: SESSION_TIMEOUT_MS,
    path: '/',
  });
}

function clearSessionCookie(req: Request, res: Response): void {
  const isHttps = isHttpsRequest(req);
  res.clearCookie(SESSION_COOKIE, {
    httpOnly: true,
    secure: isHttps,
    sameSite: isHttps ? 'none' : 'lax',
    partitioned: isHttps,
    path: '/',
  });
}

function getAuthenticatedSession(req: Request, res: Response): SessionEntry | null {
  const cookies = parseCookies(req);
  const raw = cookies[SESSION_COOKIE];
  if (!raw) return null;
  const entry = verifySessionToken(raw);
  if (!entry) return null;
  const now = Date.now();
  if (now > entry.exp) {
    clearSessionCookie(req, res);
    return null;
  }
  const renewed: SessionEntry = {
    id: entry.id,
    role: entry.role,
    exp: now + SESSION_TIMEOUT_MS,
  };
  setSessionCookie(req, res, signSessionPayload(renewed));
  return renewed;
}

function verifyMutationHeader(req: Request): boolean {
  if (req.headers['x-requested-with'] === 'XMLHttpRequest') return true;
  const origin = req.headers.origin;
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  if (origin && host) {
    try {
      return new URL(origin).host === String(host);
    } catch {
      return false;
    }
  }
  return false;
}

interface AuthenticatedRequest extends Request {
  sessionUser?: SessionEntry;
}

function requireAuth(roles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) && !verifyMutationHeader(req)) {
      res.status(403).json({ error: 'Permintaan ditolak' });
      return;
    }
    const session = getAuthenticatedSession(req, res);
    if (!session) {
      res.status(401).json({ error: 'Sesi berakhir' });
      return;
    }
    if (!roles.includes(session.role)) {
      res.status(403).json({ error: 'Akses ditolak' });
      return;
    }
    req.sessionUser = session;
    next();
  };
}

export function createApiApp(): Express {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '4mb' }));

  app.get('/api/public/settings', async (_req, res) => {
    const staffSettings = dataStore.getStaffSettings();
    if (isValidAppsScriptUrl(staffSettings.appsScriptUrl)) {
      const remotePub = await remoteGetPublicSettings(staffSettings.appsScriptUrl).catch(() => null);
      if (remotePub) {
        dataStore.replaceRemoteData({ pengaturan: remotePub });
      }
    }
    res.json(dataStore.getPublicSettings());
  });

  app.get('/api/public/image/:fileId', async (req, res) => {
    const fileId = String(req.params.fileId || '').trim();
    if (!fileId) {
      res.status(404).json({ error: 'Tidak ditemukan' });
      return;
    }
    const localData = dataStore.getLocalUploadedImage(fileId);
    if (localData) {
      res.json({ dataUri: localData });
      return;
    }
    const staffSettings = dataStore.getStaffSettings();
    if (isValidAppsScriptUrl(staffSettings.appsScriptUrl)) {
      const remoteUri = await remoteGetDriveImage(staffSettings.appsScriptUrl, fileId);
      if (remoteUri) {
        dataStore.saveLocalUploadedImage(fileId, remoteUri);
        res.json({ dataUri: remoteUri });
        return;
      }
    }
    res.status(404).json({ error: 'Tidak ditemukan' });
  });

  app.get('/api/public/students/search', async (req, res) => {
    const q = String(req.query.q || '').trim();
    if (q.length < 3) {
      res.json([]);
      return;
    }
    const settings = dataStore.getStaffSettings();
    if (isValidAppsScriptUrl(settings.appsScriptUrl)) {
      const remoteMatches = await remoteSearchStudents(settings.appsScriptUrl, q);
      if (remoteMatches && remoteMatches.length > 0) {
        res.json(remoteMatches.slice(0, 5));
        return;
      }
    }
    res.json(dataStore.searchPublicStudents(q));
  });

  app.post('/api/public/grades/check', async (req, res) => {
    const studentId = String(req.body?.studentId || '').trim();
    const nisn = String(req.body?.nisn || '').trim();
    if (!studentId || !nisn) {
      res.status(400).json({ error: 'NISN wajib diisi' });
      return;
    }
    const settings = dataStore.getStaffSettings();
    if (isValidAppsScriptUrl(settings.appsScriptUrl)) {
      const remoteResult = await remoteCheckGrades(settings.appsScriptUrl, studentId, nisn);
      if (remoteResult) {
        if (!remoteResult.ok) {
          res.status(401).json({ error: remoteResult.error || 'NISN salah' });
          return;
        }
        res.json(remoteResult.data);
        return;
      }
    }
    const result = dataStore.checkStudentGrades(studentId, nisn);
    if (!result.ok) {
      res.status(401).json({ error: result.error || 'NISN salah' });
      return;
    }
    res.json(result.data);
  });

  app.get('/api/auth/session', (req, res) => {
    const session = getAuthenticatedSession(req, res);
    if (!session) {
      res.json({ authenticated: false, role: null });
      return;
    }
    res.json({ authenticated: true, role: session.role });
  });

  app.post('/api/auth/login', async (req, res) => {
    if (!verifyMutationHeader(req)) {
      res.status(403).json({ error: 'Permintaan ditolak' });
      return;
    }
    const password = String(req.body?.password || '');
    if (!password) {
      res.status(400).json({ error: 'Kata sandi wajib diisi' });
      return;
    }

    const settings = dataStore.getStaffSettings();
    let role: UserRole | null = null;

    if (isValidAppsScriptUrl(settings.appsScriptUrl)) {
      const remoteAuth = await remoteVerifyLogin(settings, password);
      if (remoteAuth.ok && (remoteAuth.role === 'admin' || remoteAuth.role === 'superadmin')) {
        role = remoteAuth.role;
      }
    }

    if (!role) {
      role = dataStore.verifyLogin(password);
    }

    if (!role) {
      res.status(401).json({ error: 'Kata sandi salah' });
      return;
    }

    const entry: SessionEntry = {
      id: crypto.randomUUID(),
      role,
      exp: Date.now() + SESSION_TIMEOUT_MS,
    };
    setSessionCookie(req, res, signSessionPayload(entry));
    res.json({ authenticated: true, role });
  });

  app.post('/api/auth/logout', (req, res) => {
    if (!verifyMutationHeader(req)) {
      res.status(403).json({ error: 'Permintaan ditolak' });
      return;
    }
    const cookies = parseCookies(req);
    const raw = cookies[SESSION_COOKIE];
    if (raw) {
      const entry = verifySessionToken(raw);
      if (entry) revokedSessionIds.add(entry.id);
    }
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  app.post('/api/admin/password', requireAuth(['admin', 'superadmin']), async (req: AuthenticatedRequest, res) => {
    const role = req.sessionUser!.role;
    const oldPassword = String(req.body?.oldPassword || '');
    const newPassword = String(req.body?.newPassword || '');
    const settings = dataStore.getStaffSettings();

    if (isValidAppsScriptUrl(settings.appsScriptUrl)) {
      const remoteRes = await remoteChangePassword(settings, {
        role,
        oldPassword,
        newPassword,
        bySuperadmin: false,
      });
      if (!remoteRes.ok) {
        res.status(400).json({ error: remoteRes.error || 'Gagal mengubah kata sandi' });
        return;
      }
    }

    const result = dataStore.changePassword({
      targetRole: role,
      oldPassword,
      newPassword,
      bySuperadmin: false,
      actorRole: role,
    });
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    void remoteAppendLog(settings, role, `Mengubah kata sandi ${role}`, new Date().toISOString());
    res.json({ ok: true });
  });

  app.get('/api/admin/dashboard', requireAuth(['admin', 'superadmin']), async (_req, res) => {
    await refreshFromRemoteIfStale();
    res.json(dataStore.getDashboardSummary());
  });

  app.get('/api/admin/students', requireAuth(['admin', 'superadmin']), async (_req, res) => {
    await refreshFromRemoteIfStale();
    res.json(dataStore.listStudents());
  });

  app.post('/api/admin/students', requireAuth(['admin', 'superadmin']), async (req: AuthenticatedRequest, res) => {
    const result = dataStore.createStudent(
      {
        nisn: String(req.body?.nisn || ''),
        nama: String(req.body?.nama || ''),
        kelas: String(req.body?.kelas || ''),
      },
      req.sessionUser!.role
    );
    if (!result.ok || !result.data) {
      res.status(400).json({ error: result.error });
      return;
    }
    const settings = dataStore.getStaffSettings();
    void remoteUpsertStudent(settings, result.data);
    void remoteAppendLog(settings, req.sessionUser!.role, `Menambah siswa ${result.data.nama}`, new Date().toISOString());
    res.json(result.data);
  });

  app.put('/api/admin/students/:id', requireAuth(['admin', 'superadmin']), async (req: AuthenticatedRequest, res) => {
    const result = dataStore.updateStudent(
      String(req.params.id),
      {
        nisn: String(req.body?.nisn || ''),
        nama: String(req.body?.nama || ''),
        kelas: String(req.body?.kelas || ''),
      },
      req.sessionUser!.role
    );
    if (!result.ok || !result.data) {
      res.status(400).json({ error: result.error });
      return;
    }
    const settings = dataStore.getStaffSettings();
    void remoteUpsertStudent(settings, result.data);
    void remoteAppendLog(settings, req.sessionUser!.role, `Mengubah siswa ${result.data.nama}`, new Date().toISOString());
    res.json(result.data);
  });

  app.post('/api/admin/students/bulk-delete', requireAuth(['admin', 'superadmin']), async (req: AuthenticatedRequest, res) => {
    const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(String) : [];
    const deleted = dataStore.deleteStudents(ids, req.sessionUser!.role);
    const settings = dataStore.getStaffSettings();
    void remoteDeleteStudents(settings, ids);
    void remoteAppendLog(settings, req.sessionUser!.role, `Menghapus ${deleted} siswa`, new Date().toISOString());
    res.json({ deleted });
  });

  app.get('/api/admin/exams', requireAuth(['admin', 'superadmin']), async (_req, res) => {
    await refreshFromRemoteIfStale();
    res.json(dataStore.listExams());
  });

  app.post('/api/admin/exams', requireAuth(['admin', 'superadmin']), async (req: AuthenticatedRequest, res) => {
    const kelas = Array.isArray(req.body?.kelas) ? req.body.kelas.map(String) : [];
    const result = dataStore.createExam(
      {
        namaUjian: String(req.body?.namaUjian || ''),
        mataPelajaran: String(req.body?.mataPelajaran || ''),
        tanggal: String(req.body?.tanggal || ''),
        kelas,
      },
      req.sessionUser!.role
    );
    if (!result.ok || !result.data) {
      res.status(400).json({ error: result.error });
      return;
    }
    const settings = dataStore.getStaffSettings();
    void remoteUpsertExam(settings, result.data);
    void remoteAppendLog(settings, req.sessionUser!.role, `Menambah ujian ${result.data.namaUjian}`, new Date().toISOString());
    res.json(result.data);
  });

  app.put('/api/admin/exams/:id', requireAuth(['admin', 'superadmin']), async (req: AuthenticatedRequest, res) => {
    const kelas = Array.isArray(req.body?.kelas) ? req.body.kelas.map(String) : [];
    const result = dataStore.updateExam(
      String(req.params.id),
      {
        namaUjian: String(req.body?.namaUjian || ''),
        mataPelajaran: String(req.body?.mataPelajaran || ''),
        tanggal: String(req.body?.tanggal || ''),
        kelas,
        dirilis: typeof req.body?.dirilis === 'boolean' ? req.body.dirilis : undefined,
      },
      req.sessionUser!.role
    );
    if (!result.ok || !result.data) {
      res.status(400).json({ error: result.error });
      return;
    }
    const settings = dataStore.getStaffSettings();
    void remoteUpsertExam(settings, result.data);
    void remoteAppendLog(settings, req.sessionUser!.role, `Mengubah ujian ${result.data.namaUjian}`, new Date().toISOString());
    res.json(result.data);
  });

  app.patch('/api/admin/exams/:id/release', requireAuth(['admin', 'superadmin']), async (req: AuthenticatedRequest, res) => {
    const dirilis = Boolean(req.body?.dirilis);
    const result = dataStore.toggleExamRelease(String(req.params.id), dirilis, req.sessionUser!.role);
    if (!result.ok || !result.data) {
      res.status(404).json({ error: result.error });
      return;
    }
    const settings = dataStore.getStaffSettings();
    void remoteUpsertExam(settings, result.data);
    void remoteAppendLog(
      settings,
      req.sessionUser!.role,
      `${dirilis ? 'Merilis' : 'Menutup'} ujian ${result.data.namaUjian}`,
      new Date().toISOString()
    );
    res.json(result.data);
  });

  app.delete('/api/admin/exams/:id', requireAuth(['admin', 'superadmin']), async (req: AuthenticatedRequest, res) => {
    const id = String(req.params.id);
    const ok = dataStore.deleteExam(id, req.sessionUser!.role);
    if (!ok) {
      res.status(404).json({ error: 'Ujian tidak ditemukan' });
      return;
    }
    const settings = dataStore.getStaffSettings();
    void remoteDeleteExam(settings, id);
    void remoteAppendLog(settings, req.sessionUser!.role, 'Menghapus ujian', new Date().toISOString());
    res.json({ ok: true });
  });

  app.get('/api/admin/grades', requireAuth(['admin', 'superadmin']), async (_req, res) => {
    await refreshFromRemoteIfStale();
    res.json(dataStore.listEnrichedGrades());
  });

  app.post('/api/admin/grades', requireAuth(['admin', 'superadmin']), async (req: AuthenticatedRequest, res) => {
    const result = dataStore.upsertGrade(
      {
        nisn: String(req.body?.nisn || ''),
        idUjian: String(req.body?.idUjian || ''),
        nilai: Number(req.body?.nilai),
        catatan: String(req.body?.catatan || ''),
      },
      req.sessionUser!.role
    );
    if (!result.ok || !result.data) {
      res.status(400).json({ error: result.error });
      return;
    }
    const settings = dataStore.getStaffSettings();
    void remoteUpsertGrade(settings, result.data);
    res.json(result.data);
  });

  app.delete('/api/admin/grades/:id', requireAuth(['admin', 'superadmin']), async (req: AuthenticatedRequest, res) => {
    const id = String(req.params.id);
    const ok = dataStore.deleteGrade(id, req.sessionUser!.role);
    if (!ok) {
      res.status(404).json({ error: 'Nilai tidak ditemukan' });
      return;
    }
    const settings = dataStore.getStaffSettings();
    void remoteDeleteGrade(settings, id);
    res.json({ ok: true });
  });

  app.post('/api/admin/import/preview', requireAuth(['admin', 'superadmin']), (req, res) => {
    const rows = Array.isArray(req.body?.rows) ? req.body.rows : [];
    res.json(dataStore.previewImport(rows));
  });

  app.post('/api/admin/import/apply', requireAuth(['admin', 'superadmin']), async (req: AuthenticatedRequest, res) => {
    const rows = Array.isArray(req.body?.rows) ? req.body.rows : [];
    const result = dataStore.applyImport(rows, req.sessionUser!.role);
    const settings = dataStore.getStaffSettings();
    await remoteBulkImport(settings, rows).catch(() => undefined);
    void remoteAppendLog(
      settings,
      req.sessionUser!.role,
      `Mengimpor ${result.addedGrades + result.updatedGrades} data nilai`,
      new Date().toISOString()
    );
    res.json(result);
  });

  app.get('/api/admin/csv', requireAuth(['admin', 'superadmin']), (_req, res) => {
    res.json(dataStore.listSavedCsvs());
  });

  app.post('/api/admin/csv', requireAuth(['admin', 'superadmin']), (req: AuthenticatedRequest, res) => {
    const fileName = String(req.body?.fileName || 'data.csv').trim();
    const content = String(req.body?.content || '');
    const saved = dataStore.saveCsvFile({ fileName, content }, req.sessionUser!.role);
    if (!saved.ok || !saved.data) {
      res.status(400).json({ error: saved.error || 'Gagal menyimpan CSV' });
      return;
    }
    res.status(201).json(saved.data);
  });

  app.get('/api/admin/csv/:id', requireAuth(['admin', 'superadmin']), (req, res) => {
    const item = dataStore.getSavedCsvFile(String(req.params.id));
    if (!item) {
      res.status(404).json({ error: 'Berkas tidak ditemukan' });
      return;
    }
    res.json(item);
  });

  app.delete('/api/admin/csv/:id', requireAuth(['admin', 'superadmin']), (req: AuthenticatedRequest, res) => {
    const ok = dataStore.deleteSavedCsvFile(String(req.params.id), req.sessionUser!.role);
    if (!ok) {
      res.status(404).json({ error: 'Berkas tidak ditemukan' });
      return;
    }
    res.json({ ok: true });
  });

  app.get('/api/superadmin/settings', requireAuth(['superadmin']), (_req, res) => {
    res.json(dataStore.getStaffSettings());
  });

  app.put('/api/superadmin/settings', requireAuth(['superadmin']), async (req: AuthenticatedRequest, res) => {
    const updated = dataStore.updateSettings(req.body || {}, req.sessionUser!.role);
    if (isValidAppsScriptUrl(updated.appsScriptUrl)) {
      await remoteSaveSettings(updated);
      await remoteAppendLog(updated, req.sessionUser!.role, 'Memperbarui pengaturan', new Date().toISOString());
    }
    res.json(updated);
  });

  app.post('/api/superadmin/logo/upload', requireAuth(['superadmin']), async (req: AuthenticatedRequest, res) => {
    const fileName = String(req.body?.fileName || 'logo.png');
    const mimeType = String(req.body?.mimeType || '');
    const base64Data = String(req.body?.base64Data || '');

    if (!['image/jpeg', 'image/png'].includes(mimeType)) {
      res.status(400).json({ error: 'Gunakan gambar JPG atau PNG' });
      return;
    }
    const approxBytes = Math.ceil((base64Data.length * 3) / 4);
    if (approxBytes > 2 * 1024 * 1024) {
      res.status(400).json({ error: 'Ukuran maksimal 2 MB' });
      return;
    }

    const settings = dataStore.getStaffSettings();
    if (isValidAppsScriptUrl(settings.appsScriptUrl)) {
      const uploaded = await remoteUploadLogo(settings, fileName, mimeType, base64Data);
      if (!uploaded.ok || !uploaded.fileId) {
        res.status(400).json({ error: uploaded.error || 'Gagal mengunggah' });
        return;
      }
      dataStore.saveLocalUploadedImage(uploaded.fileId, `data:${mimeType};base64,${base64Data}`);
      res.json({
        logoSumber: 'drive',
        logoNilai: uploaded.fileId,
        logoNamaFile: uploaded.fileName || fileName,
      });
      return;
    }

    const localId = `local-${crypto.randomUUID().slice(0, 10)}`;
    dataStore.saveLocalUploadedImage(localId, `data:${mimeType};base64,${base64Data}`);
    res.json({
      logoSumber: 'drive',
      logoNilai: localId,
      logoNamaFile: fileName,
    });
  });

  app.delete('/api/superadmin/logo/:fileId', requireAuth(['superadmin']), async (req, res) => {
    const fileId = String(req.params.fileId || '').trim();
    dataStore.deleteLocalUploadedImage(fileId);
    const settings = dataStore.getStaffSettings();
    if (isValidAppsScriptUrl(settings.appsScriptUrl) && !fileId.startsWith('local-')) {
      await remoteDeleteDriveFile(settings, fileId);
    }
    res.json({ ok: true });
  });

  app.post('/api/superadmin/accounts/password', requireAuth(['superadmin']), async (req: AuthenticatedRequest, res) => {
    const targetRole = req.body?.role === 'superadmin' ? 'superadmin' : 'admin';
    const oldPassword = String(req.body?.oldPassword || '');
    const newPassword = String(req.body?.newPassword || '');
    const bySuperadmin = targetRole !== 'superadmin';
    const settings = dataStore.getStaffSettings();

    if (isValidAppsScriptUrl(settings.appsScriptUrl)) {
      const remoteRes = await remoteChangePassword(settings, {
        role: targetRole,
        oldPassword,
        newPassword,
        bySuperadmin,
      });
      if (!remoteRes.ok) {
        res.status(400).json({ error: remoteRes.error || 'Gagal mengubah kata sandi' });
        return;
      }
    }

    const result = dataStore.changePassword({
      targetRole,
      oldPassword,
      newPassword,
      bySuperadmin,
      actorRole: req.sessionUser!.role,
    });
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    void remoteAppendLog(settings, req.sessionUser!.role, `Mengubah kata sandi ${targetRole}`, new Date().toISOString());
    res.json({ ok: true });
  });

  app.get('/api/superadmin/logs', requireAuth(['superadmin']), (_req, res) => {
    res.json(dataStore.listLogs());
  });

  app.post('/api/superadmin/sync/test', requireAuth(['superadmin']), async (req, res) => {
    const saved = dataStore.getStaffSettings();
    const candidateUrl =
      typeof req.body?.appsScriptUrl === 'string'
        ? req.body.appsScriptUrl.trim()
        : saved.appsScriptUrl;
    const candidateToken =
      typeof req.body?.appsScriptToken === 'string'
        ? req.body.appsScriptToken.trim()
        : saved.appsScriptToken;

    if (!candidateUrl) {
      res.json({ connected: false, error: 'URL Web App belum diisi' });
      return;
    }
    if (!isValidAppsScriptUrl(candidateUrl)) {
      res.json({ connected: false, error: 'URL Web App tidak valid' });
      return;
    }
    const result = await pingAppsScript({
      ...saved,
      appsScriptUrl: candidateUrl,
      appsScriptToken: candidateToken,
    });
    res.json(result);
  });

  app.post('/api/superadmin/sync/collection', requireAuth(['superadmin']), async (req: AuthenticatedRequest, res) => {
    const collection = req.body?.collection;
    if (!['siswa', 'ujian', 'nilai'].includes(collection)) {
      res.status(400).json({ error: 'Koleksi tidak valid' });
      return;
    }
    const settings = dataStore.getStaffSettings();
    if (!isValidAppsScriptUrl(settings.appsScriptUrl)) {
      res.status(400).json({ error: 'URL Web App belum diisi' });
      return;
    }
    const items =
      collection === 'siswa'
        ? dataStore.listStudents()
        : collection === 'ujian'
          ? dataStore.listExams()
          : dataStore.listRawGrades();

    const syncRes = await remoteSyncCollection(settings, collection, items);
    if (!syncRes.ok) {
      res.status(400).json({ error: syncRes.error || 'Gagal sinkronisasi' });
      return;
    }
    const syncedAt = syncRes.syncedAt || new Date().toISOString();
    const updatedSettings = dataStore.updateSettings(
      {
        lastSync: {
          ...settings.lastSync,
          [collection]: syncedAt,
        },
      },
      req.sessionUser!.role
    );
    await remoteAppendLog(updatedSettings, req.sessionUser!.role, `Sinkronisasi ${collection}`, syncedAt);
    res.json({ ok: true, syncedAt, lastSync: updatedSettings.lastSync });
  });

  app.post('/api/superadmin/sync/pull', requireAuth(['superadmin']), async (req: AuthenticatedRequest, res) => {
    const settings = dataStore.getStaffSettings();
    if (!isValidAppsScriptUrl(settings.appsScriptUrl)) {
      res.status(400).json({ error: 'URL Web App belum diisi' });
      return;
    }
    const pulled = await remoteReadAll(settings);
    if (!pulled) {
      res.status(400).json({ error: 'Gagal menarik data' });
      return;
    }
    dataStore.replaceRemoteData(pulled);
    dataStore.addLog(req.sessionUser!.role, 'Menarik data terbaru');
    res.json({ ok: true });
  });

  return app;
}
