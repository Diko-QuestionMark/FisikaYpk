/* =====================================================
   SISWA-TUGAS.JS — Pengumpulan Tugas Siswa (Foto / PDF)
   ===================================================== */

const MY_TUGAS_SUBS_STORAGE_KEY = 'fisika_my_tugas_subs_v1';

let myTugasSubsCache = [];
let myTugasSubsHydrated = false;
let myTugasSubsLoaded = false;
let myTugasSubsLoading = false;
let myTugasSubsEmail = '';
let tugasPendingFiles = []; // File[] baru yang dipilih sebelum dikirim
let tugasKeepFiles = [];    // File lama yang dipertahankan saat edit/kirim ulang
let tugasEditResubmitId = null;
let tugasListSearch = '';
let tugasListFilter = 'all'; // 'all' | 'pending' | 'submitted' | 'graded' | 'late'
let tugasFilterOpen = false;

function normTugasEmail(email) {
    return String(email || '').trim().toLowerCase();
}

function readCachedMyTugasSubs(email) {
    const norm = normTugasEmail(email);
    if (!norm) return { hit: false, items: [] };
    try {
        const raw = localStorage.getItem(MY_TUGAS_SUBS_STORAGE_KEY);
        if (!raw) return { hit: false, items: [] };
        const parsed = JSON.parse(raw);
        if (parsed && normTugasEmail(parsed.email) === norm && Array.isArray(parsed.items)) {
            return { hit: true, items: parsed.items };
        }
    } catch (e) {}
    return { hit: false, items: [] };
}

function writeCachedMyTugasSubs(email, items) {
    const norm = normTugasEmail(email);
    if (!norm) return;
    try {
        localStorage.setItem(MY_TUGAS_SUBS_STORAGE_KEY, JSON.stringify({
            email: norm,
            items: Array.isArray(items) ? items : [],
            updated_at: Date.now()
        }));
    } catch (e) {}
}

function clearCachedMyTugasSubs() {
    try { localStorage.removeItem(MY_TUGAS_SUBS_STORAGE_KEY); } catch (e) {}
}

function syncMyTugasCacheFromExternal(email, items) {
    const norm = normTugasEmail(email);
    if (!norm || !Array.isArray(items)) return;
    myTugasSubsCache = items;
    myTugasSubsEmail = norm;
    myTugasSubsHydrated = true;
    myTugasSubsLoaded = true;
    writeCachedMyTugasSubs(norm, items);
    if (typeof updateTugasBadge === 'function') updateTugasBadge();
}

function hydrateMyTugasSubsFromCache(email) {
    const norm = normTugasEmail(email);
    if (!norm) return false;
    if (myTugasSubsEmail === norm && (myTugasSubsLoaded || myTugasSubsHydrated)) return true;
    const cached = readCachedMyTugasSubs(norm);
    if (cached.hit) {
        myTugasSubsCache = cached.items;
        myTugasSubsEmail = norm;
        myTugasSubsHydrated = true;
        return true;
    }
    if (myTugasSubsEmail && myTugasSubsEmail !== norm) {
        myTugasSubsCache = [];
        myTugasSubsHydrated = false;
        myTugasSubsLoaded = false;
        myTugasSubsEmail = '';
    }
    return false;
}

function ensureTugasSkeletonStyle() {
    if (document.getElementById('tg_skel_style')) return;
    const st = document.createElement('style');
    st.id = 'tg_skel_style';
    st.textContent = `
        @keyframes tgSkelShimmer {
            0% { background-position: 200% 0; }
            100% { background-position: -200% 0; }
        }
        .tg-skel {
            background: linear-gradient(90deg, #e2e8f0 25%, #f1f5f9 50%, #e2e8f0 75%);
            background-size: 200% 100%;
            animation: tgSkelShimmer 1.3s ease-in-out infinite;
        }
    `;
    document.head.appendChild(st);
}

function countActiveTugasFilters() {
    return (tugasListFilter && tugasListFilter !== 'all') ? 1 : 0;
}

function updateTugasFilterBadge(el) {
    const header = (el && el.closest && el.closest('.siswa-filter-header')) || document.querySelector('.siswa-filter-header');
    if (!header) return;
    const btn = header.querySelector('.siswa-filter-toggle');
    if (!btn) return;
    const count = countActiveTugasFilters();
    btn.classList.toggle('has-active', count > 0);
    const badge = btn.querySelector('.siswa-filter-badge');
    if (badge) {
        badge.textContent = count > 0 ? String(count) : '';
        badge.hidden = count === 0;
    }
}

function setTugasFilterSheetOpen(header, open) {
    if (!header) return;
    const panel = header.querySelector('.siswa-filter-panel');
    const backdrop = header.querySelector('.siswa-filter-backdrop');
    const btn = header.querySelector('.siswa-filter-toggle');
    if (panel) panel.classList.toggle('is-open', !!open);
    if (backdrop) backdrop.classList.toggle('is-open', !!open);
    if (btn) btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    tugasFilterOpen = !!open;
}

function toggleTugasFilter(btn) {
    const header = btn && btn.closest('.siswa-filter-header');
    if (!header) return;
    const panel = header.querySelector('.siswa-filter-panel');
    const nextOpen = !(panel && panel.classList.contains('is-open'));
    setTugasFilterSheetOpen(header, nextOpen);
}

function closeTugasFilter(el) {
    const header = (el && el.closest && el.closest('.siswa-filter-header')) || document.querySelector('.siswa-filter-header');
    setTugasFilterSheetOpen(header, false);
}

function resetTugasFilter(el) {
    const header = (el && el.closest && el.closest('.siswa-filter-header')) || document.querySelector('.siswa-filter-header');
    tugasListFilter = 'all';
    if (header) {
        const sel = header.querySelector('.siswa-filter-panel select');
        if (sel) sel.value = 'all';
    }
    updateTugasFilterBadge(el);
    refreshTugasListGridOnly();
    setTugasFilterSheetOpen(header, false);
}

function getTugasItemStatus(t) {
    const sub = myTugasSubsCache.find(s => s.tugas_id === t.id) || null;
    const isGraded = Boolean(sub && sub.nilai !== null && sub.nilai !== undefined);
    const late = isTugasPastDeadline(t.deadline);
    if (isGraded) return { key: 'graded', sub, late, sortOrder: 2 };
    if (sub) return { key: 'submitted', sub, late, sortOrder: 1 };
    return { key: late ? 'late' : 'pending', sub: null, late, sortOrder: late ? 3 : 0 };
}

function buildTugasListCardsHtml(visibleList, isWaitingSubs) {
    const q = String(tugasListSearch || '').trim().toLowerCase();
    const filtered = visibleList.filter(t => {
        if (q) {
            const hay = `${t.judul || ''} ${t.deskripsi || ''}`.toLowerCase();
            if (!hay.includes(q)) return false;
        }
        if (!isWaitingSubs && tugasListFilter !== 'all') {
            const stInfo = getTugasItemStatus(t);
            if (tugasListFilter === 'pending') {
                if (stInfo.sub) return false;
            } else if (stInfo.key !== tugasListFilter) {
                return false;
            }
        }
        return true;
    });

    if (!filtered.length) {
        const msg = q || tugasListFilter !== 'all'
            ? 'Tidak ditemukan tugas yang sesuai dengan pencarian atau filter.'
            : 'Belum ada tugas untuk saat ini.';
        return `<div class="empty">${msg}</div>`;
    }

    const sorted = isWaitingSubs ? filtered : [...filtered].sort((a, b) => {
        const sa = getTugasItemStatus(a);
        const sb = getTugasItemStatus(b);
        if (sa.sortOrder !== sb.sortOrder) return sa.sortOrder - sb.sortOrder;
        const da = a.deadline ? new Date(a.deadline).getTime() : Number.MAX_SAFE_INTEGER;
        const db = b.deadline ? new Date(b.deadline).getTime() : Number.MAX_SAFE_INTEGER;
        if (!Number.isNaN(da) && !Number.isNaN(db) && da !== db) return da - db;
        return 0;
    });

    return `
        <div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(300px,1fr))">
            ${sorted.map(t => {
                const { sub, late } = getTugasItemStatus(t);
                let statusBadge = `<span class="badge" style="background:#f1f5f9;color:var(--text-muted)">Belum dikumpulkan</span>`;
                if (isWaitingSubs) {
                    statusBadge = `<span class="tg-skel" style="display:inline-block;width:118px;height:22px;border-radius:999px;vertical-align:middle"></span>`;
                } else if (sub) {
                    if (sub.nilai !== null && sub.nilai !== undefined) {
                        statusBadge = `<span class="badge" style="background:#dcfce7;color:#15803d;font-weight:700">Nilai: ${sub.nilai}</span>`;
                    } else {
                        statusBadge = `<span class="badge" style="background:#dcfce7;color:#15803d;font-weight:700">✓ Terkumpul</span>`;
                    }
                } else if (late) {
                    statusBadge = `<span class="badge" style="background:#fee2e2;color:#b91c1c">Melewati batas kumpul</span>`;
                }
                const actionLabel = isWaitingSubs
                    ? `<span class="tg-skel" style="display:inline-block;width:76px;height:16px;border-radius:6px;vertical-align:middle"></span>`
                    : `<span class="quiz-start-btn">${(sub || late) ? 'Lihat →' : 'Kumpulkan →'}</span>`;
                return `
                    <div class="card clickable" onclick="resetTugasUploadDraft();location.hash='#tugas/${esc(t.id)}'" style="gap:10px">
                        <div>${statusBadge}</div>
                        <h3 style="margin:0">${esc(t.judul)}</h3>
                        ${t.deskripsi ? `<p style="margin:0;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">${esc(t.deskripsi)}</p>` : ''}
                        <div style="margin-top:auto;padding-top:8px;display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:13px;color:var(--text-muted)">
                            <span>${esc(formatTugasDeadlineLabel(t.deadline))}</span>
                            ${actionLabel}
                        </div>
                    </div>`;
            }).join('')}
        </div>`;
}

function getVisibleTugasForCurrentStudent() {
    const st = typeof StudentAuth !== 'undefined' ? StudentAuth.getStudent() : null;
    if (!st) return [];
    const allTugas = (D.tugas || []).filter(x => x && x.published !== false);
    return allTugas.filter(t => !t.kelas || t.kelas === 'Semua' || (typeof matchTugasKelas === 'function' ? matchTugasKelas(st.kelas, t.kelas) : t.kelas === st.kelas));
}

function refreshTugasListGridOnly() {
    const gridSlot = document.getElementById('tg_list_grid');
    if (!gridSlot) return;
    const stEmail = normTugasEmail(getCurrentStudentEmail());
    const isWaitingSubs = Boolean(stEmail) && (!myTugasSubsLoaded || myTugasSubsEmail !== stEmail) && !myTugasSubsHydrated;
    const visibleList = getVisibleTugasForCurrentStudent();
    gridSlot.innerHTML = buildTugasListCardsHtml(visibleList, isWaitingSubs);
}

function onTugasListSearchInput(val) {
    tugasListSearch = String(val || '');
    refreshTugasListGridOnly();
}

function onTugasStatusFilterChange(val, el) {
    tugasListFilter = val || 'all';
    updateTugasFilterBadge(el);
    refreshTugasListGridOnly();
}

function resetTugasUploadDraft() {
    clearPendingTugasPreviews();
    tugasPendingFiles = [];
    tugasKeepFiles = [];
    tugasEditResubmitId = null;
}

async function loadMyTugasSubmissions(force = false) {
    const st = typeof StudentAuth !== 'undefined' ? StudentAuth.getStudent() : null;
    const sess = typeof StudentAuth !== 'undefined' ? StudentAuth.get() : null;
    const stEmail = normTugasEmail((st && st.email) || (sess && sess.email) || '');
    if (!st || !stEmail) {
        myTugasSubsCache = [];
        myTugasSubsHydrated = false;
        myTugasSubsLoaded = false;
        myTugasSubsEmail = '';
        clearCachedMyTugasSubs();
        return;
    }
    hydrateMyTugasSubsFromCache(stEmail);
    if (!force && myTugasSubsLoaded && myTugasSubsEmail === stEmail) return;
    if (myTugasSubsLoading || typeof TugasAPI === 'undefined') return;
    myTugasSubsLoading = true;
    try {
        const fresh = await TugasAPI.mySubmissions();
        myTugasSubsCache = Array.isArray(fresh) ? fresh : [];
        myTugasSubsHydrated = true;
        myTugasSubsEmail = stEmail;
        writeCachedMyTugasSubs(stEmail, myTugasSubsCache);
    } catch (e) {
        // Jika fetch gagal, pertahankan cache lokal yang sudah ter-hydrate agar tidak kedip kosong
        if (!myTugasSubsHydrated) {
            myTugasSubsCache = [];
        }
    } finally {
        myTugasSubsLoaded = true;
        myTugasSubsEmail = stEmail;
        myTugasSubsLoading = false;
        if (typeof updateTugasBadge === 'function') updateTugasBadge();
        const [k, curId] = (location.hash || '').slice(1).split('/');
        if (k === 'tugas') {
            const isDrafting = tugasPendingFiles.length > 0 || tugasEditResubmitId !== null;
            const modalOpen = Boolean(document.getElementById('tg_success_modal'));
            if (!curId && document.getElementById('tg_list_grid')) {
                refreshTugasListGridOnly();
            } else if (!isDrafting && !modalOpen) {
                const ae = document.activeElement;
                if (!ae || !ae.matches('input, textarea, select')) {
                    tugas(curId);
                }
            }
        } else if (k === 'home' || !k) {
            if (typeof renderHomeTugasBanner === 'function') renderHomeTugasBanner();
        }
    }
}

function getPendingTugasList() {
    const st = typeof StudentAuth !== 'undefined' ? StudentAuth.getStudent() : null;
    const sess = typeof StudentAuth !== 'undefined' ? StudentAuth.get() : null;
    if (!st || !st.kelas) return [];
    const stEmail = normTugasEmail((st && st.email) || (sess && sess.email) || '');
    if (stEmail) hydrateMyTugasSubsFromCache(stEmail);
    if (stEmail && (!myTugasSubsLoaded && !myTugasSubsHydrated)) return [];
    const allTugas = (D.tugas || []).filter(x => x && x.published !== false);
    const doneIds = new Set((myTugasSubsCache || []).map(s => s.tugas_id));
    return allTugas.filter(t => {
        const match = !t.kelas || t.kelas === 'Semua' || (typeof matchTugasKelas === 'function' ? matchTugasKelas(st.kelas, t.kelas) : t.kelas === st.kelas);
        return match && !doneIds.has(t.id) && !isTugasPastDeadline(t.deadline);
    });
}

function updateTugasBadge() {
    const count = getPendingTugasList().length;
    document.querySelectorAll('a[href="#tugas"] .nav-tugas-badge').forEach(el => {
        el.textContent = count > 0 ? (count > 9 ? '9+' : String(count)) : '';
        el.hidden = count === 0;
    });
}

function renderHomeTugasBanner() {
    const slot = document.getElementById('home_tugas_banner');
    if (!slot) return;
    if (isCloudSyncing) {
        slot.innerHTML = '';
        return;
    }
    const pending = getPendingTugasList();
    if (!pending.length) {
        slot.innerHTML = '';
        return;
    }
    const first = pending[0];
    const targetHash = pending.length === 1 ? `#tugas/${esc(first.id)}` : '#tugas';
    const subText = pending.length === 1
        ? `${esc(first.judul)} · ${esc(formatTugasDeadlineLabel(first.deadline))}`
        : `${esc(first.judul)} dan ${pending.length - 1} tugas lainnya`;

    slot.innerHTML = `
        <div class="wrap" style="padding:20px 16px 0">
            <a href="${targetHash}" class="home-tugas-banner">
                <div style="min-width:0;flex:1">
                    <div style="font-size:14px;font-weight:800;color:#92400e">📝 Ada ${pending.length} tugas belum dikumpulkan</div>
                    <div style="font-size:13px;color:#78350f;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${subText}</div>
                </div>
                <span class="btn sm" style="white-space:nowrap;flex-shrink:0">Lihat →</span>
            </a>
        </div>`;
}

function formatTugasDeadline(val) {
    if (!val) return 'Tanpa tenggat';
    const d = new Date(val);
    if (Number.isNaN(d.getTime())) return String(val);
    return d.toLocaleString('id-ID', { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function formatTugasDeadlineLabel(val) {
    return val ? `Batas kumpul ${formatTugasDeadline(val)}` : 'Tanpa batas waktu';
}

function isTugasPastDeadline(val) {
    if (!val) return false;
    const t = new Date(val).getTime();
    return !Number.isNaN(t) && Date.now() > t;
}

function tugas(id) {
    const a = wrapMain();
    const allTugas = (D.tugas || []).filter(x => x && x.published !== false);
    const hasAuth = typeof StudentAuth !== 'undefined';
    const st = hasAuth ? StudentAuth.getStudent() : null;
    const session = hasAuth ? StudentAuth.get() : null;

    if (!st) {
        if (session && session.email && typeof buildBindFormHtml === 'function') {
            a.innerHTML = `
                <div class="prof-page">
                    <div class="qbox" style="max-width:480px;margin:24px auto">
                        <h2 style="margin:0 0 8px;text-align:center">Daftar Tugas Kelas</h2>
                        <p class="sub" style="margin-bottom:16px;text-align:center">Lengkapi kelas &amp; namamu terlebih dahulu untuk melihat tugas kelasmu.</p>
                        ${buildBindFormHtml('tugas')}
                    </div>
                </div>`;
            if (typeof wireBindForm === 'function') {
                wireBindForm('tugas', () => tugas(id), () => tugas(id));
            }
        } else {
            a.innerHTML = `
                <div class="prof-page">
                    <div class="qbox" style="text-align:center;max-width:480px;margin:24px auto">
                        <h2 style="margin:0 0 8px">Daftar Tugas Kelas</h2>
                        <p class="sub" style="margin-bottom:18px">Masuk dengan akun Google untuk melihat dan mengumpulkan tugas sesuai kelasmu.</p>
                        <div id="gsi_tugas_slot" style="display:flex;justify-content:center;min-height:44px"></div>
                    </div>
                </div>`;
            if (typeof mountGoogleSignIn === 'function') {
                mountGoogleSignIn('gsi_tugas_slot', () => tugas(id), (slot) => {
                    slot.innerHTML = '<div style="font-size:13px;color:var(--text-muted)">Login Google belum dikonfigurasi pada server ini.</div>';
                });
            }
        }
        return;
    }

    const stEmail = normTugasEmail((st && st.email) || (session && session.email) || '');
    if (stEmail) hydrateMyTugasSubsFromCache(stEmail);
    if (typeof TugasAPI !== 'undefined' && typeof TugasAPI.preloadDriveClientId === 'function') {
        TugasAPI.preloadDriveClientId();
    }
    if (stEmail && (!myTugasSubsLoaded || myTugasSubsEmail !== stEmail) && !myTugasSubsLoading) {
        setTimeout(() => loadMyTugasSubmissions(false), 0);
    }

    const isWaitingSubs = Boolean(stEmail) && (!myTugasSubsLoaded || myTugasSubsEmail !== stEmail) && !myTugasSubsHydrated;
    if (isWaitingSubs) ensureTugasSkeletonStyle();

    const canSeeTugas = (t) => !t.kelas || t.kelas === 'Semua' || (typeof matchTugasKelas === 'function' ? matchTugasKelas(st.kelas, t.kelas) : t.kelas === st.kelas);

    if (!id) {
        resetTugasUploadDraft();
        const visibleList = allTugas.filter(canSeeTugas);

        if (!visibleList.length) {
            a.innerHTML = isCloudSyncing && typeof skeletonCards === 'function'
                ? skeletonCards(3)
                : `<div class="empty">Belum ada tugas untuk saat ini.</div>`;
            return;
        }

        const activeCount = countActiveTugasFilters();
        const isOpen = !!tugasFilterOpen;
        const searchIcon = typeof ICON_SEARCH_SISWA !== 'undefined'
            ? ICON_SEARCH_SISWA
            : `<svg class="crud-search-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>`;
        const filterIcon = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="4" y1="6" x2="20" y2="6"/><line x1="7" y1="12" x2="17" y2="12"/><line x1="10" y1="18" x2="14" y2="18"/></svg>`;

        a.innerHTML = `
            <div class="crud-header siswa-filter-header">
                <div class="siswa-search-row">
                    <div class="crud-search-wrap">
                        ${searchIcon}
                        <input type="text" id="tg_list_search" class="crud-search-input" value="${esc(tugasListSearch)}" placeholder="Cari tugas..." oninput="onTugasListSearchInput(this.value)" />
                    </div>
                    <button type="button" class="siswa-filter-toggle${activeCount > 0 ? ' has-active' : ''}" onclick="toggleTugasFilter(this)" aria-expanded="${isOpen ? 'true' : 'false'}" aria-label="Filter status tugas">
                        ${filterIcon}
                        <span>Filter</span>
                        <span class="siswa-filter-badge"${activeCount === 0 ? ' hidden' : ''}>${activeCount > 0 ? activeCount : ''}</span>
                    </button>
                </div>
                <div class="siswa-filter-backdrop${isOpen ? ' is-open' : ''}" onclick="closeTugasFilter(this)"></div>
                <div class="siswa-filter-panel${isOpen ? ' is-open' : ''}">
                    <div class="siswa-filter-sheet-head">
                        <div class="siswa-filter-handle" aria-hidden="true"></div>
                        <div class="siswa-filter-sheet-title-row">
                            <span class="siswa-filter-sheet-title">Filter Tugas</span>
                            <button type="button" class="siswa-filter-sheet-close" onclick="closeTugasFilter(this)" aria-label="Tutup filter">✕</button>
                        </div>
                    </div>
                    <div class="siswa-filter-field">
                        <label class="siswa-filter-label">Status Pengumpulan</label>
                        <select onchange="onTugasStatusFilterChange(this.value, this)" class="siswa-filter-select">
                            <option value="all" ${tugasListFilter === 'all' ? 'selected' : ''}>Semua Status</option>
                            <option value="pending" ${tugasListFilter === 'pending' ? 'selected' : ''}>Belum Dikumpulkan</option>
                            <option value="submitted" ${tugasListFilter === 'submitted' ? 'selected' : ''}>Terkumpul</option>
                            <option value="graded" ${tugasListFilter === 'graded' ? 'selected' : ''}>Sudah Dinilai</option>
                            <option value="late" ${tugasListFilter === 'late' ? 'selected' : ''}>Melewati Batas Kumpul</option>
                        </select>
                    </div>
                    <div class="siswa-filter-sheet-actions">
                        <button type="button" class="btn ghost" onclick="resetTugasFilter(this)">Reset</button>
                        <button type="button" class="btn" onclick="closeTugasFilter(this)">Terapkan</button>
                    </div>
                </div>
            </div>
            <div id="tg_list_grid">${buildTugasListCardsHtml(visibleList, isWaitingSubs)}</div>`;
        return;
    }

    const t = allTugas.find(x => x.id === id && canSeeTugas(x));
    if (!t) {
        a.innerHTML = `<div class="empty">Tugas tidak ditemukan atau bukan untuk kelasmu. <a href="#tugas">Kembali ke daftar tugas</a></div>`;
        return;
    }

    // Pastikan draft file dari tugas lain tidak ikut terbawa saat pindah langsung via hash/URL
    if (tugasEditResubmitId && tugasEditResubmitId !== t.id) {
        resetTugasUploadDraft();
    }

    const sub = st ? myTugasSubsCache.find(s => s.tugas_id === t.id) : null;
    const isGraded = sub && sub.nilai !== null && sub.nilai !== undefined;
    const pastDeadline = isTugasPastDeadline(t.deadline);

    const subFiles = sub && Array.isArray(sub.files) ? sub.files : [];
    const submittedTime = sub && sub.submitted_at
        ? new Date(Number(sub.submitted_at)).toLocaleString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
        : '';

    const isResubmitting = !pastDeadline && (!sub || tugasEditResubmitId === t.id);
    const existingHtml = (sub && !isResubmitting) ? `
        <div id="tg_submitted_banner" style="margin-top:18px;padding:16px;border-radius:12px;background:#f0fdf4;border:1.5px solid #86efac">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
                <div>
                    <div style="font-size:15px;font-weight:800;color:#15803d">${isGraded ? '✅ Tugas Sudah Dinilai' : '✅ Tugas Sudah Dikumpulkan'}</div>
                    ${submittedTime ? `<div style="font-size:12.5px;color:#166534;margin-top:2px">Dikirim ${esc(submittedTime)} · ${subFiles.length} lampiran</div>` : ''}
                </div>
                ${isGraded
                    ? `<span class="badge" style="background:#16a34a;color:#fff;font-weight:800;font-size:13.5px;padding:5px 12px">Nilai: ${sub.nilai}</span>`
                    : `<span class="badge" style="background:#fff;color:var(--text-muted);border:1px solid var(--border);font-weight:700">Menunggu dinilai</span>`}
            </div>
        </div>

        <div style="margin-top:12px;padding:14px;border-radius:12px;background:var(--bg);border:1px solid var(--border)">
            ${sub.catatan_guru ? `<div style="padding:10px 12px;border-radius:9px;background:#f0fdf4;border:1px solid #86efac;color:#166534;font-size:13.5px;margin-bottom:10px"><b>Catatan Guru:</b> ${esc(sub.catatan_guru)}</div>` : ''}
            ${sub.catatan_siswa ? `<div style="font-size:13.5px;color:var(--text-muted);margin-bottom:10px"><b>Catatanmu:</b> ${esc(sub.catatan_siswa)}</div>` : ''}
            ${subFiles.length ? `
                <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(110px,1fr));gap:8px">
                    ${subFiles.map((f, idx) => {
                        const isPdf = f.format === 'pdf' || /\.pdf(\?|$)/i.test(f.url || '') || f.resourceType === 'raw';
                        const openUrl = f.viewUrl || f.url;
                        if (isPdf) {
                            const fname = f.name || `Dokumen ${idx + 1}.pdf`;
                            return `
                                <a href="${esc(openUrl)}" target="_blank" rel="noopener" title="${esc(fname)}" style="display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;height:110px;padding:10px;box-sizing:border-box;background:var(--surface);border:1px solid var(--border);border-radius:9px;text-decoration:none;color:var(--text)">
                                    <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="#dc2626" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><text x="12" y="16.5" text-anchor="middle" font-size="6.2" font-weight="800" fill="#dc2626" stroke="none" font-family="system-ui, sans-serif">PDF</text></svg>
                                    <span style="width:100%;font-size:11.5px;font-weight:600;color:var(--text-muted);text-align:center;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(fname)}</span>
                                </a>`;
                        }
                        const imgSrc = (String(f.url || '').includes('res.cloudinary.com') && /\.(heic|heif)(\?|$)/i.test(f.url || ''))
                            ? String(f.url).replace('/image/upload/', '/image/upload/f_jpg,q_auto/')
                            : f.url;
                        return `
                            <a href="${esc(openUrl)}" target="_blank" rel="noopener" title="Klik untuk perbesar" style="display:block;background:var(--surface);border:1px solid var(--border);border-radius:9px;overflow:hidden">
                                <img src="${esc(imgSrc)}" referrerpolicy="no-referrer" alt="Lampiran ${idx + 1}" style="width:100%;height:110px;object-fit:cover;display:block">
                            </a>`;
                    }).join('')}
                </div>` : ''}
        </div>` : '';

    const uploadFormHtml = !isGraded ? (
        pastDeadline ? `
            <div style="margin-top:14px;padding:12px 14px;border-radius:10px;background:#fef2f2;border:1px solid #fecaca;color:#b91c1c;font-size:13.5px;font-weight:600">
                ⛔ Batas waktu pengumpulan telah berakhir (${esc(formatTugasDeadline(t.deadline))}).
            </div>`
        : isResubmitting ? `
            <div style="margin-top:16px;border-top:1px solid var(--border);padding-top:16px">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
                    <b style="font-size:15px">${sub ? 'Ganti / Kirim Ulang Jawaban' : 'Upload Jawaban'}</b>
                    ${sub ? `<button type="button" class="btn sm ghost" onclick="resetTugasUploadDraft();tugas('${esc(t.id).replace(/'/g, "\\'")}')">Batal</button>` : ''}
                </div>
                <div id="tg_drive_banner" data-tugas-id="${esc(t.id)}" style="margin-bottom:12px"></div>
                <div id="tg_upload_controls">
                    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px">
                        <label class="btn sm ghost" style="cursor:pointer;margin:0">
                            📷 Ambil Foto
                            <input type="file" accept="image/*" capture="environment" style="display:none" onchange="addTugasFiles(this.files,'${esc(t.id).replace(/'/g, "\\'")}');this.value=''" />
                        </label>
                        <label class="btn sm ghost" style="cursor:pointer;margin:0">
                            📎 Pilih Foto / PDF
                            <input type="file" accept="image/*,application/pdf" multiple style="display:none" onchange="addTugasFiles(this.files,'${esc(t.id).replace(/'/g, "\\'")}');this.value=''" />
                        </label>
                    </div>
                    <div id="tg_pending_list" style="display:flex;flex-direction:column;gap:8px;margin-bottom:12px"></div>
                    <textarea id="tg_siswa_note" placeholder="Catatan tambahan untuk guru" style="min-height:76px;margin-bottom:12px">${sub && sub.catatan_siswa ? esc(sub.catatan_siswa) : ''}</textarea>
                    <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap">
                        <span id="tg_upload_status" style="font-size:13px;color:var(--text-muted)"></span>
                        <button type="button" class="btn" id="tg_submit_btn" onclick="submitTugasSiswa('${esc(t.id).replace(/'/g, "\\'")}')">Kirim Tugas</button>
                    </div>
                </div>
            </div>`
        : `
            <div style="margin-top:14px;display:flex;justify-content:flex-end">
                <button type="button" class="btn sm ghost" onclick="startResubmitTugas('${esc(t.id).replace(/'/g, "\\'")}')">✏️ Ganti / Kirim Ulang</button>
            </div>`
    ) : '';

    const detailSkeletonHtml = `
        <div style="margin-top:18px;padding:16px;border-radius:12px;border:1px solid var(--border);background:var(--bg)">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:12px">
                <div class="tg-skel" style="height:20px;width:48%;border-radius:6px"></div>
                <div class="tg-skel" style="height:26px;width:96px;border-radius:999px"></div>
            </div>
            <div class="tg-skel" style="height:14px;width:70%;border-radius:6px;margin-bottom:10px"></div>
            <div class="tg-skel" style="height:86px;width:100%;border-radius:10px"></div>
        </div>`;

    const bodySection = isWaitingSubs ? detailSkeletonHtml : (existingHtml + uploadFormHtml);

    a.innerHTML = `
        <div class="content-wrapper" style="max-width:740px;margin:0 auto">
            <div class="qbox">
                <div style="font-size:13px;color:var(--text-muted);margin-bottom:8px">${esc(formatTugasDeadlineLabel(t.deadline))}</div>
                <h1 style="margin:0 0 10px;font-size:22px;line-height:1.3">${esc(t.judul)}</h1>
                ${t.deskripsi ? `<p style="margin:0;color:var(--text-muted);font-size:15px;line-height:1.65;white-space:pre-line">${esc(t.deskripsi)}</p>` : ''}
                ${bodySection}
            </div>
        </div>`;

    if (st && !isWaitingSubs && !isGraded) {
        initDriveStateForTugas(t.id);
        renderTugasPendingList();
    }
}

function clearPendingTugasPreviews() {
    tugasPendingFiles.forEach(item => {
        if (item && item.previewUrl) {
            try { URL.revokeObjectURL(item.previewUrl); } catch (e) {}
        }
        if (item) item.cancelled = true;
    });
}

function startResubmitTugas(tugasId) {
    const sub = myTugasSubsCache.find(s => s.tugas_id === tugasId);
    tugasKeepFiles = sub && Array.isArray(sub.files) ? [...sub.files] : [];
    clearPendingTugasPreviews();
    tugasPendingFiles = [];
    tugasEditResubmitId = tugasId;
    tugas(tugasId);
}

function getCurrentStudentEmail() {
    const st = typeof StudentAuth !== 'undefined' ? StudentAuth.getStudent() : null;
    const sess = typeof StudentAuth !== 'undefined' ? StudentAuth.get() : null;
    return (st && st.email) || (sess && sess.email) || '';
}

function initDriveStateForTugas(tugasId = '') {
    const email = getCurrentStudentEmail();
    if (typeof TugasAPI === 'undefined' || !email) {
        updateDriveBannerUI(tugasId);
        return;
    }
    if (TugasAPI.hasValidDriveToken(email) || TugasAPI._driveServerCheckedEmail === email.trim().toLowerCase()) {
        updateDriveBannerUI(tugasId);
        return;
    }
    const banner = document.getElementById('tg_drive_banner');
    const controls = document.getElementById('tg_upload_controls');
    const hasKeepFiles = Array.isArray(tugasKeepFiles) && tugasKeepFiles.length > 0;
    if (banner) {
        banner.style.cssText = 'margin-bottom:12px;padding:12px 14px;border-radius:10px;background:var(--bg);border:1px solid var(--border);color:var(--text-muted);font-size:13px';
        banner.innerHTML = 'Menyiapkan koneksi Google Drive...';
    }
    if (controls && !hasKeepFiles) controls.style.display = 'none';
    TugasAPI.fetchServerDriveToken(email).finally(() => {
        updateDriveBannerUI(tugasId);
    });
}

function updateDriveBannerUI(tugasId = '') {
    const banner = document.getElementById('tg_drive_banner');
    const controls = document.getElementById('tg_upload_controls');
    if (!banner || typeof TugasAPI === 'undefined') return;
    const tid = tugasId || banner.getAttribute('data-tugas-id') || (location.hash.split('/')[1] || '');
    const safeTid = esc(tid).replace(/'/g, "\\'");
    const connected = TugasAPI.hasValidDriveToken(getCurrentStudentEmail());
    const hasKeepFiles = Array.isArray(tugasKeepFiles) && tugasKeepFiles.length > 0;

    if (connected) {
        banner.style.cssText = 'display:none';
        banner.innerHTML = '';
        if (controls) controls.style.display = '';
    } else if (hasKeepFiles) {
        banner.style.cssText = 'margin-bottom:12px;padding:10px 12px;border-radius:10px;background:var(--bg);border:1px solid var(--border);color:var(--text-muted);font-size:13px;line-height:1.45;display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap';
        banner.innerHTML = `
            <span style="flex:1;min-width:200px">📁 Hubungkan Google Drive jika ingin menambah foto/PDF baru. Saat jendela Google muncul, pilih <b>Izinkan</b>.</span>
            <button type="button" class="btn sm ghost" id="tg_connect_drive_btn" onclick="openDriveGuideModal('${safeTid}','connect')">🔗 Hubungkan Drive</button>
            <div id="tg_drive_connect_status" style="width:100%;font-size:13px;color:#b91c1c;display:none"></div>
        `;
        if (controls) controls.style.display = '';
    } else {
        banner.style.cssText = 'margin-bottom:4px;padding:16px;border-radius:12px;background:var(--bg);border:1px dashed var(--border);text-align:left';
        banner.innerHTML = `
            <div style="font-size:14.5px;font-weight:700;color:var(--text);margin-bottom:6px">📁 Hubungkan Google Drive Terlebih Dahulu</div>
            <p style="margin:0 0 12px;font-size:13.5px;line-height:1.55;color:var(--text-muted)">
                Cukup dilakukan <b>sekali saja</b>. Foto atau file PDF tugasmu akan disimpan otomatis ke folder <b>Tugas Fisika YPK</b> di Google Drive kamu sendiri.
            </p>
            <button type="button" class="btn" id="tg_connect_drive_btn" onclick="openDriveGuideModal('${safeTid}','connect')">🔗 Hubungkan Google Drive</button>
            <div id="tg_drive_connect_status" style="margin-top:10px;font-size:13px;color:#b91c1c;display:none"></div>
        `;
        if (controls) controls.style.display = 'none';
    }
}

function closeDriveGuideModal() {
    const el = document.getElementById('tg_drive_guide_modal');
    if (el) el.remove();
}

function openDriveGuideModal(tugasId = '', mode = 'submit', retryIdx = -1) {
    closeDriveGuideModal();
    const el = document.createElement('div');
    el.id = 'tg_drive_guide_modal';
    el.className = 'qe-modal-backdrop';
    el.onclick = (e) => { if (e.target === el) closeDriveGuideModal(); };

    el.innerHTML = `
        <div class="qe-modal-box" style="max-width:400px;text-align:left;padding:24px 22px">
            <div style="display:flex;align-items:center;gap:10px;margin-bottom:12px">
                <div style="width:40px;height:40px;border-radius:12px;background:#eff6ff;color:#2563eb;display:flex;align-items:center;justify-content:center;flex-shrink:0;font-size:20px">📁</div>
                <div>
                    <h3 style="margin:0;font-size:17px;line-height:1.3;color:var(--text)">Izinkan Akses Google Drive</h3>
                    <div style="font-size:12.5px;color:var(--text-muted);margin-top:2px">Cukup disetujui sekali saja</div>
                </div>
            </div>
            <p style="margin:0 0 12px;font-size:13.5px;line-height:1.55;color:var(--text-muted)">
                Setelah ini jendela Google akan muncul. Supaya jawabanmu bisa terkirim ke guru, ikuti langkah ini:
            </p>
            <ul style="margin:0 0 16px;padding-left:18px;font-size:13.5px;line-height:1.6;color:var(--text)">
                <li style="margin-bottom:6px">Pilih akun Google kamu, lalu klik <b>Izinkan / Lanjutkan</b>.</li>
                <li style="margin-bottom:6px">File otomatis disimpan ke folder <b>Tugas Fisika YPK</b> di Drive kamu sendiri.</li>
                <li><b>Aman:</b> Fahsika tidak bisa melihat atau menghapus file lain di Google Drive kamu.</li>
            </ul>
            <div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap">
                <button type="button" class="btn sm ghost" id="tg_drive_guide_cancel">Batal</button>
                <button type="button" class="btn sm" id="tg_drive_guide_ok">Mengerti, Lanjutkan</button>
            </div>
        </div>
    `;
    document.body.appendChild(el);

    const onEsc = (ev) => {
        if (ev.key === 'Escape') {
            closeDriveGuideModal();
            document.removeEventListener('keydown', onEsc);
        }
    };
    document.addEventListener('keydown', onEsc);

    const cancelBtn = document.getElementById('tg_drive_guide_cancel');
    if (cancelBtn) {
        cancelBtn.onclick = () => {
            document.removeEventListener('keydown', onEsc);
            closeDriveGuideModal();
        };
    }

    const okBtn = document.getElementById('tg_drive_guide_ok');
    if (okBtn) {
        okBtn.onclick = () => {
            document.removeEventListener('keydown', onEsc);
            closeDriveGuideModal();
            // Dipanggil sinkron langsung dari klik tombol agar pop-up Google tidak diblokir browser
            if (mode === 'connect') {
                connectGoogleDriveForTugas(tugasId);
            } else if (mode === 'retry') {
                retryPendingTugasFile(retryIdx, true);
            } else {
                submitTugasSiswa(tugasId, true);
            }
        };
        okBtn.focus();
    }
}

let _tgToastTimer = null;
function showTugasToast(msg, duration = 3200) {
    let el = document.getElementById('tg_toast');
    if (!el) {
        el = document.createElement('div');
        el.id = 'tg_toast';
        el.className = 'toast';
        document.body.appendChild(el);
    }
    el.textContent = msg;
    if (_tgToastTimer) clearTimeout(_tgToastTimer);
    requestAnimationFrame(() => el.classList.add('on'));
    _tgToastTimer = setTimeout(() => {
        el.classList.remove('on');
        _tgToastTimer = null;
    }, duration);
}

function connectGoogleDriveForTugas(tugasId) {
    const btn = document.getElementById('tg_connect_drive_btn');
    const connectStatusEl = document.getElementById('tg_drive_connect_status');
    const statusEl = document.getElementById('tg_upload_status');
    const email = getCurrentStudentEmail();
    const origBtnText = btn ? btn.textContent : '🔗 Hubungkan Google Drive';
    if (btn) { btn.disabled = true; btn.textContent = 'Menghubungkan...'; }
    if (connectStatusEl) { connectStatusEl.textContent = ''; connectStatusEl.style.display = 'none'; }
    if (statusEl) statusEl.textContent = '';
    // Dipanggil sinkron langsung dari klik tombol agar pop-up tidak pernah diblokir browser
    TugasAPI.getDriveAccessToken(email)
        .then(token => {
            const tid = tugasId || (location.hash.split('/')[1] || '');
            updateDriveBannerUI(tid);
            showTugasToast('Google Drive terhubung · Tugas disimpan ke folder Tugas Fisika YPK');
            tugasPendingFiles.forEach(item => {
                if (item.status === 'ready' || item.status === 'error') {
                    startTugasBgUpload(item, item.tugasId || tid, token);
                }
            });
            renderTugasPendingList();
        })
        .catch(err => {
            const msg = (err && err.message) || 'Gagal menghubungkan Google Drive.';
            if (connectStatusEl) {
                connectStatusEl.textContent = msg;
                connectStatusEl.style.display = 'block';
            } else if (statusEl) {
                statusEl.textContent = msg;
            }
            if (btn) { btn.disabled = false; btn.textContent = origBtnText; }
        });
}

function startTugasBgUpload(item, tugasId, prefetchedToken = '') {
    item.status = 'uploading';
    item.error = '';
    item.promise = TugasAPI.uploadFile(tugasId, item.file, prefetchedToken)
        .then(res => {
            if (item.cancelled) return null;
            item.status = 'done';
            item.uploaded = res;
            updateDriveBannerUI();
            renderTugasPendingList();
            return res;
        })
        .catch(err => {
            if (item.cancelled) return null;
            item.status = 'error';
            item.error = (err && err.message) || 'Gagal mengunggah';
            renderTugasPendingList();
            return null;
        });
}

function addTugasFiles(fileList, tugasId) {
    if (!fileList || !fileList.length) return;
    const tid = tugasId || (location.hash.split('/')[1] || '');
    const hasToken = typeof TugasAPI !== 'undefined' && TugasAPI.hasValidDriveToken(getCurrentStudentEmail());
    Array.from(fileList).forEach(f => {
        if (tugasKeepFiles.length + tugasPendingFiles.length >= 10) return;
        const isPdf = f.type === 'application/pdf' || /\.pdf$/i.test(f.name || '');
        const item = {
            id: 'up_' + Math.random().toString(36).slice(2, 9),
            tugasId: tid,
            file: f,
            name: f.name || 'Lampiran',
            size: f.size || 0,
            isPdf,
            previewUrl: isPdf ? '' : URL.createObjectURL(f),
            status: hasToken ? 'uploading' : 'ready',
            uploaded: null,
            error: '',
            promise: null,
            cancelled: false
        };
        tugasPendingFiles.push(item);
        // Hanya upload otomatis di background jika token Drive sudah ada (menghindari pop-up terblokir saat onchange)
        if (hasToken) {
            startTugasBgUpload(item, tid);
        }
    });
    renderTugasPendingList();
}

function removeTugasKeepFile(idx) {
    tugasKeepFiles.splice(idx, 1);
    renderTugasPendingList();
}

function removeTugasPendingFile(idx) {
    const [removed] = tugasPendingFiles.splice(idx, 1);
    if (removed) {
        removed.cancelled = true;
        if (removed.previewUrl) {
            try { URL.revokeObjectURL(removed.previewUrl); } catch (e) {}
        }
    }
    renderTugasPendingList();
}

function retryPendingTugasFile(idx, skipDriveGuide = false) {
    const item = tugasPendingFiles[idx];
    if (!item || item.status === 'uploading') return;
    const tid = item.tugasId || (location.hash.split('/')[1] || '');
    const email = getCurrentStudentEmail();
    if (!TugasAPI.hasValidDriveToken(email)) {
        if (!skipDriveGuide) {
            openDriveGuideModal(tid, 'retry', idx);
            return;
        }
        item.status = 'uploading';
        item.error = '';
        renderTugasPendingList();
        TugasAPI.getDriveAccessToken(email)
            .then(token => {
                updateDriveBannerUI();
                startTugasBgUpload(item, tid, token);
            })
            .catch(err => {
                item.status = 'error';
                item.error = (err && err.message) || 'Gagal mengunggah';
                renderTugasPendingList();
            });
        return;
    }
    startTugasBgUpload(item, tid);
    renderTugasPendingList();
}

function renderTugasPendingList() {
    const el = document.getElementById('tg_pending_list');
    if (!el) return;
    if (!document.getElementById('tg_spin_style')) {
        const st = document.createElement('style');
        st.id = 'tg_spin_style';
        st.textContent = `@keyframes tgSpin{to{transform:rotate(360deg)}}`;
        document.head.appendChild(st);
    }
    if (!tugasKeepFiles.length && !tugasPendingFiles.length) {
        el.innerHTML = '';
        return;
    }
    const keepHtml = tugasKeepFiles.map((f, idx) => {
        const isPdf = f.format === 'pdf' || /\.pdf(\?|$)/i.test(f.url || '') || f.resourceType === 'raw';
        const thumb = isPdf
            ? `<span style="width:36px;height:36px;border-radius:7px;background:var(--surface);border:1px solid var(--border);display:inline-flex;align-items:center;justify-content:center;flex-shrink:0">📄</span>`
            : `<img src="${esc(f.url)}" referrerpolicy="no-referrer" alt="" style="width:36px;height:36px;border-radius:7px;object-fit:cover;border:1px solid var(--border);flex-shrink:0;background:#fff" />`;
        return `
            <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:7px 10px;background:var(--bg);border:1px solid var(--border);border-radius:10px;font-size:13.5px">
                <div style="display:flex;align-items:center;gap:10px;min-width:0;flex:1">
                    ${thumb}
                    <span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(f.name || `Lampiran ${idx + 1}`)}</span>
                </div>
                <button type="button" onclick="removeTugasKeepFile(${idx})" style="border:0;background:transparent;color:var(--danger);font-weight:700;cursor:pointer;font-size:16px;padding:0 4px" title="Hapus">✕</button>
            </div>`;
    }).join('');
    const newHtml = tugasPendingFiles.map((item, idx) => {
        const kb = Math.max(1, Math.round((item.size || 0) / 1024));
        const sizeLabel = kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${kb} KB`;
        const isUploading = item.status === 'uploading';
        const isDone = item.status === 'done';
        const isError = item.status === 'error';
        const isReady = item.status === 'ready';

        const baseThumb = item.isPdf
            ? `<span style="width:36px;height:36px;border-radius:7px;background:var(--surface);border:1px solid var(--border);display:inline-flex;align-items:center;justify-content:center;${isUploading ? 'opacity:0.4' : ''}">📄</span>`
            : `<img src="${esc(item.previewUrl)}" alt="" style="width:36px;height:36px;border-radius:7px;object-fit:cover;border:1px solid var(--border);background:#fff;display:block;${isUploading ? 'opacity:0.4' : ''}" />`;

        const overlay = isUploading
            ? `<span style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center"><span style="width:16px;height:16px;border:2.2px solid rgba(14,165,233,0.25);border-top-color:var(--primary);border-radius:50%;animation:tgSpin 0.7s linear infinite"></span></span>`
            : isDone
                ? `<span style="position:absolute;right:-4px;bottom:-4px;width:15px;height:15px;border-radius:50%;background:var(--success,#16a34a);color:#fff;font-size:9.5px;font-weight:800;display:flex;align-items:center;justify-content:center;border:1.5px solid var(--bg)">✓</span>`
                : '';

        const thumbWrap = `<span style="position:relative;display:inline-flex;width:36px;height:36px;flex-shrink:0">${baseThumb}${overlay}</span>`;
        const rowBorder = isError ? '#fca5a5' : 'var(--border)';

        return `
            <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:7px 10px;background:var(--bg);border:1px solid ${rowBorder};border-radius:10px;font-size:13.5px">
                <div style="display:flex;align-items:center;gap:10px;min-width:0;flex:1">
                    ${thumbWrap}
                    <div style="min-width:0;flex:1">
                        <div style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(item.name)} <span style="color:var(--text-muted)">(${sizeLabel})</span></div>
                        ${isError ? `<div style="font-size:11.5px;color:#b91c1c;margin-top:1px">${esc(item.error)}</div>` : ''}
                        ${isReady ? `<div style="font-size:11.5px;color:var(--text-muted);margin-top:1px">Siap diunggah saat klik Kirim Tugas</div>` : ''}
                    </div>
                </div>
                <div style="display:inline-flex;align-items:center;gap:4px;flex-shrink:0">
                    ${isError ? `<button type="button" onclick="retryPendingTugasFile(${idx})" style="border:0;background:transparent;color:var(--primary);font-weight:800;cursor:pointer;font-size:15px;padding:0 4px" title="Ulangi unggah">↻</button>` : ''}
                    <button type="button" onclick="removeTugasPendingFile(${idx})" style="border:0;background:transparent;color:var(--danger);font-weight:700;cursor:pointer;font-size:16px;padding:0 4px" title="Hapus">✕</button>
                </div>
            </div>`;
    }).join('');
    el.innerHTML = keepHtml + newHtml;
}

function closeTugasSuccessModal() {
    const el = document.getElementById('tg_success_modal');
    if (el) el.remove();
}

function showTugasSuccessFeedback(judul = '', fileCount = 0) {
    closeTugasSuccessModal();
    if (!document.getElementById('tg_success_anim_style')) {
        const st = document.createElement('style');
        st.id = 'tg_success_anim_style';
        st.textContent = `
            @keyframes tgSuccessPop {
                0% { transform: scale(0.75); opacity: 0; }
                70% { transform: scale(1.06); opacity: 1; }
                100% { transform: scale(1); opacity: 1; }
            }
            .tg-success-icon { animation: tgSuccessPop 0.35s ease-out; }
        `;
        document.head.appendChild(st);
    }

    const el = document.createElement('div');
    el.id = 'tg_success_modal';
    el.className = 'qe-modal-backdrop';
    el.onclick = (e) => { if (e.target === el) closeTugasSuccessModal(); };

    const detail = judul
        ? `Jawaban untuk <b>${esc(judul)}</b>${fileCount ? ` (${fileCount} lampiran)` : ''} sudah berhasil dikirim.`
        : 'Jawaban tugasmu sudah berhasil dikirim.';

    el.innerHTML = `
        <div class="qe-modal-box" style="max-width:380px;text-align:center;padding:28px 24px">
            <div class="tg-success-icon" style="width:58px;height:58px;margin:0 auto 14px;border-radius:50%;background:#dcfce7;color:#16a34a;display:flex;align-items:center;justify-content:center">
                <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>
            </div>
            <h3 style="margin:0 0 8px;font-size:18px;color:var(--text)">Tugas Berhasil Dikumpulkan!</h3>
            <p style="margin:0 0 20px;font-size:14px;line-height:1.55;color:var(--text-muted)">${detail}</p>
            <button type="button" class="btn" id="tg_success_ok" style="width:100%;justify-content:center">Oke</button>
        </div>
    `;
    document.body.appendChild(el);
    const okBtn = document.getElementById('tg_success_ok');
    if (okBtn) {
        okBtn.onclick = closeTugasSuccessModal;
        okBtn.focus();
    }
    const onEsc = (ev) => {
        if (ev.key === 'Escape') {
            closeTugasSuccessModal();
            document.removeEventListener('keydown', onEsc);
        }
    };
    document.addEventListener('keydown', onEsc);
}

async function submitTugasSiswa(tugasId, skipDriveGuide = false) {
    const tObj = (D.tugas || []).find(x => x && x.id === tugasId);
    if (tObj && isTugasPastDeadline(tObj.deadline)) {
        alert('Batas waktu pengumpulan tugas ini telah berakhir.');
        tugas(tugasId);
        return;
    }
    if (!tugasKeepFiles.length && !tugasPendingFiles.length) {
        alert('Pilih minimal 1 foto atau file PDF terlebih dahulu.');
        return;
    }
    const btn = document.getElementById('tg_submit_btn');
    const statusEl = document.getElementById('tg_upload_status');
    const noteEl = document.getElementById('tg_siswa_note');
    const note = noteEl ? noteEl.value.trim() : '';

    const needsUpload = tugasPendingFiles.some(item => item.status !== 'done' || !item.uploaded);
    const email = getCurrentStudentEmail();
    if (needsUpload && !skipDriveGuide && typeof TugasAPI !== 'undefined' && !TugasAPI.hasValidDriveToken(email)) {
        openDriveGuideModal(tugasId, 'submit');
        return;
    }
    // Panggil getDriveAccessToken secara SINKRON sebelum await apa pun agar pop-up tidak diblokir browser
    const tokenPromise = needsUpload ? TugasAPI.getDriveAccessToken(email) : Promise.resolve('');

    if (btn) { btn.disabled = true; btn.textContent = 'Mengirim...'; }
    try {
        const driveToken = await tokenPromise;
        if (driveToken) updateDriveBannerUI();
        if (statusEl && needsUpload) statusEl.textContent = 'Mengunggah ke Google Drive...';

        const uploaded = [...tugasKeepFiles];
        for (let i = 0; i < tugasPendingFiles.length; i++) {
            const item = tugasPendingFiles[i];
            if (item.status === 'done' && item.uploaded) {
                uploaded.push(item.uploaded);
            } else if (item.status === 'uploading' && item.promise) {
                const res = await item.promise;
                if (!res) throw new Error(item.error || 'Gagal mengunggah file.');
                uploaded.push(res);
            } else {
                startTugasBgUpload(item, tugasId, driveToken);
                renderTugasPendingList();
                const res = await item.promise;
                if (!res) throw new Error(item.error || 'Gagal mengunggah file.');
                uploaded.push(res);
            }
        }
        if (statusEl) statusEl.textContent = 'Menyimpan pengumpulan...';
        const saved = await TugasAPI.submit(tugasId, uploaded, note);
        if (saved && saved.submission) {
            myTugasSubsCache = myTugasSubsCache.filter(s => s.tugas_id !== tugasId);
            myTugasSubsCache.unshift(saved.submission);
            myTugasSubsHydrated = true;
            writeCachedMyTugasSubs(getCurrentStudentEmail(), myTugasSubsCache);
        }
        tugasListSearch = '';
        tugasListFilter = 'all';
        tugasFilterOpen = false;
        resetTugasUploadDraft();
        if (typeof updateTugasBadge === 'function') updateTugasBadge();
        tugas(tugasId);
        showTugasSuccessFeedback(tObj ? tObj.judul : '', uploaded.length);
    } catch (e) {
        if (statusEl) statusEl.textContent = e.message || 'Gagal mengirim tugas.';
        if (btn) { btn.disabled = false; btn.textContent = 'Kirim Tugas'; }
    }
}

function getTugasAuthKey(session) {
    const s = session !== undefined ? session : (typeof StudentAuth !== 'undefined' ? StudentAuth.get() : null);
    const st = (s && s.linked && s.student) ? s.student : null;
    const email = normTugasEmail((st && st.email) || (s && s.email) || '');
    return `${email}|${st ? 1 : 0}|${st?.kelas || ''}|${st?.nama || ''}`;
}

let lastTugasAuthKey = getTugasAuthKey();

if (typeof StudentAuth !== 'undefined') {
    StudentAuth.onChange((session) => {
        const nextAuthKey = getTugasAuthKey(session);
        if (nextAuthKey === lastTugasAuthKey) return;
        lastTugasAuthKey = nextAuthKey;

        const curEmail = normTugasEmail(getCurrentStudentEmail());
        myTugasSubsLoaded = false;
        myTugasSubsHydrated = false;
        myTugasSubsEmail = '';
        myTugasSubsCache = [];
        if (!curEmail) {
            clearCachedMyTugasSubs();
        } else {
            hydrateMyTugasSubsFromCache(curEmail);
        }
        resetTugasUploadDraft();
        if (typeof updateTugasBadge === 'function') updateTugasBadge();
        if (typeof loadMyTugasSubmissions === 'function') loadMyTugasSubmissions(false);
        const h = location.hash || '#home';
        if (h.startsWith('#tugas')) route();
        else if (h === '#home' || h === '') renderHomeTugasBanner();
    });
}