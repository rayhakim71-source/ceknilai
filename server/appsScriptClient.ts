import type {
  ExamRecord,
  GradeRecord,
  ImportRowInput,
  PublicSettings,
  PublicStudentMatch,
  StaffSettings,
  StudentGradeCardResult,
  StudentRecord,
  UserRole,
} from '../src/types/portal.ts';

function validateAppsScriptUrl(rawUrl: string): URL | null {
  if (!rawUrl || !rawUrl.trim()) return null;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:') return null;
    const allowedHosts = ['script.google.com', 'script.googleusercontent.com'];
    if (!allowedHosts.includes(parsed.hostname)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function isValidAppsScriptUrl(rawUrl: string): boolean {
  return validateAppsScriptUrl(rawUrl) !== null;
}

async function postToAppsScript<T>(
  url: string,
  payload: Record<string, unknown>,
  timeoutMs = 12000
): Promise<{ ok: boolean; data?: T; error?: string; role?: UserRole; connected?: boolean }> {
  const validUrl = validateAppsScriptUrl(url);
  if (!validUrl) {
    return { ok: false, error: 'URL tidak valid' };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(validUrl.toString(), {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify(payload),
      redirect: 'follow',
      signal: controller.signal,
    });
    if (response.url && response.url.includes('accounts.google.com')) {
      return { ok: false, error: 'Akses Web App harus disetel ke Siapa saja' };
    }
    if (response.status === 401 || response.status === 403) {
      return { ok: false, error: 'Akses Web App ditolak' };
    }
    if (response.status === 404) {
      return { ok: false, error: 'URL Web App tidak ditemukan' };
    }
    if (!response.ok) {
      return { ok: false, error: `Gagal terhubung (${response.status})` };
    }
    const contentType = response.headers.get('content-type') || '';
    const text = await response.text();
    if (contentType.includes('text/html') || text.trimStart().startsWith('<')) {
      return { ok: false, error: 'Akses Web App harus disetel ke Siapa saja' };
    }
    const json = JSON.parse(text) as {
      ok: boolean;
      data?: T;
      error?: string;
      role?: UserRole;
      connected?: boolean;
    };
    return json;
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return { ok: false, error: 'Koneksi habis waktu' };
    }
    return { ok: false, error: 'Gagal terhubung' };
  } finally {
    clearTimeout(timer);
  }
}

export async function pingAppsScript(settings: StaffSettings): Promise<{ connected: boolean; error?: string }> {
  const res = await postToAppsScript(settings.appsScriptUrl, {
    action: 'ping',
    token: settings.appsScriptToken,
  });
  return {
    connected: Boolean(res.ok && res.connected),
    error: res.ok ? undefined : res.error || 'Gagal terhubung',
  };
}

export async function remoteVerifyLogin(
  settings: StaffSettings,
  password: string
): Promise<{ ok: boolean; role?: UserRole; error?: string }> {
  const res = await postToAppsScript(settings.appsScriptUrl, {
    action: 'verifyLogin',
    token: settings.appsScriptToken,
    password,
  });
  return { ok: res.ok, role: res.role, error: res.error };
}

export async function remoteChangePassword(
  settings: StaffSettings,
  params: { role: UserRole; oldPassword?: string; newPassword: string; bySuperadmin?: boolean }
): Promise<{ ok: boolean; error?: string }> {
  const res = await postToAppsScript(settings.appsScriptUrl, {
    action: 'changePassword',
    token: settings.appsScriptToken,
    ...params,
  });
  return { ok: res.ok, error: res.error };
}

export async function remoteSearchStudents(
  appsScriptUrl: string,
  query: string
): Promise<PublicStudentMatch[] | null> {
  const res = await postToAppsScript<PublicStudentMatch[]>(appsScriptUrl, {
    action: 'searchStudents',
    q: query,
  });
  if (!res.ok || !Array.isArray(res.data)) return null;
  return res.data;
}

export async function remoteCheckGrades(
  appsScriptUrl: string,
  studentId: string,
  nisn: string
): Promise<{ ok: boolean; data?: StudentGradeCardResult; error?: string } | null> {
  const res = await postToAppsScript<StudentGradeCardResult>(appsScriptUrl, {
    action: 'checkGrades',
    studentId,
    nisn,
  });
  if (!res.ok && !res.error) return null;
  return res;
}

export async function remoteGetPublicSettings(appsScriptUrl: string): Promise<Partial<PublicSettings> | null> {
  const res = await postToAppsScript<Partial<PublicSettings>>(appsScriptUrl, {
    action: 'getPublicSettings',
  });
  if (!res.ok || !res.data) return null;
  return res.data;
}

export async function remoteReadAll(settings: StaffSettings): Promise<{
  siswa: StudentRecord[];
  ujian: ExamRecord[];
  nilai: GradeRecord[];
  pengaturan?: Partial<PublicSettings>;
} | null> {
  const res = await postToAppsScript<{
    siswa: StudentRecord[];
    ujian: ExamRecord[];
    nilai: GradeRecord[];
    pengaturan?: Partial<PublicSettings>;
  }>(settings.appsScriptUrl, {
    action: 'readAll',
    token: settings.appsScriptToken,
  });
  if (!res.ok || !res.data) return null;
  return res.data;
}

export async function remoteSyncCollection(
  settings: StaffSettings,
  collection: 'siswa' | 'ujian' | 'nilai',
  items: unknown[]
): Promise<{ ok: boolean; syncedAt?: string; error?: string }> {
  const res = await postToAppsScript<{ syncedAt: string }>(settings.appsScriptUrl, {
    action: 'syncCollection',
    token: settings.appsScriptToken,
    collection,
    items,
  });
  return { ok: res.ok, syncedAt: res.data?.syncedAt, error: res.error };
}

export async function remoteSaveSettings(settings: StaffSettings): Promise<boolean> {
  const res = await postToAppsScript(settings.appsScriptUrl, {
    action: 'saveSettings',
    token: settings.appsScriptToken,
    settings: {
      namaSekolah: settings.namaSekolah,
      logoSumber: settings.logoSumber,
      logoNilai: settings.logoNilai,
      logoNamaFile: settings.logoNamaFile,
      warnaUtama: settings.warnaUtama,
    },
  });
  return res.ok;
}

export async function remoteUploadLogo(
  settings: StaffSettings,
  fileName: string,
  mimeType: string,
  base64Data: string
): Promise<{ ok: boolean; fileId?: string; fileName?: string; url?: string; error?: string }> {
  const res = await postToAppsScript<{ fileId: string; fileName: string; url: string }>(
    settings.appsScriptUrl,
    {
      action: 'uploadLogo',
      token: settings.appsScriptToken,
      fileName,
      mimeType,
      base64Data,
    },
    20000
  );
  if (!res.ok || !res.data) {
    return { ok: false, error: res.error || 'Gagal mengunggah' };
  }
  return {
    ok: true,
    fileId: res.data.fileId,
    fileName: res.data.fileName,
    url: res.data.url,
  };
}

export async function remoteDeleteDriveFile(
  settings: StaffSettings,
  fileId: string
): Promise<boolean> {
  const res = await postToAppsScript(settings.appsScriptUrl, {
    action: 'deleteFile',
    token: settings.appsScriptToken,
    fileId,
  });
  return res.ok;
}

export async function remoteGetDriveImage(
  appsScriptUrl: string,
  fileId: string
): Promise<string | null> {
  const res = await postToAppsScript<string>(appsScriptUrl, {
    action: 'getImage',
    fileId,
  });
  if (!res.ok || typeof res.data !== 'string') return null;
  return res.data;
}

export async function remoteUpsertStudent(settings: StaffSettings, student: StudentRecord): Promise<void> {
  if (!isValidAppsScriptUrl(settings.appsScriptUrl)) return;
  await postToAppsScript(settings.appsScriptUrl, {
    action: 'upsertStudent',
    token: settings.appsScriptToken,
    student,
  });
}

export async function remoteDeleteStudents(settings: StaffSettings, ids: string[]): Promise<void> {
  if (!isValidAppsScriptUrl(settings.appsScriptUrl)) return;
  await postToAppsScript(settings.appsScriptUrl, {
    action: 'deleteStudents',
    token: settings.appsScriptToken,
    ids,
  });
}

export async function remoteUpsertExam(settings: StaffSettings, exam: ExamRecord): Promise<void> {
  if (!isValidAppsScriptUrl(settings.appsScriptUrl)) return;
  await postToAppsScript(settings.appsScriptUrl, {
    action: 'upsertExam',
    token: settings.appsScriptToken,
    exam,
  });
}

export async function remoteDeleteExam(settings: StaffSettings, id: string): Promise<void> {
  if (!isValidAppsScriptUrl(settings.appsScriptUrl)) return;
  await postToAppsScript(settings.appsScriptUrl, {
    action: 'deleteExam',
    token: settings.appsScriptToken,
    id,
  });
}

export async function remoteUpsertGrade(settings: StaffSettings, grade: GradeRecord): Promise<void> {
  if (!isValidAppsScriptUrl(settings.appsScriptUrl)) return;
  await postToAppsScript(settings.appsScriptUrl, {
    action: 'upsertGrade',
    token: settings.appsScriptToken,
    grade,
  });
}

export async function remoteDeleteGrade(settings: StaffSettings, id: string): Promise<void> {
  if (!isValidAppsScriptUrl(settings.appsScriptUrl)) return;
  await postToAppsScript(settings.appsScriptUrl, {
    action: 'deleteGrade',
    token: settings.appsScriptToken,
    id,
  });
}

export async function remoteBulkImport(settings: StaffSettings, rows: ImportRowInput[]): Promise<void> {
  if (!isValidAppsScriptUrl(settings.appsScriptUrl)) return;
  await postToAppsScript(settings.appsScriptUrl, {
    action: 'bulkImport',
    token: settings.appsScriptToken,
    rows,
  });
}

export async function remoteAppendLog(
  settings: StaffSettings,
  peran: UserRole,
  aksi: string,
  waktu: string
): Promise<void> {
  if (!isValidAppsScriptUrl(settings.appsScriptUrl)) return;
  await postToAppsScript(settings.appsScriptUrl, {
    action: 'appendLog',
    token: settings.appsScriptToken,
    peran,
    aksi,
    waktu,
  });
}
