/**
 * SIMUS - Google Sheets Database Abstraction & Schema Provisioning
 */

var SHEET_SCHEMAS = {
  USERS: [
    'user_id', 'username', 'password_hash', 'full_name',
    'role', 'santri_id', 'status', 'created_at', 'last_login', 'foto_url'
  ],
  SANTRI: [
    'santri_id', 'nis', 'nama', 'jenis_kelamin', 'kelas',
    'kamar', 'nama_wali', 'no_whatsapp', 'tanggal_masuk', 'status', 'created_at',
    'tempat_lahir', 'tanggal_lahir', 'alamat', 'foto_url'
  ],
  TRANSAKSI: [
    'transaction_id', 'tanggal', 'santri_id', 'jenis_transaksi', 'kategori',
    'nominal', 'keterangan', 'metode', 'reference_number', 'bukti_url',
    'status', 'petugas_id', 'created_at', 'verified_by', 'verified_at'
  ],
  PENGAJUAN_PENCAIRAN: [
    'request_id', 'santri_id', 'tanggal_pengajuan', 'nominal', 'keperluan',
    'status', 'approved_by', 'approved_at', 'completed_by', 'completed_at', 'transaction_id'
  ],
  MUTASI_SALDO: [
    'mutation_id', 'transaction_id', 'santri_id', 'tanggal',
    'tipe', 'saldo_masuk', 'saldo_keluar', 'saldo_akhir', 'keterangan'
  ],
  LOG_AKTIVITAS: [
    'log_id', 'user_id', 'aktivitas', 'modul', 'detail', 'timestamp', 'ip_address'
  ],
  PENGATURAN: [
    'setting_key', 'setting_value', 'description', 'updated_at'
  ],
  KATEGORI: [
    'category_id', 'category_name', 'transaction_type', 'status'
  ]
};

function getSpreadsheet() {
  var props = PropertiesService.getScriptProperties();
  var ssId = props.getProperty('SPREADSHEET_ID');
  if (ssId) {
    return SpreadsheetApp.openById(ssId);
  }
  var active = SpreadsheetApp.getActiveSpreadsheet();
  if (!active) {
    throw new Error('SPREADSHEET_ID belum dikonfigurasi pada Script Properties.');
  }
  props.setProperty('SPREADSHEET_ID', active.getId());
  return active;
}

function syncSheetHeaders(sheet, headers) {
  if (!headers || !headers.length) return;
  if (sheet.getMaxColumns() < headers.length) {
    sheet.insertColumnsAfter(sheet.getMaxColumns(), headers.length - sheet.getMaxColumns());
  }
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.getRange(1, 1, 1, headers.length)
      .setFontWeight('bold')
      .setBackground('#065F46')
      .setFontColor('#FFFFFF');
    sheet.setFrozenRows(1);
    return;
  }
  var currentHeaders = sheet.getRange(1, 1, 1, headers.length).getValues()[0];
  var needsSync = false;
  for (var i = 0; i < headers.length; i++) {
    if (String(currentHeaders[i] || '').trim() !== headers[i]) {
      needsSync = true;
      break;
    }
  }
  if (needsSync) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.getRange(1, 1, 1, headers.length)
      .setFontWeight('bold')
      .setBackground('#065F46')
      .setFontColor('#FFFFFF');
  }
}

function setupDatabase() {
  var ss = getSpreadsheet();
  var sheetNames = Object.keys(SHEET_SCHEMAS);

  sheetNames.forEach(function (name) {
    var headers = SHEET_SCHEMAS[name];
    var sheet = ss.getSheetByName(name);
    if (!sheet) {
      sheet = ss.insertSheet(name);
    }
    syncSheetHeaders(sheet, headers);
  });

  // Seed default Super Admin only if USERS sheet has no records
  var users = sheetToObjects('USERS');
  if (users.length === 0) {
    var nowIso = new Date().toISOString();
    var adminId = generateID('USR');
    appendObject('USERS', {
      user_id: adminId,
      username: 'superadmin',
      password_hash: hashPassword('Simus@2026'),
      full_name: 'Administrator Utama Pesantren',
      role: 'SUPER_ADMIN',
      santri_id: '',
      status: 'Aktif',
      created_at: nowIso,
      last_login: '',
      foto_url: ''
    });
  }

  // Seed default PENGATURAN if empty
  var settings = sheetToObjects('PENGATURAN');
  if (settings.length === 0) {
    var nowSetting = new Date().toISOString();
    var defaults = [
      ['nama_pondok', 'Pondok Pesantren Darul Hikmah', 'Nama resmi lembaga pondok pesantren', nowSetting],
      ['alamat_pondok', 'Jl. Pesantren Raya No. 45, Jawa Timur', 'Alamat resmi lembaga', nowSetting],
      ['nama_aplikasi', 'SIMUS — Sistem Manajemen Uang Saku Santri', 'Judul aplikasi yang ditampilkan', nowSetting],
      ['logo_url', '', 'URL atau Data URI logo pondok pesantren', nowSetting],
      ['tahun_ajaran', '2025/2026', 'Tahun ajaran aktif', nowSetting],
      ['batas_pencairan_harian', '250000', 'Batas maksimal pengajuan pencairan per transaksi (IDR)', nowSetting],
      ['wajib_persetujuan_pencairan', 'true', 'Mengharuskan persetujuan admin sebelum pencairan kasir', nowSetting],
      ['notifikasi_transaksi', 'true', 'Aktifkan notifikasi transaksi dan pengajuan', nowSetting],
      ['sosmed_instagram', '', 'URL atau username Instagram resmi pondok', nowSetting],
      ['sosmed_tiktok', '', 'URL atau username TikTok resmi pondok', nowSetting],
      ['sosmed_youtube', '', 'URL channel YouTube resmi pondok', nowSetting],
      ['login_form_kicker', '', 'Label kecil di atas judul form login', nowSetting],
      ['login_form_title', '', 'Judul utama form halaman login', nowSetting],
      ['login_form_subtitle', '', 'Deskripsi singkat pada form halaman login', nowSetting],
      ['login_hero_kicker', '', 'Label kecil pada panel visual kanan halaman login', nowSetting],
      ['login_hero_title', '', 'Headline utama panel visual kanan halaman login', nowSetting],
      ['login_hero_subtitle', '', 'Deskripsi panel visual kanan halaman login', nowSetting]
    ];
    defaults.forEach(function (row) {
      appendObject('PENGATURAN', {
        setting_key: row[0],
        setting_value: row[1],
        description: row[2],
        updated_at: row[3]
      });
    });
  }

  // Seed default KATEGORI if empty
  var categories = sheetToObjects('KATEGORI');
  if (categories.length === 0) {
    [
      ['KAT-001', 'Setoran Bulanan Wali', 'PEMASUKAN', 'Aktif'],
      ['KAT-002', 'Setoran Tambahan', 'PEMASUKAN', 'Aktif'],
      ['KAT-003', 'Kebutuhan Harian & Konsumsi', 'PENGELUARAN', 'Aktif'],
      ['KAT-004', 'Buku & Alat Tulis', 'PENGELUARAN', 'Aktif'],
      ['KAT-005', 'Kesehatan & Obat', 'PENGELUARAN', 'Aktif'],
      ['KAT-006', 'Iuran Kegiatan Santri', 'PENGELUARAN', 'Aktif'],
      ['KAT-007', 'Koreksi Audit Saldo', 'KOREKSI', 'Aktif']
    ].forEach(function (cat) {
      appendObject('KATEGORI', {
        category_id: cat[0],
        category_name: cat[1],
        transaction_type: cat[2],
        status: cat[3]
      });
    });
  }

  return { initialized: true, sheets: sheetNames };
}

function getSheetChecked(sheetName) {
  var ss = getSpreadsheet();
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet) {
    throw new Error('Sheet ' + sheetName + ' tidak ditemukan. Jalankan setupDatabase() terlebih dahulu.');
  }
  syncSheetHeaders(sheet, SHEET_SCHEMAS[sheetName]);
  return sheet;
}

function sheetToObjects(sheetName) {
  var sheet = getSheetChecked(sheetName);
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];
  var headers = SHEET_SCHEMAS[sheetName];
  var values = sheet.getRange(2, 1, lastRow - 1, headers.length).getValues();
  return values.map(function (row) {
    var obj = {};
    for (var i = 0; i < headers.length; i++) {
      var val = row[i];
      if (val instanceof Date) {
        val = val.toISOString();
      }
      obj[headers[i]] = val !== undefined && val !== null ? val : '';
    }
    return obj;
  });
}

function appendObject(sheetName, obj) {
  var sheet = getSheetChecked(sheetName);
  var headers = SHEET_SCHEMAS[sheetName];
  var row = headers.map(function (h) {
    return obj[h] !== undefined && obj[h] !== null ? obj[h] : '';
  });
  sheet.appendRow(row);
  return obj;
}

function updateObjectById(sheetName, idColumn, idValue, patch) {
  var sheet = getSheetChecked(sheetName);
  var headers = SHEET_SCHEMAS[sheetName];
  var idIndex = headers.indexOf(idColumn);
  if (idIndex === -1) throw new Error('Kolom ID tidak valid: ' + idColumn);

  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return null;

  var range = sheet.getRange(2, 1, lastRow - 1, headers.length);
  var values = range.getValues();
  for (var r = 0; r < values.length; r++) {
    if (String(values[r][idIndex]) === String(idValue)) {
      var updated = {};
      for (var c = 0; c < headers.length; c++) {
        var key = headers[c];
        var nextVal = patch.hasOwnProperty(key) ? patch[key] : values[r][c];
        values[r][c] = nextVal !== undefined && nextVal !== null ? nextVal : '';
        updated[key] = values[r][c] instanceof Date ? values[r][c].toISOString() : values[r][c];
      }
      sheet.getRange(r + 2, 1, 1, headers.length).setValues([values[r]]);
      return updated;
    }
  }
  return null;
}

function deleteObjectById(sheetName, idColumn, idValue) {
  var sheet = getSheetChecked(sheetName);
  var headers = SHEET_SCHEMAS[sheetName];
  var idIndex = headers.indexOf(idColumn);
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return false;

  var values = sheet.getRange(2, 1, lastRow - 1, headers.length).getValues();
  for (var r = 0; r < values.length; r++) {
    if (String(values[r][idIndex]) === String(idValue)) {
      sheet.deleteRow(r + 2);
      return true;
    }
  }
  return false;
}

function replaceSheetRows(sheetName, objects) {
  var sheet = getSheetChecked(sheetName);
  var headers = SHEET_SCHEMAS[sheetName];
  var maxRows = sheet.getMaxRows();
  if (maxRows > 1) {
    sheet.getRange(2, 1, maxRows - 1, headers.length).clearContent();
  }
  if (objects && objects.length > 0) {
    if (objects.length + 1 > sheet.getMaxRows()) {
      sheet.insertRowsAfter(sheet.getMaxRows(), (objects.length + 1) - sheet.getMaxRows());
    }
    var rows = objects.map(function (obj) {
      return headers.map(function (h) {
        return obj[h] !== undefined && obj[h] !== null ? obj[h] : '';
      });
    });
    sheet.getRange(2, 1, rows.length, headers.length).setValues(rows);
  }
  return objects ? objects.length : 0;
}

function deleteObjectsWhere(sheetName, predicateFn) {
  var rows = sheetToObjects(sheetName);
  var kept = [];
  var removedCount = 0;
  for (var i = 0; i < rows.length; i++) {
    if (predicateFn(rows[i])) {
      removedCount += 1;
    } else {
      kept.push(rows[i]);
    }
  }
  if (removedCount > 0) {
    replaceSheetRows(sheetName, kept);
  }
  return removedCount;
}

function clearSheetData(sheetName) {
  var existing = sheetToObjects(sheetName).length;
  if (existing > 0) {
    replaceSheetRows(sheetName, []);
  }
  return existing;
}

function recalculateMutasiForSantriList(santriIds) {
  if (!santriIds || santriIds.length === 0) return;
  var idSet = {};
  santriIds.forEach(function (id) { idSet[id] = true; });

  var allMutasi = sheetToObjects('MUTASI_SALDO');
  var perSantri = {};
  allMutasi.forEach(function (m) {
    if (idSet[m.santri_id]) {
      if (!perSantri[m.santri_id]) perSantri[m.santri_id] = [];
      perSantri[m.santri_id].push(m);
    }
  });

  Object.keys(perSantri).forEach(function (sid) {
    var list = perSantri[sid].slice().sort(function (a, b) {
      return String(a.tanggal).localeCompare(String(b.tanggal));
    });
    var running = 0;
    for (var i = 0; i < list.length; i++) {
      running = running + Number(list[i].saldo_masuk || 0) - Number(list[i].saldo_keluar || 0);
      if (running < 0) {
        throw new Error('Operasi ditolak: saldo santri akan menjadi negatif pada riwayat mutasi. Hapus transaksi pencairan terkait terlebih dahulu.');
      }
      list[i].saldo_akhir = running;
    }
  });

  replaceSheetRows('MUTASI_SALDO', allMutasi);
}

function backupDatabaseSnapshot() {
  var snapshot = {};
  Object.keys(SHEET_SCHEMAS).forEach(function (name) {
    if (name === 'USERS') {
      snapshot[name] = sheetToObjects(name).map(function (u) {
        var copy = Object.assign({}, u);
        delete copy.password_hash;
        return copy;
      });
    } else {
      snapshot[name] = sheetToObjects(name);
    }
  });
  return {
    exported_at: new Date().toISOString(),
    tables: snapshot
  };
}
