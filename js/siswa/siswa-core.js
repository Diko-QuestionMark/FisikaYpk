/* ==========================================================
    siswa-core.js — Router & Render Halaman Siswa
    Bergantung pada: app.js (Store, NeonDB, esc, fmt, cuplikan, yt, TIPE, TOPIK, TOPIK_LIST, TOPIK_MAP, normalizeTopik, getMateriArt, shell, footer)
    ========================================================== */

    const ICON_SEARCH_SISWA = `<svg class="crud-search-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>`;

    /* -------------------------
    STATE GLOBAL
    ------------------------- */
    let D;        // data aplikasi (dari Store / Neon)
    let isCloudSyncing = true;
    let run;      // state kuis yang sedang berjalan
    let navStack = []; // riwayat halaman untuk tombol ← Kembali yang akurat
    let qMateri = '', fTopikMateri = 'Semua', fKelasMateri = 'semua', fJenisMateri = 'semua';
    let qQuiz = '', fTopikQuiz = 'Semua', fKelasQuiz = 'semua';

    function setKelasSiswaFilter(val, target) {
        const norm = typeof normalizeKelasLevel === 'function' ? normalizeKelasLevel(val) : 'semua';
        if (target === 'materi') {
            fKelasMateri = norm;
            updateMateriList();
        } else {
            fKelasQuiz = norm;
            updateQuizList();
        }
    }

    /* -------------------------
    NAVIGASI & ROUTER HASH
    ------------------------- */
    function setNav(k) {
        document.querySelectorAll('nav a').forEach(a => {
            const isMatch = a.getAttribute('href') === '#' + k;
            a.classList.toggle('on', isMatch);
            a.classList.toggle('active', isMatch);
        });
    }

    function setExamFocus(on) {
        document.body.classList.toggle('exam-focus', !!on);
        const hdr = document.querySelector('header.top');
        if (hdr) hdr.style.display = on ? 'none' : '';
    }

    function route() {
        clearQuizTimer();
        closeExamWarnModal();
        closeExamNavModal();
        run = null;
        setExamFocus(false);
        D = Store.get();
        const currentHash = location.hash || '#home';
        const [k = 'home', id] = currentHash.slice(1).split('/');
        const page = k || 'home';

        if (!id) {
            navStack = [currentHash];
        } else if (navStack.length >= 2 && navStack[navStack.length - 2] === currentHash) {
            navStack.pop();
        } else if (navStack[navStack.length - 1] !== currentHash) {
            navStack.push(currentHash);
        }

        if (typeof stopSimLoop === 'function') stopSimLoop();
        document.body.classList.toggle('hide-bottom-nav', Boolean(id) || page === 'simulasi');
        setNav(page === 'simulasi' ? 'materi' : page);
        scrollTo(0, 0);
        ({ home, materi, quiz, tugas, simulasi, profil }[page] || home)(id);
        if (!isCloudSyncing && typeof SiswaAutoSync !== 'undefined' && page !== 'simulasi') {
            SiswaAutoSync.check('nav', page, id);
        }
    }

    function goBack() {
        if (navStack.length >= 2) {
            navStack.pop();
            location.hash = navStack[navStack.length - 1];
            return;
        }
        const [k = 'home'] = (location.hash || '#home').slice(1).split('/');
        location.hash = (k === 'materi' || k === 'simulasi') ? '#materi' : (k === 'quiz' ? '#quiz' : (k === 'tugas' ? '#tugas' : '#home'));
    }

    /* -------------------------
    UTILITAS RENDER
    ------------------------- */
    function wrapMain() {
        const m = document.querySelector('main');
        m.style.padding = '';
        m.style.background = '';
        m.innerHTML = '<div class="wrap" id="app"></div>';
        return document.getElementById('app');
    }

    function getExternalQuizVisual(link) {
        const u = String(link || "").toLowerCase();
        if (u.includes("docs.google.com/forms") || u.includes("forms.gle")) {
            return {
                label: "Google Forms",
                bg: "#f3e8ff",
                color: "#7c3aed",
                svg: `<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><circle cx="8.5" cy="12.5" r="0.8" fill="currentColor"/><line x1="11" y1="12.5" x2="16" y2="12.5"/><circle cx="8.5" cy="16" r="0.8" fill="currentColor"/><line x1="11" y1="16" x2="16" y2="16"/></svg>`
            };
        }
        if (u.includes("quizizz.com") || u.includes("wayground.com")) {
            return {
                label: "Quizizz",
                bg: "#fae8ff",
                color: "#8854c0",
                svg: `<svg width="21" height="21" viewBox="0 0 24 24" fill="none"><rect x="3" y="3" width="18" height="18" rx="5" fill="currentColor" opacity="0.14"/><text x="12" y="16.5" text-anchor="middle" font-size="14" font-weight="800" fill="currentColor" font-family="Plus Jakarta Sans, system-ui, sans-serif">Q</text></svg>`
            };
        }
        if (u.includes("kahoot.it") || u.includes("kahoot.com")) {
            return {
                label: "Kahoot!",
                bg: "#ede9fe",
                color: "#46178f",
                svg: `<svg width="21" height="21" viewBox="0 0 24 24" fill="none"><rect x="3" y="3" width="18" height="18" rx="5" fill="currentColor" opacity="0.14"/><text x="12" y="16.5" text-anchor="middle" font-size="13.5" font-weight="800" fill="currentColor" font-family="Plus Jakarta Sans, system-ui, sans-serif">K!</text></svg>`
            };
        }
        return {
            label: "Eksternal",
            bg: "#f1f5f9",
            color: "#475569",
            svg: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>`
        };
    }

    function getQuizTopicIcon(topik) {
        const raw = String(topik || '').toLowerCase().trim();
        let key = typeof normalizeTopik === 'function' ? normalizeTopik(raw) : 'umum';
        if (key === 'umum' && raw.includes('energi')) key = 'energi';

        const map = {
            pengukuran: {
                bg: '#e4f1ff',
                color: '#0284c7',
                svg: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M21.3 15.3a2.4 2.4 0 0 1 0 3.4l-2.6 2.6a2.4 2.4 0 0 1-3.4 0L2.7 8.7a2.41 2.41 0 0 1 0-3.4l2.6-2.6a2.41 2.41 0 0 1 3.4 0Z"/><path d="m14.5 12.5 2-2"/><path d="m11.5 9.5 2-2"/><path d="m8.5 6.5 2-2"/><path d="m17.5 15.5 2-2"/></svg>`
            },
            energi: {
                bg: '#e1f6ea',
                color: '#16a34a',
                svg: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>`
            },
            pemanasan: {
                bg: '#fff1e1',
                color: '#ea580c',
                svg: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4v10.54a4 4 0 1 1-4 0V4a2 2 0 0 1 4 0Z"/><path d="M12 14v-4"/></svg>`
            },
            umum: {
                bg: 'var(--primary-soft)',
                color: 'var(--primary)',
                svg: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="1.5" fill="currentColor"/><ellipse cx="12" cy="12" rx="9" ry="3.8" transform="rotate(30 12 12)"/><ellipse cx="12" cy="12" rx="9" ry="3.8" transform="rotate(-30 12 12)"/><ellipse cx="12" cy="12" rx="9" ry="3.8" transform="rotate(90 12 12)"/></svg>`
            }
        };
        return map[key] || map.umum;
    }

    function skeletonCards(count = 3) {
        return `<div class="grid">${Array.from({ length: count }, () => `
            <div class="card sk-card" aria-hidden="true">
                <div class="sk-box sk-img"></div>
                <div class="sk-body">
                    <div class="sk-box sk-title"></div>
                    <div class="sk-box sk-line"></div>
                    <div class="sk-box sk-line short"></div>
                    <div class="sk-box sk-cta"></div>
                </div>
            </div>
        `).join('')}</div>`;
    }

    function cards(l, t, emptyMsg) {
        if (!l.length)
            return `<div class="empty">${emptyMsg || (t === 'm' ? 'Tidak ada materi' : 'Tidak ada kuis')}</div>`;

        return `<div class="grid">${l.map(x => {
            if (t === 'm') {
                const preview = x.ringkasan || cuplikan(x.isi) || 'Klik untuk membaca materi selengkapnya.';
                const art = getMateriArt(x);
                return `<div class="card card-materi clickable" onclick="location.hash='#materi/${x.id}'">
                    <div class="art art-${art.topik}${art.isDefault ? ' default' : ''}">
                        <img src="${esc(art.src)}" alt="${esc(x.judul)}" class="${art.isDefault ? 'is-default' : 'is-custom'}" loading="lazy" />
                    </div>
                    <div class="card-materi-body">
                        <h3>${esc(x.judul)}</h3>
                        <p>${esc(preview)}</p>
                        <span class="card-action">Buka materi →</span>
                    </div>
                </div>`;
            }
            const handler = x.tipe === 'native'
                ? `location.hash='#quiz/${x.id}'`
                : `window.open('${esc(x.link)}','_blank')`;
            const isNative = x.tipe === 'native';
            const soalCount = isNative && Array.isArray(x.soal) ? x.soal.length : 0;
            const estMenit = x.durasi !== undefined ? (x.durasi || 'Bebas') : Math.max(5, Math.round(soalCount * 1.5));
            const extVis = !isNative ? getExternalQuizVisual(x.link) : null;
            const topicIcon = isNative ? getQuizTopicIcon(x.topik) : extVis;
            const boxBg = isNative ? topicIcon.bg : extVis.bg;

            const linkedMateri = (D.materi || []).find(m => m.quizId === x.id && m.gambar && String(m.gambar).trim());
            const coverSrc = (x.gambar && String(x.gambar).trim()) || (linkedMateri && String(linkedMateri.gambar).trim()) || '';
            const bgLayer = coverSrc
                ? `<div class="quiz-bg-layer">
                    <img src="${esc(coverSrc)}" alt="" loading="lazy" />
                    <div class="quiz-bg-fade"></div>
                </div>`
                : `<div class="quiz-bg-layer is-pastel" style="--qb-bg:${boxBg}">
                    <div class="quiz-bg-fade"></div>
                </div>`;

            const metaLeft = isNative
                ? `📝 ${soalCount} soal · ${estMenit === 'Bebas' ? 'Tanpa batas' : estMenit + ' menit'}`
                : `🌐 ${extVis.label} · Online`;

            const startLabel = isNative ? 'Kerjakan →' : 'Buka ↗';

            return `<div class="card card-quiz clickable" onclick="${handler}">
                ${bgLayer}
                <div class="quiz-card-inner">
                    <h3 class="quiz-card-title">${esc(x.judul)}</h3>
                    <div class="quiz-card-foot-row">
                        <span class="quiz-foot-meta">${esc(metaLeft)}</span>
                        <span class="quiz-start-btn">${startLabel}</span>
                    </div>
                </div>
            </div>`;
        }).join('')}</div>`;
    }

    /* -------------------------
    FILTER & PENCARIAN SISWA
    ------------------------- */
    const isPublishedItem = x => !!(x && x.published !== false);
    const isLinkOnlyQuiz = x => !!(x && (x.linkOnly || x.examMode));

    function getFilteredMateri() {
        const q = qMateri.toLowerCase().trim();
        return (D.materi || []).filter(x => {
            if (!isPublishedItem(x)) return false;
            if (typeof matchKelasFilter === 'function' && !matchKelasFilter(x.kelas, fKelasMateri)) return false;
            const topikId = normalizeTopik(x.topik);
            if (fTopikMateri !== 'Semua' && topikId !== fTopikMateri) return false;
            if (!q) return true;
            const hay = `${x.judul || ''} ${x.ringkasan || ''} ${TOPIK_MAP[topikId] || ''}`.toLowerCase();
            return hay.includes(q);
        });
    }

    const SIMULASI_CATALOG = [
        {
            id: 'kincir',
            judul: 'Simulasi Kincir Angin',
            topik: 'energi',
            kelas: 'semua',
            icon: '🌬️',
            accent: 'linear-gradient(135deg, #0ea5e9 0%, #0369a1 100%)',
            ringkasan: 'Atur kecepatan angin, panjang bilah, dan efisiensi turbin untuk melihat daya listrik secara langsung.',
            keywords: 'turbin angin energi terbarukan daya listrik fisika'
        },
        {
            id: 'glbb',
            judul: 'Simulasi Gerak Lurus (GLB & GLBB)',
            topik: 'umum',
            kelas: 'semua',
            icon: '🚗',
            accent: 'linear-gradient(135deg, #6366f1 0%, #4338ca 100%)',
            ringkasan: 'Ubah kecepatan awal dan percepatan benda untuk mengamati gerak dan grafiknya secara interaktif.',
            keywords: 'kinematika glb glbb kecepatan percepatan gerak lurus'
        },
        {
            id: 'energi',
            judul: 'Simulasi Kekekalan Energi',
            topik: 'energi',
            kelas: 'semua',
            icon: '⚡',
            accent: 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)',
            ringkasan: 'Eksplorasi perubahan energi potensial dan energi kinetik secara interaktif.',
            keywords: 'energi potensial kinetik mekanik usaha kekekalan'
        }
    ];

    function ensureSiswaSimCardStyles() {
        if (document.getElementById('siswa_sim_card_style')) return;
        const st = document.createElement('style');
        st.id = 'siswa_sim_card_style';
        st.textContent = `
            .card-simulasi {
                background: linear-gradient(180deg, #f8fbff 0%, #eff6ff 100%) !important;
                border: 1.5px solid #bae6fd !important;
            }
            .card-simulasi:hover {
                border-color: var(--primary) !important;
            }
            .art-simulasi {
                position: relative;
                display: flex;
                align-items: center;
                justify-content: center;
                overflow: hidden;
            }
            .art-simulasi::before {
                content: "";
                position: absolute;
                inset: 0;
                background-image: radial-gradient(rgba(255, 255, 255, 0.22) 1px, transparent 1px);
                background-size: 16px 16px;
                opacity: 0.7;
            }
            .art-simulasi-badge {
                position: absolute;
                top: 10px;
                left: 10px;
                z-index: 1;
                padding: 3px 9px;
                border-radius: 999px;
                background: rgba(15, 23, 42, 0.42);
                backdrop-filter: blur(4px);
                color: #fff;
                font-size: 11px;
                font-weight: 700;
                letter-spacing: 0.02em;
            }
            .art-simulasi-icon {
                position: relative;
                z-index: 1;
                width: 58px;
                height: 58px;
                border-radius: 16px;
                background: rgba(255, 255, 255, 0.2);
                border: 1px solid rgba(255, 255, 255, 0.35);
                display: inline-flex;
                align-items: center;
                justify-content: center;
                font-size: 30px;
                box-shadow: 0 8px 20px rgba(15, 23, 42, 0.16);
            }
        `;
        document.head.appendChild(st);
    }

    function getFilteredSimulasi() {
        const q = qMateri.toLowerCase().trim();
        return SIMULASI_CATALOG.filter(s => {
            if (fTopikMateri !== 'Semua' && s.topik !== fTopikMateri) return false;
            if (!q) return true;
            const topikLabel = (typeof TOPIK_MAP !== 'undefined' && TOPIK_MAP[s.topik]) ? TOPIK_MAP[s.topik] : s.topik;
            const hay = `${s.judul} ${s.ringkasan} ${s.keywords} ${topikLabel} simulasi interaktif`.toLowerCase();
            return hay.includes(q);
        });
    }

    function renderSimulasiCard(s) {
        return `<div class="card card-materi card-simulasi clickable" onclick="location.hash='#simulasi/${esc(s.id)}'">
            <div class="art art-simulasi" style="background:${s.accent}">
                <span class="art-simulasi-badge">⚡ Simulasi</span>
                <span class="art-simulasi-icon" aria-hidden="true">${s.icon}</span>
            </div>
            <div class="card-materi-body">
                <h3>${esc(s.judul)}</h3>
                <p>${esc(s.ringkasan)}</p>
                <span class="card-action">Jalankan simulasi →</span>
            </div>
        </div>`;
    }

    function updateMateriList() {
        const el = document.getElementById('materi_list');
        if (!el) return;
        if (isCloudSyncing && fJenisMateri !== 'simulasi') {
            el.innerHTML = skeletonCards(3);
            return;
        }
        const materiList = fJenisMateri === 'simulasi' ? [] : getFilteredMateri();
        const simList = fJenisMateri === 'materi' ? [] : getFilteredSimulasi();

        if (!materiList.length && !simList.length) {
            const emptyMsg = qMateri.trim() || fTopikMateri !== 'Semua' || fKelasMateri !== 'semua'
                ? 'Tidak ditemukan materi atau simulasi yang sesuai dengan pencarian atau filter.'
                : 'Belum ada materi.';
            el.innerHTML = `<div class="empty">${emptyMsg}</div>`;
            return;
        }

        const materiCards = materiList.map(x => {
            const preview = x.ringkasan || cuplikan(x.isi) || 'Klik untuk membaca materi selengkapnya.';
            const art = getMateriArt(x);
            return `<div class="card card-materi clickable" onclick="location.hash='#materi/${x.id}'">
                <div class="art art-${art.topik}${art.isDefault ? ' default' : ''}">
                    <img src="${esc(art.src)}" alt="${esc(x.judul)}" class="${art.isDefault ? 'is-default' : 'is-custom'}" loading="lazy" />
                </div>
                <div class="card-materi-body">
                    <h3>${esc(x.judul)}</h3>
                    <p>${esc(preview)}</p>
                    <span class="card-action">Buka materi →</span>
                </div>
            </div>`;
        });

        const simCards = simList.map(renderSimulasiCard);
        const merged = [];
        let simIdx = 0;
        const SIM_STEP = 2;
        materiCards.forEach((cardHtml, idx) => {
            merged.push(cardHtml);
            if ((idx + 1) % SIM_STEP === 0 && simIdx < simCards.length) {
                merged.push(simCards[simIdx++]);
            }
        });
        while (simIdx < simCards.length) {
            merged.push(simCards[simIdx++]);
        }
        el.innerHTML = `<div class="grid">${merged.join('')}</div>`;
    }

    function getFilteredQuiz() {
        const q = qQuiz.toLowerCase().trim();
        return (D.quiz || []).filter(x => {
            if (!isPublishedItem(x) || isLinkOnlyQuiz(x)) return false;
            if (typeof matchKelasFilter === 'function' && !matchKelasFilter(x.kelas, fKelasQuiz)) return false;
            const topik = x.topik || 'Umum';
            if (fTopikQuiz !== 'Semua' && topik !== fTopikQuiz) return false;
            if (!q) return true;
            const hay = `${x.judul || ''} ${x.deskripsi || ''} ${topik}`.toLowerCase();
            return hay.includes(q);
        });
    }

    function updateQuizList() {
        const el = document.getElementById('quiz_list');
        if (!el) return;
        const list = getFilteredQuiz();
        const emptyMsg = qQuiz.trim() || fTopikQuiz !== 'Semua' || fKelasQuiz !== 'semua'
            ? 'Tidak ditemukan kuis yang sesuai dengan pencarian atau filter.'
            : 'Belum ada kuis.';
        el.innerHTML = isCloudSyncing ? skeletonCards(3) : cards(list, 'q', emptyMsg);
    }

    /* -------------------------
    HALAMAN HOME
    ------------------------- */
    function home() {
        ensureSiswaSimCardStyles();
        const m = document.querySelector('main');
        m.style.padding = '0';
        m.style.background = '';

        const materiWithCover = [...(D.materi || [])]
            .reverse()
            .filter(x => isPublishedItem(x) && x.gambar && String(x.gambar).trim())
            .slice(0, 3);

        const quizWithCover = [...(D.quiz || [])]
            .reverse()
            .filter(q =>
                isPublishedItem(q) && !isLinkOnlyQuiz(q) && (
                    (q.gambar && String(q.gambar).trim()) ||
                    (D.materi || []).some(x => isPublishedItem(x) && x.quizId === q.id && x.gambar && String(x.gambar).trim())
                )
            )
            .slice(0, 3);

        m.innerHTML = `
            <section class="hero">
                <div class="wrap">
                    ${isCloudSyncing
                        ? `<div class="sk-hero-title"></div>
                        <div class="sk-hero-sub"></div>
                        <div class="sk-hero-sub short"></div>
                        <div class="sk-hero-btn"></div>`
                        : `<h1>${esc(D.site.tagline)}</h1>
                        <p>${esc(D.site.deskripsi)}</p>
                        <a class="btn" href="#materi">Mulai belajar</a>`
                    }
                </div>
            </section>
            <div id="home_tugas_banner"></div>
            <div class="wrap" style="padding:20px 16px 16px">
                <h2 style="margin:0 0 14px">Materi terbaru</h2>
                ${isCloudSyncing ? skeletonCards(3) : cards(materiWithCover, 'm')}
            </div>
            <div class="wrap" style="padding:16px 16px 16px">
                <h2 style="margin:0 0 14px">Quiz terbaru</h2>
                ${isCloudSyncing ? skeletonCards(3) : cards(quizWithCover, 'q')}
            </div>
            <div class="wrap" style="padding:16px 16px 48px">
                <h2 style="margin:0 0 14px">Simulasi interaktif</h2>
                <div class="grid">${SIMULASI_CATALOG.map(renderSimulasiCard).join('')}</div>
            </div>`;
        if (typeof renderHomeTugasBanner === 'function') renderHomeTugasBanner();
        if (!isCloudSyncing && typeof loadMyTugasSubmissions === 'function') loadMyTugasSubmissions(false);
    }

    let siswaFilterOpen = { materi: false, quiz: false };

    function countActiveSiswaFilters(mode, topikVal) {
        const kelasVal = mode === 'materi' ? fKelasMateri : fKelasQuiz;
        let count = 0;
        if (kelasVal && String(kelasVal).toLowerCase() !== 'semua') count++;
        if (topikVal && topikVal !== 'Semua') count++;
        if (mode === 'materi' && fJenisMateri && fJenisMateri !== 'semua') count++;
        return count;
    }

    function setSiswaFilterSheetOpen(header, mode, open) {
        if (!header) return;
        const panel = header.querySelector('.siswa-filter-panel');
        const backdrop = header.querySelector('.siswa-filter-backdrop');
        const btn = header.querySelector('.siswa-filter-toggle');
        if (panel) panel.classList.toggle('is-open', !!open);
        if (backdrop) backdrop.classList.toggle('is-open', !!open);
        if (btn) btn.setAttribute('aria-expanded', open ? 'true' : 'false');
        siswaFilterOpen[mode] = !!open;
    }

    function toggleSiswaFilter(btn, mode) {
        const header = btn && btn.closest('.siswa-filter-header');
        if (!header) return;
        const panel = header.querySelector('.siswa-filter-panel');
        const nextOpen = !(panel && panel.classList.contains('is-open'));
        setSiswaFilterSheetOpen(header, mode, nextOpen);
    }

    function closeSiswaFilter(el, mode) {
        const header = (el && el.closest && el.closest('.siswa-filter-header')) || document.querySelector('.siswa-filter-header');
        setSiswaFilterSheetOpen(header, mode, false);
    }

    function resetSiswaFilter(el, mode) {
        const header = (el && el.closest && el.closest('.siswa-filter-header')) || document.querySelector('.siswa-filter-header');
        if (!header) return;
        const panel = header.querySelector('.siswa-filter-panel');
        if (mode === 'materi') {
            fTopikMateri = 'Semua';
            fJenisMateri = 'semua';
        } else {
            fTopikQuiz = 'Semua';
        }
        if (panel) {
            const selects = panel.querySelectorAll('select');
            if (selects[0]) selects[0].value = 'semua';
            if (selects[1]) selects[1].value = 'Semua';
            if (mode === 'materi' && selects[2]) selects[2].value = 'semua';
        }
        setKelasSiswaFilter('semua', mode);
        updateSiswaFilterBadge(el, mode, 'Semua');
        setSiswaFilterSheetOpen(header, mode, false);
    }

    function updateSiswaFilterBadge(el, mode, topikVal) {
        const header = (el && el.closest && el.closest('.siswa-filter-header')) || document.querySelector('.siswa-filter-header');
        if (!header) return;
        const btn = header.querySelector('.siswa-filter-toggle');
        if (!btn) return;
        const count = countActiveSiswaFilters(mode, topikVal);
        btn.classList.toggle('has-active', count > 0);
        const badge = btn.querySelector('.siswa-filter-badge');
        if (badge) {
            badge.textContent = count > 0 ? String(count) : '';
            badge.hidden = count === 0;
        }
    }

    function renderSiswaFilterBar({ mode, placeholder, searchVal, onSearch, kelasOpts, topikOpts, topikVal, onKelasChange, onTopikChange }) {
        const activeCount = countActiveSiswaFilters(mode, topikVal);
        const isOpen = !!siswaFilterOpen[mode];
        const sheetTitle = mode === 'materi' ? 'Filter Materi' : 'Filter Kuis';
        const filterIcon = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="4" y1="6" x2="20" y2="6"/><line x1="7" y1="12" x2="17" y2="12"/><line x1="10" y1="18" x2="14" y2="18"/></svg>`;
        return `
            <div class="crud-header siswa-filter-header">
                <div class="siswa-search-row">
                    <div class="crud-search-wrap">
                        ${ICON_SEARCH_SISWA}
                        <input type="text" class="crud-search-input" value="${esc(searchVal)}" placeholder="${esc(placeholder)}" oninput="${onSearch}" />
                    </div>
                    <button type="button" class="siswa-filter-toggle${activeCount > 0 ? ' has-active' : ''}" onclick="toggleSiswaFilter(this,'${esc(mode)}')" aria-expanded="${isOpen ? 'true' : 'false'}" aria-label="Filter kelas dan topik">
                        ${filterIcon}
                        <span>Filter</span>
                        <span class="siswa-filter-badge"${activeCount === 0 ? ' hidden' : ''}>${activeCount > 0 ? activeCount : ''}</span>
                    </button>
                </div>
                <div class="siswa-filter-backdrop${isOpen ? ' is-open' : ''}" onclick="closeSiswaFilter(this,'${esc(mode)}')"></div>
                <div class="siswa-filter-panel${isOpen ? ' is-open' : ''}">
                    <div class="siswa-filter-sheet-head">
                        <div class="siswa-filter-handle" aria-hidden="true"></div>
                        <div class="siswa-filter-sheet-title-row">
                            <span class="siswa-filter-sheet-title">${sheetTitle}</span>
                            <button type="button" class="siswa-filter-sheet-close" onclick="closeSiswaFilter(this,'${esc(mode)}')" aria-label="Tutup filter">✕</button>
                        </div>
                    </div>
                    <div class="siswa-filter-field">
                        <label class="siswa-filter-label">Kelas</label>
                        <select onchange="${onKelasChange}" class="siswa-filter-select">
                            ${kelasOpts}
                        </select>
                    </div>
                    <div class="siswa-filter-field">
                        <label class="siswa-filter-label">Topik</label>
                        <select onchange="${onTopikChange}" class="siswa-filter-select">
                            <option value="Semua" ${topikVal === 'Semua' ? 'selected' : ''}>Semua Topik</option>
                            ${topikOpts}
                        </select>
                    </div>
                    ${mode === 'materi' ? `
                    <div class="siswa-filter-field">
                        <label class="siswa-filter-label">Jenis</label>
                        <select onchange="fJenisMateri=this.value;updateMateriList();updateSiswaFilterBadge(this,'materi',fTopikMateri)" class="siswa-filter-select">
                            <option value="semua" ${fJenisMateri === 'semua' ? 'selected' : ''}>Semua Jenis</option>
                            <option value="materi" ${fJenisMateri === 'materi' ? 'selected' : ''}>Materi</option>
                            <option value="simulasi" ${fJenisMateri === 'simulasi' ? 'selected' : ''}>Simulasi</option>
                        </select>
                    </div>` : ''}
                    <div class="siswa-filter-sheet-actions">
                        <button type="button" class="btn ghost" onclick="resetSiswaFilter(this,'${esc(mode)}')">Reset</button>
                        <button type="button" class="btn" onclick="closeSiswaFilter(this,'${esc(mode)}')">Terapkan</button>
                    </div>
                </div>
            </div>`;
    }

    /* -------------------------
    HALAMAN MATERI (LIST & DETAIL)
    ------------------------- */
    function materi(id) {
        const a = wrapMain();
        const m = (D.materi || []).find(x => x.id === id && isPublishedItem(x));

        if (!m) {
            const topikOpts = (typeof TOPIK_LIST !== 'undefined' ? TOPIK_LIST : [])
                .map(t => `<option value="${esc(t.id)}" ${fTopikMateri === t.id ? 'selected' : ''}>${esc(t.label)}</option>`)
                .join('');
            const kelasOpts = (typeof KELAS_LEVEL_LIST !== 'undefined' ? KELAS_LEVEL_LIST : [])
                .map(k => `<option value="${esc(k.id)}" ${fKelasMateri === k.id ? 'selected' : ''}>${esc(k.label)}</option>`)
                .join('');

            ensureSiswaSimCardStyles();
            a.innerHTML = `
                ${renderSiswaFilterBar({
                    mode: 'materi',
                    placeholder: 'Cari materi atau simulasi...',
                    searchVal: qMateri,
                    onSearch: 'qMateri=this.value;updateMateriList()',
                    kelasOpts,
                    topikOpts,
                    topikVal: fTopikMateri,
                    onKelasChange: "setKelasSiswaFilter(this.value,'materi');updateSiswaFilterBadge(this,'materi',fTopikMateri)",
                    onTopikChange: "fTopikMateri=this.value;updateMateriList();updateSiswaFilterBadge(this,'materi',fTopikMateri)"
                })}
                <div id="materi_list"></div>`;
            updateMateriList();
            return;
        }

        if (typeof trackMateriRead === 'function') trackMateriRead(m.id);

        document.querySelector('main').style.background = 'var(--surface)';
        const waktuBacaText = typeof hitungWaktuBaca === 'function' ? hitungWaktuBaca(m.isi) : '1 menit baca';
        const legacyVid = m.video && !(m.isi || '').includes(m.video) ? yt(m.video) : '';
        const coverUrl = m.gambar ? String(m.gambar).trim() : '';
        const coverHtml = coverUrl
            ? `<img src="${esc(coverUrl)}" alt="${esc(m.judul)}" style="width:100%;max-height:340px;object-fit:cover;border-radius:12px;margin:0 0 22px;display:block">`
            : '';

        const linkedQuiz = m.quizId ? (D.quiz || []).find(q => q.id === m.quizId && isPublishedItem(q) && !isLinkOnlyQuiz(q)) : null;
        let quizEmbedHtml = '';
        if (linkedQuiz) {
            const isNative = linkedQuiz.tipe === 'native';
            const extVis = !isNative ? getExternalQuizVisual(linkedQuiz.link) : null;
            const qIcon = isNative ? getQuizTopicIcon(linkedQuiz.topik) : extVis;
            const soalCount = isNative && Array.isArray(linkedQuiz.soal) ? linkedQuiz.soal.length : 0;
            const durasiMnt = isNative ? getQuizDurasiMenit(linkedQuiz) : 0;
            const qMeta = isNative
                ? `${soalCount} soal · ${durasiMnt === 0 ? 'Tanpa batas' : durasiMnt + ' menit'}`
                : `${extVis.label} · Online`;
            const qAction = isNative
                ? `<a class="btn" href="#quiz/${esc(linkedQuiz.id)}" style="white-space:nowrap">Kerjakan kuis →</a>`
                : `<a class="btn" href="${esc(linkedQuiz.link)}" target="_blank" rel="noopener" style="white-space:nowrap">Buka kuis ↗</a>`;

            quizEmbedHtml = `
                <div class="read-footer">
                    <div style="display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap;padding:18px 20px;background:var(--bg);border:1.5px solid var(--border);border-radius:14px">
                        <div style="display:flex;align-items:center;gap:14px;min-width:0;flex:1">
                            <div class="quiz-icon-box" style="background:${qIcon.bg};color:${qIcon.color}">${qIcon.svg}</div>
                            <div style="min-width:0">
                                <div style="font-size:12px;font-weight:700;color:var(--primary);margin-bottom:2px">Sudah selesai baca? Uji pemahamanmu</div>
                                <div style="font-size:16px;font-weight:700;color:var(--text);line-height:1.3">${esc(linkedQuiz.judul)}</div>
                                <div style="font-size:13px;color:var(--text-muted);margin-top:2px">${esc(qMeta)}</div>
                            </div>
                        </div>
                        ${qAction}
                    </div>
                </div>`;
        }

        a.innerHTML = `
            <div class="content-wrapper">
                <article class="read">
                    <div class="read-header">
                        <h1>${esc(m.judul)}</h1>
                        <div class="read-meta">
                            <span>⏱ ${waktuBacaText}</span>
                        </div>
                    </div>
                    ${coverHtml}
                    ${legacyVid}
                    <div class="read-body">${fmt(m.isi)}</div>
                    ${quizEmbedHtml}
                </article>
            </div>`;

        if (window.katex) {
            a.querySelectorAll('.read-body .ql-formula[data-value]').forEach(el => {
                try {
                    window.katex.render(el.getAttribute('data-value') || '', el, { throwOnError: false });
                } catch (e) {}
            });
        }
    }

    /* -------------------------
    HALAMAN KUIS (LIST, INTRO & SOAL)
    ------------------------- */
    function quiz(id) {
        const a = wrapMain();
        const q = (D.quiz || []).find(x => x.id === id && x.tipe === 'native' && isPublishedItem(x));

        if (!q) {
            const topikOpts = (typeof TOPIK !== 'undefined' ? TOPIK : [])
                .map(t => `<option value="${esc(t)}" ${fTopikQuiz === t ? 'selected' : ''}>${esc(t)}</option>`)
                .join('');
            const kelasOpts = (typeof KELAS_LEVEL_LIST !== 'undefined' ? KELAS_LEVEL_LIST : [])
                .map(k => `<option value="${esc(k.id)}" ${fKelasQuiz === k.id ? 'selected' : ''}>${esc(k.label)}</option>`)
                .join('');

            a.innerHTML = `
                ${renderSiswaFilterBar({
                    mode: 'quiz',
                    placeholder: 'Cari kuis...',
                    searchVal: qQuiz,
                    onSearch: 'qQuiz=this.value;updateQuizList()',
                    kelasOpts,
                    topikOpts,
                    topikVal: fTopikQuiz,
                    onKelasChange: "setKelasSiswaFilter(this.value,'quiz');updateSiswaFilterBadge(this,'quiz',fTopikQuiz)",
                    onTopikChange: "fTopikQuiz=this.value;updateQuizList();updateSiswaFilterBadge(this,'quiz',fTopikQuiz)"
                })}
                <div id="quiz_list"></div>`;
            updateQuizList();
            return;
        }

        setExamFocus(!!q.examMode);
        quizIntro(q);
    }

    function getQuizDurasiMenit(q) {
        if (q.durasi === 0 || q.durasi === '0') return 0;
        const n = Number(q.durasi);
        return n > 0 ? n : Math.max(1, Math.round((q.soal?.length || 1) * 1.5));
    }

    function formatTimer(sec) {
        const s = Math.max(0, Math.ceil(sec));
        const m = Math.floor(s / 60);
        const r = s % 60;
        return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
    }

    function clearQuizTimer() {
        if (run && run.timerId) {
            clearInterval(run.timerId);
            run.timerId = null;
        }
    }

    function updateTimerUI() {
        const el = document.getElementById('q_timer');
        if (!el || !run || !run.endAt) return;
        const left = Math.max(0, Math.ceil((run.endAt - Date.now()) / 1000));
        el.textContent = `⏱ ${formatTimer(left)}`;
        if (left <= 60) {
            el.style.background = '#fef2f2';
            el.style.borderColor = '#fecaca';
            el.style.color = '#dc2626';
        } else {
            el.style.background = 'var(--bg)';
            el.style.borderColor = 'var(--border)';
            el.style.color = 'var(--text)';
        }
    }

    function startQuizTimer() {
        clearQuizTimer();
        if (!run || !run.endAt) return;
        run.timerId = setInterval(() => {
            if (!isQuizInProgress()) {
                clearQuizTimer();
                return;
            }
            const left = Math.ceil((run.endAt - Date.now()) / 1000);
            updateTimerUI();
            if (left <= 0) {
                clearQuizTimer();
                run.timedOut = true;
                run.lock = true;
                run.i = run.q.soal.length;
                step();
            }
        }, 500);
    }

    function getSortedKelasList() {
        const klsOrder = k => {
            const clean = String(k || '').replace(/^kelas\s+/i, '').trim();
            let ord = 4;
            if (/^XII\b/i.test(clean)) ord = 3;
            else if (/^XI\b/i.test(clean)) ord = 2;
            else if (/^X\b/i.test(clean)) ord = 1;
            return { ord, clean };
        };
        return (Array.isArray(D.daftar_kelas) ? [...D.daftar_kelas] : []).sort((a, b) => {
            const ka = klsOrder(a), kb = klsOrder(b);
            return ka.ord !== kb.ord ? ka.ord - kb.ord : ka.clean.localeCompare(kb.clean, 'id', { numeric: true });
        });
    }

    async function mountGoogleSignIn(containerId, onSuccess, onNoConfig) {
        const el = document.getElementById(containerId);
        if (!el || typeof StudentAuth === 'undefined') return;
        const clientId = await StudentAuth.getClientId();
        if (!clientId) {
            if (typeof onNoConfig === 'function') onNoConfig(el);
            return;
        }
        const tryRender = (tries = 0) => {
            if (!document.getElementById(containerId)) return;
            if (typeof google === 'undefined' || !google.accounts || !google.accounts.id) {
                if (tries < 20) setTimeout(() => tryRender(tries + 1), 200);
                return;
            }
            google.accounts.id.initialize({
                client_id: clientId,
                callback: async (resp) => {
                    try {
                        el.innerHTML = '<span style="font-size:13px;color:var(--text-muted)">Memverifikasi akun Google...</span>';
                        await StudentAuth.verify(resp.credential);
                        if (typeof onSuccess === 'function') onSuccess();
                    } catch (err) {
                        el.innerHTML = `<div style="color:var(--danger);font-size:13px;font-weight:600">${esc(err.message || 'Gagal masuk dengan Google.')}</div>`;
                    }
                }
            });
            el.innerHTML = '';
            google.accounts.id.renderButton(el, { theme: 'outline', size: 'large', text: 'signin_with', shape: 'rectangular', width: 260 });
        };
        tryRender();
    }

    function buildBindFormHtml(prefix) {
        const session = typeof StudentAuth !== 'undefined' ? StudentAuth.get() : null;
        const klsList = getSortedKelasList();
        const email = session ? session.email : '';
        return `
            <div class="student-bind-box">
                <div style="font-size:13px;color:var(--text-muted);margin-bottom:10px">
                    Masuk sebagai <b>${esc(email)}</b>. Pilih kelas dan namamu (hanya sekali):
                </div>
                <div class="form-grid-2" style="margin-bottom:10px">
                    <div>
                        <label style="margin-top:0">Kelas</label>
                        <select id="${prefix}_bind_kelas">
                            <option value="">-- Pilih Kelas --</option>
                            ${klsList.map(k => `<option value="${esc(k)}">${esc(/^kelas\b/i.test(k) ? k : 'Kelas ' + k)}</option>`).join('')}
                        </select>
                    </div>
                    <div>
                        <label style="margin-top:0">Nama Siswa</label>
                        <select id="${prefix}_bind_nama" disabled>
                            <option value="">-- Pilih Kelas --</option>
                        </select>
                    </div>
                </div>
                <div id="${prefix}_bind_err" style="display:none;color:var(--danger);font-size:12.5px;font-weight:600;margin-bottom:10px"></div>
                <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
                    <button type="button" class="btn" id="${prefix}_bind_save" style="flex:1;white-space:nowrap">Simpan Profil</button>
                    <button type="button" class="btn ghost" id="${prefix}_bind_logout" style="white-space:nowrap">Ganti Akun</button>
                </div>
            </div>
        `;
    }

    function wireBindForm(prefix, onBound, onLogout) {
        const klsSel = document.getElementById(`${prefix}_bind_kelas`);
        const namaSel = document.getElementById(`${prefix}_bind_nama`);
        const errEl = document.getElementById(`${prefix}_bind_err`);
        const saveBtn = document.getElementById(`${prefix}_bind_save`);
        const outBtn = document.getElementById(`${prefix}_bind_logout`);
        if (!klsSel || !namaSel || !saveBtn) return;

        const session = StudentAuth.get();
        const claimed = (session && Array.isArray(session.claimed)) ? session.claimed : [];
        const isClaimed = (k, n) => claimed.some(c =>
            String(c.kelas || '').toLowerCase() === String(k || '').toLowerCase() &&
            String(c.nama || '').toLowerCase() === String(n || '').toLowerCase()
        );

        klsSel.onchange = () => {
            const k = klsSel.value;
            const list = (D.kelas_siswa && Array.isArray(D.kelas_siswa[k])) ? D.kelas_siswa[k] : [];
            if (!k || !list.length) {
                namaSel.innerHTML = `<option value="">${k ? '-- Belum ada data siswa --' : '-- Pilih Kelas --'}</option>`;
                namaSel.disabled = true;
                return;
            }
            namaSel.disabled = false;
            namaSel.innerHTML = `<option value="">-- Pilih Nama --</option>` + list.map(n => {
                const used = isClaimed(k, n);
                return `<option value="${esc(n)}" ${used ? 'disabled' : ''}>${esc(n)}${used ? ' (Sudah terhubung)' : ''}</option>`;
            }).join('');
        };

        saveBtn.onclick = async () => {
            const k = klsSel.value.trim();
            const n = namaSel.value.trim();
            if (!k || !n) {
                if (errEl) { errEl.textContent = 'Pilih kelas dan nama terlebih dahulu.'; errEl.style.display = 'block'; }
                return;
            }
            saveBtn.disabled = true;
            saveBtn.textContent = 'Menyimpan...';
            if (errEl) errEl.style.display = 'none';
            try {
                await StudentAuth.bind(k, n);
                if (typeof onBound === 'function') onBound();
            } catch (err) {
                if (errEl) { errEl.textContent = err.message || 'Gagal menyimpan profil.'; errEl.style.display = 'block'; }
                saveBtn.disabled = false;
                saveBtn.textContent = 'Simpan Profil';
            }
        };

        if (outBtn) {
            outBtn.onclick = () => {
                StudentAuth.logout();
                if (typeof onLogout === 'function') onLogout();
            };
        }
    }

    function closeStudentLogoutModal() {
        const el = document.getElementById('student_logout_modal');
        if (el) el.remove();
    }

    function confirmStudentLogout(onConfirm) {
        closeStudentLogoutModal();
        const el = document.createElement('div');
        el.id = 'student_logout_modal';
        el.className = 'qe-modal-backdrop';
        el.onclick = (e) => { if (e.target === el) closeStudentLogoutModal(); };
        el.innerHTML = `
            <div class="qe-modal-box" style="max-width:380px;text-align:center">
                <h3 style="margin:0 0 8px;font-size:18px;color:var(--text)">Keluar Akun?</h3>
                <p style="margin:0 0 20px;font-size:14px;line-height:1.55;color:var(--text-muted)">Kamu perlu masuk kembali dengan Google untuk mengerjakan kuis atau ujian.</p>
                <div style="display:flex;gap:10px;justify-content:center">
                    <button type="button" class="btn ghost" id="st_logout_cancel" style="flex:1;justify-content:center">Batal</button>
                    <button type="button" class="btn" id="st_logout_ok" style="flex:1;justify-content:center;background:var(--danger);border-color:var(--danger)">Keluar</button>
                </div>
            </div>`;
        document.body.appendChild(el);
        el.querySelector('#st_logout_cancel').onclick = closeStudentLogoutModal;
        el.querySelector('#st_logout_ok').onclick = () => {
            closeStudentLogoutModal();
            StudentAuth.logout();
            if (typeof onConfirm === 'function') onConfirm();
        };
    }

    function closeStudentLoginModal() {
        const el = document.getElementById('student_login_modal');
        if (el) el.remove();
    }

    function openStudentLoginModal() {
        closeStudentLoginModal();
        const el = document.createElement('div');
        el.id = 'student_login_modal';
        el.className = 'qe-modal-backdrop';
        el.onclick = (e) => { if (e.target === el) closeStudentLoginModal(); };

        const session = typeof StudentAuth !== 'undefined' ? StudentAuth.get() : null;
        const isLinked = typeof StudentAuth !== 'undefined' && StudentAuth.isLinked();
        let bodyHtml = '';

        if (isLinked) {
            const st = StudentAuth.getStudent();
            bodyHtml = `
                <div style="text-align:center">
                    <div style="font-size:15px;font-weight:700;color:var(--text);margin-bottom:4px">${esc(st.nama)}</div>
                    <div style="font-size:13px;color:var(--text-muted);margin-bottom:16px">${esc(/^kelas\b/i.test(st.kelas) ? st.kelas : 'Kelas ' + st.kelas)} · ${esc(st.email)}</div>
                    <button type="button" class="btn ghost" style="width:100%;justify-content:center;color:var(--danger)" onclick="closeStudentLoginModal();confirmStudentLogout(()=>route())">Keluar Akun</button>
                </div>`;
        } else if (session && session.email) {
            bodyHtml = buildBindFormHtml('modal');
        } else {
            bodyHtml = `
                <p style="margin:0 0 16px;font-size:13.5px;color:var(--text-muted);text-align:center">Masuk dengan akun Google untuk mengerjakan kuis &amp; ujian dengan identitasmu.</p>
                <div id="gsi_modal_slot" style="display:flex;justify-content:center;min-height:44px"></div>`;
        }

        el.innerHTML = `
            <div class="qe-modal-box" style="max-width:480px">
                <div class="qe-modal-header" style="margin-bottom:12px">
                    <h3 class="qe-modal-title">Akun Siswa</h3>
                    <button type="button" class="qe-modal-close" onclick="closeStudentLoginModal()" title="Tutup">✕</button>
                </div>
                ${bodyHtml}
            </div>`;
        document.body.appendChild(el);

        if (session && session.email && !isLinked) {
            wireBindForm('modal', () => { closeStudentLoginModal(); route(); }, () => { openStudentLoginModal(); });
        } else if (!session) {
            mountGoogleSignIn('gsi_modal_slot', () => openStudentLoginModal(), (slot) => {
                slot.innerHTML = '<div style="font-size:13px;color:var(--text-muted);text-align:center">Login Google belum dikonfigurasi pada server ini.</div>';
            });
        }
    }

    function getStudentInitials(nama) {
        const parts = String(nama || '').trim().split(/\s+/).filter(Boolean);
        if (!parts.length) return '?';
        return (parts[0][0] + (parts[1] ? parts[1][0] : '')).toUpperCase();
    }

    function renderStudentAvatar(url, nama, cls = 'prof-avatar') {
        const init = esc(getStudentInitials(nama));
        if (url) {
            return `<span class="${cls}"><img src="${esc(url)}" alt="${esc(nama)}" referrerpolicy="no-referrer" onerror="this.remove();this.parentNode.textContent='${init}'"></span>`;
        }
        return `<span class="${cls}">${init}</span>`;
    }

    function updateStudentNavAuth() {
        const headerWrap = document.querySelector('header.top .wrap');
        if (!headerWrap || typeof StudentAuth === 'undefined') return;
        let slot = document.getElementById('student_nav_auth');
        if (!slot) {
            slot = document.createElement('div');
            slot.id = 'student_nav_auth';
            slot.className = 'student-nav-auth';
            headerWrap.appendChild(slot);
        }
        const st = StudentAuth.getStudent();
        const session = StudentAuth.get();
        if (st) {
            const pic = st.picture || (session && session.picture) || '';
            slot.innerHTML = `<button type="button" class="student-nav-chip" onclick="location.hash='#profil'" title="Buka Profil">${renderStudentAvatar(pic, st.nama, 'student-nav-avatar')}<span class="student-nav-name">${esc(st.nama)}</span></button>`;
        } else if (session && session.email) {
            slot.innerHTML = `<button type="button" class="student-nav-chip warn" onclick="openStudentLoginModal()">Lengkapi Profil</button>`;
        } else {
            slot.innerHTML = `<button type="button" class="student-nav-btn" onclick="openStudentLoginModal()">Masuk</button>`;
        }
    }

    function getReadMateriIds() {
        const st = typeof StudentAuth !== 'undefined' ? StudentAuth.getStudent() : null;
        if (!st || !st.email) return [];
        try {
            const raw = JSON.parse(localStorage.getItem(`fisika_read_${st.email}`)) || [];
            const validSet = new Set((D.materi || []).filter(isPublishedItem).map(m => m.id));
            return [...new Set(raw)].filter(id => validSet.has(id));
        } catch (e) {
            return [];
        }
    }

    function trackMateriRead(materiId) {
        const st = typeof StudentAuth !== 'undefined' ? StudentAuth.getStudent() : null;
        if (!st || !st.email || !materiId) return;
        try {
            const key = `fisika_read_${st.email}`;
            const list = JSON.parse(localStorage.getItem(key)) || [];
            if (!list.includes(materiId)) {
                list.push(materiId);
                localStorage.setItem(key, JSON.stringify(list));
            }
        } catch (e) {}
    }

    function renderBadgeMedalSvg(key, level) {
        const uid = `m_${key}_${level}`;
        const palettes = [
            { bg1: '#e2e8f0', bg2: '#cbd5e1', rim: '#94a3b8', fg: '#64748b', accent: '#94a3b8' }, // 0: Terkunci
            { bg1: '#fed7aa', bg2: '#c2410c', rim: '#9a3412', fg: '#fff7ed', accent: '#fdba74' }, // 1: Perunggu
            { bg1: '#f8fafc', bg2: '#64748b', rim: '#475569', fg: '#ffffff', accent: '#e2e8f0' }, // 2: Perak
            { bg1: '#fef08a', bg2: '#d97706', rim: '#b45309', fg: '#ffffff', accent: '#fde047' }, // 3: Emas
            { bg1: '#67e8f9', bg2: '#4f46e5', rim: '#0284c7', fg: '#ffffff', accent: '#a5f3fc' }  // 4: Berlian
        ];
        const p = palettes[level] || palettes[0];

        const glyphs = {
            materi: `<path d="M16 19.5c2.2-1.2 4.8-1.2 8 0v13c-3.2-1.1-5.8-1.1-8 0z" fill="none" stroke="${p.fg}" stroke-width="2" stroke-linejoin="round"/><path d="M32 19.5c-2.2-1.2-4.8-1.2-8 0v13c3.2-1.1 5.8-1.1 8 0z" fill="none" stroke="${p.fg}" stroke-width="2" stroke-linejoin="round"/>`,
            quiz: `<circle cx="24" cy="25" r="8.5" fill="none" stroke="${p.fg}" stroke-width="2" opacity="0.85"/><circle cx="24" cy="25" r="4" fill="none" stroke="${p.fg}" stroke-width="2"/><path d="M25.5 16l-3.5 8h4l-2 7" fill="none" stroke="${p.fg}" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>`,
            perfect: `<path d="M15 29l2-9 4.5 4L24 18l2.5 6L31 20l2 9z" fill="${p.fg}" opacity="0.92"/><rect x="16" y="30.5" width="16" height="2.4" rx="1.2" fill="${p.fg}"/>`,
            exam: `<path d="M14 23l10-4.8L34 23l-10 4.8z" fill="none" stroke="${p.fg}" stroke-width="2" stroke-linejoin="round"/><path d="M18.5 25.5v4.5c0 1.8 2.5 3.2 5.5 3.2s5.5-1.4 5.5-3.2v-4.5" fill="none" stroke="${p.fg}" stroke-width="2" stroke-linecap="round"/><path d="M33 23.5v6" stroke="${p.fg}" stroke-width="2" stroke-linecap="round"/>`,
            tugas: `<path d="M16 25.5l16-7.5-4.5 15.5-4.2-4.8-4.3 2.8v-4.8z" fill="none" stroke="${p.fg}" stroke-width="2" stroke-linejoin="round"/><path d="M23 28.7l9-10.7" stroke="${p.fg}" stroke-width="1.8" stroke-linecap="round"/>`,
            gemilang: `<path d="M24 15.5l2.3 6.2 6.2 2.3-6.2 2.3-2.3 6.2-2.3-6.2-6.2-2.3 6.2-2.3z" fill="${p.fg}"/><circle cx="31.5" cy="18" r="1.4" fill="${p.accent}"/><circle cx="17" cy="30.5" r="1.2" fill="${p.accent}"/>`
        };

        const ribbonHtml = level >= 3
            ? `<path d="M17 38l-3 7 5-2 3 3 2-6z" fill="${p.rim}" opacity="0.9"/><path d="M31 38l3 7-5-2-3 3-2-6z" fill="${p.rim}" opacity="0.9"/>`
            : '';

        const crownGem = level === 4
            ? `<polygon points="24,3 28,7.5 24,11 20,7.5" fill="#e0f2fe" stroke="${p.rim}" stroke-width="1.2"/>`
            : '';

        const lockBadge = level === 0
            ? `<g transform="translate(31,31)"><circle cx="7" cy="7" r="7" fill="#fff" stroke="#cbd5e1" stroke-width="1.2"/><rect x="4" y="6.5" width="6" height="4.5" rx="1" fill="#64748b"/><path d="M5.2 6.5V5.2a1.8 1.8 0 0 1 3.6 0v1.3" fill="none" stroke="#64748b" stroke-width="1.3"/></g>`
            : '';

        return `
            <svg class="prof-medal-svg tier-${level}" viewBox="0 0 48 48" width="48" height="48" aria-hidden="true">
                <defs>
                    <linearGradient id="${uid}_grad" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stop-color="${p.bg1}"/>
                        <stop offset="100%" stop-color="${p.bg2}"/>
                    </linearGradient>
                </defs>
                ${ribbonHtml}
                <polygon points="24,6 40,14 40,29 24,42 8,29 8,14" fill="url(#${uid}_grad)" stroke="${p.rim}" stroke-width="${level === 0 ? '1.6' : '2'}" ${level === 0 ? 'stroke-dasharray="3 2"' : ''}/>
                <polygon points="24,9.5 36.5,16 36.5,27.5 24,38 11.5,27.5 11.5,16" fill="none" stroke="${p.fg}" stroke-width="1" opacity="${level === 0 ? '0.35' : '0.45'}"/>
                <g transform="translate(0, -2.5)">${glyphs[key] || glyphs.gemilang}</g>
                ${crownGem}
                ${lockBadge}
            </svg>`;
    }

    function buildTieredBadge(key, title, val, tiers, unit, actionFn) {
        let level = 0;
        for (let i = tiers.length - 1; i >= 0; i--) {
            if (val >= tiers[i]) {
                level = i + 1;
                break;
            }
        }

        const tierLabels = [
            'Terkunci',
            'Lv. 1 · Perunggu 🥉',
            'Lv. 2 · Perak 🥈',
            'Lv. 3 · Emas 🥇',
            'Lv. 4 · Berlian 💎'
        ];
        const maxLevel = tiers.length;
        const nextTarget = level >= maxLevel ? tiers[maxLevel - 1] : tiers[level];
        const pct = level >= maxLevel ? 100 : Math.min(100, Math.round((val / nextTarget) * 100));
        const actionText = typeof actionFn === 'function' ? actionFn(nextTarget) : `${nextTarget} ${unit}`;
        const subText = level >= maxLevel
            ? `${val} ${unit} · Level Maksimal`
            : `${actionText} (${val}/${nextTarget})`;

        return `
            <div class="prof-badge tier-${level}">
                <div class="prof-badge-top">
                    <span class="prof-badge-medal">${renderBadgeMedalSvg(key, level)}</span>
                    <div style="min-width:0;flex:1">
                        <div class="prof-badge-title">${title}</div>
                        <div class="prof-badge-tier">${tierLabels[level]}</div>
                    </div>
                </div>
                <div class="prof-badge-bar"><div style="width:${pct}%"></div></div>
                <div class="prof-badge-desc">${subText}</div>
            </div>
        `;
    }

    let profResultsCache = null;
    let profTugasCache = null;
    let profResultsEmail = '';
    let profShowAllBadges = false;
    let profShowAllHistory = false;

    function renderProfilStatsArea(rows, tugasSubs = []) {
        const area = document.getElementById('prof_stats_area');
        if (!area) return;

        const quizMap = new Map();
        (D.quiz || []).forEach(q => quizMap.set(q.id, q));

        const quizStats = new Map();
        const examDone = new Map();

        (rows || []).forEach(r => {
            const qObj = quizMap.get(r.quiz_id);
            const isExam = !!(qObj && qObj.examMode);
            if (isExam) {
                if (!examDone.has(r.quiz_id)) {
                    examDone.set(r.quiz_id, { judul: (qObj && qObj.judul) || r.quiz_judul || 'Ujian', created_at: r.created_at });
                }
            } else {
                const cur = quizStats.get(r.quiz_id);
                if (!cur) {
                    quizStats.set(r.quiz_id, {
                        id: r.quiz_id,
                        judul: (qObj && qObj.judul) || r.quiz_judul || 'Kuis',
                        best: r.skor,
                        attempts: 1,
                        lastAt: r.created_at
                    });
                } else {
                    cur.attempts++;
                    if (r.skor > cur.best) cur.best = r.skor;
                    if (r.created_at > cur.lastAt) cur.lastAt = r.created_at;
                }
            }
        });

        const listQuiz = [...quizStats.values()];
        const totalPublicQuiz = (D.quiz || []).filter(q => q.published !== false && !isLinkOnlyQuiz(q) && q.tipe === 'native').length;
        const totalPublicMateri = (D.materi || []).filter(isPublishedItem).length;
        const readCount = getReadMateriIds().length;
        const avgScore = listQuiz.length ? Math.round(listQuiz.reduce((s, x) => s + x.best, 0) / listQuiz.length) : 0;
        const perfectCount = listQuiz.filter(x => x.best === 100).length;
        const tugasList = Array.isArray(tugasSubs) ? tugasSubs : [];
        const tugasCount = tugasList.length;
        const tugasHighCount = tugasList.filter(s => s.nilai !== null && s.nilai !== undefined && Number(s.nilai) >= 85).length;

        const badgeSpecs = [
            { key: 'materi', title: 'Pembaca Materi', val: readCount, tiers: [2, 5, 10, 15], unit: 'materi', action: n => `Baca ${n} materi` },
            { key: 'quiz', title: 'Penakluk Quiz', val: listQuiz.length, tiers: [2, 5, 10, 15], unit: 'quiz', action: n => `Selesaikan ${n} quiz` },
            { key: 'perfect', title: 'Nilai Sempurna', val: perfectCount, tiers: [1, 3, 6, 10], unit: 'skor 100', action: n => `Raih skor 100 di ${n} quiz` },
            { key: 'exam', title: 'Pejuang Ujian', val: examDone.size, tiers: [1, 2, 4, 6], unit: 'ujian', action: n => `Ikuti ${n} ujian` },
            { key: 'tugas', title: 'Pengumpul Tugas', val: tugasCount, tiers: [1, 4, 8, 12], unit: 'tugas', action: n => `Kumpulkan ${n} tugas` },
            { key: 'gemilang', title: 'Tugas Gemilang', val: tugasHighCount, tiers: [1, 3, 6, 10], unit: 'nilai ≥ 85', action: n => `Raih nilai ≥ 85 di ${n} tugas` }
        ];

        const sortedBadges = [...badgeSpecs].sort((a, b) => {
            const la = a.tiers.filter(t => a.val >= t).length;
            const lb = b.tiers.filter(t => b.val >= t).length;
            if (lb !== la) return lb - la;
            return (b.val / b.tiers[0]) - (a.val / a.tiers[0]);
        });
        const shownBadges = profShowAllBadges ? sortedBadges : sortedBadges.slice(0, 2);
        const badgesHtml = shownBadges.map(b => buildTieredBadge(b.key, b.title, b.val, b.tiers, b.unit, b.action)).join('');

        const historyItems = [
            ...listQuiz.map(x => ({
                sortAt: Number(x.lastAt || 0),
                html: `
                    <div class="prof-item">
                        <div style="min-width:0">
                            <div class="prof-item-title">${esc(x.judul)}</div>
                            <div class="prof-item-sub">${x.attempts}× percobaan · ${x.lastAt ? new Date(x.lastAt).toLocaleDateString('id-ID') : '-'}</div>
                        </div>
                        <div style="display:flex;align-items:center;gap:10px;flex-shrink:0">
                            <span class="prof-score ${x.best >= 80 ? 'good' : ''}">Skor ${x.best}</span>
                            ${quizMap.has(x.id) ? `<a class="btn sm ghost" href="#quiz/${esc(x.id)}">Ulangi</a>` : ''}
                        </div>
                    </div>`
            })),
            ...[...examDone.values()].map(ex => ({
                sortAt: Number(ex.created_at || 0),
                html: `
                    <div class="prof-item">
                        <div style="min-width:0">
                            <div class="prof-item-title">${esc(ex.judul)}</div>
                            <div class="prof-item-sub">Ujian · ${ex.created_at ? new Date(ex.created_at).toLocaleDateString('id-ID') : '-'}</div>
                        </div>
                        <span class="prof-score exam">✓ Dikumpulkan</span>
                    </div>`
            }))
        ].sort((a, b) => b.sortAt - a.sortAt);

        const shownHistory = profShowAllHistory ? historyItems : historyItems.slice(0, 3);

        area.removeAttribute('aria-hidden');
        area.innerHTML = `
            <div class="prof-stats">
                <div class="prof-stat"><span>Materi Dibaca</span><b>${readCount}</b></div>
                <div class="prof-stat"><span>Quiz Selesai</span><b>${listQuiz.length}</b></div>
                <div class="prof-stat"><span>Tugas Terkumpul</span><b>${tugasCount}</b></div>
                <div class="prof-stat"><span>Rata-rata Skor</span><b>${listQuiz.length ? avgScore : '-'}</b></div>
            </div>

            <div class="prof-section">
                <div class="prof-section-head">
                    <h3>Lencana Pencapaian</h3>
                    <button type="button" class="prof-link-btn" onclick="profShowAllBadges=!profShowAllBadges;renderProfilStatsArea(profResultsCache||[],profTugasCache||[])">${profShowAllBadges ? 'Ringkas' : `Lihat semua (${badgeSpecs.length}) →`}</button>
                </div>
                <div class="prof-badges prof-badges-2">
                    ${badgesHtml}
                </div>
            </div>

            <div class="prof-section">
                <div class="prof-section-head">
                    <h3>Riwayat Pengerjaan</h3>
                    ${historyItems.length > 3 ? `<button type="button" class="prof-link-btn" onclick="profShowAllHistory=!profShowAllHistory;renderProfilStatsArea(profResultsCache||[],profTugasCache||[])">${profShowAllHistory ? 'Ringkas' : `Lihat semua (${historyItems.length}) →`}</button>` : ''}
                </div>
                ${historyItems.length ? `
                    <div class="prof-collection">
                        ${shownHistory.map(h => h.html).join('')}
                    </div>
                ` : `<div class="empty" style="padding:24px">Belum ada quiz yang dikerjakan. Yuk mulai latihan di tab <b>Quiz</b>!</div>`}
            </div>
        `;
    }

    function profil() {
        const a = wrapMain();
        const hasAuth = typeof StudentAuth !== 'undefined';
        const st = hasAuth ? StudentAuth.getStudent() : null;
        const session = hasAuth ? StudentAuth.get() : null;

        if (!st) {
            a.innerHTML = `
                <div class="prof-page">
                    <div class="qbox" style="text-align:center;max-width:480px;margin:24px auto">
                        <h2 style="margin:0 0 8px">Ruang Profil Siswa</h2>
                        <p class="sub" style="margin-bottom:18px">${session && session.email ? 'Lengkapi kelas &amp; namamu terlebih dahulu untuk membuka profil.' : 'Masuk dengan akun Google untuk melihat koleksi kuis, lencana pencapaian, dan catatan belajarmu.'}</p>
                        <button type="button" class="btn" onclick="openStudentLoginModal()">${session && session.email ? 'Lengkapi Profil' : 'Masuk dengan Google'}</button>
                    </div>
                </div>`;
            return;
        }

        const pic = st.picture || (session && session.picture) || '';
        const klsLabel = /^kelas\b/i.test(st.kelas) ? st.kelas : `Kelas ${st.kelas}`;
        const noteKey = `fisika_notes_${st.email}`;
        let savedNote = '';
        try { savedNote = localStorage.getItem(noteKey) || ''; } catch (e) {}

        a.innerHTML = `
            <div class="prof-page">
                <div class="prof-hero">
                    <div class="prof-hero-left">
                        ${renderStudentAvatar(pic, st.nama, 'prof-avatar')}
                        <div style="min-width:0">
                            <h1 class="prof-name">${esc(st.nama)}</h1>
                            <div class="prof-meta">${esc(klsLabel)} · ${esc(st.email)}</div>
                        </div>
                    </div>
                    <div class="prof-hero-menu-wrap">
                        <button type="button" class="prof-hero-menu-btn" id="prof_hero_menu_btn" aria-label="Opsi akun" title="Opsi akun">⋮</button>
                        <div class="prof-hero-menu-pop" id="prof_hero_menu_pop" hidden>
                            <button type="button" class="prof-hero-menu-item danger" id="prof_hero_logout_btn">Keluar Akun</button>
                        </div>
                    </div>
                </div>

                <div id="prof_stats_area" aria-hidden="true">
                    <div class="prof-stats">
                        ${Array.from({ length: 4 }, () => `
                            <div class="prof-stat">
                                <div class="sk-box" style="height:12px;width:62%;border-radius:6px"></div>
                                <div class="sk-box" style="height:26px;width:48%;border-radius:8px;margin-top:4px"></div>
                            </div>
                        `).join('')}
                    </div>
                    <div class="prof-section">
                        <div class="prof-section-head">
                            <div class="sk-box" style="height:18px;width:180px;border-radius:7px"></div>
                            <div class="sk-box" style="height:14px;width:64px;border-radius:6px"></div>
                        </div>
                        <div class="prof-badges prof-badges-2">
                            ${Array.from({ length: 4 }, () => `
                                <div class="prof-badge">
                                    <div style="display:flex;align-items:center;gap:10px">
                                        <div class="sk-box" style="width:28px;height:28px;border-radius:8px;flex-shrink:0"></div>
                                        <div style="flex:1;display:flex;flex-direction:column;gap:5px">
                                            <div class="sk-box" style="height:14px;width:55%;border-radius:6px"></div>
                                            <div class="sk-box" style="height:11px;width:40%;border-radius:5px"></div>
                                        </div>
                                    </div>
                                    <div class="sk-box" style="height:6px;width:100%;border-radius:999px"></div>
                                    <div class="sk-box" style="height:11px;width:50%;border-radius:5px"></div>
                                </div>
                            `).join('')}
                        </div>
                    </div>
                    <div class="prof-section">
                        <div class="prof-section-head">
                            <div class="sk-box" style="height:18px;width:190px;border-radius:7px"></div>
                        </div>
                        <div class="prof-collection">
                            ${Array.from({ length: 2 }, () => `
                                <div class="prof-item">
                                    <div style="flex:1;display:flex;flex-direction:column;gap:6px">
                                        <div class="sk-box" style="height:14px;width:48%;border-radius:6px"></div>
                                        <div class="sk-box" style="height:11px;width:32%;border-radius:5px"></div>
                                    </div>
                                    <div class="sk-box" style="height:26px;width:76px;border-radius:999px"></div>
                                </div>
                            `).join('')}
                        </div>
                    </div>
                </div>

                <div class="prof-section">
                    <div class="prof-section-head">
                        <h3>Catatan Belajar Pribadi</h3>
                        <span id="prof_note_status" class="prof-note-status"></span>
                    </div>
                    <textarea id="prof_note_input" class="prof-notes" rows="4" placeholder="Tulis rumus penting, ringkasan, atau target belajarmu di sini...">${esc(savedNote)}</textarea>
                </div>

            </div>
        `;

        const menuBtn = document.getElementById('prof_hero_menu_btn');
        const menuPop = document.getElementById('prof_hero_menu_pop');
        const menuLogout = document.getElementById('prof_hero_logout_btn');
        if (menuBtn && menuPop) {
            menuBtn.onclick = (e) => {
                e.stopPropagation();
                menuPop.hidden = !menuPop.hidden;
            };
            document.addEventListener('click', (ev) => {
                if (!menuPop.hidden && !menuPop.contains(ev.target) && ev.target !== menuBtn) {
                    menuPop.hidden = true;
                }
            });
        }
        if (menuLogout) {
            menuLogout.onclick = () => {
                if (menuPop) menuPop.hidden = true;
                confirmStudentLogout(() => { location.hash = '#home'; });
            };
        }

        const noteEl = document.getElementById('prof_note_input');
        const noteStatus = document.getElementById('prof_note_status');
        if (noteEl) {
            noteEl.oninput = () => {
                try { localStorage.setItem(noteKey, noteEl.value); } catch (e) {}
                if (noteStatus) noteStatus.textContent = '✓ Tersimpan otomatis';
            };
        }

        const hasCached = profResultsCache !== null && profResultsEmail === st.email;
        if (hasCached) {
            renderProfilStatsArea(profResultsCache, profTugasCache || []);
        }

        Promise.all([
            StudentAuth.getMyResults().catch(() => []),
            typeof TugasAPI !== 'undefined' ? TugasAPI.mySubmissions().catch(() => []) : Promise.resolve([])
        ]).then(([rows, tRows]) => {
            profResultsCache = rows || [];
            profTugasCache = tRows || [];
            profResultsEmail = st.email;
            if (typeof syncMyTugasCacheFromExternal === 'function') {
                syncMyTugasCacheFromExternal(st.email, profTugasCache);
            }
            renderProfilStatsArea(profResultsCache, profTugasCache);
        });
    }

    function quizIntro(q) {
        const a = document.getElementById('app');
        const durasiMenit = getQuizDurasiMenit(q);
        const durasiText = durasiMenit === 0
            ? 'Tanpa batas waktu'
            : `${durasiMenit} menit`;
        const klsList = getSortedKelasList();
        const savedKls = sessionStorage.getItem('siswa_kelas') || '';
        const savedNama = sessionStorage.getItem('siswa_nama') || '';

        const kelasField = klsList.length
            ? `<select id="q_kelas">
                <option value="">-- Pilih Kelas --</option>
                ${klsList.map(k => `<option value="${esc(k)}" ${savedKls === k ? 'selected' : ''}>${esc(/^kelas\b/i.test(k) ? k : 'Kelas ' + k)}</option>`).join('')}
            </select>`
            : `<input id="q_kelas" value="${esc(savedKls)}" placeholder="Contoh: X A">`;

        const hasAuth = typeof StudentAuth !== 'undefined';
        const linkedStudent = hasAuth ? StudentAuth.getStudent() : null;
        const rawSession = hasAuth ? StudentAuth.get() : null;

        let identSectionHtml = '';
        let startBtnHtml = `<button id="q_start_btn" class="btn" style="width:100%;padding:14px;font-size:16px;text-align:center" onclick="startQuiz('${q.id}')">Mulai ${q.examMode ? 'Ujian' : 'Kuis'} Sekarang →</button>`;

        if (linkedStudent) {
            const klsTxt = /^kelas\b/i.test(linkedStudent.kelas) ? linkedStudent.kelas : `Kelas ${linkedStudent.kelas}`;
            identSectionHtml = `
                <div class="student-ident-box">
                    <div>
                        <div style="font-size:12px;color:var(--text-muted);font-weight:600">Masuk sebagai</div>
                        <div style="font-size:15px;font-weight:700;color:var(--text)">${esc(linkedStudent.nama)} · ${esc(klsTxt)}</div>
                        <div style="font-size:12px;color:var(--text-muted)">${esc(linkedStudent.email)}</div>
                    </div>
                </div>`;
        } else if (rawSession && rawSession.email) {
            identSectionHtml = buildBindFormHtml('intro');
            startBtnHtml = '';
        } else {
            identSectionHtml = `
                <div id="q_google_gate" class="student-gate-box">
                    <div style="font-size:13.5px;font-weight:600;color:var(--text);margin-bottom:10px">Masuk dengan akun Google untuk mulai ${q.examMode ? 'ujian' : 'kuis'}</div>
                    <div id="gsi_intro_slot" style="display:flex;justify-content:center;min-height:44px"></div>
                </div>
                <div id="q_manual_fallback" style="display:none">
                    <div class="form-grid-2" style="margin-bottom:14px">
                        <div>
                            <label style="margin-top:0">Kelas</label>
                            ${kelasField}
                        </div>
                        <div>
                            <label style="margin-top:0">Nama Lengkap</label>
                            <input id="q_nama" value="${esc(savedNama)}" placeholder="Ketik nama lengkapmu...">
                        </div>
                    </div>
                </div>`;
            startBtnHtml = `<button id="q_start_btn" class="btn" style="width:100%;padding:14px;font-size:16px;text-align:center;display:none" onclick="startQuiz('${q.id}')">Mulai ${q.examMode ? 'Ujian' : 'Kuis'} Sekarang →</button>`;
        }

        const linkedMateriIntro = (D.materi || []).find(m => m.quizId === q.id && m.gambar && String(m.gambar).trim());
        const coverIntro = (q.gambar && String(q.gambar).trim()) || (linkedMateriIntro && String(linkedMateriIntro.gambar).trim()) || '';
        const introIcon = getQuizTopicIcon(q.topik);
        const introBgHtml = coverIntro
            ? `<div class="quiz-bg-layer quiz-intro-bg">
                <img src="${esc(coverIntro)}" alt="" loading="lazy" />
                <div class="quiz-bg-fade"></div>
            </div>`
            : `<div class="quiz-bg-layer quiz-intro-bg is-pastel" style="--qb-bg:${introIcon.bg}">
                <div class="quiz-bg-fade"></div>
            </div>`;

        a.innerHTML = `
            <div class="content-wrapper">
                <div class="qbox qbox-intro">
                    ${introBgHtml}
                    <div class="quiz-intro-content">
                    <h2 style="margin:0 0 8px;font-size:26px">${esc(q.judul)}</h2>
                    <p class="sub" style="margin-bottom:20px">${esc(q.deskripsi || 'Uji pemahaman fisikamu pada topik ini.')}</p>

                    <div class="quiz-intro-meta">
                        <span class="quiz-intro-badge">📝 ${q.soal.length} Soal</span>
                        <span class="quiz-intro-badge">⏱️ ${durasiText}</span>
                        <span class="quiz-intro-badge">${q.examMode ? '🔒 Mode Ujian' : '🎯 Mode Latihan'}</span>
                    </div>

                    ${q.examMode ? `
                    <div class="quiz-rules-box">
                        <h4>📋 Aturan Ujian</h4>
                        <ol class="quiz-rules-list">
                            <li>Jawaban masih bisa dicek &amp; diubah sebelum dikumpulkan.</li>
                            <li>Dilarang menyalin soal atau pindah tab (tercatat otomatis).</li>
                            ${durasiMenit > 0 ? `<li>Jika waktu habis, jawaban otomatis dikumpulkan.</li>` : ''}
                        </ol>
                    </div>` : ''}

                    ${identSectionHtml}
                    <div id="q_ident_err" style="display:none;color:var(--danger);font-size:13px;font-weight:600;margin-bottom:12px"></div>
                    ${startBtnHtml}
                    </div>
                </div>
            </div>`;

        if (linkedStudent && q.examMode && hasAuth) {
            const startBtn = document.getElementById('q_start_btn');
            if (startBtn) {
                StudentAuth.checkExamAttempt(q.id).then(attempted => {
                    if (attempted && document.getElementById('q_start_btn')) {
                        const b = document.getElementById('q_start_btn');
                        b.disabled = true;
                        b.textContent = 'Ujian Sudah Dikumpulkan';
                        b.style.opacity = '0.6';
                        b.style.cursor = 'not-allowed';
                        const errEl = document.getElementById('q_ident_err');
                        if (errEl) {
                            errEl.textContent = 'Akunmu sudah pernah mengumpulkan ujian ini (maksimal 1× percobaan).';
                            errEl.style.display = 'block';
                        }
                    }
                });
            }
        } else if (rawSession && rawSession.email && !linkedStudent) {
            wireBindForm('intro', () => quizIntro(q), () => quizIntro(q));
        } else if (!linkedStudent) {
            mountGoogleSignIn('gsi_intro_slot', () => quizIntro(q), () => {
                const gate = document.getElementById('q_google_gate');
                const fb = document.getElementById('q_manual_fallback');
                const sb = document.getElementById('q_start_btn');
                if (gate) gate.style.display = 'none';
                if (fb) fb.style.display = 'block';
                if (sb) sb.style.display = 'block';
            });
        }
    }

    function shuffleList(arr) {
        const a = [...arr];
        for (let i = a.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [a[i], a[j]] = [a[j], a[i]];
        }
        return a;
    }

    function startQuiz(id, retryIdent) {
        const q = D.quiz.find(x => x.id === id && x.tipe === 'native');
        if (!q) return;

        const linkedSt = (typeof StudentAuth !== 'undefined') ? StudentAuth.getStudent() : null;
        let kelas = retryIdent ? retryIdent.kelas : (linkedSt ? linkedSt.kelas : (document.getElementById('q_kelas')?.value || '').trim());
        let nama = retryIdent ? retryIdent.nama : (linkedSt ? linkedSt.nama : (document.getElementById('q_nama')?.value || '').trim());
        const errEl = document.getElementById('q_ident_err');

        if (!kelas || !nama) {
            if (errEl) {
                errEl.textContent = !kelas ? 'Silakan pilih kelas terlebih dahulu.' : 'Silakan ketik nama lengkapmu terlebih dahulu.';
                errEl.style.display = 'block';
            }
            return;
        }
        sessionStorage.setItem('siswa_kelas', kelas);
        sessionStorage.setItem('siswa_nama', nama);

        let soalList = (q.soal || []).map(s => {
            let opts = s.o.map((text, k) => ({ text, ok: k === s.a }));
            if (q.acakOpsi) opts = shuffleList(opts);
            return { q: s.q, e: s.e || '', o: opts.map(x => x.text), a: opts.findIndex(x => x.ok) };
        });
        if (q.acakSoal) soalList = shuffleList(soalList);
        clearQuizTimer();
        const durasiMenit = getQuizDurasiMenit(q);
        const endAt = durasiMenit > 0 ? Date.now() + durasiMenit * 60 * 1000 : null;
        run = { q: { ...q, soal: soalList }, i: 0, ans: [], lock: false, kelas, nama, saved: false, streak: 0, maxStreak: 0, startedAt: Date.now(), endAt, timerId: null, timedOut: false, examMode: !!q.examMode, tabSwitches: 0, lastBlurAt: 0 };
        startQuizTimer();
        step();
    }

    let quizSoundOn = localStorage.getItem('fisika_quiz_sound') !== '0';

    function toggleQuizSound() {
        quizSoundOn = !quizSoundOn;
        localStorage.setItem('fisika_quiz_sound', quizSoundOn ? '1' : '0');
        const btn = document.getElementById('q_sound_btn');
        if (btn) btn.textContent = quizSoundOn ? '🔊 Suara' : '🔇 Bisukan';
    }

    function quizSfx(type) {
        if (!quizSoundOn) return;
        try {
            const AC = window.AudioContext || window.webkitAudioContext;
            if (!AC) return;
            const ctx = new AC();
            const now = ctx.currentTime;
            const playTone = (freq, start, dur, wave = 'sine', gainVal = 0.12) => {
                const osc = ctx.createOscillator();
                const g = ctx.createGain();
                osc.type = wave;
                osc.frequency.setValueAtTime(freq, start);
                g.gain.setValueAtTime(gainVal, start);
                g.gain.exponentialRampToValueAtTime(0.001, start + dur);
                osc.connect(g);
                g.connect(ctx.destination);
                osc.start(start);
                osc.stop(start + dur);
            };
            if (type === 'ok') {
                playTone(523.25, now, 0.12, 'triangle', 0.14);
                playTone(659.25, now + 0.08, 0.18, 'triangle', 0.14);
            } else if (type === 'bad') {
                playTone(220, now, 0.14, 'sawtooth', 0.07);
                playTone(175, now + 0.1, 0.2, 'sawtooth', 0.07);
            } else if (type === 'win') {
                [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => playTone(f, now + idx * 0.09, 0.25, 'triangle', 0.13));
            }
            setTimeout(() => ctx.close().catch(() => {}), 900);
        } catch {}
    }

    function launchConfetti() {
        const wrap = document.createElement('div');
        wrap.className = 'quiz-confetti';
        const colors = ['#0891b2', '#22c55e', '#f59e0b', '#ec4899', '#6366f1', '#14b8a6'];
        for (let c = 0; c < 36; c++) {
            const p = document.createElement('span');
            p.style.left = `${Math.random() * 100}%`;
            p.style.background = colors[c % colors.length];
            p.style.animationDelay = `${Math.random() * 0.45}s`;
            p.style.animationDuration = `${1.3 + Math.random() * 0.9}s`;
            wrap.appendChild(p);
        }
        document.body.appendChild(wrap);
        setTimeout(() => wrap.remove(), 2600);
    }

    function step() {
        const a = document.getElementById('app');
        const { q, i } = run;

        if (i >= q.soal.length) {
            clearQuizTimer();
            closeExamWarnModal();
            closeExamNavModal();
            const benar = run.ans.filter((v, k) => v === q.soal[k].a).length;
            const pct = Math.round((benar / q.soal.length) * 100);
            const showScore = !run.examMode && q.tampilkanHasil !== false;
            const klsLabel = /^kelas\b/i.test(run.kelas) ? run.kelas : `Kelas ${run.kelas}`;
            const badge = run.timedOut
                ? '⏰ Waktu Habis'
                : (pct === 100 ? '🏆 Sempurna!' : pct >= 80 ? '🔥 Keren Banget!' : pct >= 60 ? '👍 Mantap!' : '💪 Ayo Coba Lagi!');
            const ringColor = pct >= 80 ? '#16a34a' : pct >= 60 ? '#0891b2' : '#d97706';
            const ringTrack = pct >= 80 ? '#dcfce7' : pct >= 60 ? '#cffafe' : '#fef3c7';
            const motivMsg = pct === 100
                ? 'Luar biasa, semua soal berhasil kamu jawab tepat!'
                : pct >= 80
                    ? 'Hasil yang sangat bagus, terus pertahankan!'
                    : pct >= 60
                        ? 'Sudah cukup baik, ulangi sekali lagi biar makin mantap.'
                        : 'Jangan menyerah — pelajari lagi materinya lalu coba ulang!';
            const elapsedSec = Math.max(1, Math.round((Date.now() - (run.startedAt || Date.now())) / 1000));
            const elapsedLabel = elapsedSec >= 60
                ? `${Math.floor(elapsedSec / 60)}m ${elapsedSec % 60}d`
                : `${elapsedSec} dtk`;
            const mapTilesHtml = q.soal.map((item, idx) => {
                const isOk = run.ans[idx] === item.a;
                return `<button type="button" class="qr-dot ${isOk ? 'ok' : 'bad'}" data-qidx="${idx}" title="Soal ${idx + 1}: ${isOk ? 'Benar' : 'Kurang tepat'}">${idx + 1}</button>`;
            }).join('');
            const ringR = 54;
            const ringCirc = +(2 * Math.PI * ringR).toFixed(2);

            a.innerHTML = `
                <div class="content-wrapper">
                    <div class="qbox qbox-enter qr-card">
                        ${showScore || run.timedOut ? `<div class="quiz-result-badge">${badge}</div>` : ''}
                        <h2 style="margin-bottom:4px">${esc(q.judul)} ${run.timedOut ? 'berakhir' : 'selesai'}</h2>
                        <p class="sub" style="margin-bottom:18px">${esc(run.nama)} · ${esc(klsLabel)}</p>
                        ${showScore
                            ? `
                            <div class="qr-ring-wrap">
                                <svg class="qr-ring-svg" viewBox="0 0 132 132" aria-hidden="true">
                                    <circle cx="66" cy="66" r="${ringR}" fill="none" stroke="${ringTrack}" stroke-width="11"/>
                                    <circle id="q_score_arc" cx="66" cy="66" r="${ringR}" fill="none" stroke="${ringColor}" stroke-width="11" stroke-linecap="round" stroke-dasharray="${ringCirc}" stroke-dashoffset="${ringCirc}" transform="rotate(-90 66 66)"/>
                                </svg>
                                <div class="qr-ring-center">
                                    <div class="qr-score-num" id="q_score_num" style="color:${ringColor}">0</div>
                                    <div class="qr-score-sub">SKOR</div>
                                </div>
                            </div>
                            <p class="qr-motiv">${motivMsg}</p>
                            <div class="qr-stats-grid">
                                <div class="qr-stat-box">
                                    <div class="qr-stat-val">${benar}/${q.soal.length}</div>
                                    <div class="qr-stat-lbl">Benar</div>
                                </div>
                                <div class="qr-stat-box">
                                    <div class="qr-stat-val">${elapsedLabel}</div>
                                    <div class="qr-stat-lbl">Waktu</div>
                                </div>
                                <div class="qr-stat-box">
                                    <div class="qr-stat-val">${run.maxStreak >= 2 ? `🔥 ${run.maxStreak}x` : `${run.maxStreak}x`}</div>
                                    <div class="qr-stat-lbl">Streak</div>
                                </div>
                            </div>
                            <div class="qr-map-wrap">
                                <div class="qr-map-lbl">Ringkasan Jawaban</div>
                                <div class="qr-map-grid" id="qr_map_grid">${mapTilesHtml}</div>
                                <div class="qr-preview" id="qr_preview" style="display:none"></div>
                            </div>`
                            : `
                            <div style="width:56px;height:56px;margin:6px auto 14px;border-radius:50%;background:#dcfce7;color:#16a34a;display:flex;align-items:center;justify-content:center;font-size:26px">✓</div>
                            <p class="sub" style="margin:0">Jawabanmu sudah diterima dan tercatat oleh guru.</p>`
                        }
                        <div class="qr-actions">
                            ${run.examMode ? '' : `<button class="btn" id="q_retry_btn">Ulangi Kuis</button>`}
                            <a class="btn${run.examMode ? '' : ' ghost'}" href="${isLinkOnlyQuiz(q) ? '#home' : '#quiz'}">Selesai</a>
                        </div>
                    </div>
                    <div id="q_review_wrap" style="display:none;margin-top:18px"></div>
                </div>`;

            const revBtn = document.getElementById('q_review_btn');
            const revWrap = document.getElementById('q_review_wrap');
            if (revBtn && revWrap) {
                revBtn.onclick = () => {
                    const open = revWrap.style.display === 'none';
                    if (open && !revWrap.innerHTML) {
                        revWrap.innerHTML = q.soal.map((item, idx) => {
                            const ansIdx = run.ans[idx];
                            const isOk = ansIdx === item.a;
                            const pickedText = ansIdx !== undefined && item.o[ansIdx] !== undefined ? renderMathText(item.o[ansIdx]) : '<i>Tidak dijawab</i>';
                            const keyText = renderMathText(item.o[item.a] || '');
                            return `<div class="qbox" style="padding:18px 22px;margin-bottom:12px">
                                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px">
                                    <span style="font-size:12.5px;font-weight:700;color:var(--text-muted)">Soal ${idx + 1}</span>
                                    <span style="font-size:12px;font-weight:700;padding:2px 9px;border-radius:999px;background:${isOk ? '#dcfce7' : '#fee2e2'};color:${isOk ? '#15803d' : '#b91c1c'}">${isOk ? '✓ Benar' : '✕ Kurang tepat'}</span>
                                </div>
                                <div style="font-size:15px;font-weight:600;line-height:1.55;margin-bottom:10px">${renderMathText(item.q)}</div>
                                <div style="font-size:13.5px;color:var(--text-muted);margin-bottom:4px">Jawabanmu: <b style="color:${isOk ? '#15803d' : '#b91c1c'}">${pickedText}</b></div>
                                ${!isOk ? `<div style="font-size:13.5px;color:var(--text-muted);margin-bottom:4px">Kunci: <b style="color:#15803d">${keyText}</b></div>` : ''}
                                ${item.e ? `<div class="exp ${isOk ? 'ok' : 'bad'}" style="margin-top:8px">${renderMathText(item.e)}</div>` : ''}
                            </div>`;
                        }).join('');
                    }
                    revWrap.style.display = open ? 'block' : 'none';
                    revBtn.textContent = open ? 'Tutup Pembahasan' : 'Lihat Pembahasan';
                };
            }

            const mapGrid = document.getElementById('qr_map_grid');
            const previewEl = document.getElementById('qr_preview');
            if (mapGrid && previewEl) {
                let activeIdx = -1;
                const openPreview = (idx, allowToggle = true) => {
                    const btns = mapGrid.querySelectorAll('.qr-dot');
                    btns.forEach(b => b.classList.remove('is-active'));
                    if (allowToggle && activeIdx === idx) {
                        activeIdx = -1;
                        previewEl.style.display = 'none';
                        previewEl.innerHTML = '';
                        return;
                    }
                    activeIdx = idx;
                    const targetBtn = mapGrid.querySelector(`.qr-dot[data-qidx="${idx}"]`);
                    if (targetBtn) targetBtn.classList.add('is-active');
                    const item = q.soal[idx];
                    const ansIdx = run.ans[idx];
                    const isOk = ansIdx === item.a;
                    const pickedText = ansIdx !== undefined && item.o && item.o[ansIdx] !== undefined
                        ? renderMathText(item.o[ansIdx])
                        : '<i>Tidak dijawab</i>';
                    previewEl.innerHTML = `
                        <div class="qr-prev-head">
                            <span>Soal ${idx + 1}</span>
                            <span class="qr-prev-badge ${isOk ? 'ok' : 'bad'}">${isOk ? '✓ Benar' : '✕ Kurang tepat'}</span>
                        </div>
                        <div class="qr-prev-q">${renderMathText(item.q)}</div>
                        <div class="qr-prev-ans">Jawabanmu: <b style="color:${isOk ? '#15803d' : '#b91c1c'}">${pickedText}</b></div>
                    `;
                    previewEl.style.display = 'block';
                };
                mapGrid.querySelectorAll('.qr-dot').forEach(btn => {
                    btn.onclick = () => openPreview(Number(btn.getAttribute('data-qidx')), true);
                });
                const firstWrong = q.soal.findIndex((item, idx) => run.ans[idx] !== item.a);
                if (q.soal.length) openPreview(firstWrong >= 0 ? firstWrong : 0, false);
            }

            const retryBtn = document.getElementById('q_retry_btn');
            if (retryBtn) retryBtn.onclick = () => startQuiz(q.id, { kelas: run.kelas, nama: run.nama });

            if (showScore) {
                const numEl = document.getElementById('q_score_num');
                const arcEl = document.getElementById('q_score_arc');
                if (arcEl) {
                    const targetOffset = +(ringCirc * (1 - pct / 100)).toFixed(2);
                    requestAnimationFrame(() => {
                        arcEl.style.transition = 'stroke-dashoffset 0.75s cubic-bezier(0.22, 1, 0.36, 1)';
                        arcEl.style.strokeDashoffset = String(targetOffset);
                    });
                }
                let cur = 0;
                const inc = Math.max(1, Math.ceil(pct / 22));
                const timer = setInterval(() => {
                    cur = Math.min(pct, cur + inc);
                    if (numEl) numEl.textContent = cur;
                    if (cur >= pct) clearInterval(timer);
                }, 24);
                if (pct >= 70) {
                    quizSfx('win');
                    launchConfetti();
                }
            }

            saveQuizAttempt();
            return;
        }

        const s = q.soal[i];
        const isExam = !!run.examMode;
        const segs = q.soal.map((item, idx) => {
            if (isExam) {
                if (idx === i) return `<span class="q-seg now"></span>`;
                if (run.ans[idx] !== undefined) return `<span class="q-seg done"></span>`;
                return `<span class="q-seg"></span>`;
            }
            if (idx < i) return `<span class="q-seg ${run.ans[idx] === item.a ? 'ok' : 'bad'}"></span>`;
            if (idx === i) return `<span class="q-seg now"></span>`;
            return `<span class="q-seg"></span>`;
        }).join('');

        const curPicked = run.ans[i];
        const examNavHtml = isExam
            ? `<div class="quiz-fb-actions" style="justify-content:space-between;gap:10px;margin-top:18px">
                ${i > 0 ? `<button type="button" class="btn ghost" id="q_prev_btn">← Sebelumnya</button>` : `<span></span>`}
                <button type="button" class="btn" id="nx">${i + 1 < q.soal.length ? 'Berikutnya →' : 'Kumpulkan Jawaban →'}</button>
            </div>`
            : `<div id="fb"></div>`;

        window.scrollTo({ top: 0, behavior: 'smooth' });
        a.innerHTML = `
            <div class="content-wrapper">
                <div class="qbox qbox-enter${isExam ? ' exam-mode' : ''}">
                    ${isExam ? `
                    <div class="quiz-head" style="display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:8px">
                        <span class="quiz-step-pill" style="white-space:nowrap;justify-self:start">Soal ${i + 1} / ${q.soal.length}</span>
                        <div style="justify-self:center">
                            ${run.endAt ? `<span id="q_timer" style="display:inline-flex;align-items:center;padding:4px 11px;border-radius:999px;background:var(--bg);border:1px solid var(--border);font-size:12.5px;font-weight:700;font-variant-numeric:tabular-nums;color:var(--text);white-space:nowrap">⏱ ${formatTimer((run.endAt - Date.now()) / 1000)}</span>` : ''}
                        </div>
                        <div style="justify-self:end">
                            <button type="button" class="quiz-sound-btn" onclick="openExamNavModal()" style="display:inline-flex;align-items:center;gap:5px;white-space:nowrap" title="Navigasi Soal">
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>
                                <span>Navigasi</span>
                            </button>
                        </div>
                    </div>` : `
                    <div class="quiz-head" style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:nowrap">
                        <span class="quiz-step-pill" style="white-space:nowrap">Soal ${i + 1} / ${q.soal.length}</span>
                        <div class="quiz-live-stats" style="display:flex;align-items:center;gap:8px;margin-left:auto">
                            ${run.streak >= 2 ? `<span class="quiz-streak-pill" id="q_streak">🔥 ${run.streak}x Streak</span>` : `<span class="quiz-streak-pill" id="q_streak" style="display:none"></span>`}
                            ${run.endAt ? `<span id="q_timer" style="display:inline-flex;align-items:center;padding:4px 10px;border-radius:999px;background:var(--bg);border:1px solid var(--border);font-size:12.5px;font-weight:700;font-variant-numeric:tabular-nums;color:var(--text);white-space:nowrap">⏱ ${formatTimer((run.endAt - Date.now()) / 1000)}</span>` : ''}
                            <button type="button" class="quiz-sound-btn" id="q_sound_btn" style="white-space:nowrap" onclick="toggleQuizSound()">${quizSoundOn ? '🔊 Suara' : '🔇 Bisukan'}</button>
                        </div>
                    </div>`}
                    ${isExam ? '' : `<div class="q-segs">${segs}</div>`}
                    <div class="quiz-question">${renderMathText(s.q)}</div>
                    <div class="quiz-opts">
                        ${s.o.map((o, k) => `<button class="opt${isExam && curPicked === k ? ' picked' : ''}" data-k="${k}"><span class="opt-text">${renderMathText(o)}</span><span class="opt-mark">${isExam && curPicked === k ? '●' : ''}</span></button>`).join('')}
                    </div>
                    ${examNavHtml}
                </div>
            </div>`;

        updateTimerUI();
        if (isExam) {
            const prevBtn = document.getElementById('q_prev_btn');
            if (prevBtn) prevBtn.onclick = () => { if (run.i > 0) { run.i--; step(); } };
            const nxBtn = document.getElementById('nx');
            if (nxBtn) nxBtn.onclick = () => {
                if (i + 1 >= q.soal.length) {
                    const belum = q.soal.filter((_, idx) => run.ans[idx] === undefined).length;
                    showExamSubmitModal(belum, () => {
                        run.i++;
                        step();
                    });
                    return;
                }
                run.i++;
                step();
            };
        }

        a.querySelectorAll('.opt').forEach(b => {
            b.onclick = () => {
                const k = +b.dataset.k;
                if (isExam) {
                    const nextAns = run.ans[i] === k ? undefined : k;
                    run.ans[i] = nextAns;
                    a.querySelectorAll('.opt').forEach((x, j) => {
                        const isPicked = nextAns === j;
                        x.classList.toggle('picked', isPicked);
                        const mk = x.querySelector('.opt-mark');
                        if (mk) mk.textContent = isPicked ? '●' : '';
                    });
                    return;
                }
                if (run.lock) return;
                run.lock = true;
                const isOk = k === s.a;
                run.ans[i] = k;

                if (isOk) {
                    run.streak++;
                    run.maxStreak = Math.max(run.maxStreak, run.streak);
                    quizSfx('ok');
                } else {
                    run.streak = 0;
                    quizSfx('bad');
                }

                const curSeg = a.querySelector('.q-seg.now');
                if (curSeg) curSeg.className = `q-seg ${isOk ? 'ok' : 'bad'}`;
                const streakEl = document.getElementById('q_streak');
                if (streakEl) {
                    if (run.streak >= 2) {
                        streakEl.textContent = `🔥 ${run.streak}x Streak`;
                        streakEl.style.display = 'inline-flex';
                        streakEl.classList.remove('pop');
                        void streakEl.offsetWidth;
                        streakEl.classList.add('pop');
                    } else {
                        streakEl.style.display = 'none';
                    }
                }

                a.querySelectorAll('.opt').forEach((x, j) => {
                    x.disabled = true;
                    const mark = x.querySelector('.opt-mark');
                    if (j === s.a) {
                        x.classList.add('ok');
                        if (mark) mark.textContent = '✓';
                    } else if (j === k) {
                        x.classList.add('bad');
                        if (mark) mark.textContent = '✕';
                    } else {
                        x.classList.add('dim');
                    }
                });

                const praise = isOk
                    ? (run.streak >= 3 ? `🔥 Streak ${run.streak}x! Benar!` : 'Benar!')
                    : 'Kurang tepat.';
                const expHtml = s.e
                    ? `<div class="exp ${isOk ? 'ok' : 'bad'}"><b>${praise}</b> ${renderMathText(s.e)}</div>`
                    : `<div class="exp ${isOk ? 'ok' : 'bad'}"><b>${praise}</b></div>`;
                const nxLabel = i + 1 < q.soal.length ? 'Soal berikutnya →' : 'Lihat hasil →';
                const fbEl = document.getElementById('fb');
                fbEl.className = `quiz-fb-drawer is-open ${isOk ? 'is-ok' : 'is-bad'}`;
                fbEl.innerHTML = `${expHtml}<div class="quiz-fb-actions"><button class="btn" id="nx">${nxLabel}</button></div>`;

                if (window.innerWidth <= 768) {
                    requestAnimationFrame(() => {
                        const qboxEl = fbEl.closest('.qbox');
                        if (qboxEl) {
                            qboxEl.style.marginBottom = `${fbEl.offsetHeight + 16}px`;
                        }
                    });
                }

                document.getElementById('nx').onclick = () => {
                    run.i++;
                    run.lock = false;
                    step();
                };
            };
        });
    }

    document.addEventListener('keydown', e => {
        if (!run || !document.querySelector('.quiz-opts')) return;
        if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
        if (run.lock) {
            if (e.key === 'Enter' || e.key === ' ') {
                const nx = document.getElementById('nx');
                if (nx) { e.preventDefault(); nx.click(); }
            }
            return;
        }
        const key = e.key.toUpperCase();
        const idx = key >= 'A' && key <= 'Z' ? key.charCodeAt(0) - 65 : (key >= '1' && key <= '9' ? +key - 1 : -1);
        if (idx >= 0) {
            const btn = document.querySelector(`.quiz-opts .opt[data-k="${idx}"]`);
            if (btn) btn.click();
        }
    });

    /* -------------------------
    BOOT
    ------------------------- */
    shell(null, [
        ['Beranda',  '#home',     'home'],
        ['Materi',   '#materi',   'materi'],
        ['Quiz',     '#quiz',     'quiz'],
        ['Tugas <span class="nav-tugas-badge" hidden></span>', '#tugas', 'tugas'],
    ]);

    document.body.insertAdjacentHTML('beforeend', `
        <nav class="mobile-bottom-nav" id="mobile_bottom_nav" aria-label="Navigasi utama">
            <a href="#home">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 9.5L12 3l9 6.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1V9.5z"/></svg>
                <span>Beranda</span>
            </a>
            <a href="#materi">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>
                <span>Materi</span>
            </a>
            <a href="#quiz">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="4"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
                <span>Quiz</span>
            </a>
            <a href="#tugas">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="22 12 16 12 14 15 10 15 8 12 2 12"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/></svg>
                <span>Tugas</span>
                <span class="nav-tugas-badge" hidden></span>
            </a>
        </nav>
    `);

    if (typeof loadMyTugasSubmissions === 'function') loadMyTugasSubmissions(false);

    footer();
    updateStudentNavAuth();
    if (typeof StudentAuth !== 'undefined') StudentAuth.onChange(updateStudentNavAuth);

    let ignoreNextHash = false;
    const QUIZ_LEAVE_MSG = 'Kuis masih berlangsung. Jika kamu keluar sekarang, jawabanmu akan langsung disimpan dan dihitung sebagai 1 percobaan. Yakin ingin keluar?';

    function isQuizInProgress() {
        return !!(run && run.q && run.i < run.q.soal.length);
    }

    function saveQuizAttempt() {
        if (!run || !run.q || run.saved || typeof NilaiDB === 'undefined') return;
        run.saved = true;
        const total = run.q.soal.length || 1;
        const benar = run.ans.filter((v, k) => v === run.q.soal[k].a).length;
        const skor = Math.round((benar / total) * 100);
        NilaiDB.submit({
            quiz_id: run.q.id,
            quiz_judul: run.q.judul,
            kelas: run.kelas,
            nama: run.nama,
            benar,
            total,
            skor,
            tab_switches: run.tabSwitches || 0
        });
    }

    document.addEventListener('click', e => {
        if (!isQuizInProgress()) return;
        const link = e.target.closest('a[href]');
        if (!link) return;
        const href = link.getAttribute('href') || '';
        if (!href || href.startsWith('javascript:')) return;
        if (!safeExamConfirm(QUIZ_LEAVE_MSG)) {
            e.preventDefault();
            e.stopPropagation();
        } else {
            clearQuizTimer();
            saveQuizAttempt();
            run = null;
        }
    }, true);

    addEventListener('hashchange', () => {
        if (ignoreNextHash) {
            ignoreNextHash = false;
            return;
        }
        if (isQuizInProgress() && location.hash !== `#quiz/${run.q.id}`) {
            if (!safeExamConfirm(QUIZ_LEAVE_MSG)) {
                ignoreNextHash = true;
                location.hash = `#quiz/${run.q.id}`;
                return;
            }
            saveQuizAttempt();
        }
        route();
    });

    addEventListener('beforeunload', e => {
        if (!isQuizInProgress()) return;
        e.preventDefault();
        e.returnValue = '';
    });

    addEventListener('pagehide', () => {
        if (isQuizInProgress()) saveQuizAttempt();
    });

    route();

    /* Auto-Sync Ringan Halaman Siswa (cek versi saat balik tab & pindah menu dengan cooldown) */
    const SiswaAutoSync = {
        STATE_COOLDOWN_MS: 45000,
        TUGAS_COOLDOWN_MS: 20000,
        _lastStateCheck: 0,
        _lastTugasCheck: 0,
        _stateVer: null,
        _checking: false,

        seedBaseline() {
            this._lastStateCheck = Date.now();
            if (typeof NeonDB !== 'undefined' && NeonDB.lastStateVersion) {
                this._stateVer = NeonDB.lastStateVersion;
            }
        },

        canRedraw(page) {
            if (isQuizInProgress()) return false;
            if (page === 'simulasi') return false;
            if (
                document.querySelector(
                    '#student_login_modal, #student_logout_modal, #exam_nav_modal, #exam_submit_modal, #exam_warn_modal, #tg_success_modal'
                )
            ) {
                return false;
            }
            if (
                typeof tugasPendingFiles !== 'undefined' &&
                (tugasPendingFiles.length > 0 || (typeof tugasEditResubmitId !== 'undefined' && tugasEditResubmitId !== null))
            ) {
                return false;
            }
            const ae = document.activeElement;
            if (ae && ae.matches('input, textarea, select')) return false;
            return true;
        },

        async check(reason = 'nav', pageArg = '', idArg = '') {
            if (document.hidden || this._checking || isQuizInProgress()) return;
            const [hashPage = 'home', hashId] = (location.hash || '#home').slice(1).split('/');
            const page = pageArg || hashPage || 'home';
            const id = idArg !== '' ? idArg : hashId;
            if (page === 'simulasi') return;

            const now = Date.now();
            const shouldCheckState = (now - this._lastStateCheck) >= this.STATE_COOLDOWN_MS;
            const hasLinkedStudent = typeof StudentAuth !== 'undefined' && StudentAuth.isLinked();
            const shouldCheckTugas =
                hasLinkedStudent &&
                typeof loadMyTugasSubmissions === 'function' &&
                (page === 'tugas' || page === 'home' || reason === 'focus') &&
                (now - this._lastTugasCheck) >= this.TUGAS_COOLDOWN_MS;

            if (!shouldCheckState && !shouldCheckTugas) return;

            this._checking = true;
            try {
                if (shouldCheckState && typeof NeonDB !== 'undefined' && typeof NeonDB.checkVersions === 'function') {
                    this._lastStateCheck = now;
                    const v = await NeonDB.checkVersions('siswa');
                    if (v && v.state_ver) {
                        if (this._stateVer === null) {
                            this._stateVer = NeonDB.lastStateVersion || v.state_ver;
                        }
                        if (v.state_ver !== this._stateVer) {
                            const cloud = await NeonDB.pull();
                            if (cloud) {
                                cloud.topik_list = syncTopikGlobals(cloud.topik_list);
                                D = cloud;
                                enforceRegisteredStudent(cloud);
                                this._stateVer = NeonDB.lastStateVersion || v.state_ver;
                                if (typeof updateTugasBadge === 'function') updateTugasBadge();
                                if (this.canRedraw(page)) {
                                    if (page === 'materi' && !id) {
                                        updateMateriList();
                                    } else if (page === 'quiz' && !id) {
                                        updateQuizList();
                                    } else if (page === 'profil') {
                                        if (profResultsCache !== null) renderProfilStatsArea(profResultsCache, profTugasCache || []);
                                    } else if (page === 'home' || page === 'tugas') {
                                        ({ home, materi, quiz, tugas, simulasi, profil }[page] || home)(id);
                                    }
                                }
                            }
                        }
                    }
                }

                if (shouldCheckTugas) {
                    this._lastTugasCheck = now;
                    await loadMyTugasSubmissions(true);
                }
            } finally {
                this._checking = false;
            }
        }
    };

    async function syncStudentAuthFromServer(force = false) {
        if (typeof StudentAuth === 'undefined' || typeof StudentAuth.refreshSession !== 'function') return;
        const res = await StudentAuth.refreshSession(force);
        if (!res || !res.changed) return;
        if (typeof profResultsCache !== 'undefined') profResultsCache = null;
        if (typeof profTugasCache !== 'undefined') profTugasCache = null;
        if (typeof updateStudentNavAuth === 'function') updateStudentNavAuth();
        if (typeof updateTugasBadge === 'function') updateTugasBadge();
        if (typeof run === 'undefined' || !run) route();
    }

    document.addEventListener('visibilitychange', () => {
        if (!document.hidden && !isCloudSyncing) {
            SiswaAutoSync.check('focus');
            syncStudentAuthFromServer(false);
        }
    });

    syncStudentAuthFromServer(true);

    function enforceRegisteredStudent(dataObj) {
        if (typeof StudentAuth === 'undefined' || !StudentAuth.isLinked()) return false;
        const kelasMap = dataObj && dataObj.kelas_siswa;
        if (!kelasMap || typeof kelasMap !== 'object' || !Object.keys(kelasMap).length) return false;
        const st = StudentAuth.getStudent();
        if (!st || !st.kelas || !st.nama) return false;
        const kKey = Object.keys(kelasMap).find(k => String(k).trim().toLowerCase() === String(st.kelas).trim().toLowerCase());
        const list = kKey && Array.isArray(kelasMap[kKey]) ? kelasMap[kKey] : null;
        const stillExists = Boolean(list && list.some(n => String(n || '').trim().toLowerCase() === String(st.nama).trim().toLowerCase()));
        if (!stillExists) {
            StudentAuth.logout();
            if (typeof profResultsCache !== 'undefined') profResultsCache = null;
            if (typeof profTugasCache !== 'undefined') profTugasCache = null;
            if (typeof updateStudentNavAuth === 'function') updateStudentNavAuth();
            if (typeof updateTugasBadge === 'function') updateTugasBadge();
            return true;
        }
        return false;
    }

    Store.sync(cloud => {
        isCloudSyncing = false;
        if (cloud) {
            D = cloud;
            enforceRegisteredStudent(cloud);
        }
        SiswaAutoSync.seedBaseline();
        if (run) return;
        const curPage = ((location.hash || '#home').slice(1).split('/')[0]) || 'home';
        if (curPage === 'profil') {
            if (profResultsCache !== null) renderProfilStatsArea(profResultsCache, profTugasCache || []);
            return;
        }
        if (curPage === 'simulasi') return;
        route();
    });

    function closeExamNavModal() {
        const el = document.getElementById('exam_nav_modal');
        if (el) el.remove();
    }

    function jumpToExamSoal(idx) {
        if (!isQuizInProgress() || !run.examMode) return;
        if (idx < 0 || idx >= run.q.soal.length) return;
        closeExamNavModal();
        run.i = idx;
        step();
    }

    function openExamNavModal() {
        if (!isQuizInProgress() || !run.examMode) return;
        closeExamNavModal();
        const total = run.q.soal.length;
        const dijawab = run.q.soal.filter((_, idx) => run.ans[idx] !== undefined).length;
        const btns = run.q.soal.map((_, idx) => {
            const isNow = idx === run.i;
            const isDone = run.ans[idx] !== undefined;
            return `<button type="button" class="qnav-btn${isNow ? ' active' : ''}${isDone ? ' complete' : ''}" onclick="jumpToExamSoal(${idx})">${idx + 1}</button>`;
        }).join('');

        const el = document.createElement('div');
        el.id = 'exam_nav_modal';
        el.className = 'qe-modal-backdrop';
        el.onclick = (e) => { if (e.target === el) closeExamNavModal(); };
        el.innerHTML = `
            <div class="qe-modal-box" style="max-width:380px">
                <div class="qe-modal-header" style="margin-bottom:8px">
                    <h3 class="qe-modal-title">Navigasi Soal</h3>
                    <button type="button" class="qe-modal-close" onclick="closeExamNavModal()" title="Tutup">✕</button>
                </div>
                <div style="font-size:13px;color:var(--text-muted);margin-bottom:14px">${dijawab} dari ${total} soal terjawab</div>
                <div class="qe-nav-grid" style="grid-template-columns:repeat(5, 1fr)">${btns}</div>
                <div class="qe-nav-legend" style="margin-bottom:0">
                    <span><span class="qe-dot complete"></span> Dijawab</span>
                    <span><span class="qe-dot"></span> Belum</span>
                </div>
            </div>`;
        document.body.appendChild(el);
    }

    function closeExamSubmitModal() {
        const el = document.getElementById('exam_submit_modal');
        if (el) el.remove();
    }

    function showExamSubmitModal(belum, onConfirm) {
        closeExamSubmitModal();
        const el = document.createElement('div');
        el.id = 'exam_submit_modal';
        el.className = 'qe-modal-backdrop';
        el.onclick = (e) => { if (e.target === el) closeExamSubmitModal(); };
        const desc = belum
            ? `Masih ada <b>${belum}</b> soal yang belum dijawab. Yakin ingin mengumpulkan sekarang?`
            : 'Semua soal sudah terjawab. Yakin ingin mengumpulkan jawaban sekarang?';
        el.innerHTML = `
            <div class="qe-modal-box" style="max-width:380px;text-align:center">
                <h3 style="margin:0 0 8px;font-size:18px;color:var(--text)">Kumpulkan Jawaban?</h3>
                <p style="margin:0 0 20px;font-size:14px;line-height:1.55;color:var(--text-muted)">${desc}</p>
                <div style="display:flex;gap:10px;justify-content:center">
                    <button type="button" class="btn ghost" id="exam_submit_cancel" style="flex:1;justify-content:center">Periksa Lagi</button>
                    <button type="button" class="btn" id="exam_submit_ok" style="flex:1;justify-content:center">Kumpulkan</button>
                </div>
            </div>`;
        document.body.appendChild(el);
        el.querySelector('#exam_submit_cancel').onclick = closeExamSubmitModal;
        el.querySelector('#exam_submit_ok').onclick = () => {
            closeExamSubmitModal();
            if (typeof onConfirm === 'function') onConfirm();
        };
    }

    let examIgnoreBlurUntil = 0;
    function safeExamConfirm(msg) {
        examIgnoreBlurUntil = Date.now() + 60000;
        try {
            return confirm(msg);
        } finally {
            examIgnoreBlurUntil = Date.now() + 400;
        }
    }

    function closeExamWarnModal() {
        const el = document.getElementById('exam_warn_modal');
        if (el) el.remove();
    }

    function showExamWarnModal(count) {
        let el = document.getElementById('exam_warn_modal');
        if (!el) {
            el = document.createElement('div');
            el.id = 'exam_warn_modal';
            el.className = 'qe-modal-backdrop';
            el.innerHTML = `
                <div class="qe-modal-box" style="max-width:380px;text-align:center">
                    <div style="width:52px;height:52px;border-radius:50%;background:#fef3c7;color:#d97706;display:inline-flex;align-items:center;justify-content:center;font-size:26px;margin-bottom:12px">⚠️</div>
                    <h3 style="margin:0 0 8px;font-size:18px;color:var(--text)">Pindah Halaman Terdeteksi</h3>
                    <p id="exam_warn_msg" style="margin:0 0 20px;font-size:14px;line-height:1.55;color:var(--text-muted)"></p>
                    <button type="button" class="btn" style="width:100%;text-align:center" onclick="closeExamWarnModal()">Saya Mengerti</button>
                </div>`;
            document.body.appendChild(el);
        }
        const msg = el.querySelector('#exam_warn_msg');
        if (msg) {
            msg.innerHTML = `Aktivitas keluar dari halaman ujian terdeteksi (<b>${count}×</b>) dan otomatis tercatat untuk guru.`;
        }
    }

    function recordExamTabLeave() {
        if (!isQuizInProgress() || !run.examMode) return;
        if (Date.now() < examIgnoreBlurUntil) return;
        const now = Date.now();
        if (now - (run.lastBlurAt || 0) < 900) return;
        run.lastBlurAt = now;
        run.tabSwitches = (run.tabSwitches || 0) + 1;
        showExamWarnModal(run.tabSwitches);
    }

    document.addEventListener('visibilitychange', () => {
        if (document.hidden) recordExamTabLeave();
    });
    window.addEventListener('blur', recordExamTabLeave);
    document.addEventListener('contextmenu', e => {
        if (isQuizInProgress() && run.examMode && e.target.closest('.qbox.exam-mode')) e.preventDefault();
    });
    document.addEventListener('copy', e => {
        if (isQuizInProgress() && run.examMode && e.target.closest('.qbox.exam-mode')) e.preventDefault();
    });