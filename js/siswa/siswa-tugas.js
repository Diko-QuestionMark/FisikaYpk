/* =====================================================
   SISWA-TUGAS.JS — Pengumpulan Tugas Siswa (Foto / PDF)
   ===================================================== */

let myTugasSubsCache = [];
let myTugasSubsLoaded = false;
let myTugasSubsLoading = false;
let myTugasSubsEmail = '';
let tugasPendingFiles = []; // File[] baru yang dipilih sebelum dikirim
let tugasKeepFiles = [];    // File lama yang dipertahankan saat edit/kirim ulang
let tugasEditResubmitId = null;

async function loadMyTugasSubmissions(force = false) {
    const st = typeof StudentAuth !== 'undefined' ? StudentAuth.getStudent() : null;
    const sess = typeof StudentAuth !== 'undefined' ? StudentAuth.get() : null;
    const stEmail = (st && st.email) || (sess && sess.email) || '';
    if (!st || !stEmail) {
        myTugasSubsCache = [];
        myTugasSubsLoaded = false;
        myTugasSubsEmail = '';
        return;
    }
    if (!force && myTugasSubsLoaded && myTugasSubsEmail === stEmail) return;
    if (myTugasSubsLoading || typeof TugasAPI === 'undefined') return;
    myTugasSubsLoading = true;
    try {
        myTugasSubsCache = await TugasAPI.mySubmissions();
    } catch (e) {
        myTugasSubsCache = [];
    } finally {
        myTugasSubsLoaded = true;
        myTugasSubsEmail = stEmail;
        myTugasSubsLoading = false;
        if (typeof updateTugasBadge === 'function') updateTugasBadge();
        const [k] = (location.hash || '').slice(1).split('/');
        if (k === 'tugas') {
            const curId = (location.hash || '').slice(1).split('/')[1];
            tugas(curId);
        } else if (k === 'home' || !k) {
            if (typeof renderHomeTugasBanner === 'function') renderHomeTugasBanner();
        }
    }
}

function getPendingTugasList() {
    const st = typeof StudentAuth !== 'undefined' ? StudentAuth.getStudent() : null;
    if (!st || !st.kelas) return [];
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
        ? `${esc(first.judul)} · Tenggat: ${esc(formatTugasDeadline(first.deadline))}`
        : `${esc(first.judul)} dan ${pending.length - 1} tugas lainnya`;

    slot.innerHTML = `
        <div class="wrap" style="padding:18px 16px 0">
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

    const stEmail = (st && st.email) || (session && session.email) || '';
    if (stEmail && (!myTugasSubsLoaded || myTugasSubsEmail !== stEmail) && !myTugasSubsLoading) {
        setTimeout(() => loadMyTugasSubmissions(false), 0);
    }

    const canSeeTugas = (t) => !t.kelas || t.kelas === 'Semua' || (typeof matchTugasKelas === 'function' ? matchTugasKelas(st.kelas, t.kelas) : t.kelas === st.kelas);

    if (!id) {
        const visibleList = allTugas.filter(canSeeTugas);

        if (!visibleList.length) {
            a.innerHTML = `<div class="empty">${isCloudSyncing ? 'Memuat daftar tugas...' : 'Belum ada tugas untuk saat ini.'}</div>`;
            return;
        }

        a.innerHTML = `
            <div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(300px,1fr))">
                ${visibleList.map(t => {
                    const sub = st ? myTugasSubsCache.find(s => s.tugas_id === t.id) : null;
                    const late = isTugasPastDeadline(t.deadline);
                    let statusBadge = `<span class="badge" style="background:#f1f5f9;color:var(--text-muted)">Belum dikumpulkan</span>`;
                    if (sub) {
                        if (sub.nilai !== null && sub.nilai !== undefined) {
                            statusBadge = `<span class="badge" style="background:#dcfce7;color:#15803d;font-weight:700">Nilai: ${sub.nilai}</span>`;
                        } else {
                            statusBadge = `<span class="badge" style="background:#e0f2fe;color:#0369a1;font-weight:700">Terkumpul</span>`;
                        }
                    } else if (late) {
                        statusBadge = `<span class="badge" style="background:#fee2e2;color:#b91c1c">Melewati tenggat</span>`;
                    }
                    return `
                        <div class="card clickable" onclick="tugasPendingFiles=[];location.hash='#tugas/${esc(t.id)}'" style="gap:10px">
                            <div>${statusBadge}</div>
                            <h3 style="margin:0">${esc(t.judul)}</h3>
                            ${t.deskripsi ? `<p style="margin:0;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">${esc(t.deskripsi)}</p>` : ''}
                            <div style="margin-top:auto;padding-top:8px;display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:13px;color:var(--text-muted)">
                                <span>⏰ ${esc(formatTugasDeadline(t.deadline))}</span>
                                <span class="quiz-start-btn">${sub ? 'Lihat →' : 'Kumpulkan →'}</span>
                            </div>
                        </div>`;
                }).join('')}
            </div>`;
        return;
    }

    const t = allTugas.find(x => x.id === id && canSeeTugas(x));
    if (!t) {
        a.innerHTML = `<div class="empty">Tugas tidak ditemukan atau bukan untuk kelasmu. <a href="#tugas">Kembali ke daftar tugas</a></div>`;
        return;
    }

    const sub = st ? myTugasSubsCache.find(s => s.tugas_id === t.id) : null;
    const isGraded = sub && sub.nilai !== null && sub.nilai !== undefined;
    const pastDeadline = isTugasPastDeadline(t.deadline);

    const subFiles = sub && Array.isArray(sub.files) ? sub.files : [];
    const submittedTime = sub && sub.submitted_at
        ? new Date(Number(sub.submitted_at)).toLocaleString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
        : '';
    const imgFiles = subFiles.filter(f => !(f.format === 'pdf' || /\.pdf(\?|$)/i.test(f.url) || f.resourceType === 'raw'));
    const pdfFiles = subFiles.filter(f => f.format === 'pdf' || /\.pdf(\?|$)/i.test(f.url) || f.resourceType === 'raw');

    const isResubmitting = !pastDeadline && (!sub || tugasEditResubmitId === t.id);
    const existingHtml = (sub && !isResubmitting) ? `
        <div style="margin-top:18px;padding:16px;border-radius:12px;background:#f0fdf4;border:1.5px solid #86efac">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
                <div>
                    <div style="font-size:15px;font-weight:800;color:#15803d">${isGraded ? '✅ Tugas Sudah Dinilai' : '✅ Tugas Sudah Dikumpulkan'}</div>
                    ${submittedTime ? `<div style="font-size:12.5px;color:#166534;margin-top:2px">Dikirim ${esc(submittedTime)} · ${subFiles.length} lampiran</div>` : ''}
                </div>
                ${isGraded
                    ? `<span class="badge" style="background:#16a34a;color:#fff;font-weight:800;font-size:13.5px;padding:5px 12px">Nilai: ${sub.nilai}</span>`
                    : `<span class="badge" style="background:#fff;color:#0369a1;border:1px solid #bae6fd;font-weight:700">Menunggu dinilai</span>`}
            </div>
        </div>

        <div style="margin-top:12px;padding:14px;border-radius:12px;background:var(--bg);border:1px solid var(--border)">
            ${sub.catatan_guru ? `<div style="padding:10px 12px;border-radius:9px;background:#f0fdf4;border:1px solid #86efac;color:#166534;font-size:13.5px;margin-bottom:10px"><b>Catatan Guru:</b> ${esc(sub.catatan_guru)}</div>` : ''}
            ${sub.catatan_siswa ? `<div style="font-size:13.5px;color:var(--text-muted);margin-bottom:10px"><b>Catatanmu:</b> ${esc(sub.catatan_siswa)}</div>` : ''}
            ${imgFiles.length ? `
                <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(110px,1fr));gap:8px;${pdfFiles.length ? 'margin-bottom:8px' : ''}">
                    ${imgFiles.map((f, idx) => `
                        <a href="${esc(f.url)}" target="_blank" rel="noopener" title="Klik untuk perbesar" style="display:block;background:var(--surface);border:1px solid var(--border);border-radius:9px;overflow:hidden">
                            <img src="${esc(f.url)}" alt="Lampiran ${idx + 1}" style="width:100%;height:110px;object-fit:cover;display:block">
                        </a>
                    `).join('')}
                </div>` : ''}
            ${pdfFiles.length ? `
                <div style="display:flex;flex-direction:column;gap:8px">
                    ${pdfFiles.map((f, idx) => `
                        <a href="${esc(f.url)}" target="_blank" rel="noopener" style="display:flex;align-items:center;justify-content:space-between;padding:10px 12px;background:var(--surface);border:1px solid var(--border);border-radius:9px;text-decoration:none;color:var(--text);font-size:13.5px;font-weight:600"><span>📄 ${esc(f.name || `Dokumen ${idx + 1}.pdf`)}</span><span style="color:var(--primary)">Buka ↗</span></a>
                    `).join('')}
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
                    ${sub ? `<button type="button" class="btn sm ghost" onclick="tugasEditResubmitId=null;tugasPendingFiles=[];tugasKeepFiles=[];tugas('${esc(t.id).replace(/'/g, "\\'")}')">Batal</button>` : ''}
                </div>
                <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px">
                    <label class="btn sm" style="cursor:pointer;margin:0">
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
                    <span id="tg_upload_status" style="font-size:13px;color:var(--text-muted)">Maks. 5 file (foto atau PDF).</span>
                    <button type="button" class="btn" id="tg_submit_btn" onclick="submitTugasSiswa('${esc(t.id).replace(/'/g, "\\'")}')">Kirim Tugas</button>
                </div>
            </div>`
        : `
            <div style="margin-top:14px;display:flex;justify-content:flex-end">
                <button type="button" class="btn sm ghost" onclick="startResubmitTugas('${esc(t.id).replace(/'/g, "\\'")}')">✏️ Ganti / Kirim Ulang</button>
            </div>`
    ) : '';

    const bodySection = existingHtml + uploadFormHtml;

    a.innerHTML = `
        <div class="content-wrapper" style="max-width:740px;margin:0 auto">
            <div class="qbox">
                <div style="font-size:13px;color:var(--text-muted);margin-bottom:8px">⏰ Tenggat: ${esc(formatTugasDeadline(t.deadline))}</div>
                <h1 style="margin:0 0 10px;font-size:22px;line-height:1.3">${esc(t.judul)}</h1>
                ${t.deskripsi ? `<p style="margin:0;color:var(--text-muted);font-size:15px;line-height:1.65;white-space:pre-line">${esc(t.deskripsi)}</p>` : ''}
                ${bodySection}
            </div>
        </div>`;

    if (st && !isGraded) renderTugasPendingList();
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

function startTugasBgUpload(item, tugasId) {
    item.status = 'uploading';
    item.error = '';
    item.promise = TugasAPI.uploadFile(tugasId, item.file)
        .then(res => {
            if (item.cancelled) return null;
            item.status = 'done';
            item.uploaded = res;
            renderTugasPendingList();
            return res;
        })
        .catch(err => {
            if (item.cancelled) return null;
            item.status = 'error';
            item.error = (err && err.message) || 'Gagal mengunggah';
            renderTugasPendingList();
            throw err;
        });
}

function addTugasFiles(fileList, tugasId) {
    if (!fileList || !fileList.length) return;
    const tid = tugasId || (location.hash.split('/')[1] || '');
    Array.from(fileList).forEach(f => {
        if (tugasKeepFiles.length + tugasPendingFiles.length >= 5) return;
        const isPdf = f.type === 'application/pdf' || /\.pdf$/i.test(f.name || '');
        const item = {
            id: 'up_' + Math.random().toString(36).slice(2, 9),
            tugasId: tid,
            file: f,
            name: f.name || 'Lampiran',
            size: f.size || 0,
            isPdf,
            previewUrl: isPdf ? '' : URL.createObjectURL(f),
            status: 'uploading',
            uploaded: null,
            error: '',
            promise: null,
            cancelled: false
        };
        tugasPendingFiles.push(item);
        startTugasBgUpload(item, tid);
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

function retryPendingTugasFile(idx) {
    const item = tugasPendingFiles[idx];
    if (!item || item.status === 'uploading') return;
    startTugasBgUpload(item, item.tugasId || (location.hash.split('/')[1] || ''));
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
            : `<img src="${esc(f.url)}" alt="" style="width:36px;height:36px;border-radius:7px;object-fit:cover;border:1px solid var(--border);flex-shrink:0;background:#fff" />`;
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
            <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:7px 10px;background:var(--bg);border:1px solid ${rowBorder};border-radius:10px;font-size:13.5px" ${isError ? `title="${esc(item.error)}"` : ''}>
                <div style="display:flex;align-items:center;gap:10px;min-width:0;flex:1">
                    ${thumbWrap}
                    <span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(item.name)} <span style="color:var(--text-muted)">(${sizeLabel})</span></span>
                </div>
                <div style="display:inline-flex;align-items:center;gap:4px;flex-shrink:0">
                    ${isError ? `<button type="button" onclick="retryPendingTugasFile(${idx})" style="border:0;background:transparent;color:var(--primary);font-weight:800;cursor:pointer;font-size:15px;padding:0 4px" title="Ulangi unggah">↻</button>` : ''}
                    <button type="button" onclick="removeTugasPendingFile(${idx})" style="border:0;background:transparent;color:var(--danger);font-weight:700;cursor:pointer;font-size:16px;padding:0 4px" title="Hapus">✕</button>
                </div>
            </div>`;
    }).join('');
    el.innerHTML = keepHtml + newHtml;
}

async function submitTugasSiswa(tugasId) {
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

    if (btn) { btn.disabled = true; btn.textContent = 'Mengirim...'; }
    try {
        const uploaded = [...tugasKeepFiles];
        for (let i = 0; i < tugasPendingFiles.length; i++) {
            const item = tugasPendingFiles[i];
            if (item.status === 'done' && item.uploaded) {
                uploaded.push(item.uploaded);
            } else if (item.status === 'uploading' && item.promise) {
                const res = await item.promise;
                if (res) uploaded.push(res);
            } else {
                startTugasBgUpload(item, tugasId);
                renderTugasPendingList();
                const res = await item.promise;
                if (res) uploaded.push(res);
            }
        }
        if (statusEl) statusEl.textContent = 'Menyimpan pengumpulan...';
        const saved = await TugasAPI.submit(tugasId, uploaded, note);
        if (saved && saved.submission) {
            myTugasSubsCache = myTugasSubsCache.filter(s => s.tugas_id !== tugasId);
            myTugasSubsCache.unshift(saved.submission);
        }
        clearPendingTugasPreviews();
        tugasPendingFiles = [];
        tugasKeepFiles = [];
        tugasEditResubmitId = null;
        if (typeof updateTugasBadge === 'function') updateTugasBadge();
        tugas(tugasId);
    } catch (e) {
        if (statusEl) statusEl.textContent = e.message || 'Gagal mengirim tugas.';
        if (btn) { btn.disabled = false; btn.textContent = 'Kirim Tugas'; }
    }
}

if (typeof StudentAuth !== 'undefined') {
    StudentAuth.onChange(() => {
        myTugasSubsLoaded = false;
        myTugasSubsCache = [];
        if (typeof updateTugasBadge === 'function') updateTugasBadge();
        if (typeof loadMyTugasSubmissions === 'function') loadMyTugasSubmissions(false);
        const h = location.hash || '#home';
        if (h.startsWith('#tugas')) route();
        else if (h === '#home' || h === '') renderHomeTugasBanner();
    });
}
