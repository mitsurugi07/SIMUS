/**
 * SIMUS - Authentication, Token Verification & RBAC User Management
 */

var VALID_ROLES = [
  'SUPER_ADMIN',
  'ADMIN_KEUANGAN',
  'BENDAHARA',
  'PETUGAS_KASIR',
  'PENGAWAS',
  'SANTRI'
];

function sanitizeFotoUrl(raw) {
  var val = String(raw || '').trim();
  if (!val) return '';
  if (/^(javascript|vbscript):/i.test(val)) return '';
  if (/^data:/i.test(val)) {
    if (!/^data:image\/(png|jpe?g|webp|gif);base64,/i.test(val)) return '';
    if (val.length > 48000) {
      throw new Error('Ukuran foto terlalu besar untuk sel Google Sheets. Gunakan foto yang lebih kecil atau link eksternal.');
    }
    return val;
  }
  if (/^https?:\/\//i.test(val) || val.charAt(0) === '/') {
    return val;
  }
  return '';
}

function sanitizeUser(u) {
  if (!u) return null;
  return {
    user_id: String(u.user_id || '').trim(),
    username: String(u.username || '').trim(),
    full_name: String(u.full_name || '').trim(),
    role: String(u.role || '').trim().toUpperCase(),
    santri_id: String(u.santri_id || '').trim(),
    foto_url: sanitizeFotoUrl(u.foto_url),
    status: String(u.status || '').trim(),
    created_at: u.created_at,
    last_login: u.last_login || ''
  };
}

function requireAuth(token) {
  var decoded = verifyAuthToken(token);
  var users = sheetToObjects('USERS');
  var user = null;
  for (var i = 0; i < users.length; i++) {
    if (String(users[i].user_id).trim() === String(decoded.user_id).trim()) {
      user = users[i];
      break;
    }
  }
  if (!user) {
    throw new Error('Akun pengguna tidak ditemukan.');
  }
  if (String(user.status || '').trim() !== 'Aktif') {
    throw new Error('Akun pengguna sedang dinonaktifkan.');
  }
  return sanitizeUser(user);
}

function requireRole(user, allowedRoles) {
  if (!user) {
    throw new Error('Sesi pengguna tidak ditemukan. Jalankan hanya fungsi setupDatabase() secara manual di editor Apps Script; fungsi lainnya otomatis dipanggil oleh aplikasi web SIMUS.');
  }
  var normalizedRole = String(user.role || '').trim().toUpperCase();
  if (allowedRoles.indexOf(normalizedRole) === -1) {
    throw new Error('Akses ditolak: Anda tidak memiliki hak akses untuk tindakan ini.');
  }
}

function handleLogin(payload) {
  var username = String(payload.username || '').trim().toLowerCase();
  var password = String(payload.password || '');
  if (!username || !password) {
    throw new Error('Username dan password wajib diisi.');
  }

  var users = sheetToObjects('USERS');
  var found = null;
  for (var i = 0; i < users.length; i++) {
    if (String(users[i].username).trim().toLowerCase() === username) {
      found = users[i];
      break;
    }
  }
  if (!found || !verifyPassword(password, found.password_hash)) {
    throw new Error('Username atau password tidak valid.');
  }
  if (found.status !== 'Aktif') {
    throw new Error('Akun Anda tidak aktif. Hubungi Super Admin.');
  }

  var nowIso = new Date().toISOString();
  updateObjectById('USERS', 'user_id', found.user_id, { last_login: nowIso });
  found.last_login = nowIso;

  var token = createAuthToken(found, 12);
  logAktivitas(found.user_id, 'LOGIN', 'AUTH', 'Login berhasil sebagai ' + found.role);

  return {
    token: token,
    user: sanitizeUser(found)
  };
}

function handleLogout(user, token) {
  revokeAuthToken(token);
  logAktivitas(user.user_id, 'LOGOUT', 'AUTH', 'Pengguna keluar dari sistem');
  return { logged_out: true };
}

function handleGetCurrentUser(user) {
  return user;
}

function handleChangePassword(user, payload) {
  var oldPass = String(payload.old_password || '');
  var newPass = String(payload.new_password || '');
  if (!oldPass || newPass.length < 6) {
    throw new Error('Password lama wajib diisi dan password baru minimal 6 karakter.');
  }
  var users = sheetToObjects('USERS');
  var fullRecord = users.filter(function (u) { return u.user_id === user.user_id; })[0];
  if (!fullRecord || !verifyPassword(oldPass, fullRecord.password_hash)) {
    throw new Error('Password lama tidak sesuai.');
  }

  updateObjectById('USERS', 'user_id', user.user_id, {
    password_hash: hashPassword(newPass)
  });
  logAktivitas(user.user_id, 'UBAH_PASSWORD', 'AUTH', 'Pengguna mengubah password akun');
  return { updated: true };
}

function getUsers(user) {
  requireRole(user, ['SUPER_ADMIN']);
  return sheetToObjects('USERS').map(sanitizeUser);
}

function createUser(user, payload) {
  requireRole(user, ['SUPER_ADMIN']);
  var username = String(payload.username || '').trim().toLowerCase();
  var fullName = String(payload.full_name || '').trim();
  var role = String(payload.role || '').trim();
  var password = String(payload.password || '');
  var santriId = String(payload.santri_id || '').trim();

  if (!username || !fullName || VALID_ROLES.indexOf(role) === -1) {
    throw new Error('Data pengguna tidak lengkap atau role tidak valid.');
  }
  if (role === 'SANTRI' && !santriId) {
    throw new Error('Akun dengan role SANTRI wajib terhubung ke ID Santri.');
  }

  var existing = sheetToObjects('USERS');
  for (var i = 0; i < existing.length; i++) {
    if (String(existing[i].username).toLowerCase() === username) {
      throw new Error('Username "' + username + '" sudah digunakan.');
    }
  }

  var newUser = {
    user_id: generateID('USR'),
    username: username,
    password_hash: hashPassword(password),
    full_name: fullName,
    role: role,
    santri_id: role === 'SANTRI' ? santriId : '',
    status: 'Aktif',
    created_at: new Date().toISOString(),
    last_login: '',
    foto_url: sanitizeFotoUrl(payload.foto_url)
  };
  appendObject('USERS', newUser);
  logAktivitas(user.user_id, 'TAMBAH_USER', 'PENGGUNA', 'Membuat akun ' + username + ' (' + role + ')');
  return sanitizeUser(newUser);
}

function updateUser(user, payload) {
  requireRole(user, ['SUPER_ADMIN']);
  var targetId = String(payload.user_id || '');
  if (!targetId) throw new Error('user_id wajib disertakan.');

  var patch = {};
  if (payload.full_name) patch.full_name = String(payload.full_name).trim();
  if (payload.role && VALID_ROLES.indexOf(payload.role) !== -1) patch.role = payload.role;
  if (payload.santri_id !== undefined) patch.santri_id = String(payload.santri_id || '');
  if (payload.status && (payload.status === 'Aktif' || payload.status === 'Nonaktif')) patch.status = payload.status;
  if (payload.foto_url !== undefined) patch.foto_url = sanitizeFotoUrl(payload.foto_url);
  if (payload.password && String(payload.password).length >= 6) {
    patch.password_hash = hashPassword(String(payload.password));
  }

  var updated = updateObjectById('USERS', 'user_id', targetId, patch);
  if (!updated) throw new Error('Pengguna tidak ditemukan.');
  logAktivitas(user.user_id, 'UBAH_USER', 'PENGGUNA', 'Memperbarui akun ' + updated.username);
  return sanitizeUser(updated);
}

function updateOwnProfile(user, payload) {
  requireRole(user, VALID_ROLES);
  var patch = {};
  if (payload.full_name !== undefined) {
    var trimmedName = String(payload.full_name || '').trim();
    if (trimmedName.length < 2) {
      throw new Error('Nama lengkap minimal 2 karakter.');
    }
    patch.full_name = trimmedName;
  }
  if (payload.foto_url !== undefined) {
    patch.foto_url = sanitizeFotoUrl(payload.foto_url);
  }
  var updated = updateObjectById('USERS', 'user_id', user.user_id, patch);
  if (!updated) throw new Error('Akun pengguna tidak ditemukan.');
  logAktivitas(user.user_id, 'UBAH_PROFIL', 'AUTH', 'Memperbarui profil dan foto akun');
  return sanitizeUser(updated);
}

function deactivateUser(user, payload) {
  requireRole(user, ['SUPER_ADMIN']);
  var targetId = String(payload.user_id || '');
  if (targetId === user.user_id) {
    throw new Error('Tidak dapat menonaktifkan akun yang sedang digunakan.');
  }
  var updated = updateObjectById('USERS', 'user_id', targetId, { status: 'Nonaktif' });
  if (!updated) throw new Error('Pengguna tidak ditemukan.');
  logAktivitas(user.user_id, 'NONAKTIFKAN_USER', 'PENGGUNA', 'Menonaktifkan akun ' + updated.username);
  return sanitizeUser(updated);
}
