/* =====================================================
   SISWA-SIMULASI.JS — Lab Simulasi Fisika Interaktif
   Bergantung pada: wrapMain (siswa-core.js)
   ===================================================== */

let simActive = 'kincir';
let simRafId = null;

function stopSimLoop() {
    if (simRafId) {
        cancelAnimationFrame(simRafId);
        simRafId = null;
    }
}

function simulasi(sub) {
    stopSimLoop();
    if (sub && ['kincir', 'glbb', 'energi'].includes(sub)) {
        simActive = sub;
    }
    const app = wrapMain();
    app.innerHTML = `
        <div class="sim-page">
            <div class="sim-head">
                <div>
                    <h1 style="margin:0 0 4px;font-size:24px;font-weight:800;color:var(--text)">Simulasi Fisika</h1>
                    <p style="margin:0;color:var(--text-muted);font-size:14.5px">Ubah parameter dan amati langsung bagaimana konsep fisika bekerja.</p>
                </div>
            </div>

            <div class="sim-tabs" role="tablist">
                <button type="button" class="sim-tab${simActive === 'kincir' ? ' active' : ''}" onclick="switchSim('kincir')">🌬️ Kincir Angin</button>
                <button type="button" class="sim-tab${simActive === 'glbb' ? ' active' : ''}" onclick="switchSim('glbb')">🚗 Gerak Lurus (GLB/GLBB)</button>
                <button type="button" class="sim-tab${simActive === 'energi' ? ' active' : ''}" onclick="switchSim('energi')">⚡ Kekekalan Energi</button>
            </div>

            <div id="sim_stage" class="sim-stage"></div>
        </div>
    `;
    renderSimStage();
}

function switchSim(key) {
    simActive = key;
    document.querySelectorAll('.sim-tab').forEach(btn => {
        btn.classList.toggle('active', btn.getAttribute('onclick') === `switchSim('${key}')`);
    });
    stopSimLoop();
    renderSimStage();
}

function renderSimStage() {
    const stage = document.getElementById('sim_stage');
    if (!stage) return;
    if (simActive === 'kincir') return renderSimKincir(stage);
    if (simActive === 'glbb') return renderSimGLBB(stage);
    if (simActive === 'energi') return renderSimEnergi(stage);
}

/* -----------------------------------------------------
   1. SIMULASI KINCIR ANGIN (ENERGI TERBARUKAN)
----------------------------------------------------- */
function renderSimKincir(stage) {
    stage.innerHTML = `
        <div class="sim-grid">
            <div class="sim-canvas-card">
                <canvas id="sim_canvas" width="640" height="360"></canvas>
                <div class="sim-formula">P = ½ · ρ · A · v³ · Cₚ &nbsp;(ρ = 1,225 kg/m³)</div>
            </div>
            <div class="sim-ctrl-card">
                <h3 class="sim-ctrl-title">Parameter Turbin Angin</h3>

                <div class="sim-slider-row">
                    <div class="sim-slider-head">
                        <span>Kecepatan Angin (v)</span>
                        <b id="val_v">8 m/s</b>
                    </div>
                    <input type="range" id="in_v" min="2" max="20" step="0.5" value="8">
                </div>

                <div class="sim-slider-row">
                    <div class="sim-slider-head">
                        <span>Panjang Bilah (r)</span>
                        <b id="val_r">15 m</b>
                    </div>
                    <input type="range" id="in_r" min="5" max="30" step="1" value="15">
                </div>

                <div class="sim-slider-row">
                    <div class="sim-slider-head">
                        <span>Efisiensi Turbin (Cₚ)</span>
                        <b id="val_cp">35%</b>
                    </div>
                    <input type="range" id="in_cp" min="20" max="45" step="1" value="35">
                </div>

                <div class="sim-metrics">
                    <div class="sim-metric">
                        <span>Daya Listrik</span>
                        <b id="out_power">0 kW</b>
                    </div>
                    <div class="sim-metric">
                        <span>Putaran</span>
                        <b id="out_rpm">0 RPM</b>
                    </div>
                    <div class="sim-metric">
                        <span>Luas Sapuan (A)</span>
                        <b id="out_area">0 m²</b>
                    </div>
                    <div class="sim-metric">
                        <span>Setara Daya</span>
                        <b id="out_homes">0 rumah</b>
                    </div>
                </div>
            </div>
        </div>
    `;

    const canvas = document.getElementById('sim_canvas');
    const ctx = canvas.getContext('2d');
    const inV = document.getElementById('in_v');
    const inR = document.getElementById('in_r');
    const inCp = document.getElementById('in_cp');

    let angle = 0;
    let lastTs = performance.now();
    const gusts = Array.from({ length: 8 }, (_, idx) => ({
        x: Math.random() * 640,
        y: 36 + idx * 36 + Math.random() * 14,
        len: 36 + Math.random() * 44
    }));

    function updateReadout() {
        const v = parseFloat(inV.value);
        const r = parseFloat(inR.value);
        const cp = parseFloat(inCp.value) / 100;
        const area = Math.PI * r * r;
        const powerW = 0.5 * 1.225 * area * Math.pow(v, 3) * cp;
        const powerKW = powerW / 1000;
        const rpm = Math.round((v * 60 * 4.5) / (2 * Math.PI * r));
        const homes = Math.max(0, Math.round(powerKW / 1.3));

        document.getElementById('val_v').textContent = `${v} m/s`;
        document.getElementById('val_r').textContent = `${r} m`;
        document.getElementById('val_cp').textContent = `${Math.round(cp * 100)}%`;
        document.getElementById('out_power').textContent = powerKW >= 100 ? `${Math.round(powerKW)} kW` : `${powerKW.toFixed(1)} kW`;
        document.getElementById('out_rpm').textContent = `${rpm} RPM`;
        document.getElementById('out_area').textContent = `${Math.round(area)} m²`;
        document.getElementById('out_homes').textContent = `${homes} rumah`;
        return { v, r };
    }

    function frame(now) {
        if (!document.getElementById('sim_canvas')) { simRafId = null; return; }
        const dt = Math.min(0.05, (now - lastTs) / 1000);
        lastTs = now;

        const { v, r } = updateReadout();
        const omega = (v * 4.5) / r;
        angle += omega * dt;

        ctx.clearRect(0, 0, 640, 360);

        // Langit & tanah bersih
        const sky = ctx.createLinearGradient(0, 0, 0, 310);
        sky.addColorStop(0, '#e0f2fe');
        sky.addColorStop(1, '#f8fafc');
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, 640, 310);

        ctx.fillStyle = '#dcfce7';
        ctx.fillRect(0, 310, 640, 50);
        ctx.fillStyle = '#86efac';
        ctx.fillRect(0, 310, 640, 3);

        // Garis angin
        ctx.strokeStyle = 'rgba(8, 145, 178, 0.25)';
        ctx.lineWidth = 2;
        ctx.lineCap = 'round';
        gusts.forEach(g => {
            g.x += v * 18 * dt;
            if (g.x > 660) g.x = -g.len - 20;
            ctx.beginPath();
            ctx.moveTo(g.x, g.y);
            ctx.lineTo(g.x + g.len, g.y);
            ctx.stroke();
        });

        // Tiang turbin
        const hubX = 320;
        const hubY = 165;
        ctx.fillStyle = '#cbd5e1';
        ctx.beginPath();
        ctx.moveTo(hubX - 7, hubY);
        ctx.lineTo(hubX + 7, hubY);
        ctx.lineTo(hubX + 13, 312);
        ctx.lineTo(hubX - 13, 312);
        ctx.closePath();
        ctx.fill();

        // 3 Bilah berputar
        const bladePx = 42 + (r / 30) * 78;
        ctx.save();
        ctx.translate(hubX, hubY);
        ctx.rotate(angle);
        for (let b = 0; b < 3; b++) {
            ctx.save();
            ctx.rotate((b * 2 * Math.PI) / 3);
            ctx.fillStyle = '#ffffff';
            ctx.strokeStyle = '#64748b';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.quadraticCurveTo(9, -bladePx * 0.35, 3, -bladePx);
            ctx.lineTo(-2, -bladePx);
            ctx.quadraticCurveTo(-5, -bladePx * 0.35, 0, 0);
            ctx.fill();
            ctx.stroke();
            ctx.restore();
        }
        ctx.restore();

        // Hub tengah
        ctx.fillStyle = '#0891b2';
        ctx.beginPath();
        ctx.arc(hubX, hubY, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(hubX, hubY, 4, 0, Math.PI * 2);
        ctx.fill();

        simRafId = requestAnimationFrame(frame);
    }

    inV.oninput = updateReadout;
    inR.oninput = updateReadout;
    inCp.oninput = updateReadout;
    simRafId = requestAnimationFrame(frame);
}

/* -----------------------------------------------------
   2. SIMULASI GERAK LURUS (GLB & GLBB)
----------------------------------------------------- */
function renderSimGLBB(stage) {
    stage.innerHTML = `
        <div class="sim-grid">
            <div class="sim-canvas-card">
                <canvas id="sim_canvas" width="640" height="360"></canvas>
                <div class="sim-formula">vₜ = v₀ + a·t &nbsp;|&nbsp; s = v₀·t + ½·a·t²</div>
            </div>
            <div class="sim-ctrl-card">
                <h3 class="sim-ctrl-title">Parameter Gerak Benda</h3>

                <div class="sim-slider-row">
                    <div class="sim-slider-head">
                        <span>Kecepatan Awal (v₀)</span>
                        <b id="val_v0">6 m/s</b>
                    </div>
                    <input type="range" id="in_v0" min="0" max="25" step="1" value="6">
                </div>

                <div class="sim-slider-row">
                    <div class="sim-slider-head">
                        <span>Percepatan (a)</span>
                        <b id="val_a">2 m/s²</b>
                    </div>
                    <input type="range" id="in_a" min="-4" max="6" step="0.5" value="2">
                </div>

                <div class="sim-btn-row">
                    <button type="button" class="btn sm" id="btn_play">▶ Mulai</button>
                    <button type="button" class="btn sm ghost" id="btn_reset">↺ Reset</button>
                </div>

                <div class="sim-metrics">
                    <div class="sim-metric">
                        <span>Jenis Gerak</span>
                        <b id="out_type">GLBB Dipercepat</b>
                    </div>
                    <div class="sim-metric">
                        <span>Waktu (t)</span>
                        <b id="out_t">0.0 s</b>
                    </div>
                    <div class="sim-metric">
                        <span>Kecepatan (vₜ)</span>
                        <b id="out_vt">6.0 m/s</b>
                    </div>
                    <div class="sim-metric">
                        <span>Jarak (s)</span>
                        <b id="out_s">0.0 m</b>
                    </div>
                </div>
            </div>
        </div>
    `;

    const canvas = document.getElementById('sim_canvas');
    const ctx = canvas.getContext('2d');
    const inV0 = document.getElementById('in_v0');
    const inA = document.getElementById('in_a');
    const btnPlay = document.getElementById('btn_play');
    const btnReset = document.getElementById('btn_reset');

    let playing = false;
    let t = 0;
    let lastTs = performance.now();

    function getPhysics() {
        const v0 = parseFloat(inV0.value);
        const a = parseFloat(inA.value);
        const vt = v0 + a * t;
        const s = Math.max(0, v0 * t + 0.5 * a * t * t);
        const type = a === 0 ? 'GLB' : (a > 0 ? 'GLBB Dipercepat' : 'GLBB Diperlambat');
        return { v0, a, vt, s, type };
    }

    function updateReadout() {
        const { v0, a, vt, s, type } = getPhysics();
        document.getElementById('val_v0').textContent = `${v0} m/s`;
        document.getElementById('val_a').textContent = `${a} m/s²`;
        document.getElementById('out_type').textContent = type;
        document.getElementById('out_t').textContent = `${t.toFixed(1)} s`;
        document.getElementById('out_vt').textContent = `${vt.toFixed(1)} m/s`;
        document.getElementById('out_s').textContent = `${s.toFixed(1)} m`;
    }

    function frame(now) {
        if (!document.getElementById('sim_canvas')) { simRafId = null; return; }
        const dt = Math.min(0.05, (now - lastTs) / 1000);
        lastTs = now;

        const aVal = parseFloat(inA.value);
        const v0Val = parseFloat(inV0.value);
        if (playing) {
            t += dt;
            const curS = v0Val * t + 0.5 * aVal * t * t;
            const curV = v0Val + aVal * t;
            if (curS >= 200 || (aVal < 0 && curV <= 0)) {
                playing = false;
                btnPlay.textContent = '▶ Mulai';
            }
        }
        updateReadout();

        const { s } = getPhysics();
        ctx.clearRect(0, 0, 640, 360);

        // Langit
        ctx.fillStyle = '#f0f9ff';
        ctx.fillRect(0, 0, 640, 230);

        // Jalan aspal
        ctx.fillStyle = '#334155';
        ctx.fillRect(0, 230, 640, 80);
        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(0, 310, 640, 50);

        // Marka jalan & skala 0m - 200m
        ctx.fillStyle = '#94a3b8';
        ctx.font = '600 12px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        for (let m = 0; m <= 200; m += 40) {
            const x = 40 + (m / 200) * 560;
            ctx.fillStyle = '#cbd5e1';
            ctx.fillRect(x - 1, 224, 2, 10);
            ctx.fillStyle = '#475569';
            ctx.fillText(`${m} m`, x, 334);
        }
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 3;
        ctx.setLineDash([16, 14]);
        ctx.beginPath();
        ctx.moveTo(0, 270);
        ctx.lineTo(640, 270);
        ctx.stroke();
        ctx.setLineDash([]);

        // Mobil
        const carX = 40 + (Math.min(200, s) / 200) * 560;
        const carY = 232;
        ctx.fillStyle = '#0891b2';
        ctx.beginPath();
        ctx.roundRect(carX - 24, carY - 18, 48, 22, 6);
        ctx.fill();
        ctx.fillStyle = '#bae6fd';
        ctx.beginPath();
        ctx.roundRect(carX - 14, carY - 30, 28, 14, 4);
        ctx.fill();
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(carX - 14, carY + 5, 7, 0, Math.PI * 2);
        ctx.arc(carX + 14, carY + 5, 7, 0, Math.PI * 2);
        ctx.fill();

        simRafId = requestAnimationFrame(frame);
    }

    btnPlay.onclick = () => {
        if (!playing) {
            const { s, vt, a } = getPhysics();
            if (s >= 200 || (a < 0 && vt <= 0)) t = 0;
        }
        playing = !playing;
        btnPlay.textContent = playing ? '⏸ Jeda' : '▶ Mulai';
    };
    btnReset.onclick = () => {
        playing = false;
        t = 0;
        btnPlay.textContent = '▶ Mulai';
        updateReadout();
    };
    inV0.oninput = () => { if (!playing) t = 0; updateReadout(); };
    inA.oninput = () => { if (!playing) t = 0; updateReadout(); };
    simRafId = requestAnimationFrame(frame);
}

/* -----------------------------------------------------
   3. SIMULASI KEKEKALAN ENERGI (BANDUL)
----------------------------------------------------- */
function renderSimEnergi(stage) {
    stage.innerHTML = `
        <div class="sim-grid">
            <div class="sim-canvas-card">
                <canvas id="sim_canvas" width="640" height="360"></canvas>
                <div class="sim-formula">Eₚ = m·g·h &nbsp;|&nbsp; Eₖ = ½·m·v² &nbsp;|&nbsp; Eₘ = Eₚ + Eₖ</div>
            </div>
            <div class="sim-ctrl-card">
                <h3 class="sim-ctrl-title">Parameter Bandul</h3>

                <div class="sim-slider-row">
                    <div class="sim-slider-head">
                        <span>Massa Benda (m)</span>
                        <b id="val_m">2 kg</b>
                    </div>
                    <input type="range" id="in_m" min="1" max="10" step="1" value="2">
                </div>

                <div class="sim-slider-row">
                    <div class="sim-slider-head">
                        <span>Sudut Awal (θ₀)</span>
                        <b id="val_th">40°</b>
                    </div>
                    <input type="range" id="in_th" min="10" max="60" step="2" value="40">
                </div>

                <div class="sim-slider-row">
                    <div class="sim-slider-head">
                        <span>Panjang Tali (L)</span>
                        <b id="val_l">2.0 m</b>
                    </div>
                    <input type="range" id="in_l" min="1" max="4" step="0.2" value="2">
                </div>

                <div class="sim-btn-row">
                    <button type="button" class="btn sm" id="btn_play_e">⏸ Jeda</button>
                    <button type="button" class="btn sm ghost" id="btn_reset_e">↺ Reset</button>
                </div>

                <div class="sim-metrics">
                    <div class="sim-metric">
                        <span>Energi Potensial (Eₚ)</span>
                        <b id="out_ep">0 J</b>
                    </div>
                    <div class="sim-metric">
                        <span>Energi Kinetik (Eₖ)</span>
                        <b id="out_ek">0 J</b>
                    </div>
                    <div class="sim-metric" style="grid-column:span 2">
                        <span>Energi Mekanik Total (Eₘ)</span>
                        <b id="out_em">0 J</b>
                    </div>
                </div>
            </div>
        </div>
    `;

    const canvas = document.getElementById('sim_canvas');
    const ctx = canvas.getContext('2d');
    const inM = document.getElementById('in_m');
    const inTh = document.getElementById('in_th');
    const inL = document.getElementById('in_l');
    const btnPlay = document.getElementById('btn_play_e');
    const btnReset = document.getElementById('btn_reset_e');

    let playing = true;
    let t = 0;
    let lastTs = performance.now();
    const g = 9.8;

    function frame(now) {
        if (!document.getElementById('sim_canvas')) { simRafId = null; return; }
        const dt = Math.min(0.05, (now - lastTs) / 1000);
        lastTs = now;

        const m = parseFloat(inM.value);
        const th0 = (parseFloat(inTh.value) * Math.PI) / 180;
        const L = parseFloat(inL.value);
        const w = Math.sqrt(g / L);

        if (playing) t += dt;
        const theta = th0 * Math.cos(w * t);
        const hMax = L * (1 - Math.cos(th0));
        const h = L * (1 - Math.cos(theta));
        const em = m * g * hMax;
        const ep = m * g * h;
        const ek = Math.max(0, em - ep);

        document.getElementById('val_m').textContent = `${m} kg`;
        document.getElementById('val_th').textContent = `${inTh.value}°`;
        document.getElementById('val_l').textContent = `${L.toFixed(1)} m`;
        document.getElementById('out_ep').textContent = `${ep.toFixed(1)} J`;
        document.getElementById('out_ek').textContent = `${ek.toFixed(1)} J`;
        document.getElementById('out_em').textContent = `${em.toFixed(1)} J`;

        ctx.clearRect(0, 0, 640, 360);
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(0, 0, 640, 360);

        const pivotX = 240;
        const pivotY = 44;
        const ropePx = 70 + (L / 4) * 165;
        const bobX = pivotX + ropePx * Math.sin(theta);
        const bobY = pivotY + ropePx * Math.cos(theta);

        // Titik gantung
        ctx.fillStyle = '#334155';
        ctx.fillRect(pivotX - 44, pivotY - 8, 88, 8);

        // Tali
        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(pivotX, pivotY);
        ctx.lineTo(bobX, bobY);
        ctx.stroke();

        // Bola bandul
        const radius = 14 + (m / 10) * 10;
        ctx.fillStyle = '#0891b2';
        ctx.beginPath();
        ctx.arc(bobX, bobY, radius, 0, Math.PI * 2);
        ctx.fill();

        // Bar Ep & Ek di kanan canvas
        const barBaseY = 290;
        const barMaxH = 190;
        const epH = em > 0 ? (ep / em) * barMaxH : 0;
        const ekH = em > 0 ? (ek / em) * barMaxH : 0;

        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(470, barBaseY - barMaxH, 36, barMaxH);
        ctx.fillRect(530, barBaseY - barMaxH, 36, barMaxH);

        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(470, barBaseY - epH, 36, epH);
        ctx.fillStyle = '#0891b2';
        ctx.fillRect(530, barBaseY - ekH, 36, ekH);

        ctx.fillStyle = '#334155';
        ctx.font = '700 13px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('Ep', 488, 312);
        ctx.fillText('Ek', 548, 312);

        simRafId = requestAnimationFrame(frame);
    }

    btnPlay.onclick = () => {
        playing = !playing;
        btnPlay.textContent = playing ? '⏸ Jeda' : '▶ Mulai';
    };
    btnReset.onclick = () => {
        t = 0;
    };
    simRafId = requestAnimationFrame(frame);
}
