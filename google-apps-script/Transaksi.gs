/**
 * SIMUS - Penerimaan Uang Saku (Setoran) & Riwayat Transaksi
 */

function createSetoran(user, payload) {
  requireRole(user, ['SUPER_ADMIN', 'ADMIN_KEUANGAN', 'PETUGAS_KASIR']);
  var santriId = String(payload.santri_id || '').trim();
  var nominal = parsePositiveNumber(payload.nominal, 'Nominal setoran');
  var metode = payload.metode === 'Transfer' ? 'Transfer' : 'Tunai';
  var namaPenyetor = String(payload.nama_penyetor || '').trim();
  var refNumber = String(payload.reference_number || '').trim();
  var idempotencyKey = String(payload.idempotency_key || refNumber || '').trim();

  if (!santriId || !namaPenyetor) {
    throw new Error('Santri dan nama penyetor wajib diisi.');
  }

  var santri = getSantriById(user, santriId);
  if (santri.status !== 'Aktif') {
    throw new Error('Tidak dapat mencatat setoran untuk santri berstatus Nonaktif.');
  }

  // Idempotency & duplicate reference check
  var allTx = sheetToObjects('TRANSAKSI');
  if (idempotencyKey) {
    var dup = allTx.filter(function (t) {
      return t.reference_number && t.reference_number === idempotencyKey && t.status !== 'Ditolak';
    });
    if (dup.length > 0) {
      throw new Error('Nomor referensi / transaksi "' + idempotencyKey + '" sudah pernah tercatat (proteksi transaksi ganda).');
    }
  }

  var buktiUrl = String(payload.bukti_url || '');
  if (payload.bukti_base64) {
    buktiUrl = uploadBuktiToDrive(payload.bukti_base64, payload.bukti_filename, payload.bukti_mime);
  }

  var txId = generateID('STRX');
  var nowIso = new Date().toISOString();
  var kategori = String(payload.kategori || 'Setoran Bulanan Wali');
  var ket = 'Penyetor: ' + namaPenyetor + (payload.keterangan ? ' — ' + payload.keterangan : '');

  var tx = {
    transaction_id: txId,
    tanggal: toISODate(payload.tanggal),
    santri_id: santriId,
    jenis_transaksi: 'SETORAN',
    kategori: kategori,
    nominal: nominal,
    keterangan: ket,
    metode: metode,
    reference_number: idempotencyKey || txId,
    bukti_url: buktiUrl,
    status: 'Menunggu verifikasi',
    petugas_id: user.user_id,
    created_at: nowIso,
    verified_by: '',
    verified_at: ''
  };
  appendObject('TRANSAKSI', tx);
  logAktivitas(user.user_id, 'CATAT_SETORAN', 'SETORAN', 'Input setoran ' + metode + ' Rp' + nominal + ' untuk ' + santri.nama);
  return tx;
}

function verifySetoran(user, payload) {
  requireRole(user, ['SUPER_ADMIN', 'ADMIN_KEUANGAN', 'BENDAHARA']);
  var txId = String(payload.transaction_id || '');
  var txList = sheetToObjects('TRANSAKSI');
  var tx = txList.filter(function (t) { return t.transaction_id === txId; })[0];
  if (!tx) throw new Error('Transaksi setoran tidak ditemukan.');
  if (tx.jenis_transaksi !== 'SETORAN') throw new Error('Transaksi bukan merupakan setoran.');
  if (tx.status !== 'Menunggu verifikasi') {
    throw new Error('Setoran sudah diproses sebelumnya (status: ' + tx.status + ').');
  }

  var nowIso = new Date().toISOString();
  var updated = updateObjectById('TRANSAKSI', 'transaction_id', txId, {
    status: 'Terverifikasi',
    verified_by: user.user_id,
    verified_at: nowIso
  });

  // Ensure no duplicate mutation already exists
  var existingMut = sheetToObjects('MUTASI_SALDO').filter(function (m) {
    return m.transaction_id === txId;
  });
  if (existingMut.length === 0) {
    appendMutasiRecord({
      transaction_id: txId,
      santri_id: tx.santri_id,
      tanggal: nowIso,
      tipe: 'SETORAN',
      saldo_masuk: Number(tx.nominal),
      saldo_keluar: 0,
      keterangan: 'Setoran terverifikasi (' + tx.metode + ') — ' + tx.keterangan
    });
  }

  logAktivitas(user.user_id, 'VERIFIKASI_SETORAN', 'SETORAN', 'Memverifikasi setoran ' + txId + ' sebesar Rp' + tx.nominal);
  return updated;
}

function rejectSetoran(user, payload) {
  requireRole(user, ['SUPER_ADMIN', 'ADMIN_KEUANGAN', 'BENDAHARA']);
  var txId = String(payload.transaction_id || '');
  var alasan = String(payload.alasan || 'Tidak lolos verifikasi').trim();
  var tx = sheetToObjects('TRANSAKSI').filter(function (t) { return t.transaction_id === txId; })[0];
  if (!tx) throw new Error('Transaksi tidak ditemukan.');
  if (tx.status !== 'Menunggu verifikasi') {
    throw new Error('Hanya setoran berstatus Menunggu verifikasi yang dapat ditolak.');
  }

  var nowIso = new Date().toISOString();
  var updated = updateObjectById('TRANSAKSI', 'transaction_id', txId, {
    status: 'Ditolak',
    keterangan: tx.keterangan + ' | Ditolak: ' + alasan,
    verified_by: user.user_id,
    verified_at: nowIso
  });

  logAktivitas(user.user_id, 'TOLAK_SETORAN', 'SETORAN', 'Menolak setoran ' + txId + ': ' + alasan);
  return updated;
}

function getTransaksi(user, filters) {
  requireRole(user, ['SUPER_ADMIN', 'ADMIN_KEUANGAN', 'BENDAHARA', 'PETUGAS_KASIR', 'PENGAWAS', 'SANTRI']);
  var list = sheetToObjects('TRANSAKSI');
  var santriMap = {};
  sheetToObjects('SANTRI').forEach(function (s) { santriMap[s.santri_id] = s; });
  var userMap = {};
  sheetToObjects('USERS').forEach(function (u) { userMap[u.user_id] = u; });

  if (user.role === 'SANTRI') {
    list = list.filter(function (t) { return t.santri_id === user.santri_id; });
  } else if (user.role === 'PETUGAS_KASIR') {
    list = list.filter(function (t) { return t.petugas_id === user.user_id; });
  }

  var f = filters || {};
  list = list.filter(function (t) {
    if (f.jenis_transaksi && t.jenis_transaksi !== f.jenis_transaksi) return false;
    if (f.status && t.status !== f.status) return false;
    if (f.santri_id && t.santri_id !== f.santri_id) return false;
    var isoDate = toISODate(t.tanggal);
    if (f.start_date && isoDate < toISODate(f.start_date)) return false;
    if (f.end_date && isoDate > toISODate(f.end_date)) return false;
    if (f.search) {
      var q = String(f.search).toLowerCase();
      var sName = santriMap[t.santri_id] ? santriMap[t.santri_id].nama : '';
      var hay = (t.transaction_id + ' ' + sName + ' ' + t.keterangan + ' ' + t.reference_number).toLowerCase();
      if (hay.indexOf(q) === -1) return false;
    }
    return true;
  });

  list.sort(function (a, b) {
    return String(b.created_at).localeCompare(String(a.created_at));
  });

  return list.map(function (t) {
    var s = santriMap[t.santri_id] || {};
    var p = userMap[t.petugas_id] || {};
    var v = userMap[t.verified_by] || {};
    return Object.assign({}, t, {
      nama_santri: s.nama || '-',
      nis: s.nis || '-',
      kelas: s.kelas || '-',
      petugas_nama: p.full_name || t.petugas_id || '-',
      verified_by_nama: v.full_name || t.verified_by || '-'
    });
  });
}

function getTransaksiById(user, transactionId) {
  var all = getTransaksi(user, {});
  var found = all.filter(function (t) { return t.transaction_id === transactionId; })[0];
  if (!found) throw new Error('Transaksi tidak ditemukan atau Anda tidak memiliki akses.');
  return found;
}

function deleteTransaksi(user, payload) {
  requireRole(user, ['SUPER_ADMIN', 'ADMIN_KEUANGAN', 'BENDAHARA']);
  var txId = String(payload.transaction_id || '').trim();
  if (!txId) throw new Error('transaction_id wajib disertakan.');

  var allTx = sheetToObjects('TRANSAKSI');
  var tx = allTx.filter(function (t) { return t.transaction_id === txId; })[0];
  if (!tx) throw new Error('Transaksi tidak ditemukan.');

  // Validasi mutasi tersisa agar saldo santri tidak pernah menjadi negatif
  var remainingMutasi = sheetToObjects('MUTASI_SALDO').filter(function (m) {
    return m.transaction_id !== txId && m.santri_id === tx.santri_id;
  }).sort(function (a, b) {
    return String(a.tanggal).localeCompare(String(b.tanggal));
  });
  var running = 0;
  for (var i = 0; i < remainingMutasi.length; i++) {
    running = running + Number(remainingMutasi[i].saldo_masuk || 0) - Number(remainingMutasi[i].saldo_keluar || 0);
    if (running < 0) {
      throw new Error('Tidak dapat menghapus setoran ini karena saldo santri setelah pencairan akan menjadi negatif. Hapus transaksi pencairan terkait terlebih dahulu.');
    }
  }

  deleteObjectsWhere('MUTASI_SALDO', function (m) { return m.transaction_id === txId; });
  recalculateMutasiForSantriList([tx.santri_id]);
  deleteObjectsWhere('PENGAJUAN_PENCAIRAN', function (r) { return r.transaction_id === txId; });
  deleteObjectById('TRANSAKSI', 'transaction_id', txId);

  logAktivitas(
    user.user_id,
    'HAPUS_TRANSAKSI',
    'TRANSAKSI',
    'Menghapus transaksi ' + txId + ' (' + tx.jenis_transaksi + ' Rp' + tx.nominal + ')'
  );
  return { deleted: true, transaction_id: txId };
}
