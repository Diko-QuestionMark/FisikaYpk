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

async function loadTugasSubmissions(force = false, silent = false) {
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
    if (!silent && (tab === "tugas" || tab === "dashboard")) draw();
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
  if (!val) return "Tanpa batas";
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

function getSortedTugasKelasList() {
  return [...(typeof getKelasList === "function" ? getKelasList() : D.daftar_kelas || [])].sort((a, b) => {
    if (typeof getKelasMeta === "function") {
      const ma = getKelasMeta(a);
      const mb = getKelasMeta(b);
      if (ma.order !== mb.order) return ma.order - mb.order;
      return ma.clean.localeCompare(mb.clean, "id", { numeric: true });
    }
    return String(a).localeCompare(String(b), "id", { numeric: true });
  });
}

function getTugasTargetKelasList(targetKelas, allKelas = null) {
  const list = allKelas || getSortedTugasKelasList();
  if (!targetKelas || (typeof targetKelas === "string" && /^semua$/i.test(targetKelas.trim()))) {
    return [...list];
  }
  if (Array.isArray(targetKelas) && !targetKelas.length) return [];
  return list.filter((k) =>
    typeof matchTugasKelas === "function"
      ? matchTugasKelas(k, targetKelas)
      : (Array.isArray(targetKelas) ? targetKelas.includes(k) : targetKelas === k)
  );
}

function formatTugasTargetBadge(targetKelas, allKelas = null) {
  const list = allKelas || getSortedTugasKelasList();
  if (!targetKelas || (typeof targetKelas === "string" && /^semua$/i.test(targetKelas.trim()))) {
    return { short: "Semua kelas", title: list.join(", ") || "Semua kelas", isMulti: true };
  }
  const matched = getTugasTargetKelasList(targetKelas, list);
  if (list.length > 1 && matched.length === list.length) {
    return { short: "Semua kelas", title: matched.join(", "), isMulti: true };
  }
  if (matched.length > 1) {
    return { short: `${matched.length} kelas`, title: matched.join(", "), isMulti: true };
  }
  return { short: matched[0] || String(targetKelas), title: matched[0] || String(targetKelas), isMulti: false };
}

function ensureAdminTugasPickerStyles() {
  if (document.getElementById("tg_kls_picker_style")) return;
  const st = document.createElement("style");
  st.id = "tg_kls_picker_style";
  st.textContent = `
    .tg-kls-grid {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    .tg-kls-chip {
      position: relative;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      padding: 7px 14px;
      border-radius: 999px;
      border: 1.5px solid var(--border);
      background: var(--surface, #fff);
      color: var(--text-muted);
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
      user-select: none;
      margin: 0;
      transition: all 0.15s ease;
    }
    .tg-kls-chip:hover {
      border-color: var(--primary, #0284c7);
      color: var(--text);
    }
    .tg-kls-chip input[type="checkbox"] {
      position: absolute;
      opacity: 0;
      width: 0;
      height: 0;
      margin: 0;
      pointer-events: none;
    }
    .tg-kls-chip.is-checked {
      border-color: var(--primary, #0284c7);
      background: var(--primary-soft, #e0f2fe);
      color: var(--primary, #0284c7);
      font-weight: 700;
    }
  `;
  document.head.appendChild(st);
}

function syncTugasKelasPickerUI() {
  document.querySelectorAll(".tg-kls-cb").forEach((cb) => {
    const chip = cb.closest(".tg-kls-chip");
    if (chip) chip.classList.toggle("is-checked", cb.checked);
  });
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
    const klsList = getSortedTugasKelasList();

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
        <button class="crud-btn-add" onclick="bukaTugas('__new__','edit')">${ICON_PLUS} Buat Tugas</button>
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

    const renderTugasCard = (t) => {
      const subs = tugasSubCache.filter((s) =>
        s.tugas_id === t.id && (!curTugasKls || String(s.kelas || "").toLowerCase() === String(curTugasKls).toLowerCase())
      );
      const gradedCount = subs.filter((s) => s.nilai !== null && s.nilai !== undefined).length;
      const ungradedCount = subs.length - gradedCount;
      const isPub = t.published !== false;
      const safeId = esc(t.id).replace(/'/g, "\\'");
      const pubBadge = !isPub
        ? `<span style="padding:1px 7px;border-radius:999px;font-size:10.5px;font-weight:700;background:#fffbeb;color:#b45309;border:1px solid #fde68a;white-space:nowrap">Draft</span>`
        : "";
      const targetInfo = formatTugasTargetBadge(t.kelas);
      const secondaryParts = [
        targetInfo.isMulti ? `<span title="${esc(targetInfo.title)}" style="color:var(--primary);font-weight:600">${esc(targetInfo.short)}</span>` : "",
        ungradedCount === 0 && subs.length ? `<span style="color:#15803d;font-weight:600">Semua dinilai</span>` : "",
      ].filter(Boolean).join(" · ");

      return `
        <div class="crud-card has-thumb" style="cursor:pointer;${isPub ? "" : "border-style:dashed;background:var(--bg)"}" onclick="bukaTugas('${safeId}','submissions')">
          <div class="crud-thumb" style="background:#e0f2fe;color:#0369a1;font-size:24px;${isPub ? "" : "opacity:0.85"}">📝</div>
          <div class="crud-card-main">
            <div class="crud-card-left" style="min-width:0">
              <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
                <h3 class="crud-card-title" style="margin:0">${esc(t.judul)}</h3>
                ${pubBadge}
                ${ungradedCount > 0 ? `<span title="${ungradedCount} belum dinilai" style="min-width:20px;height:20px;padding:0 6px;border-radius:999px;background:var(--primary);color:#fff;font-size:11.5px;font-weight:700;display:inline-flex;align-items:center;justify-content:center;line-height:1">${ungradedCount}</span>` : ""}
              </div>
              <div style="margin-top:4px;font-size:12px;color:var(--text-muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">Batas pengumpulan: ${esc(formatDeadline(t.deadline))}</div>
              ${secondaryParts ? `<div style="margin-top:2px;font-size:11.5px;color:#94a3b8">${secondaryParts}</div>` : ""}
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
    };

    const pubTugas = tugasInKelas.filter((t) => t.published !== false);
    const draftTugas = tugasInKelas.filter((t) => t.published === false);
    const cardParts = [];
    if (pubTugas.length) cardParts.push(pubTugas.map(renderTugasCard).join(""));
    if (draftTugas.length) {
      cardParts.push(
        `<div style="grid-column:1/-1;display:flex;align-items:center;gap:8px;margin-top:${pubTugas.length ? "10px" : "0"};padding:2px 2px 0;font-size:12px;font-weight:700;color:var(--text-muted);letter-spacing:0.02em">Draft (${draftTugas.length})</div>`
      );
      cardParts.push(draftTugas.map(renderTugasCard).join(""));
    }
    const cards = cardParts.join("");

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
    ? { id: "", judul: "", deskripsi: "", kelas: curTugasKls ? [curTugasKls] : [], deadline: "", published: true }
    : getTugasList().find((x) => x.id === curTugasId);
  if (!item) {
    curTugasId = null;
    return pTugas();
  }

  if (tugasViewMode === "edit") {
    ensureAdminTugasPickerStyles();
    const allKelas = getSortedTugasKelasList();
    const selectedSet = new Set(getTugasTargetKelasList(item.kelas, allKelas));
    const editCrumbs = curTugasKls
      ? [
          { label: "Tugas", onClick: "curTugasKls=null;curTugasId=null;draw()" },
          { label: klsLabel, onClick: "curTugasId=null;draw()" },
          { label: isNew ? "Buat Tugas Baru" : `Edit: ${item.judul}` }
        ]
      : [
          { label: "Tugas", onClick: "curTugasKls=null;curTugasId=null;draw()" },
          { label: isNew ? "Buat Tugas Baru" : `Edit: ${item.judul}` }
        ];

    return `
      ${renderBreadcrumb(editCrumbs)}
      <div class="panel">
        <label style="margin-top:0">Judul Tugas</label>
        <input id="tg_judul" type="text" value="${esc(item.judul)}" placeholder="Tulis judul tugas..." />

        <label>Target Kelas</label>
        ${allKelas.length ? `
          <div class="tg-kls-grid">
            ${allKelas.map((k) => {
              const checked = selectedSet.has(k);
              return `
                <label class="tg-kls-chip${checked ? " is-checked" : ""}">
                  <input type="checkbox" class="tg-kls-cb" value="${esc(k)}" ${checked ? "checked" : ""} onchange="isDirty=true;syncTugasKelasPickerUI()" />
                  <span>${esc(k)}</span>
                </label>`;
            }).join("")}
          </div>
        ` : `<div style="font-size:13px;color:var(--text-muted)">Belum ada kelas terdaftar (otomatis untuk Semua Kelas).</div>`}

        <label>Batas Pengumpulan (Opsional)</label>
        <input id="tg_deadline" type="datetime-local" value="${esc(item.deadline || "")}" />

        <label>Instruksi / Deskripsi Tugas</label>
        <textarea id="tg_desc" style="min-height:140px" placeholder="Tulis instruksi atau soal tugas...">${esc(item.deskripsi || "")}</textarea>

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

  const totalSiswaKls = kelasPool.reduce((acc, k) => acc + (((D.kelas_siswa && D.kelas_siswa[k]) || []).length), 0);
  const targetDetail = formatTugasTargetBadge(item.kelas);
  const subCrumbs = curTugasKls
    ? [
        { label: "Tugas", onClick: "curTugasKls=null;curTugasId=null;draw()" },
        { label: klsLabel, onClick: "curTugasId=null;draw()" },
        { label: item.judul }
      ]
    : [
        { label: "Tugas", onClick: "curTugasKls=null;curTugasId=null;draw()" },
        { label: item.judul }
      ];

  return `
    ${renderBreadcrumb(subCrumbs)}
    <div class="panel" style="margin-bottom:16px;padding:18px 20px">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap">
        <div>
          <h3 style="margin:0 0 4px;font-size:18px">${esc(item.judul)}</h3>
          <div style="font-size:13px;color:var(--text-muted)">Batas pengumpulan: ${esc(formatDeadline(item.deadline))} · <b>${subsInKelas.length}${totalSiswaKls ? ` / ${totalSiswaKls}` : ""}</b> mengumpulkan${targetDetail.isMulti ? ` · <span title="${esc(targetDetail.title)}">Target: <b>${esc(targetDetail.short)}</b></span>` : ""}</div>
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

  const allCbs = Array.from(document.querySelectorAll(".tg-kls-cb"));
  let kelasVal = curTugasKls || "Semua";
  if (allCbs.length) {
    const picked = allCbs.filter((cb) => cb.checked).map((cb) => cb.value);
    if (!picked.length) return toast("Pilih minimal satu kelas target");
    if (allCbs.length > 1 && picked.length === allCbs.length) {
      kelasVal = "Semua";
    } else if (picked.length === 1) {
      kelasVal = picked[0];
    } else {
      kelasVal = picked;
    }
  }

  D.tugas = getTugasList();
  if (curTugasId === "__new__") {
    const newId = "tg_" + Date.now();
    D.tugas.unshift({ id: newId, judul, kelas: kelasVal, deadline, deskripsi, published, createdAt: Date.now() });
    curTugasId = newId;
  } else {
    const idx = D.tugas.findIndex((x) => x.id === curTugasId);
    if (idx !== -1) {
      D.tugas[idx] = { ...D.tugas[idx], judul, kelas: kelasVal, deadline, deskripsi, published };
    }
  }
  if (curTugasKls && typeof matchTugasKelas === "function" && !matchTugasKelas(curTugasKls, kelasVal)) {
    curTugasKls = null;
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
      display: flex;
      flex-direction: column;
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
    .tg-grade-status {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      margin-top: 6px;
      padding: 3px 10px;
      border-radius: 999px;
      font-size: 12px;
      font-weight: 700;
      line-height: 1.3;
    }
    .tg-grade-status.graded {
      background: #dcfce7;
      color: #15803d;
      border: 1px solid #bbf7d0;
    }
    .tg-grade-status.pending {
      background: #fef3c7;
      color: #b45309;
      border: 1px solid #fde68a;
    }
    .tg-grade-status.dirty {
      background: #ffedd5;
      color: #c2410c;
      border: 1px solid #fed7aa;
    }
    .tg-auto-next-row {
      display: flex;
      align-items: center;
      gap: 8px;
      margin: 0;
      font-size: 12.5px;
      font-weight: 600;
      color: var(--text-muted);
      cursor: pointer;
      user-select: none;
    }
    .tg-auto-next-row input[type="checkbox"] {
      width: 15px;
      height: 15px;
      margin: 0;
      accent-color: var(--primary, #0284c7);
      cursor: pointer;
    }
    .tg-split-stage-wrap {
      flex: 1;
      min-height: 0;
      display: flex;
      flex-direction: column;
      position: relative;
      background: #0b1220;
    }
    .tg-mobile-note-toggle {
      display: none;
    }
    .tg-nilai-label {
      order: 1;
    }
    .tg-nilai-row {
      display: block;
      order: 2;
    }
    .tg-notes-collapse {
      display: block;
      order: 3;
      margin-top: 10px;
    }
    @media (max-width: 860px) {
      .tg-split-overlay {
        display: flex;
        flex-direction: column;
        height: 100vh;
        height: 100dvh;
        width: 100vw;
        overflow: hidden;
        background: var(--surface, #fff);
      }
      .tg-split-left,
      .tg-split-right {
        display: contents;
      }
      .tg-split-side-head {
        order: 1;
        padding: 10px 14px;
        gap: 6px;
        background: var(--surface, #fff);
        border-bottom: 1px solid var(--border);
      }
      .tg-split-side-head h3 {
        font-size: 15px !important;
      }
      .tg-head-meta-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        flex-wrap: wrap;
      }
      .tg-head-meta-row .tg-grade-status {
        margin-top: 0;
        font-size: 11px;
        padding: 2px 8px;
      }
      .tg-split-stage-wrap {
        order: 2;
        flex: 1 1 auto;
        min-height: 0;
        overflow: hidden;
      }
      .tg-split-stage {
        padding: 8px 8px 54px;
      }
      .tg-split-stage iframe {
        min-height: 0;
        height: 100%;
      }
      .tg-split-topbar {
        position: absolute;
        left: 50%;
        bottom: 10px;
        transform: translateX(-50%);
        z-index: 5;
        padding: 4px 8px;
        gap: 4px;
        border-radius: 999px;
        background: rgba(15, 23, 42, 0.84);
        backdrop-filter: blur(8px);
        -webkit-backdrop-filter: blur(8px);
        border: 1px solid rgba(255, 255, 255, 0.16);
        box-shadow: 0 6px 20px rgba(0, 0, 0, 0.35);
        max-width: calc(100vw - 20px);
        flex-wrap: nowrap;
      }
      #tg_split_fname {
        display: none;
      }
      .tg-split-tools {
        flex-wrap: nowrap;
        gap: 4px;
      }
      .tg-stage-btn {
        padding: 5px 8px;
        font-size: 12px;
        border-radius: 999px;
      }
      .tg-stage-lbl-desktop {
        display: none;
      }
      .tg-split-thumbs {
        order: 3;
        padding: 6px 10px;
      }
      .tg-split-side-body {
        order: 4;
        flex: 0 0 auto;
        overflow: visible;
        padding: 10px 14px 6px;
        background: var(--surface, #fff);
        border-top: 1px solid var(--border);
      }
      .tg-nilai-label {
        display: none;
      }
      .tg-nilai-row {
        display: flex;
        align-items: center;
        gap: 8px;
      }
      .tg-nilai-row #gr_nilai {
        flex: 1;
        min-width: 0;
        height: 42px;
        margin: 0;
        font-size: 15px;
        font-weight: 700;
      }
      .tg-mobile-note-toggle {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 5px;
        height: 42px;
        padding: 0 12px;
        border-radius: 10px;
        border: 1px solid var(--border);
        background: var(--bg);
        color: var(--text);
        font: inherit;
        font-size: 13px;
        font-weight: 600;
        cursor: pointer;
        white-space: nowrap;
        flex-shrink: 0;
      }
      .tg-mobile-note-toggle.active {
        border-color: var(--primary, #0284c7);
        color: var(--primary, #0284c7);
        background: rgba(2, 132, 199, 0.08);
      }
      .tg-notes-collapse {
        display: none;
        order: 1;
        margin-top: 0;
        margin-bottom: 10px;
      }
      .tg-notes-collapse.is-open {
        display: block;
      }
      .tg-notes-collapse textarea {
        min-height: 74px !important;
        margin-bottom: 0;
      }
      .tg-split-side-foot {
        order: 5;
        padding: 4px 14px calc(12px + env(safe-area-inset-bottom, 0px));
        border-top: 0;
        gap: 8px;
      }
      #gr_cancel_btn {
        display: none;
      }
      #gr_save_btn {
        height: 42px;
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
  if (f && f.provider === "gdrive" && f.publicId) {
    return `https://lh3.googleusercontent.com/d/${encodeURIComponent(f.publicId)}=s0`;
  }
  return normalizeAdminImageUrl(f, 2400);
}

function handleSplitImgError(imgEl, fallbackUrl) {
  if (imgEl && fallbackUrl && !imgEl.dataset.retried) {
    imgEl.dataset.retried = "1";
    imgEl.src = fallbackUrl;
    return;
  }
  if (imgEl) {
    imgEl.outerHTML = `<div style="margin:auto;text-align:center;color:#cbd5e1;font-size:14px;padding:24px">Preview format gambar ini tidak didukung browser.<br><span style="font-size:12.5px;color:#94a3b8">Klik <b>File asli ↗</b> di kanan atas untuk membuka atau mengunduh file.</span></div>`;
  }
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
    const fallbackRes = normalizeAdminImageUrl(cur, 2400);
    const safeFallback = esc(fallbackRes !== hiRes ? fallbackRes : "").replace(/'/g, "\'");
    stageEl.innerHTML = `<img id="tg_split_img" src="${esc(hiRes)}" referrerpolicy="no-referrer" alt="${esc(cur.name || "Foto tugas")}" onload="applySplitImgTransform()" onerror="handleSplitImgError(this,'${safeFallback}')" onclick="zoomSplitViewer(tgViewerState.zoom === 1 ? 1 : -(tgViewerState.zoom - 1))" style="cursor:zoom-in" />`;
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
  if (typeof AdminAutoSync !== "undefined") AdminAutoSync.flushPending();
}

const TG_AUTO_NEXT_KEY = "fk_tg_auto_next_v1";

function getTugasAutoNextPref() {
  try { return localStorage.getItem(TG_AUTO_NEXT_KEY) === "1"; } catch { return false; }
}

function setTugasAutoNextPref(val) {
  try { localStorage.setItem(TG_AUTO_NEXT_KEY, val ? "1" : "0"); } catch {}
}

function buildGradeStatusBadgeHtml(state) {
  if (state === "dirty") {
    return `<span class="tg-grade-status dirty">Belum disimpan</span>`;
  }
  if (state === "graded") {
    return `<span class="tg-grade-status graded">✓ Sudah dinilai</span>`;
  }
  return `<span class="tg-grade-status pending">Belum dinilai</span>`;
}

function syncGradeModalDirtyState() {
  const base = window._tgGradeBaseline;
  const slot = document.getElementById("tg_grade_status_slot");
  const nilaiEl = document.getElementById("gr_nilai");
  const catEl = document.getElementById("gr_catatan");
  if (!base || !slot || !nilaiEl || !catEl) return;
  const curNilai = String(nilaiEl.value ?? "").trim();
  const curCat = String(catEl.value ?? "");
  const isDirtyNow = curNilai !== base.nilai || curCat !== base.catatan;
  slot.innerHTML = buildGradeStatusBadgeHtml(isDirtyNow ? "dirty" : (base.graded ? "graded" : "pending"));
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

  const isGraded = sub.nilai !== null && sub.nilai !== undefined;
  const savedNilaiStr = isGraded ? String(sub.nilai) : "";
  const savedCatatan = String(sub.catatan_guru || "");
  window._tgGradeBaseline = {
    subId: sub.id,
    nilai: savedNilaiStr,
    catatan: savedCatatan,
    graded: isGraded,
    gradedAt: sub.graded_at || null,
  };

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

  const safeSubId = esc(sub.id).replace(/'/g, "\\'");
  const prevBtnHtml = prevSub
    ? `<button type="button" class="btn sm ghost" title="Siswa sebelumnya" onclick="openGradeTugasModal('${esc(prevSub.id).replace(/'/g, "\\'")}')">‹</button>`
    : `<button type="button" class="btn sm ghost" disabled>‹</button>`;
  const nextBtnHtml = nextSub
    ? `<button type="button" class="btn sm ghost" title="Siswa berikutnya" onclick="openGradeTugasModal('${esc(nextSub.id).replace(/'/g, "\\'")}')">›</button>`
    : `<button type="button" class="btn sm ghost" disabled>›</button>`;
  const autoNextChecked = getTugasAutoNextPref();

  const el = document.createElement("div");
  el.id = "grade_tugas_modal";
  el.className = "tg-split-overlay";
  const hasAnyNote = Boolean(savedCatatan || sub.catatan_siswa);
  el.innerHTML = `
    <div class="tg-split-left">
      <div class="tg-split-stage-wrap">
        <div class="tg-split-topbar">
          <div id="tg_split_fname" style="font-size:13.5px;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:360px"></div>
          <div class="tg-split-tools">
            <div id="tg_split_img_tools" style="display:flex;align-items:center;gap:4px">
              <button type="button" class="tg-stage-btn" onclick="zoomSplitViewer(-0.25)" title="Perkecil">−</button>
              <span id="tg_split_zoom_lbl" style="font-size:12px;min-width:36px;text-align:center;color:#cbd5e1">100%</span>
              <button type="button" class="tg-stage-btn" onclick="zoomSplitViewer(0.25)" title="Perbesar">+</button>
              <button type="button" class="tg-stage-btn" onclick="rotateSplitViewer()" title="Putar 90°">↻<span class="tg-stage-lbl-desktop"> Putar</span></button>
            </div>
            <a id="tg_split_open_orig" class="tg-stage-btn" href="#" target="_blank" rel="noopener"><span class="tg-stage-lbl-desktop">File asli </span>↗</a>
          </div>
        </div>
        <div id="tg_split_stage" class="tg-split-stage"></div>
      </div>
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
        <div class="tg-head-meta-row" style="min-width:0">
          <div style="min-width:0;flex:1">
            <h3 style="margin:0;font-size:17px;line-height:1.3;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(sub.nama)} <span style="font-weight:600;color:var(--text-muted);font-size:14px">· ${esc(sub.kelas)}</span></h3>
            ${tgModalQueueMode === "dashboard" ? (() => {
              const tObj = (typeof getTugasList === "function" ? getTugasList() : []).find((x) => x.id === sub.tugas_id);
              const tTitle = tObj ? tObj.judul : (sub.tugas_id || "Tugas");
              return `<div style="font-size:12px;font-weight:600;color:var(--primary);margin-top:2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(tTitle)}</div>`;
            })() : ""}
          </div>
          <div id="tg_grade_status_slot">${buildGradeStatusBadgeHtml(isGraded ? "graded" : "pending")}</div>
        </div>
      </div>

      <div class="tg-split-side-body">
        <div id="tg_notes_collapse" class="tg-notes-collapse">
          ${sub.catatan_siswa ? `<div style="padding:10px 12px;background:var(--bg);border:1px solid var(--border);border-radius:10px;font-size:13px;margin-bottom:10px"><b>Catatan siswa:</b> ${esc(sub.catatan_siswa)}</div>` : ""}
          <label style="margin-top:0">Catatan Guru (Opsional)</label>
          <textarea id="gr_catatan" style="min-height:110px" placeholder="Tulis catatan untuk siswa..." oninput="syncGradeModalDirtyState()">${esc(savedCatatan)}</textarea>
        </div>

        <label class="tg-nilai-label" style="margin-top:0">Nilai (0–100)</label>
        <div class="tg-nilai-row">
          <input id="gr_nilai" type="number" inputmode="numeric" min="0" max="100" value="${esc(savedNilaiStr)}" placeholder="Nilai (0–100)" oninput="syncGradeModalDirtyState()" />
          <button type="button" id="tg_mobile_note_btn" class="tg-mobile-note-toggle${hasAnyNote ? " active" : ""}" onclick="toggleMobileGradeNotes()" title="Buka catatan guru">💬 Catatan${hasAnyNote ? " •" : ""}</button>
        </div>
      </div>

      <div class="tg-split-side-foot">
        ${queue.length > 1 ? `
          <label class="tg-auto-next-row">
            <input type="checkbox" id="gr_auto_next" ${autoNextChecked ? "checked" : ""} onchange="setTugasAutoNextPref(this.checked)" />
            <span>Lanjut otomatis setelah simpan</span>
          </label>` : ""}
        <div style="display:flex;gap:8px">
          <button type="button" class="btn ghost" id="gr_cancel_btn" style="flex:1;justify-content:center;white-space:nowrap" onclick="closeGradeTugasModal()">Batal</button>
          <button type="button" class="btn" id="gr_save_btn" style="flex:1.5;justify-content:center;white-space:nowrap" onclick="simpanNilaiTugas('${safeSubId}')">Simpan</button>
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
    if ((ev.ctrlKey || ev.metaKey) && ev.key === "Enter") {
      ev.preventDefault();
      simpanNilaiTugas(sub.id);
      return;
    }
    const tag = (document.activeElement && document.activeElement.tagName || "").toLowerCase();
    if (tag === "input" || tag === "textarea") return;
    if (ev.key === "ArrowLeft") selectSplitAttachment(tgViewerState.index - 1);
    else if (ev.key === "ArrowRight") selectSplitAttachment(tgViewerState.index + 1);
  };
  document.addEventListener("keydown", window._tgSplitKeyHandler);

  const nilaiInput = document.getElementById("gr_nilai");
  if (nilaiInput && window.innerWidth > 860) nilaiInput.focus();
}

function toggleMobileGradeNotes() {
  const box = document.getElementById("tg_notes_collapse");
  const btn = document.getElementById("tg_mobile_note_btn");
  if (!box) return;
  const open = box.classList.toggle("is-open");
  if (btn) btn.classList.toggle("active", open || Boolean((document.getElementById("gr_catatan")?.value || "").trim()));
  if (open) {
    const ta = document.getElementById("gr_catatan");
    if (ta) setTimeout(() => ta.focus(), 60);
  }
}

async function simpanNilaiTugas(subId) {
  const btn = document.getElementById("gr_save_btn");
  const cancelBtn = document.getElementById("gr_cancel_btn");
  const nilaiEl = document.getElementById("gr_nilai");
  const catEl = document.getElementById("gr_catatan");
  if (!nilaiEl || !catEl) return;

  const nilaiRaw = String(nilaiEl.value ?? "").trim();
  const catatanGuru = String(catEl.value ?? "");
  let nilaiNum = null;
  if (nilaiRaw !== "") {
    nilaiNum = Number(nilaiRaw);
    if (!Number.isFinite(nilaiNum) || nilaiNum < 0 || nilaiNum > 100) {
      toast("Nilai harus di antara 0 sampai 100");
      nilaiEl.focus();
      return;
    }
  }

  if (btn) {
    btn.disabled = true;
    btn.textContent = "Menyimpan...";
  }
  if (cancelBtn) cancelBtn.disabled = true;

  try {
    const res = await TugasAPI.grade(subId, nilaiNum, catatanGuru);
    let updatedSub = null;
    if (res.submission) {
      const idx = tugasSubCache.findIndex((s) => s.id === subId);
      if (idx !== -1) {
        tugasSubCache[idx] = res.submission;
        saveAdminTugasSubsCache(tugasSubCache);
      }
      updatedSub = res.submission;
    } else {
      updatedSub = tugasSubCache.find((s) => s.id === subId) || null;
    }

    draw();

    const namaSiswa = updatedSub && updatedSub.nama ? updatedSub.nama : "Siswa";
    const autoNextEl = document.getElementById("gr_auto_next");
    const shouldAutoNext = autoNextEl ? !!autoNextEl.checked : getTugasAutoNextPref();

    const queue = updatedSub ? getActiveTugasQueueForModal(updatedSub) : [];
    const curIdx = queue.findIndex((s) => s.id === subId);
    const nextUngraded =
      queue.find((s, i) => i > curIdx && (s.nilai === null || s.nilai === undefined)) ||
      queue.find((s) => s.id !== subId && (s.nilai === null || s.nilai === undefined));

    const msgBase =
      nilaiNum !== null
        ? `✓ Nilai ${namaSiswa} (${nilaiNum}) tersimpan`
        : `Nilai ${namaSiswa} dikosongkan`;

    if (shouldAutoNext && nextUngraded && tugasSubCache.some((s) => s.id === nextUngraded.id)) {
      toast(msgBase);
      openGradeTugasModal(nextUngraded.id);
      return;
    }

    // Tetap di siswa saat ini & tampilkan konfirmasi visual langsung di panel
    const isNowGraded = nilaiNum !== null;
    window._tgGradeBaseline = {
      subId,
      nilai: isNowGraded ? String(nilaiNum) : "",
      catatan: catatanGuru,
      graded: isNowGraded,
      gradedAt: (updatedSub && updatedSub.graded_at) || Date.now(),
    };
    const slot = document.getElementById("tg_grade_status_slot");
    if (slot) {
      slot.innerHTML = buildGradeStatusBadgeHtml(isNowGraded ? "graded" : "pending");
    }

    const allDone = queue.length > 1 && queue.every((s) => s && s.nilai !== null && s.nilai !== undefined);
    toast(shouldAutoNext && allDone ? `${msgBase} — semua sudah dinilai!` : msgBase);

    if (cancelBtn) cancelBtn.disabled = false;
    if (btn) {
      btn.disabled = false;
      btn.textContent = "Simpan";
    }
  } catch (e) {
    toast(e.message || "Gagal menyimpan nilai");
    if (btn) {
      btn.disabled = false;
      btn.textContent = "Simpan";
    }
    if (cancelBtn) cancelBtn.disabled = false;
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