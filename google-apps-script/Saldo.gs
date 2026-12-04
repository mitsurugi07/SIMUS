/**
 * SIMUS - Saldo & Mutasi Ledger Engine
 * Saldo Akhir = Saldo Awal + Total Pemasukan - Total Pengeluaran
 * Dihitung murni dari MUTASI_SALDO pada backend.
 */

function calculateSantriBalance(santriId) {
  var mutasi = sheetToObjects('MUTASI_SALDO').filter(function (m) {
    return m.santri_id === santriId;
  });
  var totalMasuk = 0;
  var totalKeluar = 0;
  mutasi.forEach(function (m) {
    totalMasuk += Number(m.saldo_masuk || 0);
    totalKeluar += Number(m.saldo_keluar || 0);
  });
  return {
    santri_id: santriId,
    total_masuk: totalMasuk,
    total_keluar: totalKeluar,
    saldo_akhir: totalMasuk - totalKeluar
  };
}

function appendMutasiRecord(params) {
  var current = calculateSantriBalance(params.santri_id);
  var masuk = Number(params.saldo_masuk || 0);
  var keluar = Number(params.saldo_keluar || 0);
  var nextSaldo = current.saldo_akhir + masuk - keluar;

  if (nextSaldo < 0) {
    throw new Error('Operasi ditolak: saldo santri tidak boleh menjadi negatif.');
  }

  var record = {
    mutation_id: generateID('MUT'),
    transaction_id: params.transaction_id,
    santri_id: params.santri_id,
    tanggal: params.tanggal || new Date().toISOString(),
    tipe: params.tipe,
    saldo_masuk: masuk,
    saldo_keluar: keluar,
    saldo_akhir: nextSaldo,
    keterangan: params.keterangan || ''
  };
  appendObject('MUTASI_SALDO', record);
  return record;
}

function getSaldo(user) {
  requireRole(user, ['SUPER_ADMIN', 'ADMIN_KEUANGAN', 'BENDAHARA', 'PETUGAS_KASIR', 'PENGAWAS', 'SANTRI']);
  var list = getSantri(user, {});
  var totalSaldo = list.reduce(function (acc, s) { return acc + Number(s.saldo_terakhir || 0); }, 0);
  var totalMasuk = list.reduce(function (acc, s) { return acc + Number(s.total_masuk || 0); }, 0);
  var totalKeluar = list.reduce(function (acc, s) { return acc + Number(s.total_keluar || 0); }, 0);

  return {
    summary: {
      total_saldo: totalSaldo,
      total_masuk: totalMasuk,
      total_keluar: totalKeluar,
      jumlah_santri: list.length
    },
    items: list
  };
}

function getSaldoBySantri(user, santriId) {
  requireRole(user, ['SUPER_ADMIN', 'ADMIN_KEUANGAN', 'BENDAHARA', 'PETUGAS_KASIR', 'PENGAWAS', 'SANTRI']);
  if (user.role === 'SANTRI' && user.santri_id !== santriId) {
    throw new Error('Akses ditolak: tidak dapat melihat saldo santri lain.');
  }
  var santri = getSantriById(user, santriId);
  var mutasi = getMutasiSaldo(user, { santri_id: santriId });
  return {
    santri: santri,
    balance: calculateSantriBalance(santriId),
    mutasi: mutasi
  };
}

function getMutasiSaldo(user, filters) {
  requireRole(user, ['SUPER_ADMIN', 'ADMIN_KEUANGAN', 'BENDAHARA', 'PETUGAS_KASIR', 'PENGAWAS', 'SANTRI']);
  var f = filters || {};
  var targetSantriId = user.role === 'SANTRI' ? user.santri_id : (f.santri_id || '');

  var mutasi = sheetToObjects('MUTASI_SALDO');
  var santriMap = {};
  sheetToObjects('SANTRI').forEach(function (s) {
    santriMap[s.santri_id] = s;
  });

  var filtered = mutasi.filter(function (m) {
    if (targetSantriId && m.santri_id !== targetSantriId) return false;
    if (f.tipe && m.tipe !== f.tipe) return false;
    return true;
  });

  filtered.sort(function (a, b) {
    return String(b.tanggal).localeCompare(String(a.tanggal));
  });

  return filtered.map(function (m) {
    var s = santriMap[m.santri_id] || {};
    return Object.assign({}, m, {
      nama_santri: s.nama || '-',
      nis: s.nis || '-'
    });
  });
}

function createKoreksiSaldo(user, payload) {
  requireRole(user, ['SUPER_ADMIN', 'BENDAHARA']);
  var santriId = String(payload.santri_id || '');
  var arah = String(payload.arah || 'TAMBAH'); // TAMBAH or KURANG
  var nominal = parsePositiveNumber(payload.nominal, 'Nominal koreksi');
  var alasan = String(payload.alasan || '').trim();
  if (!santriId || alasan.length < 5) {
    throw new Error('Santri dan alasan koreksi (minimal 5 karakter) wajib diisi.');
  }

  var santri = getSantriById(user, santriId);
  var current = calculateSantriBalance(santriId);
  if (arah === 'KURANG' && current.saldo_akhir < nominal) {
    throw new Error('Koreksi pengurangan melebihi saldo akhir santri saat ini.');
  }

  var txId = generateID('KOR');
  var nowIso = new Date().toISOString();
  var signedNominal = arah === 'KURANG' ? -nominal : nominal;

  var tx = {
    transaction_id: txId,
    tanggal: toISODate(payload.tanggal),
    santri_id: santriId,
    jenis_transaksi: 'KOREKSI',
    kategori: 'Koreksi Audit Saldo',
    nominal: signedNominal,
    keterangan: '[KOREKSI] ' + alasan,
    metode: 'Penyesuaian Internal',
    reference_number: payload.reference_number || txId,
    bukti_url: '',
    status: 'Selesai',
    petugas_id: user.user_id,
    created_at: nowIso,
    verified_by: user.user_id,
    verified_at: nowIso
  };
  appendObject('TRANSAKSI', tx);

  var mutasi = appendMutasiRecord({
    transaction_id: txId,
    santri_id: santriId,
    tanggal: nowIso,
    tipe: arah === 'KURANG' ? 'KOREKSI_KELUAR' : 'KOREKSI_MASUK',
    saldo_masuk: arah === 'TAMBAH' ? nominal : 0,
    saldo_keluar: arah === 'KURANG' ? nominal : 0,
    keterangan: 'Koreksi saldo (' + santri.nama + '): ' + alasan
  });

  logAktivitas(user.user_id, 'KOREKSI_SALDO', 'SALDO', 'Koreksi ' + arah + ' Rp' + nominal + ' untuk ' + santri.nama + '. Alasan: ' + alasan);
  return { transaksi: tx, mutasi: mutasi };
}
