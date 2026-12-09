/* Modul Tugas & Pengumpulan Tugas — Alur: Pilih Kelas → Daftar Tugas → Periksa / Edit */
let curTugasKls = null;
let curTugasId = null;
let tugasViewMode = "submissions"; // 'submissions' | 'edit'
let tugasSubCache = [];
let tugasSubLoaded = false;
let tugasSubLoading = false;
let qTugasSiswaAdmin = "";

function getTugasList() {
  if (!D.tugas || !Array.isArray(D.tugas)) D.tugas = [];
  return D.tugas;
}

async function loadTugasSubmissions(force = false) {
  if (tugasSubLoading || (tugasSubLoaded && !force)) return;
  if (typeof TugasAPI === "undefined") return;
  tugasSubLoading = true;
  try {
    tugasSubCache = await TugasAPI.listSubmissions();
  } catch (e) {
    tugasSubCache = [];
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
  draw();
}

function bukaTugas(id, mode = "submissions") {
  curTugasId = id;
  tugasViewMode = mode;
  qTugasSiswaAdmin = "";
  if (mode === "submissions") loadTugasSubmissions(true);
  draw();
}

function onTugasSiswaSearch(val) {
  qTugasSiswaAdmin = val || "";
  const kw = qTugasSiswaAdmin.toLowerCase().trim();
  let subVisible = 0;
  document.querySelectorAll("[data-tg-sub-search]").forEach((el) => {
    const match = !kw || (el.getAttribute("data-tg-sub-search") || "").includes(kw);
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
  if (!tugasSubLoaded && !tugasSubLoading) {
    setTimeout(() => loadTugasSubmissions(false), 0);
  }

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
              <h3 class="crud-card-title">${esc(labelK)}</h3>
              <div class="crud-card-sub">${tugasForKls.length} tugas · ${siswaCount} siswa${ungradedForKls > 0 ? ` · <b style="color:var(--primary)">${ungradedForKls} belum dinilai</b>` : ""}</div>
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
        : `<span class="badge" style="background:#dcfce7;color:#15803d">Terbit</span>`;

      return `
        <div class="crud-card has-thumb" style="cursor:pointer" onclick="bukaTugas('${safeId}','submissions')">
          <div class="crud-thumb" style="background:#e0f2fe;color:#0369a1;font-size:24px">📝</div>
          <div class="crud-card-main">
            <div class="crud-card-left">
              <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
                <h3 class="crud-card-title">${esc(t.judul)}</h3>
                ${pubBadge}
              </div>
              <div class="crud-card-sub">Tenggat: ${esc(formatDeadline(t.deadline))} · ${subs.length} terkumpul${ungradedCount > 0 ? ` · <b style="color:var(--primary)">${ungradedCount} belum dinilai</b>` : (subs.length ? " · semua dinilai" : "")}</div>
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
    const match = !kw || searchStr.includes(kw);
    if (match) subVisibleCount++;
    const tgl = s.submitted_at ? new Date(Number(s.submitted_at)).toLocaleString("id-ID", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "";
    const gradeBadge = (s.nilai !== null && s.nilai !== undefined)
      ? `<span class="badge" style="background:#dcfce7;color:#15803d;font-weight:700">Nilai: ${s.nilai}</span>`
      : `<span class="badge" style="background:#fef3c7;color:#b45309;font-weight:700">Belum dinilai</span>`;

    return `
      <div data-tg-sub-search="${searchStr}" onclick="openGradeTugasModal('${safeSubId}')" style="${match ? "" : "display:none;"}display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 14px;background:var(--bg);border:1px solid var(--border);border-radius:10px;cursor:pointer;transition:border-color 0.15s ease" onmouseover="this.style.borderColor='var(--primary)'" onmouseout="this.style.borderColor='var(--border)'">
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

    <div class="crud-header" style="margin-bottom:14px">
      <div class="crud-search-wrap">
        ${ICON_SEARCH}
        <input type="text" class="crud-search-input" value="${esc(qTugasSiswaAdmin)}" placeholder="Cari nama siswa..." oninput="onTugasSiswaSearch(this.value)" />
      </div>
    </div>

    <details open style="background:var(--surface);border:1px solid var(--border);border-radius:12px;padding:12px 16px;margin-bottom:14px">
      <summary style="cursor:pointer;font-weight:700;font-size:14px;color:var(--text)">Sudah Mengumpulkan (<span id="tg_sub_count">${subVisibleCount}</span> siswa)</summary>
      ${tugasSubLoading
        ? `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:10px;margin-top:12px">${typeof renderAdminSkeletonRows === "function" ? renderAdminSkeletonRows(4) : ""}</div>`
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

function closeGradeTugasModal() {
  const el = document.getElementById("grade_tugas_modal");
  if (el) el.remove();
}

function openGradeTugasModal(subId) {
  closeGradeTugasModal();
  const sub = tugasSubCache.find((s) => s.id === subId);
  if (!sub) return;
  const files = Array.isArray(sub.files) ? sub.files : [];

  const filesHtml = files.map((f, idx) => {
    const isPdf = f.format === "pdf" || /\.pdf(\?|$)/i.test(f.url) || f.resourceType === "raw";
    const openUrl = f.viewUrl || f.url;
    if (isPdf) {
      return `
        <div style="border:1px solid var(--border);border-radius:10px;padding:10px;background:var(--bg)">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px">
            <span style="font-size:13px;font-weight:700">📄 ${esc(f.name || `Dokumen ${idx + 1}.pdf`)}</span>
            <a class="btn sm" href="${esc(openUrl)}" target="_blank" rel="noopener">Buka PDF ↗</a>
          </div>
          <iframe src="${esc(f.url)}" style="width:100%;height:320px;border:1px solid var(--border);border-radius:8px;background:#fff"></iframe>
        </div>`;
    }
    return `
      <div style="border:1px solid var(--border);border-radius:10px;padding:8px;background:var(--bg)">
        <a href="${esc(openUrl)}" target="_blank" rel="noopener" title="Klik untuk perbesar di tab baru">
          <img src="${esc(f.url)}" referrerpolicy="no-referrer" alt="${esc(f.name || "Foto tugas")}" style="width:100%;max-height:380px;object-fit:contain;border-radius:8px;display:block;background:#fff" />
        </a>
        <div style="display:flex;justify-content:space-between;align-items:center;margin-top:6px;font-size:12px;color:var(--text-muted)">
          <span>${esc(f.name || `Halaman ${idx + 1}`)}</span>
          <a href="${esc(openUrl)}" target="_blank" rel="noopener" style="color:var(--primary);font-weight:600">Buka ukuran penuh ↗</a>
        </div>
      </div>`;
  }).join("");

  const el = document.createElement("div");
  el.id = "grade_tugas_modal";
  el.className = "qe-modal-backdrop";
  el.onclick = (e) => { if (e.target === el) closeGradeTugasModal(); };
  el.innerHTML = `
    <div class="qe-modal-box" style="max-width:680px;max-height:90vh;overflow-y:auto">
      <div class="qe-modal-header" style="margin-bottom:10px">
        <div>
          <h3 class="qe-modal-title">${esc(sub.nama)} (${esc(sub.kelas)})</h3>
          <div style="font-size:12.5px;color:var(--text-muted)">${esc(sub.email)}</div>
        </div>
        <button type="button" class="qe-modal-close" onclick="closeGradeTugasModal()" title="Tutup">✕</button>
      </div>

      ${sub.catatan_siswa ? `<div style="padding:10px 12px;background:var(--bg);border-radius:10px;font-size:13.5px;margin-bottom:12px"><b>Catatan siswa:</b> ${esc(sub.catatan_siswa)}</div>` : ""}

      <div style="display:flex;flex-direction:column;gap:12px;margin-bottom:16px">
        ${filesHtml}
      </div>

      <div style="border-top:1px solid var(--border);padding-top:14px">
        <div class="row" style="gap:12px">
          <div style="width:140px">
            <label style="margin-top:0">Nilai (0–100)</label>
            <input id="gr_nilai" type="number" min="0" max="100" value="${sub.nilai !== null && sub.nilai !== undefined ? esc(sub.nilai) : ""}" placeholder="0–100" />
          </div>
          <div style="flex:1;min-width:200px">
            <label style="margin-top:0">Catatan Guru (Opsional)</label>
            <input id="gr_catatan" type="text" value="${esc(sub.catatan_guru || "")}" placeholder="Misal: Langkah pengerjaan sudah tepat!" />
          </div>
        </div>
        <div class="row" style="margin-top:14px;justify-content:space-between;gap:8px">
          <button type="button" class="btn sm ghost" style="color:var(--danger)" onclick="hapusSubmissionAdmin('${esc(sub.id).replace(/'/g, "\\'")}')">Hapus Kiriman</button>
          <div class="row" style="gap:8px">
            <button type="button" class="btn ghost" onclick="closeGradeTugasModal()">Tutup</button>
            <button type="button" class="btn" id="gr_save_btn" onclick="simpanNilaiTugas('${esc(sub.id).replace(/'/g, "\\'")}')">Simpan Nilai</button>
          </div>
        </div>
      </div>
    </div>`;
  document.body.appendChild(el);
}

async function simpanNilaiTugas(subId) {
  const btn = document.getElementById("gr_save_btn");
  const nilaiRaw = document.getElementById("gr_nilai").value;
  const catatanGuru = document.getElementById("gr_catatan").value;
  if (btn) { btn.disabled = true; btn.textContent = "Menyimpan..."; }
  try {
    const res = await TugasAPI.grade(subId, nilaiRaw === "" ? null : Number(nilaiRaw), catatanGuru);
    if (res.submission) {
      const idx = tugasSubCache.findIndex((s) => s.id === subId);
      if (idx !== -1) tugasSubCache[idx] = res.submission;
    }
    closeGradeTugasModal();
    draw();
    toast("Nilai tugas tersimpan");
  } catch (e) {
    toast(e.message || "Gagal menyimpan nilai");
    if (btn) { btn.disabled = false; btn.textContent = "Simpan Nilai"; }
  }
}

async function hapusSubmissionAdmin(subId) {
  if (!confirm("Hapus kiriman tugas siswa ini?")) return;
  try {
    await TugasAPI.deleteSubmission(subId);
    tugasSubCache = tugasSubCache.filter((s) => s.id !== subId);
    closeGradeTugasModal();
    draw();
    toast("Kiriman dihapus");
  } catch (e) {
    toast(e.message || "Gagal menghapus kiriman");
  }
}