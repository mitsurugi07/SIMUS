/**
 * SIMUS - Google Apps Script Utilities
 * Cryptographic hashing, HMAC tokens, ID generation, formatting, and Drive uploads.
 */

function jsonResponse(success, message, data) {
  var payload = {
    success: Boolean(success),
    message: String(message || ''),
    data: data !== undefined ? data : null,
    timestamp: new Date().toISOString()
  };
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

function parseRequestPayload(e) {
  if (!e) return {};
  if (e.postData && e.postData.contents) {
    try {
      return JSON.parse(e.postData.contents);
    } catch (err) {
      throw new Error('Format JSON pada body permintaan tidak valid.');
    }
  }
  return e.parameter || {};
}

function generateID(prefix) {
  var p = String(prefix || 'ID').toUpperCase();
  var now = new Date();
  var ymd = Utilities.formatDate(now, 'Asia/Jakarta', 'yyyyMMdd');
  var rnd = Utilities.getUuid().replace(/-/g, '').substring(0, 6).toUpperCase();
  return p + '-' + ymd + '-' + rnd;
}

function getAppSecret() {
  var props = PropertiesService.getScriptProperties();
  var secret = props.getProperty('APP_SECRET');
  if (!secret) {
    secret = Utilities.getUuid() + '-' + Utilities.getUuid();
    props.setProperty('APP_SECRET', secret);
  }
  return secret;
}

function bytesToHex(bytes) {
  return bytes.map(function (byte) {
    var v = byte < 0 ? byte + 256 : byte;
    return ('0' + v.toString(16)).slice(-2);
  }).join('');
}

function hashPassword(password, existingSalt) {
  if (!password || String(password).length < 6) {
    throw new Error('Password minimal 6 karakter.');
  }
  var salt = existingSalt || Utilities.getUuid().replace(/-/g, '').substring(0, 16);
  var digest = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    salt + ':' + String(password),
    Utilities.Charset.UTF_8
  );
  return salt + '$' + bytesToHex(digest);
}

function verifyPassword(password, storedHash) {
  if (!password || !storedHash || String(storedHash).indexOf('$') === -1) {
    return false;
  }
  var parts = String(storedHash).split('$');
  var salt = parts[0];
  var candidate = hashPassword(String(password), salt);
  return constantTimeEquals(candidate, String(storedHash));
}

function constantTimeEquals(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) {
    return false;
  }
  var result = 0;
  for (var i = 0; i < a.length; i++) {
    result |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return result === 0;
}

function base64UrlEncode(str) {
  return Utilities.base64EncodeWebSafe(str).replace(/=+$/, '');
}

function base64UrlDecode(str) {
  var padded = str;
  while (padded.length % 4 !== 0) {
    padded += '=';
  }
  return Utilities.newBlob(Utilities.base64DecodeWebSafe(padded)).getDataAsString();
}

function createAuthToken(userRecord, ttlHours) {
  var hours = ttlHours || 12;
  var nowSec = Math.floor(Date.now() / 1000);
  var header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'SIMUS' }));
  var payloadObj = {
    jti: Utilities.getUuid(),
    user_id: userRecord.user_id,
    username: userRecord.username,
    role: userRecord.role,
    santri_id: userRecord.santri_id || '',
    iat: nowSec,
    exp: nowSec + hours * 3600
  };
  var payload = base64UrlEncode(JSON.stringify(payloadObj));
  var sigBytes = Utilities.computeHmacSha256Signature(header + '.' + payload, getAppSecret());
  var sig = Utilities.base64EncodeWebSafe(sigBytes).replace(/=+$/, '');
  return header + '.' + payload + '.' + sig;
}

function verifyAuthToken(token) {
  if (!token || typeof token !== 'string') {
    throw new Error('Sesi tidak ditemukan. Silakan login kembali.');
  }
  var parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Token autentikasi tidak valid.');
  }
  var header = parts[0];
  var payload = parts[1];
  var sig = parts[2];

  var expectedBytes = Utilities.computeHmacSha256Signature(header + '.' + payload, getAppSecret());
  var expectedSig = Utilities.base64EncodeWebSafe(expectedBytes).replace(/=+$/, '');
  if (!constantTimeEquals(sig, expectedSig)) {
    throw new Error('Tanda tangan token tidak sah.');
  }

  var decoded = JSON.parse(base64UrlDecode(payload));
  var nowSec = Math.floor(Date.now() / 1000);
  if (!decoded.exp || decoded.exp < nowSec) {
    throw new Error('Sesi telah berakhir. Silakan login kembali.');
  }

  var cache = CacheService.getScriptCache();
  if (cache.get('REVOKED_' + decoded.jti)) {
    throw new Error('Token telah dicabut. Silakan login kembali.');
  }
  return decoded;
}

function revokeAuthToken(token) {
  try {
    var decoded = verifyAuthToken(token);
    var ttl = Math.max(60, decoded.exp - Math.floor(Date.now() / 1000));
    CacheService.getScriptCache().put('REVOKED_' + decoded.jti, '1', Math.min(ttl, 21600));
  } catch (err) {
    // Ignore expired tokens on logout
  }
}

function formatDateDDMMYYYY(dateInput) {
  if (!dateInput) return '';
  var d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (isNaN(d.getTime())) return String(dateInput);
  return Utilities.formatDate(d, 'Asia/Jakarta', 'dd/MM/yyyy');
}

function toISODate(dateInput) {
  if (!dateInput) return Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyy-MM-dd');
  if (typeof dateInput === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateInput)) {
    return dateInput;
  }
  if (typeof dateInput === 'string' && /^\d{2}\/\d{2}\/\d{4}$/.test(dateInput)) {
    var p = dateInput.split('/');
    return p[2] + '-' + p[1] + '-' + p[0];
  }
  var d = new Date(dateInput);
  if (isNaN(d.getTime())) return Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyy-MM-dd');
  return Utilities.formatDate(d, 'Asia/Jakarta', 'yyyy-MM-dd');
}

function parsePositiveNumber(val, fieldName) {
  var num = Number(val);
  if (!isFinite(num) || num <= 0) {
    throw new Error((fieldName || 'Nominal') + ' harus berupa angka lebih dari 0.');
  }
  return Math.round(num);
}

function uploadBuktiToDrive(base64Data, fileName, mimeType) {
  if (!base64Data) return '';
  var props = PropertiesService.getScriptProperties();
  var folderId = props.getProperty('DRIVE_FOLDER_ID');
  var folder = folderId ? DriveApp.getFolderById(folderId) : DriveApp.getRootFolder();

  var cleanBase64 = String(base64Data).replace(/^data:[^;]+;base64,/, '');
  var decoded = Utilities.base64Decode(cleanBase64);
  var blob = Utilities.newBlob(decoded, mimeType || 'image/jpeg', fileName || ('bukti-' + Date.now() + '.jpg'));
  var file = folder.createFile(blob);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return file.getUrl();
}
