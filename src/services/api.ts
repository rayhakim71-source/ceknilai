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
  SavedCsvDetail,
  SavedCsvSummary,
  StaffSettings,
  StudentGradeCardResult,
  StudentRecord,
  UserRole,
} from '../types/portal';

const OFFLINE_SETTINGS_CACHE_KEY = 'cns_public_settings_cache';
const DEFAULT_PUBLIC_APPS_SCRIPT_URL =
  'https://script.google.com/macros/s/AKfycbzVVTyweBkgV0LoagqbDoYQUeIwR-KxB8Kh8tUR43yQFtEkrPzGTbHG9EiTKItV1ds9qg/exec';

function getDirectAppsScriptUrl(explicitUrl?: string): string {
  const candidates = [explicitUrl];
  if (typeof window !== 'undefined') {
    try {
      const fromParam = new URLSearchParams(window.location.search).get('script');
      if (fromParam) candidates.unshift(fromParam);
    } catch {
      // ignore
    }
  }
  const cached = getCachedPublicSettings()?.appsScriptUrl;
  if (cached) candidates.push(cached);
  candidates.push(DEFAULT_PUBLIC_APPS_SCRIPT_URL);

  for (const raw of candidates) {
    if (!raw || !raw.trim()) continue;
    try {
      const parsed = new URL(raw.trim());
      if (
        parsed.protocol === 'https:' &&
        ['script.google.com', 'script.googleusercontent.com'].includes(parsed.hostname)
      ) {
        return parsed.toString();
      }
    } catch {
      // ignore invalid url
    }
  }
  return '';
}

async function callAppsScriptPublicDirect<T>(
  scriptUrl: string,
  payload: Record<string, unknown>,
  signal?: AbortSignal
): Promise<{ ok: boolean; data?: T; error?: string }> {
  const res = await fetch(scriptUrl, {
    method: 'POST',
    credentials: 'omit',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(payload),
    redirect: 'follow',
    signal,
  });
  if (!res.ok) {
    throw new Error('Gagal memuat');
  }
  const text = await res.text();
  if (text.trimStart().startsWith('<')) {
    throw new Error('Gagal memuat');
  }
  return JSON.parse(text) as { ok: boolean; data?: T; error?: string };
}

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

  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    throw new Error('Gagal memuat');
  }

  const data = (await res.json()) as T & { error?: string };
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
    const scriptUrl = getDirectAppsScriptUrl();
    if (scriptUrl) {
      try {
        const direct = await callAppsScriptPublicDirect<Partial<PublicSettings>>(scriptUrl, {
          action: 'getPublicSettings',
        });
        if (direct.ok && direct.data) {
          const merged: PublicSettings = {
            namaSekolah: direct.data.namaSekolah || 'SMPN 1 Bengkalis',
            logoSumber: direct.data.logoSumber || '',
            logoNilai: direct.data.logoNilai || '',
            logoNamaFile: direct.data.logoNamaFile || '',
            warnaUtama: direct.data.warnaUtama || '#1E3A8A',
            appsScriptUrl: scriptUrl,
          };
          try {
            localStorage.setItem(OFFLINE_SETTINGS_CACHE_KEY, JSON.stringify(merged));
          } catch {
            // ignore
          }
          return merged;
        }
      } catch {
        // ignore fallback error
      }
    }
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
    const scriptUrl = getDirectAppsScriptUrl();
    if (!scriptUrl) return null;
    try {
      const direct = await callAppsScriptPublicDirect<string>(scriptUrl, {
        action: 'getImage',
        fileId,
      });
      if (direct.ok && typeof direct.data === 'string' && direct.data) {
        driveImageSessionCache.set(fileId, direct.data);
        return direct.data;
      }
    } catch {
      // ignore fallback error
    }
    return null;
  }
}

export async function searchStudents(
  query: string,
  options?: { signal?: AbortSignal; appsScriptUrl?: string }
): Promise<PublicStudentMatch[]> {
  try {
    const list = await requestJson<PublicStudentMatch[]>(
      `/api/public/students/search?q=${encodeURIComponent(query)}`,
      { signal: options?.signal }
    );
    if (Array.isArray(list)) return list;
    throw new Error('Gagal memuat');
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    const scriptUrl = getDirectAppsScriptUrl(options?.appsScriptUrl);
    if (!scriptUrl) {
      throw err;
    }
    const direct = await callAppsScriptPublicDirect<PublicStudentMatch[]>(
      scriptUrl,
      { action: 'searchStudents', q: query },
      options?.signal
    );
    if (!direct.ok || !Array.isArray(direct.data)) {
      throw new Error(direct.error || 'Gagal memuat');
    }
    return direct.data.slice(0, 5);
  }
}

export async function checkStudentGrades(
  studentId: string,
  nisn: string,
  appsScriptUrl?: string
): Promise<StudentGradeCardResult> {
  try {
    return await requestJson<StudentGradeCardResult>('/api/public/grades/check', {
      method: 'POST',
      body: JSON.stringify({ studentId, nisn }),
    });
  } catch (err) {
    const scriptUrl = getDirectAppsScriptUrl(appsScriptUrl);
    if (!scriptUrl) {
      throw err;
    }
    const direct = await callAppsScriptPublicDirect<StudentGradeCardResult>(scriptUrl, {
      action: 'checkGrades',
      studentId,
      nisn,
    });
    if (!direct.ok || !direct.data) {
      throw new Error(direct.error || 'NISN salah');
    }
    return direct.data;
  }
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

export async function fetchSavedCsvs(): Promise<SavedCsvSummary[]> {
  return requestJson<SavedCsvSummary[]>('/api/admin/csv');
}

export async function saveCsvToServer(input: { fileName: string; content: string }): Promise<SavedCsvDetail> {
  return requestJson<SavedCsvDetail>('/api/admin/csv', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function fetchSavedCsvContent(id: string): Promise<SavedCsvDetail> {
  return requestJson<SavedCsvDetail>(`/api/admin/csv/${encodeURIComponent(id)}`);
}

export async function deleteSavedCsv(id: string): Promise<void> {
  await requestJson(`/api/admin/csv/${encodeURIComponent(id)}`, { method: 'DELETE' });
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
