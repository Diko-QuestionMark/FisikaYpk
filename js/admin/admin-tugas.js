/* Modul Tugas & Pengumpulan Tugas — Alur: Pilih Kelas → Daftar Tugas → Periksa / Edit */
let curTugasKls = null;
let curTugasId = null;
let tugasViewMode = "submissions"; // 'submissions' | 'edit'
const ADMIN_TUGAS_SUBS_CACHE_KEY = "fisika_admin_tugas_subs_v1";
let tugasSubCache = [];
let tugasSubHydrated = false;
let tugasSubLoaded = false;
let tugasSubLoading = false;

function hydrateAdminTugasSubsCache() {
  if (tugasSubHydrated || tugasSubLoaded) return;
  try {
    const raw = localStorage.getItem(ADMIN_TUGAS_SUBS_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        tugasSubCache = parsed;
        tugasSubHydrated = true;
      }
    }
  } catch (e) {}
}

function saveAdminTugasSubsCache(items) {
  try {
    localStorage.setItem(ADMIN_TUGAS_SUBS_CACHE_KEY, JSON.stringify(Array.isArray(items) ? items : []));
  } catch (e) {}
}
let qTugasSiswaAdmin = "";
let fTugasGradeAdmin = "all"; // 'all' | 'ungraded' | 'graded'

function getTugasList() {
  if (!D.tugas || !Array.isArray(D.tugas)) D.tugas = [];
  return D.tugas;
}

async function loadTugasSubmissions(force = false) {
  hydrateAdminTugasSubsCache();
  if (tugasSubLoading || (tugasSubLoaded && !force)) return;
  if (typeof TugasAPI === "undefined") return;
  tugasSubLoading = true;
  try {
    const fresh = await TugasAPI.listSubmissions();
    tugasSubCache = Array.isArray(fresh) ? fresh : [];
    tugasSubHydrated = true;
    saveAdminTugasSubsCache(tugasSubCache);
  } catch (e) {
    if (!tugasSubHydrated) tugasSubCache = [];
  } finally {
    tugasSubLoaded = true;
    tugasSubLoading = false;
    if (tab === "tugas" || tab === "dashboard") draw();
    else if (typeof updateAdminSidebarBadges === "function") updateAdminSidebarBadges();
  }
}

function openTugasKelas(kls) {
  curTugasKls = kls;
  curTugasId = null;
  qTugasSiswaAdmin = "";
  fTugasGradeAdmin = "all";
  draw();
}

function bukaTugas(id, mode = "submissions") {
  curTugasId = id;
  tugasViewMode = mode;
  qTugasSiswaAdmin = "";
  fTugasGradeAdmin = "all";
  if (mode === "submissions") loadTugasSubmissions(true);
  draw();
}

function applyTugasAdminFilters() {
  const kw = qTugasSiswaAdmin.toLowerCase().trim();
  let subVisible = 0;
  document.querySelectorAll("[data-tg-sub-search]").forEach((el) => {
    const matchKw = !kw || (el.getAttribute("data-tg-sub-search") || "").includes(kw);
    const gradeState = el.getAttribute("data-tg-sub-grade") || "ungraded";
    const matchGrade = fTugasGradeAdmin === "all" || gradeState === fTugasGradeAdmin;
    const match = matchKw && matchGrade;
    el.style.display = match ? "" : "none";
    if (match) subVisible++;
  });
  const subCountEl = document.getElementById("tg_sub_count");
  if (subCountEl) subCountEl.textContent = String(subVisible);

  let notVisible = 0;
  document.querySelectorAll("[data-tg-not-search]").forEach((el) => {
    const match = !kw || (el.getAttribute("data-tg-not-search") || "").includes(kw);
    el.style.display = match ? "" : "none";
    if (match) notVisible++;
  });
  const notCountEl = document.getElementById("tg_not_count");
  if (notCountEl) notCountEl.textContent = String(notVisible);
}

function onTugasSiswaSearch(val) {
  qTugasSiswaAdmin = val || "";
  applyTugasAdminFilters();
}

function onTugasGradeFilterChange(val) {
  fTugasGradeAdmin = val || "all";
  applyTugasAdminFilters();
}

function formatDeadline(val) {
  if (!val) return "Tanpa tenggat";
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return String(val);
  return d.toLocaleString("id-ID", { weekday: "long", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

function hapusTugas(id) {
  const t = getTugasList().find((x) => x.id === id);
  if (!t) return;
  if (!confirm(`Hapus tugas "${t.judul}"?`)) return;
  D.tugas = getTugasList().filter((x) => x.id !== id);
  if (curTugasId === id) curTugasId = null;
  save();
  draw();
  toast("Tugas dihapus");
}

function pTugas() {
  D.tugas = getTugasList();
  hydrateAdminTugasSubsCache();
  if (!tugasSubLoaded && !tugasSubLoading) {
    setTimeout(() => loadTugasSubmissions(false), 0);
  }
  const isWaitingSubs = !tugasSubLoaded && !tugasSubHydrated;

  /* LEVEL 1: Pilih Kelas (Konsisten dengan Absensi & Data Siswa) */
  if (!curTugasKls && !curTugasId) {
    const klsList = [...(typeof getKelasList === "function" ? getKelasList() : D.daftar_kelas || [])].sort((a, b) => {
      if (typeof getKelasMeta === "function") {
        const ma = getKelasMeta(a);
        const mb = getKelasMeta(b);
        if (ma.order !== mb.order) return ma.order - mb.order;
        return ma.clean.localeCompare(mb.clean, "id", { numeric: true });
      }
      return String(a).localeCompare(String(b), "id", { numeric: true });
    });

    const cards = klsList.map((k, idx) => {
      const safeK = esc(k).replace(/'/g, "\\'");
      const labelK = /^kelas\b/i.test(k) ? k : `Kelas ${k}`;
      const meta = typeof getKelasMeta === "function" ? getKelasMeta(k) : { bg: "#e0f2fe" };
      const icon = typeof getKelasIcon === "function" ? getKelasIcon(k, idx) : "📝";
      const tugasForKls = D.tugas.filter((t) => typeof matchTugasKelas === "function" ? matchTugasKelas(k, t.kelas) : t.kelas === k);
      const siswaCount = ((D.kelas_siswa && D.kelas_siswa[k]) || []).length;
      const kLower = String(k || "").trim().toLowerCase();
      const ungradedForKls = tugasSubLoaded
        ? tugasSubCache.filter((s) => s && String(s.kelas || "").trim().toLowerCase() === kLower && (s.nilai === null || s.nilai === undefined)).length
        : 0;

      return `
        <div class="crud-card has-thumb" style="cursor:pointer" onclick="openTugasKelas('${safeK}')">
          <div class="crud-thumb" style="background:${meta.bg};font-size:30px">${icon}</div>
          <div class="crud-card-main">
            <div class="crud-card-left">
              <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
                <h3 class="crud-card-title">${esc(labelK)}</h3>
                ${ungradedForKls > 0 ? `<span title="${ungradedForKls} belum dinilai" style="min-width:20px;height:20px;padding:0 6px;border-radius:999px;background:var(--primary);color:#fff;font-size:11.5px;font-weight:700;display:inline-flex;align-items:center;justify-content:center;line-height:1">${ungradedForKls}</span>` : ""}
              </div>
              <div class="crud-card-sub">${tugasForKls.length} tugas · ${siswaCount} siswa</div>
            </div>
            <div class="crud-actions">
              <button type="button" class="btn sm ghost" onclick="event.stopPropagation();openTugasKelas('${safeK}')">Buka →</button>
            </div>
          </div>
        </div>`;
    }).join("");

    return `
      ${renderBreadcrumb([{ label: "Tugas" }])}
      <div class="crud-header">
        <div class="crud-search-wrap">
          ${ICON_SEARCH}
          <input type="text" class="crud-search-input" placeholder="Cari nama kelas..." oninput="onCrudSearch(this.value)" />
        </div>
      </div>
      <div class="crud-card-list">
        ${cards || `<div class="crud-empty">Belum ada kelas. Tambahkan kelas terlebih dahulu di menu <b>Data Siswa</b>.</div>`}
      </div>
    `;
  }

  const klsLabel = curTugasKls
    ? (/^kelas\b/i.test(curTugasKls) ? curTugasKls : `Kelas ${curTugasKls}`)
    : "Semua Kelas";

  /* LEVEL 2: Daftar Tugas di Kelas Terpilih */
  if (!curTugasId) {
    const tugasInKelas = D.tugas.filter((t) =>
      !curTugasKls || (typeof matchTugasKelas === "function" ? matchTugasKelas(curTugasKls, t.kelas) : t.kelas === curTugasKls)
    );

    const cards = tugasInKelas.map((t) => {
      const subs = tugasSubCache.filter((s) =>
        s.tugas_id === t.id && (!curTugasKls || String(s.kelas || "").toLowerCase() === String(curTugasKls).toLowerCase())
      );
      const gradedCount = subs.filter((s) => s.nilai !== null && s.nilai !== undefined).length;
      const ungradedCount = subs.length - gradedCount;
      const safeId = esc(t.id).replace(/'/g, "\\'");
      const pubBadge = t.published === false
        ? `<span class="badge" style="background:#f1f5f9;color:var(--text-muted)">Draft</span>`
        : "";

      return `
        <div class="crud-card has-thumb" style="cursor:pointer" onclick="bukaTugas('${safeId}','submissions')">
          <div class="crud-thumb" style="background:#e0f2fe;color:#0369a1;font-size:24px">📝</div>
          <div class="crud-card-main">
            <div class="crud-card-left">
              <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
                <h3 class="crud-card-title">${esc(t.judul)}</h3>
                ${pubBadge}
                ${ungradedCount > 0 ? `<span title="${ungradedCount} belum dinilai" style="min-width:20px;height:20px;padding:0 6px;border-radius:999px;background:var(--primary);color:#fff;font-size:11.5px;font-weight:700;display:inline-flex;align-items:center;justify-content:center;line-height:1">${ungradedCount}</span>` : ""}
              </div>
              <div class="crud-card-sub">Tenggat: ${esc(formatDeadline(t.deadline))} · ${subs.length} terkumpul${ungradedCount === 0 && subs.length ? " · semua dinilai" : ""}</div>
            </div>
            <div class="crud-actions" onclick="event.stopPropagation()">
              <div class="crud-menu-wrap">
                <button type="button" class="crud-menu-btn" onclick="toggleCrudMenu(this,event)" title="Aksi" aria-label="Menu aksi">${ICON_MORE}</button>
                <div class="crud-menu-pop">
                  <button type="button" class="crud-menu-item" onclick="closeCrudMenus();bukaTugas('${safeId}','submissions')">📥 Periksa Pengumpulan</button>
                  <button type="button" class="crud-menu-item" onclick="closeCrudMenus();bukaTugas('${safeId}','edit')">✏️ Edit Tugas</button>
                  <button type="button" class="crud-menu-item danger" onclick="closeCrudMenus();hapusTugas('${safeId}')">🗑️ Hapus</button>
                </div>
              </div>
            </div>
          </div>
        </div>`;
    }).join("");

    return `
      ${renderBreadcrumb([
        { label: "Tugas", onClick: "curTugasKls=null;curTugasId=null;draw()" },
        { label: klsLabel }
      ])}
      <div class="crud-header">
        <div class="crud-search-wrap">
          ${ICON_SEARCH}
          <input type="text" class="crud-search-input" placeholder="Cari judul tugas..." oninput="onCrudSearch(this.value)" />
        </div>
        <button class="crud-btn-add" onclick="bukaTugas('__new__','edit')">${ICON_PLUS} Buat Tugas</button>
      </div>
      <div class="crud-card-list">
        ${cards || `<div class="crud-empty">Belum ada tugas untuk ${esc(klsLabel)}. Klik tombol <b>+ Buat Tugas</b> untuk membuat tugas baru.</div>`}
      </div>
    `;
  }

  /* LEVEL 3A: Form Buat / Edit Tugas */
  const isNew = curTugasId === "__new__";
  const item = isNew
    ? { id: "", judul: "", deskripsi: "", kelas: curTugasKls || "Semua", deadline: "", published: true }
    : getTugasList().find((x) => x.id === curTugasId);
  if (!item) {
    curTugasId = null;
    return pTugas();
  }

  if (tugasViewMode === "edit") {
    return `
      ${renderBreadcrumb([
        { label: "Tugas", onClick: "curTugasKls=null;curTugasId=null;draw()" },
        { label: klsLabel, onClick: "curTugasId=null;draw()" },
        { label: isNew ? "Buat Tugas Baru" : `Edit: ${item.judul}` }
      ])}
      <div class="panel">
        <label style="margin-top:0">Judul Tugas</label>
        <input id="tg_judul" type="text" value="${esc(item.judul)}" placeholder="Contoh: Tugas 1 — Latihan Soal GLBB" />

        <label>Tenggat Waktu (Opsional)</label>
        <input id="tg_deadline" type="datetime-local" value="${esc(item.deadline || "")}" />

        <label>Instruksi / Deskripsi Tugas</label>
        <textarea id="tg_desc" style="min-height:140px" placeholder="Jelaskan soal atau instruksi pengerjaan (misal: Kerjakan halaman 24 no 1–5 di buku tulis, lalu foto atau gabung jadi PDF).">${esc(item.deskripsi || "")}</textarea>

        <label style="display:flex;align-items:center;gap:8px;cursor:pointer;margin-top:14px;font-weight:600">
          <input id="tg_pub" type="checkbox" ${item.published !== false ? "checked" : ""} style="width:auto" />
          Terbitkan tugas agar terlihat oleh siswa
        </label>

        <div class="row" style="margin-top:18px;gap:8px">
          <button type="button" class="btn" onclick="saveTugasForm()">Simpan Tugas</button>
          <button type="button" class="btn ghost" onclick="${isNew ? "curTugasId=null" : "tugasViewMode='submissions'"};isDirty=false;draw()">Batal</button>
        </div>
      </div>
    `;
  }

  /* LEVEL 3B: Periksa Pengumpulan & Penilaian (Khusus Kelas Terpilih) */
  const subsInKelas = tugasSubCache.filter((s) =>
    s.tugas_id === item.id && (!curTugasKls || String(s.kelas || "").toLowerCase() === String(curTugasKls).toLowerCase())
  );

  const kw = qTugasSiswaAdmin.toLowerCase().trim();

  const kelasPool = curTugasKls
    ? [curTugasKls]
    : (D.daftar_kelas || []).filter((k) => !item.kelas || item.kelas === "Semua" || (typeof matchTugasKelas === "function" ? matchTugasKelas(k, item.kelas) : k === item.kelas));

  const submittedKeys = new Set(subsInKelas.map((s) => `${String(s.kelas).toLowerCase()}__${String(s.nama).toLowerCase()}`));
  const notSubmitted = [];
  kelasPool.forEach((k) => {
    ((D.kelas_siswa && D.kelas_siswa[k]) || []).forEach((nama) => {
      if (!submittedKeys.has(`${k.toLowerCase()}__${String(nama).toLowerCase()}`)) {
        notSubmitted.push({ kelas: k, nama });
      }
    });
  });

  let subVisibleCount = 0;
  const subCards = subsInKelas.map((s) => {
    const files = Array.isArray(s.files) ? s.files : [];
    const safeSubId = esc(s.id).replace(/'/g, "\\'");
    const searchStr = esc(`${s.nama} ${s.kelas} ${s.email}`).toLowerCase();
    const isGraded = s.nilai !== null && s.nilai !== undefined;
    const gradeKey = isGraded ? "graded" : "ungraded";
    const matchKw = !kw || searchStr.includes(kw);
    const matchGrade = fTugasGradeAdmin === "all" || gradeKey === fTugasGradeAdmin;
    const match = matchKw && matchGrade;
    if (match) subVisibleCount++;
    const tgl = s.submitted_at ? new Date(Number(s.submitted_at)).toLocaleString("id-ID", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "";
    const gradeBadge = isGraded
      ? `<span class="badge" style="background:#dcfce7;color:#15803d;font-weight:700">Nilai: ${s.nilai}</span>`
      : `<span class="badge" style="background:#fef3c7;color:#b45309;font-weight:700">Belum dinilai</span>`;

    return `
      <div data-tg-sub-search="${searchStr}" data-tg-sub-grade="${gradeKey}" onclick="openGradeTugasModal('${safeSubId}')" style="${match ? "" : "display:none;"}display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 14px;background:var(--bg);border:1px solid var(--border);border-radius:10px;cursor:pointer;transition:border-color 0.15s ease" onmouseover="this.style.borderColor='var(--primary)'" onmouseout="this.style.borderColor='var(--border)'">
        <div style="min-width:0;flex:1">
          <b style="display:block;font-size:14px;color:var(--text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis" title="${esc(s.nama)}">${esc(s.nama)}</b>
          <div style="font-size:12px;color:var(--text-muted);margin-top:2px">${files.length} lampiran · ${esc(tgl)}</div>
          <div style="margin-top:6px">${gradeBadge}</div>
        </div>
        <span style="font-size:13px;font-weight:700;color:var(--primary);white-space:nowrap;flex-shrink:0">Periksa →</span>
      </div>`;
  }).join("");

  let notVisibleCount = 0;
  const notBadgesHtml = notSubmitted.map((x) => {
    const searchStr = esc(`${x.nama} ${x.kelas}`).toLowerCase();
    const match = !kw || searchStr.includes(kw);
    if (match) notVisibleCount++;
    return `<span data-tg-not-search="${searchStr}" class="badge" style="background:var(--bg);color:var(--text-muted);${match ? "" : "display:none"}">${esc(x.nama)} (${esc(x.kelas)})</span>`;
  }).join("");

  const totalSiswaKls = curTugasKls ? ((D.kelas_siswa && D.kelas_siswa[curTugasKls]) || []).length : 0;

  return `
    ${renderBreadcrumb([
      { label: "Tugas", onClick: "curTugasKls=null;curTugasId=null;draw()" },
      { label: klsLabel, onClick: "curTugasId=null;draw()" },
      { label: item.judul }
    ])}
    <div class="panel" style="margin-bottom:16px;padding:18px 20px">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap">
        <div>
          <h3 style="margin:0 0 4px;font-size:18px">${esc(item.judul)}</h3>
          <div style="font-size:13px;color:var(--text-muted)">Tenggat: ${esc(formatDeadline(item.deadline))} · <b>${subsInKelas.length}${totalSiswaKls ? ` / ${totalSiswaKls}` : ""}</b> mengumpulkan</div>
        </div>
        <div class="row" style="gap:8px">
          <button type="button" class="btn sm ghost" onclick="loadTugasSubmissions(true)">↻ Refresh</button>
          <button type="button" class="btn sm" onclick="tugasViewMode='edit';draw()">✏️ Edit Tugas</button>
        </div>
      </div>
    </div>

    <div class="crud-header" style="margin-bottom:14px;gap:10px;flex-wrap:wrap">
      <div class="crud-search-wrap" style="flex:1;min-width:200px">
        ${ICON_SEARCH}
        <input type="text" class="crud-search-input" value="${esc(qTugasSiswaAdmin)}" placeholder="Cari nama siswa..." oninput="onTugasSiswaSearch(this.value)" />
      </div>
      <select onchange="onTugasGradeFilterChange(this.value)" style="width:auto;min-width:160px">
        <option value="all" ${fTugasGradeAdmin === "all" ? "selected" : ""}>Semua Status (${subsInKelas.length})</option>
        <option value="ungraded" ${fTugasGradeAdmin === "ungraded" ? "selected" : ""}>Belum Dinilai (${subsInKelas.filter(s => s.nilai === null || s.nilai === undefined).length})</option>
        <option value="graded" ${fTugasGradeAdmin === "graded" ? "selected" : ""}>Sudah Dinilai (${subsInKelas.filter(s => s.nilai !== null && s.nilai !== undefined).length})</option>
      </select>
    </div>

    <details open style="background:var(--surface);border:1px solid var(--border);border-radius:12px;padding:12px 16px;margin-bottom:14px">
      <summary style="cursor:pointer;font-weight:700;font-size:14px;color:var(--text)">Sudah Mengumpulkan ${isWaitingSubs ? "" : `(<span id="tg_sub_count">${subVisibleCount}</span> siswa)`}</summary>
      ${(isWaitingSubs || (tugasSubLoading && !subsInKelas.length))
        ? `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(270px,1fr));gap:10px;margin-top:12px">${typeof renderAdminSkeletonRows === "function" ? renderAdminSkeletonRows(4) : Array(4).fill('<div style="height:82px;border-radius:10px;background:var(--bg);border:1px solid var(--border);opacity:0.65"></div>').join("")}</div>`
        : (subsInKelas.length
            ? `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(270px,1fr));gap:10px;margin-top:12px">${subCards}</div>`
            : `<div style="margin-top:12px;font-size:13.5px;color:var(--text-muted)">Belum ada siswa yang mengumpulkan tugas ini.</div>`)}
    </details>

    ${notSubmitted.length ? `
      <details style="background:var(--surface);border:1px solid var(--border);border-radius:12px;padding:12px 16px">
        <summary style="cursor:pointer;font-weight:700;font-size:14px;color:var(--text-muted)">Belum Mengumpulkan (<span id="tg_not_count">${notVisibleCount}</span> siswa)</summary>
        <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:12px">
          ${notBadgesHtml}
        </div>
      </details>
    ` : ""}
  `;
}

function saveTugasForm() {
  const judul = ($("#tg_judul").value || "").trim();
  if (!judul) return toast("Judul tugas tidak boleh kosong");
  const deadline = $("#tg_deadline").value || "";
  const deskripsi = ($("#tg_desc").value || "").trim();
  const published = $("#tg_pub").checked;

  D.tugas = getTugasList();
  if (curTugasId === "__new__") {
    const newId = "tg_" + Date.now();
    D.tugas.unshift({ id: newId, judul, kelas: curTugasKls || "Semua", deadline, deskripsi, published, createdAt: Date.now() });
    curTugasId = newId;
  } else {
    const idx = D.tugas.findIndex((x) => x.id === curTugasId);
    if (idx !== -1) {
      D.tugas[idx] = { ...D.tugas[idx], judul, kelas: D.tugas[idx].kelas || curTugasKls || "Semua", deadline, deskripsi, published };
    }
  }
  tugasViewMode = "submissions";
  isDirty = false;
  save();
  draw();
}

let tgViewerState = { files: [], index: 0, zoom: 1, rotate: 0 };
let tgModalQueueMode = "task"; // 'task' | 'dashboard'
let tgDashboardQueueIds = [];

function ensureAdminTugasGradeStyles() {
  if (document.getElementById("tg_admin_grade_style")) return;
  const st = document.createElement("style");
  st.id = "tg_admin_grade_style";
  st.textContent = `
    .tg-split-overlay {
      position: fixed;
      inset: 0;
      z-index: 9500;
      background: #0f172a;
      display: grid;
      grid-template-columns: minmax(0, 1fr) 360px;
      height: 100vh;
      width: 100vw;
      overflow: hidden;
    }
    .tg-split-left {
      display: flex;
      flex-direction: column;
      min-width: 0;
      min-height: 0;
      background: #0f172a;
      color: #f8fafc;
    }
    .tg-split-topbar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 10px 16px;
      background: rgba(15, 23, 42, 0.96);
      border-bottom: 1px solid rgba(255, 255, 255, 0.1);
      flex-shrink: 0;
      flex-wrap: wrap;
    }
    .tg-split-tools {
      display: flex;
      align-items: center;
      gap: 6px;
      flex-wrap: wrap;
    }
    .tg-stage-btn {
      border: 1px solid rgba(255, 255, 255, 0.18);
      background: rgba(255, 255, 255, 0.08);
      color: #f8fafc;
      border-radius: 8px;
      padding: 6px 10px;
      font-size: 12.5px;
      font-weight: 600;
      cursor: pointer;
      text-decoration: none;
      display: inline-flex;
      align-items: center;
      gap: 4px;
      white-space: nowrap;
    }
    .tg-stage-btn:hover:not(:disabled) {
      background: rgba(255, 255, 255, 0.18);
    }
    .tg-stage-btn:disabled {
      opacity: 0.35;
      cursor: default;
    }
    .tg-split-stage {
      flex: 1;
      min-height: 0;
      overflow: auto;
      display: flex;
      padding: 16px;
      background: #0b1220;
    }
    .tg-split-stage img {
      margin: auto;
      display: block;
      max-width: 100%;
      max-height: 100%;
      object-fit: contain;
      border-radius: 6px;
      transition: transform 0.15s ease;
      transform-origin: center center;
      user-select: none;
      flex-shrink: 0;
      box-shadow: 0 12px 36px rgba(0, 0, 0, 0.45);
    }
    .tg-split-stage iframe {
      width: 100%;
      height: 100%;
      min-height: 420px;
      border: 0;
      border-radius: 8px;
      background: #fff;
    }
    .tg-split-thumbs {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 10px 16px;
      background: rgba(15, 23, 42, 0.96);
      border-top: 1px solid rgba(255, 255, 255, 0.1);
      overflow-x: auto;
      flex-shrink: 0;
    }
    .tg-thumb-item {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 4px 10px 4px 4px;
      border-radius: 8px;
      border: 1.5px solid rgba(255, 255, 255, 0.14);
      background: rgba(255, 255, 255, 0.06);
      color: #cbd5e1;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
      flex-shrink: 0;
      max-width: 170px;
    }
    .tg-thumb-item.active {
      border-color: var(--primary, #0284c7);
      background: rgba(2, 132, 199, 0.22);
      color: #fff;
    }
    .tg-thumb-item img,
    .tg-thumb-pdf {
      width: 34px;
      height: 34px;
      border-radius: 5px;
      object-fit: cover;
      flex-shrink: 0;
      background: #fff;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      color: #dc2626;
      font-size: 15px;
    }
    .tg-split-right {
      display: flex;
      flex-direction: column;
      min-height: 0;
      background: var(--surface, #fff);
      border-left: 1px solid var(--border);
    }
    .tg-split-side-head {
      display: flex;
      flex-direction: column;
      gap: 10px;
      padding: 14px 18px;
      border-bottom: 1px solid var(--border);
      flex-shrink: 0;
    }
    .tg-split-side-body {
      flex: 1;
      overflow-y: auto;
      padding: 16px 18px;
    }
    .tg-split-side-foot {
      padding: 14px 18px;
      border-top: 1px solid var(--border);
      background: var(--surface, #fff);
      flex-shrink: 0;
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    @media (max-width: 860px) {
      .tg-split-overlay {
        grid-template-columns: 1fr;
        grid-template-rows: minmax(48vh, 1fr) auto;
        overflow-y: auto;
      }
      .tg-split-right {
        border-left: 0;
        border-top: 1px solid var(--border);
      }
    }
  `;
  document.head.appendChild(st);
}

function normalizeAdminImageUrl(f, size = 2400) {
  const url = String((f && f.url) || "");
  if (f && f.provider === "gdrive" && f.publicId) {
    return `https://drive.google.com/thumbnail?id=${encodeURIComponent(f.publicId)}&sz=w${size}`;
  }
  if (url.includes("res.cloudinary.com") && /\.(heic|heif)(\?|$)/i.test(url)) {
    return url.replace("/image/upload/", "/image/upload/f_jpg,q_auto/");
  }
  return url;
}

function getHighResAdminImageUrl(f) {
  return normalizeAdminImageUrl(f, 2400);
}

function renderSplitAttachmentStage() {
  const stageEl = document.getElementById("tg_split_stage");
  const nameEl = document.getElementById("tg_split_fname");
  const openEl = document.getElementById("tg_split_open_orig");
  const imgToolsEl = document.getElementById("tg_split_img_tools");
  const zoomLblEl = document.getElementById("tg_split_zoom_lbl");
  if (!stageEl) return;

  const { files, index, zoom, rotate } = tgViewerState;
  if (!files.length) {
    if (nameEl) nameEl.textContent = "Tidak ada lampiran";
    if (openEl) openEl.style.display = "none";
    if (imgToolsEl) imgToolsEl.style.display = "none";
    stageEl.innerHTML = `<div style="color:#94a3b8;font-size:14px">Siswa tidak melampirkan file.</div>`;
    return;
  }

  const cur = files[index] || files[0];
  const isPdf = cur.format === "pdf" || /\.pdf(\?|$)/i.test(cur.url || "") || cur.resourceType === "raw";
  const openUrl = cur.viewUrl || cur.url;

  if (nameEl) {
    const label = cur.name || (isPdf ? `Dokumen ${index + 1}.pdf` : `Foto ${index + 1}`);
    nameEl.textContent = files.length > 1 ? `${label} (${index + 1}/${files.length})` : label;
  }
  if (openEl) {
    openEl.href = openUrl;
    openEl.style.display = "inline-flex";
  }
  if (imgToolsEl) imgToolsEl.style.display = isPdf ? "none" : "flex";
  if (zoomLblEl) zoomLblEl.textContent = `${Math.round(zoom * 100)}%`;

  if (isPdf) {
    stageEl.innerHTML = `<iframe src="${esc(cur.url)}" title="${esc(cur.name || "PDF Tugas")}"></iframe>`;
  } else {
    const hiRes = getHighResAdminImageUrl(cur);
    stageEl.innerHTML = `<img id="tg_split_img" src="${esc(hiRes)}" referrerpolicy="no-referrer" alt="${esc(cur.name || "Foto tugas")}" onload="applySplitImgTransform()" onerror="this.outerHTML='<div style=\'margin:auto;text-align:center;color:#cbd5e1;font-size:14px;padding:24px\'>Preview format gambar ini tidak didukung browser.<br><span style=\'font-size:12.5px;color:#94a3b8\'>Klik <b>File asli ↗</b> di kanan atas untuk membuka atau mengunduh file.</span></div>'" onclick="zoomSplitViewer(tgViewerState.zoom === 1 ? 1 : -(tgViewerState.zoom - 1))" style="cursor:zoom-in" />`;
    applySplitImgTransform();
  }

  document.querySelectorAll("#tg_split_thumbs .tg-thumb-item").forEach((btn, idx) => {
    btn.classList.toggle("active", idx === index);
  });
}

function applySplitImgTransform() {
  const stageEl = document.getElementById("tg_split_stage");
  const imgEl = document.getElementById("tg_split_img");
  if (!stageEl || !imgEl) return;
  const { zoom, rotate } = tgViewerState;
  const nw = imgEl.naturalWidth || 0;
  const nh = imgEl.naturalHeight || 0;

  if (zoom === 1 || !nw || !nh) {
    imgEl.style.width = "";
    imgEl.style.height = "";
    imgEl.style.maxWidth = "100%";
    imgEl.style.maxHeight = "100%";
  } else {
    const availW = Math.max(200, stageEl.clientWidth - 32);
    const availH = Math.max(200, stageEl.clientHeight - 32);
    const baseScale = Math.min(availW / nw, availH / nh, 1);
    const baseW = Math.round(nw * baseScale);
    const baseH = Math.round(nh * baseScale);
    imgEl.style.maxWidth = "none";
    imgEl.style.maxHeight = "none";
    imgEl.style.width = `${Math.round(baseW * zoom)}px`;
    imgEl.style.height = `${Math.round(baseH * zoom)}px`;
  }
  imgEl.style.transform = rotate ? `rotate(${rotate}deg)` : "";
  imgEl.style.cursor = zoom > 1 ? "zoom-out" : "zoom-in";
}

function selectSplitAttachment(idx) {
  if (idx < 0 || idx >= tgViewerState.files.length) return;
  tgViewerState.index = idx;
  tgViewerState.zoom = 1;
  tgViewerState.rotate = 0;
  renderSplitAttachmentStage();
}

function zoomSplitViewer(delta) {
  tgViewerState.zoom = Math.max(0.5, Math.min(3, Number((tgViewerState.zoom + delta).toFixed(2))));
  const zoomLblEl = document.getElementById("tg_split_zoom_lbl");
  if (zoomLblEl) zoomLblEl.textContent = `${Math.round(tgViewerState.zoom * 100)}%`;
  applySplitImgTransform();
}

function rotateSplitViewer() {
  tgViewerState.rotate = (tgViewerState.rotate + 90) % 360;
  applySplitImgTransform();
}

function getActiveTugasQueueForModal(sub) {
  if (tgModalQueueMode === "dashboard" && tgDashboardQueueIds.length) {
    const byId = new Map(tugasSubCache.map((s) => [s.id, s]));
    const list = tgDashboardQueueIds.map((id) => byId.get(id)).filter(Boolean);
    if (list.length) return list;
  }
  const tugasId = curTugasId || (sub && sub.tugas_id) || "";
  const kw = qTugasSiswaAdmin.toLowerCase().trim();
  const pool = tugasSubCache.filter((s) =>
    s.tugas_id === tugasId && (!curTugasKls || String(s.kelas || "").toLowerCase() === String(curTugasKls).toLowerCase())
  );
  const filtered = pool.filter((s) => {
    const searchStr = `${s.nama} ${s.kelas} ${s.email}`.toLowerCase();
    const matchKw = !kw || searchStr.includes(kw);
    const isGraded = s.nilai !== null && s.nilai !== undefined;
    const matchGrade = fTugasGradeAdmin === "all" || (fTugasGradeAdmin === "graded" ? isGraded : !isGraded);
    return matchKw && matchGrade;
  });
  return filtered.some((s) => s.id === (sub && sub.id)) ? filtered : pool;
}

function removeGradeTugasModalEl() {
  const el = document.getElementById("grade_tugas_modal");
  if (el) el.remove();
  if (window._tgSplitKeyHandler) {
    document.removeEventListener("keydown", window._tgSplitKeyHandler);
    window._tgSplitKeyHandler = null;
  }
}

function closeGradeTugasModal() {
  removeGradeTugasModalEl();
  tgModalQueueMode = "task";
  tgDashboardQueueIds = [];
}

function openGradeTugasModal(subId, mode = "") {
  removeGradeTugasModalEl();
  if (mode === "dashboard") {
    tgModalQueueMode = "dashboard";
    const pending = tugasSubCache
      .filter((s) => s && (s.nilai === null || s.nilai === undefined))
      .sort((a, b) => (Number(b.submitted_at) || 0) - (Number(a.submitted_at) || 0));
    tgDashboardQueueIds = pending.map((s) => s.id);
    if (subId && !tgDashboardQueueIds.includes(subId)) {
      tgDashboardQueueIds.unshift(subId);
    }
  } else if (mode === "task") {
    tgModalQueueMode = "task";
    tgDashboardQueueIds = [];
  }
  const sub = tugasSubCache.find((s) => s.id === subId);
  if (!sub) return;
  ensureAdminTugasGradeStyles();

  const queue = getActiveTugasQueueForModal(sub);
  const curIdx = queue.findIndex((s) => s.id === sub.id);
  const prevSub = curIdx > 0 ? queue[curIdx - 1] : null;
  const nextSub = curIdx >= 0 && curIdx < queue.length - 1 ? queue[curIdx + 1] : null;
  const nextUngraded = queue.find((s, i) => i > curIdx && (s.nilai === null || s.nilai === undefined))
    || queue.find((s) => s.id !== sub.id && (s.nilai === null || s.nilai === undefined))
    || nextSub;

  const files = Array.isArray(sub.files) ? sub.files : [];
  tgViewerState = { files, index: 0, zoom: 1, rotate: 0 };

  const thumbsHtml = files.length > 1 ? `
    <div id="tg_split_thumbs" class="tg-split-thumbs">
      ${files.map((f, idx) => {
        const isPdf = f.format === "pdf" || /\.pdf(\?|$)/i.test(f.url || "") || f.resourceType === "raw";
        const fname = f.name || (isPdf ? `PDF ${idx + 1}` : `Foto ${idx + 1}`);
        const thumbUrl = isPdf ? "" : normalizeAdminImageUrl(f, 200);
        const media = isPdf
          ? `<span class="tg-thumb-pdf">📄</span>`
          : `<img src="${esc(thumbUrl)}" referrerpolicy="no-referrer" alt="" />`;
        return `
          <button type="button" class="tg-thumb-item${idx === 0 ? " active" : ""}" onclick="selectSplitAttachment(${idx})">
            ${media}
            <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(fname)}</span>
          </button>`;
      }).join("")}
    </div>` : "";

  const safeSubId = esc(sub.id).replace(/'/g, "\'");
  const safeNextId = nextUngraded ? esc(nextUngraded.id).replace(/'/g, "\'") : "";
  const prevBtnHtml = prevSub
    ? `<button type="button" class="btn sm ghost" title="Siswa sebelumnya" onclick="openGradeTugasModal('${esc(prevSub.id).replace(/'/g, "\'")}')">‹</button>`
    : `<button type="button" class="btn sm ghost" disabled>‹</button>`;
  const nextBtnHtml = nextSub
    ? `<button type="button" class="btn sm ghost" title="Siswa berikutnya" onclick="openGradeTugasModal('${esc(nextSub.id).replace(/'/g, "\'")}')">›</button>`
    : `<button type="button" class="btn sm ghost" disabled>›</button>`;

  const el = document.createElement("div");
  el.id = "grade_tugas_modal";
  el.className = "tg-split-overlay";
  el.innerHTML = `
    <div class="tg-split-left">
      <div class="tg-split-topbar">
        <div id="tg_split_fname" style="font-size:13.5px;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:360px"></div>
        <div class="tg-split-tools">
          <div id="tg_split_img_tools" style="display:flex;align-items:center;gap:6px">
            <button type="button" class="tg-stage-btn" onclick="zoomSplitViewer(-0.25)" title="Perkecil">−</button>
            <span id="tg_split_zoom_lbl" style="font-size:12.5px;min-width:40px;text-align:center;color:#cbd5e1">100%</span>
            <button type="button" class="tg-stage-btn" onclick="zoomSplitViewer(0.25)" title="Perbesar">+</button>
            <button type="button" class="tg-stage-btn" onclick="rotateSplitViewer()" title="Putar 90°">↻ Putar</button>
          </div>
          <a id="tg_split_open_orig" class="tg-stage-btn" href="#" target="_blank" rel="noopener">File asli ↗</a>
        </div>
      </div>
      <div id="tg_split_stage" class="tg-split-stage"></div>
      ${thumbsHtml}
    </div>

    <div class="tg-split-right">
      <div class="tg-split-side-head">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
          <div style="display:flex;align-items:center;gap:6px">
            ${queue.length > 1 ? `${prevBtnHtml}${nextBtnHtml}<span style="font-size:12.5px;font-weight:600;color:var(--text-muted);margin-left:4px">${curIdx >= 0 ? `${curIdx + 1} / ${queue.length}` : ""}</span>` : ""}
          </div>
          <div style="display:flex;align-items:center;gap:6px">
            <div class="crud-menu-wrap">
              <button type="button" class="crud-menu-btn" onclick="toggleCrudMenu(this,event)" title="Opsi lainnya" aria-label="Opsi lainnya">${ICON_MORE}</button>
              <div class="crud-menu-pop">
                <button type="button" class="crud-menu-item danger" onclick="closeCrudMenus();hapusSubmissionAdmin('${safeSubId}')">🗑️ Hapus Kiriman</button>
              </div>
            </div>
            <button type="button" class="qe-modal-close" onclick="closeGradeTugasModal()" title="Tutup">✕</button>
          </div>
        </div>
        <div style="min-width:0">
          <h3 style="margin:0;font-size:17px;line-height:1.3">${esc(sub.nama)} <span style="font-weight:600;color:var(--text-muted);font-size:14px">· ${esc(sub.kelas)}</span></h3>
          ${tgModalQueueMode === "dashboard" ? (() => {
            const tObj = (typeof getTugasList === "function" ? getTugasList() : []).find((x) => x.id === sub.tugas_id);
            const tTitle = tObj ? tObj.judul : (sub.tugas_id || "Tugas");
            return `<div style="font-size:12.5px;font-weight:600;color:var(--primary);margin-top:3px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(tTitle)}</div>`;
          })() : ""}
        </div>
      </div>

      <div class="tg-split-side-body">
        ${sub.catatan_siswa ? `<div style="padding:10px 12px;background:var(--bg);border:1px solid var(--border);border-radius:10px;font-size:13px;margin-bottom:14px"><b>Catatan siswa:</b> ${esc(sub.catatan_siswa)}</div>` : ""}

        <label style="margin-top:0">Nilai (0–100)</label>
        <input id="gr_nilai" type="number" min="0" max="100" value="${sub.nilai !== null && sub.nilai !== undefined ? esc(sub.nilai) : ""}" placeholder="0–100" />

        <label>Catatan Guru (Opsional)</label>
        <textarea id="gr_catatan" style="min-height:110px" placeholder="Tulis catatan untuk siswa...">${esc(sub.catatan_guru || "")}</textarea>
      </div>

      <div class="tg-split-side-foot">
        <div style="display:flex;gap:8px">
          <button type="button" class="btn ${nextUngraded ? "ghost" : ""}" id="gr_save_btn" style="flex:1;justify-content:center;white-space:nowrap" onclick="simpanNilaiTugas('${safeSubId}', '')">Simpan</button>
          ${nextUngraded
            ? `<button type="button" class="btn" id="gr_save_next_btn" style="flex:1.5;justify-content:center;white-space:nowrap" onclick="simpanNilaiTugas('${safeSubId}', '${safeNextId}')">Simpan &amp; Lanjut</button>`
            : ""}
        </div>
      </div>
    </div>`;

  document.body.appendChild(el);
  renderSplitAttachmentStage();

  window._tgSplitKeyHandler = (ev) => {
    if (ev.key === "Escape") {
      closeGradeTugasModal();
      return;
    }
    const tag = (document.activeElement && document.activeElement.tagName || "").toLowerCase();
    if (tag === "input" || tag === "textarea") return;
    if (ev.key === "ArrowLeft") selectSplitAttachment(tgViewerState.index - 1);
    else if (ev.key === "ArrowRight") selectSplitAttachment(tgViewerState.index + 1);
  };
  document.addEventListener("keydown", window._tgSplitKeyHandler);

  const nilaiInput = document.getElementById("gr_nilai");
  if (nilaiInput) nilaiInput.focus();
}

async function simpanNilaiTugas(subId, nextSubId = "") {
  const btn = document.getElementById("gr_save_btn");
  const nextBtn = document.getElementById("gr_save_next_btn");
  const nilaiRaw = document.getElementById("gr_nilai").value;
  const catatanGuru = document.getElementById("gr_catatan").value;
  if (btn) btn.disabled = true;
  if (nextBtn) nextBtn.disabled = true;
  const activeBtn = nextSubId && nextBtn ? nextBtn : btn;
  const prevText = activeBtn ? activeBtn.textContent : "";
  if (activeBtn) activeBtn.textContent = "Menyimpan...";
  try {
    const res = await TugasAPI.grade(subId, nilaiRaw === "" ? null : Number(nilaiRaw), catatanGuru);
    if (res.submission) {
      const idx = tugasSubCache.findIndex((s) => s.id === subId);
      if (idx !== -1) {
        tugasSubCache[idx] = res.submission;
        saveAdminTugasSubsCache(tugasSubCache);
      }
    }
    draw();
    toast("Nilai tugas tersimpan");
    if (nextSubId && tugasSubCache.some((s) => s.id === nextSubId)) {
      openGradeTugasModal(nextSubId);
    } else {
      closeGradeTugasModal();
    }
  } catch (e) {
    toast(e.message || "Gagal menyimpan nilai");
    if (btn) btn.disabled = false;
    if (nextBtn) nextBtn.disabled = false;
    if (activeBtn) activeBtn.textContent = prevText;
  }
}

async function hapusSubmissionAdmin(subId) {
  if (!confirm("Hapus kiriman tugas siswa ini?")) return;
  try {
    await TugasAPI.deleteSubmission(subId);
    tugasSubCache = tugasSubCache.filter((s) => s.id !== subId);
    saveAdminTugasSubsCache(tugasSubCache);
    closeGradeTugasModal();
    draw();
    toast("Kiriman dihapus");
  } catch (e) {
    toast(e.message || "Gagal menghapus kiriman");
  }
}