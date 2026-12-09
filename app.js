/* Penyimpanan & utilitas bersama (dipakai index.html dan admin.html) */
const KEY = 'fisika_media_v3';

/* Endpoint Proxy Aman via Netlify Functions (kredensial Neon disimpan di Environment Variables Netlify) */
const NEON_PROXY_URL = '/.netlify/functions/db';

const NeonDB = {
    status: 'connecting', // 'synced' | 'syncing' | 'offline'
    listeners: [],

    onStatusChange(fn) {
        if (typeof fn === 'function') this.listeners.push(fn);
    },

    notify(s) {
        this.status = s;
        this.listeners.forEach(fn => fn(s));
        this.updateBadge();
    },

    updateBadge() {
        const badges = document.querySelectorAll('.neon-cloud-badge');
        badges.forEach(b => {
            if (this.status === 'offline') {
                b.innerHTML = '<span class="neon-dot red"></span> Mode Offline';
                b.className = 'neon-cloud-badge offline';
                b.style.display = 'inline-flex';
                b.title = 'Offline (data tetap tersimpan di perangkat ini)';
            } else {
                b.innerHTML = '';
                b.className = 'neon-cloud-badge ' + this.status;
                b.style.display = 'none';
            }
        });
    },

    async query(sql, params = []) {
        const res = await fetch(NEON_PROXY_URL, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ query: sql, params })
        });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const json = await res.json();
        return json.rows || [];
    },

    async pull() {
        this.notify('syncing');
        try {
            const rows = await this.query("SELECT data FROM app_state WHERE id = 'main' LIMIT 1;");
            if (rows && rows.length && rows[0].data) {
                const rawData = rows[0].data;
                const cloudData = typeof rawData === 'string' ? JSON.parse(rawData) : rawData;
                localStorage.setItem(KEY, JSON.stringify(cloudData));
                this.notify('synced');
                return cloudData;
            }
            this.notify('synced');
            return null;
        } catch (e) {
            console.warn('[Neon Cloud] Pull failed, fallback to local storage:', e);
            this.notify('offline');
            return null;
        }
    },

    async push(d) {
        this.notify('syncing');
        try {
            await this.query(`
                INSERT INTO app_state (id, data)
                VALUES ('main', $1::jsonb)
                ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated_at = NOW();
            `, [JSON.stringify(d)]);
            this.notify('synced');
        } catch (e) {
            console.warn('[Neon Cloud] Push failed, data kept in local storage:', e);
            this.notify('offline');
        }
    }
};


/* Penyimpanan Nilai Kuis (Tabel Terpisah quiz_results di NeonDB — Aman Submit Bersamaan) */
const NILAI_KEY = 'fisika_nilai_v1';

const NilaiDB = {
    _ready: false,

    async ensureTable() {
        if (this._ready) return;
        await NeonDB.query(`
            CREATE TABLE IF NOT EXISTS quiz_results (
                id TEXT PRIMARY KEY,
                quiz_id TEXT NOT NULL,
                quiz_judul TEXT NOT NULL,
                kelas TEXT NOT NULL,
                nama TEXT NOT NULL,
                benar INT NOT NULL,
                total INT NOT NULL,
                skor INT NOT NULL,
                tab_switches INT DEFAULT 0,
                created_at BIGINT NOT NULL
            );
        `);
        await NeonDB.query(`ALTER TABLE quiz_results ADD COLUMN IF NOT EXISTS tab_switches INT DEFAULT 0;`);
        this._ready = true;
    },

    getLocal() {
        try { return JSON.parse(localStorage.getItem(NILAI_KEY)) || []; }
        catch (e) { return []; }
    },

    saveLocal(list) {
        try { localStorage.setItem(NILAI_KEY, JSON.stringify(list)); } catch (e) {}
    },

    async submit(rec) {
        const item = {
            id: Store.uid('n'),
            quiz_id: String(rec.quiz_id || ''),
            quiz_judul: String(rec.quiz_judul || ''),
            kelas: String(rec.kelas || ''),
            nama: String(rec.nama || '').trim(),
            benar: Number(rec.benar) || 0,
            total: Number(rec.total) || 0,
            skor: Number(rec.skor) || 0,
            tab_switches: Number(rec.tab_switches) || 0,
            created_at: Date.now()
        };
        const local = this.getLocal();
        local.unshift(item);
        this.saveLocal(local);
        try {
            await this.ensureTable();
            await NeonDB.query(
                `INSERT INTO quiz_results (id, quiz_id, quiz_judul, kelas, nama, benar, total, skor, tab_switches, created_at)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10);`,
                [item.id, item.quiz_id, item.quiz_judul, item.kelas, item.nama, item.benar, item.total, item.skor, item.tab_switches, item.created_at]
            );
            return { ok: true, synced: true, item };
        } catch (e) {
            console.warn('[NilaiDB] Insert cloud gagal, tersimpan lokal:', e);
            return { ok: true, synced: false, item };
        }
    },

    async list() {
        try {
            await this.ensureTable();
            const rows = await NeonDB.query(
                `SELECT id, quiz_id, quiz_judul, kelas, nama, benar, total, skor, COALESCE(tab_switches, 0) AS tab_switches, created_at
                 FROM quiz_results ORDER BY created_at DESC LIMIT 1000;`
            );
            const normalized = (rows || []).map(r => ({
                ...r,
                benar: Number(r.benar) || 0,
                total: Number(r.total) || 0,
                skor: Number(r.skor) || 0,
                tab_switches: Number(r.tab_switches) || 0,
                created_at: Number(r.created_at) || 0
            }));
            this.saveLocal(normalized);
            return normalized;
        } catch (e) {
            console.warn('[NilaiDB] Fetch cloud gagal, tampilkan lokal:', e);
            return this.getLocal();
        }
    },

    async remove(id) {
        const local = this.getLocal().filter(x => x.id !== id);
        this.saveLocal(local);
        try {
            await this.ensureTable();
            await NeonDB.query(`DELETE FROM quiz_results WHERE id = $1;`, [id]);
            return true;
        } catch (e) {
            console.warn('[NilaiDB] Delete cloud gagal:', e);
            return false;
        }
    },

    async removeByStudent(quizId, kelas, nama) {
        const norm = v => String(v || '').trim().toLowerCase();
        const local = this.getLocal().filter(x =>
            !(x.quiz_id === quizId && norm(x.kelas) === norm(kelas) && norm(x.nama) === norm(nama))
        );
        this.saveLocal(local);
        try {
            await this.ensureTable();
            await NeonDB.query(
                `DELETE FROM quiz_results WHERE quiz_id = $1 AND LOWER(TRIM(kelas)) = LOWER(TRIM($2)) AND LOWER(TRIM(nama)) = LOWER(TRIM($3));`,
                [quizId, String(kelas || ''), String(nama || '')]
            );
            return true;
        } catch (e) {
            console.warn('[NilaiDB] Delete student cloud gagal:', e);
            return false;
        }
    }
};

/* Autentikasi Akun Siswa via Google Sign-In & Netlify Function */
const AUTH_PROXY_URL = '/.netlify/functions/auth';
const STUDENT_AUTH_KEY = 'fisika_student_auth_v1';

function isStudentTokenExpired(token) {
    try {
        const str = String(token || '');
        const parts = str.split('.');
        if (parts.length !== 3) return false;
        const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
        const pad = b64.length % 4 ? '='.repeat(4 - (b64.length % 4)) : '';
        const data = JSON.parse(atob(b64 + pad));
        if (!data || !data.exp) return false;
        const expMs = str.startsWith('fs1.') ? Number(data.exp) : Number(data.exp) * 1000;
        return Date.now() > expMs;
    } catch (e) {
        return false;
    }
}

const StudentAuth = {
    _clientId: null,
    _listeners: [],

    onChange(fn) {
        if (typeof fn === 'function') this._listeners.push(fn);
    },

    notify() {
        const cur = this.get();
        this._listeners.forEach(fn => { try { fn(cur); } catch (e) {} });
    },

    get() {
        try {
            const s = JSON.parse(localStorage.getItem(STUDENT_AUTH_KEY)) || null;
            if (s && s.credential && isStudentTokenExpired(s.credential)) {
                localStorage.removeItem(STUDENT_AUTH_KEY);
                return null;
            }
            return s;
        }
        catch (e) { return null; }
    },

    set(session) {
        try {
            if (session) localStorage.setItem(STUDENT_AUTH_KEY, JSON.stringify(session));
            else localStorage.removeItem(STUDENT_AUTH_KEY);
        } catch (e) {}
        this.notify();
    },

    logout() {
        this.set(null);
        if (typeof google !== 'undefined' && google.accounts && google.accounts.id) {
            try { google.accounts.id.disableAutoSelect(); } catch (e) {}
        }
    },

    isLinked() {
        const s = this.get();
        return !!(s && s.linked && s.student && s.student.kelas && s.student.nama);
    },

    getStudent() {
        const s = this.get();
        return (s && s.linked && s.student) ? s.student : null;
    },

    async call(payload) {
        const res = await fetch(AUTH_PROXY_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload || {})
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
            if (res.status === 401 && typeof StudentAuth !== 'undefined') StudentAuth.set(null);
            throw new Error(data.error || ('HTTP ' + res.status));
        }
        return data;
    },

    async getClientId() {
        if (this._clientId !== null) return this._clientId;
        try {
            const res = await this.call({ action: 'config' });
            this._clientId = res.clientId || '';
        } catch (e) {
            this._clientId = '';
        }
        return this._clientId;
    },

    async verify(credential) {
        const res = await this.call({ action: 'verify', credential });
        const session = {
            credential: res.sessionToken || credential,
            email: res.email || '',
            picture: res.picture || (res.student && res.student.picture) || '',
            linked: !!res.linked,
            student: res.student || null,
            claimed: res.claimed || []
        };
        this.set(session);
        return session;
    },

    async bind(kelas, nama) {
        const cur = this.get();
        if (!cur || !cur.credential) throw new Error('Sesi Google belum ada, silakan masuk ulang.');
        const res = await this.call({ action: 'bind', credential: cur.credential, kelas, nama });
        const session = {
            credential: res.sessionToken || cur.credential,
            email: cur.email,
            picture: (res.student && res.student.picture) || cur.picture || '',
            linked: true,
            student: res.student,
            claimed: []
        };
        this.set(session);
        return session;
    },

    async getMyResults() {
        const cur = this.get();
        if (!cur || !cur.credential) return [];
        try {
            const res = await this.call({ action: 'my_results', credential: cur.credential });
            return (res.rows || []).map(r => ({
                ...r,
                benar: Number(r.benar) || 0,
                total: Number(r.total) || 0,
                skor: Number(r.skor) || 0,
                created_at: Number(r.created_at) || 0
            }));
        } catch (e) {
            const st = this.getStudent();
            if (!st || typeof NilaiDB === 'undefined') return [];
            return NilaiDB.getLocal().filter(r =>
                String(r.kelas || '').trim().toLowerCase() === String(st.kelas || '').trim().toLowerCase() &&
                String(r.nama || '').trim().toLowerCase() === String(st.nama || '').trim().toLowerCase()
            );
        }
    },

    async checkExamAttempt(quizId) {
        const cur = this.get();
        if (!cur || !cur.credential) return false;
        try {
            const res = await this.call({ action: 'check_exam', credential: cur.credential, quizId });
            return !!res.attempted;
        } catch (e) {
            return false;
        }
    },

    async listAccounts() {
        const res = await this.call({ action: 'list' });
        return res.accounts || [];
    },

    async unlinkAccount(params) {
        await this.call({ action: 'unlink', ...params });
        return true;
    },

    async promoteClass(fromKelas, toKelas, mode = 'merge', names = null) {
        await this.call({ action: 'promote_class', fromKelas, toKelas, mode, names });
        return true;
    },

    async resetClass(kelas) {
        await this.call({ action: 'reset_class', kelas });
        return true;
    }
};

/* Konfigurasi & Helper Topik Materi + Kuis (Dinamis via Admin) */
const DEFAULT_TOPIK_LIST = [
    { id: 'pengukuran', label: 'Hakikat Fisika & Pengukuran' },
    { id: 'energi', label: 'Sumber Energi' },
    { id: 'pemanasan', label: 'Pemanasan Global' },
    { id: 'umum', label: 'Umum' }
];

const TOPIK_LIST = DEFAULT_TOPIK_LIST.map(x => ({ ...x }));
const TOPIK_MAP = {};
const TOPIK = [];

function slugifyTopik(label) {
    return String(label || '')
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '') || ('topik-' + Date.now().toString(36));
}

function sanitizeTopikList(list) {
    const src = Array.isArray(list) && list.length ? list : DEFAULT_TOPIK_LIST;
    const seen = new Set();
    const out = [];
    src.forEach(item => {
        const label = String(typeof item === 'string' ? item : (item && item.label) || '').trim();
        if (!label) return;
        const id = String(typeof item === 'object' && item && item.id ? item.id : slugifyTopik(label)).toLowerCase().trim();
        if (!id || seen.has(id)) return;
        seen.add(id);
        out.push({ id, label });
    });
    if (!seen.has('umum')) out.push({ id: 'umum', label: 'Umum' });
    return out;
}

function syncTopikGlobals(list) {
    const clean = sanitizeTopikList(list);
    TOPIK_LIST.length = 0;
    clean.forEach(x => TOPIK_LIST.push(x));
    Object.keys(TOPIK_MAP).forEach(k => delete TOPIK_MAP[k]);
    TOPIK.length = 0;
    clean.forEach(x => {
        TOPIK_MAP[x.id] = x.label;
        TOPIK.push(x.label);
    });
    return clean;
}

syncTopikGlobals(DEFAULT_TOPIK_LIST);

const KELAS_LEVEL_LIST = [
    { id: 'semua', label: 'Semua Kelas' },
    { id: 'X', label: 'Kelas X' },
    { id: 'XI', label: 'Kelas XI' },
    { id: 'XII', label: 'Kelas XII' }
];

function normalizeKelasLevel(v) {
    const s = String(v || '').trim().toUpperCase();
    if (s === 'X' || s === '10' || s === 'KELAS X') return 'X';
    if (s === 'XI' || s === '11' || s === 'KELAS XI') return 'XI';
    if (s === 'XII' || s === '12' || s === 'KELAS XII') return 'XII';
    return 'semua';
}

function formatKelasLevelLabel(v) {
    const k = normalizeKelasLevel(v);
    if (k === 'X') return 'Kelas X';
    if (k === 'XI') return 'Kelas XI';
    if (k === 'XII') return 'Kelas XII';
    return 'Semua Kelas';
}

function matchKelasFilter(itemKelas, selectedFilter) {
    const f = normalizeKelasLevel(selectedFilter);
    if (f === 'semua') return true;
    const ik = normalizeKelasLevel(itemKelas);
    return ik === 'semua' || ik === f;
}

function matchTugasKelas(kelasSiswa, targetKelas) {
    const t = String(targetKelas || '').trim();
    if (!t || /^semua$/i.test(t)) return true;
    const clean = (s) => String(s || '').trim().replace(/^kelas\s+/i, '').trim();
    const cs = clean(kelasSiswa);
    const ct = clean(t);
    if (/^(X|XI|XII)$/i.test(ct)) {
        const m = cs.match(/^(XII|XI|X)(?:\b|[\s\-_])/i);
        return m ? m[1].toUpperCase() === ct.toUpperCase() : false;
    }
    return cs.toLowerCase() === ct.toLowerCase();
}

const DEFAULT_IMAGES = {
    pengukuran: 'img/default-pengukuran.svg',
    energi: 'img/default-energi.svg',
    pemanasan: 'img/default-pemanasan.svg',
    umum: 'img/default-umum.svg'
};

function normalizeTopik(t) {
    if (!t) return 'umum';
    const s = String(t).toLowerCase().trim();
    const exact = TOPIK_LIST.find(x => x.id === s || x.label.toLowerCase() === s);
    if (exact) return exact.id;
    if (s === 'pengukuran' || s.includes('pengukuran') || s.includes('hakikat')) return 'pengukuran';
    if (s === 'energi' || s.includes('energi')) return 'energi';
    if (s === 'pemanasan' || s.includes('global') || s.includes('pemanasan')) return 'pemanasan';
    return 'umum';
}

function getMateriArt(m) {
    const topik = normalizeTopik(m && m.topik);
    const hasCustom = Boolean(m && m.gambar && String(m.gambar).trim());
    return {
        topik,
        src: hasCustom ? String(m.gambar).trim() : (DEFAULT_IMAGES[topik] || DEFAULT_IMAGES.umum),
        isDefault: !hasCustom
    };
}

const Store = {
    get() {
        try {
            const raw = localStorage.getItem(KEY);
            const fallback = (typeof SEED_DATA !== 'undefined') ? structuredClone(SEED_DATA) : { site: { nama: 'FisikaKu', pin: 'FahrulPolman' }, materi: [], quiz: [], absen: [], daftar_kelas: [], kelas_siswa: {} };
            const d = JSON.parse(raw) || fallback;
            d.site = d.site || {};
            d.site.pin = d.site.pin || 'FahrulPolman';
            d.topik_list = syncTopikGlobals(d.topik_list);
            d.materi = (d.materi || []).map(m => ({ ...m, topik: normalizeTopik(m.topik), kelas: normalizeKelasLevel(m.kelas), gambar: m.gambar || '' }));
            d.quiz = (d.quiz || []).map(q => ({ ...q, topik: q.topik || 'Umum', kelas: normalizeKelasLevel(q.kelas) }));
            d.absen = d.absen || [];
            d.daftar_kelas = Array.isArray(d.daftar_kelas) ? d.daftar_kelas : [];
            d.kelas_siswa = d.kelas_siswa || {};
            d.kelas_pertemuan = d.kelas_pertemuan || {};
            return d;
        } catch (e) {
            const fallback = (typeof SEED_DATA !== 'undefined') ? structuredClone(SEED_DATA) : { site: { nama: 'FisikaKu', pin: 'FahrulPolman' }, materi: [], quiz: [], absen: [], daftar_kelas: [], kelas_siswa: {} };
            fallback.materi = (fallback.materi || []).map(m => ({ ...m, topik: normalizeTopik(m.topik), gambar: m.gambar || '' }));
            fallback.quiz = (fallback.quiz || []).map(q => ({ ...q, topik: q.topik || 'Umum' }));
            return fallback;
        }
    },
    save(d) {
        if (d) d.topik_list = syncTopikGlobals(d.topik_list);
        localStorage.setItem(KEY, JSON.stringify(d));
        NeonDB.push(d); // Otomatis kirim ke cloud database Neon PostgreSQL
    },
    reset() {
        localStorage.removeItem(KEY);
    },
    async sync(callback) {
        const cloudData = await NeonDB.pull();
        if (cloudData) {
            cloudData.topik_list = syncTopikGlobals(cloudData.topik_list);
        }
        if (typeof callback === 'function') callback(cloudData || null);
    },
    uid(p) { return p + Date.now().toString(36); }
};
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function fmtTanggal(str) {
    if (!str) return '';
    try {
        const parts = String(str).split('-');
        if (parts.length === 3) {
            const d = new Date(+parts[0], +parts[1] - 1, +parts[2]);
            if (!isNaN(d.getTime())) {
                return d.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
            }
        }
        const d = new Date(str);
        if (!isNaN(d.getTime())) {
            return d.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
        }
    } catch (e) { }
    return str;
}
/* Format materi: mendukung HTML langsung (Quill editor) dan fallback format lama ("## Judul", ``` rumus ```) */
function fmt(t) {
    if (!t) return '';
    let str = String(t).trim();
    // Otomatis normalisasi URL YouTube di dalam iframe (misal watch?v= diubah jadi embed/ resmi)
    str = str.replace(/<iframe\b([^>]*?)src=["'](?:https?:)?\/\/(?:www\.)?(?:youtube\.com\/(?:watch\?v=|embed\/|v\/|shorts\/)|youtu\.be\/)([\w-]{11})[^"']*["']([^>]*?)>/gi, (match, before, vid, after) => {
        let attrs = `${before} ${after}`;
        if (!/allowfullscreen/i.test(attrs)) attrs += ' allowfullscreen';
        if (!/referrerpolicy/i.test(attrs)) attrs += ' referrerpolicy="strict-origin-when-cross-origin"';
        if (!/allow=/i.test(attrs)) attrs += ' allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"';
        return `<iframe src="https://www.youtube.com/embed/${vid}" ${attrs.replace(/\s+/g, ' ').trim()}>`;
    });
    if (/<[a-z][\s\S]*>/i.test(str)) {
        return str;
    }
    return str.split(/```/).map((b, i) => i % 2 ? `<pre>${esc(b.trim())}</pre>` : b.split(/\n\s*\n/).map(p => { p = p.trim(); if (!p) return ''; return p.split('\n').map(l => l.startsWith('## ') ? `<h3>${esc(l.slice(3))}</h3>` : `<p>${esc(l)}</p>`).join('') }).join('')).join('');
}
/* Render teks biasa yang mengandung rumus $...$, $$...$$, \(...\), \[...\] via KaTeX */
function hasMathExpr(t) {
    return /(\$\$[^$\n]+?\$\$|\\\[[^\n]+?\\\]|\\\([^\n]+?\\\)|\$[^$\n]+?\$)/.test(String(t || ''));
}
function renderMathText(t) {
    if (t === null || t === undefined) return '';
    const str = String(t);
    const re = /(\$\$[^$\n]+?\$\$|\\\[[^\n]+?\\\]|\\\([^\n]+?\\\)|\$[^$\n]+?\$)/g;
    let out = '';
    let last = 0;
    let m;
    while ((m = re.exec(str)) !== null) {
        if (m.index > last) out += esc(str.slice(last, m.index));
        const tok = m[0];
        let tex = '';
        let displayMode = false;
        if (tok.startsWith('$$') && tok.endsWith('$$')) {
            tex = tok.slice(2, -2).trim();
            displayMode = true;
        } else if (tok.startsWith('\\[') && tok.endsWith('\\]')) {
            tex = tok.slice(2, -2).trim();
            displayMode = true;
        } else if (tok.startsWith('\\(') && tok.endsWith('\\)')) {
            tex = tok.slice(2, -2).trim();
        } else {
            tex = tok.slice(1, -1).trim();
        }
        if (tex && window.katex) {
            try {
                out += window.katex.renderToString(tex, { throwOnError: false, displayMode });
            } catch (e) {
                out += esc(tok);
            }
        } else {
            out += esc(tok);
        }
        last = re.lastIndex;
    }
    if (last < str.length) out += esc(str.slice(last));
    return out;
}
/* Cuplikan/ringkasan otomatis dari teks isi materi */
function cuplikan(html, len = 120) {
    if (!html) return '';
    try {
        const doc = new DOMParser().parseFromString(String(html), 'text/html');
        // Utamakan paragraf pertama agar ringkasan langsung berisi penjelasan materi (tanpa menabrak judul sub-bab)
        const pElements = Array.from(doc.body.querySelectorAll('p'));
        let chosenText = '';
        for (const p of pElements) {
            const t = (p.textContent || '').trim();
            if (t.length > 10) {
                chosenText = t;
                break;
            }
        }
        let text = (chosenText || doc.body.textContent || '').trim().replace(/\s+/g, ' ');
        // Bersihkan angka urutan atau nomor di awal ringkasan (misal "1. ", "1) ", "2. ")
        text = text.replace(/^\s*\d+[\.\)]\s*/, '');
        if (!text) return 'Pelajari materi selengkapnya →';
        return text.length > len ? text.slice(0, len) + '…' : text;
    } catch (e) {
        let clean = String(html).replace(/<[^>]*>/g, '').trim().replace(/\s+/g, ' ');
        clean = clean.replace(/^\s*\d+[\.\)]\s*/, '');
        return clean.length > len ? clean.slice(0, len) + '…' : (clean || 'Pelajari materi selengkapnya →');
    }
}
function hitungWaktuBaca(htmlOrText, wpm = 120) {
    if (!htmlOrText) return '1 menit baca';
    const text = (new DOMParser().parseFromString(String(htmlOrText), 'text/html').body.textContent || '').trim();
    const words = text ? text.split(/\s+/).filter(Boolean).length : 0;
    const menit = Math.max(1, Math.ceil(words / wpm));
    return `${menit} menit baca`;
}

function yt(u) {
    const m = String(u || '').match(/(?:v=|youtu\.be\/|embed\/|shorts\/)([\w-]{11})/i);
    return m ? `<iframe class="video" src="https://www.youtube.com/embed/${m[1]}" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>` : '';
}
const TIPE = { native: 'Kuis di website', link: 'Link eksternal' };

/* Header & footer sama di semua halaman agar tampilan konsisten */
function shell(active, nav = []) {
    const d = Store.get().site;
    const homeHref = (nav.find(n => n[2] === 'home') && nav.find(n => n[2] === 'home')[1]) || '#home';
    document.body.insertAdjacentHTML('afterbegin', `<header class="top"><div class="wrap"><a class="brand" href="${homeHref}"><img class="logo" src="aset/YPKLOGO.png" alt="Logo ${esc(d.nama)}"><span>${esc(d.nama)}</span></a>${nav.length ? `<nav>${nav.map(n => `<a href="${n[1]}" class="${n[2] === active ? 'on active' : ''}">${n[0]}</a>`).join('')}</nav>` : ''}</div></header>`);
    document.title = d.nama;
}
function footer() {
    const d = Store.get().site;
    document.body.insertAdjacentHTML('beforeend', `<footer><div class="wrap" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px"><span>© ${new Date().getFullYear()} ${esc(d.footer)}</span><span class="neon-cloud-badge" style="display:none"></span></div></footer>`);
    NeonDB.updateBadge();
}
/* Akses rahasia ke panel admin via triple-click logo sekolah */
let _lc = 0, _lt;
document.addEventListener('click', (e) => {
    const t = e.target;
    if (t && (t.classList.contains('logo') || (t.closest && t.closest('.brand .logo')))) {
        _lc++;
        clearTimeout(_lt);
        if (_lc >= 5) {
            _lc = 0;
            location.href = 'admin.html';
        } else {
            _lt = setTimeout(() => { _lc = 0; }, 500);
        }
    }
});

/* API Pengumpulan Tugas (Cloudinary Signed Upload + NeonDB) */
const TUGAS_PROXY_URL = '/.netlify/functions/tugas';

const TugasAPI = {
    async call(payload) {
        const res = await fetch(TUGAS_PROXY_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload || {})
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
            if (res.status === 401 && typeof StudentAuth !== 'undefined') StudentAuth.set(null);
            throw new Error(data.error || ('HTTP ' + res.status));
        }
        return data;
    },

    compressImage(file, maxWidth = 1600, quality = 0.82) {
        return new Promise((resolve) => {
            if (!file || !String(file.type || '').startsWith('image/')) return resolve(file);
            const url = URL.createObjectURL(file);
            const img = new Image();
            img.onload = () => {
                try {
                    let w = img.naturalWidth || img.width;
                    let h = img.naturalHeight || img.height;
                    if (w > maxWidth) {
                        h = Math.round((h * maxWidth) / w);
                        w = maxWidth;
                    }
                    const canvas = document.createElement('canvas');
                    canvas.width = w;
                    canvas.height = h;
                    const ctx = canvas.getContext('2d');
                    ctx.drawImage(img, 0, 0, w, h);
                    canvas.toBlob((blob) => {
                        URL.revokeObjectURL(url);
                        if (!blob || blob.size >= file.size) return resolve(file);
                        const baseName = (file.name || 'foto').replace(/\.[^.]+$/, '');
                        resolve(new File([blob], `${baseName}.jpg`, { type: 'image/jpeg' }));
                    }, 'image/jpeg', quality);
                } catch (e) {
                    URL.revokeObjectURL(url);
                    resolve(file);
                }
            };
            img.onerror = () => {
                URL.revokeObjectURL(url);
                resolve(file);
            };
            img.src = url;
        });
    },

    async uploadFile(tugasId, rawFile) {
        const s = typeof StudentAuth !== 'undefined' ? StudentAuth.get() : null;
        if (!s || !s.credential) throw new Error('Silakan masuk dengan akun Google terlebih dahulu.');

        const isPdf = rawFile.type === 'application/pdf' || /\.pdf$/i.test(rawFile.name || '');
        const isImg = String(rawFile.type || '').startsWith('image/');
        if (!isPdf && !isImg) throw new Error('Format file harus berupa foto (JPG/PNG) atau PDF.');
        if (isPdf && rawFile.size > 9 * 1024 * 1024) {
            throw new Error(`Ukuran PDF "${rawFile.name}" melebihi batas 9 MB.`);
        }

        const fileToSend = isImg ? await this.compressImage(rawFile) : rawFile;
        const sig = await this.call({ action: 'sign_upload', credential: s.credential, tugasId });

        const fd = new FormData();
        fd.append('file', fileToSend);
        fd.append('api_key', sig.apiKey);
        fd.append('timestamp', String(sig.timestamp));
        fd.append('folder', sig.folder);
        fd.append('signature', sig.signature);

        const upRes = await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(sig.cloudName)}/auto/upload`, {
            method: 'POST',
            body: fd
        });
        const upData = await upRes.json().catch(() => ({}));
        if (!upRes.ok || !upData.secure_url) {
            throw new Error((upData.error && upData.error.message) || 'Gagal mengunggah file ke Cloudinary.');
        }
        return {
            url: upData.secure_url,
            publicId: upData.public_id || '',
            resourceType: upData.resource_type || (isPdf ? 'raw' : 'image'),
            format: upData.format || (isPdf ? 'pdf' : 'jpg'),
            name: rawFile.name || 'Lampiran',
            bytes: upData.bytes || fileToSend.size || 0
        };
    },

    async submit(tugasId, files, catatanSiswa = '') {
        const s = typeof StudentAuth !== 'undefined' ? StudentAuth.get() : null;
        if (!s || !s.credential) throw new Error('Silakan masuk dengan akun Google terlebih dahulu.');
        return this.call({ action: 'submit', credential: s.credential, tugasId, files, catatanSiswa });
    },

    async mySubmissions() {
        const s = typeof StudentAuth !== 'undefined' ? StudentAuth.get() : null;
        if (!s || !s.credential) return [];
        const res = await this.call({ action: 'my_submissions', credential: s.credential });
        return res.submissions || [];
    },

    async listSubmissions(tugasId = '') {
        const res = await this.call({ action: 'list_submissions', tugasId });
        return res.submissions || [];
    },

    async grade(id, nilai, catatanGuru = '') {
        return this.call({ action: 'grade', id, nilai, catatanGuru });
    },

    async deleteSubmission(id) {
        return this.call({ action: 'delete_submission', id });
    }
};