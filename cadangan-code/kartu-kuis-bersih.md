# Cadangan Kode Kartu Kuis (Desain Header Gambar Terpisah)

Simpanan desain kartu kuis dengan gambar `.art` terpisah di atas dan badan putih `.quiz-card-inner` di bawah (termasuk info Kelas & Topik).

## 1. JavaScript (`js/siswa/siswa-core.js` di dalam `cards()`)

```js
        const extVis = !isNative ? getExternalQuizVisual(x.link) : null;
        const linkedMateri = (D.materi || []).find(m => m.quizId === x.id && m.gambar && String(m.gambar).trim());
        const coverSrc = (x.gambar && String(x.gambar).trim()) || (linkedMateri && String(linkedMateri.gambar).trim()) || '';
        const art = getMateriArt({
            topik: x.topik || (linkedMateri && linkedMateri.topik) || 'umum',
            gambar: coverSrc
        });

        const topikId = typeof normalizeTopik === 'function' ? normalizeTopik(x.topik) : (x.topik || '');
        const topikLabel = (typeof TOPIK_MAP !== 'undefined' && TOPIK_MAP[topikId]) ? TOPIK_MAP[topikId] : '';
        const kelasLabel = x.kelas && x.kelas !== 'Semua' ? `Kelas ${x.kelas}` : '';
        const metaTop = [kelasLabel, topikLabel].filter(Boolean).join(' · ');

        const metaLeft = isNative
            ? `📝 ${soalCount} soal · ${estMenit === 'Bebas' ? 'Tanpa batas' : estMenit + ' menit'}`
            : `🌐 ${extVis.label} · Online`;

        const startLabel = isNative ? 'Kerjakan →' : 'Buka ↗';

        return `<div class="card card-quiz clickable" onclick="${handler}">
            <div class="art art-${art.topik}${art.isDefault ? ' default' : ''}">
                <img src="${esc(art.src)}" alt="${esc(x.judul)}" class="${art.isDefault ? 'is-default' : 'is-custom'}" loading="lazy" />
            </div>
            <div class="quiz-card-inner">
                ${metaTop ? `<div class="quiz-card-meta">${esc(metaTop)}</div>` : ''}
                <h3 class="quiz-card-title">${esc(x.judul)}</h3>
                <div class="quiz-card-foot-row">
                    <span class="quiz-foot-meta">${esc(metaLeft)}</span>
                    <span class="quiz-start-btn">${startLabel}</span>
                </div>
            </div>
        </div>`;
```

## 2. CSS (`css/siswa.css`)

```css
.card.card-quiz {
  position: relative;
  padding: 0;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  gap: 0;
}

.card.card-quiz .art {
  height: 136px;
}

.quiz-card-inner {
  padding: 18px 22px 20px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  flex: 1;
}

.quiz-card-meta {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--text-muted);
  line-height: 1.3;
}

@media (max-width: 600px) {
  .card.card-quiz .art { height: 116px; }
  .quiz-card-inner { padding: 14px 16px 16px; gap: 8px; }
}
```
