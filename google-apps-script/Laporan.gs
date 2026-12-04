/**
 * SIMUS - Dashboard, Laporan Keuangan, Pengaturan & Kategori
 */

function getDashboard(user) {
  requireRole(user, ['SUPER_ADMIN', 'ADMIN_KEUANGAN', 'BENDAHARA', 'PETUGAS_KASIR', 'PENGAWAS', 'SANTRI']);

  var santriList = getSantri(user, {});
  var txList = getTransaksi(user, {});
  var reqList = getPencairan(user, {});

  var todayIso = toISODate(new Date());
  var thisMonth = todayIso.substring(0, 7); // YYYY-MM

  var totalSaldo = santriList.reduce(function (acc, s) { return acc + Number(s.saldo_terakhir || 0); }, 0);
  var santriAktif = santriList.filter(function (s) { return s.status === 'Aktif'; }).length;

  var pemasukanBulanIni = 0;
  var pengeluaranBulanIni = 0;
  var transaksiHariIni = 0;

  var monthlyBuckets = {};
  for (var m = 5; m >= 0; m--) {
    var dt = new Date();
    dt.setMonth(dt.getMonth() - m);
    var ym = Utilities.formatDate(dt, 'Asia/Jakarta', 'yyyy-MM');
    var label = Utilities.formatDate(dt, 'Asia/Jakarta', 'MMM yyyy');
    monthlyBuckets[ym] = { bulan: label, ym: ym, pemasukan: 0, pengeluaran: 0, jumlah_transaksi: 0 };
  }

  txList.forEach(function (tx) {
    var dIso = toISODate(tx.tanggal);
    var ym = dIso.substring(0, 7);
    var nom = Number(tx.nominal || 0);
    if (dIso === todayIso) transaksiHariIni += 1;

    if (tx.jenis_transaksi === 'SETORAN' && tx.status === 'Terverifikasi') {
      if (ym === thisMonth) pemasukanBulanIni += nom;
      if (monthlyBuckets[ym]) {
        monthlyBuckets[ym].pemasukan += nom;
        monthlyBuckets[ym].jumlah_transaksi += 1;
      }
    } else if (tx.jenis_transaksi === 'PENCAIRAN' && tx.status === 'Selesai') {
      if (ym === thisMonth) pengeluaranBulanIni += nom;
      if (monthlyBuckets[ym]) {
        monthlyBuckets[ym].pengeluaran += nom;
        monthlyBuckets[ym].jumlah_transaksi += 1;
      }
    }
  });

  var menungguPersetujuan = reqList.filter(function (r) { return r.status === 'Menunggu persetujuan'; }).length;
  var chartBulanan = Object.keys(monthlyBuckets).sort().map(function (k) { return monthlyBuckets[k]; });

  return {
    kpi: {
      total_saldo: totalSaldo,
      santri_aktif: santriAktif,
      pemasukan_bulan_ini: pemasukanBulanIni,
      pengeluaran_bulan_ini: pengeluaranBulanIni,
      transaksi_hari_ini: transaksiHariIni,
      menunggu_persetujuan: menungguPersetujuan
    },
    chart_bulanan: chartBulanan,
    transaksi_terbaru: txList.slice(0, 8),
    pengajuan_terbaru: reqList.slice(0, 6)
  };
}

function getLaporanHarian(user, filters) {
  requireRole(user, ['SUPER_ADMIN', 'ADMIN_KEUANGAN', 'BENDAHARA', 'PENGAWAS']);
  var f = filters || {};
  var targetDate = toISODate(f.tanggal || new Date());
  var txs = getTransaksi(user, { start_date: targetDate, end_date: targetDate });

  var pemasukan = txs.filter(function (t) { return t.jenis_transaksi === 'SETORAN' && t.status === 'Terverifikasi'; });
  var pengeluaran = txs.filter(function (t) { return t.jenis_transaksi === 'PENCAIRAN' && t.status === 'Selesai'; });
  var tertunda = txs.filter(function (t) { return t.status === 'Menunggu verifikasi'; });

  return {
    tanggal: targetDate,
    total_pemasukan: pemasukan.reduce(function (a, b) { return a + Number(b.nominal); }, 0),
    total_pengeluaran: pengeluaran.reduce(function (a, b) { return a + Number(b.nominal); }, 0),
    pemasukan: pemasukan,
    pengeluaran: pengeluaran,
    tertunda: tertunda,
    semua_transaksi: txs
  };
}

function getLaporanBulanan(user, filters) {
  requireRole(user, ['SUPER_ADMIN', 'ADMIN_KEUANGAN', 'BENDAHARA', 'PENGAWAS']);
  var f = filters || {};
  var bulan = String(f.bulan || Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyy-MM'));
  var tahun = String(f.tahun || bulan.substring(0, 4));
  var all = getTransaksi(user, {});

  var bulanan = all.filter(function (t) { return toISODate(t.tanggal).substring(0, 7) === bulan; });
  var tahunan = all.filter(function (t) { return toISODate(t.tanggal).substring(0, 4) === tahun; });

  var sumBy = function (arr, jenis, status) {
    return arr.filter(function (t) { return t.jenis_transaksi === jenis && t.status === status; })
      .reduce(function (a, b) { return a + Number(b.nominal); }, 0);
  };

  // Breakdown by petugas
  var petugasMap = {};
  bulanan.forEach(function (t) {
    var key = t.petugas_id || 'SYSTEM';
    if (!petugasMap[key]) {
      petugasMap[key] = { petugas_id: key, petugas_nama: t.petugas_nama || key, jumlah: 0, total_setoran: 0, total_pencairan: 0 };
    }
    petugasMap[key].jumlah += 1;
    if (t.jenis_transaksi === 'SETORAN' && t.status === 'Terverifikasi') petugasMap[key].total_setoran += Number(t.nominal);
    if (t.jenis_transaksi === 'PENCAIRAN' && t.status === 'Selesai') petugasMap[key].total_pencairan += Number(t.nominal);
  });

  return {
    bulan: bulan,
    tahun: tahun,
    ringkasan_bulanan: {
      total_pemasukan: sumBy(bulanan, 'SETORAN', 'Terverifikasi'),
      total_pengeluaran: sumBy(bulanan, 'PENCAIRAN', 'Selesai'),
      jumlah_transaksi: bulanan.length
    },
    ringkasan_tahunan: {
      total_pemasukan: sumBy(tahunan, 'SETORAN', 'Terverifikasi'),
      total_pengeluaran: sumBy(tahunan, 'PENCAIRAN', 'Selesai'),
      jumlah_transaksi: tahunan.length
    },
    transaksi_bulanan: bulanan,
    rekap_petugas: Object.keys(petugasMap).map(function (k) { return petugasMap[k]; })
  };
}

function getLaporanSantri(user, filters) {
  requireRole(user, ['SUPER_ADMIN', 'ADMIN_KEUANGAN', 'BENDAHARA', 'PENGAWAS', 'SANTRI']);
  var f = filters || {};
  var santriList = getSantri(user, f);
  var selectedDetail = null;
  if (f.santri_id) {
    selectedDetail = {
      santri: getSantriById(user, f.santri_id),
      transaksi: getTransaksi(user, { santri_id: f.santri_id }),
      mutasi: getMutasiSaldo(user, { santri_id: f.santri_id })
    };
  }
  return {
    daftar_saldo: santriList,
    detail_santri: selectedDetail
  };
}

function getLaporanRekonsiliasi(user) {
  return getAuditReport(user);
}

function getPengaturan(user) {
  // Public identity settings readable by all authenticated users
  var rows = sheetToObjects('PENGATURAN');
  var map = {};
  rows.forEach(function (r) { map[r.setting_key] = r.setting_value; });
  return { items: rows, map: map };
}

function updatePengaturan(user, payload) {
  requireRole(user, ['SUPER_ADMIN']);
  var updates = payload.settings || {};
  var nowIso = new Date().toISOString();
  Object.keys(updates).forEach(function (key) {
    var existing = sheetToObjects('PENGATURAN').filter(function (s) { return s.setting_key === key; })[0];
    if (existing) {
      updateObjectById('PENGATURAN', 'setting_key', key, {
        setting_value: String(updates[key]),
        updated_at: nowIso
      });
    } else {
      appendObject('PENGATURAN', {
        setting_key: key,
        setting_value: String(updates[key]),
        description: '',
        updated_at: nowIso
      });
    }
  });
  logAktivitas(user.user_id, 'UPDATE_PENGATURAN', 'PENGATURAN', 'Memperbarui konfigurasi aplikasi');
  return getPengaturan(user);
}

function getKategori(user) {
  return sheetToObjects('KATEGORI');
}

function saveKategori(user, payload) {
  requireRole(user, ['SUPER_ADMIN', 'ADMIN_KEUANGAN']);
  var name = String(payload.category_name || '').trim();
  var type = String(payload.transaction_type || 'PENGELUARAN');
  if (!name) throw new Error('Nama kategori wajib diisi.');
  var cat = {
    category_id: payload.category_id || generateID('KAT'),
    category_name: name,
    transaction_type: type,
    status: payload.status || 'Aktif'
  };
  if (payload.category_id) {
    updateObjectById('KATEGORI', 'category_id', payload.category_id, cat);
  } else {
    appendObject('KATEGORI', cat);
  }
  return getKategori(user);
}
