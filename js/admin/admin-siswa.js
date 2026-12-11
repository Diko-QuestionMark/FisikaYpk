/* Modul Data Siswa & Pengelolaan Kelas — Konsisten dengan Kartu Absensi */
let curMasterKls = null;
let siswaViewMode = "list"; // 'list' | 'edit'
let qSiswaCari = "";
let showIkonPicker = false;

const KELAS_MASCOTS = [
  "🦊", "🐬", "🦉", "🦁", "🦅", "🐺", "🐼", "🐯", "🐙", "🦋",
  "🪐", "🌍", "🌙", "☄️", "🚀", "⭐",
  "🍎", "🍊", "🍋", "🍉", "🍇", "🍓", "🍑", "🍍", "🥝", "🍒"
];

function getKelasList() {
  if (!D.daftar_kelas || !Array.isArray(D.daftar_kelas)) {
    D.daftar_kelas = [];
  }
  return D.daftar_kelas;
}

function getKelasMeta(k) {
  const s = String(k || "").trim();
  const clean = s.replace(/^kelas\s+/i, "").trim();
  let grade = "Lainnya";
  let order = 4;
  if (/^XII\b/i.test(clean)) { grade = "Kelas XII"; order = 3; }
  else if (/^XI\b/i.test(clean)) { grade = "Kelas XI"; order = 2; }
  else if (/^X\b/i.test(clean)) { grade = "Kelas X"; order = 1; }

  let code = clean.toUpperCase();
  const mPaket = clean.match(/^(XII|XI|X)[\s\-]*paket[\s\-]*(\d+)/i);
  const mHuruf = clean.match(/^(XII|XI|X)[\s\-]+([A-Z0-9]+)/i);
  if (mPaket) code = `${mPaket[1].toUpperCase()}-${mPaket[2]}`;
  else if (mHuruf) code = `${mHuruf[1].toUpperCase()}-${mHuruf[2].toUpperCase()}`;
  else code = clean.slice(0, 5).toUpperCase();

  let palette = { bg: "#f1f5f9", color: "#475569" };
  if (order === 1) {
    palette = { bg: "#e0f2fe", color: "#0369a1" }; // Semua Kelas X: biru langit
  } else if (order === 2) {
    palette = { bg: "#dcfce7", color: "#15803d" }; // Semua Kelas XI: hijau mint
  } else if (order === 3) {
    palette = { bg: "#f3e8ff", color: "#7e22ce" }; // Semua Kelas XII: ungu lavender
  }
  return { grade, order, code, clean, ...palette };
}

function getKelasIcon(k, idx = 0) {
  D.kelas_ikon = D.kelas_ikon || {};
  if (D.kelas_ikon[k]) return D.kelas_ikon[k];
  const meta = getKelasMeta(k);
  if (meta.order === 2) return "🪐";
  if (meta.order === 3) return "🌍";
  const defaultsX = ["🦊", "🐬", "🦉", "🦁", "🦅", "🐺"];
  const mHuruf = meta.clean.match(/^X[\s\-]+([A-Z])/i);
  const sub = mHuruf ? Math.max(0, mHuruf[1].toUpperCase().charCodeAt(0) - 65) : idx;
  return defaultsX[sub % defaultsX.length];
}

function setKelasIcon(kls, icon) {
  D.kelas_ikon = D.kelas_ikon || {};
  D.kelas_ikon[kls] = icon;
  showIkonPicker = false;
  save();
  draw();
  toast(`Ikon kelas diperbarui ${icon}`);
}

function bukaKelasSiswa(kls, mode = "list") {
  curMasterKls = kls;
  siswaViewMode = mode;
  qSiswaCari = "";
  showIkonPicker = false;
  draw();
}

function tambahKelas() {
  const raw = prompt("Masukkan nama kelas baru (contoh: X E atau XII D):");
  if (raw === null) return;
  const kls = raw.trim();
  if (!kls) return toast("Nama kelas tidak boleh kosong");
  const list = getKelasList();
  if (list.some((k) => k.toLowerCase() === kls.toLowerCase())) {
    return toast(`Kelas ${kls} sudah ada!`);
  }
  list.push(kls);
  D.daftar_kelas = list;
  D.kelas_siswa = D.kelas_siswa || {};
  if (!D.kelas_siswa[kls]) D.kelas_siswa[kls] = [];
  save();
  draw();
  toast(`Kelas ${kls} berhasil ditambahkan`);
}

async function hapusKelas(kls) {
  const siswa = (D.kelas_siswa || {})[kls] || [];
  const msg = siswa.length
    ? `Hapus kelas ${kls} beserta ${siswa.length} siswa dan putuskan semua akun Google-nya?`
    : `Hapus kelas ${kls}?`;
  if (!confirm(msg)) return;
  D.daftar_kelas = getKelasList().filter((k) => k !== kls);
  if (D.kelas_siswa && D.kelas_siswa[kls]) delete D.kelas_siswa[kls];
  if (D.kelas_ikon && D.kelas_ikon[kls]) delete D.kelas_ikon[kls];
  if (curMasterKls === kls) curMasterKls = null;
  save();
  if (typeof StudentAuth !== "undefined" && typeof StudentAuth.resetClass === "function") {
    try {
      await StudentAuth.resetClass(kls);
      studentAccountsCache = studentAccountsCache.filter(
        (a) => String(a.kelas || "").toLowerCase() !== String(kls || "").toLowerCase()
      );
    } catch (e) {}
  }
  draw();
  toast(`Kelas ${kls} dihapus & akun siswa diputus`);
}

function filterDaftarSiswa(val) {
  qSiswaCari = val || "";
  const box = document.getElementById("siswa_grid_list");
  if (!box || !curMasterKls) return;
  box.innerHTML = renderSiswaGrid(D.kelas_siswa[curMasterKls] || [], qSiswaCari);
}

function onSiswaMasterSearch(keyword) {
  const q = (keyword || "").toLowerCase().trim();
  const listEl = document.querySelector(".crud-card-list");
  if (!listEl) return;
  const cards = listEl.querySelectorAll(".crud-card");
  let visible = 0;
  cards.forEach((c) => {
    const label = c.getAttribute("data-kls-label") || "";
    const count = Number(c.getAttribute("data-kls-count") || 0);
    const students = (c.getAttribute("data-students") || "").split("\n").filter(Boolean);
    const klsMatch = label.toLowerCase().includes(q);
    const matched = q ? students.filter((s) => s.toLowerCase().includes(q)) : [];
    const match = !q || klsMatch || matched.length > 0;
    c.style.display = match ? "flex" : "none";
    if (match) visible++;
    const subEl = c.querySelector(".crud-card-sub");
    if (subEl) {
      if (q && matched.length > 0) {
        const preview = matched.slice(0, 2).join(", ") + (matched.length > 2 ? ` (+${matched.length - 2} lainnya)` : "");
        subEl.textContent = `Cocok: ${preview}`;
        subEl.style.color = "var(--primary-hover)";
      } else {
        subEl.textContent = count ? `${count} siswa terdaftar` : "Belum ada data siswa";
        subEl.style.color = "";
      }
    }
  });
  let emptyEl = document.getElementById("crud_search_empty");
  if (!emptyEl) {
    emptyEl = document.createElement("div");
    emptyEl.id = "crud_search_empty";
    emptyEl.className = "crud-empty";
    listEl.appendChild(emptyEl);
  }
  emptyEl.textContent = `Tidak ditemukan kelas atau siswa "${keyword}"`;
  emptyEl.style.display = visible === 0 && cards.length > 0 ? "block" : "none";
}

let studentAccountsCache = [];
let studentAccountsLoaded = false;
let studentAccountsLoading = false;
let studentAccountsError = false;

async function loadStudentAccounts(force = false, silent = false) {
  if (studentAccountsLoading || (studentAccountsLoaded && !force)) return;
  if (typeof StudentAuth === "undefined") return;
  studentAccountsLoading = true;
  studentAccountsError = false;
  if (!silent && tab === "siswa" && curMasterKls) draw();
  try {
    studentAccountsCache = await StudentAuth.listAccounts();
    studentAccountsLoaded = true;
    studentAccountsError = false;
  } catch (e) {
    studentAccountsError = true;
  } finally {
    studentAccountsLoading = false;
    if (tab === "siswa" && curMasterKls) draw();
  }
}

async function resetAkunSiswa(email, nama) {
  if (!confirm(`Putuskan akun Google (${email}) dari siswa ${nama}?`)) return;
  try {
    await StudentAuth.unlinkAccount({ email });
    studentAccountsCache = studentAccountsCache.filter((a) => a.email !== email);
    toast(`Akun ${nama} direset`);
    draw();
  } catch (e) {
    toast("Gagal mereset akun");
  }
}

function closePromoteModal() {
  const el = document.getElementById("promote_kelas_modal");
  if (el) el.remove();
  if (typeof AdminAutoSync !== "undefined") AdminAutoSync.flushPending();
}

function openPromoteKelasModal(fromKls) {
  closePromoteModal();
  const srcList = (D.kelas_siswa && D.kelas_siswa[fromKls]) || [];
  if (!srcList.length) return toast("Kelas ini belum memiliki siswa.");

  const targets = getKelasList().filter((k) => k !== fromKls);
  if (!targets.length) return toast("Buat kelas tujuan terlebih dahulu.");

  const labelFrom = /^kelas\b/i.test(fromKls) ? fromKls : `Kelas ${fromKls}`;
  const el = document.createElement("div");
  el.id = "promote_kelas_modal";
  el.className = "qe-modal-backdrop";
  el.onclick = (e) => { if (e.target === el) closePromoteModal(); };
  el.innerHTML = `
    <div class="qe-modal-box" style="max-width:480px">
      <div class="qe-modal-header" style="margin-bottom:10px">
        <h3 class="qe-modal-title">Pindahkan Siswa</h3>
        <button type="button" class="qe-modal-close" onclick="closePromoteModal()" title="Tutup">✕</button>
      </div>
      <div style="font-size:13px;color:var(--text-muted);margin-bottom:12px">
        Pilih siswa dari <b>${esc(labelFrom)}</b> yang akan dipindahkan (beserta akun Google-nya).
      </div>
      <label style="margin-top:0">Kelas Tujuan</label>
      <select id="promote_target_sel" style="margin-bottom:12px">
        ${targets.map((k) => {
          const cnt = ((D.kelas_siswa && D.kelas_siswa[k]) || []).length;
          const lbl = /^kelas\b/i.test(k) ? k : `Kelas ${k}`;
          return `<option value="${esc(k)}">${esc(lbl)}${cnt ? ` (${cnt} siswa)` : " (Kosong)"}</option>`;
        }).join("")}
      </select>
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px">
        <input type="text" id="promote_search" placeholder="Cari nama siswa..." style="flex:1;height:36px;padding:0 10px;font-size:13px">
        <button type="button" class="btn sm ghost" id="promote_toggle_all" style="white-space:nowrap">Pilih Semua</button>
      </div>
      <div id="promote_student_list" style="max-height:220px;overflow-y:auto;border:1px solid var(--border);border-radius:10px;padding:6px;background:var(--bg);display:flex;flex-direction:column;gap:4px">
        ${srcList.map((nama, idx) => `
          <label class="promote-row" data-name="${esc(nama.toLowerCase())}" style="display:flex;align-items:center;gap:8px;padding:6px 8px;border-radius:8px;cursor:pointer;margin:0;font-size:13.5px;font-weight:600;background:var(--surface);border:1px solid var(--border)">
            <input type="checkbox" class="promote-chk" value="${idx}" style="width:16px;height:16px;margin:0;flex-shrink:0">
            <span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(nama)}</span>
          </label>
        `).join("")}
      </div>
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:14px">
        <span id="promote_sel_count" style="font-size:12.5px;font-weight:700;color:var(--text-muted)">0 siswa dipilih</span>
        <div style="display:flex;gap:8px">
          <button type="button" class="btn ghost" onclick="closePromoteModal()">Batal</button>
          <button type="button" class="btn" id="promote_submit_btn" disabled>Pindahkan</button>
        </div>
      </div>
    </div>`;
  document.body.appendChild(el);

  const targetSel = el.querySelector("#promote_target_sel");
  const searchIn = el.querySelector("#promote_search");
  const toggleAllBtn = el.querySelector("#promote_toggle_all");
  const countEl = el.querySelector("#promote_sel_count");
  const submitBtn = el.querySelector("#promote_submit_btn");
  const chks = [...el.querySelectorAll(".promote-chk")];

  const updateCount = () => {
    const n = chks.filter((c) => c.checked).length;
    countEl.textContent = `${n} siswa dipilih`;
    submitBtn.disabled = n === 0;
    submitBtn.textContent = n ? `Pindahkan (${n})` : "Pindahkan";
    toggleAllBtn.textContent = n === chks.length ? "Batal Pilih" : "Pilih Semua";
  };

  chks.forEach((c) => { c.onchange = updateCount; });
  toggleAllBtn.onclick = () => {
    const allChecked = chks.every((c) => c.checked);
    chks.forEach((c) => {
      if (c.closest(".promote-row").style.display !== "none") c.checked = !allChecked;
    });
    updateCount();
  };
  searchIn.oninput = () => {
    const q = searchIn.value.toLowerCase().trim();
    el.querySelectorAll(".promote-row").forEach((row) => {
      row.style.display = !q || row.dataset.name.includes(q) ? "flex" : "none";
    });
  };

  submitBtn.onclick = async () => {
    const pickedIdx = new Set(chks.filter((c) => c.checked).map((c) => +c.value));
    if (!pickedIdx.size) return;
    const movedNames = srcList.filter((_, i) => pickedIdx.has(i));
    const remainNames = srcList.filter((_, i) => !pickedIdx.has(i));
    const toKls = targetSel.value;

    submitBtn.disabled = true;
    submitBtn.textContent = "Memindahkan...";

    D.kelas_siswa = D.kelas_siswa || {};
    const existingTarget = D.kelas_siswa[toKls] || [];
    const seen = new Set(existingTarget.map((n) => n.toLowerCase()));
    const mergedTarget = [...existingTarget];
    movedNames.forEach((n) => {
      if (!seen.has(n.toLowerCase())) {
        seen.add(n.toLowerCase());
        mergedTarget.push(n);
      }
    });
    D.kelas_siswa[toKls] = mergedTarget;
    D.kelas_siswa[fromKls] = remainNames;
    save();

    if (typeof StudentAuth !== "undefined") {
      try {
        await StudentAuth.promoteClass(fromKls, toKls, "merge", movedNames);
        studentAccountsLoaded = false;
      } catch (e) {}
    }

    closePromoteModal();
    draw();
    toast(`${movedNames.length} siswa dipindahkan ke ${toKls}`);
  };
}

async function kosongkanResetKelas(kls) {
  const cnt = ((D.kelas_siswa && D.kelas_siswa[kls]) || []).length;
  const label = /^kelas\b/i.test(kls) ? kls : `Kelas ${kls}`;
  if (!confirm(`Kosongkan ${cnt} siswa di ${label} dan putuskan semua akun Google-nya?`)) return;
  D.kelas_siswa = D.kelas_siswa || {};
  D.kelas_siswa[kls] = [];
  save();
  if (typeof StudentAuth !== "undefined") {
    try {
      await StudentAuth.resetClass(kls);
      studentAccountsCache = studentAccountsCache.filter(
        (a) => String(a.kelas || "").toLowerCase() !== String(kls || "").toLowerCase()
      );
    } catch (e) {}
  }
  draw();
  toast(`${label} dikosongkan & akun direset`);
}

function renderSiswaGrid(list, q) {
  const kw = String(q || "").toLowerCase().trim();
  const indexed = list.map((nama, idx) => ({ no: idx + 1, nama }));
  const filtered = kw ? indexed.filter((x) => x.nama.toLowerCase().includes(kw)) : indexed;
  if (!list.length) {
    return `<div style="padding:36px 20px;text-align:center;color:var(--text-muted);background:var(--bg);border:1.5px dashed var(--border);border-radius:12px">
      <div style="font-weight:700;color:var(--text);margin-bottom:6px">Belum ada siswa di kelas ini</div>
      <div style="font-size:13.5px;margin-bottom:14px">Klik tombol di bawah untuk menempel atau mengetik daftar nama siswa.</div>
      <button type="button" class="btn sm" onclick="siswaViewMode='edit';draw()">+ Isi Daftar Siswa</button>
    </div>`;
  }
  if (!filtered.length) {
    return `<div style="padding:24px;text-align:center;color:var(--text-muted);font-size:13.5px">Tidak ada nama siswa yang cocok dengan "${esc(q)}".</div>`;
  }
  if (!document.getElementById("siswa_acc_skel_style")) {
    const st = document.createElement("style");
    st.id = "siswa_acc_skel_style";
    st.textContent = `@keyframes siswaAccPulse{0%,100%{opacity:.45}50%{opacity:.95}}`;
    document.head.appendChild(st);
  }
  const isWaitingAcc = !studentAccountsLoaded && !studentAccountsError;
  const findAcc = (nama) => studentAccountsCache.find(
    (a) => String(a.kelas || "").toLowerCase() === String(curMasterKls || "").toLowerCase() &&
           String(a.nama || "").toLowerCase() === String(nama || "").toLowerCase()
  );
  const errorNotice = studentAccountsError
    ? `<div style="margin-bottom:10px;padding:9px 12px;border-radius:10px;background:#fef2f2;border:1px solid #fecaca;color:#b91c1c;font-size:12.5px;display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
        <span>Gagal memuat status akun siswa dari server.</span>
        <button type="button" class="btn sm ghost" onclick="loadStudentAccounts(true, false)">Muat ulang</button>
      </div>`
    : "";
  return `${errorNotice}<div style="display:grid;grid-template-columns:repeat(auto-fill, minmax(250px, 1fr));gap:8px">
    ${filtered.map((x) => {
      const acc = studentAccountsLoaded ? findAcc(x.nama) : null;
      const safeEmail = acc ? esc(acc.email).replace(/'/g, "\\'") : "";
      const safeNama = esc(x.nama).replace(/'/g, "\\'");
      const statusHtml = isWaitingAcc
        ? `<div style="margin-top:4px;height:11px;width:118px;border-radius:6px;background:var(--border);animation:siswaAccPulse 1.2s ease-in-out infinite" title="Memuat status akun..."></div>`
        : studentAccountsError
          ? `<div style="font-size:11.5px;color:var(--text-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis" title="Gagal memuat akun">Status tidak tersedia</div>`
          : `<div style="font-size:11.5px;color:${acc ? "#0284c7" : "var(--text-muted)"};white-space:nowrap;overflow:hidden;text-overflow:ellipsis" title="${acc ? esc(acc.email) : "Belum terhubung"}">${acc ? esc(acc.email) : "Belum terhubung"}</div>`;
      return `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:9px 12px;background:var(--bg);border:1px solid var(--border);border-radius:10px;font-size:13.5px">
        <div style="display:flex;align-items:center;gap:10px;min-width:0;flex:1">
          <span style="min-width:24px;height:24px;border-radius:7px;background:var(--surface);border:1px solid var(--border);color:var(--text-muted);font-size:11.5px;font-weight:700;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0">${x.no}</span>
          <div style="min-width:0;flex:1">
            <div style="font-weight:600;color:var(--text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis" title="${esc(x.nama)}">${esc(x.nama)}</div>
            ${statusHtml}
          </div>
        </div>
        ${acc ? `<button type="button" class="btn sm ghost" style="padding:4px 8px;font-size:11.5px;color:var(--danger);flex-shrink:0" onclick="resetAkunSiswa('${safeEmail}','${safeNama}')" title="Putuskan akun Google">Reset</button>` : ""}
      </div>`;
    }).join("")}
  </div>`;
}

function pSiswa() {
  D.kelas_siswa = D.kelas_siswa || {};
  const klsList = [...getKelasList()].sort((a, b) => {
    const ma = getKelasMeta(a);
    const mb = getKelasMeta(b);
    if (ma.order !== mb.order) return ma.order - mb.order;
    return ma.clean.localeCompare(mb.clean, "id", { numeric: true });
  });

  /* LEVEL 1: Daftar Kelas (Kartu konsisten dengan Absensi) */
  if (!curMasterKls) {
    if (!studentAccountsLoaded && !studentAccountsLoading) {
      setTimeout(() => loadStudentAccounts(false, true), 0);
    }
    const cards = klsList
      .map((k, idx) => {
        const students = D.kelas_siswa[k] || [];
        const count = students.length;
        const safeK = esc(k).replace(/'/g, "\\'");
        const labelK = /^kelas\b/i.test(k) ? k : `Kelas ${k}`;
        const meta = getKelasMeta(k);
        return `
          <div class="crud-card has-thumb" style="cursor:pointer" data-kls-label="${esc(labelK)}" data-kls-count="${count}" data-students="${esc(students.join("\n"))}" onclick="bukaKelasSiswa('${safeK}','list')">
            <div class="crud-thumb" style="background:${meta.bg};font-size:30px">${getKelasIcon(k, idx)}</div>
            <div class="crud-card-main">
              <div class="crud-card-left">
                <h3 class="crud-card-title">${esc(labelK)}</h3>
                <div class="crud-card-sub">${count ? `${count} siswa terdaftar` : "Belum ada data siswa"}</div>
              </div>
              <div class="crud-actions" onclick="event.stopPropagation()">
                <div class="crud-menu-wrap">
                  <button type="button" class="crud-menu-btn" onclick="toggleCrudMenu(this,event)" title="Aksi" aria-label="Menu aksi">${ICON_MORE}</button>
                  <div class="crud-menu-pop">
                    <button type="button" class="crud-menu-item" onclick="closeCrudMenus();bukaKelasSiswa('${safeK}','edit')">✏️ Edit Siswa</button>
                    ${count ? `<button type="button" class="crud-menu-item" onclick="closeCrudMenus();openPromoteKelasModal('${safeK}')">↗️ Pindahkan Siswa</button>` : ""}
                    ${count ? `<button type="button" class="crud-menu-item" onclick="closeCrudMenus();kosongkanResetKelas('${safeK}')">🧹 Kosongkan &amp; Reset</button>` : ""}
                    <button type="button" class="crud-menu-item danger" onclick="closeCrudMenus();hapusKelas('${safeK}')">🗑️ Hapus Kelas</button>
                  </div>
                </div>
              </div>
            </div>
          </div>`;
      })
      .join("");

    return `
      ${renderBreadcrumb([{ label: "Data Siswa" }])}
      <div class="crud-header">
        <div class="crud-search-wrap">
          ${ICON_SEARCH}
          <input type="text" class="crud-search-input" placeholder="Cari nama kelas atau siswa..." oninput="onSiswaMasterSearch(this.value)" />
        </div>
        <button class="crud-btn-add" onclick="tambahKelas()">${ICON_PLUS} Tambah Kelas</button>
      </div>
      <div class="crud-card-list">
        ${cards || `<div class="crud-empty">Belum ada kelas. Klik tombol <b>+ Tambah Kelas</b> untuk menambahkan.</div>`}
      </div>
    `;
  }

  /* LEVEL 2: Detail & Editor Siswa per Kelas */
  if (siswaViewMode === "list" && !studentAccountsLoaded && !studentAccountsLoading) {
    setTimeout(() => loadStudentAccounts(false), 0);
  }
  const meta = getKelasMeta(curMasterKls);
  const list = D.kelas_siswa[curMasterKls] || [];
  const klsLabel = /^kelas\b/i.test(curMasterKls) ? curMasterKls : `Kelas ${curMasterKls}`;
  const safeCur = esc(curMasterKls).replace(/'/g, "\\'");

  const bodyHtml = siswaViewMode === "edit"
    ? `
      <p class="sub" style="margin:0 0 10px;font-size:13.5px">Ketik atau tempel daftar nama siswa (satu nama per baris).</p>
      <textarea id="master_text" style="min-height:320px;font-family:inherit;line-height:1.65" placeholder="Contoh:&#10;Angel Natalia&#10;Anggun Aulia">${esc(list.join("\n"))}</textarea>
      <div class="row" style="margin-top:14px;gap:8px">
        <button type="button" class="btn" onclick="saveMasterSiswa()">Simpan Daftar Siswa</button>
        <button type="button" class="btn ghost" onclick="siswaViewMode='list';draw()">Batal</button>
      </div>`
    : `
      ${list.length ? `
        <div style="margin-bottom:12px">
          <div class="crud-search-wrap" style="max-width:100%">
            ${ICON_SEARCH}
            <input type="text" class="crud-search-input" value="${esc(qSiswaCari)}" placeholder="Cari nama siswa di ${esc(klsLabel)}..." oninput="filterDaftarSiswa(this.value)" />
          </div>
        </div>` : ""}
      <div id="siswa_grid_list">${renderSiswaGrid(list, qSiswaCari)}</div>`;

  return `
    ${renderBreadcrumb([
      { label: "Data Siswa", onClick: "curMasterKls=null;showIkonPicker=false;draw()" },
      { label: klsLabel },
    ])}
    <div class="panel">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding-bottom:14px;margin-bottom:16px;border-bottom:1px solid var(--border)">
        <div style="display:flex;align-items:center;gap:12px;min-width:0">
          <button type="button" onclick="showIkonPicker=!showIkonPicker;draw()" title="Klik untuk ganti ikon maskot kelas" style="width:46px;height:46px;border-radius:12px;background:${meta.bg};border:1.5px solid ${showIkonPicker ? "var(--primary)" : "transparent"};display:flex;align-items:center;justify-content:center;font-size:24px;flex-shrink:0;cursor:pointer">${getKelasIcon(curMasterKls)}</button>
          <div>
            <h3 style="margin:0;font-size:18px;line-height:1.25">${esc(klsLabel)}</h3>
            <div style="font-size:13px;color:var(--text-muted);font-weight:600;margin-top:2px">${list.length} siswa terdaftar · <a href="javascript:void(0)" onclick="showIkonPicker=!showIkonPicker;draw()" style="color:var(--primary);text-decoration:none">Ganti ikon</a></div>
          </div>
        </div>
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
          <div style="display:inline-flex;background:var(--bg);padding:3px;border-radius:10px;border:1px solid var(--border)">
            <button type="button" onclick="siswaViewMode='list';draw()" style="border:0;border-radius:7px;padding:6px 12px;font:inherit;font-size:12.5px;font-weight:700;cursor:pointer;background:${siswaViewMode === "list" ? "var(--surface)" : "transparent"};color:${siswaViewMode === "list" ? "var(--text)" : "var(--text-muted)"};box-shadow:${siswaViewMode === "list" ? "0 1px 3px rgba(0,0,0,0.08)" : "none"}">Daftar</button>
            <button type="button" onclick="siswaViewMode='edit';draw()" style="border:0;border-radius:7px;padding:6px 12px;font:inherit;font-size:12.5px;font-weight:700;cursor:pointer;background:${siswaViewMode === "edit" ? "var(--surface)" : "transparent"};color:${siswaViewMode === "edit" ? "var(--text)" : "var(--text-muted)"};box-shadow:${siswaViewMode === "edit" ? "0 1px 3px rgba(0,0,0,0.08)" : "none"}">Edit</button>
          </div>
          <button type="button" class="crud-btn-icon del" onclick="hapusKelas('${safeCur}')" title="Hapus Kelas">${ICON_TRASH}</button>
        </div>
      </div>
      ${showIkonPicker ? `
        <div style="margin-bottom:16px;padding:12px 14px;background:var(--bg);border:1px solid var(--border);border-radius:12px">
          <div style="font-size:12px;font-weight:700;color:var(--text-muted);margin-bottom:8px">Pilih Maskot Kelas (Hewan, Planet &amp; Buah):</div>
          <div style="display:flex;flex-wrap:wrap;gap:6px">
            ${KELAS_MASCOTS.map((ic) => {
              const isSel = getKelasIcon(curMasterKls) === ic;
              return `<button type="button" onclick="setKelasIcon('${safeCur}','${ic}')" style="width:38px;height:38px;border-radius:10px;border:1.5px solid ${isSel ? "var(--primary)" : "var(--border)"};background:${isSel ? "var(--primary-soft)" : "var(--surface)"};font-size:20px;display:inline-flex;align-items:center;justify-content:center;cursor:pointer">${ic}</button>`;
            }).join("")}
          </div>
        </div>` : ""}
      ${bodyHtml}
    </div>`;
}

async function saveMasterSiswa() {
  const raw = $("#master_text").value;
  const lines = raw
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  D.kelas_siswa = D.kelas_siswa || {};
  const kls = curMasterKls;
  const prevLines = Array.isArray(D.kelas_siswa[kls]) ? D.kelas_siswa[kls] : [];
  const nextSet = new Set(lines.map((n) => n.toLowerCase()));
  const removedNames = prevLines.filter((n) => !nextSet.has(String(n || "").trim().toLowerCase()));

  D.kelas_siswa[kls] = lines;
  siswaViewMode = "list";
  save();

  if (removedNames.length && typeof StudentAuth !== "undefined" && typeof StudentAuth.unlinkAccount === "function") {
    const removedSet = new Set(removedNames.map((n) => String(n || "").trim().toLowerCase()));
    const klsLow = String(kls || "").toLowerCase();
    const toUnlink = studentAccountsCache.filter(
      (a) => String(a.kelas || "").toLowerCase() === klsLow && removedSet.has(String(a.nama || "").trim().toLowerCase())
    );
    for (const acc of toUnlink) {
      try {
        await StudentAuth.unlinkAccount({ email: acc.email });
        studentAccountsCache = studentAccountsCache.filter((a) => a.email !== acc.email);
      } catch (e) {}
    }
  }

  toast("Daftar siswa tersimpan");
  draw();
}