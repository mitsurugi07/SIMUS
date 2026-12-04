/**
 * SIMUS - Santri Data Management
 */

function getSantri(user, filters) {
  requireRole(user, ['SUPER_ADMIN', 'ADMIN_KEUANGAN', 'BENDAHARA', 'PETUGAS_KASIR', 'PENGAWAS', 'SANTRI']);
  var list = sheetToObjects('SANTRI');
  var mutasi = sheetToObjects('MUTASI_SALDO');

  // Compute server-side balances per santri
  var saldoMap = {};
  mutasi.forEach(function (m) {
    if (!saldoMap[m.santri_id]) {
      saldoMap[m.santri_id] = { masuk: 0, keluar: 0 };
    }
    saldoMap[m.santri_id].masuk += Number(m.saldo_masuk || 0);
    saldoMap[m.santri_id].keluar += Number(m.saldo_keluar || 0);
  });

  if (user.role === 'SANTRI') {
    list = list.filter(function (s) { return s.santri_id === user.santri_id; });
  }

  var f = filters || {};
  list = list.filter(function (s) {
    if (f.kelas && s.kelas !== f.kelas) return false;
    if (f.kamar && s.kamar !== f.kamar) return false;
    if (f.status && s.status !== f.status) return false;
    if (f.search) {
      var q = String(f.search).toLowerCase();
      var hay = (s.nama + ' ' + s.nis + ' ' + s.santri_id + ' ' + s.nama_wali).toLowerCase();
      if (hay.indexOf(q) === -1) return false;
    }
    return true;
  });

  return list.map(function (s) {
    var bal = saldoMap[s.santri_id] || { masuk: 0, keluar: 0 };
    return Object.assign({}, s, {
      saldo_terakhir: bal.masuk - bal.keluar,
      total_masuk: bal.masuk,
      total_keluar: bal.keluar
    });
  });
}

function getSantriById(user, santriId) {
  requireRole(user, ['SUPER_ADMIN', 'ADMIN_KEUANGAN', 'BENDAHARA', 'PETUGAS_KASIR', 'PENGAWAS', 'SANTRI']);
  if (user.role === 'SANTRI' && user.santri_id !== santriId) {
    throw new Error('Akses ditolak: Anda hanya dapat mengakses data santri Anda sendiri.');
  }
  var all = getSantri(user, {});
  var found = all.filter(function (s) { return s.santri_id === santriId; })[0];
  if (!found) throw new Error('Data santri tidak ditemukan.');
  return found;
}

function createSantri(user, payload) {
  requireRole(user, ['SUPER_ADMIN', 'ADMIN_KEUANGAN']);
  var nis = String(payload.nis || '').trim();
  var nama = String(payload.nama || '').trim();
  if (!nis || !nama) {
    throw new Error('NIS dan Nama lengkap santri wajib diisi.');
  }

  var existing = sheetToObjects('SANTRI');
  for (var i = 0; i < existing.length; i++) {
    if (String(existing[i].nis).trim() === nis) {
      throw new Error('NIS ' + nis + ' sudah terdaftar.');
    }
  }

  var newSantri = {
    santri_id: generateID('STR'),
    nis: nis,
    nama: nama,
    jenis_kelamin: payload.jenis_kelamin === 'Perempuan' ? 'Perempuan' : 'Laki-laki',
    kelas: String(payload.kelas || '').trim(),
    kamar: String(payload.kamar || '').trim(),
    nama_wali: String(payload.nama_wali || '').trim(),
    no_whatsapp: String(payload.no_whatsapp || '').trim(),
    tanggal_masuk: toISODate(payload.tanggal_masuk),
    status: payload.status === 'Nonaktif' ? 'Nonaktif' : 'Aktif',
    created_at: new Date().toISOString(),
    tempat_lahir: String(payload.tempat_lahir || '').trim(),
    tanggal_lahir: payload.tanggal_lahir ? toISODate(payload.tanggal_lahir) : '',
    alamat: String(payload.alamat || '').trim(),
    foto_url: String(payload.foto_url || '').trim()
  };
  appendObject('SANTRI', newSantri);
  logAktivitas(user.user_id, 'TAMBAH_SANTRI', 'SANTRI', 'Menambahkan santri ' + nama + ' (' + nis + ')');
  return Object.assign({}, newSantri, { saldo_terakhir: 0, total_masuk: 0, total_keluar: 0 });
}

function updateSantri(user, payload) {
  requireRole(user, ['SUPER_ADMIN', 'ADMIN_KEUANGAN']);
  var santriId = String(payload.santri_id || '');
  if (!santriId) throw new Error('santri_id wajib disertakan.');

  var patch = {};
  ['nis', 'nama', 'jenis_kelamin', 'kelas', 'kamar', 'nama_wali', 'no_whatsapp', 'status', 'tempat_lahir', 'alamat', 'foto_url'].forEach(function (field) {
    if (payload[field] !== undefined) patch[field] = String(payload[field]).trim();
  });
  if (payload.tanggal_masuk) patch.tanggal_masuk = toISODate(payload.tanggal_masuk);
  if (payload.tanggal_lahir !== undefined) {
    patch.tanggal_lahir = payload.tanggal_lahir ? toISODate(payload.tanggal_lahir) : '';
  }

  var updated = updateObjectById('SANTRI', 'santri_id', santriId, patch);
  if (!updated) throw new Error('Santri tidak ditemukan.');
  logAktivitas(user.user_id, 'UPDATE_SANTRI', 'SANTRI', 'Memperbarui data santri ' + updated.nama + ' (' + santriId + ')');
  return getSantriById(user, santriId);
}

function deactivateSantri(user, payload) {
  requireRole(user, ['SUPER_ADMIN', 'ADMIN_KEUANGAN']);
  var santriId = String(payload.santri_id || '');
  var updated = updateObjectById('SANTRI', 'santri_id', santriId, { status: 'Nonaktif' });
  if (!updated) throw new Error('Santri tidak ditemukan.');
  logAktivitas(user.user_id, 'NONAKTIFKAN_SANTRI', 'SANTRI', 'Menonaktifkan santri ' + updated.nama);
  return getSantriById(user, santriId);
}

function deleteSantri(user, payload) {
  requireRole(user, ['SUPER_ADMIN', 'ADMIN_KEUANGAN']);
  var santriId = String(payload.santri_id || '');
  var force = payload.force === true || payload.force === 'true';
  var target = sheetToObjects('SANTRI').filter(function (s) { return s.santri_id === santriId; })[0];
  if (!target) throw new Error('Santri tidak ditemukan.');

  var txs = sheetToObjects('TRANSAKSI').filter(function (t) { return t.santri_id === santriId; });
  var reqs = sheetToObjects('PENGAJUAN_PENCAIRAN').filter(function (r) { return r.santri_id === santriId; });
  var muts = sheetToObjects('MUTASI_SALDO').filter(function (m) { return m.santri_id === santriId; });

  if (!force && (txs.length > 0 || reqs.length > 0 || muts.length > 0)) {
    throw new Error('Santri ini memiliki riwayat transaksi atau saldo. Konfirmasi penghapusan paksa untuk menghapus santri beserta seluruh saldo dan riwayat transaksinya.');
  }

  if (force) {
    deleteObjectsWhere('TRANSAKSI', function (t) { return t.santri_id === santriId; });
    deleteObjectsWhere('MUTASI_SALDO', function (m) { return m.santri_id === santriId; });
    deleteObjectsWhere('PENGAJUAN_PENCAIRAN', function (r) { return r.santri_id === santriId; });
    sheetToObjects('USERS').forEach(function (u) {
      if (u.santri_id === santriId) {
        updateObjectById('USERS', 'user_id', u.user_id, { santri_id: '', status: 'Nonaktif' });
      }
    });
  }

  var removed = deleteObjectById('SANTRI', 'santri_id', santriId);
  if (!removed) throw new Error('Santri tidak ditemukan.');
  logAktivitas(
    user.user_id,
    force ? 'HAPUS_SANTRI_PAKSA' : 'HAPUS_SANTRI',
    'SANTRI',
    'Menghapus santri ' + target.nama + ' (' + target.nis + ')' + (force ? ' beserta ' + txs.length + ' transaksi & mutasi saldonya' : '')
  );
  return { deleted: true, santri_id: santriId, force: force };
}

function cleanupNonaktifSantri(user) {
  requireRole(user, ['SUPER_ADMIN', 'ADMIN_KEUANGAN']);
  var nonaktif = sheetToObjects('SANTRI').filter(function (s) { return s.status === 'Nonaktif'; });
  if (nonaktif.length === 0) {
    return { deleted_santri: 0, deleted_transaksi: 0, deleted_mutasi: 0 };
  }
  var idMap = {};
  nonaktif.forEach(function (s) { idMap[s.santri_id] = true; });

  var delTx = deleteObjectsWhere('TRANSAKSI', function (t) { return Boolean(idMap[t.santri_id]); });
  var delMut = deleteObjectsWhere('MUTASI_SALDO', function (m) { return Boolean(idMap[m.santri_id]); });
  deleteObjectsWhere('PENGAJUAN_PENCAIRAN', function (r) { return Boolean(idMap[r.santri_id]); });
  sheetToObjects('USERS').forEach(function (u) {
    if (u.santri_id && idMap[u.santri_id]) {
      updateObjectById('USERS', 'user_id', u.user_id, { santri_id: '', status: 'Nonaktif' });
    }
  });
  var delSantri = deleteObjectsWhere('SANTRI', function (s) { return Boolean(idMap[s.santri_id]); });

  logAktivitas(
    user.user_id,
    'BERSIHKAN_SANTRI_NONAKTIF',
    'SANTRI',
    'Menghapus ' + delSantri + ' santri nonaktif beserta ' + delTx + ' transaksi dan ' + delMut + ' mutasi saldonya'
  );
  return { deleted_santri: delSantri, deleted_transaksi: delTx, deleted_mutasi: delMut };
}
