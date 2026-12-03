import type {
  ActivityLogRecord,
  DashboardSummary,
  EnrichedGradeRecord,
  ExamRecord,
  ImportPreviewResult,
  ImportRowInput,
  LogoSource,
  PublicSettings,
  PublicStudentMatch,
  StaffSettings,
  StudentGradeCardResult,
  StudentRecord,
  UserRole,
} from '../types/portal';

const OFFLINE_SETTINGS_CACHE_KEY = 'cns_public_settings_cache';

async function requestJson<T>(url: string, options?: RequestInit): Promise<T> {
  const headers: Record<string, string> = {
    'X-Requested-With': 'XMLHttpRequest',
    ...(options?.body ? { 'Content-Type': 'application/json' } : {}),
    ...(options?.headers as Record<string, string> | undefined),
  };

  const res = await fetch(url, {
    ...options,
    credentials: 'include',
    headers,
  });

  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'Terjadi kesalahan');
  }
  return data;
}

export function getCachedPublicSettings(): PublicSettings | null {
  try {
    const raw = localStorage.getItem(OFFLINE_SETTINGS_CACHE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as PublicSettings;
  } catch {
    return null;
  }
}

export async function fetchPublicSettings(): Promise<PublicSettings> {
  try {
    const data = await requestJson<PublicSettings>('/api/public/settings');
    try {
      localStorage.setItem(OFFLINE_SETTINGS_CACHE_KEY, JSON.stringify(data));
    } catch {
      // ignore storage quota errors
    }
    return data;
  } catch (err) {
    const cached = getCachedPublicSettings();
    if (cached) return cached;
    throw err;
  }
}

const driveImageSessionCache = new Map<string, string>();

export async function fetchDriveImage(fileId: string): Promise<string | null> {
  if (!fileId) return null;
  const cached = driveImageSessionCache.get(fileId);
  if (cached) return cached;
  try {
    const res = await requestJson<{ dataUri: string }>(`/api/public/image/${encodeURIComponent(fileId)}`);
    if (res.dataUri) {
      driveImageSessionCache.set(fileId, res.dataUri);
      return res.dataUri;
    }
    return null;
  } catch {
    return null;
  }
}

export async function searchStudents(query: string): Promise<PublicStudentMatch[]> {
  return requestJson<PublicStudentMatch[]>(`/api/public/students/search?q=${encodeURIComponent(query)}`);
}

export async function checkStudentGrades(studentId: string, nisn: string): Promise<StudentGradeCardResult> {
  return requestJson<StudentGradeCardResult>('/api/public/grades/check', {
    method: 'POST',
    body: JSON.stringify({ studentId, nisn }),
  });
}

export async function checkSession(): Promise<{ authenticated: boolean; role: UserRole | null }> {
  return requestJson<{ authenticated: boolean; role: UserRole | null }>('/api/auth/session');
}

export async function loginWithPassword(password: string): Promise<{ authenticated: boolean; role: UserRole }> {
  return requestJson<{ authenticated: boolean; role: UserRole }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ password }),
  });
}

export async function logoutSession(): Promise<void> {
  await requestJson('/api/auth/logout', { method: 'POST' });
}

export async function changeOwnPassword(oldPassword: string, newPassword: string): Promise<void> {
  await requestJson('/api/admin/password', {
    method: 'POST',
    body: JSON.stringify({ oldPassword, newPassword }),
  });
}

export async function fetchDashboard(): Promise<DashboardSummary> {
  return requestJson<DashboardSummary>('/api/admin/dashboard');
}

export async function fetchStudents(): Promise<StudentRecord[]> {
  return requestJson<StudentRecord[]>('/api/admin/students');
}

export async function createStudent(input: { nisn: string; nama: string; kelas: string }): Promise<StudentRecord> {
  return requestJson<StudentRecord>('/api/admin/students', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function updateStudent(id: string, input: { nisn: string; nama: string; kelas: string }): Promise<StudentRecord> {
  return requestJson<StudentRecord>(`/api/admin/students/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(input),
  });
}

export async function bulkDeleteStudents(ids: string[]): Promise<{ deleted: number }> {
  return requestJson<{ deleted: number }>('/api/admin/students/bulk-delete', {
    method: 'POST',
    body: JSON.stringify({ ids }),
  });
}

export async function fetchExams(): Promise<ExamRecord[]> {
  return requestJson<ExamRecord[]>('/api/admin/exams');
}

export async function createExam(input: {
  namaUjian: string;
  mataPelajaran: string;
  tanggal: string;
  kelas: string[];
}): Promise<ExamRecord> {
  return requestJson<ExamRecord>('/api/admin/exams', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function updateExam(
  id: string,
  input: { namaUjian: string; mataPelajaran: string; tanggal: string; kelas: string[] }
): Promise<ExamRecord> {
  return requestJson<ExamRecord>(`/api/admin/exams/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(input),
  });
}

export async function toggleExamRelease(id: string, dirilis: boolean): Promise<ExamRecord> {
  return requestJson<ExamRecord>(`/api/admin/exams/${encodeURIComponent(id)}/release`, {
    method: 'PATCH',
    body: JSON.stringify({ dirilis }),
  });
}

export async function deleteExam(id: string): Promise<void> {
  await requestJson(`/api/admin/exams/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function fetchGrades(): Promise<EnrichedGradeRecord[]> {
  return requestJson<EnrichedGradeRecord[]>('/api/admin/grades');
}

export async function upsertGrade(input: {
  nisn: string;
  idUjian: string;
  nilai: number;
  catatan: string;
}): Promise<void> {
  await requestJson('/api/admin/grades', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function deleteGrade(id: string): Promise<void> {
  await requestJson(`/api/admin/grades/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function previewImportRows(rows: ImportRowInput[]): Promise<ImportPreviewResult> {
  return requestJson<ImportPreviewResult>('/api/admin/import/preview', {
    method: 'POST',
    body: JSON.stringify({ rows }),
  });
}

export async function applyImportRows(rows: ImportRowInput[]): Promise<ImportPreviewResult> {
  return requestJson<ImportPreviewResult>('/api/admin/import/apply', {
    method: 'POST',
    body: JSON.stringify({ rows }),
  });
}

export async function fetchStaffSettings(): Promise<StaffSettings> {
  return requestJson<StaffSettings>('/api/superadmin/settings');
}

export async function saveStaffSettings(partial: Partial<StaffSettings>): Promise<StaffSettings> {
  return requestJson<StaffSettings>('/api/superadmin/settings', {
    method: 'PUT',
    body: JSON.stringify(partial),
  });
}

export async function uploadSchoolLogo(input: {
  fileName: string;
  mimeType: string;
  base64Data: string;
}): Promise<{ logoSumber: LogoSource; logoNilai: string; logoNamaFile: string }> {
  return requestJson<{ logoSumber: LogoSource; logoNilai: string; logoNamaFile: string }>('/api/superadmin/logo/upload', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function deleteSchoolLogoFile(fileId: string): Promise<void> {
  await requestJson(`/api/superadmin/logo/${encodeURIComponent(fileId)}`, { method: 'DELETE' });
}

export async function updateRolePassword(input: {
  role: UserRole;
  oldPassword?: string;
  newPassword: string;
}): Promise<void> {
  await requestJson('/api/superadmin/accounts/password', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function fetchLogs(): Promise<ActivityLogRecord[]> {
  return requestJson<ActivityLogRecord[]>('/api/superadmin/logs');
}

export async function testSyncConnection(input?: {
  appsScriptUrl?: string;
  appsScriptToken?: string;
}): Promise<{ connected: boolean; error?: string }> {
  return requestJson<{ connected: boolean; error?: string }>('/api/superadmin/sync/test', {
    method: 'POST',
    body: JSON.stringify(input || {}),
  });
}

export async function syncCollection(collection: 'siswa' | 'ujian' | 'nilai'): Promise<{
  ok: boolean;
  syncedAt: string;
}> {
  return requestJson<{ ok: boolean; syncedAt: string }>('/api/superadmin/sync/collection', {
    method: 'POST',
    body: JSON.stringify({ collection }),
  });
}

export async function pullRemoteData(): Promise<void> {
  await requestJson('/api/superadmin/sync/pull', { method: 'POST' });
}
