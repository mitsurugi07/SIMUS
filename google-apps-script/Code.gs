/**
 * SIMUS - Google Apps Script REST API Router (doGet & doPost)
 */

function doGet(e) {
  try {
    var params = (e && e.parameter) ? e.parameter : {};
    var action = String(params.action || 'health');
    var token = params.token || '';

    if (action === 'health') {
      return jsonResponse(true, 'SIMUS Google Apps Script API aktif.', { status: 'ready' });
    }
    if (action === 'publicSettings') {
      var rows = sheetToObjects('PENGATURAN');
      var map = {};
      rows.forEach(function (r) { map[r.setting_key] = r.setting_value; });
      return jsonResponse(true, 'Pengaturan publik berhasil dimuat.', map);
    }

    var user = requireAuth(token);
    var data = routeAction(action, user, params, token);
    return jsonResponse(true, 'Berhasil.', data);
  } catch (err) {
    return jsonResponse(false, err.message || 'Terjadi kesalahan pada server.', null);
  }
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  var lockAcquired = false;
  try {
    var payload = parseRequestPayload(e);
    var action = String(payload.action || (e && e.parameter && e.parameter.action) || '');
    var token = String(payload.token || (e && e.parameter && e.parameter.token) || '');

    if (!action) {
      return jsonResponse(false, 'Parameter action wajib disertakan.', null);
    }

    // Mutating financial endpoints acquire ScriptLock to guarantee balance consistency
    var mutatingActions = [
      'createSantri', 'updateSantri', 'deactivateSantri', 'deleteSantri', 'cleanupNonaktifSantri',
      'createSetoran', 'verifySetoran', 'rejectSetoran', 'deleteTransaksi',
      'createPencairan', 'approvePencairan', 'rejectPencairan', 'completePencairan',
      'createKoreksiSaldo', 'resetSaldoSantri', 'resetDataKeuangan',
      'createUser', 'updateUser', 'updateOwnProfile', 'deactivateUser',
      'updatePengaturan', 'saveKategori'
    ];
    if (mutatingActions.indexOf(action) !== -1) {
      lockAcquired = lock.tryLock(15000);
      if (!lockAcquired) {
        return jsonResponse(false, 'Sistem sedang sibuk memproses transaksi lain. Silakan coba sesaat lagi.', null);
      }
    }

    if (action === 'login') {
      var loginData = handleLogin(payload);
      return jsonResponse(true, 'Login berhasil.', loginData);
    }
    if (action === 'publicSettings') {
      var rows = sheetToObjects('PENGATURAN');
      var map = {};
      rows.forEach(function (r) { map[r.setting_key] = r.setting_value; });
      return jsonResponse(true, 'Pengaturan publik berhasil dimuat.', map);
    }

    var user = requireAuth(token);
    var result = routeAction(action, user, payload, token);
    return jsonResponse(true, 'Operasi berhasil dijalankan.', result);
  } catch (err) {
    return jsonResponse(false, err.message || 'Terjadi kesalahan saat memproses permintaan.', null);
  } finally {
    if (lockAcquired) {
      lock.releaseLock();
    }
  }
}

function routeAction(action, user, payload, token) {
  switch (action) {
    // AUTH
    case 'logout': return handleLogout(user, token);
    case 'getCurrentUser': return handleGetCurrentUser(user);
    case 'changePassword': return handleChangePassword(user, payload);
    case 'updateOwnProfile': return updateOwnProfile(user, payload);

    // SANTRI
    case 'getSantri': return getSantri(user, payload);
    case 'getSantriById': return getSantriById(user, payload.santri_id);
    case 'createSantri': return createSantri(user, payload);
    case 'updateSantri': return updateSantri(user, payload);
    case 'deactivateSantri': return deactivateSantri(user, payload);
    case 'deleteSantri': return deleteSantri(user, payload);
    case 'cleanupNonaktifSantri': return cleanupNonaktifSantri(user);

    // SALDO
    case 'getSaldo': return getSaldo(user);
    case 'getSaldoBySantri': return getSaldoBySantri(user, payload.santri_id);
    case 'getMutasiSaldo': return getMutasiSaldo(user, payload);
    case 'createKoreksiSaldo': return createKoreksiSaldo(user, payload);
    case 'resetSaldoSantri': return resetSaldoSantri(user, payload);
    case 'resetDataKeuangan': return resetDataKeuangan(user, payload);

    // TRANSAKSI & SETORAN
    case 'createSetoran': return createSetoran(user, payload);
    case 'verifySetoran': return verifySetoran(user, payload);
    case 'rejectSetoran': return rejectSetoran(user, payload);
    case 'getTransaksi': return getTransaksi(user, payload);
    case 'getTransaksiById': return getTransaksiById(user, payload.transaction_id);
    case 'deleteTransaksi': return deleteTransaksi(user, payload);

    // PENCAIRAN
    case 'getPencairan': return getPencairan(user, payload);
    case 'createPencairan': return createPencairan(user, payload);
    case 'approvePencairan': return approvePencairan(user, payload);
    case 'rejectPencairan': return rejectPencairan(user, payload);
    case 'completePencairan': return completePencairan(user, payload);

    // LAPORAN & DASHBOARD
    case 'getDashboard': return getDashboard(user);
    case 'getLaporanHarian': return getLaporanHarian(user, payload);
    case 'getLaporanBulanan': return getLaporanBulanan(user, payload);
    case 'getLaporanSantri': return getLaporanSantri(user, payload);
    case 'getLaporanRekonsiliasi': return getLaporanRekonsiliasi(user);

    // PENGGUNA
    case 'getUsers': return getUsers(user);
    case 'createUser': return createUser(user, payload);
    case 'updateUser': return updateUser(user, payload);
    case 'deactivateUser': return deactivateUser(user, payload);

    // AUDIT & PENGATURAN
    case 'getActivityLogs': return getActivityLogs(user, payload);
    case 'getAuditReport': return getAuditReport(user);
    case 'getPengaturan': return getPengaturan(user);
    case 'updatePengaturan': return updatePengaturan(user, payload);
    case 'getKategori': return getKategori(user);
    case 'saveKategori': return saveKategori(user, payload);
    case 'backupDatabase':
      requireRole(user, ['SUPER_ADMIN', 'BENDAHARA']);
      logAktivitas(user.user_id, 'BACKUP_DATABASE', 'PENGATURAN', 'Mengunduh cadangan seluruh data Google Sheets');
      return backupDatabaseSnapshot();

    default:
      throw new Error('Endpoint action "' + action + '" tidak dikenali.');
  }
}
