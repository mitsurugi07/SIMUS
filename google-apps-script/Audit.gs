/**
 * SIMUS - Audit Trail, Activity Logs & Anomaly Detection
 * Log aktivitas bersifat append-only dan tidak dapat diubah atau dihapus.
 */

function logAktivitas(userId, aktivitas, modul, detail, ipAddress) {
  var entry = {
    log_id: generateID('LOG'),
    user_id: userId || 'SYSTEM',
    aktivitas: String(aktivitas || ''),
    modul: String(modul || ''),
    detail: typeof detail === 'string' ? detail : JSON.stringify(detail || {}),
    timestamp: new Date().toISOString(),
    ip_address: ipAddress || 'GAS-WEBAPP'
  };
  appendObject('LOG_AKTIVITAS', entry);
  return entry;
}

function getActivityLogs(user, filters) {
  requireRole(user, ['SUPER_ADMIN', 'PENGAWAS', 'BENDAHARA']);
  var logs = sheetToObjects('LOG_AKTIVITAS');
  var usersMap = {};
  sheetToObjects('USERS').forEach(function (u) {
    usersMap[u.user_id] = { full_name: u.full_name, role: u.role, username: u.username };
  });

  var f = filters || {};
  var filtered = logs.filter(function (item) {
    if (f.modul && item.modul !== f.modul) return false;
    if (f.user_id && item.user_id !== f.user_id) return false;
    if (f.search) {
      var q = String(f.search).toLowerCase();
      var hay = (item.aktivitas + ' ' + item.detail + ' ' + item.modul + ' ' + (usersMap[item.user_id] ? usersMap[item.user_id].full_name : '')).toLowerCase();
      if (hay.indexOf(q) === -1) return false;
    }
    return true;
  });

  filtered.sort(function (a, b) {
    return String(b.timestamp).localeCompare(String(a.timestamp));
  });

  return filtered.map(function (item) {
    var actor = usersMap[item.user_id] || { full_name: item.user_id, role: '-', username: '-' };
    return Object.assign({}, item, {
      actor_name: actor.full_name,
      actor_role: actor.role
    });
  });
}

function getAuditReport(user) {
  requireRole(user, ['SUPER_ADMIN', 'PENGAWAS', 'BENDAHARA']);

  var santriList = sheetToObjects('SANTRI');
  var transaksiList = sheetToObjects('TRANSAKSI');
  var mutasiList = sheetToObjects('MUTASI_SALDO');
  var logs = getActivityLogs(user, {});

  // 1. Reconcile each santri: Sum of valid transactions vs Sum of mutasi_saldo
  var rekonsiliasi = santriList.map(function (s) {
    var txMasuk = 0;
    var txKeluar = 0;
    var txKoreksi = 0;
    transaksiList.forEach(function (tx) {
      if (tx.santri_id !== s.santri_id) return;
      var nom = Number(tx.nominal || 0);
      if (tx.jenis_transaksi === 'SETORAN' && tx.status === 'Terverifikasi') {
        txMasuk += nom;
      } else if (tx.jenis_transaksi === 'PENCAIRAN' && tx.status === 'Selesai') {
        txKeluar += nom;
      } else if (tx.jenis_transaksi === 'KOREKSI' && tx.status === 'Selesai') {
        txKoreksi += nom;
      }
    });

    var mutMasuk = 0;
    var mutKeluar = 0;
    mutasiList.forEach(function (m) {
      if (m.santri_id !== s.santri_id) return;
      mutMasuk += Number(m.saldo_masuk || 0);
      mutKeluar += Number(m.saldo_keluar || 0);
    });

    var saldoBukuTransaksi = txMasuk - txKeluar + txKoreksi;
    var saldoMutasi = mutMasuk - mutKeluar;
    var selisih = saldoBukuTransaksi - saldoMutasi;

    return {
      santri_id: s.santri_id,
      nis: s.nis,
      nama: s.nama,
      saldo_buku_transaksi: saldoBukuTransaksi,
      saldo_mutasi: saldoMutasi,
      selisih: selisih,
      status_rekonsiliasi: selisih === 0 ? 'Cocok' : 'Selisih'
    };
  });

  // 2. Duplicate detection: same santri + jenis_transaksi + nominal + tanggal (non-rejected)
  var seenMap = {};
  var duplikat = [];
  transaksiList.forEach(function (tx) {
    if (tx.status === 'Ditolak') return;
    var key = [tx.santri_id, tx.jenis_transaksi, tx.nominal, toISODate(tx.tanggal)].join('|');
    if (seenMap[key]) {
      duplikat.push({
        original_id: seenMap[key].transaction_id,
        duplicate_id: tx.transaction_id,
        santri_id: tx.santri_id,
        jenis_transaksi: tx.jenis_transaksi,
        nominal: Number(tx.nominal),
        tanggal: tx.tanggal
      });
    } else {
      seenMap[key] = tx;
    }
  });

  // 3. Correction & approval histories
  var koreksiList = transaksiList.filter(function (t) { return t.jenis_transaksi === 'KOREKSI'; });
  var totalSelisihKas = rekonsiliasi.reduce(function (acc, r) { return acc + Math.abs(r.selisih); }, 0);

  return {
    rekonsiliasi: rekonsiliasi,
    total_selisih_kas: totalSelisihKas,
    duplikat_transaksi: duplikat,
    riwayat_koreksi: koreksiList,
    riwayat_persetujuan: logs.filter(function (l) {
      return l.aktivitas.indexOf('VERIFIKASI') !== -1 ||
        l.aktivitas.indexOf('SETUJUI') !== -1 ||
        l.aktivitas.indexOf('TOLAK') !== -1 ||
        l.aktivitas.indexOf('SELESAIKAN') !== -1;
    }).slice(0, 100),
    riwayat_perubahan: logs.filter(function (l) {
      return l.aktivitas.indexOf('UBAH') !== -1 || l.aktivitas.indexOf('UPDATE') !== -1 || l.aktivitas.indexOf('KOREKSI') !== -1;
    }).slice(0, 100)
  };
}
