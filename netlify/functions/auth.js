/* Netlify Function: Autentikasi Akun Siswa via Google Sign-In & NeonDB */
const crypto = require('crypto');

const SESSION_TTL_MS = 180 * 24 * 60 * 60 * 1000; // 180 hari (1 semester)

function getSessionSecret() {
  const raw = process.env.SESSION_SECRET || process.env.CLOUDINARY_API_SECRET || process.env.NEON_CONN || '';
  if (!raw) throw new Error('Session secret belum tersedia.');
  return crypto.createHash('sha256').update(`fisikaku:${raw}`).digest();
}

function createSessionToken(email, picture = '') {
  const payload = Buffer.from(JSON.stringify({
    email: String(email || '').trim().toLowerCase(),
    picture: String(picture || ''),
    exp: Date.now() + SESSION_TTL_MS
  })).toString('base64url');
  const sig = crypto.createHmac('sha256', getSessionSecret()).update(payload).digest('base64url');
  return `fs1.${payload}.${sig}`;
}

function verifySessionToken(token) {
  const parts = String(token || '').split('.');
  if (parts.length !== 3 || parts[0] !== 'fs1') return null;
  const [, payload, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', getSessionSecret()).update(payload).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    throw new Error('Sesi tidak valid. Silakan masuk ulang.');
  }
  let data = {};
  try {
    data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
  } catch (e) {
    throw new Error('Sesi tidak valid. Silakan masuk ulang.');
  }
  if (!data.email || !data.exp || Date.now() > Number(data.exp)) {
    throw new Error('Sesi sudah berakhir. Silakan masuk ulang.');
  }
  return { email: String(data.email).trim().toLowerCase(), name: '', picture: String(data.picture || '') };
}

const jsonRes = (statusCode, data) => ({
  statusCode,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(data)
});

async function neonQuery(sql, params = []) {
  const endpoint = process.env.NEON_ENDPOINT;
  const conn = process.env.NEON_CONN;
  if (!endpoint || !conn) {
    throw new Error('Environment variable NEON_ENDPOINT / NEON_CONN belum diatur.');
  }
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Neon-Connection-String': conn
    },
    body: JSON.stringify({ query: sql, params })
  });
  const json = await res.json();
  if (!res.ok) {
    throw new Error(json.message || json.error || `Neon HTTP ${res.status}`);
  }
  return json.rows || [];
}

async function ensureStudentTable() {
  await neonQuery(`
    CREATE TABLE IF NOT EXISTS student_accounts (
      email TEXT PRIMARY KEY,
      kelas TEXT NOT NULL,
      nama TEXT NOT NULL,
      picture TEXT DEFAULT '',
      created_at BIGINT NOT NULL,
      UNIQUE (kelas, nama)
    );
  `);
  await neonQuery(`ALTER TABLE student_accounts ADD COLUMN IF NOT EXISTS picture TEXT DEFAULT '';`);
  await neonQuery(`ALTER TABLE student_accounts ADD COLUMN IF NOT EXISTS gdrive_refresh_token TEXT DEFAULT '';`);
}

function encryptDriveToken(plain) {
  const val = String(plain || '').trim();
  if (!val) return '';
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getSessionSecret(), iv);
  const enc = Buffer.concat([cipher.update(val, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `gd1.${iv.toString('base64url')}.${tag.toString('base64url')}.${enc.toString('base64url')}`;
}

function decryptDriveToken(stored) {
  const raw = String(stored || '').trim();
  if (!raw) return '';
  const parts = raw.split('.');
  if (parts.length !== 4 || parts[0] !== 'gd1') return '';
  try {
    const iv = Buffer.from(parts[1], 'base64url');
    const tag = Buffer.from(parts[2], 'base64url');
    const enc = Buffer.from(parts[3], 'base64url');
    const decipher = crypto.createDecipheriv('aes-256-gcm', getSessionSecret(), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(enc), decipher.final()]).toString('utf8');
  } catch (e) {
    return '';
  }
}

async function verifyGoogleToken(credential) {
  if (!credential) throw new Error('Token Google tidak ditemukan.');
  if (String(credential).startsWith('fs1.')) {
    return verifySessionToken(credential);
  }
  const res = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`);
  if (!res.ok) throw new Error('Token Google tidak valid atau sudah kedaluwarsa.');
  const info = await res.json();
  const expectedCid = process.env.GOOGLE_CLIENT_ID;
  if (expectedCid && info.aud !== expectedCid) {
    throw new Error('Token Google tidak cocok dengan aplikasi ini.');
  }
  if (info.email_verified !== 'true' && info.email_verified !== true) {
    throw new Error('Email Google belum terverifikasi.');
  }
  const email = String(info.email || '').trim().toLowerCase();
  if (!email) throw new Error('Email tidak tersedia pada akun Google.');
  return { email, name: info.name || '', picture: info.picture || '' };
}

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') {
    return jsonRes(405, { error: 'Method Not Allowed' });
  }

  let body = {};
  try {
    body = JSON.parse(event.body || '{}');
  } catch (e) {
    return jsonRes(400, { error: 'Format JSON tidak valid.' });
  }

  const action = String(body.action || '');

  try {
    if (action === 'config') {
      return jsonRes(200, { ok: true, clientId: process.env.GOOGLE_CLIENT_ID || '' });
    }

    await ensureStudentTable();

    if (action === 'verify') {
      const { email, picture } = await verifyGoogleToken(body.credential);
      const sessionToken = createSessionToken(email, picture);
      const rows = await neonQuery(
        'SELECT email, kelas, nama, picture, created_at FROM student_accounts WHERE email = $1 LIMIT 1;',
        [email]
      );
      if (rows.length) {
        if (picture && rows[0].picture !== picture) {
          await neonQuery('UPDATE student_accounts SET picture = $1 WHERE email = $2;', [picture, email]);
          rows[0].picture = picture;
        }
        return jsonRes(200, { ok: true, linked: true, email, picture, student: rows[0], sessionToken });
      }
      const claimed = await neonQuery('SELECT kelas, nama FROM student_accounts;');
      return jsonRes(200, { ok: true, linked: false, email, picture, claimed, sessionToken });
    }

    if (action === 'bind') {
      const { email, picture } = await verifyGoogleToken(body.credential);
      const sessionToken = createSessionToken(email, picture);
      const kelas = String(body.kelas || '').trim();
      const nama = String(body.nama || '').trim();
      if (!kelas || !nama) {
        return jsonRes(400, { error: 'Kelas dan nama siswa wajib dipilih.' });
      }
      const existingEmail = await neonQuery(
        'SELECT email, kelas, nama, picture FROM student_accounts WHERE email = $1 LIMIT 1;',
        [email]
      );
      if (existingEmail.length) {
        return jsonRes(200, { ok: true, linked: true, student: existingEmail[0], sessionToken });
      }
      const existingStudent = await neonQuery(
        'SELECT email FROM student_accounts WHERE LOWER(kelas) = LOWER($1) AND LOWER(nama) = LOWER($2) LIMIT 1;',
        [kelas, nama]
      );
      if (existingStudent.length) {
        return jsonRes(409, { error: 'Nama siswa ini sudah terhubung dengan akun Google lain.' });
      }
      const now = Date.now();
      await neonQuery(
        'INSERT INTO student_accounts (email, kelas, nama, picture, created_at) VALUES ($1, $2, $3, $4, $5);',
        [email, kelas, nama, picture, now]
      );
      return jsonRes(200, { ok: true, linked: true, student: { email, kelas, nama, picture, created_at: now }, sessionToken });
    }

    if (action === 'my_results') {
      const { email } = await verifyGoogleToken(body.credential);
      const acc = await neonQuery(
        'SELECT kelas, nama FROM student_accounts WHERE email = $1 LIMIT 1;',
        [email]
      );
      if (!acc.length) return jsonRes(200, { ok: true, rows: [] });
      const { kelas, nama } = acc[0];
      const rows = await neonQuery(
        `SELECT id, quiz_id, quiz_judul, kelas, nama, benar, total, skor, created_at
         FROM quiz_results
         WHERE LOWER(TRIM(kelas)) = LOWER(TRIM($1)) AND LOWER(TRIM(nama)) = LOWER(TRIM($2))
         ORDER BY created_at DESC LIMIT 200;`,
        [kelas, nama]
      );
      return jsonRes(200, { ok: true, rows });
    }

    if (action === 'check_exam') {
      const { email } = await verifyGoogleToken(body.credential);
      const quizId = String(body.quizId || '').trim();
      if (!quizId) return jsonRes(400, { error: 'Quiz ID wajib diisi.' });
      const acc = await neonQuery(
        'SELECT kelas, nama FROM student_accounts WHERE email = $1 LIMIT 1;',
        [email]
      );
      if (!acc.length) return jsonRes(200, { ok: true, attempted: false });
      const { kelas, nama } = acc[0];
      const resRows = await neonQuery(
        'SELECT id FROM quiz_results WHERE quiz_id = $1 AND LOWER(kelas) = LOWER($2) AND LOWER(nama) = LOWER($3) LIMIT 1;',
        [quizId, kelas, nama]
      );
      return jsonRes(200, { ok: true, attempted: resRows.length > 0 });
    }

    if (action === 'list') {
      const accounts = await neonQuery('SELECT email, kelas, nama, created_at FROM student_accounts ORDER BY kelas, nama;');
      return jsonRes(200, { ok: true, accounts });
    }

    if (action === 'unlink') {
      const email = String(body.email || '').trim().toLowerCase();
      const kelas = String(body.kelas || '').trim();
      const nama = String(body.nama || '').trim();
      if (email) {
        await neonQuery('DELETE FROM student_accounts WHERE email = $1;', [email]);
      } else if (kelas && nama) {
        await neonQuery('DELETE FROM student_accounts WHERE LOWER(kelas) = LOWER($1) AND LOWER(nama) = LOWER($2);', [kelas, nama]);
      } else {
        return jsonRes(400, { error: 'Parameter email atau kelas+nama diperlukan.' });
      }
      return jsonRes(200, { ok: true });
    }

    if (action === 'promote_class') {
      const fromKelas = String(body.fromKelas || '').trim();
      const toKelas = String(body.toKelas || '').trim();
      const mode = body.mode === 'replace' ? 'replace' : 'merge';
      const names = Array.isArray(body.names) ? body.names.map(n => String(n || '').trim().toLowerCase()).filter(Boolean) : null;
      if (!fromKelas || !toKelas || fromKelas.toLowerCase() === toKelas.toLowerCase()) {
        return jsonRes(400, { error: 'Kelas asal dan tujuan tidak valid.' });
      }
      if (names && !names.length) {
        return jsonRes(400, { error: 'Pilih minimal 1 siswa untuk dipindahkan.' });
      }
      if (mode === 'replace' && !names) {
        await neonQuery('DELETE FROM student_accounts WHERE LOWER(kelas) = LOWER($1);', [toKelas]);
      } else if (names) {
        await neonQuery(
          `DELETE FROM student_accounts
           WHERE LOWER(kelas) = LOWER($1)
             AND LOWER(nama) = ANY($3::text[])
             AND LOWER(nama) IN (SELECT LOWER(nama) FROM student_accounts WHERE LOWER(kelas) = LOWER($2));`,
          [fromKelas, toKelas, names]
        );
      } else {
        await neonQuery(
          `DELETE FROM student_accounts
           WHERE LOWER(kelas) = LOWER($1)
             AND LOWER(nama) IN (SELECT LOWER(nama) FROM student_accounts WHERE LOWER(kelas) = LOWER($2));`,
          [fromKelas, toKelas]
        );
      }
      if (names) {
        await neonQuery(
          'UPDATE student_accounts SET kelas = $2 WHERE LOWER(kelas) = LOWER($1) AND LOWER(nama) = ANY($3::text[]);',
          [fromKelas, toKelas, names]
        );
      } else {
        await neonQuery(
          'UPDATE student_accounts SET kelas = $2 WHERE LOWER(kelas) = LOWER($1);',
          [fromKelas, toKelas]
        );
      }
      return jsonRes(200, { ok: true });
    }

    if (action === 'drive_exchange') {
      const { email } = await verifyGoogleToken(body.credential);
      const code = String(body.code || '').trim();
      if (!code) return jsonRes(400, { error: 'Kode otorisasi Google Drive tidak ditemukan.' });
      const clientId = process.env.GOOGLE_CLIENT_ID || '';
      const clientSecret = process.env.GOOGLE_CLIENT_SECRET || '';
      if (!clientId || !clientSecret) {
        return jsonRes(500, { error: 'GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET belum dikonfigurasi di server.' });
      }
      const form = new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: 'postmessage',
        grant_type: 'authorization_code'
      });
      const tokRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: form.toString()
      });
      const tok = await tokRes.json().catch(() => ({}));
      if (!tokRes.ok || !tok.access_token) {
        return jsonRes(400, { error: tok.error_description || tok.error || 'Gagal menukar kode izin Google Drive.' });
      }
      if (tok.refresh_token) {
        const encrypted = encryptDriveToken(tok.refresh_token);
        await neonQuery(
          'UPDATE student_accounts SET gdrive_refresh_token = $1 WHERE LOWER(email) = LOWER($2);',
          [encrypted, email]
        );
      }
      return jsonRes(200, {
        ok: true,
        connected: true,
        access_token: tok.access_token,
        expires_in: Number(tok.expires_in) || 3500,
        saved_refresh_token: Boolean(tok.refresh_token)
      });
    }

    if (action === 'drive_token') {
      const { email } = await verifyGoogleToken(body.credential);
      const clientId = process.env.GOOGLE_CLIENT_ID || '';
      const clientSecret = process.env.GOOGLE_CLIENT_SECRET || '';
      if (!clientId || !clientSecret) {
        return jsonRes(200, { ok: true, connected: false, reason: 'not_configured' });
      }
      const rows = await neonQuery(
        'SELECT gdrive_refresh_token FROM student_accounts WHERE LOWER(email) = LOWER($1) LIMIT 1;',
        [email]
      );
      const stored = rows.length ? String(rows[0].gdrive_refresh_token || '') : '';
      const refreshToken = decryptDriveToken(stored);
      if (!refreshToken) {
        if (stored) {
          await neonQuery('UPDATE student_accounts SET gdrive_refresh_token = $1 WHERE LOWER(email) = LOWER($2);', ['', email]);
        }
        return jsonRes(200, { ok: true, connected: false });
      }
      const form = new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        refresh_token: refreshToken,
        grant_type: 'refresh_token'
      });
      const tokRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: form.toString()
      });
      const tok = await tokRes.json().catch(() => ({}));
      if (!tokRes.ok || !tok.access_token) {
        if (tok.error === 'invalid_grant') {
          await neonQuery('UPDATE student_accounts SET gdrive_refresh_token = $1 WHERE LOWER(email) = LOWER($2);', ['', email]);
          return jsonRes(200, { ok: true, connected: false, revoked: true });
        }
        return jsonRes(200, { ok: true, connected: false, error: tok.error_description || tok.error || 'Gagal menyegarkan token Drive.' });
      }
      return jsonRes(200, {
        ok: true,
        connected: true,
        access_token: tok.access_token,
        expires_in: Number(tok.expires_in) || 3500
      });
    }

    if (action === 'reset_class') {
      const kelas = String(body.kelas || '').trim();
      if (!kelas) return jsonRes(400, { error: 'Nama kelas diperlukan.' });
      await neonQuery('DELETE FROM student_accounts WHERE LOWER(kelas) = LOWER($1);', [kelas]);
      return jsonRes(200, { ok: true });
    }

    return jsonRes(400, { error: 'Action tidak dikenal.' });
  } catch (err) {
    return jsonRes(400, { error: err.message || 'Terjadi kesalahan autentikasi.' });
  }
};