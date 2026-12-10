function formatMateriTimestampLabel(m) {
  if (!m) return "";
  const parseTs = (v) => {
    if (!v) return 0;
    const n = Number(v);
    if (Number.isFinite(n) && n > 0) return n < 1e12 ? n * 1000 : n;
    const t = Date.parse(v);
    return Number.isFinite(t) ? t : 0;
  };
  const created = parseTs(m.createdAt);
  const updated = parseTs(m.updatedAt);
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

/* Modul Materi Pembelajaran dengan Quill.js Rich Text Editor */
let quillMateri = null;
let filterTopikMateri = "Semua";
let filterKelasMateri = "semua";

function updateLivePreview() {
  const judulInput = document.getElementById("j");
  const prevJudul = document.getElementById("prev_judul");
  const prevWaktu = document.getElementById("prev_waktu");
  const prevCover = document.getElementById("prev_cover");
  const prevBody = document.getElementById("prev_body");
  if (!prevJudul || !prevBody) return;

  const judul = (judulInput?.value || "").trim() || "Judul Materi Belum Diisi";
  prevJudul.textContent = judul;

  if (prevCover) {
    const coverUrl = (document.getElementById("gambar_sampul")?.value || "").trim();
    prevCover.innerHTML = coverUrl
      ? `<img src="${esc(coverUrl)}" alt="${esc(judul)}" style="width:100%;max-height:220px;object-fit:cover;border-radius:10px;margin:0 0 14px;display:block">`
      : "";
  }

  let html = "";
  if (quillMateri) {
    html = quillMateri.root.innerHTML;
  }
  const textOnly = (new DOMParser().parseFromString(html || "", "text/html").body.textContent || "").trim();
  if (prevWaktu) {
    prevWaktu.textContent = `⏱ ${hitungWaktuBaca(html)}`;
  }

  const hasMedia = quillMateri?.root.querySelector("img, iframe, .ql-formula");
  if (!textOnly && !hasMedia) {
    prevBody.innerHTML = '<p style="color:#94a3b8;font-style:italic">Mulai mengetik di editor sebelah kiri untuk melihat tampilan langsung...</p>';
  } else {
    prevBody.innerHTML = fmt(html);
  }

  const prevQuiz = document.getElementById("prev_quiz");
  if (prevQuiz) {
    const qid = (document.getElementById("quiz_terkait")?.value || "").trim();
    const lq = qid ? (D.quiz || []).find((x) => x.id === qid) : null;
    if (lq) {
      const isNative = lq.tipe === "native";
      const info = isNative
        ? `${(lq.soal || []).length} soal · ${lq.durasi === 0 ? "Tanpa batas" : (lq.durasi || Math.max(1, Math.round((lq.soal || []).length * 1.5))) + " menit"}`
        : "Kuis Eksternal";
      prevQuiz.innerHTML = `
        <div style="margin-top:24px;padding:14px 16px;background:var(--bg);border:1px solid var(--border);border-radius:12px;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
          <div style="min-width:0">
            <div style="font-size:11.5px;font-weight:700;color:var(--primary);margin-bottom:2px">Uji Pemahaman</div>
            <div style="font-size:14.5px;font-weight:700;color:var(--text)">${esc(lq.judul)}</div>
            <div style="font-size:12px;color:var(--text-muted);margin-top:2px">${esc(info)}</div>
          </div>
          <span class="btn sm" style="pointer-events:none">${isNative ? "Kerjakan kuis →" : "Buka kuis ↗"}</span>
        </div>`;
    } else {
      prevQuiz.innerHTML = "";
    }
  }
}

async function handleGambarUpload(input) {
  const file = input.files && input.files[0];
  if (!file) return;
  const label = input.closest("label");
  const lblSpan = document.getElementById("lbl_unggah_sampul");
  if (label) {
    label.style.pointerEvents = "none";
    label.style.opacity = "0.7";
  }
  if (lblSpan) lblSpan.textContent = "⏳ Mengunggah...";
  try {
    const url = await CLOUDINARY_MEDIA.uploadImage(file, { folder: "fahsika/materi", width: 1000 });
    const inp = document.getElementById("gambar_sampul");
    if (inp) {
      inp.value = url;
      if (typeof refreshSampulUI === "function") refreshSampulUI();
      if (typeof updateLivePreview === "function") updateLivePreview();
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

function triggerMateriImageUpload() {
  if (!quillMateri) return;
  const picker = document.createElement("input");
  picker.type = "file";
  picker.accept = "image/*";
  picker.onchange = async () => {
    const file = picker.files && picker.files[0];
    if (!file) return;
    if (typeof toast === "function") toast("Mengunggah gambar ke Cloudinary...");
    try {
      const url = await CLOUDINARY_MEDIA.uploadImage(file, { folder: "fahsika/materi-isi", width: 1200 });
      const range = quillMateri.getSelection(true);
      const idx = range ? range.index : quillMateri.getLength();
      quillMateri.insertEmbed(idx, "image", url, "user");
      quillMateri.setSelection(idx + 1, 0, "silent");
      if (typeof updateLivePreview === "function") updateLivePreview();
      if (typeof toast === "function") toast("Gambar berhasil disisipkan");
    } catch (err) {
      const msg = (err && err.message) || "Gagal mengunggah gambar.";
      if (typeof toast === "function") toast(msg);
      alert(msg);
    }
  };
  picker.click();
}

function refreshSampulUI() {
  const inp = document.getElementById("gambar_sampul");
  const chip = document.getElementById("sampul_chip");
  const chipImg = document.getElementById("sampul_chip_img");
  const btnDel = document.getElementById("btn_hapus_sampul");
  if (!inp) return;
  const val = (inp.value || "").trim();
  const isData = val.startsWith("data:");
  if (chip) chip.style.display = isData ? "inline-flex" : "none";
  if (chipImg && isData) chipImg.src = val;
  inp.style.display = isData ? "none" : "block";
  if (btnDel) btnDel.style.display = val ? "inline-flex" : "none";
  refreshMateriMetaSummary();
}

function hapusGambarSampul() {
  const inp = document.getElementById("gambar_sampul");
  const f = document.getElementById("file_gambar_sampul");
  if (inp) inp.value = "";
  if (f) f.value = "";
  refreshSampulUI();
  updateLivePreview();
}

function toggleMateriSettings() {
  const body = document.getElementById("materi_meta_body");
  const caret = document.getElementById("materi_meta_caret");
  if (!body) return;
  const isHidden = body.style.display === "none";
  body.style.display = isHidden ? "block" : "none";
  if (caret) caret.textContent = isHidden ? "Tutup ▴" : "Atur ▾";
}

function refreshMateriMetaSummary() {
  const el = document.getElementById("materi_meta_chips");
  if (!el) return;
  const quizSel = document.getElementById("quiz_terkait");
  const sampulInp = document.getElementById("gambar_sampul");

  const quizVal = (quizSel?.value || "").trim();
  const quizText = quizVal ? (quizSel?.options[quizSel.selectedIndex]?.text || "Ada Kuis") : "Tanpa Kuis";
  const hasSampul = Boolean((sampulInp?.value || "").trim());

  const chips = [quizText];
  if (hasSampul) chips.push("Sampul ✓");

  el.innerHTML = chips
    .map((c) => `<span style="display:inline-flex;align-items:center;padding:3px 9px;border-radius:999px;background:var(--surface);border:1px solid var(--border);font-size:12px;font-weight:600;color:var(--text)">${esc(c)}</span>`)
    .join("");
}

function getTopikVisual(topik) {
  const raw = String(topik || "").toLowerCase().trim();
  let key = typeof normalizeTopik === "function" ? normalizeTopik(raw) : "umum";
  if (key === "umum" && raw.includes("energi")) key = "energi";
  const map = {
    pengukuran: {
      bg: "#e4f1ff",
      color: "#0284c7",
      svg: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M21.3 15.3a2.4 2.4 0 0 1 0 3.4l-2.6 2.6a2.4 2.4 0 0 1-3.4 0L2.7 8.7a2.41 2.41 0 0 1 0-3.4l2.6-2.6a2.41 2.41 0 0 1 3.4 0Z"/><path d="m14.5 12.5 2-2"/><path d="m11.5 9.5 2-2"/><path d="m8.5 6.5 2-2"/><path d="m17.5 15.5 2-2"/></svg>`,
    },
    energi: {
      bg: "#e1f6ea",
      color: "#16a34a",
      svg: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>`,
    },
    pemanasan: {
      bg: "#fff1e1",
      color: "#ea580c",
      svg: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4v10.54a4 4 0 1 1-4 0V4a2 2 0 0 1 4 0Z"/><path d="M12 14v-4"/></svg>`,
    },
    umum: {
      bg: "var(--primary-soft)",
      color: "var(--primary)",
      svg: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="1.5" fill="currentColor"/><ellipse cx="12" cy="12" rx="9" ry="3.8" transform="rotate(30 12 12)"/><ellipse cx="12" cy="12" rx="9" ry="3.8" transform="rotate(-30 12 12)"/><ellipse cx="12" cy="12" rx="9" ry="3.8" transform="rotate(90 12 12)"/></svg>`,
    },
  };
  return map[key] || map.umum;
}

function pMateri() {
  if (!edit) {
    quillMateri = null;
    const allList = [...(D.materi || [])].reverse();
    const list = allList.filter(
      (x) =>
        (filterTopikMateri === "Semua" || normalizeTopik(x.topik) === filterTopikMateri) &&
        (filterKelasMateri === "semua" || normalizeKelasLevel(x.kelas) === filterKelasMateri),
    );
    const renderMateriCard = (x) => {
      const topikKey = normalizeTopik(x.topik);
      const topikLabel = TOPIK_MAP[topikKey] || "Umum";
      const vis = getTopikVisual(topikKey);
      const isPub = x.published !== false;
      const timeLabel = formatMateriTimestampLabel(x);
      const hasQuiz = !!(x.quizId && (D.quiz || []).some((q) => q.id === x.quizId));
      const kelasPart = normalizeKelasLevel(x.kelas) !== "semua" ? formatKelasLevelLabel(x.kelas) : "";
      const metaRow2 = [timeLabel, hasQuiz ? "Ada kuis" : ""].filter(Boolean).join(" · ");
      const thumb = x.gambar
        ? `<img src="${esc(x.gambar)}" alt="" style="width:100%;height:100%;object-fit:cover;display:block">`
        : vis.svg;
      return `
      <div class="crud-card has-thumb" style="cursor:pointer;${isPub ? "" : "border-style:dashed;background:var(--bg)"}" onclick="edit='${x.id}';draw()">
        <div class="crud-thumb" style="background:${vis.bg};color:${vis.color};${isPub ? "" : "opacity:0.85"}" title="${esc(topikLabel)}">${thumb}</div>
        <div class="crud-card-main">
          <div class="crud-card-left" style="min-width:0">
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
              <h3 class="crud-card-title" style="margin:0">${esc(x.judul || "Tanpa Judul")}</h3>
              ${isPub ? "" : `<span style="padding:1px 7px;border-radius:999px;font-size:10.5px;font-weight:700;background:#fffbeb;color:#b45309;border:1px solid #fde68a;white-space:nowrap">Disembunyikan</span>`}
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
                <button type="button" class="crud-menu-item" onclick="closeCrudMenus();toggleMateriPublish('${x.id}')">${isPub ? "🙈 Sembunyikan" : "👁️ Tampilkan"}</button>
                <button type="button" class="crud-menu-item" onclick="closeCrudMenus();copyMateriLink('${x.id}')">🔗 Bagikan Link</button>
                <button type="button" class="crud-menu-item" onclick="closeCrudMenus();edit='${x.id}';draw()">✏️ Ubah</button>
                <button type="button" class="crud-menu-item danger" onclick="closeCrudMenus();del('materi','${x.id}')">🗑️ Hapus</button>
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
      itemsParts.push(pubList.map(renderMateriCard).join(""));
    }
    if (hiddenList.length) {
      itemsParts.push(
        `<div style="grid-column:1/-1;display:flex;align-items:center;gap:8px;margin-top:${pubList.length ? "10px" : "0"};padding:2px 2px 0;font-size:12px;font-weight:700;color:var(--text-muted);letter-spacing:0.02em">Disembunyikan (${hiddenList.length})</div>`
      );
      itemsParts.push(hiddenList.map(renderMateriCard).join(""));
    }
    const items = itemsParts.join("");

    return `
      ${filterTopikMateri === "Semua"
        ? renderBreadcrumb([{ label: "Materi" }])
        : renderBreadcrumb([
            { label: "Materi", onClick: "filterTopikMateri='Semua';draw()" },
            { label: TOPIK_MAP[filterTopikMateri] || filterTopikMateri }
          ])
      }
      <div class="crud-header has-mobile-filter">
        <div class="crud-header-main" style="display:flex;align-items:center;gap:12px;flex:1;flex-wrap:wrap">
          <div class="crud-search-wrap">
            ${ICON_SEARCH}
            <input type="text" class="crud-search-input" placeholder="Cari materi fisika..." oninput="onCrudSearch(this.value)" />
          </div>
          <button type="button" class="admin-filter-btn${filterTopikMateri !== "Semua" || filterKelasMateri !== "semua" ? " is-active" : ""}" onclick="toggleAdminFilterTray(this)" title="Filter topik &amp; kelas" aria-label="Filter">${ICON_FILTER}</button>
          <div class="admin-filter-group">
            <select onchange="filterTopikMateri=this.value;draw()" style="width:auto;padding:10px 14px;border-radius:12px;font-size:13.5px;font-weight:600;background:#fff;border:1.5px solid #e2e8f0;cursor:pointer">
              <option value="Semua" ${filterTopikMateri === "Semua" ? "selected" : ""}>Semua Topik</option>
              ${TOPIK_LIST.map((t) => `<option value="${esc(t.id)}" ${filterTopikMateri === t.id ? "selected" : ""}>${esc(t.label)}</option>`).join("")}
            </select>
            <select onchange="filterKelasMateri=this.value;draw()" style="width:auto;padding:10px 14px;border-radius:12px;font-size:13.5px;font-weight:600;background:#fff;border:1.5px solid #e2e8f0;cursor:pointer">
              ${KELAS_LEVEL_LIST.map((k) => `<option value="${esc(k.id)}" ${filterKelasMateri === k.id ? "selected" : ""}>${esc(k.label)}</option>`).join("")}
            </select>
          </div>
        </div>
        <button class="crud-btn-add" onclick="edit='new';draw()">${ICON_PLUS} Tambah</button>
      </div>
      <div class="crud-card-list">
        ${items || `<div class="crud-empty">Belum ada materi ${filterTopikMateri !== "Semua" ? `pada topik <b>${esc(TOPIK_MAP[filterTopikMateri] || filterTopikMateri)}</b>` : ""}. Klik tombol <b>+ Tambah</b> untuk membuat baru.</div>`}
      </div>
    `;
  }

  const m = edit === "new"
    ? { judul: "", topik: filterTopikMateri !== "Semua" ? filterTopikMateri : "umum", kelas: filterKelasMateri !== "semua" ? filterKelasMateri : "semua", gambar: "", quizId: "", isi: "" }
    : (D.materi.find((x) => x.id === edit) || {
        judul: "",
        topik: "umum",
        gambar: "",
        quizId: "",
        isi: "",
      });

  const quizOpts = (D.quiz || [])
    .map((q) => {
      const tag = q.tipe === "native" ? `${(q.soal || []).length} soal` : "Eksternal";
      return `<option value="${esc(q.id)}" ${m.quizId === q.id ? "selected" : ""}>${esc(q.judul || "Tanpa Judul")} (${tag})</option>`;
    })
    .join("");

  const curTopik = normalizeTopik(m.topik);
  const curKelas = normalizeKelasLevel(m.kelas);

  const crumbs = [
    { label: "Materi", onClick: "edit=null;quillMateri=null;draw()" },
  ];
  if (filterTopikMateri !== "Semua") {
    crumbs.push({
      label: TOPIK_MAP[filterTopikMateri] || filterTopikMateri,
      onClick: "edit=null;quillMateri=null;draw()",
    });
  }
  crumbs.push({ label: m.id ? "Edit materi" : "Tambah materi" });

  return `
    ${renderBreadcrumb(crumbs)}
    <div class="materi-editor-layout">
      <!-- Kolom Kiri: Editor Form -->
      <div class="materi-editor-pane">
        <div class="panel" style="margin-bottom:0">
          <div class="row" style="justify-content:space-between;align-items:center;margin-bottom:14px">
            <h3 style="margin:0">${m.id ? "Ubah" : "Tambah"} Materi</h3>
          </div>

          <div class="form-grid-2" style="margin-bottom:12px">
            <div>
              <label style="margin-top:0">Judul Materi</label>
              <input id="j" value="${esc(m.judul)}" placeholder="Contoh: Hakikat Fisika" oninput="updateLivePreview()">
            </div>
            <div>
              <label style="margin-top:0">Topik &amp; Kelas</label>
              <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
                <select id="topik" onchange="updateLivePreview()" style="flex:1;min-width:130px">
                  ${TOPIK_LIST.map((t) => `<option value="${esc(t.id)}" ${curTopik === t.id ? "selected" : ""}>${esc(t.label)}</option>`).join("")}
                </select>
                <select id="kelas_materi" style="width:auto;min-width:125px">
                  ${KELAS_LEVEL_LIST.map((k) => `<option value="${esc(k.id)}" ${curKelas === k.id ? "selected" : ""}>${esc(k.label)}</option>`).join("")}
                </select>
              </div>
            </div>
          </div>

          <div style="margin-bottom:14px;border:1px solid var(--border);border-radius:12px;background:var(--bg);overflow:hidden">
            <button type="button" id="materi_meta_toggle" onclick="toggleMateriSettings()" style="width:100%;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;background:transparent;border:0;cursor:pointer;text-align:left;font:inherit">
              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;min-width:0">
                <span style="font-size:12.5px;font-weight:700;color:var(--text-muted);margin-right:2px">Detail:</span>
                <span id="materi_meta_chips" style="display:inline-flex;align-items:center;gap:6px;flex-wrap:wrap">
                  <span style="display:inline-flex;align-items:center;padding:3px 9px;border-radius:999px;background:var(--surface);border:1px solid var(--border);font-size:12px;font-weight:600;color:var(--text)">${esc(m.quizId ? ((D.quiz || []).find((q) => q.id === m.quizId)?.judul || "Ada Kuis") : "Tanpa Kuis")}</span>
                  ${m.gambar ? `<span style="display:inline-flex;align-items:center;padding:3px 9px;border-radius:999px;background:var(--surface);border:1px solid var(--border);font-size:12px;font-weight:600;color:var(--text)">Sampul ✓</span>` : ""}
                </span>
              </div>
              <span id="materi_meta_caret" style="font-size:12px;font-weight:700;color:var(--primary);white-space:nowrap">Atur ▾</span>
            </button>

            <div id="materi_meta_body" style="display:none;padding:12px;border-top:1px solid var(--border);background:var(--surface)">
              <div style="margin-bottom:12px">
                <label style="margin-top:0">Kuis Terkait</label>
                <select id="quiz_terkait" onchange="refreshMateriMetaSummary();updateLivePreview()">
                  <option value="">Tidak ada</option>
                  ${quizOpts}
                </select>
              </div>

              <div>
                <label style="margin-top:0">Gambar Sampul <span style="font-weight:500;color:var(--text-muted);font-size:12px">(opsional)</span></label>
                <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
                  <div id="sampul_chip" style="display:${String(m.gambar || "").startsWith("data:") ? "inline-flex" : "none"};align-items:center;gap:8px;flex:1;min-width:180px;height:44px;box-sizing:border-box;padding:0 12px;background:var(--bg);border:1px solid var(--border);border-radius:10px;font-size:13px;font-weight:600;color:var(--text)">
                    <img id="sampul_chip_img" src="${String(m.gambar || "").startsWith("data:") ? esc(m.gambar) : ""}" alt="" style="width:28px;height:28px;border-radius:6px;object-fit:cover">
                    <span>✓ Sampul terpasang</span>
                  </div>
                  <input id="gambar_sampul" value="${esc(m.gambar || "")}" placeholder="Tempel link gambar atau klik Unggah..." style="flex:1;min-width:180px;height:44px;box-sizing:border-box;display:${String(m.gambar || "").startsWith("data:") ? "none" : "block"}" oninput="refreshSampulUI();updateLivePreview()">
                  <label class="btn sm ghost" style="margin:0;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:6px;height:44px;box-sizing:border-box;padding:0 14px">
                    <span id="lbl_unggah_sampul">📁 Unggah</span>
                    <input type="file" id="file_gambar_sampul" accept="image/*" hidden onchange="handleGambarUpload(this)">
                  </label>
                  <button type="button" id="btn_hapus_sampul" class="btn sm ghost" onclick="hapusGambarSampul()" title="Hapus gambar sampul" style="color:var(--danger);height:44px;box-sizing:border-box;padding:0 14px;align-items:center;justify-content:center;display:${m.gambar ? "inline-flex" : "none"}">Hapus</button>
                </div>
              </div>
            </div>
          </div>

          <label style="margin-top:4px">Isi Materi</label>
          <div class="quill-wrapper" style="margin-bottom:0">
            <div id="quill_editor"></div>
          </div>
        </div>
      </div>

      <!-- Kolom Kanan: Live Preview Frame Siswa -->
      <div class="materi-preview-pane">
        <div class="preview-card-sticky">
          <div class="live-preview-stage mobile" id="live_preview_stage">
            <div class="live-preview-screen">
              <div class="device-notch"></div>
              <div class="device-screen-scroll">
                <article class="read">
                  <div class="read-header">
                    <h1 id="prev_judul">${esc(m.judul || "Judul Materi")}</h1>
                    <div class="read-meta">
                      <span id="prev_waktu">⏱ ${hitungWaktuBaca(m.isi)}</span>
                    </div>
                  </div>
                  <div id="prev_cover">${m.gambar ? `<img src="${esc(m.gambar)}" alt="${esc(m.judul || "")}" style="width:100%;max-height:220px;object-fit:cover;border-radius:10px;margin:0 0 14px;display:block">` : ""}</div>
                  <div class="read-body" id="prev_body">
                    ${m.isi ? fmt(m.isi) : '<p style="color:#94a3b8;font-style:italic">Mulai mengetik di editor sebelah kiri untuk melihat tampilan langsung...</p>'}
                  </div>
                  <div id="prev_quiz"></div>
                </article>
              </div>
              <div class="device-home-bar"></div>
            </div>
          </div>
          <div class="panel" style="margin:14px 0 0;padding:14px 16px">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:9px 12px;background:var(--bg);border:1px solid var(--border);border-radius:10px;margin-bottom:10px">
              <span style="font-size:13px;font-weight:700;color:var(--text)">Tampilkan ke Siswa</span>
              <label class="qe-switch">
                <input type="checkbox" id="materi_published" ${m.published !== false ? "checked" : ""}>
                <span class="qe-slider"></span>
              </label>
            </div>
            <div style="display:flex;flex-direction:column;gap:8px">
              <button type="button" class="qe-btn-save" style="width:100%;text-align:center" onclick="sM('${m.id || ""}')">Simpan Materi</button>
              <button type="button" class="btn ghost" style="width:100%;text-align:center" onclick="edit=null;quillMateri=null;draw()">Batal</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;
}

function initQuillMateri() {
  const container = document.getElementById("quill_editor");
  if (!container || !window.Quill) return;

  if (!document.getElementById("mat_formula_hover_style")) {
    const st = document.createElement("style");
    st.id = "mat_formula_hover_style";
    st.textContent = `
      .ql-editor .ql-formula {
        display: inline-block;
        padding: 2px 5px;
        border-radius: 4px;
        cursor: pointer;
        transition: background-color 0.12s ease;
      }
      .ql-editor .ql-formula:hover {
        background-color: rgba(15, 23, 42, 0.08);
      }
    `;
    document.head.appendChild(st);
  }

  if (window.QuillResizeImage) {
    try {
      Quill.register("modules/resize", window.QuillResizeImage);
    } catch (e) {}
  }

  // Kustomisasi Video Blot agar otomatis mengubah link YouTube apapun (watch?v=, youtu.be/) menjadi embed resmi dan aman
  try {
    const BaseVideo = Quill.import("formats/video");
    class CustomVideo extends BaseVideo {
      static create(value) {
        let url = String(value || "").trim();
        const ytMatch = url.match(/(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|watch\?v=|watch\?.+&v=|shorts\/))([\w-]{11})/i);
        if (ytMatch) {
          url = `https://www.youtube.com/embed/${ytMatch[1]}`;
        }
        const node = super.create(url);
        node.setAttribute("frameborder", "0");
        node.setAttribute("allowfullscreen", "true");
        node.setAttribute("allow", "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share");
        node.setAttribute("referrerpolicy", "strict-origin-when-cross-origin");
        node.setAttribute("src", url);
        return node;
      }
      static sanitize(url) {
        let clean = super.sanitize(url);
        const ytMatch = String(clean || "").match(/(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|watch\?v=|watch\?.+&v=|shorts\/))([\w-]{11})/i);
        if (ytMatch) {
          return `https://www.youtube.com/embed/${ytMatch[1]}`;
        }
        return clean;
      }
    }
    Quill.register(CustomVideo, true);
  } catch (e) {}

  const m = edit === "new"
    ? { isi: "" }
    : (D.materi.find((x) => x.id === edit) || { isi: "" });

  quillMateri = new Quill("#quill_editor", {
    theme: "snow",
    placeholder: "Tulis materi di sini...",
    modules: {
      toolbar: {
        container: [
          [{ header: [2, 3, false] }],
          ["bold", "italic", "underline"],
          [{ list: "ordered" }, { list: "bullet" }],
          ["link", "image", "video", "formula"],
        ],
        handlers: {
          image: () => triggerMateriImageUpload(),
          formula: () => triggerMateriFormulaAction(),
        },
      },
      ...(window.QuillResizeImage
        ? {
            resize: {
              disableMediaTypes: {
                disableVideos: true,
                disableIframes: true,
              },
              locale: {
                floatLeft: "Kiri",
                floatRight: "Kanan",
                center: "Tengah",
                restore: "Asli",
                altTip: "Tahan Alt untuk mengunci rasio aspek",
                inputTip: "Tekan Enter untuk menerapkan",
              },
            },
          }
        : {}),
    },
  });

  // Muat konten materi (gunakan dangerouslyPasteHTML agar tag <pre> rumus dan HTML standar diproses rapi oleh Quill)
  let raw = m.isi || "";
  if (raw) {
    raw = fmt(raw);
    quillMateri.clipboard.dangerouslyPasteHTML(raw);
  } else {
    quillMateri.setContents([]);
  }

  // Pasang petunjuk (tooltip) bahasa Indonesia, tombol sisip media gabungan & tombol simbol cepat
  const toolbarEl = quillMateri.getModule("toolbar")?.container || container.previousElementSibling;
  setupMateriMediaMenuBtn(toolbarEl);
  setupMateriSymbolBtn(toolbarEl);
  setupQuillTooltips(toolbarEl);

  // Klik rumus yang sudah ada di editor untuk mengeditnya
  quillMateri.root.addEventListener("click", (e) => {
    const fEl = e.target && e.target.closest ? e.target.closest(".ql-formula") : null;
    if (!fEl || !window.Quill) return;
    const blot = Quill.find(fEl);
    if (!blot) return;
    const idx = quillMateri.getIndex(blot);
    const val = fEl.getAttribute("data-value") || "";
    openMateriFormulaModal(idx, val);
  });

  // Shortcut ala Microsoft Word: Alt + = atau Ctrl/Cmd + M untuk sisipkan/ubah teks jadi rumus
  // + Fix Backspace agar langsung menghapus rumus (.ql-formula) saat kursor berada di belakangnya
  quillMateri.root.addEventListener("keydown", (e) => {
    if ((e.altKey && e.key === "=") || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "m")) {
      e.preventDefault();
      triggerMateriFormulaAction();
      return;
    }
    if (e.key === "Backspace") {
      const sel = quillMateri.getSelection();
      if (sel && sel.length === 0 && sel.index > 0) {
        const [prevLeaf] = quillMateri.getLeaf(sel.index - 1);
        if (prevLeaf && prevLeaf.statics && prevLeaf.statics.blotName === "formula") {
          e.preventDefault();
          quillMateri.deleteText(sel.index - 1, 1, "user");
          quillMateri.setSelection(sel.index - 1, 0, "user");
        }
      }
    }
  }, true);

  // Pasang live update & konversi otomatis $...$, $$...$$, \(...\), \[...\] ke rumus KaTeX
  quillMateri.on("text-change", (delta, oldDelta, source) => {
    if (source === "user") {
      const sel = quillMateri.getSelection();
      if (sel && sel.length === 0 && sel.index > 0) {
        const [leaf, offset] = quillMateri.getLeaf(sel.index - 1);
        if (leaf && typeof leaf.text === "string") {
          const before = leaf.text.slice(0, offset + 1);
          let rawLen = 0;
          let rawExpr = "";
          const mBlock = before.match(/\$\$([^$\n]+)\$\$$/);
          const mParen = before.match(/\\\(([^\n]+?)\\\)$/);
          const mBracket = before.match(/\\\[([^\n]+?)\\\]$/);
          const mInline = before.match(/(?:^|[^$])(\$([^$\n]+)\$)$/);
          if (mBlock) {
            rawLen = mBlock[0].length;
            rawExpr = mBlock[1].trim();
          } else if (mBracket) {
            rawLen = mBracket[0].length;
            rawExpr = mBracket[1].trim();
          } else if (mParen) {
            rawLen = mParen[0].length;
            rawExpr = mParen[1].trim();
          } else if (mInline) {
            rawLen = mInline[1].length;
            rawExpr = mInline[2].trim();
          }
          if (rawExpr) {
            const latex = wordMathToLatex(rawExpr);
            const startIdx = sel.index - rawLen;
            quillMateri.deleteText(startIdx, rawLen, "silent");
            quillMateri.insertEmbed(startIdx, "formula", latex, "user");
            quillMateri.setSelection(startIdx + 1, 0, "silent");
          }
        }
      }
    }
    updateLivePreview();
  });
  setTimeout(updateLivePreview, 60);
}

function setupQuillTooltips(toolbar) {
  if (!toolbar) return;
  const tooltips = [
    { sel: ".ql-header", tip: "Ukuran Judul (Heading / Normal)" },
    { sel: ".ql-bold", tip: "Tebal / Bold (Ctrl+B)" },
    { sel: ".ql-italic", tip: "Miring / Italic (Ctrl+I)" },
    { sel: ".ql-underline", tip: "Garis Bawah / Underline (Ctrl+U)" },
    { sel: ".ql-strike", tip: "Coretan Teks / Strikethrough" },
    { sel: ".ql-color", tip: "Warna Teks" },
    { sel: ".ql-background", tip: "Warna Latar Teks (Stabilo)" },
    { sel: '.ql-list[value="ordered"]', tip: "Daftar Nomor (1, 2, 3)" },
    { sel: '.ql-list[value="bullet"]', tip: "Daftar Poin (Bullet)" },
    { sel: ".ql-align", tip: "Perataan Teks (Kiri / Tengah / Kanan)" },
    { sel: ".ql-blockquote", tip: "Kutipan / Catatan Penting" },
    { sel: ".ql-code-block", tip: "Kotak Rumus / Blok Kode" },
    { sel: ".ql-insert-media", tip: "Sisipkan Link, Gambar, atau Video" },
    { sel: ".ql-formula", tip: "Sisipkan / Ubah Rumus (Alt+= atau Ctrl+M)" },
    { sel: ".ql-clean", tip: "Hapus Semua Format Teks" },
  ];

  tooltips.forEach(({ sel, tip }) => {
    const el = toolbar.querySelector(sel);
    if (el) {
      el.setAttribute("title", tip);
      el.setAttribute("aria-label", tip);
      const label = el.querySelector(".ql-picker-label");
      if (label) label.setAttribute("title", tip);
    }
  });
}

function afterDraw() {
  if (tab === "materi" && edit) {
    initQuillMateri();
  }
}

function copyMateriLink(id) {
  const url = new URL(`index.html#materi/${id}`, location.href).href;
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(url).then(() => toast("Link materi disalin")).catch(() => prompt("Salin link materi:", url));
  } else {
    prompt("Salin link materi:", url);
  }
}

function toggleMateriPublish(id) {
  const m = (D.materi || []).find((x) => x.id === id);
  if (!m) return;
  m.published = m.published === false;
  m.updatedAt = Date.now();
  save();
  draw();
  toast(m.published ? "Materi ditampilkan" : "Materi disembunyikan");
}

function sM(id, publishState) {
  let isiContent = "";
  if (quillMateri) {
    const textLen = quillMateri.getText().trim().length;
    const hasImg = quillMateri.root.querySelector("img, .ql-formula") !== null;
    const hasVid = quillMateri.root.querySelector("iframe") !== null;
    isiContent = (textLen > 0 || hasImg || hasVid) ? fmt(quillMateri.root.innerHTML) : "";
  } else {
    const fallbackTextarea = $("#i");
    isiContent = fallbackTextarea ? fallbackTextarea.value : "";
  }

  const existing = D.materi.find((x) => x.id === id);
  const now = Date.now();
  const rawTopik = $("#topik")?.value || existing?.topik || "umum";
  const topikNormalized = normalizeTopik(rawTopik);
  const gambarInput = $("#gambar_sampul");
  const gambarVal = gambarInput ? gambarInput.value.trim() : (existing?.gambar || "");

  const o = {
    id: id || Store.uid("m"),
    judul: $("#j").value.trim(),
    topik: topikNormalized,
    kelas: normalizeKelasLevel($("#kelas_materi")?.value || existing?.kelas || "semua"),
    gambar: gambarVal,
    quizId: ($("#quiz_terkait")?.value || "").trim(),
    kategori: existing?.kategori || "Umum",
    ringkasan: cuplikan(isiContent),
    video: existing?.video || "",
    published: $("#materi_published") ? $("#materi_published").checked : (typeof publishState === "boolean" ? publishState : (existing ? existing.published !== false : true)),
    isi: isiContent,
    createdAt: existing?.createdAt || now,
    updatedAt: now,
  };
  if (!o.judul) return toast("Judul wajib diisi");
  up(D.materi, o);
  edit = null;
  quillMateri = null;
  save();
  draw();
}

/* =====================================================
   EDITOR RUMUS FISIKA (KATEX) & SIMBOL CEPAT
   ===================================================== */
let _matSymHoverTimer = null;
let _matMediaHoverTimer = null;

function setupMateriMediaMenuBtn(toolbar) {
  if (!toolbar || toolbar.querySelector(".ql-insert-media")) return;
  const linkBtn = toolbar.querySelector(".ql-link");
  const imgBtn = toolbar.querySelector(".ql-image");
  const vidBtn = toolbar.querySelector(".ql-video");
  const group = (linkBtn || imgBtn || vidBtn)?.parentElement;
  if (!group) return;

  [linkBtn, imgBtn, vidBtn].forEach((b) => {
    if (b) b.style.display = "none";
  });

  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "ql-insert-media";
  btn.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" style="display:block"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/></svg>`;
  btn.style.cssText = "display:inline-flex;align-items:center;justify-content:center;width:28px;color:inherit";

  const scheduleClose = () => {
    clearTimeout(_matMediaHoverTimer);
    _matMediaHoverTimer = setTimeout(closeMateriMediaPopover, 180);
  };

  btn.addEventListener("mouseenter", () => {
    clearTimeout(_matMediaHoverTimer);
    openMateriMediaPopover(btn, { linkBtn, imgBtn, vidBtn }, scheduleClose);
  });
  btn.addEventListener("mouseleave", scheduleClose);
  btn.onclick = (e) => {
    e.preventDefault();
    e.stopPropagation();
    const existing = document.getElementById("mat_media_popover");
    if (existing) closeMateriMediaPopover();
    else openMateriMediaPopover(btn, { linkBtn, imgBtn, vidBtn }, scheduleClose);
  };

  group.insertBefore(btn, group.firstChild);
}

function closeMateriMediaPopover() {
  clearTimeout(_matMediaHoverTimer);
  const pop = document.getElementById("mat_media_popover");
  if (pop) pop.remove();
}

function openMateriMediaPopover(anchorBtn, targets, scheduleClose) {
  closeMateriSymbolPopover();
  clearTimeout(_matMediaHoverTimer);
  if (document.getElementById("mat_media_popover")) return;

  const rect = anchorBtn.getBoundingClientRect();
  const pop = document.createElement("div");
  pop.id = "mat_media_popover";
  pop.style.cssText = `position:fixed;top:${Math.min(window.innerHeight - 160, rect.bottom + 6)}px;left:${Math.max(12, Math.min(window.innerWidth - 210, rect.left))}px;width:196px;background:var(--surface);border:1px solid var(--border);border-radius:12px;padding:6px;box-shadow:0 10px 28px rgba(15,23,42,0.16);z-index:1200;display:flex;flex-direction:column;gap:2px`;
  pop.innerHTML = `
    <button type="button" data-media="link" style="display:flex;align-items:center;gap:8px;width:100%;padding:8px 10px;border:0;border-radius:8px;background:transparent;color:var(--text);font:inherit;font-size:13px;font-weight:600;cursor:pointer;text-align:left">🔗 Tautan (Link)</button>
    <button type="button" data-media="image" style="display:flex;align-items:center;gap:8px;width:100%;padding:8px 10px;border:0;border-radius:8px;background:transparent;color:var(--text);font:inherit;font-size:13px;font-weight:600;cursor:pointer;text-align:left">🖼️ Gambar / Diagram</button>
    <button type="button" data-media="video" style="display:flex;align-items:center;gap:8px;width:100%;padding:8px 10px;border:0;border-radius:8px;background:transparent;color:var(--text);font:inherit;font-size:13px;font-weight:600;cursor:pointer;text-align:left">🎬 Video YouTube</button>
  `;
  pop.querySelectorAll("button[data-media]").forEach((b) => {
    b.onmouseenter = () => { b.style.background = "var(--bg)"; };
    b.onmouseleave = () => { b.style.background = "transparent"; };
    b.onclick = () => {
      const kind = b.getAttribute("data-media");
      closeMateriMediaPopover();
      if (kind === "link" && targets.linkBtn) targets.linkBtn.click();
      else if (kind === "image" && targets.imgBtn) targets.imgBtn.click();
      else if (kind === "video" && targets.vidBtn) targets.vidBtn.click();
    };
  });
  pop.addEventListener("mouseenter", () => clearTimeout(_matMediaHoverTimer));
  pop.addEventListener("mouseleave", scheduleClose);
  document.body.appendChild(pop);

  setTimeout(() => {
    const onDoc = (ev) => {
      if (!pop.contains(ev.target) && ev.target !== anchorBtn && !anchorBtn.contains(ev.target)) {
        closeMateriMediaPopover();
        document.removeEventListener("click", onDoc);
      }
    };
    document.addEventListener("click", onDoc);
  }, 0);
}

function setupMateriSymbolBtn(toolbar) {
  if (!toolbar || toolbar.querySelector(".ql-fisika-sym")) return;
  const formulaBtn = toolbar.querySelector(".ql-formula");
  const group = formulaBtn ? formulaBtn.parentElement : toolbar.lastElementChild;
  if (!group) return;

  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "ql-fisika-sym";
  btn.textContent = "Ω";
  btn.style.cssText = "font-weight:800;font-size:14px;width:28px;color:inherit";

  const scheduleClose = () => {
    clearTimeout(_matSymHoverTimer);
    _matSymHoverTimer = setTimeout(closeMateriSymbolPopover, 180);
  };

  btn.addEventListener("mouseenter", () => {
    clearTimeout(_matSymHoverTimer);
    openMateriSymbolPopover(btn, scheduleClose);
  });
  btn.addEventListener("mouseleave", scheduleClose);
  btn.onclick = (e) => {
    e.preventDefault();
    e.stopPropagation();
    const existing = document.getElementById("mat_sym_popover");
    if (existing) closeMateriSymbolPopover();
    else openMateriSymbolPopover(btn, scheduleClose);
  };
  group.appendChild(btn);
}

function closeMateriSymbolPopover() {
  clearTimeout(_matSymHoverTimer);
  const pop = document.getElementById("mat_sym_popover");
  if (pop) pop.remove();
}

function openMateriSymbolPopover(anchorBtn, scheduleClose) {
  openSymbolPickerPopover(
    anchorBtn,
    (sym) => {
      if (!quillMateri) return;
      const range = quillMateri.getSelection(true) || { index: quillMateri.getLength() - 1, length: 0 };
      quillMateri.insertText(range.index, sym, "user");
      quillMateri.setSelection(range.index + sym.length, 0, "user");
    },
    scheduleClose
  );
}

function openSymbolPickerPopover(anchorBtn, onPick, scheduleClose) {
  closeMateriMediaPopover();
  clearTimeout(_matSymHoverTimer);
  if (document.getElementById("mat_sym_popover")) return;

  const syms = [
    "°", "Δ", "π", "θ", "λ", "μ", "ρ", "ω", "Ω", "α", "β", "γ",
    "±", "×", "÷", "·", "≈", "≠", "≤", "≥", "√", "∞", "→", "²", "³", "₀"
  ];
  const rect = anchorBtn.getBoundingClientRect();
  const pop = document.createElement("div");
  pop.id = "mat_sym_popover";
  pop.style.cssText = `position:fixed;top:${Math.min(window.innerHeight - 200, rect.bottom + 6)}px;left:${Math.max(12, Math.min(window.innerWidth - 280, rect.left - 110))}px;width:268px;background:var(--surface);border:1px solid var(--border);border-radius:12px;padding:10px;box-shadow:0 10px 28px rgba(15,23,42,0.16);z-index:1200`;
  pop.innerHTML = `
    <div style="font-size:12px;font-weight:700;color:var(--text-muted);margin-bottom:8px">Sisipkan Simbol ke Teks</div>
    <div style="display:grid;grid-template-columns:repeat(6,1fr);gap:5px">
      ${syms.map((s) => `<button type="button" data-sym="${esc(s)}" style="height:34px;border-radius:8px;border:1px solid var(--border);background:var(--bg);color:var(--text);font:inherit;font-size:15px;font-weight:600;cursor:pointer">${esc(s)}</button>`).join("")}
    </div>
  `;
  pop.addEventListener("mouseenter", () => clearTimeout(_matSymHoverTimer));
  pop.addEventListener("mouseleave", scheduleClose || (() => {}));
  pop.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-sym]");
    if (!b) return;
    const sym = b.getAttribute("data-sym");
    if (typeof onPick === "function") onPick(sym);
    closeMateriSymbolPopover();
  });
  document.body.appendChild(pop);
  setTimeout(() => {
    const onDoc = (ev) => {
      if (!pop.contains(ev.target) && ev.target !== anchorBtn) {
        closeMateriSymbolPopover();
        document.removeEventListener("click", onDoc);
      }
    };
    document.addEventListener("click", onDoc);
  }, 0);
}

function wordMathToLatex(raw) {
  let s = String(raw || "").trim();
  if (!s) return "";
  s = s
    .replace(/!=/g, "\\neq ")
    .replace(/>=/g, "\\ge ")
    .replace(/<=/g, "\\le ")
    .replace(/\+-|±/g, "\\pm ")
    .replace(/->/g, "\\to ")
    .replace(/~=|≈/g, "\\approx ")
    .replace(/×/g, "\\times ")
    .replace(/·/g, "\\cdot ")
    .replace(/\bsqrt\(([^()]+)\)/gi, "\\sqrt{$1}");

  // Subskrip & pangkat multi-karakter ala Word (misal Power_gym -> Power_{gym}, 10^-3 -> 10^{-3})
  s = s.replace(/([_^])(-?[a-zA-Z0-9]{2,})/g, "$1{$2}");

  // Konversi pecahan ala Word (misal 1/2, F/m, (v-v_0)/t) menjadi \frac{...}{...}
  if (!/https?:\/\//i.test(s) && !/\\frac\b/.test(s)) {
    const stripParens = (tok) => (tok.startsWith("(") && tok.endsWith(")") ? tok.slice(1, -1) : tok);
    s = s.replace(
      /(\([^()]+\)|\\?[a-zA-Z0-9_^{}]+)\s*\/\s*(\([^()]+\)|\\?[a-zA-Z0-9_^{}]+)/g,
      (_, num, den) => `\\frac{${stripParens(num)}}{${stripParens(den)}}`
    );
  }
  return s.trim();
}

function triggerMateriFormulaAction() {
  if (!quillMateri) return;
  const sel = quillMateri.getSelection(true);
  if (sel && sel.length > 0) {
    const selectedText = quillMateri.getText(sel.index, sel.length).trim();
    if (selectedText) {
      const latex = wordMathToLatex(selectedText);
      quillMateri.deleteText(sel.index, sel.length, "user");
      quillMateri.insertEmbed(sel.index, "formula", latex, "user");
      quillMateri.setSelection(sel.index + 1, 0, "user");
      return;
    }
  }
  openMateriFormulaModal();
}

function closeMateriFormulaModal() {
  const el = document.getElementById("mat_formula_modal");
  if (el) el.remove();
}

function openMateriFormulaModal(editIndex = null, initialLatex = "") {
  if (!quillMateri) return;
  const sel = quillMateri.getSelection(true);
  const insertAt = editIndex !== null ? editIndex : (sel ? sel.index : Math.max(0, quillMateri.getLength() - 1));
  openFormulaPickerModal({
    title: editIndex !== null ? "Edit Rumus Fisika" : "Sisipkan Rumus Fisika",
    submitLabel: editIndex !== null ? "Simpan Rumus" : "Sisipkan Rumus (Enter)",
    initialLatex,
    onSave: (val) => {
      if (editIndex !== null) {
        quillMateri.deleteText(editIndex, 1, "user");
      }
      quillMateri.insertEmbed(insertAt, "formula", val, "user");
      quillMateri.setSelection(insertAt + 1, 0, "user");
    },
  });
}

function openFormulaPickerModal({ title = "Sisipkan Rumus Fisika", submitLabel = "Sisipkan Rumus (Enter)", initialLatex = "", onSave } = {}) {
  closeMateriFormulaModal();
  closeMateriSymbolPopover();

  const categories = [
    {
      id: "pecahan",
      label: "x/y Pecahan",
      items: [
        { label: "a/b", latex: "\\frac{a}{b}", title: "Pecahan" },
        { label: "1/2", latex: "\\frac{1}{2}", title: "Setengah" },
        { label: "dy/dx", latex: "\\frac{dy}{dx}", title: "Turunan" },
        { label: "∂y/∂x", latex: "\\frac{\\partial y}{\\partial x}", title: "Turunan Parsial" },
      ],
    },
    {
      id: "skrip",
      label: "eˣ Skrip",
      items: [
        { label: "x²", latex: "x^{2}", title: "Pangkat" },
        { label: "v₀", latex: "v_{0}", title: "Subskrip" },
        { label: "xₐᵇ", latex: "x_{a}^{b}", title: "Subskrip & Pangkat" },
        { label: "eˣ", latex: "e^{x}", title: "Eksponen" },
        { label: "10⁻³", latex: "10^{-3}", title: "Notasi Ilmiah" },
      ],
    },
    {
      id: "radikal",
      label: "√x Radikal",
      items: [
        { label: "√x", latex: "\\sqrt{x}", title: "Akar Kuadrat" },
        { label: "ⁿ√x", latex: "\\sqrt[n]{x}", title: "Akar Pangkat n" },
        { label: "√(2gh)", latex: "\\sqrt{2gh}", title: "Akar Rumus" },
      ],
    },
    {
      id: "integral",
      label: "∫ Integral",
      items: [
        { label: "∫ f(x) dx", latex: "\\int f(x)\\,dx", title: "Integral Tak Tentu" },
        { label: "∫ₐᵇ", latex: "\\int_{a}^{b} f(x)\\,dx", title: "Integral Tentu" },
        { label: "∬", latex: "\\iint_{S}", title: "Integral Lipat Dua" },
        { label: "∮", latex: "\\oint", title: "Integral Tertutup" },
      ],
    },
    {
      id: "operator_besar",
      label: "Σ Besar",
      items: [
        { label: "Σ", latex: "\\sum_{i=1}^{n}", title: "Sigma (Penjumlahan)" },
        { label: "ΣF", latex: "\\sum F", title: "Resultan Gaya" },
        { label: "∏", latex: "\\prod_{i=1}^{n}", title: "Produk" },
      ],
    },
    {
      id: "kurung",
      label: "{( )} Kurung",
      items: [
        { label: "( )", latex: "\\left( x \\right)", title: "Kurung Biasa" },
        { label: "[ ]", latex: "\\left[ x \\right]", title: "Kurung Siku" },
        { label: "{ }", latex: "\\left\\{ x \\right\\}", title: "Kurung Kurawal" },
        { label: "|x|", latex: "\\left| x \\right|", title: "Nilai Mutlak" },
      ],
    },
    {
      id: "fungsi",
      label: "sin θ Fungsi",
      items: [
        { label: "sin θ", latex: "\\sin \\theta", title: "Sinus" },
        { label: "cos θ", latex: "\\cos \\theta", title: "Cosinus" },
        { label: "tan θ", latex: "\\tan \\theta", title: "Tangen" },
        { label: "sin 30°", latex: "\\sin 30^{\\circ}", title: "Sinus Derajat" },
      ],
    },
    {
      id: "aksen",
      label: "ä Aksen",
      items: [
        { label: "v⃗", latex: "\\vec{v}", title: "Vektor" },
        { label: "x̄", latex: "\\bar{x}", title: "Rata-rata" },
        { label: "î", latex: "\\hat{i}", title: "Vektor Satuan" },
        { label: "ẋ", latex: "\\dot{x}", title: "Turunan Waktu 1" },
        { label: "ẍ", latex: "\\ddot{x}", title: "Turunan Waktu 2" },
      ],
    },
    {
      id: "limit_log",
      label: "lim / log",
      items: [
        { label: "lim", latex: "\\lim_{x \\to \\infty}", title: "Limit" },
        { label: "log", latex: "\\log_{10} x", title: "Logaritma" },
        { label: "ln", latex: "\\ln x", title: "Logaritma Natural" },
      ],
    },
    {
      id: "operator",
      label: "± Operator",
      items: [
        { label: "±", latex: "\\pm ", title: "Plus Minus" },
        { label: "·", latex: "\\cdot ", title: "Titik Kali" },
        { label: "×", latex: "\\times ", title: "Kali" },
        { label: "÷", latex: "\\div ", title: "Bagi" },
        { label: "≈", latex: "\\approx ", title: "Kira-kira" },
        { label: "≠", latex: "\\neq ", title: "Tidak Sama" },
        { label: "≤", latex: "\\le ", title: "Kurang dari Sama Dengan" },
        { label: "≥", latex: "\\ge ", title: "Lebih dari Sama Dengan" },
        { label: "→", latex: "\\to ", title: "Panah" },
      ],
    },
    {
      id: "matriks",
      label: "[ ] Matriks",
      items: [
        { label: "[2×2]", latex: "\\begin{bmatrix} a & b \\\\ c & d \\end{bmatrix}", title: "Matriks Siku 2x2" },
        { label: "(2×2)", latex: "\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}", title: "Matriks Kurung 2x2" },
        { label: "Vektor 3D", latex: "\\begin{pmatrix} x \\\\ y \\\\ z \\end{pmatrix}", title: "Vektor Kolom" },
      ],
    },
    {
      id: "simbol",
      label: "Ω Simbol",
      items: [
        { label: "Δ", latex: "\\Delta ", title: "Delta" },
        { label: "π", latex: "\\pi ", title: "Pi" },
        { label: "θ", latex: "\\theta ", title: "Theta" },
        { label: "λ", latex: "\\lambda ", title: "Lambda" },
        { label: "μ", latex: "\\mu ", title: "Mu" },
        { label: "ρ", latex: "\\rho ", title: "Rho" },
        { label: "ω", latex: "\\omega ", title: "Omega Kecil" },
        { label: "Ω", latex: "\\Omega ", title: "Ohm" },
        { label: "α", latex: "\\alpha ", title: "Alpha" },
        { label: "β", latex: "\\beta ", title: "Beta" },
        { label: "γ", latex: "\\gamma ", title: "Gamma" },
        { label: "°", latex: "^{\\circ}", title: "Derajat" },
        { label: "∞", latex: "\\infty ", title: "Tak Hingga" },
      ],
    },
  ];

  const el = document.createElement("div");
  el.id = "mat_formula_modal";
  el.className = "qe-modal-backdrop";
  el.onclick = (e) => { if (e.target === el) closeMateriFormulaModal(); };
  el.innerHTML = `
    <div class="qe-modal-box" style="width:min(94vw,820px);max-width:820px">
      <div class="qe-modal-header" style="margin-bottom:10px">
        <h3 class="qe-modal-title">${esc(title)}</h3>
        <button type="button" class="qe-modal-close" onclick="closeMateriFormulaModal()" title="Tutup">✕</button>
      </div>

      <div style="font-size:12px;font-weight:700;color:var(--text-muted);margin-bottom:6px">Struktur &amp; Simbol</div>
      <div id="mat_fx_cats" style="display:flex;flex-wrap:wrap;gap:5px;margin-bottom:8px">
        ${categories.map((c, idx) => `<button type="button" class="btn sm ghost" data-cat="${esc(c.id)}" style="padding:4px 9px;font-size:12px;${idx === 0 ? "background:var(--primary-soft);color:var(--primary);border-color:var(--primary)" : ""}">${esc(c.label)}</button>`).join("")}
      </div>
      <div id="mat_fx_subtray" style="display:flex;flex-wrap:wrap;gap:6px;padding:8px 10px;background:var(--bg);border:1px solid var(--border);border-radius:10px;margin-bottom:12px"></div>

      <label style="margin-top:0">Rumus</label>
      <textarea id="mat_fx_input" rows="2" placeholder="Tulis rumus di sini..." style="font-family:ui-monospace,Consolas,monospace;font-size:13.5px">${esc(initialLatex)}</textarea>

      <div style="margin-top:12px;padding:14px;border-radius:10px;background:var(--bg);border:1px solid var(--border);min-height:54px;display:flex;align-items:center;justify-content:center;overflow-x:auto">
        <div id="mat_fx_preview" style="font-size:18px;color:var(--text)"></div>
      </div>

      <div class="row" style="margin-top:16px;justify-content:flex-end;gap:8px">
        <button type="button" class="btn ghost" onclick="closeMateriFormulaModal()">Batal</button>
        <button type="button" class="btn" id="mat_fx_save">${esc(submitLabel)}</button>
      </div>
    </div>
  `;
  document.body.appendChild(el);

  const input = document.getElementById("mat_fx_input");
  const preview = document.getElementById("mat_fx_preview");

  const renderPreview = () => {
    const val = wordMathToLatex(input.value || "");
    if (!val) {
      preview.innerHTML = `<span style="font-size:13px;color:var(--text-muted)">Pratinjau rumus akan tampil di sini...</span>`;
      return;
    }
    if (window.katex) {
      try {
        window.katex.render(val, preview, { throwOnError: false, displayMode: false });
      } catch (e) {
        preview.textContent = val;
      }
    } else {
      preview.textContent = val;
    }
  };

  const subtray = document.getElementById("mat_fx_subtray");
  const catsWrap = document.getElementById("mat_fx_cats");

  const renderCategory = (catId) => {
    const cat = categories.find((c) => c.id === catId) || categories[0];
    if (!cat || !subtray) return;
    catsWrap?.querySelectorAll("button[data-cat]").forEach((b) => {
      const active = b.getAttribute("data-cat") === cat.id;
      b.style.background = active ? "var(--primary-soft)" : "";
      b.style.color = active ? "var(--primary)" : "";
      b.style.borderColor = active ? "var(--primary)" : "";
    });
    subtray.innerHTML = cat.items
      .map((s) => `<button type="button" class="btn sm ghost" data-latex="${esc(s.latex)}" title="${esc(s.title)}" style="padding:4px 10px;font-size:13px;background:var(--surface)">${esc(s.label)}</button>`)
      .join("");
  };

  catsWrap?.addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-cat]");
    if (btn) renderCategory(btn.getAttribute("data-cat"));
  });

  subtray?.addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-latex]");
    if (!btn) return;
    const code = btn.getAttribute("data-latex") || "";
    const start = input.selectionStart ?? input.value.length;
    const end = input.selectionEnd ?? input.value.length;
    input.value = input.value.slice(0, start) + code + input.value.slice(end);
    input.focus();
    input.setSelectionRange(start + code.length, start + code.length);
    renderPreview();
  });

  renderCategory(categories[0].id);

  const saveFormula = () => {
    const val = wordMathToLatex(input.value || "");
    if (!val) return toast("Rumus belum diisi");
    if (typeof onSave === "function") onSave(val);
    closeMateriFormulaModal();
  };

  input.oninput = renderPreview;
  input.onkeydown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      saveFormula();
    } else if (e.key === "Escape") {
      e.preventDefault();
      closeMateriFormulaModal();
    }
  };
  renderPreview();
  setTimeout(() => input.focus(), 30);

  document.getElementById("mat_fx_save").onclick = saveFormula;
}