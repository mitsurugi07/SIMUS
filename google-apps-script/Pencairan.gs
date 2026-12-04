/**
 * SIMUS - Pengajuan & Pencairan Uang Saku
 * Saldo hanya berkurang saat status menjadi 'Selesai'.
 */

function getSettingValue(key, defaultVal) {
  var settings = sheetToObjects('PENGATURAN');
  var found = settings.filter(function (s) { return s.setting_key === key; })[0];
  return found ? found.setting_value : defaultVal;
}

function getPencairan(user, filters) {
  requireRole(user, ['SUPER_ADMIN', 'ADMIN_KEUANGAN', 'BENDAHARA', 'PETUGAS_KASIR', 'PENGAWAS', 'SANTRI']);
  var list = sheetToObjects('PENGAJUAN_PENCAIRAN');
  var santriMap = {};
  sheetToObjects('SANTRI').forEach(function (s) { santriMap[s.santri_id] = s; });
  var userMap = {};
  sheetToObjects('USERS').forEach(function (u) { userMap[u.user_id] = u; });

  if (user.role === 'SANTRI') {
    list = list.filter(function (r) { return r.santri_id === user.santri_id; });
  }

  var f = filters || {};
  list = list.filter(function (r) {
    if (f.status && r.status !== f.status) return false;
    if (f.santri_id && r.santri_id !== f.santri_id) return false;
    if (f.search) {
      var q = String(f.search).toLowerCase();
      var sName = santriMap[r.santri_id] ? santriMap[r.santri_id].nama : '';
      var hay = (r.request_id + ' ' + sName + ' ' + r.keperluan).toLowerCase();
      if (hay.indexOf(q) === -1) return false;
    }
    return true;
  });

  list.sort(function (a, b) {
    return String(b.tanggal_pengajuan).localeCompare(String(a.tanggal_pengajuan));
  });

  return list.map(function (r) {
    var s = santriMap[r.santri_id] || {};
    var bal = calculateSantriBalance(r.santri_id);
    return Object.assign({}, r, {
      nama_santri: s.nama || '-',
      nis: s.nis || '-',
      kelas: s.kelas || '-',
      saldo_saat_ini: bal.saldo_akhir,
      approved_by_nama: userMap[r.approved_by] ? userMap[r.approved_by].full_name : '',
      completed_by_nama: userMap[r.completed_by] ? userMap[r.completed_by].full_name : ''
    });
  });
}

function createPencairan(user, payload) {
  requireRole(user, ['SUPER_ADMIN', 'ADMIN_KEUANGAN', 'PETUGAS_KASIR', 'SANTRI']);
  var santriId = user.role === 'SANTRI' ? user.santri_id : String(payload.santri_id || '').trim();
  var nominal = parsePositiveNumber(payload.nominal, 'Nominal pencairan');
  var keperluan = String(payload.keperluan || '').trim();

  if (!santriId || !keperluan) {
    throw new Error('Santri dan keperluan pencairan wajib diisi.');
  }

  var santri = getSantriById(user, santriId);
  if (santri.status !== 'Aktif') {
    throw new Error('Santri berstatus Nonaktif tidak dapat mengajukan pencairan.');
  }

  var batasMax = Number(getSettingValue('batas_pencairan_harian', '250000'));
  if (batasMax > 0 && nominal > batasMax && user.role === 'SANTRI') {
    throw new Error('Nominal melebihi batas maksimal pengajuan santri sebesar Rp' + batasMax);
  }

  var bal = calculateSantriBalance(santriId);
  if (nominal > bal.saldo_akhir) {
    throw new Error('Saldo santri tidak mencukupi. Saldo tersedia: Rp' + bal.saldo_akhir);
  }

  // Prevent duplicate active requests with identical amount/reason on same day
  var todayIso = toISODate(new Date());
  var existing = sheetToObjects('PENGAJUAN_PENCAIRAN').filter(function (r) {
    return r.santri_id === santriId &&
      Number(r.nominal) === nominal &&
      r.keperluan === keperluan &&
      toISODate(r.tanggal_pengajuan) === todayIso &&
      (r.status === 'Menunggu persetujuan' || r.status === 'Disetujui');
  });
  if (existing.length > 0) {
    throw new Error('Pengajuan pencairan serupa masih dalam proses (proteksi pengajuan ganda).');
  }

  var req = {
    request_id: generateID('REQ'),
    santri_id: santriId,
    tanggal_pengajuan: new Date().toISOString(),
    nominal: nominal,
    keperluan: keperluan,
    status: 'Menunggu persetujuan',
    approved_by: '',
    approved_at: '',
    completed_by: '',
    completed_at: '',
    transaction_id: ''
  };
  appendObject('PENGAJUAN_PENCAIRAN', req);
  logAktivitas(user.user_id, 'AJUKAN_PENCAIRAN', 'PENCAIRAN', 'Pengajuan pencairan Rp' + nominal + ' untuk ' + santri.nama);
  return req;
}

function approvePencairan(user, payload) {
  requireRole(user, ['SUPER_ADMIN', 'ADMIN_KEUANGAN', 'BENDAHARA']);
  var requestId = String(payload.request_id || '');
  var req = sheetToObjects('PENGAJUAN_PENCAIRAN').filter(function (r) { return r.request_id === requestId; })[0];
  if (!req) throw new Error('Pengajuan pencairan tidak ditemukan.');
  if (req.status !== 'Menunggu persetujuan') {
    throw new Error('Pengajuan sudah berstatus ' + req.status + '.');
  }

  var bal = calculateSantriBalance(req.santri_id);
  if (Number(req.nominal) > bal.saldo_akhir) {
    throw new Error('Tidak dapat menyetujui: saldo santri saat ini (Rp' + bal.saldo_akhir + ') kurang dari nominal pengajuan.');
  }

  var updated = updateObjectById('PENGAJUAN_PENCAIRAN', 'request_id', requestId, {
    status: 'Disetujui',
    approved_by: user.user_id,
    approved_at: new Date().toISOString()
  });
  logAktivitas(user.user_id, 'SETUJUI_PENCAIRAN', 'PENCAIRAN', 'Menyetujui pengajuan ' + requestId + ' sebesar Rp' + req.nominal);
  return updated;
}

function rejectPencairan(user, payload) {
  requireRole(user, ['SUPER_ADMIN', 'ADMIN_KEUANGAN', 'BENDAHARA']);
  var requestId = String(payload.request_id || '');
  var alasan = String(payload.alasan || 'Pengajuan ditolak').trim();
  var req = sheetToObjects('PENGAJUAN_PENCAIRAN').filter(function (r) { return r.request_id === requestId; })[0];
  if (!req) throw new Error('Pengajuan pencairan tidak ditemukan.');
  if (req.status === 'Selesai' || req.status === 'Ditolak') {
    throw new Error('Pengajuan yang sudah selesai/ditolak tidak dapat diubah.');
  }

  var updated = updateObjectById('PENGAJUAN_PENCAIRAN', 'request_id', requestId, {
    status: 'Ditolak',
    keperluan: req.keperluan + ' | Ditolak: ' + alasan,
    approved_by: user.user_id,
    approved_at: new Date().toISOString()
  });
  logAktivitas(user.user_id, 'TOLAK_PENCAIRAN', 'PENCAIRAN', 'Menolak pengajuan ' + requestId + ': ' + alasan);
  return updated;
}

function completePencairan(user, payload) {
  requireRole(user, ['SUPER_ADMIN', 'ADMIN_KEUANGAN', 'PETUGAS_KASIR']);
  var requestId = String(payload.request_id || '');
  var req = sheetToObjects('PENGAJUAN_PENCAIRAN').filter(function (r) { return r.request_id === requestId; })[0];
  if (!req) throw new Error('Pengajuan pencairan tidak ditemukan.');
  if (req.status === 'Selesai' || req.transaction_id) {
    throw new Error('Pencairan ini sudah diselesaikan sebelumnya (proteksi transaksi ganda).');
  }
  if (req.status !== 'Disetujui') {
    throw new Error('Pencairan hanya dapat diproses kasir setelah berstatus Disetujui.');
  }

  var nominal = Number(req.nominal);
  var bal = calculateSantriBalance(req.santri_id);
  if (nominal > bal.saldo_akhir) {
    throw new Error('Pencairan ditolak: saldo santri (Rp' + bal.saldo_akhir + ') tidak mencukupi.');
  }

  var buktiUrl = String(payload.bukti_url || '');
  if (payload.bukti_base64) {
    buktiUrl = uploadBuktiToDrive(payload.bukti_base64, payload.bukti_filename, payload.bukti_mime);
  }

  var txId = generateID('PCR');
  var nowIso = new Date().toISOString();
  var tx = {
    transaction_id: txId,
    tanggal: toISODate(new Date()),
    santri_id: req.santri_id,
    jenis_transaksi: 'PENCAIRAN',
    kategori: String(payload.kategori || 'Kebutuhan Harian & Konsumsi'),
    nominal: nominal,
    keterangan: 'Pencairan [' + requestId + ']: ' + req.keperluan,
    metode: 'Tunai',
    reference_number: requestId,
    bukti_url: buktiUrl,
    status: 'Selesai',
    petugas_id: user.user_id,
    created_at: nowIso,
    verified_by: req.approved_by || user.user_id,
    verified_at: req.approved_at || nowIso
  };
  appendObject('TRANSAKSI', tx);

  appendMutasiRecord({
    transaction_id: txId,
    santri_id: req.santri_id,
    tanggal: nowIso,
    tipe: 'PENCAIRAN',
    saldo_masuk: 0,
    saldo_keluar: nominal,
    keterangan: 'Pencairan tunai (' + requestId + '): ' + req.keperluan
  });

  var updatedReq = updateObjectById('PENGAJUAN_PENCAIRAN', 'request_id', requestId, {
    status: 'Selesai',
    completed_by: user.user_id,
    completed_at: nowIso,
    transaction_id: txId
  });

  logAktivitas(user.user_id, 'SELESAIKAN_PENCAIRAN', 'PENCAIRAN', 'Menyerahkan pencairan tunai ' + requestId + ' (Rp' + nominal + ') -> ' + txId);
  return { request: updatedReq, transaksi: tx };
}
