/* Core State, UI Helpers, Auth, & Routing Admin */
const ICON_PLUS = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" style="display:inline-block;vertical-align:-1px;margin-right:4px"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>`;
const ICON_EDIT = `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"></path></svg>`;
const ICON_TRASH = `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>`;
const ICON_SEARCH = `<svg class="crud-search-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>`;
const ICON_FILTER = `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"></polygon></svg>`;
const ICON_MORE = `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="12" cy="5.5" r="1.75"/><circle cx="12" cy="12" r="1.75"/><circle cx="12" cy="18.5" r="1.75"/></svg>`;

function toggleAdminFilterTray(btn) {
  const header = btn && btn.closest(".crud-header");
  if (!header) return;
  const open = header.classList.toggle("is-filters-open");
  btn.classList.toggle("is-open", open);
}

function closeCrudMenus() {
  document.querySelectorAll(".crud-menu-wrap.open").forEach((el) => {
    el.classList.remove("open");
    const card = el.closest(".crud-card");
    if (card) card.style.zIndex = "";
  });
}

function toggleCrudMenu(btn, e) {
  if (e) e.stopPropagation();
  const wrap = btn && btn.closest(".crud-menu-wrap");
  if (!wrap) return;
  const wasOpen = wrap.classList.contains("open");
  closeCrudMenus();
  if (!wasOpen) {
    wrap.classList.add("open");
    const card = wrap.closest(".crud-card");
    if (card) card.style.zIndex = "30";
  }
}

document.addEventListener("click", (e) => {
  if (!e.target.closest(".crud-menu-wrap")) closeCrudMenus();
});

let D = Store.get(),
  tab = "dashboard",
  edit = null,
  sidebarMini = localStorage.getItem("fisika_sidebar_mini") === "1",
  isDirty = false,
  _restoringAdminHistory = false,
  _replaceNextAdminHash = false,
  _lastAdminHash = "",
  _adminHistoryBound = false;

const VALID_ADMIN_TABS = new Set(["dashboard", "materi", "quiz", "ujian", "tugas", "absen", "siswa", "site", "data"]);

function getAdminRouteHash() {
  const params = new URLSearchParams();
  if (tab === "materi") {
    if (edit) params.set("edit", edit);
  } else if (tab === "quiz" || tab === "ujian") {
    if (typeof curNilaiQuizId !== "undefined" && curNilaiQuizId) params.set("nilai", curNilaiQuizId);
    else if (edit) params.set("edit", edit);
  } else if (tab === "absen") {
    if (typeof curAbsenKls !== "undefined" && curAbsenKls) params.set("kls", curAbsenKls);
    if (typeof curPertemuanNo !== "undefined" && curPertemuanNo) params.set("p", String(curPertemuanNo));
    if (edit) params.set("edit", edit);
  } else if (tab === "tugas") {
    if (typeof curTugasKls !== "undefined" && curTugasKls) params.set("kls", curTugasKls);
    if (typeof curTugasId !== "undefined" && curTugasId) {
      params.set("id", curTugasId);
      if (typeof tugasViewMode !== "undefined" && tugasViewMode && tugasViewMode !== "submissions") {
        params.set("mode", tugasViewMode);
      }
    }
  } else if (tab === "siswa") {
    if (typeof curMasterKls !== "undefined" && curMasterKls) params.set("kls", curMasterKls);
  } else if (tab === "site") {
    if (typeof curSiteView !== "undefined" && curSiteView) params.set("view", curSiteView);
  }
  const q = params.toString();
  return `#${tab}${q ? "/" + q : ""}`;
}

function resetAdminTransientState() {
  edit = null;
  if (typeof quillMateri !== "undefined") quillMateri = null;
  if (typeof Q !== "undefined") Q = null;
  if (typeof A !== "undefined") A = null;
  if (typeof curMasterKls !== "undefined") curMasterKls = null;
  if (typeof editMaster !== "undefined") editMaster = false;
  if (typeof curAbsenKls !== "undefined") curAbsenKls = null;
  if (typeof curPertemuanNo !== "undefined") curPertemuanNo = null;
  if (typeof previewQuizState !== "undefined") previewQuizState = null;
  if (typeof showQuizSettings !== "undefined") showQuizSettings = false;
  if (typeof shareQuizId !== "undefined") shareQuizId = null;
  if (typeof curNilaiQuizId !== "undefined") curNilaiQuizId = null;
  if (typeof curTugasKls !== "undefined") curTugasKls = null;
  if (typeof curTugasId !== "undefined") curTugasId = null;
  if (typeof tugasViewMode !== "undefined") tugasViewMode = "submissions";
  if (typeof curSiteView !== "undefined") curSiteView = null;
  if (typeof draftTopikList !== "undefined") draftTopikList = null;
  if (typeof closeMateriFormulaModal === "function") closeMateriFormulaModal();
  if (typeof closeMateriSymbolPopover === "function") closeMateriSymbolPopover();
  if (typeof closeMateriMediaPopover === "function") closeMateriMediaPopover();
}

function applyAdminHash(hashStr) {
  const raw = String(hashStr || "").replace(/^#/, "");
  const slashIdx = raw.indexOf("/");
  const nextTabRaw = (slashIdx >= 0 ? raw.slice(0, slashIdx) : raw).trim();
  const queryStr = slashIdx >= 0 ? raw.slice(slashIdx + 1) : "";
  const params = new URLSearchParams(queryStr);

  resetAdminTransientState();

  // Kompatibilitas link lama #nilai -> arahkan ke Quiz / Ujian
  if (nextTabRaw === "nilai") {
    const qid = params.get("quiz") || null;
    const qObj = qid && typeof D !== "undefined" ? (D.quiz || []).find((x) => x.id === qid) : null;
    tab = qObj && qObj.examMode ? "ujian" : "quiz";
    if (typeof curNilaiQuizId !== "undefined") curNilaiQuizId = qid;
    return;
  }

  tab = VALID_ADMIN_TABS.has(nextTabRaw) ? nextTabRaw : "dashboard";

  if (tab === "materi") {
    edit = params.get("edit") || null;
  } else if (tab === "quiz" || tab === "ujian") {
    const nilaiId = params.get("nilai");
    if (nilaiId && typeof curNilaiQuizId !== "undefined") {
      curNilaiQuizId = nilaiId;
    } else {
      edit = params.get("edit") || null;
    }
  } else if (tab === "absen") {
    if (typeof curAbsenKls !== "undefined") curAbsenKls = params.get("kls") || null;
    if (typeof curPertemuanNo !== "undefined") {
      const p = parseInt(params.get("p") || "", 10);
      curPertemuanNo = !isNaN(p) && p > 0 ? p : null;
    }
    edit = params.get("edit") || null;
  } else if (tab === "tugas") {
    if (typeof curTugasKls !== "undefined") curTugasKls = params.get("kls") || null;
    if (typeof curTugasId !== "undefined") curTugasId = params.get("id") || null;
    if (typeof tugasViewMode !== "undefined") tugasViewMode = params.get("mode") === "edit" ? "edit" : "submissions";
  } else if (tab === "siswa") {
    if (typeof curMasterKls !== "undefined") curMasterKls = params.get("kls") || null;
  } else if (tab === "site") {
    if (typeof curSiteView !== "undefined") curSiteView = params.get("view") || null;
    if (typeof draftTopikList !== "undefined" && curSiteView === "topik" && typeof TOPIK_LIST !== "undefined") {
      draftTopikList = TOPIK_LIST.map((x) => ({ ...x }));
    }
  }
}

function setupAdminHistory() {
  if (_adminHistoryBound) return;
  _adminHistoryBound = true;
  window.addEventListener("popstate", () => {
    if (!isAuth()) return;
    const incomingHash = location.hash || "#dashboard";
    if (incomingHash === _lastAdminHash) return;
    if (isDirty && !confirmLeaveUnsaved()) {
      history.pushState(null, "", _lastAdminHash || getAdminRouteHash());
      return;
    }
    isDirty = false;
    _restoringAdminHistory = true;
    try {
      applyAdminHash(incomingHash);
      if ((tab === "quiz" || tab === "ujian") && typeof loadNilai === "function" && typeof nilaiLoaded !== "undefined" && nilaiLoaded && typeof curNilaiQuizId !== "undefined" && curNilaiQuizId) {
        setTimeout(() => loadNilai(true), 0);
      }
      _lastAdminHash = getAdminRouteHash();
      draw();
      closeSidebar();
    } finally {
      _restoringAdminHistory = false;
    }
  });
}

const $ = (s) => document.querySelector(s);

let _toastTimer = null;
const toast = (m, duration = 3200) => {
  const t = $("#toast");
  if (!t) return;
  if (_toastTimer) clearTimeout(_toastTimer);
  t.textContent = m;
  t.classList.add("on");
  _toastTimer = setTimeout(() => {
    t.classList.remove("on");
    _toastTimer = null;
  }, duration);
};

const save = () => {
  Store.save(D);
  isDirty = false;
  toast("Tersimpan");
};

const navSvg = (body) =>
  `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

const TABS = [
  ["dashboard", navSvg('<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/>'), "Dashboard"],
  ["materi", navSvg('<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>'), "Materi"],
  ["quiz", navSvg('<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/>'), "Quiz"],
  ["ujian", navSvg('<path d="M22 10v6M2 10l10-5 10 5-10 5z"/><path d="M6 12v5c3 3 9 3 12 0v-5"/>'), "Ujian"],
  ["tugas", navSvg('<polyline points="22 12 16 12 14 15 10 15 8 12 2 12"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/>'), "Tugas"],
  ["absen", navSvg('<rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/><path d="m9 16 2 2 4-4"/>'), "Absensi"],
  ["siswa", navSvg('<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>'), "Data Siswa"],
  ["site", navSvg('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/>'), "Pengaturan"],
];

function isEditingForm() {
  return Boolean(
    edit ||
      (typeof curMasterKls !== "undefined" && curMasterKls) ||
      (tab === "tugas" && typeof tugasViewMode !== "undefined" && tugasViewMode === "edit" && typeof curTugasId !== "undefined" && curTugasId) ||
      tab === "site",
  );
}

function confirmLeaveUnsaved() {
  if (!isDirty) return true;
  return confirm(
    "Ada perubahan yang belum disimpan. Yakin ingin meninggalkan halaman ini? Perubahan akan hilang.",
  );
}

function switchTab(nextTab) {
  if (
    nextTab === tab &&
    !edit &&
    !(typeof curNilaiQuizId !== "undefined" && curNilaiQuizId) &&
    !(typeof curMasterKls !== "undefined" && curMasterKls) &&
    !(typeof curSiteView !== "undefined" && curSiteView)
  ) {
    closeSidebar();
    return;
  }
  if (!confirmLeaveUnsaved()) return;

  isDirty = false;
  tab = nextTab;
  edit = null;
  if (typeof curMasterKls !== "undefined") curMasterKls = null;
  if (typeof editMaster !== "undefined") editMaster = false;
  if (typeof curAbsenKls !== "undefined") curAbsenKls = null;
  if (typeof curPertemuanNo !== "undefined") curPertemuanNo = null;
  if (typeof A !== "undefined") A = null;
  if (typeof previewQuizState !== "undefined") previewQuizState = null;
  if (typeof showQuizSettings !== "undefined") showQuizSettings = false;
  if (typeof shareQuizId !== "undefined") shareQuizId = null;
  if (typeof curNilaiQuizId !== "undefined") curNilaiQuizId = null;
  if (typeof curTugasKls !== "undefined") curTugasKls = null;
  if (typeof curTugasId !== "undefined") curTugasId = null;
  if (typeof curSiteView !== "undefined") curSiteView = null;

  draw();
  closeSidebar();
}

function confirmBackToSite(e) {
  if (!confirmLeaveUnsaved()) {
    e.preventDefault();
    return false;
  }
  isDirty = false;
  return true;
}

function setupUnsavedGuard() {
  if (window._unsavedGuardReady) return;
  window._unsavedGuardReady = true;

  const markDirtyIfEditing = (target) => {
    if (!target || !target.closest("#app")) return;
    if (!isEditingForm()) return;
    if (target.closest(".crud-search-input, #qe_preview_modal")) return;
    isDirty = true;
  };

  document.addEventListener("input", (e) => markDirtyIfEditing(e.target));
  document.addEventListener("change", (e) => markDirtyIfEditing(e.target));

  // Cegah keluar tanpa konfirmasi pada semua tombol Batal & breadcrumb di seluruh modul
  document.addEventListener(
    "click",
    (e) => {
      if (!isDirty || !isEditingForm()) return;
      const t = e.target;
      if (!t || !t.closest("#app") || t.closest("#qe_preview_modal")) return;
      const btn = t.closest("button");
      if (!btn) return;
      const isBreadcrumb = btn.classList.contains("breadcrumb-link");
      const isBatalBtn = btn.textContent.trim().toLowerCase() === "batal";
      if (!isBreadcrumb && !isBatalBtn) return;

      if (!confirmLeaveUnsaved()) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        return;
      }
      isDirty = false;
    },
    true,
  );

  document.addEventListener("click", (e) => {
    if (!isEditingForm()) return;
    const t = e.target;
    if (
      t.closest(
        ".status-btn, .ql-toolbar, .qe-btn-add-opt, .qe-btn-del-opt, .qe-btn-del-soal, .qe-btn-add-sidebar, [onclick*='tambahSoalBaru'], [onclick*='setAllSiswaHadir']",
      )
    ) {
      isDirty = true;
    }
  });

  window.addEventListener("beforeunload", (e) => {
    if (!isDirty) return;
    e.preventDefault();
    e.returnValue = "";
  });
}

function isAuth() {
  return sessionStorage.getItem("guru_auth") === "1";
}

function renderLogin() {
  return `<div style="min-height:100vh;min-height:100dvh;display:flex;align-items:center;justify-content:center;padding:20px;background:var(--bg)">
    <div style="background:var(--surface);border:1px solid var(--border);border-radius:16px;padding:36px;max-width:380px;width:100%;text-align:center;box-shadow:0 10px 25px rgba(0,0,0,0.05)">
      <img src="aset/YPKLOGO.png" alt="Logo" style="width:68px;height:68px;border-radius:50%;margin-bottom:16px;object-fit:contain">
      <h2 style="font-size:22px;margin-bottom:4px">Panel Guru</h2>
      <p class="sub" style="font-size:13px;margin-bottom:20px">Masukkan kata sandi guru untuk melanjutkan</p>
      <form onsubmit="event.preventDefault();checkPass();" style="display:flex;flex-direction:column;gap:12px">
        <input type="password" id="pass_input" placeholder="Kata sandi guru" autofocus style="text-align:center;font-size:16px;padding:12px">
        <button type="submit" class="btn" style="width:100%;padding:12px">Masuk</button>
      </form>
      <a class="sidebar-back" href="index.html" style="margin-top:20px;display:inline-block;padding:0;border:none">← Kembali ke website</a>
    </div>
  </div>`;
}

function checkPass() {
  const inp = $("#pass_input");
  const val = inp ? inp.value.trim() : "";
  const expected = (D.site && D.site.pin) || "FahrulPolman";
  if (val === expected) {
    sessionStorage.setItem("guru_auth", "1");
    toast("Berhasil masuk");
    renderAdmin();
    AdminAutoSync.start();
  } else {
    toast("Kata sandi salah!");
    if (inp) {
      inp.value = "";
      inp.focus();
      inp.style.borderColor = "var(--danger)";
      setTimeout(() => {
        inp.style.borderColor = "";
      }, 1000);
    }
  }
}

function logoutGuru() {
  const msg = isDirty
    ? "Ada perubahan yang belum disimpan. Tetap keluar dari Panel Guru?"
    : "Keluar dari Panel Guru?";
  if (confirm(msg)) {
    isDirty = false;
    AdminAutoSync.stop();
    sessionStorage.removeItem("guru_auth");
    location.reload();
  }
}

function closeSidebar() {
  const sb = $("#sidebar");
  const bd = $("#sidebar_backdrop");
  if (sb) sb.classList.remove("open");
  if (bd) bd.style.display = "none";
}

function toggleSidebar() {
  const sb = $("#sidebar");
  const bd = $("#sidebar_backdrop");
  if (!sb) return;
  const willOpen = !sb.classList.contains("open");
  sb.classList.toggle("open", willOpen);
  if (bd) bd.style.display = willOpen ? "block" : "none";
}

let sidebarOutsideBound = false;
function setupSidebarOutsideClose() {
  if (sidebarOutsideBound) return;
  sidebarOutsideBound = true;
  document.addEventListener("click", (e) => {
    const sb = $("#sidebar");
    if (!sb || !sb.classList.contains("open")) return;
    if (e.target.closest("#sidebar") || e.target.closest(".mobile-toggle")) return;
    closeSidebar();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeSidebar();
  });
  window.addEventListener("resize", () => {
    if (window.innerWidth > 768) closeSidebar();
  });
}

function toggleSidebarMini() {
  sidebarMini = !sidebarMini;
  try { localStorage.setItem("fisika_sidebar_mini", sidebarMini ? "1" : "0"); } catch (e) {}
  const layout = document.querySelector(".admin-layout");
  if (layout) layout.classList.toggle("is-sidebar-mini", sidebarMini);
  const btn = document.getElementById("sidebar_mini_btn");
  if (btn) btn.title = sidebarMini ? "Perlebar sidebar" : "Perkecil sidebar";
}

function renderAdmin() {
  setupUnsavedGuard();
  setupSidebarOutsideClose();
  setupAdminHistory();
  if (location.hash) {
    applyAdminHash(location.hash);
  }
  _replaceNextAdminHash = true;
  $("#root").innerHTML = `
    <div class="admin-layout${sidebarMini ? " is-sidebar-mini" : ""}">
      <div id="sidebar_backdrop" onclick="closeSidebar()" style="display:none;position:fixed;inset:0;background:rgba(15,23,42,0.45);z-index:99"></div>
      <aside class="sidebar" id="sidebar" style="z-index:100">
        <div class="sidebar-header">
          <div class="sidebar-brand">
            <img class="sidebar-logo" src="aset/YPKLOGO.png" alt="Logo">
            <span class="sidebar-title">Panel Guru</span>
          </div>
          <button type="button" id="sidebar_mini_btn" class="sidebar-collapse-btn" onclick="toggleSidebarMini()" title="${sidebarMini ? "Perlebar sidebar" : "Perkecil sidebar"}" aria-label="Toggle sidebar">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="3"/><line x1="9" y1="3" x2="9" y2="21"/></svg>
          </button>
        </div>
        <nav class="sidebar-nav" id="sidenav"></nav>
        <div class="sidebar-footer">
          <span class="neon-cloud-badge" style="display:none;font-size:11.5px;padding:4px 8px"></span>
          <a class="sidebar-back" href="index.html" onclick="return confirmBackToSite(event)" title="Halaman Siswa"><span class="sidebar-icon">${navSvg('<circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>')}</span><span class="sidebar-label">Halaman Siswa</span></a>
          <button type="button" class="sidebar-logout" onclick="logoutGuru()" title="Logout"><span class="sidebar-icon">${navSvg('<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>')}</span><span class="sidebar-label">Logout</span></button>
        </div>
      </aside>
      <div class="admin-main">
        <div class="admin-topbar" id="topbar"></div>
        <div class="admin-content" id="app"></div>
      </div>
    </div>
  `;
  draw();
}

function getAdminTugasPendingCount() {
  if (typeof tugasSubCache === "undefined" || !Array.isArray(tugasSubCache)) return 0;
  return tugasSubCache.filter((s) => s && (s.nilai === null || s.nilai === undefined)).length;
}

function updateAdminSidebarBadges() {
  const badge = document.querySelector("#sidenav .sidebar-badge");
  const n = getAdminTugasPendingCount();
  if (badge) {
    badge.textContent = n > 99 ? "99+" : String(n);
    badge.style.display = n > 0 ? "inline-flex" : "none";
  }
}

function draw() {
  if (!isAuth()) return;
  if (!isEditingForm()) isDirty = false;
  if (typeof tugasSubLoaded !== "undefined" && !tugasSubLoaded && typeof tugasSubLoading !== "undefined" && !tugasSubLoading && typeof loadTugasSubmissions === "function") {
    setTimeout(() => loadTugasSubmissions(false), 0);
  }

  const pendingTugasCount = getAdminTugasPendingCount();
  $("#sidenav").innerHTML = TABS.map((t) => {
    const badgeHtml = t[0] === "tugas"
      ? `<span class="sidebar-badge" style="display:${pendingTugasCount > 0 ? "inline-flex" : "none"}">${pendingTugasCount > 99 ? "99+" : pendingTugasCount}</span>`
      : "";
    return `<button class="sidebar-item${tab === t[0] ? " active" : ""}" onclick="switchTab('${t[0]}')" title="${t[2]}"><span class="sidebar-icon">${t[1]}</span><span class="sidebar-label">${t[2]}</span>${badgeHtml}</button>`;
  }).join("");
  const curTab = TABS.find((t) => t[0] === tab);
  $("#topbar").innerHTML = `<div style="display:flex;align-items:center;gap:12px">
    <button type="button" class="btn sm ghost mobile-toggle" onclick="toggleSidebar()" style="padding:4px 10px;font-size:18px">☰</button>
    <h2 style="margin:0">${curTab ? curTab[2] : "Admin"}</h2>
  </div>`;
  $("#app").innerHTML = {
    dashboard: pDashboard,
    materi: pMateri,
    quiz: pQuiz,
    ujian: pUjian,
    tugas: pTugas,
    absen: pAbsen,
    siswa: pSiswa,
    site: pSite,
    data: pData,
  }[tab]();
  if (!_restoringAdminHistory) {
    const nextHash = getAdminRouteHash();
    if (location.hash !== nextHash) {
      if (_replaceNextAdminHash) {
        history.replaceState(null, "", nextHash);
      } else {
        history.pushState(null, "", nextHash);
      }
    }
    _replaceNextAdminHash = false;
    _lastAdminHash = nextHash;
  }

  if (typeof afterDraw === "function") afterDraw();
}

function renderAdminSkeletonRows(count = 4) {
  return Array.from({ length: count }, () => `
    <div class="sk-admin-row">
      <div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:7px">
        <div class="sk-admin-line" style="width:62%;height:13px"></div>
        <div class="sk-admin-line" style="width:42%;height:10px"></div>
      </div>
      <div class="sk-admin-line" style="width:52px;height:20px;border-radius:999px"></div>
    </div>`).join("");
}

function openDashboardTugas(tugasId, kelas, subId = "") {
  if (subId && typeof openGradeTugasModal === "function") {
    openGradeTugasModal(subId, "dashboard");
    return;
  }
  tab = "tugas";
  edit = null;
  if (typeof curTugasKls !== "undefined") curTugasKls = kelas || null;
  if (typeof curTugasId !== "undefined") curTugasId = tugasId || null;
  if (typeof tugasViewMode !== "undefined") tugasViewMode = "submissions";
  draw();
}

function openNewTugasFromDashboard() {
  tab = "tugas";
  edit = null;
  if (typeof curTugasKls !== "undefined") curTugasKls = null;
  if (typeof curTugasId !== "undefined") curTugasId = "__new__";
  if (typeof tugasViewMode !== "undefined") tugasViewMode = "edit";
  draw();
}

function formatRelativeTimeShort(ts) {
  if (!ts) return "";
  const n = Number(ts);
  const ms = Number.isFinite(n) && n > 0 ? (n < 1e12 ? n * 1000 : n) : Date.parse(ts);
  if (!Number.isFinite(ms) || ms <= 0) return "";
  const diffMs = Math.max(0, Date.now() - ms);
  const diffMin = Math.floor(diffMs / 60000);
  const diffHour = Math.floor(diffMs / 3600000);
  const diffDay = Math.floor(diffMs / 86400000);
  if (diffMin < 1) return "Baru saja";
  if (diffMin < 60) return `${diffMin} menit lalu`;
  if (diffHour < 24) return `${diffHour} jam lalu`;
  if (diffDay < 7) return `${diffDay} hari lalu`;
  const d = new Date(ms);
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString("id-ID", sameYear
    ? { day: "numeric", month: "short" }
    : { day: "numeric", month: "short", year: "numeric" });
}

function pDashboard() {
  if (typeof tugasSubLoaded !== "undefined" && !tugasSubLoaded && typeof tugasSubLoading !== "undefined" && !tugasSubLoading && typeof loadTugasSubmissions === "function") {
    setTimeout(() => loadTugasSubmissions(false), 0);
  }
  if (typeof nilaiLoaded !== "undefined" && !nilaiLoaded && typeof nilaiLoading !== "undefined" && !nilaiLoading && typeof loadNilai === "function") {
    setTimeout(() => loadNilai(false), 0);
  }

  const todayStr = new Date().toLocaleDateString("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  const materiCount = (D.materi || []).length;
  const quizList = D.quiz || [];
  const quizCount = quizList.filter((x) => !x.examMode).length;
  const ujianCount = quizList.filter((x) => !!x.examMode).length;
  const tugasCount = (D.tugas || []).length;
  const kelasMap = D.kelas_siswa || {};
  const kelasKeys = Object.keys(kelasMap);
  const siswaCount = kelasKeys.reduce((acc, k) => acc + (Array.isArray(kelasMap[k]) ? kelasMap[k].length : 0), 0);

  const tugasById = new Map((D.tugas || []).map((t) => [t.id, t]));
  const allSubs = typeof tugasSubCache !== "undefined" && Array.isArray(tugasSubCache) ? tugasSubCache : [];
  const pendingSubs = allSubs
    .filter((s) => s && (s.nilai === null || s.nilai === undefined))
    .sort((a, b) => (Number(b.submitted_at) || 0) - (Number(a.submitted_at) || 0));

  const recentNilai = (typeof nilaiRows !== "undefined" && Array.isArray(nilaiRows) ? [...nilaiRows] : [])
    .sort((a, b) => (Number(b.created_at) || 0) - (Number(a.created_at) || 0))
    .slice(0, 30);

  const tabIcon = (key) => (TABS.find((t) => t[0] === key)?.[1] || "")
    .replace('width="18" height="18"', 'width="26" height="26"')
    .replace('stroke-width="1.9"', 'stroke-width="1.7"');

  const statCard = (label, val, sub, onClick, iconKey) => `
    <button type="button" onclick="${onClick}" style="width:100%;min-width:0;box-sizing:border-box;text-align:left;padding:14px;border-radius:14px;background:var(--surface);border:1px solid var(--border);cursor:pointer;display:flex;align-items:center;gap:12px;font:inherit;overflow:hidden;transition:border-color 0.15s ease">
      <span style="color:var(--text-muted);display:inline-flex;align-items:center;justify-content:center;flex-shrink:0" aria-hidden="true">${tabIcon(iconKey)}</span>
      <span style="min-width:0;flex:1;display:flex;flex-direction:column;gap:2px">
        <span style="font-size:12.5px;font-weight:700;color:var(--text-muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(label)}</span>
        <span style="font-size:24px;font-weight:800;line-height:1.15;color:var(--text)">${esc(String(val))}</span>
        <span style="font-size:11.5px;color:var(--text-muted);line-height:1.3;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(sub)}</span>
      </span>
    </button>`;

  const pendingHtml = typeof tugasSubLoaded !== "undefined" && !tugasSubLoaded
    ? renderAdminSkeletonRows(4)
    : pendingSubs.length
      ? pendingSubs.map((s) => {
          const tObj = tugasById.get(s.tugas_id);
          const judulTugas = tObj ? tObj.judul : (s.tugas_id || "Tugas");
          const subTime = formatRelativeTimeShort(s.submitted_at);
          const safeTid = esc(s.tugas_id || "").replace(/'/g, "\'");
          const safeKls = esc(s.kelas || "").replace(/'/g, "\'");
          const safeSid = esc(s.id || "").replace(/'/g, "\'");
          return `
            <div onclick="openDashboardTugas('${safeTid}','${safeKls}','${safeSid}')" style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;border-radius:10px;background:var(--bg);border:1px solid var(--border);cursor:pointer">
              <div style="min-width:0;flex:1">
                <div style="font-size:13.5px;font-weight:700;color:var(--text);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(s.nama || "Siswa")} <span style="font-weight:600;color:var(--text-muted)">· ${esc(s.kelas || "")}</span></div>
                <div style="font-size:12px;color:var(--text-muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(judulTugas)}${subTime ? ` <span style="color:#94a3b8">· ${esc(subTime)}</span>` : ""}</div>
              </div>
              <span style="font-size:12.5px;font-weight:700;color:var(--primary);white-space:nowrap">Periksa →</span>
            </div>`;
        }).join("")
      : `<div style="padding:20px 12px;text-align:center;font-size:13.5px;color:var(--text-muted);background:var(--bg);border-radius:10px">Semua kiriman tugas sudah dinilai ✓</div>`;

  const nilaiHtml = typeof nilaiLoaded !== "undefined" && !nilaiLoaded
    ? renderAdminSkeletonRows(4)
    : recentNilai.length
      ? recentNilai.map((r) => {
          const skor = Number(r.skor) || 0;
          const skorBg = skor >= 75 ? "#dcfce7" : skor >= 50 ? "#fef3c7" : "#fee2e2";
          const skorColor = skor >= 75 ? "#15803d" : skor >= 50 ? "#92400e" : "#b91c1c";
          const nilaiTime = formatRelativeTimeShort(r.created_at);
          const safeQid = esc(r.quiz_id || "").replace(/'/g, "\\'");
          return `
            <div onclick="openNilaiQuiz('${safeQid}')" style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;border-radius:10px;background:var(--bg);border:1px solid var(--border);cursor:pointer">
              <div style="min-width:0;flex:1">
                <div style="font-size:13.5px;font-weight:700;color:var(--text);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(r.nama || "Siswa")} <span style="font-weight:600;color:var(--text-muted)">· ${esc(r.kelas || "")}</span></div>
                <div style="font-size:12px;color:var(--text-muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(r.quiz_judul || "Kuis")}${nilaiTime ? ` <span style="color:#94a3b8">· ${esc(nilaiTime)}</span>` : ""}</div>
              </div>
              <span style="min-width:38px;text-align:center;padding:3px 9px;border-radius:999px;font-size:12.5px;font-weight:800;background:${skorBg};color:${skorColor}">${skor}</span>
            </div>`;
        }).join("")
      : `<div style="padding:20px 12px;text-align:center;font-size:13.5px;color:var(--text-muted);background:var(--bg);border-radius:10px">Belum ada nilai kuis/ujian masuk.</div>`;

  return `
    <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:18px">
      <div>
        <h2 style="margin:0 0 2px;font-size:20px;color:var(--text)">Ringkasan Panel Guru</h2>
        <div style="font-size:13px;color:var(--text-muted)">${esc(todayStr)}</div>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button type="button" class="btn sm ghost" onclick="switchTab('materi');edit='new';draw()">${ICON_PLUS} Materi</button>
        <button type="button" class="btn sm ghost" onclick="switchTab('quiz');edit='new';draw()">${ICON_PLUS} Quiz</button>
        <button type="button" class="btn sm ghost" onclick="openNewTugasFromDashboard()">${ICON_PLUS} Tugas</button>
        <button type="button" class="btn sm ghost" onclick="switchTab('absen')">Isi Absensi</button>
      </div>
    </div>

    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(140px,100%),1fr));gap:10px;margin-bottom:16px;max-width:100%;box-sizing:border-box">
      ${statCard("Materi", materiCount, "Bahan ajar aktif", "switchTab('materi')", "materi")}
      ${statCard("Quiz & Ujian", quizCount + ujianCount, `${quizCount} quiz · ${ujianCount} ujian`, "switchTab('quiz')", "quiz")}
      ${statCard("Tugas", tugasCount, pendingSubs.length ? `${pendingSubs.length} perlu dinilai` : "Semua dinilai", "switchTab('tugas')", "tugas")}
      ${statCard("Siswa", siswaCount, `${kelasKeys.length} kelas terdaftar`, "switchTab('siswa')", "siswa")}
    </div>

    <div class="form-grid-2" style="align-items:start;min-width:0;max-width:100%">
      <div class="panel" style="margin-bottom:0;min-width:0;max-width:100%;box-sizing:border-box;overflow:hidden">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:12px">
          <h3 style="margin:0;font-size:15.5px;display:inline-flex;align-items:center;gap:8px">Tugas Perlu Dinilai ${pendingSubs.length ? `<span style="min-width:20px;height:20px;padding:0 6px;border-radius:999px;background:var(--primary);color:#fff;font-size:11.5px;font-weight:700;display:inline-flex;align-items:center;justify-content:center;line-height:1">${pendingSubs.length}</span>` : ""}</h3>
        </div>
        <div style="display:flex;flex-direction:column;gap:8px;max-height:clamp(360px,54vh,540px);overflow-y:auto;padding-right:2px">${pendingHtml}</div>
      </div>

      <div class="panel" style="margin-bottom:0;min-width:0;max-width:100%;box-sizing:border-box;overflow:hidden">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:12px">
          <h3 style="margin:0;font-size:15.5px">Nilai Quiz &amp; Ujian Terbaru</h3>
        </div>
        <div style="display:flex;flex-direction:column;gap:8px;max-height:clamp(360px,54vh,540px);overflow-y:auto;padding-right:2px">${nilaiHtml}</div>
      </div>
    </div>
  `;
}

/* Helper Komponen UI Bersama - Modern Clean Cards */
function renderBreadcrumb(items = []) {
  if (!items || !items.length) return "";
  const listHtml = items
    .map((item, idx) => {
      const isLast = idx === items.length - 1;
      const label = esc(item.label || "");
      if (isLast) {
        return `<span class="breadcrumb-item breadcrumb-current" aria-current="page">${label}</span>`;
      }
      const clickAttr = item.onClick
        ? typeof item.onClick === "function"
          ? `onclick="(${item.onClick.toString()})()"`
          : `onclick="${item.onClick}"`
        : "";
      if (!clickAttr) {
        return `<span class="breadcrumb-item"><span class="breadcrumb-text">${label}</span><span class="breadcrumb-separator" aria-hidden="true">›</span></span>`;
      }
      return `<span class="breadcrumb-item"><button type="button" class="breadcrumb-link" ${clickAttr}>${label}</button><span class="breadcrumb-separator" aria-hidden="true">›</span></span>`;
    })
    .join("");
  return `<nav class="breadcrumb" aria-label="Breadcrumb">${listHtml}</nav>`;
}

function uiPanel({ headerLeft, headerRight = "", content = "", emptyText = "Belum ada data." }) {
  return `<div class="panel">
    <div class="row" style="justify-content:space-between;align-items:center;margin-bottom:14px">
      ${headerLeft}
      ${headerRight ? `<div>${headerRight}</div>` : ""}
    </div>
    ${content || `<div class="empty">${emptyText}</div>`}
  </div>`;
}

function uiItem(idx, contentHtml, actionsHtml) {
  return `<div class="crud-card">
    <div class="crud-card-left">${contentHtml}</div>
    <div class="crud-actions">${actionsHtml}</div>
  </div>`;
}

function onCrudSearch(keyword) {
  const q = (keyword || "").toLowerCase().trim();
  const listEl = document.querySelector(".crud-card-list");
  if (!listEl) return;
  const cards = listEl.querySelectorAll(".crud-card");
  let visible = 0;
  cards.forEach((c) => {
    const text = c.textContent.toLowerCase();
    const match = !q || text.includes(q);
    c.style.display = match ? "flex" : "none";
    if (match) visible++;
  });
  let emptyEl = document.getElementById("crud_search_empty");
  if (!emptyEl && listEl) {
    emptyEl = document.createElement("div");
    emptyEl.id = "crud_search_empty";
    emptyEl.className = "crud-empty";
    listEl.appendChild(emptyEl);
  }
  if (emptyEl) {
    emptyEl.textContent = `Tidak ditemukan hasil pencarian "${keyword}"`;
    emptyEl.style.display = visible === 0 && cards.length > 0 ? "block" : "none";
  }
}

function uiCrudList(arr, type, sub) {
  const placeholders = {
    materi: "Cari materi fisika...",
    quiz: "Cari kuis...",
    absen: "Cari presensi...",
    siswa: "Cari kelas atau siswa...",
  };
  const ph = placeholders[type] || "Cari data...";

  const cards = [...(arr || [])]
    .reverse()
    .map(
      (x) => `
    <div class="crud-card">
      <div class="crud-card-left">
        <h3 class="crud-card-title">${esc(x.judul || "Tanpa Judul")}</h3>
        <div class="crud-card-sub">${esc(sub ? sub(x) : "")}</div>
      </div>
      <div class="crud-actions">
        <button class="crud-btn-icon" onclick="edit='${x.id}';draw()" title="Ubah">${ICON_EDIT}</button>
        <button class="crud-btn-icon del" onclick="del('${type}','${x.id}')" title="Hapus">${ICON_TRASH}</button>
      </div>
    </div>`,
    )
    .join("");

  return `
    <div class="crud-header">
      <div class="crud-search-wrap">
        ${ICON_SEARCH}
        <input type="text" class="crud-search-input" placeholder="${ph}" oninput="onCrudSearch(this.value)" autofocus />
      </div>
      <button class="crud-btn-add" onclick="edit='new';draw()">${ICON_PLUS} Tambah</button>
    </div>
    <div class="crud-card-list">
      ${cards || `<div class="crud-empty">Belum ada data. Silakan klik tombol <b>+ Tambah</b> untuk membuat baru.</div>`}
    </div>
  `;
}

function del(t, id) {
  if (confirm("Hapus item ini?")) {
    D[t] = D[t].filter((x) => x.id !== id);
    save();
    draw();
  }
}

function up(a, o) {
  const i = a.findIndex((x) => x.id === o.id);
  i < 0 ? a.push(o) : (a[i] = o);
}

/* Auto-Sync Ringan Panel Guru (cek versi tiap 25 detik saat tab aktif + saat fokus) */
const AdminAutoSync = {
  INTERVAL_MS: 25000,
  MIN_GAP_MS: 5000,
  _timer: null,
  _checking: false,
  _lastCheckAt: 0,
  _pendingRedraw: false,
  _bound: false,
  _ver: { state_ver: null, nilai_ver: null, tugas_ver: null, acc_ver: null },

  canRedraw() {
    if (!isAuth() || isDirty || isEditingForm()) return false;
    if (
      document.querySelector(
        "#grade_tugas_modal, #qe_share_modal, #qe_preview_modal, #mat_formula_modal, #promote_kelas_modal, .crud-menu-wrap.open"
      )
    ) {
      return false;
    }
    const ae = document.activeElement;
    if (ae && (ae.matches("input, textarea, select") || ae.closest(".ql-editor"))) {
      return false;
    }
    return true;
  },

  flushPending() {
    if (!this._pendingRedraw) return;
    if (!this.canRedraw()) return;
    this._pendingRedraw = false;
    draw();
  },

  _bindEvents() {
    if (this._bound) return;
    this._bound = true;
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        this._clearTimer();
      } else if (isAuth()) {
        this._startTimer();
        this.checkNow(false);
      }
    });
    window.addEventListener("focus", () => {
      if (isAuth() && !document.hidden) this.checkNow(false);
    });
    document.addEventListener("focusout", () => {
      if (this._pendingRedraw) {
        setTimeout(() => this.flushPending(), 120);
      }
    });
  },

  _clearTimer() {
    if (this._timer) {
      clearInterval(this._timer);
      this._timer = null;
    }
  },

  _startTimer() {
    this._clearTimer();
    if (!isAuth() || document.hidden) return;
    this._timer = setInterval(() => this.checkNow(false), this.INTERVAL_MS);
  },

  start() {
    if (!isAuth()) return;
    this._bindEvents();
    this._startTimer();
    this.checkNow(true);
  },

  stop() {
    this._clearTimer();
    this._pendingRedraw = false;
  },

  async checkNow(force = false) {
    if (!isAuth() || document.hidden || this._checking) return;
    if (typeof NeonDB === "undefined" || typeof NeonDB.checkVersions !== "function") return;
    const now = Date.now();
    if (!force && now - this._lastCheckAt < this.MIN_GAP_MS) return;

    this._checking = true;
    this._lastCheckAt = now;
    try {
      const v = await NeonDB.checkVersions("admin");
      if (!v) return;

      // Baseline awal: catat versi saat ini tanpa tarik ulang yang tidak perlu
      if (this._ver.state_ver === null) {
        this._ver = {
          state_ver: NeonDB.lastStateVersion || v.state_ver,
          nilai_ver: v.nilai_ver,
          tugas_ver: v.tugas_ver,
          acc_ver: v.acc_ver,
        };
        if (NeonDB.lastStateVersion && v.state_ver && v.state_ver !== NeonDB.lastStateVersion) {
          this._ver.state_ver = NeonDB.lastStateVersion;
        } else {
          return;
        }
      }

      let anyChanged = false;
      const tasks = [];

      const localStateVer = NeonDB.lastStateVersion || this._ver.state_ver;
      if (v.state_ver && v.state_ver !== localStateVer) {
        tasks.push(
          NeonDB.pull().then((cloud) => {
            if (cloud) {
              cloud.topik_list = syncTopikGlobals(cloud.topik_list);
              D = cloud;
              this._ver.state_ver = NeonDB.lastStateVersion || v.state_ver;
              anyChanged = true;
            }
          })
        );
      } else if (v.state_ver) {
        this._ver.state_ver = v.state_ver;
      }

      if (v.nilai_ver !== null && v.nilai_ver !== this._ver.nilai_ver) {
        this._ver.nilai_ver = v.nilai_ver;
        if (typeof loadNilai === "function") {
          tasks.push(
            loadNilai(true, true).then(() => {
              anyChanged = true;
            })
          );
        }
      }

      if (v.tugas_ver !== null && v.tugas_ver !== this._ver.tugas_ver) {
        this._ver.tugas_ver = v.tugas_ver;
        if (typeof loadTugasSubmissions === "function") {
          tasks.push(
            loadTugasSubmissions(true, true).then(() => {
              anyChanged = true;
            })
          );
        }
      }

      if (v.acc_ver !== null && v.acc_ver !== this._ver.acc_ver) {
        this._ver.acc_ver = v.acc_ver;
        if (typeof loadStudentAccounts === "function" && typeof studentAccountsLoaded !== "undefined" && studentAccountsLoaded) {
          tasks.push(
            loadStudentAccounts(true, true).then(() => {
              anyChanged = true;
            })
          );
        }
      }

      if (tasks.length) {
        await Promise.allSettled(tasks);
      }

      if (anyChanged) {
        updateAdminSidebarBadges();
        if (this.canRedraw()) {
          this._pendingRedraw = false;
          draw();
        } else {
          this._pendingRedraw = true;
        }
      }
    } finally {
      this._checking = false;
    }
  },
};

function initAdmin() {
  if (!isAuth()) {
    $("#root").innerHTML = renderLogin();
    setTimeout(() => {
      const inp = $("#pass_input");
      if (inp) inp.focus();
    }, 80);
  } else {
    renderAdmin();
  }

  // Sinkronkan data dari Neon Cloud (tunda render ulang jika sedang ada edit yang belum disimpan)
  Store.sync((cloud) => {
    if (cloud) D = cloud;
    if (isAuth() && !isDirty) draw();
    NeonDB.updateBadge();
    if (isAuth()) AdminAutoSync.start();
  });
}