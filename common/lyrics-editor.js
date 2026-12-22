// こもれね 歌詞合わせツール（受付ページと、歌詞の変更ツールで共通）
//
// 使い方：
//   const editor = KomoLyrics.mount(要素, { lyrics: "前の歌詞（あれば）", audioUrl: "曲のURL（あれば）" });
//   editor.getLyrics()  … 保存する形（時間つきの行は [1:05.30]歌詞 の形）
//   editor.setAudio(url) … 曲をあとから入れる
//
// 歌詞の保存の形（1行ずつ）：
//   [0:05.20]1行目の歌詞     ← 時間つき（曲に合わせて表示）
//   2行目の歌詞               ← 時間なし（時間がひとつもない曲は、スクロールで全部読める表示）

(function () {
  const CSS = `
  .kl { font-size: 15px; }
  .kl * { box-sizing: border-box; }
  .kl-step { background: #1F2C24; border-radius: 16px; padding: 14px; margin-top: 12px; }
  .kl-step h4 { margin: 0 0 4px; font-size: 14px; color: #F3EEDF; }
  .kl-step p { margin: 0 0 10px; font-size: 12px; color: #B5B19C; line-height: 1.6; }
  .kl textarea { width: 100%; min-height: 180px; background: #16211B; border: 1px solid #2E3D33; border-radius: 12px;
    color: #F3EEDF; font: inherit; font-size: 16px; padding: 10px 12px; outline: none; resize: vertical; line-height: 1.7; }
  .kl button { font: inherit; cursor: pointer; }
  .kl-btn { border: 1px solid #4A5C4F; background: none; color: #F3EEDF; border-radius: 999px; padding: 7px 14px; font-size: 13px; }
  .kl-btn.main { background: #F3EEDF; color: #16211B; border-color: #F3EEDF; font-weight: 700; }
  .kl-btn:disabled { opacity: .4; cursor: default; }
  .kl-row-btns { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 10px; }

  .kl-player { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
  .kl-play { width: 48px; height: 48px; border-radius: 50%; border: none; background: #E9C46A; color: #16211B; font-size: 18px; }
  .kl-time { font-variant-numeric: tabular-nums; color: #F3EEDF; font-size: 14px; min-width: 110px; }
  .kl-seek { width: 100%; accent-color: #E9C46A; margin-top: 8px; }
  .kl-file { font-size: 13px; color: #B5B19C; }
  .kl-pin { width: 100%; height: 64px; margin-top: 12px; border: none; border-radius: 16px; background: #E9C46A; color: #16211B;
    font-weight: 700; font-size: 16px; }
  .kl-pin small { display: block; font-weight: 400; font-size: 12px; opacity: .8; }

  .kl-lines { margin-top: 12px; display: flex; flex-direction: column; gap: 6px; }
  .kl-line { display: grid; grid-template-columns: 34px 82px 1fr; gap: 6px; align-items: center; padding: 6px; border-radius: 10px; background: #16211B; border: 1px solid transparent; }
  .kl-line.now { border-color: #E9C46A; }
  .kl-line.next { border-style: dashed; border-color: #4A5C4F; }
  .kl-line .t { width: 100%; background: #1F2C24; border: 1px solid #2E3D33; border-radius: 8px; color: #F3EEDF; font: inherit; font-size: 15px;
    padding: 6px; text-align: center; font-variant-numeric: tabular-nums; }
  .kl-line .t.bad { border-color: #E38B6F; }
  .kl-line .tx { font-size: 14px; color: #F3EEDF; line-height: 1.5; word-break: break-all; }
  .kl-line .go { width: 34px; height: 34px; border-radius: 50%; border: 1px solid #4A5C4F; background: none; color: #E9C46A; font-size: 12px; }
  .kl-line .ops { grid-column: 2 / 4; display: flex; gap: 6px; }
  .kl-line .ops button { border: 1px solid #2E3D33; background: none; color: #B5B19C; border-radius: 8px; font-size: 12px; padding: 4px 8px; white-space: nowrap; }

  .kl-preview { margin-top: 12px; background: #16211B; border-radius: 14px; padding: 16px 10px; text-align: center; min-height: 110px; }
  .kl-preview .p0, .kl-preview .p2 { color: #B5B19C; font-size: 13px; min-height: 1.6em; }
  .kl-preview .p1 { color: #F3EEDF; font-size: 18px; font-weight: 700; margin: 6px 0; min-height: 1.6em; }
  .kl-note { font-size: 12px; color: #E38B6F; margin-top: 8px; }
  `;

  // ---- 時間の書き方 ----
  function fmt(sec) {
    if (sec == null || isNaN(sec)) return "";
    const m = Math.floor(sec / 60), s = sec - m * 60;
    return `${m}:${s.toFixed(1).padStart(4, "0")}`;
  }
  function fmtLrc(sec) {
    const m = Math.floor(sec / 60), s = sec - m * 60;
    return `${m}:${s.toFixed(2).padStart(5, "0")}`;
  }
  function parseTime(v) {
    v = String(v || "").trim().replace(/[：]/g, ":").replace(/[０-９．]/g, c => c === "．" ? "." : String.fromCharCode(c.charCodeAt(0) - 0xFEE0));
    if (!v) return null;
    let m = v.match(/^(\d+):(\d{1,2}(?:\.\d+)?)$/);
    if (m) return parseInt(m[1], 10) * 60 + parseFloat(m[2]);
    m = v.match(/^\d+(?:\.\d+)?$/);
    if (m) return parseFloat(v);
    return NaN;
  }

  // 保存された歌詞 → 行と時間
  function parseLyrics(text) {
    const lines = [];
    String(text || "").split(/\r?\n/).forEach(raw => {
      const m = raw.match(/^\[(\d+):(\d{1,2}(?:\.\d+)?)\](.*)$/);
      if (m) lines.push({ text: m[3].trim(), time: parseInt(m[1], 10) * 60 + parseFloat(m[2]) });
      else if (raw.trim() !== "") lines.push({ text: raw.trim(), time: null });
    });
    return lines;
  }

  function el(tag, cls, html) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  }
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  function mount(root, opts) {
    opts = opts || {};
    if (!document.getElementById("kl-style")) {
      const st = el("style"); st.id = "kl-style"; st.textContent = CSS; document.head.appendChild(st);
    }
    root.classList.add("kl");
    root.innerHTML = "";

    let lines = parseLyrics(opts.lyrics);
    const audio = new Audio();
    audio.preload = "auto";
    let raf = null;

    // ① 歌詞を貼る
    const s1 = el("div", "kl-step", `<h4>① 歌詞を貼る</h4>
      <p>歌詞をまとめて貼り付けて、アプリで1行ずつ表示したいところで改行してください。空いた行は消えます。</p>`);
    const ta = el("textarea");
    ta.placeholder = "ここに歌詞を貼り付け";
    ta.value = lines.map(l => l.text).join("\n");
    const splitBtn = el("button", "kl-btn main", "この改行で行を作る ↓");
    splitBtn.type = "button";
    const r1 = el("div", "kl-row-btns"); r1.appendChild(splitBtn);
    s1.appendChild(ta); s1.appendChild(r1);

    // ② タイミング
    const s2 = el("div", "kl-step", `<h4>② 表示するタイミングを付ける（任意）</h4>
      <p>曲を流しながら、その行を表示したいところで「ピン」を押してください。時間は手で書き直すこともできます（例：0:05、1:12.5）。<br>
      タイミングを付けないと、アプリでは歌詞をスクロールして全部読める形で表示します。</p>`);
    const fileWrap = el("div", "kl-file");
    const fileInput = el("input"); fileInput.type = "file"; fileInput.accept = "audio/*,.wav,.mp3,.m4a,.aac";
    fileWrap.innerHTML = "曲のファイルを選ぶ（mp3・m4a・WAV）：";
    fileWrap.appendChild(fileInput);
    const fileHint = el("div", "kl-file", "※ ファイルはこの画面で再生するだけで、送られません");
    const player = el("div", "kl-player");
    const playBtn = el("button", "kl-play", "▶"); playBtn.type = "button";
    const back = el("button", "kl-btn", "−5秒"); back.type = "button";
    const fwd = el("button", "kl-btn", "＋5秒"); fwd.type = "button";
    const slow = el("button", "kl-btn", "ゆっくり"); slow.type = "button";
    const timeEl = el("span", "kl-time", "0:00.0 / --:--");
    player.append(playBtn, back, fwd, slow, timeEl);
    const seek = el("input", "kl-seek"); seek.type = "range"; seek.min = 0; seek.max = 1000; seek.value = 0;
    const pinBtn = el("button", "kl-pin"); pinBtn.type = "button";
    const linesBox = el("div", "kl-lines");
    const r2 = el("div", "kl-row-btns");
    const clearBtn = el("button", "kl-btn", "時間をぜんぶ消す"); clearBtn.type = "button";
    const restartBtn = el("button", "kl-btn", "最初からピンを付け直す"); restartBtn.type = "button";
    r2.append(restartBtn, clearBtn);
    const note = el("div", "kl-note");
    s2.append(fileWrap, fileHint, player, seek, pinBtn, linesBox, r2, note);
    if (opts.audioUrl) { fileWrap.style.display = "none"; fileHint.style.display = "none"; }

    // ③ 見え方
    const s3 = el("div", "kl-step", `<h4>③ アプリでの見え方</h4><p>曲を流すと、アプリと同じように表示されます。</p>`);
    const preview = el("div", "kl-preview", `<div class="p0"></div><div class="p1"></div><div class="p2"></div>`);
    s3.appendChild(preview);

    root.append(s1, s2, s3);

    // ---- 動き ----
    function setAudio(url) {
      audio.src = url;
      audio.load();
      updateButtons();
    }
    if (opts.audioUrl) setAudio(opts.audioUrl);
    fileInput.addEventListener("change", () => {
      const f = fileInput.files[0];
      if (f) setAudio(URL.createObjectURL(f));
    });

    splitBtn.addEventListener("click", () => {
      const texts = ta.value.split(/\r?\n/).map(t => t.trim()).filter(t => t !== "");
      // 同じ順番の行は、付けた時間を残す
      lines = texts.map((t, i) => ({ text: t, time: lines[i] ? lines[i].time : null }));
      renderLines();
      changed();
      s2.scrollIntoView({ behavior: "smooth", block: "start" });
    });

    playBtn.addEventListener("click", () => {
      if (!audio.src) { note.textContent = "先に曲のファイルを選んでください"; return; }
      if (audio.paused) audio.play(); else audio.pause();
    });
    back.addEventListener("click", () => { audio.currentTime = Math.max(0, audio.currentTime - 5); });
    fwd.addEventListener("click", () => { audio.currentTime = Math.min(audio.duration || 0, audio.currentTime + 5); });
    slow.addEventListener("click", () => {
      audio.playbackRate = audio.playbackRate === 1 ? 0.75 : 1;
      slow.textContent = audio.playbackRate === 1 ? "ゆっくり" : "ふつうの速さ";
    });
    seek.addEventListener("input", () => {
      if (audio.duration) audio.currentTime = audio.duration * seek.value / 1000;
    });
    audio.addEventListener("play", () => { playBtn.textContent = "❚❚"; tick(); });
    audio.addEventListener("pause", () => { playBtn.textContent = "▶"; cancelAnimationFrame(raf); refresh(); });
    audio.addEventListener("loadedmetadata", refresh);
    audio.addEventListener("seeked", refresh);

    function tick() { refresh(); if (!audio.paused) raf = requestAnimationFrame(tick); }

    // 次にピンを付ける行（いま流れている場所より後で、まだ時間がない最初の行）
    function nextIndex() {
      const t = audio.currentTime;
      let last = -1;
      lines.forEach((l, i) => { if (l.time != null && l.time <= t + 0.05) last = i; });
      for (let i = last + 1; i < lines.length; i++) if (lines[i].time == null || lines[i].time > t) return i;
      return -1;
    }
    function currentIndex(t) {
      let idx = -1;
      lines.forEach((l, i) => { if (l.time != null && l.time <= t) idx = i; });
      return idx;
    }

    pinBtn.addEventListener("click", () => {
      if (!audio.src) { note.textContent = "先に曲のファイルを選んでください"; return; }
      const i = nextIndex();
      if (i < 0) return;
      lines[i].time = Math.round(audio.currentTime * 100) / 100;
      // ピンより後ろの行に、前の時間が残っていたら消す（付け直しのとき）
      for (let j = i + 1; j < lines.length; j++) if (lines[j].time != null && lines[j].time <= lines[i].time) lines[j].time = null;
      renderLines(); changed();
    });
    clearBtn.addEventListener("click", () => {
      if (!confirm("付けた時間をぜんぶ消しますか？")) return;
      lines.forEach(l => l.time = null); renderLines(); changed();
    });
    restartBtn.addEventListener("click", () => {
      if (!confirm("時間を消して、曲の最初からピンを付け直しますか？")) return;
      lines.forEach(l => l.time = null);
      audio.currentTime = 0;
      renderLines(); changed();
      if (audio.src) audio.play();
    });

    function renderLines() {
      linesBox.innerHTML = "";
      if (!lines.length) {
        linesBox.innerHTML = `<div class="kl-file">①で歌詞を貼って「この改行で行を作る」を押すと、ここに行が並びます</div>`;
      }
      lines.forEach((l, i) => {
        const row = el("div", "kl-line");
        row.dataset.i = i;
        const go = el("button", "go", "▶"); go.type = "button"; go.title = "この行の少し前から流す";
        const t = el("input", "t"); t.value = fmt(l.time); t.placeholder = "--:--"; t.inputMode = "decimal";
        const tx = el("div", "tx", esc(l.text));
        const ops = el("div", "ops");
        const here = el("button", "", "📍今の場所"); here.type = "button";
        const minus = el("button", "", "−0.5"); minus.type = "button";
        const plus = el("button", "", "＋0.5"); plus.type = "button";
        const del = el("button", "", "消す"); del.type = "button";
        ops.append(here, minus, plus, del);
        row.append(go, t, tx, ops);
        linesBox.appendChild(row);

        go.addEventListener("click", () => {
          if (!audio.src) { note.textContent = "先に曲のファイルを選んでください"; return; }
          audio.currentTime = Math.max(0, (l.time != null ? l.time : prevTime(i)) - 1.5);
          audio.play();
        });
        t.addEventListener("change", () => {
          const v = parseTime(t.value);
          if (v === null) { l.time = null; t.classList.remove("bad"); }
          else if (isNaN(v)) { t.classList.add("bad"); return; }
          else { l.time = Math.round(v * 100) / 100; t.classList.remove("bad"); }
          renderLines(); changed();
        });
        here.addEventListener("click", () => {
          if (!audio.src) { note.textContent = "先に曲のファイルを選んでください"; return; }
          l.time = Math.round(audio.currentTime * 100) / 100; renderLines(); changed();
        });
        minus.addEventListener("click", () => { if (l.time != null) { l.time = Math.max(0, Math.round((l.time - 0.5) * 100) / 100); renderLines(); changed(); } });
        plus.addEventListener("click", () => { if (l.time != null) { l.time = Math.round((l.time + 0.5) * 100) / 100; renderLines(); changed(); } });
        del.addEventListener("click", () => { l.time = null; renderLines(); changed(); });
      });
      refresh();
    }
    function prevTime(i) {
      for (let j = i - 1; j >= 0; j--) if (lines[j].time != null) return lines[j].time;
      return 0;
    }

    function updateButtons() {
      const has = !!audio.src;
      [playBtn, back, fwd, slow, pinBtn].forEach(b => b.disabled = !has || !lines.length);
      if (!has) playBtn.disabled = true;
    }

    function refresh() {
      const t = audio.currentTime || 0;
      timeEl.textContent = `${fmt(t)} / ${audio.duration ? fmt(audio.duration).replace(/\.\d$/, "") : "--:--"}`;
      if (audio.duration && document.activeElement !== seek) seek.value = Math.round(t / audio.duration * 1000);

      const cur = currentIndex(t), nxt = nextIndex();
      linesBox.querySelectorAll(".kl-line").forEach(row => {
        const i = +row.dataset.i;
        row.classList.toggle("now", i === cur);
        row.classList.toggle("next", i === nxt && i !== cur);
      });
      const nl = nxt >= 0 ? lines[nxt].text : "";
      pinBtn.innerHTML = nxt >= 0
        ? `📍 ピン：次の行をここから表示<small>${esc(nl.length > 24 ? nl.slice(0, 24) + "…" : nl)}</small>`
        : `📍 ピン<small>${lines.length ? "最後の行まで付きました" : "先に①で行を作ってください"}</small>`;
      updateButtons();

      // アプリと同じ3行の表示（時間がないときは、最初の3行）
      const anyTime = lines.some(l => l.time != null);
      const [p0, p1, p2] = preview.children;
      if (!lines.length) { p0.textContent = ""; p1.textContent = ""; p2.textContent = ""; return; }
      if (!anyTime) {
        p0.textContent = ""; p1.textContent = "（タイミングなし：アプリではスクロールで全部読めます）"; p2.textContent = "";
        return;
      }
      // アプリと同じく、時間のある行だけで「前・今・次」を出す
      const timed = lines.filter(l => l.time != null).sort((a, b) => a.time - b.time);
      let k = -1;
      timed.forEach((l, i) => { if (l.time <= t) k = i; });
      p0.textContent = k > 0 ? timed[k - 1].text : "";
      p1.textContent = k >= 0 ? (timed[k].text || "♪") : "♪";
      p2.textContent = timed[k + 1] ? timed[k + 1].text : "";
    }

    function check() {
      let lastT = -1, bad = 0, missing = 0;
      const anyTime = lines.some(l => l.time != null);
      lines.forEach(l => {
        if (l.time == null) { missing++; return; }
        if (l.time < lastT) bad++;
        lastT = l.time;
      });
      const msgs = [];
      if (bad) msgs.push("時間が前の行より早くなっているところがあります（赤い行）");
      if (anyTime && missing) msgs.push(`時間がない行が${missing}行あります。タイミングを付けた曲では、時間がない行はアプリに表示されません`);
      note.textContent = msgs.join("／");
      linesBox.querySelectorAll(".kl-line").forEach(row => {
        const i = +row.dataset.i, l = lines[i];
        const prev = (() => { for (let j = i - 1; j >= 0; j--) if (lines[j].time != null) return lines[j].time; return -1; })();
        row.querySelector(".t").classList.toggle("bad", l.time != null && l.time < prev);
      });
    }

    function changed() { check(); if (opts.onChange) opts.onChange(); }

    function getLyrics() {
      const anyTime = lines.some(l => l.time != null);
      return lines.map(l => anyTime && l.time != null ? `[${fmtLrc(l.time)}]${l.text}` : l.text).join("\n");
    }

    renderLines();
    check();

    return {
      getLyrics,
      setAudio(url) { fileWrap.style.display = "none"; fileHint.style.display = "none"; setAudio(url); },
      // まだ「行を作る」を押していない歌詞があるか
      hasUnsplitText() {
        const texts = ta.value.split(/\r?\n/).map(t => t.trim()).filter(t => t !== "");
        return texts.join("\n") !== lines.map(l => l.text).join("\n");
      },
      applyText() { splitBtn.click(); },
      stop() { audio.pause(); }
    };
  }

  window.KomoLyrics = { mount, parseLyrics };
})();
