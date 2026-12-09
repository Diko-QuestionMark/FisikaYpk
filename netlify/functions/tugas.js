/* Netlify Function: Pengumpulan Tugas Siswa (Google Drive & Arsip Cloudinary) + NeonDB */
const crypto = require('crypto');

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

async function ensureTugasTable() {
  await neonQuery(`
    CREATE TABLE IF NOT EXISTS tugas_submissions (
      id TEXT PRIMARY KEY,
      tugas_id TEXT NOT NULL,
      email TEXT NOT NULL,
      kelas TEXT NOT NULL,
      nama TEXT NOT NULL,
      files JSONB NOT NULL DEFAULT '[]'::jsonb,
      catatan_siswa TEXT DEFAULT '',
      nilai INTEGER,
      catatan_guru TEXT DEFAULT '',
      submitted_at BIGINT NOT NULL,
      graded_at BIGINT
    );
  `);
}

function getSessionSecret() {
  const raw = process.env.SESSION_SECRET || process.env.CLOUDINARY_API_SECRET || process.env.NEON_CONN || '';
  if (!raw) throw new Error('Session secret belum tersedia.');
  return crypto.createHash('sha256').update(`fisikaku:${raw}`).digest();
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
  return { email: String(data.email).trim().toLowerCase(), picture: String(data.picture || '') };
}

async function verifyGoogleToken(credential) {
  if (!credential) throw new Error('Token Google tidak ditemukan.');
  if (String(credential).startsWith('fs1.')) {
    return verifySessionToken(credential);
  }
  const res = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`);
  if (!res.ok) throw new Error('Sesi Google tidak valid atau sudah kedaluwarsa. Silakan masuk ulang.');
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

function signCloudinaryParams(params, apiSecret) {
  const sorted = Object.keys(params)
    .filter((k) => params[k] !== undefined && params[k] !== null && params[k] !== '')
    .sort()
    .map((k) => `${k}=${params[k]}`)
    .join('&');
  return crypto.createHash('sha1').update(sorted + apiSecret).digest('hex');
}

function isCloudinaryFile(file) {
  if (!file || !file.publicId) return false;
  if (file.provider === 'gdrive') return false;
  if (file.provider === 'cloudinary') return true;
  return String(file.url || '').includes('cloudinary.com');
}

async function deleteCloudinaryAsset(file) {
  if (!isCloudinaryFile(file)) return;
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;
  if (!cloudName || !apiKey || !apiSecret) return;

  const resourceType = file.resourceType === 'raw' ? 'raw' : 'image';
  const timestamp = Math.floor(Date.now() / 1000);
  const signature = signCloudinaryParams({ public_id: file.publicId, timestamp }, apiSecret);

  const body = new URLSearchParams({
    public_id: file.publicId,
    api_key: apiKey,
    timestamp: String(timestamp),
    signature
  });

  try {
    await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/${resourceType}/destroy`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString()
    });
  } catch (e) {}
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
    await ensureTugasTable();

    // Dipertahankan untuk kompatibilitas mundur jika ada klien lama yang masih tersimpan di cache
    if (action === 'sign_upload') {
      await verifyGoogleToken(body.credential);
      const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
      const apiKey = process.env.CLOUDINARY_API_KEY;
      const apiSecret = process.env.CLOUDINARY_API_SECRET;
      if (!cloudName || !apiKey || !apiSecret) {
        return jsonRes(500, { error: 'Cloudinary belum dikonfigurasi pada server ini.' });
      }
      const tugasId = String(body.tugasId || 'umum').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48) || 'umum';
      const timestamp = Math.floor(Date.now() / 1000);
      const folder = `fahsika_tugas/${tugasId}`;
      const signature = signCloudinaryParams({ folder, timestamp }, apiSecret);
      return jsonRes(200, { ok: true, cloudName, apiKey, timestamp, folder, signature });
    }

    if (action === 'submit') {
      const { email } = await verifyGoogleToken(body.credential);
      const tugasId = String(body.tugasId || '').trim();
      if (!tugasId) return jsonRes(400, { error: 'ID tugas tidak valid.' });

      const accRows = await neonQuery(
        'SELECT email, kelas, nama FROM student_accounts WHERE email = $1 LIMIT 1;',
        [email]
      );
      if (!accRows.length) {
        return jsonRes(403, { error: 'Akun Google belum tertaut dengan data kelas & nama siswa.' });
      }
      const { kelas, nama } = accRows[0];

      const rawFiles = Array.isArray(body.files) ? body.files : [];
      const files = rawFiles
        .filter((f) => f && f.url)
        .slice(0, 10)
        .map((f) => {
          const urlStr = String(f.url);
          const provider = f.provider === 'gdrive' || urlStr.includes('drive.google.com')
            ? 'gdrive'
            : 'cloudinary';
          return {
            url: urlStr,
            viewUrl: String(f.viewUrl || ''),
            publicId: String(f.publicId || ''),
            provider,
            resourceType: String(f.resourceType || 'image'),
            format: String(f.format || ''),
            name: String(f.name || 'Lampiran'),
            bytes: Number(f.bytes || 0)
          };
        });
      if (!files.length) {
        return jsonRes(400, { error: 'Minimal 1 file foto atau PDF harus diunggah.' });
      }

      const catatanSiswa = String(body.catatanSiswa || '').trim().slice(0, 500);
      const id = `${tugasId}__${email}`;
      const now = Date.now();

      const prevRows = await neonQuery('SELECT files, nilai FROM tugas_submissions WHERE id = $1 LIMIT 1;', [id]);
      if (prevRows.length && prevRows[0].nilai !== null && prevRows[0].nilai !== undefined) {
        return jsonRes(403, { error: 'Tugas sudah dinilai guru dan tidak dapat diubah lagi.' });
      }
      const prevFiles = (prevRows.length && Array.isArray(prevRows[0].files)) ? prevRows[0].files : [];
      const newIds = new Set(files.map((f) => f.publicId).filter(Boolean));
      const removedFiles = prevFiles.filter((f) => isCloudinaryFile(f) && !newIds.has(f.publicId));

      await neonQuery(
        `INSERT INTO tugas_submissions (id, tugas_id, email, kelas, nama, files, catatan_siswa, submitted_at)
         VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8)
         ON CONFLICT (id) DO UPDATE SET
           kelas = EXCLUDED.kelas,
           nama = EXCLUDED.nama,
           files = EXCLUDED.files,
           catatan_siswa = EXCLUDED.catatan_siswa,
           submitted_at = EXCLUDED.submitted_at;`,
        [id, tugasId, email, kelas, nama, JSON.stringify(files), catatanSiswa, now]
      );

      await Promise.all(removedFiles.map((f) => deleteCloudinaryAsset(f)));

      const saved = await neonQuery('SELECT * FROM tugas_submissions WHERE id = $1 LIMIT 1;', [id]);
      return jsonRes(200, { ok: true, submission: saved[0] || null });
    }

    if (action === 'my_submissions') {
      const { email } = await verifyGoogleToken(body.credential);
      const rows = await neonQuery(
        'SELECT * FROM tugas_submissions WHERE email = $1 ORDER BY submitted_at DESC;',
        [email]
      );
      return jsonRes(200, { ok: true, submissions: rows });
    }

    if (action === 'list_submissions') {
      const tugasId = String(body.tugasId || '').trim();
      const rows = tugasId
        ? await neonQuery('SELECT * FROM tugas_submissions WHERE tugas_id = $1 ORDER BY submitted_at DESC;', [tugasId])
        : await neonQuery('SELECT * FROM tugas_submissions ORDER BY submitted_at DESC;');
      return jsonRes(200, { ok: true, submissions: rows });
    }

    if (action === 'grade') {
      const id = String(body.id || '').trim();
      if (!id) return jsonRes(400, { error: 'ID pengumpulan tidak valid.' });
      const rawNilai = body.nilai;
      const nilai = (rawNilai === '' || rawNilai === null || rawNilai === undefined)
        ? null
        : Math.max(0, Math.min(100, Math.round(Number(rawNilai))));
      if (nilai !== null && Number.isNaN(nilai)) {
        return jsonRes(400, { error: 'Nilai harus berupa angka 0–100.' });
      }
      const catatanGuru = String(body.catatanGuru || '').trim().slice(0, 800);
      const now = nilai !== null || catatanGuru ? Date.now() : null;

      await neonQuery(
        'UPDATE tugas_submissions SET nilai = $1, catatan_guru = $2, graded_at = $3 WHERE id = $4;',
        [nilai, catatanGuru, now, id]
      );
      const rows = await neonQuery('SELECT * FROM tugas_submissions WHERE id = $1 LIMIT 1;', [id]);
      return jsonRes(200, { ok: true, submission: rows[0] || null });
    }

    if (action === 'delete_submission') {
      const id = String(body.id || '').trim();
      if (!id) return jsonRes(400, { error: 'ID pengumpulan tidak valid.' });
      const prevRows = await neonQuery('SELECT files FROM tugas_submissions WHERE id = $1 LIMIT 1;', [id]);
      const prevFiles = (prevRows.length && Array.isArray(prevRows[0].files)) ? prevRows[0].files : [];
      await Promise.all(prevFiles.map((f) => deleteCloudinaryAsset(f)));
      await neonQuery('DELETE FROM tugas_submissions WHERE id = $1;', [id]);
      return jsonRes(200, { ok: true });
    }

    return jsonRes(400, { error: 'Action tidak dikenal.' });
  } catch (e) {
    return jsonRes(400, { error: e.message || 'Terjadi kesalahan server.' });
  }
};