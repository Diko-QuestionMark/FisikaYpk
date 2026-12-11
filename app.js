/* Penyimpanan & utilitas bersama (dipakai index.html dan admin.html) */
const KEY = 'fisika_media_v3';

/* Endpoint Proxy Aman via Netlify Functions (kredensial Neon disimpan di Environment Variables Netlify) */
const NEON_PROXY_URL = '/.netlify/functions/db';

/* Konfigurasi Unggah Gambar ke Cloudinary (Unsigned Upload Preset) */
const CLOUDINARY_MEDIA = {
    cloudName: 'hek1yj84',
    uploadPreset: 'fahsika_media',
    folder: 'fahsika/media',
    maxBytes: 5 * 1024 * 1024,
    isConfigured() {
        return Boolean(
            this.cloudName && !this.cloudName.startsWith('ISI_') &&
            this.uploadPreset && !this.uploadPreset.startsWith('ISI_')
        );
    },
    optimizeUrl(url, width = 1000) {
        const raw = String(url || '').trim();
        if (!raw || !raw.includes('res.cloudinary.com') || !raw.includes('/image/upload/')) return raw;
        if (/\/image\/upload\/[^/]*f_auto/.test(raw)) return raw;
        const transform = width ? `f_auto,q_auto,w_${width},c_limit` : 'f_auto,q_auto';
        return raw.replace('/image/upload/', `/image/upload/${transform}/`);
    },
    async uploadImage(file, options = {}) {
        if (!file) throw new Error('Tidak ada file gambar yang dipilih.');
        if (file.type && !file.type.startsWith('image/')) {
            throw new Error('File harus berupa gambar (JPG, PNG, WebP, dll.).');
        }
        if (file.size > this.maxBytes) {
            throw new Error('Ukuran gambar melebihi batas 5 MB.');
        }
        if (!this.isConfigured()) {
            throw new Error('Cloudinary belum diatur. Isi cloudName dan uploadPreset di app.js.');
        }
        const fd = new FormData();
        fd.append('file', file);
        fd.append('upload_preset', this.uploadPreset);
        fd.append('folder', options.folder || this.folder);

        const res = await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(this.cloudName)}/image/upload`, {
            method: 'POST',
            body: fd
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.secure_url) {
            throw new Error((data.error && data.error.message) || 'Gagal mengunggah gambar ke Cloudinary.');
        }
        return this.optimizeUrl(data.secure_url, options.width ?? 1000);
    }
};


const NeonDB = {
    status: 'connecting', // 'synced' | 'syncing' | 'offline'
    listeners: [],
    lastStateVersion: null,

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

    async checkVersions(scope = 'siswa') {
        try {
            if (scope === 'admin') {
                try {
                    const rows = await this.query(`
                        SELECT
                            COALESCE((SELECT COALESCE(EXTRACT(EPOCH FROM updated_at)::text, md5(data::text)) FROM app_state WHERE id = 'main' LIMIT 1), '') AS state_ver,
                            COALESCE((SELECT COUNT(*)::text || ':' || COALESCE(MAX(created_at)::text, '0') FROM quiz_results), '0:0') AS nilai_ver,
                            COALESCE((SELECT COUNT(*)::text || ':' || COALESCE(MAX(submitted_at)::text, '0') || ':' || COALESCE(MAX(graded_at)::text, '0') FROM tugas_submissions), '0:0:0') AS tugas_ver,
                            COALESCE((SELECT COUNT(*)::text || ':' || COALESCE(MAX(created_at)::text, '0') FROM student_accounts), '0:0') AS acc_ver;
                    `);
                    const r = (rows && rows[0]) || {};
                    return {
                        state_ver: String(r.state_ver || ''),
                        nilai_ver: String(r.nilai_ver || '0:0'),
                        tugas_ver: String(r.tugas_ver || '0:0:0'),
                        acc_ver: String(r.acc_ver || '0:0')
                    };
                } catch (adminErr) {
                    const rows = await this.query(
                        "SELECT COALESCE(EXTRACT(EPOCH FROM updated_at)::text, md5(data::text)) AS state_ver FROM app_state WHERE id = 'main' LIMIT 1;"
                    );
                    const r = (rows && rows[0]) || {};
                    return { state_ver: String(r.state_ver || ''), nilai_ver: null, tugas_ver: null, acc_ver: null };
                }
            }
            const rows = await this.query(
                "SELECT COALESCE(EXTRACT(EPOCH FROM updated_at)::text, md5(data::text)) AS state_ver FROM app_state WHERE id = 'main' LIMIT 1;"
            );
            const r = (rows && rows[0]) || {};
            return { state_ver: String(r.state_ver || '') };
        } catch (e) {
            return null;
        }
    },

    async pull() {
        this.notify('syncing');
        try {
            const rows = await this.query(
                "SELECT data, COALESCE(EXTRACT(EPOCH FROM updated_at)::text, md5(data::text)) AS state_ver FROM app_state WHERE id = 'main' LIMIT 1;"
            );
            if (rows && rows.length && rows[0].data) {
                const rawData = rows[0].data;
                const cloudData = typeof rawData === 'string' ? JSON.parse(rawData) : rawData;
                if (rows[0].state_ver !== undefined) {
                    this.lastStateVersion = String(rows[0].state_ver || '');
                }
                if (typeof Store !== 'undefined') Store._memCache = cloudData;
                try {
                    localStorage.setItem(KEY, JSON.stringify(cloudData));
                } catch (lsErr) {
                    console.warn('[Neon Cloud] localStorage quota penuh (iOS/Safari), pakai memory cache:', lsErr);
                }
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
            const rows = await this.query(`
                INSERT INTO app_state (id, data)
                VALUES ('main', $1::jsonb)
                ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated_at = NOW()
                RETURNING COALESCE(EXTRACT(EPOCH FROM updated_at)::text, md5(data::text)) AS state_ver;
            `, [JSON.stringify(d)]);
            if (rows && rows[0] && rows[0].state_ver !== undefined) {
                this.lastStateVersion = String(rows[0].state_ver || '');
            }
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

    set(session, silent = false) {
        try {
            if (session) localStorage.setItem(STUDENT_AUTH_KEY, JSON.stringify(session));
            else localStorage.removeItem(STUDENT_AUTH_KEY);
        } catch (e) {}
        if (!silent) this.notify();
    },

    logout() {
        this.set(null);
        if (typeof TugasAPI !== 'undefined' && typeof TugasAPI.clearDriveCache === 'function') {
            TugasAPI.clearDriveCache();
        }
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

    async verify(credential, { silent = false } = {}) {
        const res = await this.call({ action: 'verify', credential });
        const session = {
            credential: res.sessionToken || credential,
            email: res.email || '',
            picture: res.picture || (res.student && res.student.picture) || '',
            linked: !!res.linked,
            student: res.student || null,
            claimed: res.claimed || []
        };
        this._lastRefreshAt = Date.now();
        this.set(session, silent);
        return session;
    },

    _lastRefreshAt: 0,
    _refreshPromise: null,
    async refreshSession(force = false) {
        const cur = this.get();
        if (!cur || !cur.credential) return { changed: false, unlinked: false, session: cur };
        const now = Date.now();
        if (!force && this._lastRefreshAt && (now - this._lastRefreshAt) < 20000) {
            return { changed: false, unlinked: false, session: cur };
        }
        if (this._refreshPromise) return this._refreshPromise;

        const beforeKey = `${cur.linked ? 1 : 0}|${cur.student?.kelas || ''}|${cur.student?.nama || ''}`;
        this._refreshPromise = (async () => {
            try {
                const updated = await this.verify(cur.credential, { silent: true });
                this._lastRefreshAt = Date.now();
                const afterKey = `${updated.linked ? 1 : 0}|${updated.student?.kelas || ''}|${updated.student?.nama || ''}`;
                const changed = beforeKey !== afterKey;
                const unlinked = Boolean(cur.linked && !updated.linked);
                if (unlinked && typeof TugasAPI !== 'undefined' && typeof TugasAPI.clearDriveCache === 'function') {
                    TugasAPI.clearDriveCache();
                }
                if (changed) this.notify();
                return { changed, unlinked, session: updated };
            } catch (e) {
                const afterCur = this.get();
                const expired = Boolean(cur && !afterCur);
                return { changed: expired, unlinked: expired && Boolean(cur.linked), session: afterCur };
            } finally {
                this._refreshPromise = null;
            }
        })();
        return this._refreshPromise;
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
    if (Array.isArray(targetKelas)) {
        if (!targetKelas.length) return true;
        return targetKelas.some((item) => matchTugasKelas(kelasSiswa, item));
    }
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
    _memCache: null,
    _cloneFallback() {
        if (typeof SEED_DATA !== 'undefined') {
            try { return JSON.parse(JSON.stringify(SEED_DATA)); } catch (e) {}
        }
        return { site: { nama: 'FisikaKu', pin: 'FahrulPolman' }, materi: [], quiz: [], absen: [], daftar_kelas: [], kelas_siswa: {} };
    },
    get() {
        try {
            let d = null;
            if (this._memCache) {
                d = this._memCache;
            } else {
                const raw = localStorage.getItem(KEY);
                d = raw ? JSON.parse(raw) : this._cloneFallback();
            }
            if (!d || typeof d !== 'object') d = this._cloneFallback();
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
            const fallback = this._cloneFallback();
            fallback.materi = (fallback.materi || []).map(m => ({ ...m, topik: normalizeTopik(m.topik), gambar: m.gambar || '' }));
            fallback.quiz = (fallback.quiz || []).map(q => ({ ...q, topik: q.topik || 'Umum' }));
            return fallback;
        }
    },
    save(d) {
        if (d) d.topik_list = syncTopikGlobals(d.topik_list);
        this._memCache = d;
        try {
            localStorage.setItem(KEY, JSON.stringify(d));
        } catch (e) {
            console.warn('[Store] localStorage quota penuh, lanjut push ke cloud:', e);
        }
        NeonDB.push(d); // Otomatis kirim ke cloud database Neon PostgreSQL
    },
    reset() {
        this._memCache = null;
        try { localStorage.removeItem(KEY); } catch (e) {}
    },
    async sync(callback) {
        const cloudData = await NeonDB.pull();
        if (cloudData) {
            cloudData.topik_list = syncTopikGlobals(cloudData.topik_list);
            this._memCache = cloudData;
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
/* Akses rahasia ke panel admin via 5x klik logo sekolah */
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

/* API Pengumpulan Tugas (Google Drive Siswa ala EdLink + NeonDB, tetap kompatibel dengan arsip Cloudinary lama) */
const TUGAS_PROXY_URL = '/.netlify/functions/tugas';
const GDRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
const GDRIVE_FOLDER_NAME = 'Tugas Fisika YPK';

const TugasAPI = {
    _driveToken: null,
    _driveTokenExp: 0,
    _driveTokenEmail: '',
    _driveTokenPromise: null,
    _driveServerCheckedEmail: '',
    _driveServerPromise: null,
    _driveFolderId: null,
    _driveFolderEmail: '',
    _driveFolderPromise: null,

    clearDriveCache() {
        this._driveToken = null;
        this._driveTokenExp = 0;
        this._driveTokenEmail = '';
        this._driveTokenPromise = null;
        this._driveServerCheckedEmail = '';
        this._driveServerPromise = null;
        this._driveFolderId = null;
        this._driveFolderEmail = '';
        this._driveFolderPromise = null;
    },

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
            const isHeic = /image\/(heic|heif)/i.test((file && file.type) || '') || /\.(heic|heif)$/i.test((file && file.name) || '');
            const isImgFile = file && (String(file.type || '').startsWith('image/') || isHeic || /\.(jpe?g|png|webp)$/i.test(file.name || ''));
            if (!isImgFile) return resolve(file);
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
                        if (!blob || (!isHeic && blob.size >= file.size)) return resolve(file);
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

    hasValidDriveToken(emailHint = '') {
        const normEmail = String(emailHint || '').trim().toLowerCase();
        return Boolean(
            this._driveToken &&
            (!normEmail || this._driveTokenEmail === normEmail) &&
            Date.now() < this._driveTokenExp - 60000
        );
    },

    preloadDriveClientId() {
        if (typeof StudentAuth !== 'undefined' && !StudentAuth._clientId) {
            StudentAuth.getClientId().catch(() => {});
        }
    },

    async fetchServerDriveToken(emailHint = '', force = false) {
        const cur = typeof StudentAuth !== 'undefined' ? StudentAuth.get() : null;
        const normEmail = String(emailHint || (cur && cur.email) || '').trim().toLowerCase();
        if (!cur || !cur.credential || !normEmail) return '';
        if (this.hasValidDriveToken(normEmail)) return this._driveToken;
        if (!force && this._driveServerCheckedEmail === normEmail) return '';
        if (this._driveServerPromise) return this._driveServerPromise;

        this._driveServerPromise = (async () => {
            try {
                const res = await StudentAuth.call({ action: 'drive_token', credential: cur.credential });
                this._driveServerCheckedEmail = normEmail;
                if (res && res.connected && res.access_token) {
                    this._driveToken = res.access_token;
                    this._driveTokenEmail = normEmail;
                    this._driveTokenExp = Date.now() + (Number(res.expires_in) || 3500) * 1000;
                    return res.access_token;
                }
                return '';
            } catch (e) {
                return '';
            } finally {
                this._driveServerPromise = null;
            }
        })();
        return this._driveServerPromise;
    },

    getDriveAccessToken(emailHint = '') {
        const cur = typeof StudentAuth !== 'undefined' ? StudentAuth.get() : null;
        const normEmail = String(emailHint || (cur && cur.email) || '').trim().toLowerCase();
        if (this.hasValidDriveToken(normEmail)) {
            return Promise.resolve(this._driveToken);
        }
        if (this._driveTokenEmail && this._driveTokenEmail !== normEmail) {
            this.clearDriveCache();
        }
        if (this._driveTokenPromise) return this._driveTokenPromise;

        const openPopupSync = (clientId) => new Promise((resolve, reject) => {
            if (!clientId) {
                reject(new Error('Google Client ID belum dikonfigurasi pada server.'));
                return;
            }
            if (!cur || !cur.credential) {
                reject(new Error('Silakan masuk dengan akun Google terlebih dahulu.'));
                return;
            }
            if (typeof google === 'undefined' || !google.accounts || !google.accounts.oauth2) {
                reject(new Error('Layanan Google belum siap. Muat ulang halaman lalu coba lagi.'));
                return;
            }
            const codeClient = google.accounts.oauth2.initCodeClient({
                client_id: clientId,
                scope: GDRIVE_SCOPE,
                ux_mode: 'popup',
                hint: normEmail || undefined,
                callback: async (resp) => {
                    if (!resp || !resp.code) {
                        reject(new Error('Izin Google Drive belum disetujui. Klik Hubungkan lagi, lalu pilih Izinkan di jendela Google.'));
                        return;
                    }
                    try {
                        const ex = await StudentAuth.call({
                            action: 'drive_exchange',
                            credential: cur.credential,
                            code: resp.code
                        });
                        if (ex && ex.access_token) {
                            this._driveToken = ex.access_token;
                            this._driveTokenEmail = normEmail;
                            this._driveTokenExp = Date.now() + (Number(ex.expires_in) || 3500) * 1000;
                            this._driveServerCheckedEmail = normEmail;
                            resolve(ex.access_token);
                        } else {
                            reject(new Error('Gagal menyimpan izin Google Drive. Silakan coba lagi.'));
                        }
                    } catch (e) {
                        reject(new Error((e && e.message) || 'Gagal menghubungkan Google Drive ke server.'));
                    }
                },
                error_callback: (err) => {
                    const t = err && err.type;
                    if (t === 'popup_closed') {
                        reject(new Error('Jendela izin Google Drive ditutup. Klik tombol Hubungkan lagi, lalu pilih Izinkan.'));
                    } else if (t === 'popup_failed_to_open') {
                        reject(new Error('Jendela izin Google Drive terblokir browser. Izinkan pop-up di browser lalu coba lagi.'));
                    } else {
                        reject(new Error('Gagal meminta izin Google Drive. Silakan coba lagi.'));
                    }
                }
            });
            // Panggil sinkron agar tidak diblokir pop-up blocker browser
            codeClient.requestCode();
        });

        const cachedClientId = (typeof StudentAuth !== 'undefined' && StudentAuth._clientId) ? StudentAuth._clientId : '';
        const p = cachedClientId
            ? openPopupSync(cachedClientId)
            : (typeof StudentAuth !== 'undefined' ? StudentAuth.getClientId() : Promise.resolve('')).then(openPopupSync);

        this._driveTokenPromise = p.finally(() => {
            this._driveTokenPromise = null;
        });
        return this._driveTokenPromise;
    },

    async ensureDriveFolder(accessToken, emailHint = '') {
        const normEmail = String(emailHint || '').trim().toLowerCase();
        if (this._driveFolderId && this._driveFolderEmail === normEmail) {
            return this._driveFolderId;
        }
        if (this._driveFolderPromise) return this._driveFolderPromise;

        this._driveFolderPromise = (async () => {
            const q = `name='${GDRIVE_FOLDER_NAME.replace(/'/g, "\\'")}' and mimeType='application/vnd.google-apps.folder' and trashed=false`;
            const searchRes = await fetch(
                `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&fields=files(id,name)&pageSize=1`,
                { headers: { Authorization: `Bearer ${accessToken}` } }
            );
            if (searchRes.ok) {
                const data = await searchRes.json().catch(() => ({}));
                if (data.files && data.files.length && data.files[0].id) {
                    this._driveFolderId = data.files[0].id;
                    this._driveFolderEmail = normEmail;
                    return this._driveFolderId;
                }
            }
            const createRes = await fetch('https://www.googleapis.com/drive/v3/files?fields=id', {
                method: 'POST',
                headers: {
                    Authorization: `Bearer ${accessToken}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    name: GDRIVE_FOLDER_NAME,
                    mimeType: 'application/vnd.google-apps.folder'
                })
            });
            if (!createRes.ok) return null;
            const created = await createRes.json().catch(() => ({}));
            if (created && created.id) {
                this._driveFolderId = created.id;
                this._driveFolderEmail = normEmail;
                return this._driveFolderId;
            }
            return null;
        })().finally(() => {
            this._driveFolderPromise = null;
        });

        return this._driveFolderPromise;
    },

    async uploadFile(tugasId, rawFile, prefetchedToken = '') {
        const s = typeof StudentAuth !== 'undefined' ? StudentAuth.get() : null;
        if (!s || !s.credential) throw new Error('Silakan masuk dengan akun Google terlebih dahulu.');

        const isPdf = rawFile.type === 'application/pdf' || /\.pdf$/i.test(rawFile.name || '');
        const isImg = String(rawFile.type || '').startsWith('image/') || /\.(heic|heif|jpe?g|png|webp)$/i.test(rawFile.name || '');
        if (!isPdf && !isImg) throw new Error('Format file harus berupa foto (JPG/PNG) atau PDF.');
        if (isPdf && rawFile.size > 15 * 1024 * 1024) {
            throw new Error(`Ukuran PDF "${rawFile.name}" melebihi batas 15 MB.`);
        }

        // Ambil token Drive SEBELUM kompresi agar user gesture tidak hangus
        const accessToken = prefetchedToken || await this.getDriveAccessToken(s.email || '');
        const fileToSend = isImg ? await this.compressImage(rawFile) : rawFile;
        const folderId = await this.ensureDriveFolder(accessToken, s.email || '');

        const safeName = (fileToSend.name || rawFile.name || (isPdf ? 'tugas.pdf' : 'tugas.jpg')).slice(0, 120);
        const metadata = {
            name: safeName,
            mimeType: fileToSend.type || (isPdf ? 'application/pdf' : 'image/jpeg'),
            ...(folderId ? { parents: [folderId] } : {})
        };

        const boundary = 'fisika_ypk_' + Math.random().toString(36).slice(2);
        const bodyBlob = new Blob([
            `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n`,
            JSON.stringify(metadata),
            `\r\n--${boundary}\r\nContent-Type: ${metadata.mimeType}\r\n\r\n`,
            fileToSend,
            `\r\n--${boundary}--`
        ]);

        const upRes = await fetch(
            'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType,size',
            {
                method: 'POST',
                headers: {
                    Authorization: `Bearer ${accessToken}`,
                    'Content-Type': `multipart/related; boundary=${boundary}`
                },
                body: bodyBlob
            }
        );

        if (upRes.status === 401) {
            this.clearDriveCache();
            throw new Error('Sesi Google Drive kedaluwarsa. Klik ulangi (↻) untuk mengunggah ulang.');
        }

        const upData = await upRes.json().catch(() => ({}));
        if (!upRes.ok || !upData.id) {
            throw new Error((upData.error && upData.error.message) || 'Gagal mengunggah file ke Google Drive.');
        }

        const fileId = upData.id;

        // Buka izin baca agar guru dapat langsung memeriksa tanpa "Minta akses"
        const permRes = await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}/permissions`, {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${accessToken}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ role: 'reader', type: 'anyone' })
        });
        if (!permRes.ok) {
            throw new Error('File terunggah, tetapi gagal mengatur izin baca Google Drive. Klik ulangi (↻).');
        }

        return {
            url: isPdf
                ? `https://drive.google.com/file/d/${fileId}/preview`
                : `https://drive.google.com/thumbnail?id=${fileId}&sz=w1600`,
            viewUrl: `https://drive.google.com/file/d/${fileId}/view`,
            publicId: fileId,
            provider: 'gdrive',
            resourceType: isPdf ? 'raw' : 'image',
            format: isPdf ? 'pdf' : 'jpg',
            name: rawFile.name || safeName,
            bytes: Number(upData.size) || fileToSend.size || 0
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