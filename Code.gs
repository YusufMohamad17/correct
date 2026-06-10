/**
 * KoreksiSoal - Google Apps Script Backend
 * Pasang di: Extensions > Apps Script di Google Spreadsheet Anda
 * 
 * SETUP:
 * 1. Ganti SPREADSHEET_ID dengan ID spreadsheet Anda (dari URL)
 * 2. Deploy > New Deployment > Web App
 *    - Execute as: Me
 *    - Who has access: Anyone
 * 3. Copy URL deployment ke konstanta API_URL di js/api.js
 */

const SPREADSHEET_ID = 'GANTI_DENGAN_ID_SPREADSHEET_ANDA';

// Nama sheet tab yang harus ada di Spreadsheet
const SHEETS = {
  TEACHERS:    'teachers',
  STUDENTS:    'students',
  EXAMS:       'exams',
  SUBMISSIONS: 'submissions',
  ACTIVITIES:  'activities'
};

// ============================================================
// ENTRY POINTS (GET & POST)
// ============================================================

function doGet(e) {
  return handleCors(e);
}

function doPost(e) {
  return handleCors(e);
}

function handleCors(e) {
  // Ambil action dari query params (GET) atau body (POST)
  let params = {};
  let body = {};

  try {
    if (e.postData && e.postData.contents) {
      body = JSON.parse(e.postData.contents);
    }
  } catch (err) {}

  params = e.parameter || {};
  const action = params.action || body.action;

  let result;
  try {
    switch (action) {

      // --- AUTH ---
      case 'login':
        result = loginTeacher(body.nip, body.password);
        break;
      case 'register':
        result = registerTeacher(body);
        break;

      // --- GENERIC CRUD ---
      case 'getAll':
        result = getAll(params.sheet, params.teacherId);
        break;
      case 'save':
        result = saveRow(body.sheet, body.data);
        break;
      case 'delete':
        result = deleteRow(body.sheet, body.id, body.teacherId);
        break;

      // --- BATCH ---
      case 'saveMany':
        result = saveManyRows(body.sheet, body.rows);
        break;
      case 'deleteMany':
        result = deleteManyRows(body.sheet, body.ids);
        break;

      // --- INISIALISASI SHEET ---
      case 'initSheets':
        result = initSheets();
        break;

      default:
        result = { error: 'Action tidak dikenal: ' + action };
    }
  } catch (err) {
    result = { error: err.message, stack: err.stack };
  }

  return ContentService
    .createTextOutput(JSON.stringify(result))
    .setMimeType(ContentService.MimeType.JSON);
}

// ============================================================
// AUTH
// ============================================================

function loginTeacher(nip, password) {
  if (!nip) return { error: 'NIP tidak boleh kosong' };

  const sheet = getSheet(SHEETS.TEACHERS);
  const data = sheetToObjects(sheet);

  const teacher = data.find(row => row.nip === String(nip).trim());
  if (!teacher) return { error: 'NIP tidak ditemukan. Silakan daftar terlebih dahulu.' };

  // Cek password (hash sederhana - SHA256 bawaan Apps Script)
  const hashedInput = hashPassword(String(password || ''));
  if (teacher.passwordHash && teacher.passwordHash !== hashedInput) {
    return { error: 'Password salah.' };
  }

  // Jangan kembalikan passwordHash ke client
  const { passwordHash, ...safeTeacher } = teacher;
  return { success: true, teacher: safeTeacher };
}

function registerTeacher(data) {
  if (!data.nip || !data.name) return { error: 'NIP dan Nama wajib diisi' };

  const sheet = getSheet(SHEETS.TEACHERS);
  const existing = sheetToObjects(sheet);

  if (existing.find(row => row.nip === String(data.nip).trim())) {
    return { error: 'NIP sudah terdaftar. Silakan login.' };
  }

  const newTeacher = {
    id: 'teacher-' + Utilities.getUuid(),
    nip: String(data.nip).trim(),
    name: data.name,
    school: data.school || '',
    academicYear: data.academicYear || '2025/2026',
    avatar: data.avatar || 'avatar-1',
    customPhoto: '',
    passwordHash: hashPassword(String(data.password || '')),
    createdAt: new Date().toISOString()
  };

  appendRow(sheet, newTeacher);

  const { passwordHash, ...safeTeacher } = newTeacher;
  return { success: true, teacher: safeTeacher };
}

function hashPassword(plain) {
  const raw = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    plain,
    Utilities.Charset.UTF_8
  );
  return raw.map(b => (b < 0 ? b + 256 : b).toString(16).padStart(2, '0')).join('');
}

// ============================================================
// GENERIC CRUD
// ============================================================

/**
 * Ambil semua baris pada sheet tertentu, difilter per teacherId
 */
function getAll(sheetName, teacherId) {
  if (!sheetName) return { error: 'Parameter sheet diperlukan' };

  const sheet = getSheet(sheetName);
  let data = sheetToObjects(sheet);

  // Filter per guru — sheet teachers tidak perlu difilter
  if (teacherId && sheetName !== SHEETS.TEACHERS) {
    data = data.filter(row => row.teacherId === teacherId);
  }

  // Parse JSON fields
  data = data.map(row => parseJsonFields(row, sheetName));

  return { success: true, data };
}

/**
 * Simpan atau update satu baris
 */
function saveRow(sheetName, data) {
  if (!sheetName || !data) return { error: 'Parameter sheet dan data diperlukan' };

  const sheet = getSheet(sheetName);
  const rows = sheetToObjects(sheet);
  const headers = getHeaders(sheet);

  // Stringify JSON fields sebelum simpan
  const serialized = stringifyJsonFields(data, sheetName);

  if (serialized.id) {
    // Cari baris existing berdasarkan id
    const rawData = sheet.getDataRange().getValues();
    const idColIdx = rawData[0].indexOf('id');

    for (let i = 1; i < rawData.length; i++) {
      if (String(rawData[i][idColIdx]) === String(serialized.id)) {
        const newRow = headers.map(h => serialized[h] !== undefined ? serialized[h] : '');
        sheet.getRange(i + 1, 1, 1, newRow.length).setValues([newRow]);
        return { success: true, action: 'updated', id: serialized.id };
      }
    }
  }

  // Insert baru jika tidak ditemukan atau belum ada id
  if (!serialized.id) {
    serialized.id = Utilities.getUuid();
  }
  appendRow(sheet, serialized);
  return { success: true, action: 'inserted', id: serialized.id };
}

/**
 * Hapus satu baris berdasarkan id
 */
function deleteRow(sheetName, id, teacherId) {
  if (!sheetName || !id) return { error: 'Parameter sheet dan id diperlukan' };

  const sheet = getSheet(sheetName);
  const rawData = sheet.getDataRange().getValues();
  const idColIdx = rawData[0].indexOf('id');
  const teacherColIdx = rawData[0].indexOf('teacherId');

  for (let i = 1; i < rawData.length; i++) {
    if (String(rawData[i][idColIdx]) === String(id)) {
      // Validasi kepemilikan (jika teacherId diberikan)
      if (teacherId && teacherColIdx >= 0 && rawData[i][teacherColIdx] !== teacherId) {
        return { error: 'Akses ditolak: data bukan milik guru ini' };
      }
      sheet.deleteRow(i + 1);
      return { success: true, deleted: id };
    }
  }

  return { error: 'Data dengan id tersebut tidak ditemukan' };
}

/**
 * Simpan banyak baris sekaligus (batch insert/update)
 */
function saveManyRows(sheetName, rows) {
  if (!sheetName || !Array.isArray(rows)) return { error: 'Parameter tidak valid' };

  const results = rows.map(row => saveRow(sheetName, row));
  const errors = results.filter(r => r.error);

  return {
    success: errors.length === 0,
    saved: results.filter(r => r.success).length,
    errors: errors.length > 0 ? errors : undefined
  };
}

/**
 * Hapus banyak baris sekaligus
 */
function deleteManyRows(sheetName, ids) {
  if (!sheetName || !Array.isArray(ids)) return { error: 'Parameter tidak valid' };
  // Hapus dari bawah ke atas agar index tidak bergeser
  let deleted = 0;
  ids.forEach(id => {
    const r = deleteRow(sheetName, id);
    if (r.success) deleted++;
  });
  return { success: true, deleted };
}

// ============================================================
// SETUP: INISIALISASI SHEET OTOMATIS
// ============================================================

/**
 * Buat semua sheet dengan header yang benar jika belum ada.
 * Panggil sekali saja dari menu Apps Script atau via action=initSheets
 */
function initSheets() {
  const ss = SpreadsheetApp.openById(SPREADSHEET_ID);

  const configs = [
    {
      name: SHEETS.TEACHERS,
      headers: ['id', 'nip', 'name', 'school', 'academicYear', 'avatar', 'customPhoto', 'passwordHash', 'theme', 'darkMode', 'createdAt']
    },
    {
      name: SHEETS.STUDENTS,
      headers: ['id', 'teacherId', 'name', 'nisn', 'className', 'major', 'createdAt']
    },
    {
      name: SHEETS.EXAMS,
      headers: ['id', 'teacherId', 'name', 'subject', 'className', 'questions', 'createdAt']
    },
    {
      name: SHEETS.SUBMISSIONS,
      headers: ['id', 'teacherId', 'examId', 'studentId', 'answers', 'scores', 'totalScore', 'status', 'gradedAt']
    },
    {
      name: SHEETS.ACTIVITIES,
      headers: ['id', 'teacherId', 'text', 'timestamp']
    }
  ];

  const created = [];
  const existing = [];

  configs.forEach(config => {
    let sheet = ss.getSheetByName(config.name);
    if (!sheet) {
      sheet = ss.insertSheet(config.name);
      sheet.getRange(1, 1, 1, config.headers.length).setValues([config.headers]);

      // Format header: bold, freeze row 1, warna biru muda
      const headerRange = sheet.getRange(1, 1, 1, config.headers.length);
      headerRange.setFontWeight('bold');
      headerRange.setBackground('#4a90d9');
      headerRange.setFontColor('#ffffff');
      sheet.setFrozenRows(1);
      sheet.setColumnWidth(1, 220); // kolom id lebih lebar

      created.push(config.name);
    } else {
      existing.push(config.name);
    }
  });

  return {
    success: true,
    message: `Setup selesai. Dibuat: [${created.join(', ')}]. Sudah ada: [${existing.join(', ')}]`
  };
}

// ============================================================
// HELPER FUNCTIONS
// ============================================================

function getSheet(name) {
  const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  const sheet = ss.getSheetByName(name);
  if (!sheet) throw new Error(`Sheet '${name}' tidak ditemukan. Jalankan action=initSheets terlebih dahulu.`);
  return sheet;
}

function getHeaders(sheet) {
  return sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
}

function sheetToObjects(sheet) {
  const data = sheet.getDataRange().getValues();
  if (data.length <= 1) return []; // hanya header atau kosong
  const headers = data[0];
  return data.slice(1).map(row =>
    Object.fromEntries(headers.map((h, i) => [h, row[i]]))
  );
}

function appendRow(sheet, obj) {
  const headers = getHeaders(sheet);
  const row = headers.map(h => obj[h] !== undefined ? obj[h] : '');
  sheet.appendRow(row);
}

// Field yang berisi JSON (disimpan sebagai string di Spreadsheet)
const JSON_FIELDS = {
  [SHEETS.EXAMS]:       ['questions'],
  [SHEETS.SUBMISSIONS]: ['answers', 'scores']
};

function stringifyJsonFields(obj, sheetName) {
  const copy = { ...obj };
  const fields = JSON_FIELDS[sheetName] || [];
  fields.forEach(f => {
    if (copy[f] !== undefined && typeof copy[f] !== 'string') {
      copy[f] = JSON.stringify(copy[f]);
    }
  });
  return copy;
}

function parseJsonFields(obj, sheetName) {
  const copy = { ...obj };
  const fields = JSON_FIELDS[sheetName] || [];
  fields.forEach(f => {
    if (copy[f] && typeof copy[f] === 'string') {
      try { copy[f] = JSON.parse(copy[f]); } catch (e) {}
    }
  });
  return copy;
}

// ============================================================
// MENU SHORTCUT (opsional, muncul di toolbar Spreadsheet)
// ============================================================

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('🎓 KoreksiSoal')
    .addItem('Inisialisasi Sheet Database', 'runInitSheets')
    .addToUi();
}

function runInitSheets() {
  const result = initSheets();
  SpreadsheetApp.getUi().alert(result.message);
}
