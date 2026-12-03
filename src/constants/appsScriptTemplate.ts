export interface AppsScriptTemplateParams {
  token?: string;
  driveFolderId?: string;
  spreadsheetId?: string;
  sheets?: {
    siswa?: string;
    ujian?: string;
    nilai?: string;
    pengaturan?: string;
    akun?: string;
    log?: string;
  };
}

export function buildAppsScriptCode(params?: AppsScriptTemplateParams): string {
  const token = params?.token || 'ISI_TOKEN_RAHASIA_ANDA';
  const driveFolderId = params?.driveFolderId || 'ISI_ID_FOLDER_DRIVE';
  const spreadsheetId = params?.spreadsheetId || '';
  const sSiswa = params?.sheets?.siswa || 'Siswa';
  const sUjian = params?.sheets?.ujian || 'Ujian';
  const sNilai = params?.sheets?.nilai || 'Nilai';
  const sPengaturan = params?.sheets?.pengaturan || 'Pengaturan';
  const sAkun = params?.sheets?.akun || 'Akun';
  const sLog = params?.sheets?.log || 'Log';

  return `// ============================================================
// GOOGLE APPS SCRIPT - PORTAL CEK NILAI SISWA
// ============================================================

var CONFIG = {
  TOKEN: '${token.replace(/'/g, "\\'")}',
  DRIVE_FOLDER_ID: '${driveFolderId.replace(/'/g, "\\'")}',
  SPREADSHEET_ID: '${spreadsheetId.replace(/'/g, "\\'")}',
  SHEETS: {
    SISWA: '${sSiswa.replace(/'/g, "\\'")}',
    UJIAN: '${sUjian.replace(/'/g, "\\'")}',
    NILAI: '${sNilai.replace(/'/g, "\\'")}',
    PENGATURAN: '${sPengaturan.replace(/'/g, "\\'")}',
    AKUN: '${sAkun.replace(/'/g, "\\'")}',
    LOG: '${sLog.replace(/'/g, "\\'")}'
  }
};

function doGet(e) {
  try {
    var action = (e && e.parameter && e.parameter.action) ? e.parameter.action : 'ping';
    if (action === 'getPublicSettings') {
      return jsonResponse({ ok: true, data: getPublicSettings_() });
    }
    if (action === 'searchStudents') {
      var q = (e.parameter.q || '').trim();
      return jsonResponse({ ok: true, data: searchStudents_(q) });
    }
    if (action === 'getImage') {
      var fileId = (e.parameter.fileId || '').trim();
      return jsonResponse({ ok: true, data: getDriveImageBase64_(fileId) });
    }
    return jsonResponse({ ok: false, error: 'Aksi tidak dikenal' });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err.message || err) });
  }
}

function doPost(e) {
  try {
    var raw = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    var payload = JSON.parse(raw);
    var action = payload.action || '';

    // Aksi publik (tanpa token staf)
    if (action === 'getPublicSettings') {
      return jsonResponse({ ok: true, data: getPublicSettings_() });
    }
    if (action === 'searchStudents') {
      return jsonResponse({ ok: true, data: searchStudents_(payload.q || '') });
    }
    if (action === 'checkGrades') {
      return jsonResponse(checkStudentGrades_(payload.studentId || '', payload.nisn || ''));
    }
    if (action === 'getImage') {
      return jsonResponse({ ok: true, data: getDriveImageBase64_(payload.fileId || '') });
    }

    // Verifikasi token staf untuk seluruh aksi privat & tulis data
    if (!verifyToken_(payload.token)) {
      return jsonResponse({ ok: false, error: 'Token tidak sah' });
    }

    if (action === 'ping') {
      ensureAllSheets_();
      return jsonResponse({ ok: true, connected: true });
    }
    if (action === 'verifyLogin') {
      return jsonResponse(verifyLogin_(payload.password || ''));
    }
    if (action === 'changePassword') {
      return jsonResponse(changePassword_(payload.role, payload.oldPassword, payload.newPassword, payload.bySuperadmin));
    }
    if (action === 'uploadLogo') {
      return jsonResponse({ ok: true, data: uploadLogoToDrive_(payload.fileName, payload.mimeType, payload.base64Data) });
    }
    if (action === 'deleteFile') {
      return jsonResponse({ ok: deleteDriveFile_(payload.fileId) });
    }
    if (action === 'readAll') {
      return jsonResponse({ ok: true, data: readAllData_() });
    }
    if (action === 'syncCollection') {
      return jsonResponse({ ok: true, data: syncCollection_(payload.collection, payload.items || []) });
    }
    if (action === 'saveSettings') {
      return jsonResponse({ ok: true, data: saveSettings_(payload.settings || {}) });
    }
    if (action === 'appendLog') {
      appendLog_(payload.peran || 'admin', payload.aksi || '', payload.waktu || new Date().toISOString());
      return jsonResponse({ ok: true });
    }
    if (action === 'upsertStudent') {
      return jsonResponse({ ok: true, data: upsertStudent_(payload.student) });
    }
    if (action === 'deleteStudents') {
      return jsonResponse({ ok: true, data: deleteStudents_(payload.ids || []) });
    }
    if (action === 'upsertExam') {
      return jsonResponse({ ok: true, data: upsertExam_(payload.exam) });
    }
    if (action === 'deleteExam') {
      return jsonResponse({ ok: true, data: deleteExam_(payload.id) });
    }
    if (action === 'upsertGrade') {
      return jsonResponse({ ok: true, data: upsertGrade_(payload.grade) });
    }
    if (action === 'deleteGrade') {
      return jsonResponse({ ok: true, data: deleteGrade_(payload.id) });
    }
    if (action === 'bulkImport') {
      return jsonResponse({ ok: true, data: bulkImport_(payload.rows || []) });
    }

    return jsonResponse({ ok: false, error: 'Aksi tidak dikenal' });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err.message || err) });
  }
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function verifyToken_(token) {
  if (!CONFIG.TOKEN || CONFIG.TOKEN === 'ISI_TOKEN_RAHASIA_ANDA') return true;
  return String(token || '') === String(CONFIG.TOKEN);
}

function extractSpreadsheetId_(raw) {
  var s = String(raw || '').trim();
  if (!s || s === 'ISI_ID_SPREADSHEET') return '';
  var match = s.match(new RegExp('/spreadsheets/d/([a-zA-Z0-9-_]+)'));
  return match ? match[1] : s;
}

function getSpreadsheet_() {
  var configuredId = extractSpreadsheetId_(CONFIG.SPREADSHEET_ID);
  if (configuredId) {
    return SpreadsheetApp.openById(configuredId);
  }
  var active = SpreadsheetApp.getActiveSpreadsheet();
  if (active) {
    return active;
  }
  var props = PropertiesService.getScriptProperties();
  var savedId = props.getProperty('AUTO_SPREADSHEET_ID');
  if (savedId) {
    try {
      return SpreadsheetApp.openById(savedId);
    } catch (e) {
      props.deleteProperty('AUTO_SPREADSHEET_ID');
    }
  }
  var created = SpreadsheetApp.create('Database Cek Nilai - SMPN 1 Bengkalis');
  props.setProperty('AUTO_SPREADSHEET_ID', created.getId());
  return created;
}

function getOrCreateSheet_(name, headers) {
  var ss = getSpreadsheet_();
  if (!ss) {
    throw new Error('Spreadsheet tidak ditemukan');
  }
  var sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
    if (headers && headers.length > 0) {
      sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    }
  } else if (sheet.getLastRow() === 0 && headers && headers.length > 0) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
  }
  return sheet;
}

function ensureAllSheets_() {
  getOrCreateSheet_(CONFIG.SHEETS.SISWA, ['id', 'nisn', 'nama', 'kelas']);
  getOrCreateSheet_(CONFIG.SHEETS.UJIAN, ['id', 'namaUjian', 'mataPelajaran', 'tanggal', 'kelas', 'dirilis']);
  getOrCreateSheet_(CONFIG.SHEETS.NILAI, ['id', 'nisn', 'idUjian', 'nilai', 'catatan']);
  getOrCreateSheet_(CONFIG.SHEETS.PENGATURAN, ['kunci', 'nilai']);
  var akunSheet = getOrCreateSheet_(CONFIG.SHEETS.AKUN, ['peran', 'salt', 'hash']);
  if (akunSheet.getLastRow() <= 1) {
    var adminSalt = Utilities.getUuid();
    var superSalt = Utilities.getUuid();
    akunSheet.appendRow(['admin', adminSalt, sha256_(adminSalt + ':admin123')]);
    akunSheet.appendRow(['superadmin', superSalt, sha256_(superSalt + ':superadmin123')]);
  }
  getOrCreateSheet_(CONFIG.SHEETS.LOG, ['id', 'peran', 'aksi', 'waktu']);
}

function sha256_(text) {
  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, text, Utilities.Charset.UTF_8);
  return bytes.map(function(b) {
    var v = (b < 0 ? b + 256 : b).toString(16);
    return v.length === 1 ? '0' + v : v;
  }).join('');
}

function sheetToObjects_(sheet) {
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (lastRow <= 1 || lastCol === 0) return [];
  var values = sheet.getRange(1, 1, lastRow, lastCol).getValues();
  var headers = values[0];
  var list = [];
  for (var i = 1; i < values.length; i++) {
    var row = values[i];
    if (row.join('').trim() === '') continue;
    var obj = {};
    for (var j = 0; j < headers.length; j++) {
      obj[String(headers[j])] = row[j];
    }
    list.push(obj);
  }
  return list;
}

function normalizeNisn_(raw) {
  var s = String(raw === undefined || raw === null ? '' : raw).trim();
  if (s.charAt(0) === "'") s = s.slice(1).trim();
  if (/^[0-9]+$/.test(s) && s.length >= 8 && s.length < 10) {
    while (s.length < 10) s = '0' + s;
  }
  return s;
}

function overwriteSheetObjects_(sheet, headers, objects) {
  sheet.clearContents();
  sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
  if (!objects || objects.length === 0) return;
  var textCols = { id: true, nisn: true, idUjian: true, tanggal: true, kunci: true };
  headers.forEach(function(h, colIdx) {
    if (textCols[h]) {
      sheet.getRange(2, colIdx + 1, objects.length, 1).setNumberFormat('@');
    }
  });
  var rows = objects.map(function(item) {
    return headers.map(function(h) {
      var val = item[h];
      if (h === 'nisn') return normalizeNisn_(val);
      if (Array.isArray(val)) return val.join(',');
      if (typeof val === 'boolean') return val ? 'TRUE' : 'FALSE';
      return val !== undefined && val !== null ? String(val) : '';
    });
  });
  sheet.getRange(2, 1, rows.length, headers.length).setValues(rows);
}

function getPublicSettings_() {
  ensureAllSheets_();
  var sheet = getOrCreateSheet_(CONFIG.SHEETS.PENGATURAN, ['kunci', 'nilai']);
  var rows = sheetToObjects_(sheet);
  var map = {};
  rows.forEach(function(r) { map[String(r.kunci)] = String(r.nilai || ''); });
  return {
    namaSekolah: map.namaSekolah || 'SMPN 1 Bengkalis',
    logoSumber: map.logoSumber || '',
    logoNilai: map.logoNilai || '',
    logoNamaFile: map.logoNamaFile || '',
    warnaUtama: map.warnaUtama || '#1E3A8A'
  };
}

function saveSettings_(settings) {
  ensureAllSheets_();
  var sheet = getOrCreateSheet_(CONFIG.SHEETS.PENGATURAN, ['kunci', 'nilai']);
  var existing = sheetToObjects_(sheet);
  var map = {};
  existing.forEach(function(r) { map[String(r.kunci)] = String(r.nilai || ''); });
  var allowedKeys = ['namaSekolah', 'logoSumber', 'logoNilai', 'logoNamaFile', 'warnaUtama'];
  allowedKeys.forEach(function(k) {
    if (settings[k] !== undefined) map[k] = String(settings[k]);
  });
  var out = Object.keys(map).map(function(k) { return { kunci: k, nilai: map[k] }; });
  overwriteSheetObjects_(sheet, ['kunci', 'nilai'], out);
  return getPublicSettings_();
}

function searchStudents_(query) {
  var q = String(query || '').trim().toLowerCase();
  var qCompact = q.split('.').join('').split(' ').join('');
  if (q.length < 3 && qCompact.length < 3) return [];
  ensureAllSheets_();
  var sheet = getOrCreateSheet_(CONFIG.SHEETS.SISWA, ['id', 'nisn', 'nama', 'kelas']);
  var rows = sheetToObjects_(sheet);
  var results = [];
  for (var i = 0; i < rows.length; i++) {
    var nama = String(rows[i].nama || '');
    var lower = nama.toLowerCase();
    var lowerCompact = lower.split('.').join('').split(' ').join('');
    if (lower.indexOf(q) !== -1 || (qCompact.length >= 3 && lowerCompact.indexOf(qCompact) !== -1)) {
      results.push({
        id: String(rows[i].id || ''),
        nama: nama,
        kelas: String(rows[i].kelas || '')
      });
      if (results.length >= 5) break;
    }
  }
  return results;
}

function checkStudentGrades_(studentId, nisnInput) {
  ensureAllSheets_();
  var nisnClean = String(nisnInput || '').trim();
  var sRows = sheetToObjects_(getOrCreateSheet_(CONFIG.SHEETS.SISWA, ['id', 'nisn', 'nama', 'kelas']));
  var student = null;
  for (var i = 0; i < sRows.length; i++) {
    if (String(sRows[i].id) === String(studentId)) {
      student = sRows[i];
      break;
    }
  }
  var storedStudentNisn = student ? normalizeNisn_(student.nisn) : '';
  if (!student || !nisnClean || storedStudentNisn !== nisnClean) {
    return { ok: false, error: 'NISN salah' };
  }

  var uRows = sheetToObjects_(getOrCreateSheet_(CONFIG.SHEETS.UJIAN, ['id', 'namaUjian', 'mataPelajaran', 'tanggal', 'kelas', 'dirilis']));
  var releasedMap = {};
  uRows.forEach(function(u) {
    var isReleased = String(u.dirilis).toUpperCase() === 'TRUE' || u.dirilis === true;
    if (isReleased) {
      releasedMap[String(u.id)] = {
        id: String(u.id),
        namaUjian: String(u.namaUjian || ''),
        mataPelajaran: String(u.mataPelajaran || ''),
        tanggal: String(u.tanggal || '')
      };
    }
  });

  var nRows = sheetToObjects_(getOrCreateSheet_(CONFIG.SHEETS.NILAI, ['id', 'nisn', 'idUjian', 'nilai', 'catatan']));
  var grades = [];
  nRows.forEach(function(n) {
    if (normalizeNisn_(n.nisn) === storedStudentNisn && releasedMap[String(n.idUjian)]) {
      var exam = releasedMap[String(n.idUjian)];
      grades.push({
        idUjian: exam.id,
        namaUjian: exam.namaUjian,
        mataPelajaran: exam.mataPelajaran,
        tanggal: exam.tanggal,
        nilai: Number(n.nilai),
        catatan: String(n.catatan || '')
      });
    }
  });

  grades.sort(function(a, b) {
    return String(b.tanggal).localeCompare(String(a.tanggal));
  });

  var masked = nisnClean.length >= 6
    ? nisnClean.slice(0, 4) + '••••' + nisnClean.slice(-2)
    : '••••';

  return {
    ok: true,
    data: {
      nama: String(student.nama || ''),
      kelas: String(student.kelas || ''),
      maskedNisn: masked,
      grades: grades
    }
  };
}

function verifyLogin_(password) {
  ensureAllSheets_();
  var sheet = getOrCreateSheet_(CONFIG.SHEETS.AKUN, ['peran', 'salt', 'hash']);
  var rows = sheetToObjects_(sheet);
  var pw = String(password || '');
  for (var i = 0; i < rows.length; i++) {
    var expected = sha256_(String(rows[i].salt) + ':' + pw);
    if (expected === String(rows[i].hash)) {
      return { ok: true, role: String(rows[i].peran) };
    }
  }
  return { ok: false, error: 'Kata sandi salah' };
}

function changePassword_(role, oldPassword, newPassword, bySuperadmin) {
  ensureAllSheets_();
  if (!newPassword || String(newPassword).length < 8) {
    return { ok: false, error: 'Kata sandi minimal 8 karakter' };
  }
  var sheet = getOrCreateSheet_(CONFIG.SHEETS.AKUN, ['peran', 'salt', 'hash']);
  var rows = sheetToObjects_(sheet);
  var targetIndex = -1;
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i].peran) === String(role)) {
      targetIndex = i;
      break;
    }
  }
  if (targetIndex === -1) return { ok: false, error: 'Peran tidak ditemukan' };

  if (!bySuperadmin) {
    var oldCheck = sha256_(String(rows[targetIndex].salt) + ':' + String(oldPassword || ''));
    if (oldCheck !== String(rows[targetIndex].hash)) {
      return { ok: false, error: 'Kata sandi lama salah' };
    }
  }

  var newSalt = Utilities.getUuid();
  var newHash = sha256_(newSalt + ':' + String(newPassword));
  sheet.getRange(targetIndex + 2, 2, 1, 2).setValues([[newSalt, newHash]]);
  return { ok: true };
}

function uploadLogoToDrive_(fileName, mimeType, base64Data) {
  var folder = (CONFIG.DRIVE_FOLDER_ID && CONFIG.DRIVE_FOLDER_ID !== 'ISI_ID_FOLDER_DRIVE')
    ? DriveApp.getFolderById(CONFIG.DRIVE_FOLDER_ID)
    : DriveApp.getRootFolder();
  var decoded = Utilities.base64Decode(String(base64Data || ''));
  var blob = Utilities.newBlob(decoded, mimeType || 'image/png', fileName || 'logo.png');
  var file = folder.createFile(blob);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return {
    fileId: file.getId(),
    fileName: file.getName(),
    url: 'https://drive.google.com/uc?id=' + file.getId()
  };
}

function deleteDriveFile_(fileId) {
  if (!fileId) return false;
  var file = DriveApp.getFileById(String(fileId));
  file.setTrashed(true);
  return true;
}

function getDriveImageBase64_(fileId) {
  if (!fileId) return '';
  var file = DriveApp.getFileById(String(fileId));
  var blob = file.getBlob();
  var mime = blob.getContentType() || 'image/png';
  var b64 = Utilities.base64Encode(blob.getBytes());
  return 'data:' + mime + ';base64,' + b64;
}

function readAllData_() {
  ensureAllSheets_();
  var siswa = sheetToObjects_(getOrCreateSheet_(CONFIG.SHEETS.SISWA, ['id', 'nisn', 'nama', 'kelas'])).map(function(s) {
    return { id: String(s.id), nisn: normalizeNisn_(s.nisn), nama: String(s.nama), kelas: String(s.kelas) };
  });
  var ujian = sheetToObjects_(getOrCreateSheet_(CONFIG.SHEETS.UJIAN, ['id', 'namaUjian', 'mataPelajaran', 'tanggal', 'kelas', 'dirilis'])).map(function(u) {
    return {
      id: String(u.id),
      namaUjian: String(u.namaUjian),
      mataPelajaran: String(u.mataPelajaran),
      tanggal: String(u.tanggal),
      kelas: String(u.kelas || '').split(',').map(function(k) { return k.trim(); }).filter(Boolean),
      dirilis: String(u.dirilis).toUpperCase() === 'TRUE' || u.dirilis === true
    };
  });
  var nilai = sheetToObjects_(getOrCreateSheet_(CONFIG.SHEETS.NILAI, ['id', 'nisn', 'idUjian', 'nilai', 'catatan'])).map(function(n) {
    return {
      id: String(n.id),
      nisn: normalizeNisn_(n.nisn),
      idUjian: String(n.idUjian),
      nilai: Number(n.nilai),
      catatan: String(n.catatan || '')
    };
  });
  var log = sheetToObjects_(getOrCreateSheet_(CONFIG.SHEETS.LOG, ['id', 'peran', 'aksi', 'waktu'])).map(function(l) {
    return { id: String(l.id), peran: String(l.peran), aksi: String(l.aksi), waktu: String(l.waktu) };
  });
  return {
    siswa: siswa,
    ujian: ujian,
    nilai: nilai,
    pengaturan: getPublicSettings_(),
    log: log
  };
}

function syncCollection_(collection, items) {
  ensureAllSheets_();
  if (collection === 'siswa') {
    overwriteSheetObjects_(getOrCreateSheet_(CONFIG.SHEETS.SISWA, ['id', 'nisn', 'nama', 'kelas']), ['id', 'nisn', 'nama', 'kelas'], items);
  } else if (collection === 'ujian') {
    overwriteSheetObjects_(getOrCreateSheet_(CONFIG.SHEETS.UJIAN, ['id', 'namaUjian', 'mataPelajaran', 'tanggal', 'kelas', 'dirilis']), ['id', 'namaUjian', 'mataPelajaran', 'tanggal', 'kelas', 'dirilis'], items);
  } else if (collection === 'nilai') {
    overwriteSheetObjects_(getOrCreateSheet_(CONFIG.SHEETS.NILAI, ['id', 'nisn', 'idUjian', 'nilai', 'catatan']), ['id', 'nisn', 'idUjian', 'nilai', 'catatan'], items);
  }
  return { syncedAt: new Date().toISOString(), count: items.length };
}

function appendLog_(peran, aksi, waktu) {
  var sheet = getOrCreateSheet_(CONFIG.SHEETS.LOG, ['id', 'peran', 'aksi', 'waktu']);
  sheet.appendRow([Utilities.getUuid(), String(peran), String(aksi), String(waktu)]);
}

function upsertStudent_(student) {
  var data = readAllData_();
  var list = data.siswa;
  var cleanStudent = {
    id: String(student.id),
    nisn: normalizeNisn_(student.nisn),
    nama: String(student.nama || '').trim(),
    kelas: String(student.kelas || '').trim()
  };
  var idx = list.findIndex(function(s) { return s.id === cleanStudent.id; });
  if (idx >= 0) list[idx] = cleanStudent;
  else list.push(cleanStudent);
  syncCollection_('siswa', list);
  return cleanStudent;
}

function deleteStudents_(ids) {
  var idSet = {};
  ids.forEach(function(id) { idSet[String(id)] = true; });
  var data = readAllData_();
  var remaining = data.siswa.filter(function(s) { return !idSet[s.id]; });
  syncCollection_('siswa', remaining);
  return { deleted: ids.length };
}

function upsertExam_(exam) {
  var data = readAllData_();
  var list = data.ujian;
  var idx = list.findIndex(function(u) { return u.id === exam.id; });
  if (idx >= 0) list[idx] = exam;
  else list.push(exam);
  syncCollection_('ujian', list);
  return exam;
}

function deleteExam_(id) {
  var data = readAllData_();
  var remaining = data.ujian.filter(function(u) { return u.id !== id; });
  syncCollection_('ujian', remaining);
  return { deleted: 1 };
}

function upsertGrade_(grade) {
  var data = readAllData_();
  var list = data.nilai;
  var cleanGrade = {
    id: String(grade.id),
    nisn: normalizeNisn_(grade.nisn),
    idUjian: String(grade.idUjian),
    nilai: Number(grade.nilai),
    catatan: String(grade.catatan || '')
  };
  var idx = list.findIndex(function(n) { return normalizeNisn_(n.nisn) === cleanGrade.nisn && n.idUjian === cleanGrade.idUjian; });
  if (idx >= 0) list[idx] = cleanGrade;
  else list.push(cleanGrade);
  syncCollection_('nilai', list);
  return cleanGrade;
}

function deleteGrade_(id) {
  var data = readAllData_();
  var remaining = data.nilai.filter(function(n) { return n.id !== id; });
  syncCollection_('nilai', remaining);
  return { deleted: 1 };
}

function bulkImport_(rows) {
  var data = readAllData_();
  var siswaList = data.siswa;
  var ujianList = data.ujian;
  var nilaiList = data.nilai;
  rows.forEach(function(r) {
    var nisnClean = normalizeNisn_(r.nisn);
    var namaClean = String(r.nama || '').trim();
    var kelasClean = String(r.kelas || '').trim();
    if (!nisnClean || !namaClean || !kelasClean) return;
    var existingSiswa = siswaList.find(function(s) { return normalizeNisn_(s.nisn) === nisnClean; });
    if (!existingSiswa) {
      siswaList.push({ id: Utilities.getUuid(), nisn: nisnClean, nama: namaClean, kelas: kelasClean });
    } else {
      existingSiswa.nisn = nisnClean;
      existingSiswa.nama = namaClean;
      existingSiswa.kelas = kelasClean;
    }
    var mapel = 'Bahasa Inggris';
    var namaUjian = r.namaUjian || 'Asesmen Sumatif Akhir Semester';
    var exam = ujianList.find(function(u) { return u.namaUjian === namaUjian && u.mataPelajaran === mapel; });
    if (!exam) {
      exam = {
        id: Utilities.getUuid(),
        namaUjian: namaUjian,
        mataPelajaran: mapel,
        tanggal: r.tanggal || new Date().toISOString().slice(0, 10),
        kelas: [kelasClean],
        dirilis: false
      };
      ujianList.push(exam);
    } else if (exam.kelas.indexOf(kelasClean) === -1) {
      exam.kelas.push(kelasClean);
    }
    var gIdx = nilaiList.findIndex(function(n) { return normalizeNisn_(n.nisn) === nisnClean && n.idUjian === exam.id; });
    if (gIdx >= 0) {
      nilaiList[gIdx].nilai = Number(r.nilai);
    } else {
      nilaiList.push({ id: Utilities.getUuid(), nisn: nisnClean, idUjian: exam.id, nilai: Number(r.nilai), catatan: '' });
    }
  });
  syncCollection_('siswa', siswaList);
  syncCollection_('ujian', ujianList);
  syncCollection_('nilai', nilaiList);
  return { processed: rows.length };
}
`;
}
