function formatQuizTimestampLabel(q) {
  if (!q) return "";
  const parseTs = (v) => {
    if (!v) return 0;
    const n = Number(v);
    if (Number.isFinite(n) && n > 0) return n < 1e12 ? n * 1000 : n;
    const t = Date.parse(v);
    return Number.isFinite(t) ? t : 0;
  };
  const created = parseTs(q.createdAt);
  const updated = parseTs(q.updatedAt);
  const isEdited = updated > 0 && created > 0 && updated - created > 60000;
  const ts = isEdited ? updated : (updated || created);
  if (!ts) return "";

  const diffMs = Math.max(0, Date.now() - ts);
  const diffMin = Math.floor(diffMs / 60000);
  const diffHour = Math.floor(diffMs / 3600000);
  const diffDay = Math.floor(diffMs / 86400000);

  if (diffMin < 1) return isEdited ? "Baru diedit" : "Baru dibuat";
  const prefix = isEdited ? "Diedit" : "Dibuat";
  if (diffMin < 60) return `${prefix} ${diffMin} menit lalu`;
  if (diffHour < 24) return `${prefix} ${diffHour} jam lalu`;
  if (diffDay < 7) return `${prefix} ${diffDay} hari lalu`;

  const d = new Date(ts);
  const sameYear = d.getFullYear() === new Date().getFullYear();
  const dateStr = d.toLocaleDateString("id-ID", sameYear
    ? { day: "numeric", month: "short" }
    : { day: "numeric", month: "short", year: "numeric" });
  return `${prefix} ${dateStr}`;
}

/* Modul Kuis / Latihan Soal - Two Column Quiz Editor */
let Q;
let filterTopikQuiz = "Semua";
let filterKelasQuiz = "semua";
let filterTopikUjian = "Semua";
let filterKelasUjian = "semua";
let showQuizSettings = false;
let activeSoalIdx = 0;
let previewQuizState = null;
let shareQuizId = null;

function getQuizShareUrl(id) {
  return new URL(`index.html#quiz/${id}`, location.href).href;
}

function copyQuizLink(id) {
  const url = getQuizShareUrl(id);
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(url).then(() => toast("Link kuis disalin")).catch(() => prompt("Salin link kuis:", url));
  } else {
    prompt("Salin link kuis:", url);
  }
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

function toggleQuizExamType(id) {
  const q = (D.quiz || []).find((x) => x.id === id);
  if (!q || q.tipe !== "native") return;
  const toExam = !q.examMode;
  const msg = toExam
    ? `Ubah "${q.judul || "Kuis"}" menjadi Ujian? (Pindah ke tab Ujian dan hanya bisa diakses lewat link/QR.)`
    : `Ubah "${q.judul || "Ujian"}" menjadi Quiz? (Pindah ke tab Quiz latihan.)`;
  if (!confirm(msg)) return;
  q.examMode = toExam;
  q.linkOnly = toExam;
  q.updatedAt = Date.now();
  save();
  draw();
  toast(toExam ? "Dipindahkan ke tab Ujian" : "Dipindahkan ke tab Quiz");
}

function shareQuizFromList(id) {
  const item = (D.quiz || []).find((x) => x.id === id);
  if (!item) return;
  if (item.tipe === "native") {
    bukaModalBagikanKuis(id);
  } else if (item.link) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(item.link).then(() => toast("Link kuis disalin")).catch(() => prompt("Salin link kuis:", item.link));
    } else {
      prompt("Salin link kuis:", item.link);
    }
  }
}

function pUjian() {
  return pQuiz();
}

function pQuiz() {
  const isUjianTab = tab === "ujian";
  const itemLabel = isUjianTab ? "Ujian" : "Quiz";
  const itemNoun = isUjianTab ? "ujian" : "kuis";
  const curTopik = isUjianTab ? filterTopikUjian : filterTopikQuiz;
  const curKelas = isUjianTab ? filterKelasUjian : filterKelasQuiz;
  const topikVar = isUjianTab ? "filterTopikUjian" : "filterTopikQuiz";
  const kelasVar = isUjianTab ? "filterKelasUjian" : "filterKelasQuiz";

  if (curNilaiQuizId) {
    return renderNilaiQuizDetail(curNilaiQuizId, itemLabel);
  }

  if (!edit) {
    Q = null;
    showQuizSettings = false;
    previewQuizState = null;
    activeSoalIdx = 0;
    if (!nilaiLoaded && !nilaiLoading) {
      setTimeout(() => loadNilai(false), 0);
    }
    const allList = [...(D.quiz || [])].reverse().filter((x) => (isUjianTab ? !!x.examMode : !x.examMode));
    const list = allList.filter(
      (x) =>
        (curTopik === "Semua" || (x.topik || "Semua") === curTopik) &&
        (curKelas === "semua" || normalizeKelasLevel(x.kelas) === curKelas),
    );
    const renderQuizCard = (x) => {
      const topikLabel = x.topik || "Umum";
      const topikVis = typeof getTopikVisual === "function"
        ? getTopikVisual(topikLabel)
        : { bg: "var(--primary-soft)", color: "var(--primary)", svg: "✏️" };
      const extVis = x.tipe !== "native" ? getExternalQuizVisual(x.link) : null;
      const iconVis = extVis || topikVis;
      const linkedMateri = (D.materi || []).find((m) => m.quizId === x.id && m.gambar && String(m.gambar).trim());
      const coverSrc = (x.gambar && String(x.gambar).trim()) || (linkedMateri && String(linkedMateri.gambar).trim()) || "";
      const thumbHtml = coverSrc
        ? `<img src="${esc(coverSrc)}" alt="" style="width:100%;height:100%;object-fit:cover;display:block">`
        : iconVis.svg;
      const isPub = x.published !== false;
      const tipeText = x.tipe === "native" ? `${x.soal.length} soal` : extVis.label;
      const nilaiSubRows = x.tipe === "native" && nilaiLoaded ? (nilaiRows || []).filter((r) => r.quiz_id === x.id) : [];
      const uniqueStudents = nilaiSubRows.length
        ? new Set(nilaiSubRows.map((r) => `${String(r.kelas || "").toLowerCase()}::${String(r.nama || "").toLowerCase()}`)).size
        : 0;
      const kelasPart = normalizeKelasLevel(x.kelas) !== "semua" ? formatKelasLevelLabel(x.kelas) : "";
      const timeLabel = formatQuizTimestampLabel(x);
      const metaRow2 = [
        tipeText,
        uniqueStudents > 0 ? `${uniqueStudents} siswa` : "",
        timeLabel,
        !isUjianTab && x.linkOnly ? "Via Link" : "",
      ].filter(Boolean).join(" · ");
      return `
      <div class="crud-card has-thumb" style="cursor:pointer;${isPub ? "" : "border-style:dashed;background:var(--bg)"}" onclick="edit='${x.id}';draw()">
        <div class="crud-thumb" style="background:${iconVis.bg};color:${iconVis.color};${isPub ? "" : "opacity:0.85"}" title="${esc(extVis ? extVis.label : topikLabel)}">${thumbHtml}</div>
        <div class="crud-card-main">
          <div class="crud-card-left" style="min-width:0">
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
              <h3 class="crud-card-title" style="margin:0">${esc(x.judul || "Tanpa Judul")}</h3>
              ${isPub ? "" : `<span style="padding:1px 7px;border-radius:999px;font-size:10.5px;font-weight:700;background:#fffbeb;color:#b45309;border:1px solid #fde68a;white-space:nowrap">${isUjianTab ? "Ditutup" : "Disembunyikan"}</span>`}
            </div>
            <div style="margin-top:4px;font-size:12.5px;font-weight:600;color:var(--text-muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">
              ${esc(topikLabel)}${kelasPart ? ` · ${esc(kelasPart)}` : ""}
            </div>
            ${metaRow2 ? `<div style="margin-top:2px;font-size:11.5px;color:#94a3b8">${esc(metaRow2)}</div>` : ""}
          </div>
          <div class="crud-actions" onclick="event.stopPropagation()">
            <div class="crud-menu-wrap">
              <button type="button" class="crud-menu-btn" onclick="toggleCrudMenu(this,event)" title="Aksi" aria-label="Menu aksi">${ICON_MORE}</button>
              <div class="crud-menu-pop">
                ${x.tipe === "native" ? `<button type="button" class="crud-menu-item" onclick="closeCrudMenus();openNilaiQuiz('${x.id}')">📊 Lihat Nilai</button>` : ""}
                <button type="button" class="crud-menu-item" onclick="closeCrudMenus();toggleQuizPublish('${x.id}')">${isUjianTab ? (isPub ? "🔒 Tutup Akses" : "🔓 Buka Akses") : (isPub ? "🙈 Sembunyikan" : "👁️ Tampilkan")}</button>
                ${x.tipe === "native" ? `<button type="button" class="crud-menu-item" onclick="closeCrudMenus();toggleQuizExamType('${x.id}')">${isUjianTab ? "🔄 Jadikan Quiz" : "🔄 Jadikan Ujian"}</button>` : ""}
                <button type="button" class="crud-menu-item" onclick="closeCrudMenus();shareQuizFromList('${x.id}')">🔗 Bagikan</button>
                <button type="button" class="crud-menu-item" onclick="closeCrudMenus();edit='${x.id}';draw()">✏️ Ubah</button>
                <button type="button" class="crud-menu-item danger" onclick="closeCrudMenus();del('quiz','${x.id}')">🗑️ Hapus</button>
              </div>
            </div>
          </div>
        </div>
      </div>`;
    };

    const pubList = list.filter((x) => x.published !== false);
    const hiddenList = list.filter((x) => x.published === false);
    const itemsParts = [];
    if (pubList.length) {
      itemsParts.push(pubList.map(renderQuizCard).join(""));
    }
    if (hiddenList.length) {
      itemsParts.push(
        `<div style="grid-column:1/-1;display:flex;align-items:center;gap:8px;margin-top:${pubList.length ? "10px" : "0"};padding:2px 2px 0;font-size:12px;font-weight:700;color:var(--text-muted);letter-spacing:0.02em">${isUjianTab ? "Ditutup" : "Disembunyikan"} (${hiddenList.length})</div>`
      );
      itemsParts.push(hiddenList.map(renderQuizCard).join(""));
    }
    const items = itemsParts.join("");

    return `
      ${curTopik === "Semua"
        ? renderBreadcrumb([{ label: itemLabel }])
        : renderBreadcrumb([
            { label: itemLabel, onClick: `${topikVar}='Semua';draw()` },
            { label: curTopik }
          ])
      }
      <div class="crud-header has-mobile-filter">
        <div class="crud-header-main" style="display:flex;align-items:center;gap:12px;flex:1;flex-wrap:wrap">
          <div class="crud-search-wrap">
            ${ICON_SEARCH}
            <input type="text" class="crud-search-input" placeholder="Cari ${itemNoun}..." oninput="onCrudSearch(this.value)" />
          </div>
          <button type="button" class="admin-filter-btn${curTopik !== "Semua" || curKelas !== "semua" ? " is-active" : ""}" onclick="toggleAdminFilterTray(this)" title="Filter topik &amp; kelas" aria-label="Filter">${ICON_FILTER}</button>
          <div class="admin-filter-group">
            <select onchange="${topikVar}=this.value;draw()" style="width:auto;padding:10px 14px;border-radius:12px;font-size:13.5px;font-weight:600;background:#fff;border:1.5px solid #e2e8f0;cursor:pointer">
              <option value="Semua" ${curTopik === "Semua" ? "selected" : ""}>Semua Topik</option>
              ${TOPIK.map((t) => `<option value="${esc(t)}" ${curTopik === t ? "selected" : ""}>${esc(t)}</option>`).join("")}
            </select>
            <select onchange="${kelasVar}=this.value;draw()" style="width:auto;padding:10px 14px;border-radius:12px;font-size:13.5px;font-weight:600;background:#fff;border:1.5px solid #e2e8f0;cursor:pointer">
              ${KELAS_LEVEL_LIST.map((k) => `<option value="${esc(k.id)}" ${curKelas === k.id ? "selected" : ""}>${esc(k.label)}</option>`).join("")}
            </select>
          </div>
        </div>
        <button class="crud-btn-add" onclick="edit='new';draw()">${ICON_PLUS} Tambah</button>
      </div>
      <div class="crud-card-list">
        ${items || `<div class="crud-empty">Belum ada ${itemNoun} ${curTopik !== "Semua" ? `pada topik <b>${esc(curTopik)}</b>` : ""}. Klik tombol <b>+ Tambah</b> untuk membuat baru.</div>`}
      </div>
      ${renderQuizShareModal()}
    `;
  }

  if (!Q || Q._for !== edit) {
    const existing = D.quiz.find((x) => x.id === edit);
    Q = structuredClone(
      existing || {
        judul: "",
        deskripsi: "",
        topik: curTopik !== "Semua" ? curTopik : "Umum",
        kelas: curKelas !== "semua" ? curKelas : "semua",
        tipe: "native",
        link: "",
        examMode: isUjianTab,
        linkOnly: isUjianTab,
        soal: [
          {
            q: "",
            o: ["", "", "", ""],
            a: -1,
            e: "",
          },
        ],
      },
    );
    Q._for = edit;
    if (isUjianTab) {
      Q.tipe = "native";
      Q.examMode = true;
      Q.linkOnly = true;
    }
    Q.topik = Q.topik || (curTopik !== "Semua" ? curTopik : "Umum");
    Q.kelas = typeof normalizeKelasLevel === "function" ? normalizeKelasLevel(Q.kelas) : (Q.kelas || "semua");
    Q.deskripsi = Q.deskripsi || "";
    if (Q.durasi === undefined) Q.durasi = 20;
    if (Q.acakSoal === undefined) Q.acakSoal = false;
    if (Q.acakOpsi === undefined) Q.acakOpsi = false;
    if (Q.tampilkanHasil === undefined) Q.tampilkanHasil = true;
    if (Q.tipe === "native" && (!Q.soal || Q.soal.length === 0)) {
      Q.soal = [{ q: "", o: ["", "", "", ""], a: -1, e: "" }];
    }
  }

  /* Count complete questions */
  const totalSoal = Q.soal.length;
  const lengkapCount = Q.soal.filter(
    (s) =>
      s.q.trim() &&
      s.o.length >= 2 &&
      s.o.every((o) => o.trim()) &&
      typeof s.a === "number" &&
      s.a >= 0 &&
      s.a < s.o.length,
  ).length;

  /* Navigasi soal sidebar */
  const navButtons = Q.soal
    .map((s, i) => {
      const isComplete =
        s.q.trim() &&
        s.o.length >= 2 &&
        s.o.every((o) => o.trim()) &&
        typeof s.a === "number" &&
        s.a >= 0 &&
        s.a < s.o.length;
      const isActive = i === activeSoalIdx;
      return `<button type="button" class="qnav-btn ${isActive ? "active" : ""} ${isComplete ? "complete" : ""}" onclick="scrollToSoal(${i})" title="Soal ${i + 1}">${i + 1}</button>`;
    })
    .join("");

  /* Soal cards */
  const soalCards =
    Q.tipe === "native"
      ? Q.soal.length === 0
        ? `<div class="qe-empty-soal">Belum ada butir soal. Klik <b>+ Tambah soal</b> untuk membuat soal baru.</div>`
        : Q.soal.map((s, n) => renderSoalCard(s, n)).join("")
      : "";

  const crumbs = [
    { label: itemLabel, onClick: "edit=null;draw()" },
  ];
  if (curTopik !== "Semua") {
    crumbs.push({
      label: curTopik,
      onClick: "edit=null;draw()",
    });
  }
  crumbs.push({ label: edit === "new" ? `Tambah ${itemNoun}` : `Edit ${itemNoun}` });

  return `
    ${renderBreadcrumb(crumbs)}
    <div class="qe-layout">
    <div class="qe-main">
      <!-- Judul, Topik & Deskripsi Card -->
      <div class="qe-card qe-card-header">
        <div class="form-grid-2" style="margin-bottom:12px">
          <div>
            <label style="margin-top:0">Judul ${itemNoun}</label>
            <input id="j" value="${esc(Q.judul)}" placeholder="Judul ${itemNoun}">
          </div>
          <div>
            <label style="margin-top:0">Topik &amp; Kelas</label>
            <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
              <select id="topik" onchange="Q.topik=this.value" style="flex:1;min-width:140px">
                ${TOPIK.map(
                  (t) =>
                    `<option value="${esc(t)}" ${(Q.topik || "Umum") === t ? "selected" : ""}>${esc(t)}</option>`,
                ).join("")}
              </select>
              <select id="kelas_quiz" onchange="Q.kelas=this.value" style="width:auto;min-width:125px">
                ${KELAS_LEVEL_LIST.map(
                  (k) =>
                    `<option value="${esc(k.id)}" ${normalizeKelasLevel(Q.kelas) === k.id ? "selected" : ""}>${esc(k.label)}</option>`,
                ).join("")}
              </select>
            </div>
          </div>
        </div>

        <div style="border:1px solid var(--border);border-radius:12px;background:var(--bg);overflow:hidden">
          <button type="button" id="quiz_meta_toggle" onclick="toggleQuizMeta()" style="width:100%;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;background:transparent;border:0;cursor:pointer;text-align:left;font:inherit">
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;min-width:0">
              <span style="font-size:12.5px;font-weight:700;color:var(--text-muted);margin-right:2px">Detail:</span>
              <span id="quiz_meta_chips" style="display:inline-flex;align-items:center;gap:6px;flex-wrap:wrap">
                <span style="display:inline-flex;align-items:center;padding:3px 9px;border-radius:999px;background:var(--surface);border:1px solid var(--border);font-size:12px;font-weight:600;color:var(--text)">${String(Q.deskripsi || "").trim() ? "Ada deskripsi" : "Tanpa deskripsi"}</span>
                ${Q.gambar ? `<span style="display:inline-flex;align-items:center;padding:3px 9px;border-radius:999px;background:var(--surface);border:1px solid var(--border);font-size:12px;font-weight:600;color:var(--text)">Sampul ✓</span>` : ""}
              </span>
            </div>
            <span id="quiz_meta_caret" style="font-size:12px;font-weight:700;color:var(--primary);white-space:nowrap">Atur ▾</span>
          </button>

          <div id="quiz_meta_body" style="display:none;padding:12px;border-top:1px solid var(--border);background:var(--surface)">
            <label style="margin-top:0">Deskripsi</label>
            <textarea id="desc" rows="3" placeholder="Deskripsi ${itemNoun}" style="min-height:80px" oninput="refreshQuizMetaSummary()">${esc(Q.deskripsi)}</textarea>

            <div style="margin-top:12px">
              <label style="margin-top:0">Gambar Sampul <span style="font-weight:500;color:var(--text-muted);font-size:12px">(opsional)</span></label>
              <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
                <div id="quiz_sampul_chip" style="display:${String(Q.gambar || "").startsWith("data:") ? "inline-flex" : "none"};align-items:center;gap:8px;flex:1;min-width:180px;height:44px;box-sizing:border-box;padding:0 12px;background:var(--bg);border:1px solid var(--border);border-radius:10px;font-size:13px;font-weight:600;color:var(--text)">
                  <img id="quiz_sampul_chip_img" src="${String(Q.gambar || "").startsWith("data:") ? esc(Q.gambar) : ""}" alt="" style="width:28px;height:28px;border-radius:6px;object-fit:cover">
                  <span>✓ Sampul terpasang</span>
                </div>
                <input id="quiz_gambar_sampul" value="${esc(Q.gambar || "")}" placeholder="Tempel link gambar atau klik Unggah..." style="flex:1;min-width:180px;height:44px;box-sizing:border-box;display:${String(Q.gambar || "").startsWith("data:") ? "none" : "block"}" oninput="refreshQuizSampulUI()">
                <label class="btn sm ghost" style="margin:0;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:6px;height:44px;box-sizing:border-box;padding:0 14px">
                  <span id="quiz_lbl_unggah_sampul">📁 Unggah</span>
                  <input type="file" id="quiz_file_sampul" accept="image/*" hidden onchange="handleQuizGambarUpload(this)">
                </label>
                <button type="button" id="quiz_btn_hapus_sampul" class="btn sm ghost" onclick="hapusQuizGambarSampul()" title="Hapus gambar sampul" style="color:var(--danger);height:44px;box-sizing:border-box;padding:0 14px;align-items:center;justify-content:center;display:${Q.gambar ? "inline-flex" : "none"}">Hapus</button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Soal Cards -->
      ${soalCards}
    </div>

    <!-- Sidebar Navigasi Soal & Aksi Kuis -->
    <div class="qe-sidebar">
      <div class="qe-nav-card">
        ${
          Q.tipe === "native"
            ? `
        <h4 class="qe-nav-title" style="margin-bottom:10px">Navigasi soal</h4>
        <div class="qe-nav-grid">
          ${navButtons || '<span style="color:#94a3b8;font-size:13px">Belum ada soal</span>'}
        </div>
        <div class="qe-nav-legend">
          <span><span class="qe-dot complete"></span> Lengkap</span>
          <span><span class="qe-dot"></span> Belum</span>
        </div>
        <button type="button" class="qe-btn-add-sidebar" onclick="tambahSoalBaru()">+ Tambah soal</button>
        `
            : `<h4 class="qe-nav-title" style="margin-bottom:4px">Aksi kuis</h4>`
        }
        <div class="absen-sidebar-actions">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;background:var(--bg);border:1px solid var(--border);border-radius:10px;margin-bottom:4px">
            <span style="font-size:13px;font-weight:700;color:var(--text)">${isUjianTab ? "Buka Akses Ujian" : "Tampilkan ke Siswa"}</span>
            <label class="qe-switch">
              <input type="checkbox" id="quiz_published" ${Q.published !== false ? "checked" : ""} onchange="Q.published=this.checked">
              <span class="qe-slider"></span>
            </label>
          </div>
          <button type="button" class="qe-btn-save" style="width:100%;text-align:center" onclick="sQ()">Simpan ${itemNoun}</button>
          <button type="button" class="qe-btn-outline" style="width:100%;text-align:center" onclick="sync();showQuizSettings=true;draw()">Setelan ${itemNoun}</button>
          <button type="button" class="qe-btn-outline" style="width:100%;text-align:center" onclick="pratinjauKuis()">Pratinjau</button>
          ${Q.id && Q.tipe === "native" ? `<button type="button" class="qe-btn-outline" style="width:100%;text-align:center" onclick="openNilaiQuiz('${Q.id}')">Lihat Nilai</button>` : ""}
          ${Q.id && Q.tipe === "native" ? `<button type="button" class="qe-btn-outline" style="width:100%;text-align:center" onclick="bukaModalBagikanKuis('${Q.id}')">Bagikan</button>` : ""}
          <button type="button" class="btn ghost" style="width:100%;text-align:center" onclick="batalEditKuis()">Batal</button>
        </div>
      </div>
    </div>
  </div>

  ${renderQuizSettingsModal()}
  ${renderQuizPreviewModal()}
  ${renderQuizShareModal()}
  `;
}

function onToggleExamMode(checked) {
  if (!Q) return;
  Q.examMode = !!checked;
  Q.linkOnly = !!checked;
  const info = document.getElementById("exam_mode_info");
  if (info) info.style.display = Q.examMode ? "block" : "none";
}

function renderQuizSettingsModal() {
  if (!showQuizSettings) return "";
  const isUjianTab = tab === "ujian";

  const durasiOptions = [
    { v: 0, l: "Tanpa batas waktu" },
    { v: 5, l: "5 menit" },
    { v: 10, l: "10 menit" },
    { v: 15, l: "15 menit" },
    { v: 20, l: "20 menit" },
    { v: 30, l: "30 menit" },
    { v: 45, l: "45 menit" },
    { v: 60, l: "60 menit" },
    { v: 90, l: "90 menit" },
  ];

  return `
    <div class="qe-modal-backdrop" onclick="if(event.target === this){showQuizSettings=false;sync();draw();}">
      <div class="qe-modal-box">
        <div class="qe-modal-header">
          <h3 class="qe-modal-title">${isUjianTab ? "Setelan ujian" : "Setelan kuis"}</h3>
          <button type="button" class="qe-modal-close" onclick="showQuizSettings=false;sync();draw()" title="Tutup">✕</button>
        </div>

        <div class="qe-modal-body">
          ${isUjianTab ? "" : `
          <div style="margin-bottom:14px">
            <label style="margin-top:0">Jenis kuis</label>
            <select id="set_tipe" onchange="sync();draw()">
              ${Object.entries(TIPE)
                .map(
                  ([k, v]) =>
                    `<option value="${k}" ${Q.tipe === k ? "selected" : ""}>${v}</option>`,
                )
                .join("")}
            </select>
          </div>`}

          ${
            !isUjianTab && Q.tipe !== "native"
              ? `<div style="margin-bottom:14px">
                  <label style="margin-top:0">Link kuis</label>
                  <input id="set_link" value="${esc(Q.link)}" placeholder="https://">
                </div>`
              : `<div style="margin-bottom:16px">
                  <label style="margin-top:0">Durasi pengerjaan</label>
                  <select id="set_durasi">
                    ${durasiOptions
                      .map(
                        (d) =>
                          `<option value="${d.v}" ${(Q.durasi ?? 20) === d.v ? "selected" : ""}>${d.l}</option>`,
                      )
                      .join("")}
                  </select>
                </div>

                <div class="qe-toggle-row">
                  <span class="qe-toggle-label">Acak soal</span>
                  <label class="qe-switch">
                    <input type="checkbox" id="set_acak_soal" ${Q.acakSoal ? "checked" : ""}>
                    <span class="qe-slider"></span>
                  </label>
                </div>

                <div class="qe-toggle-row">
                  <span class="qe-toggle-label">Acak pilihan jawaban</span>
                  <label class="qe-switch">
                    <input type="checkbox" id="set_acak_opsi" ${Q.acakOpsi ? "checked" : ""}>
                    <span class="qe-slider"></span>
                  </label>
                </div>

                ${isUjianTab ? `
                <div id="exam_mode_info" style="margin:8px 0 4px;padding:10px 12px;border-radius:10px;background:#f8fafc;border:1px solid var(--border);font-size:12px;line-height:1.55;color:var(--text-muted)">
                  <div style="font-weight:700;color:var(--text);margin-bottom:4px">Aturan Mode Ujian yang aktif:</div>
                  <ul style="margin:0;padding-left:16px">
                    <li>Kunci jawaban &amp; pembahasan ditahan sampai seluruh soal dikumpulkan.</li>
                    <li>Teks soal dikunci agar tidak bisa disalin siswa.</li>
                    <li>Aktivitas keluar/pindah tab otomatis tercatat di menu <b>Nilai</b>.</li>
                    <li>Siswa bisa mengecek &amp; mengganti jawaban sebelum dikumpulkan.</li>
                    <li>Nilai, pembahasan, dan tombol ulangi kuis disembunyikan setelah selesai.</li>
                    <li>Hanya bisa diakses lewat link/QR (disembunyikan dari beranda &amp; daftar kuis).</li>
                  </ul>
                </div>` : `
                <div class="qe-toggle-row">
                  <span class="qe-toggle-label">Tampilkan hasil</span>
                  <label class="qe-switch">
                    <input type="checkbox" id="set_tampilkan_hasil" ${(Q.tampilkanHasil ?? true) ? "checked" : ""}>
                    <span class="qe-slider"></span>
                  </label>
                </div>`}`
          }
        </div>

        <button type="button" class="qe-modal-btn-submit" onclick="showQuizSettings=false;sync();draw()">Selesai</button>
      </div>
    </div>
  `;
}

function renderSoalCard(s, n) {
  const opsiRows = s.o
    .map(
      (optVal, k) => `
    <div class="qe-opt-row ${s.a === k ? "active-key" : ""}">
      <input type="radio" name="kunci_${n}" class="quiz-radio" ${s.a === k ? "checked" : ""} onchange="setKunciJawaban(${n}, ${k})">
      <input type="text" data-n="${n}" data-f="o${k}" value="${esc(optVal)}" placeholder="Pilihan ${String.fromCharCode(65 + k)}" oninput="refreshQuizFieldMathPreview(this)">
      <button type="button" class="qe-btn-del-opt" onclick="hapusOpsi(${n}, ${k})" title="Hapus opsi">×</button>
    </div>
    <div class="qe-math-preview" style="display:${hasMathExpr(optVal) ? "block" : "none"};margin:-4px 0 6px 28px;padding:6px 10px;border-radius:8px;background:var(--bg);border:1px solid var(--border);font-size:13.5px">${hasMathExpr(optVal) ? renderMathText(optVal) : ""}</div>`,
    )
    .join("");

  return `
    <div class="qe-card qe-soal-card" id="soal-${n}">
      <div class="qe-soal-header">
        <span class="qe-soal-title">Pertanyaan ${n + 1}</span>
        <div style="display:flex;align-items:center;gap:4px">
          <button type="button" class="btn sm ghost" onclick="triggerQuizFormulaAction(${n})" title="Sisipkan Rumus (Alt+= atau Ctrl+M)" style="height:30px;padding:0 9px;font-size:12.5px;font-weight:700;font-style:italic">fx</button>
          <button type="button" class="btn sm ghost" onmouseenter="hoverQuizSymBtn(this,${n})" onmouseleave="leaveQuizSymBtn()" onclick="clickQuizSymBtn(this,${n})" title="Sisipkan Simbol Fisika" style="height:30px;padding:0 9px;font-size:14px;font-weight:700">Ω</button>
          <button type="button" class="qe-btn-del-soal" onclick="hapusSoal(${n})" title="Hapus soal ini">
            ${ICON_TRASH}
          </button>
        </div>
      </div>

      <textarea data-n="${n}" data-f="q" rows="3" placeholder="Tuliskan pertanyaan soal..." style="min-height:80px" oninput="refreshQuizFieldMathPreview(this)">${esc(s.q)}</textarea>
      <div class="qe-math-preview" style="display:${hasMathExpr(s.q) ? "block" : "none"};margin-top:6px;padding:8px 12px;border-radius:8px;background:var(--bg);border:1px solid var(--border);font-size:14.5px;line-height:1.5">${hasMathExpr(s.q) ? renderMathText(s.q) : ""}</div>

      <div class="qe-opt-list">
        ${opsiRows}
      </div>
      <button type="button" class="qe-btn-add-opt" onclick="tambahOpsi(${n})">+ Tambah opsi</button>

      ${tab === "ujian" ? "" : `<div style="margin-top:12px">
        <label>Pembahasan</label>
        <input data-n="${n}" data-f="e" value="${esc(s.e || "")}" placeholder="Opsional" oninput="refreshQuizFieldMathPreview(this)">
        <div class="qe-math-preview" style="display:${hasMathExpr(s.e) ? "block" : "none"};margin-top:6px;padding:6px 10px;border-radius:8px;background:var(--bg);border:1px solid var(--border);font-size:13.5px">${hasMathExpr(s.e) ? renderMathText(s.e) : ""}</div>
      </div>`}
    </div>
  `;
}

let _activeQuizInput = null;
let _quizSymHoverTimer = null;
let _quizScrollRaf = null;

function updateActiveSoalNav(idx) {
  if (typeof idx !== "number" || idx < 0) return;
  activeSoalIdx = idx;
  const btns = document.querySelectorAll(".qe-nav-grid .qnav-btn");
  if (!btns.length) return;
  btns.forEach((b, i) => b.classList.toggle("active", i === idx));
}

document.addEventListener("scroll", () => {
  if (!document.querySelector(".qe-nav-grid")) return;
  if (_quizScrollRaf) return;
  _quizScrollRaf = requestAnimationFrame(() => {
    _quizScrollRaf = null;
    const cards = document.querySelectorAll(".qe-soal-card");
    if (!cards.length) return;
    const anchorY = window.innerHeight * 0.35;
    let bestIdx = 0;
    let found = false;
    cards.forEach((card, i) => {
      const rect = card.getBoundingClientRect();
      if (rect.top <= anchorY && rect.bottom > 60) {
        bestIdx = i;
        found = true;
      }
    });
    if (!found) {
      // Fallback: pilih kartu yang jaraknya paling dekat dengan anchorY
      let minDist = Infinity;
      cards.forEach((card, i) => {
        const dist = Math.abs(card.getBoundingClientRect().top - anchorY);
        if (dist < minDist) {
          minDist = dist;
          bestIdx = i;
        }
      });
    }
    if (bestIdx !== activeSoalIdx) updateActiveSoalNav(bestIdx);
  });
}, true);

document.addEventListener("focusin", (e) => {
  const t = e.target;
  const card = t && t.closest ? t.closest(".qe-soal-card") : null;
  if (card) {
    const m = (card.id || "").match(/^soal-(\d+)$/);
    if (m) updateActiveSoalNav(Number(m[1]));
    if (t.matches("textarea[data-f]") || t.matches("input[data-f]")) {
      _activeQuizInput = t;
    }
  }
});

document.addEventListener("keydown", (e) => {
  if (!((e.altKey && e.key === "=") || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "m"))) return;
  const t = document.activeElement;
  if (!t || !t.closest || !t.closest(".qe-soal-card") || !(t.matches("textarea[data-f]") || t.matches("input[data-f]"))) return;
  e.preventDefault();
  const n = Number(t.getAttribute("data-n"));
  if (!Number.isNaN(n)) {
    _activeQuizInput = t;
    triggerQuizFormulaAction(n);
  }
});

function getQuizTargetInput(n) {
  const card = document.getElementById("soal-" + n);
  if (_activeQuizInput && document.body.contains(_activeQuizInput) && card && card.contains(_activeQuizInput)) {
    return _activeQuizInput;
  }
  return card ? card.querySelector('textarea[data-f="q"]') : null;
}

function insertIntoQuizInput(inp, text) {
  if (!inp) return;
  const start = inp.selectionStart ?? inp.value.length;
  const end = inp.selectionEnd ?? inp.value.length;
  inp.value = inp.value.slice(0, start) + text + inp.value.slice(end);
  inp.focus();
  inp.setSelectionRange(start + text.length, start + text.length);
  refreshQuizFieldMathPreview(inp);
}

function refreshQuizFieldMathPreview(inp) {
  if (!inp) return;
  const f = inp.getAttribute("data-f") || "";
  const prev = f.startsWith("o")
    ? inp.closest(".qe-opt-row")?.nextElementSibling
    : inp.nextElementSibling;
  if (!prev || !prev.classList.contains("qe-math-preview")) return;
  const val = inp.value || "";
  if (hasMathExpr(val)) {
    prev.style.display = "block";
    prev.innerHTML = renderMathText(val);
  } else {
    prev.style.display = "none";
    prev.innerHTML = "";
  }
}

function triggerQuizFormulaAction(n) {
  const inp = getQuizTargetInput(n);
  if (!inp || typeof openFormulaPickerModal !== "function") return;
  const start = inp.selectionStart ?? 0;
  const end = inp.selectionEnd ?? 0;
  if (end > start) {
    const selected = inp.value.slice(start, end).trim();
    if (selected) {
      const latex = typeof wordMathToLatex === "function" ? wordMathToLatex(selected) : selected;
      insertIntoQuizInput(inp, `$${latex}$`);
      return;
    }
  }
  openFormulaPickerModal({
    title: "Sisipkan Rumus ke Soal",
    onSave: (latex) => insertIntoQuizInput(inp, `$${latex}$`),
  });
}

function leaveQuizSymBtn() {
  clearTimeout(_quizSymHoverTimer);
  _quizSymHoverTimer = setTimeout(() => {
    if (typeof closeMateriSymbolPopover === "function") closeMateriSymbolPopover();
  }, 180);
}

function hoverQuizSymBtn(btn, n) {
  clearTimeout(_quizSymHoverTimer);
  if (typeof openSymbolPickerPopover !== "function") return;
  const inp = getQuizTargetInput(n);
  openSymbolPickerPopover(btn, (sym) => insertIntoQuizInput(inp, sym), leaveQuizSymBtn);
}

function clickQuizSymBtn(btn, n) {
  const existing = document.getElementById("mat_sym_popover");
  if (existing) {
    if (typeof closeMateriSymbolPopover === "function") closeMateriSymbolPopover();
  } else {
    hoverQuizSymBtn(btn, n);
  }
}

function tambahSoalBaru() {
  sync();
  if (typeof publishState === "boolean") Q.published = publishState;
  else if (Q.published === undefined) Q.published = true;
  Q.soal.push({
    q: "",
    o: ["", "", "", ""],
    a: -1,
    e: "",
  });
  draw();
  setTimeout(() => {
    const el = document.getElementById("soal-" + (Q.soal.length - 1));
    if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
  }, 50);
}

function hapusSoal(n) {
  if (confirm(`Hapus Soal ${n + 1}?`)) {
    sync();
    Q.soal.splice(n, 1);
    draw();
  }
}

function tambahOpsi(n) {
  sync();
  if (Q.soal[n]) {
    Q.soal[n].o.push("");
  }
  draw();
}

function hapusOpsi(n, k) {
  sync();
  if (Q.soal[n] && Q.soal[n].o.length > 2) {
    Q.soal[n].o.splice(k, 1);
    if (Q.soal[n].a === k) {
      Q.soal[n].a = -1;
    } else if (Q.soal[n].a > k) {
      Q.soal[n].a--;
    }
    draw();
  } else {
    toast("Minimal harus ada 2 pilihan jawaban");
  }
}

function scrollToSoal(n) {
  activeSoalIdx = n;
  sync();
  draw();
  setTimeout(() => {
    const el = document.getElementById("soal-" + n);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
  }, 30);
}

/* ===================================================
   PRATINJAU KUIS INTERAKTIF (TES SOAL & KUNCI)
=================================================== */
function shuffleArray(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function pratinjauKuis() {
  sync();
  if (!Q) return;
  if (Q.tipe === "native" && (!Q.soal || !Q.soal.length)) {
    return toast("Tambahkan minimal 1 soal untuk pratinjau");
  }

  const warnings = [];
  if (Q.tipe === "native") {
    Q.soal.forEach((s, i) => {
      const issues = [];
      if (!s.q.trim()) issues.push("pertanyaan kosong");
      if (s.o.some((o) => !o.trim())) issues.push("ada opsi kosong");
      if (typeof s.a !== "number" || s.a < 0 || s.a >= s.o.length) issues.push("belum ada kunci");
      if (issues.length) warnings.push(`Soal ${i + 1} (${issues.join(", ")})`);
    });
  }

  previewQuizState = {
    step: "intro",
    warnings,
    items: [],
    idx: 0,
    picked: null,
    benar: 0,
  };
  draw();
}

function mulaiPratinjauKuis() {
  if (!Q || !previewQuizState) return;
  let items = (Q.soal || []).map((s, i) => {
    const hasKey = typeof s.a === "number" && s.a >= 0 && s.a < s.o.length;
    let opts = s.o.map((text, k) => ({ text, isCorrect: hasKey && k === s.a }));
    if (Q.acakOpsi) opts = shuffleArray(opts);
    return {
      origNo: i + 1,
      q: s.q,
      e: s.e || "",
      hasKey,
      opts,
    };
  });
  if (Q.acakSoal) items = shuffleArray(items);

  previewQuizState = {
    ...previewQuizState,
    step: "play",
    items,
    idx: 0,
    picked: null,
    benar: 0,
  };
  updateQuizPreviewBody();
}

function pilihOpsiPratinjau(optIdx) {
  if (!previewQuizState || previewQuizState.picked !== null) return;
  const cur = previewQuizState.items[previewQuizState.idx];
  if (!cur) return;
  previewQuizState.picked = optIdx;
  if (cur.opts[optIdx]?.isCorrect) previewQuizState.benar++;
  updateQuizPreviewBody();
}

function lanjutPratinjauKuis() {
  if (!previewQuizState) return;
  if (previewQuizState.idx + 1 < previewQuizState.items.length) {
    previewQuizState.idx++;
    previewQuizState.picked = null;
  } else {
    previewQuizState.step = "done";
  }
  updateQuizPreviewBody();
}

function tutupPratinjauKuis() {
  previewQuizState = null;
  const el = document.getElementById("qe_preview_modal");
  if (el) el.remove();
  else draw();
  if (typeof AdminAutoSync !== "undefined") AdminAutoSync.flushPending();
}

function updateQuizPreviewBody() {
  const bodyEl = document.getElementById("qe_preview_body");
  if (bodyEl) {
    bodyEl.innerHTML = buildQuizPreviewBody();
  } else {
    draw();
  }
}

function buildQuizPreviewBody() {
  if (!previewQuizState || !Q) return "";
  const st = previewQuizState;
  let bodyHtml = "";

  if (Q.tipe !== "native") {
    const validLink = /^https?:\/\//.test(Q.link || "");
    bodyHtml = `
      <div style="margin-bottom:14px">
        <h3 style="font-size:20px;margin-bottom:6px">${esc(Q.judul || "Judul Kuis Belum Diisi")}</h3>
        <p class="sub" style="margin-bottom:14px">${esc(Q.deskripsi || "Tidak ada deskripsi.")}</p>
        <div class="quiz-intro-meta">
          <span class="quiz-intro-badge">🔗 ${esc(TIPE[Q.tipe] || "Link Eksternal")}</span>
          <span class="quiz-intro-badge">🏷 ${esc(Q.topik || "Umum")}</span>
        </div>
        ${
          validLink
            ? `<a href="${esc(Q.link)}" target="_blank" rel="noopener" class="btn" style="width:100%;text-align:center">Buka Link Kuis ↗</a>`
            : `<div class="exp" style="color:var(--danger)">Link kuis belum diisi atau tidak diawali <b>https://</b>.</div>`
        }
      </div>`;
  } else if (st.step === "intro") {
    const durasiText = Q.durasi ? `${Q.durasi} menit` : "Tanpa batas waktu";
    bodyHtml = `
      <h3 style="font-size:20px;margin-bottom:6px">${esc(Q.judul || "Judul Kuis Belum Diisi")}</h3>
      <p class="sub" style="margin-bottom:14px">${esc(Q.deskripsi || "Mode pratinjau guru untuk menguji soal dan kunci jawaban.")}</p>
      <div class="quiz-intro-meta">
        <span class="quiz-intro-badge">📝 ${Q.soal.length} Soal</span>
        <span class="quiz-intro-badge">⏱ ${durasiText}</span>
        ${Q.acakSoal ? `<span class="quiz-intro-badge">🔀 Acak Soal</span>` : ""}
        ${Q.acakOpsi ? `<span class="quiz-intro-badge">🔀 Acak Opsi</span>` : ""}
      </div>
      ${
        st.warnings.length
          ? `<div style="background:#fef3c7;border:1px solid #fcd34d;color:#92400e;border-radius:10px;padding:12px 14px;font-size:13.5px;margin-bottom:18px">
              <b>Perhatian — ada soal belum lengkap:</b>
              <ul style="margin:6px 0 0;padding-left:18px">
                ${st.warnings.map((w) => `<li>${esc(w)}</li>`).join("")}
              </ul>
            </div>`
          : `<div style="background:#dcfce7;border:1px solid #86efac;color:#15803d;border-radius:10px;padding:10px 14px;font-size:13.5px;margin-bottom:18px">
              ✓ Semua soal, opsi, dan kunci jawaban sudah lengkap.
            </div>`
      }
      <div class="row" style="justify-content:flex-end;gap:10px">
        <button type="button" class="btn ghost" onclick="tutupPratinjauKuis()">Tutup</button>
        <button type="button" class="btn" onclick="mulaiPratinjauKuis()">Mulai Tes Pratinjau →</button>
      </div>`;
  } else if (st.step === "play") {
    const cur = st.items[st.idx];
    const pct = Math.round(((st.idx + 1) / st.items.length) * 100);
    const isAnswered = st.picked !== null;
    const isLast = st.idx + 1 === st.items.length;

    const optsHtml = cur.opts
      .map((opt, k) => {
        let cls = "opt";
        if (isAnswered) {
          if (opt.isCorrect) cls += " ok";
          else if (st.picked === k) cls += " bad";
        }
        return `<button type="button" class="${cls}" ${isAnswered ? "disabled" : ""} onclick="pilihOpsiPratinjau(${k})">
          <b>${String.fromCharCode(65 + k)}.</b> ${opt.text ? renderMathText(opt.text) : "(Opsi kosong)"}
        </button>`;
      })
      .join("");

    bodyHtml = `
      <div class="row" style="justify-content:space-between;margin-bottom:8px;font-size:13px;color:var(--text-muted);font-weight:600">
        <span>Soal ${st.idx + 1} dari ${st.items.length}${Q.acakSoal ? ` (Asli: #${cur.origNo})` : ""}</span>
        <span>Benar: ${st.benar}</span>
      </div>
      <div class="bar"><i style="width:${pct}%"></i></div>
      <div style="font-size:16px;font-weight:700;line-height:1.5;margin-bottom:14px;white-space:pre-line">${cur.q ? renderMathText(cur.q) : "(Pertanyaan masih kosong)"}</div>
      <div>${optsHtml}</div>
      ${
        isAnswered && !cur.hasKey
          ? `<div class="exp" style="background:#fef3c7;color:#92400e">⚠️ Soal #${cur.origNo} belum memiliki kunci jawaban.</div>`
          : ""
      }
      ${
        isAnswered && cur.e
          ? `<div class="exp"><b>Pembahasan:</b> ${renderMathText(cur.e)}</div>`
          : ""
      }
      <div class="row" style="justify-content:space-between;margin-top:20px">
        <button type="button" class="btn sm ghost" onclick="tutupPratinjauKuis();scrollToSoal(${cur.origNo - 1})">✎ Edit Soal #${cur.origNo}</button>
        ${
          isAnswered
            ? `<button type="button" class="btn" onclick="lanjutPratinjauKuis()">${isLast ? "Lihat Hasil →" : "Soal Berikutnya →"}</button>`
            : `<button type="button" class="btn sm ghost" onclick="lanjutPratinjauKuis()">Lewati →</button>`
        }
      </div>`;
  } else if (st.step === "done") {
    const total = st.items.length || 1;
    const skor = Math.round((st.benar / total) * 100);
    bodyHtml = `
      <div style="text-align:center;padding:8px 0">
        <div style="font-size:14px;font-weight:700;color:var(--text-muted);margin-bottom:4px">Hasil Pratinjau</div>
        <div class="score">${skor}</div>
        <p class="sub" style="margin:6px 0 22px">Benar <b>${st.benar}</b> dari <b>${st.items.length}</b> soal (tidak disimpan ke data)</p>
        <div class="row" style="justify-content:center;gap:10px">
          <button type="button" class="btn ghost" onclick="mulaiPratinjauKuis()">Ulangi Tes</button>
          <button type="button" class="btn" onclick="tutupPratinjauKuis()">Selesai</button>
        </div>
      </div>`;
  }

  return bodyHtml;
}

function renderQuizPreviewModal() {
  if (!previewQuizState || !Q) return "";
  return `
    <div id="qe_preview_modal" class="qe-modal-backdrop" onclick="if(event.target === this) tutupPratinjauKuis()">
      <div class="qe-modal-box" style="max-width:640px">
        <div class="qe-modal-header">
          <h3 class="qe-modal-title">Pratinjau Kuis</h3>
          <button type="button" class="qe-modal-close" onclick="tutupPratinjauKuis()" title="Tutup">✕</button>
        </div>
        <div id="qe_preview_body">${buildQuizPreviewBody()}</div>
      </div>
    </div>
  `;
}


/* ===================================================
   MODAL BAGIKAN KUIS (QR CODE & SALIN LINK)
=================================================== */
function bukaModalBagikanKuis(id) {
  if (!id) return;
  sync();
  shareQuizId = id;
  draw();
  setTimeout(() => renderShareQRCode(getQuizShareUrl(id)), 20);
}

function tutupModalBagikanKuis() {
  shareQuizId = null;
  const el = document.getElementById("qe_share_modal");
  if (el) el.remove();
  if (typeof AdminAutoSync !== "undefined") AdminAutoSync.flushPending();
}

function renderShareQRCode(url) {
  const box = document.getElementById("qe_share_qr");
  if (!box) return;
  box.innerHTML = "";
  if (typeof QRCode === "undefined") {
    box.innerHTML = `<div style="padding:20px;font-size:13px;color:var(--text-muted);text-align:center">QR Code gagal dimuat.<br>Silakan salin link di bawah.</div>`;
    return;
  }
  new QRCode(box, {
    text: url,
    width: 210,
    height: 210,
    colorDark: "#0f172a",
    colorLight: "#ffffff",
    correctLevel: QRCode.CorrectLevel.M,
  });
}

function downloadQuizQR() {
  const box = document.getElementById("qe_share_qr");
  if (!box) return;
  const srcCanvas = box.querySelector("canvas");
  const srcImg = box.querySelector("img");
  const source = srcCanvas || srcImg;
  if (!source) return toast("QR Code belum siap");

  const size = 210;
  const pad = 20;
  const out = document.createElement("canvas");
  out.width = size + pad * 2;
  out.height = size + pad * 2;
  const ctx = out.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, out.width, out.height);
  ctx.drawImage(source, pad, pad, size, size);

  const targetQuiz = (Q && Q.id === shareQuizId) ? Q : (D.quiz || []).find((x) => x.id === shareQuizId);
  const a = document.createElement("a");
  const slug = String((targetQuiz && targetQuiz.judul) || "kuis")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40) || "kuis";
  a.download = `qr-${slug}.png`;
  a.href = out.toDataURL("image/png");
  a.click();
  toast("QR Code diunduh");
}

function renderQuizShareModal() {
  const targetQuiz = (Q && Q.id === shareQuizId) ? Q : (D.quiz || []).find((x) => x.id === shareQuizId);
  if (!shareQuizId || !targetQuiz) return "";
  const url = getQuizShareUrl(shareQuizId);
  const safeId = esc(shareQuizId).replace(/'/g, "\'");
  const modalTitle = targetQuiz.examMode ? "Bagikan Ujian" : "Bagikan Kuis";
  return `
    <div id="qe_share_modal" class="qe-modal-backdrop" onclick="if(event.target === this) tutupModalBagikanKuis()">
      <div class="qe-modal-box" style="max-width:440px">
        <div class="qe-modal-header">
          <h3 class="qe-modal-title">${modalTitle}</h3>
          <button type="button" class="qe-modal-close" onclick="tutupModalBagikanKuis()" title="Tutup">✕</button>
        </div>
        <div style="text-align:center">
          <div style="font-size:14px;font-weight:700;color:var(--text);margin-bottom:14px">${esc(targetQuiz.judul || "Kuis Tanpa Judul")}</div>
          <div style="display:inline-flex;padding:16px;background:#ffffff;border:1.5px solid var(--border);border-radius:16px;box-shadow:var(--shadow-card);margin-bottom:12px">
            <div id="qe_share_qr" style="width:210px;height:210px;display:flex;align-items:center;justify-content:center"></div>
          </div>
          <div style="margin-bottom:18px">
            <button type="button" class="btn sm ghost" onclick="downloadQuizQR()">📥 Unduh QR (.png)</button>
          </div>
        </div>
        <div style="border-top:1px solid var(--border);padding-top:14px">
          <label style="margin:0 0 6px;font-size:13px;color:var(--text-muted)">Atau bagikan lewat link:</label>
          <div style="display:flex;gap:8px;align-items:center">
            <input type="text" id="qe_share_url" value="${esc(url)}" readonly onclick="this.select()" style="flex:1;font-size:13px;padding:9px 11px;background:var(--bg)">
            <button type="button" class="btn sm" style="white-space:nowrap;padding:9px 14px" onclick="copyQuizLink('${safeId}')">Salin Link</button>
          </div>
        </div>
      </div>
    </div>
  `;
}

function setKunciJawaban(soalIdx, kunciIdx) {
  sync();
  if (Q.soal[soalIdx]) {
    Q.soal[soalIdx].a = kunciIdx;
  }
  draw();
}

async function handleQuizGambarUpload(input) {
  const file = input.files && input.files[0];
  if (!file) return;
  const label = input.closest("label");
  const lblSpan = document.getElementById("quiz_lbl_unggah_sampul");
  if (label) {
    label.style.pointerEvents = "none";
    label.style.opacity = "0.7";
  }
  if (lblSpan) lblSpan.textContent = "⏳ Mengunggah...";
  try {
    const url = await CLOUDINARY_MEDIA.uploadImage(file, { folder: "fahsika/quiz", width: 1000 });
    const inp = document.getElementById("quiz_gambar_sampul");
    if (inp) {
      inp.value = url;
      if (Q) Q.gambar = url;
      refreshQuizSampulUI();
      if (typeof toast === "function") toast("Sampul berhasil diunggah");
    }
  } catch (err) {
    const msg = (err && err.message) || "Gagal mengunggah gambar.";
    if (typeof toast === "function") toast(msg);
    alert(msg);
  } finally {
    input.value = "";
    if (label) {
      label.style.pointerEvents = "";
      label.style.opacity = "";
    }
    if (lblSpan) lblSpan.textContent = "📁 Unggah";
  }
}

function refreshQuizSampulUI() {
  const inp = document.getElementById("quiz_gambar_sampul");
  const chip = document.getElementById("quiz_sampul_chip");
  const chipImg = document.getElementById("quiz_sampul_chip_img");
  const btnDel = document.getElementById("quiz_btn_hapus_sampul");
  if (!inp) return;
  const val = (inp.value || "").trim();
  const isData = val.startsWith("data:");
  if (chip) chip.style.display = isData ? "inline-flex" : "none";
  if (chipImg && isData) chipImg.src = val;
  inp.style.display = isData ? "none" : "block";
  if (btnDel) btnDel.style.display = val ? "inline-flex" : "none";
  if (Q) Q.gambar = val;
  refreshQuizMetaSummary();
}

function toggleQuizMeta() {
  const body = document.getElementById("quiz_meta_body");
  const caret = document.getElementById("quiz_meta_caret");
  if (!body) return;
  const isHidden = body.style.display === "none";
  body.style.display = isHidden ? "block" : "none";
  if (caret) caret.textContent = isHidden ? "Tutup ▴" : "Atur ▾";
}

function refreshQuizMetaSummary() {
  const el = document.getElementById("quiz_meta_chips");
  if (!el) return;
  const hasDesc = Boolean((document.getElementById("desc")?.value || "").trim());
  const hasSampul = Boolean((document.getElementById("quiz_gambar_sampul")?.value || "").trim());
  const chips = [hasDesc ? "Ada deskripsi" : "Tanpa deskripsi"];
  if (hasSampul) chips.push("Sampul ✓");
  el.innerHTML = chips
    .map((c) => `<span style="display:inline-flex;align-items:center;padding:3px 9px;border-radius:999px;background:var(--surface);border:1px solid var(--border);font-size:12px;font-weight:600;color:var(--text)">${esc(c)}</span>`)
    .join("");
}

function hapusQuizGambarSampul() {
  const inp = document.getElementById("quiz_gambar_sampul");
  const fileInp = document.getElementById("quiz_file_sampul");
  if (inp) inp.value = "";
  if (fileInp) fileInp.value = "";
  if (Q) Q.gambar = "";
  refreshQuizSampulUI();
}

function sync() {
  if (!Q) return;
  if ($("#j")) Q.judul = $("#j").value;
  if ($("#topik")) Q.topik = $("#topik").value;
  if ($("#kelas_quiz")) Q.kelas = normalizeKelasLevel($("#kelas_quiz").value);
  if ($("#quiz_published")) Q.published = $("#quiz_published").checked;
  if ($("#desc")) Q.deskripsi = $("#desc").value;
  if ($("#quiz_gambar_sampul")) Q.gambar = $("#quiz_gambar_sampul").value.trim();
  if ($("#set_tipe")) Q.tipe = $("#set_tipe").value;
  if ($("#set_link")) Q.link = $("#set_link").value;
  if ($("#set_durasi")) Q.durasi = +$("#set_durasi").value;
  if ($("#set_acak_soal")) Q.acakSoal = $("#set_acak_soal").checked;
  if ($("#set_acak_opsi")) Q.acakOpsi = $("#set_acak_opsi").checked;
  if ($("#set_tampilkan_hasil")) Q.tampilkanHasil = $("#set_tampilkan_hasil").checked;
  if ($("#set_exam_mode")) {
    Q.examMode = $("#set_exam_mode").checked;
    Q.linkOnly = Q.examMode;
  }

  document.querySelectorAll("[data-n]").forEach((e) => {
    const s = Q.soal[+e.dataset.n];
    if (!s) return;
    const f = e.dataset.f;
    if (f[0] === "o") {
      const idx = +f.slice(1);
      if (idx < s.o.length) s.o[idx] = e.value;
    } else if (f === "a") {
      s.a = +e.value;
    } else {
      s[f] = e.value;
    }
  });
}

function batalEditKuis() {
  if (typeof confirmLeaveUnsaved === "function" && !confirmLeaveUnsaved()) return;
  if (typeof isDirty !== "undefined") isDirty = false;
  Q = null;
  edit = null;
  showQuizSettings = false;
  previewQuizState = null;
  draw();
}

function toggleQuizPublish(id) {
  const q = (D.quiz || []).find((x) => x.id === id);
  if (!q) return;
  q.published = q.published === false;
  save();
  draw();
  toast(q.examMode ? (q.published ? "Akses ujian dibuka" : "Akses ujian ditutup") : (q.published ? "Kuis ditampilkan" : "Kuis disembunyikan"));
}

function sQ(publishState) {
  sync();
  if (!Q.judul.trim()) return toast("Judul kuis wajib diisi");
  if (Q.tipe !== "native" && !/^https?:\/\//.test(Q.link))
    return toast("Link kuis eksternal harus diawali https://");
  if (
    Q.tipe === "native" &&
    (!Q.soal.length ||
      Q.soal.some((s) => !s.q.trim() || s.o.some((o) => !o.trim())))
  )
    return toast("Lengkapi semua teks pertanyaan dan pilihan jawaban");

  if (
    Q.tipe === "native" &&
    Q.soal.some((s) => typeof s.a !== "number" || s.a < 0 || s.a >= s.o.length)
  ) {
    const idxTanpaKunci = Q.soal.findIndex(
      (s) => typeof s.a !== "number" || s.a < 0 || s.a >= s.o.length,
    );
    return toast(`Tandai kunci jawaban benar untuk Soal ${idxTanpaKunci + 1}`);
  }

  const existing = (D.quiz || []).find((x) => x.id === Q.id);
  const now = Date.now();
  const o = { ...Q, id: Q.id || Store.uid("q") };
  delete o._for;
  o.topik = Q.topik || "Umum";
  o.durasi = Q.durasi !== undefined ? Q.durasi : 20;
  o.acakSoal = !!Q.acakSoal;
  o.acakOpsi = !!Q.acakOpsi;
  o.tampilkanHasil = Q.tampilkanHasil !== undefined ? Q.tampilkanHasil : true;
  o.createdAt = Q.createdAt || existing?.createdAt || now;
  o.updatedAt = now;
  o.examMode = tab === "ujian";
  o.linkOnly = o.examMode;
  if (o.tipe !== "native") { o.soal = []; o.examMode = false; o.linkOnly = false; }

  up(D.quiz, o);
  Q = null;
  edit = null;
  showQuizSettings = false;
  previewQuizState = null;
  save();
  draw();
  toast(o.examMode ? "Ujian berhasil disimpan!" : "Kuis berhasil disimpan!");
}

/* ===================================================
   MODUL REKAP NILAI KUIS (TAB NILAI DI PANEL GURU)
=================================================== */
let nilaiRows = [];
let nilaiLoading = false;
let nilaiLoaded = false;
let curNilaiQuizId = null;
let filterNilaiKelas = "Semua";
let filterNilaiJenis = "all"; // "all" | "quiz" | "ujian"
let nilaiViewMode = "best"; // "best" | "all"
let nilaiSort = "recent";   // "recent" | "score" | "name"
let nilaiSearch = "";
let nilaiFocusStudent = null;

function fmtWaktuNilai(ts) {
  if (!ts) return "-";
  try {
    const d = new Date(Number(ts));
    if (isNaN(d.getTime())) return "-";
    return d.toLocaleString("id-ID", {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch (e) {
    return "-";
  }
}

function openNilaiQuiz(qid) {
  if (typeof isEditingForm === "function" && isEditingForm() && typeof confirmLeaveUnsaved === "function" && !confirmLeaveUnsaved()) {
    return;
  }
  if (typeof isDirty !== "undefined") isDirty = false;
  edit = null;
  Q = null;
  showQuizSettings = false;
  previewQuizState = null;
  shareQuizId = null;

  const targetQuiz = (D.quiz || []).find((x) => x.id === qid);
  if (targetQuiz) {
    tab = targetQuiz.examMode ? "ujian" : "quiz";
  }
  curNilaiQuizId = qid;
  filterNilaiKelas = "Semua";
  nilaiSearch = "";
  nilaiFocusStudent = null;
  nilaiViewMode = "best";
  if (!nilaiLoaded && !nilaiLoading) {
    setTimeout(() => loadNilai(false), 0);
  }
  draw();
}

async function hapusSemuaNilaiSiswa(quizId, kelas, nama, attempts) {
  const klsLabel = /^kelas\b/i.test(kelas) ? kelas : `Kelas ${kelas}`;
  if (!confirm(`Hapus semua ${attempts} percobaan nilai milik "${nama}" (${klsLabel}) pada kuis ini?`)) return;
  const norm = (v) => String(v || "").trim().toLowerCase();
  nilaiRows = (nilaiRows || []).filter(
    (x) => !(x.quiz_id === quizId && norm(x.kelas) === norm(kelas) && norm(x.nama) === norm(nama)),
  );
  draw();
  if (typeof NilaiDB !== "undefined" && typeof NilaiDB.removeByStudent === "function") {
    await NilaiDB.removeByStudent(quizId, kelas, nama);
  }
  toast(`Semua nilai ${nama} dihapus`);
}

function lihatPercobaanSiswa(nama) {
  nilaiFocusStudent = nama || null;
  nilaiViewMode = "all";
  nilaiSearch = nama || "";
  draw();
}

function tutupPercobaanSiswa() {
  nilaiFocusStudent = null;
  nilaiViewMode = "best";
  nilaiSearch = "";
  draw();
}

function onNilaiTableSearch(val) {
  nilaiSearch = val || "";
  const q = nilaiSearch.toLowerCase().trim();
  const tbody = document.getElementById("nilai_tbody");
  if (!tbody) return;
  let visible = 0;
  tbody.querySelectorAll("tr[data-search]").forEach((tr) => {
    const match = !q || tr.dataset.search.includes(q);
    tr.style.display = match ? "" : "none";
    if (match) visible++;
  });
  const emptyRow = document.getElementById("nilai_search_empty");
  if (emptyRow) emptyRow.style.display = visible === 0 ? "" : "none";
}

async function loadNilai(force = false, silent = false) {
  if (nilaiLoading) return;
  if (nilaiLoaded && !force) return;
  nilaiLoading = true;
  if (!silent && (tab === "quiz" || tab === "ujian") && curNilaiQuizId && !edit) draw();
  try {
    nilaiRows = typeof NilaiDB !== "undefined" ? await NilaiDB.list() : [];
    nilaiLoaded = true;
  } finally {
    nilaiLoading = false;
    if (!silent && (((tab === "quiz" || tab === "ujian") && !edit) || tab === "dashboard")) draw();
  }
}

async function hapusNilai(id) {
  if (!confirm("Hapus catatan nilai ini?")) return;
  if (typeof NilaiDB !== "undefined") await NilaiDB.remove(id);
  nilaiRows = nilaiRows.filter((x) => x.id !== id);
  toast("Catatan nilai dihapus");
  draw();
}

function getProcessedNilai() {
  let rows = (nilaiRows || []).filter((r) => {
    if (curNilaiQuizId && r.quiz_id !== curNilaiQuizId) return false;
    if (filterNilaiKelas !== "Semua" && r.kelas !== filterNilaiKelas) return false;
    return true;
  });

  if (nilaiViewMode === "best") {
    const byStudent = new Map();
    rows.forEach((r) => {
      const key = `${String(r.kelas || "").trim().toLowerCase()}::${String(r.nama || "").trim().toLowerCase()}`;
      const cur = byStudent.get(key);
      if (!cur) {
        byStudent.set(key, { ...r, _attempts: 1 });
      } else {
        const attempts = cur._attempts + 1;
        const isBetter =
          r.skor > cur.skor ||
          (r.skor === cur.skor && (r.created_at || 0) > (cur.created_at || 0));
        byStudent.set(key, isBetter ? { ...r, _attempts: attempts } : { ...cur, _attempts: attempts });
      }
    });
    rows = [...byStudent.values()];
  } else {
    rows = rows.map((r) => ({ ...r, _attempts: 1 }));
  }

  if (nilaiSort === "score") {
    rows.sort((a, b) => b.skor - a.skor || String(a.nama).localeCompare(String(b.nama)));
  } else if (nilaiSort === "name") {
    rows.sort((a, b) => String(a.nama).localeCompare(String(b.nama)) || b.skor - a.skor);
  } else {
    rows.sort((a, b) => (b.created_at || 0) - (a.created_at || 0));
  }

  return rows;
}

function pNilai() {
  return pQuiz();
}

function renderNilaiQuizDetail(qid, parentLabel) {
  if (!nilaiLoaded && !nilaiLoading) {
    setTimeout(() => loadNilai(false), 0);
  }

  const quizMeta = new Map();
  [...(D.quiz || [])]
    .reverse()
    .filter((q) => q.tipe === "native")
    .forEach((q) => {
      quizMeta.set(q.id, { id: q.id, judul: q.judul || "Tanpa Judul", topik: q.topik || "Umum", examMode: !!q.examMode, gambar: q.gambar || "" });
    });
  (nilaiRows || []).forEach((r) => {
    if (r.quiz_id && !quizMeta.has(r.quiz_id)) {
      quizMeta.set(r.quiz_id, { id: r.quiz_id, judul: r.quiz_judul || r.quiz_id, topik: "Umum", examMode: false });
    }
  });

  /* Tabel Nilai per Kuis / Ujian */
  const curQuiz = quizMeta.get(qid) || { id: qid, judul: "Kuis" };
  const canEditQuiz = (D.quiz || []).some((q) => q.id === qid && q.tipe === "native");
  const safeCurQid = esc(qid).replace(/'/g, "\\'");
  const rootLabel = parentLabel || (curQuiz.examMode ? "Ujian" : "Quiz");
  const kelasSet = new Set(typeof getKelasList === "function" ? getKelasList() : []);
  (nilaiRows || [])
    .filter((r) => r.quiz_id === qid)
    .forEach((r) => { if (r.kelas) kelasSet.add(r.kelas); });

  const processed = getProcessedNilai();
  const qLower = nilaiSearch.toLowerCase().trim();
  const totalCount = processed.length;
  const rataSkor = totalCount ? Math.round(processed.reduce((a, b) => a + b.skor, 0) / totalCount) : 0;
  const maxSkor = totalCount ? Math.max(...processed.map((x) => x.skor)) : 0;
  const minSkor = totalCount ? Math.min(...processed.map((x) => x.skor)) : 0;

  const selStyle = "width:auto;padding:9px 12px;border-radius:10px;font-size:13.5px;font-weight:600;background:var(--surface);border:1.5px solid var(--border);cursor:pointer";
  const thStyle = "padding:11px 14px;text-align:left;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.03em;color:var(--text-muted);background:var(--bg);border-bottom:1.5px solid var(--border);white-space:nowrap";
  const tdStyle = "padding:11px 14px;font-size:14px;border-bottom:1px solid var(--border);vertical-align:middle";

  const rowsHtml = processed
    .map((r, idx) => {
      const klsLabel = /^kelas\b/i.test(r.kelas) ? r.kelas : `Kelas ${r.kelas}`;
      const skorBg = r.skor >= 75 ? "#dcfce7" : r.skor >= 50 ? "#fef3c7" : "#fee2e2";
      const skorColor = r.skor >= 75 ? "#15803d" : r.skor >= 50 ? "#92400e" : "#b91c1c";
      const searchStr = esc(`${r.nama} ${klsLabel}`).toLowerCase();
      const hiddenStyle = qLower && !searchStr.includes(qLower) ? "display:none" : "";
      const safeNama = esc(r.nama).replace(/'/g, "\\'");
      const safeKls = esc(r.kelas).replace(/'/g, "\\'");
      const safeQid = esc(r.quiz_id || curNilaiQuizId).replace(/'/g, "\\'");

      const aksiCell =
        nilaiViewMode === "best" && r._attempts > 1
          ? `<div style="display:inline-flex;align-items:center;gap:6px">
              <button type="button" class="btn sm ghost" style="padding:4px 10px;font-size:12px" onclick="lihatPercobaanSiswa('${safeNama}')" title="Lihat semua percobaan siswa ini">${r._attempts}x coba</button>
              <button type="button" class="crud-btn-icon del" style="width:32px;height:32px" onclick="hapusSemuaNilaiSiswa('${safeQid}','${safeKls}','${safeNama}',${r._attempts})" title="Hapus semua percobaan siswa ini">${ICON_TRASH}</button>
            </div>`
          : `<button type="button" class="crud-btn-icon del" style="width:32px;height:32px" onclick="hapusNilai('${r.id}')" title="Hapus catatan nilai">${ICON_TRASH}</button>`;

      return `
        <tr data-search="${searchStr}" style="${hiddenStyle}">
          <td style="${tdStyle};color:var(--text-muted);font-weight:600;width:44px">${idx + 1}</td>
          <td style="${tdStyle};font-weight:700;color:var(--text)">
            <div>${esc(r.nama)}</div>
            ${Number(r.tab_switches) > 0 ? `<div style="margin-top:2px;font-size:11.5px;font-weight:700;color:#b45309">⚠ ${Number(r.tab_switches)}× pindah tab</div>` : ""}
          </td>
          <td style="${tdStyle};color:var(--text-muted);white-space:nowrap">${esc(klsLabel)}</td>
          <td style="${tdStyle};text-align:center;color:var(--text-muted);white-space:nowrap">${r.benar}/${r.total}</td>
          <td style="${tdStyle};text-align:center">
            <span style="display:inline-block;min-width:40px;padding:3px 10px;border-radius:999px;font-weight:800;font-size:13px;background:${skorBg};color:${skorColor}">${r.skor}</span>
          </td>
          <td style="${tdStyle};color:var(--text-muted);font-size:13px;white-space:nowrap">${esc(fmtWaktuNilai(r.created_at))}</td>
          <td style="${tdStyle};text-align:right;white-space:nowrap">${aksiCell}</td>
        </tr>`;
    })
    .join("");

  return `
    ${renderBreadcrumb(
      nilaiFocusStudent
        ? [
            { label: rootLabel, onClick: "curNilaiQuizId=null;filterNilaiKelas='Semua';nilaiSearch='';nilaiFocusStudent=null;nilaiViewMode='best';draw()" },
            { label: curQuiz.judul, onClick: "tutupPercobaanSiswa()" },
            { label: `Percobaan: ${nilaiFocusStudent}` },
          ]
        : [
            { label: rootLabel, onClick: "curNilaiQuizId=null;filterNilaiKelas='Semua';nilaiSearch='';nilaiFocusStudent=null;draw()" },
            { label: `${curQuiz.judul} (Nilai)` },
          ],
    )}
    ${
      nilaiFocusStudent
        ? `<div class="panel" style="padding:12px 16px;margin-bottom:14px;display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap">
            <span style="font-size:13.5px;color:var(--text-muted)">Menampilkan semua percobaan milik <b style="color:var(--text)">${esc(nilaiFocusStudent)}</b></span>
            <button type="button" class="btn sm ghost" onclick="tutupPercobaanSiswa()">← Kembali ke Ringkasan</button>
          </div>`
        : ""
    }
    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:14px;flex-wrap:wrap;margin-bottom:16px">
      <div style="min-width:0;flex:1">
        <h2 style="margin:0 0 4px;font-size:20px;line-height:1.3;color:var(--text)">${esc(curQuiz.judul)}</h2>
        <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;font-size:13px;color:var(--text-muted)">
          ${
            totalCount
              ? `<span>${nilaiViewMode === "best" ? "Jumlah Siswa" : "Total Percobaan"}: <b style="color:var(--text)">${totalCount}</b></span>
                 <span>·</span>
                 <span>Rata-rata: <b style="color:var(--primary)">${rataSkor}</b></span>
                 <span>·</span>
                 <span>Tertinggi: <b style="color:var(--success)">${maxSkor}</b></span>
                 <span>·</span>
                 <span>Terendah: <b style="color:var(--danger)">${minSkor}</b></span>`
              : `<span>Belum ada nilai masuk</span>`
          }
        </div>
      </div>
      <div class="row" style="gap:8px;flex-shrink:0">
        <button type="button" class="btn sm ghost" style="width:38px;height:38px;padding:0;display:inline-flex;align-items:center;justify-content:center;border-radius:10px" onclick="loadNilai(true)" title="Muat ulang data nilai">${nilaiLoading ? "⏳" : "↻"}</button>
        ${canEditQuiz ? `<button type="button" class="btn sm ghost" style="height:38px;padding:0 14px;font-size:13.5px;border-radius:10px" onclick="curNilaiQuizId=null;edit='${safeCurQid}';draw()">✏️ Edit Soal</button>` : ""}
        <button type="button" class="crud-btn-add" style="height:38px;padding:0 16px;font-size:13.5px;border-radius:10px" onclick="expExcelNilai()">📥 Unduh Excel</button>
      </div>
    </div>

    <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px">
      <div style="display:flex;align-items:center;gap:8px;flex:1;flex-wrap:wrap;min-width:220px">
        <div class="crud-search-wrap" style="min-width:200px;max-width:280px;flex:1">
          ${ICON_SEARCH}
          <input type="text" class="crud-search-input" value="${esc(nilaiSearch)}" placeholder="Cari nama siswa..." oninput="onNilaiTableSearch(this.value)" />
        </div>
        <select onchange="filterNilaiKelas=this.value;draw()" style="${selStyle}">
          <option value="Semua" ${filterNilaiKelas === "Semua" ? "selected" : ""}>Semua Kelas</option>
          ${[...kelasSet].map((k) => `<option value="${esc(k)}" ${filterNilaiKelas === k ? "selected" : ""}>${esc(/^kelas\b/i.test(k) ? k : "Kelas " + k)}</option>`).join("")}
        </select>
      </div>
      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
        <select onchange="nilaiViewMode=this.value;draw()" style="${selStyle}">
          <option value="best" ${nilaiViewMode === "best" ? "selected" : ""}>Nilai Tertinggi</option>
          <option value="all" ${nilaiViewMode === "all" ? "selected" : ""}>Semua Percobaan</option>
        </select>
        <select onchange="nilaiSort=this.value;draw()" style="${selStyle}">
          <option value="recent" ${nilaiSort === "recent" ? "selected" : ""}>Terbaru</option>
          <option value="score" ${nilaiSort === "score" ? "selected" : ""}>Skor Tertinggi</option>
          <option value="name" ${nilaiSort === "name" ? "selected" : ""}>Nama A–Z</option>
        </select>
      </div>
    </div>

    ${
      !nilaiLoaded
        ? `<div class="panel" style="display:flex;flex-direction:column;gap:8px">${typeof renderAdminSkeletonRows === "function" ? renderAdminSkeletonRows(5) : ""}</div>`
        : totalCount
        ? `<div class="panel" style="padding:0;overflow:hidden">
            <div style="overflow-x:auto">
              <table style="width:100%;border-collapse:collapse">
                <thead>
                  <tr>
                    <th style="${thStyle}">No</th>
                    <th style="${thStyle}">Nama Siswa</th>
                    <th style="${thStyle}">Kelas</th>
                    <th style="${thStyle};text-align:center">Benar</th>
                    <th style="${thStyle};text-align:center">Skor</th>
                    <th style="${thStyle}">Waktu</th>
                    <th style="${thStyle};text-align:right">Aksi</th>
                  </tr>
                </thead>
                <tbody id="nilai_tbody">
                  ${rowsHtml}
                  <tr id="nilai_search_empty" style="display:none">
                    <td colspan="7" style="padding:28px;text-align:center;color:var(--text-soft)">Tidak ada nama siswa yang cocok.</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>`
        : `<div class="crud-empty">Belum ada siswa yang menyelesaikan kuis ini${filterNilaiKelas !== "Semua" ? ` di ${esc(/^kelas\b/i.test(filterNilaiKelas) ? filterNilaiKelas : "Kelas " + filterNilaiKelas)}` : ""}.</div>`
    }
  `;
}

function expExcelNilai() {
  const rows = getProcessedNilai();
  if (!rows.length) return toast("Belum ada data nilai untuk diunduh");
  const rata = Math.round(rows.reduce((a, b) => a + b.skor, 0) / rows.length);
  const quizJudul = rows[0].quiz_judul || "Kuis";
  const isBest = nilaiViewMode === "best";
  const colCount = isBest ? 7 : 6;

  const html = `
    <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
    <head>
      <meta charset="utf-8">
      <!--[if gte mso 9]><xml><x:ExcelWorkbook><x:ExcelWorksheets><x:ExcelWorksheet><x:Name>Rekap Nilai</x:Name><x:WorksheetOptions><x:DisplayGridlines/></x:WorksheetOptions></x:ExcelWorksheet></x:ExcelWorksheets></x:ExcelWorkbook></xml><![endif]-->
      <style>
        table { border-collapse: collapse; font-family: Calibri, Arial, sans-serif; }
        th, td { border: 1px solid #cbd5e1; padding: 7px 12px; font-size: 11pt; vertical-align: middle; }
        th { background-color: #0891b2; color: #ffffff; font-weight: bold; text-align: center; }
        .title { border: none; font-size: 14pt; font-weight: bold; color: #083344; padding: 8px 4px 10px; }
        .spacer { border: none; height: 10px; padding: 0; }
        .meta { background-color: #f1f5f9; font-weight: bold; }
        .center { text-align: center; }
        .ok { background-color: #dcfce7; color: #15803d; font-weight: bold; text-align: center; }
        .mid { background-color: #fef3c7; color: #92400e; font-weight: bold; text-align: center; }
        .low { background-color: #fee2e2; color: #b91c1c; font-weight: bold; text-align: center; }
      </style>
    </head>
    <body>
      <table>
        <colgroup>
          <col style="width:45px"><col style="width:230px"><col style="width:110px">
          <col style="width:90px"><col style="width:75px">${isBest ? `<col style="width:95px">` : ""}<col style="width:165px">
        </colgroup>
        <tr><td colspan="${colCount}" class="title">REKAPITULASI NILAI - ${esc(quizJudul.toUpperCase())}</td></tr>
        <tr><td colspan="2" class="meta">Mode Rekap</td><td colspan="${colCount - 2}">${isBest ? "Nilai Tertinggi per Siswa" : "Semua Percobaan"}</td></tr>
        <tr><td colspan="2" class="meta">Jumlah Data</td><td colspan="${colCount - 2}">${rows.length} ${isBest ? "siswa" : "percobaan"}</td></tr>
        <tr><td colspan="2" class="meta">Rata-rata Nilai</td><td colspan="${colCount - 2}">${rata}</td></tr>
        <tr><td colspan="${colCount}" class="spacer"></td></tr>
        <tr>
          <th>No</th><th>Nama Siswa</th><th>Kelas</th><th>Benar</th><th>Skor</th>${isBest ? "<th>Percobaan</th>" : ""}<th>Waktu</th>
        </tr>
        ${rows
          .map((r, idx) => {
            const cls = r.skor >= 75 ? "ok" : r.skor >= 50 ? "mid" : "low";
            const klsLabel = /^kelas\b/i.test(r.kelas) ? r.kelas : `Kelas ${r.kelas}`;
            return `<tr>
              <td class="center">${idx + 1}</td>
              <td>${esc(r.nama)}</td>
              <td class="center">${esc(klsLabel)}</td>
              <td class="center">${r.benar} / ${r.total}</td>
              <td class="${cls}">${r.skor}</td>
              ${isBest ? `<td class="center">${r._attempts}x</td>` : ""}
              <td class="center">${esc(fmtWaktuNilai(r.created_at))}</td>
            </tr>`;
          })
          .join("")}
      </table>
    </body>
    </html>
  `;

  const blob = new Blob(["\uFEFF" + html], { type: "application/vnd.ms-excel;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  const cleanTitle = quizJudul.replace(/[^a-zA-Z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 40) || "Kuis";
  a.download = `Rekap_Nilai_${cleanTitle}_${new Date().toISOString().slice(0, 10)}.xls`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}