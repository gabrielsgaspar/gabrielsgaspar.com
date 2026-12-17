// One small toy per paper. Each is self-contained; shared helpers come from site.js (window.GG).
(function () {
  const { colors, fitCanvas, reduce, copy, toast } = window.GG;

  // "Cite" copies the BibTeX kept in the paper's <template class="bib">
  document.querySelectorAll("[data-cite]").forEach((b) => b.addEventListener("click", async () => {
    const bib = b.closest(".paper").querySelector("template.bib").content.textContent.trim();
    toast((await copy(bib)) ? "BibTeX copied" : "Couldn't copy. Select the text instead.");
  }));

  // tabs: Publications / Working papers / Work in progress; a #paper-id in the URL opens its tab
  const tabs = [...document.querySelectorAll('[role="tab"]')];
  function select(tab, focus) {
    tabs.forEach((t) => {
      const on = t === tab;
      t.setAttribute("aria-selected", on); t.tabIndex = on ? 0 : -1;
      document.getElementById(t.getAttribute("aria-controls")).hidden = !on;
    });
    if (focus) tab.focus();
  }
  tabs.forEach((t, i) => {
    t.addEventListener("click", () => select(t));
    t.addEventListener("keydown", (e) => {
      const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
      if (d) select(tabs[(i + d + tabs.length) % tabs.length], true);
    });
  });
  const target = location.hash && document.querySelector(location.hash);
  const panel = target && target.closest('[role="tabpanel"]');
  if (panel) { select(document.getElementById(panel.getAttribute("aria-labelledby"))); requestAnimationFrame(() => target.scrollIntoView()); }

  // canvas sized to its CSS width and its height attribute; redraw on resize
  function setup(cv, draw) {
    const H = +cv.getAttribute("height");
    const s = { ctx: null, W: 0, H };
    const size = () => { s.W = cv.clientWidth; s.ctx = fitCanvas(cv, s.W, H); cv.style.height = H + "px"; draw(); };
    new ResizeObserver(size).observe(cv);
    return s;
  }

  // fake waveforms for the audio placeholders
  document.querySelectorAll("svg.wave").forEach((svg, k) => {
    let d = "";
    for (let i = 0; i < 60; i++) {
      const h = 3 + Math.abs(Math.sin(i * 0.7 + k) * Math.cos(i * 0.23 + k * 2)) * 20;
      d += `<rect x="${i * 5}" y="${13 - h / 2}" width="3" height="${h}" rx="1"/>`;
    }
    svg.setAttribute("viewBox", "0 0 300 26"); svg.setAttribute("preserveAspectRatio", "none");
    svg.innerHTML = `<g fill="currentColor" opacity=".35">${d}</g>`;
  });

  // 1. Fingerprint: press and hold to "register"
  {
    const box = document.querySelector('[data-play="fingerprint"]');
    const cv = box.querySelector("canvas"), out = box.querySelector(".readout");
    let p = 0, holding = false, done = false, raf = null;
    const s = setup(cv, () => draw());
    const ridges = Array.from({ length: 22 }, (_, i) => ({ r: 6 + i * 4.2, gap: Math.random() * 6.28, len: 4.2 + Math.random() * 1.6, wob: Math.random() * 3 }));
    function draw() {
      const { ctx, W, H } = s; const c = colors(); if (!ctx || !W) return; // hidden tab: nothing to draw yet
      ctx.clearRect(0, 0, W, H);
      const cx = W / 2, cy = H / 2 + 4;
      ctx.strokeStyle = c.rule; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.ellipse(cx, cy, 70, 96, 0, 0, 7); ctx.stroke();
      const shown = Math.floor(p * ridges.length);
      ctx.lineWidth = 1.6; ctx.strokeStyle = done ? c.accent : c.ink2;
      for (let i = 0; i < shown; i++) {
        const q = ridges[i];
        ctx.beginPath();
        for (let a = 0; a <= q.len; a += 0.05) {
          const ang = q.gap + a, w = 1 + 0.05 * Math.sin(a * 5 + q.wob);
          const x = cx + Math.cos(ang) * q.r * 0.72 * w, y = cy + Math.sin(ang) * q.r * w;
          if (Math.hypot((x - cx) / 70, (y - cy) / 96) > 1) { ctx.moveTo(x, y); continue; }
          a === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      if (holding && !done) { // scan line
        const y = cy - 96 + ((performance.now() / 6) % 192);
        ctx.strokeStyle = c.accent; ctx.globalAlpha = 0.6; ctx.beginPath(); ctx.moveTo(cx - 74, y); ctx.lineTo(cx + 74, y); ctx.stroke(); ctx.globalAlpha = 1;
      }
      ctx.fillStyle = c.ink3; ctx.font = "11px " + c.mono; ctx.textAlign = "center";
      ctx.fillText(done ? "registered" : holding ? "scanning…" : "press & hold", cx, H - 8);
    }
    function tick() {
      p = Math.max(0, Math.min(1, p + (holding ? 0.012 : -0.02)));
      if (p >= 1 && !done) { done = true; holding = false; }
      out.textContent = done ? "done" : Math.round(p * 100) + "%";
      draw();
      raf = (holding || (p > 0 && !done)) ? requestAnimationFrame(tick) : null;
    }
    const start = (e) => { e.preventDefault(); if (done) { done = false; p = 0; } holding = true; if (!raf) tick(); };
    const stop = () => { holding = false; if (!raf) tick(); };
    cv.addEventListener("pointerdown", start);
    ["pointerup", "pointerleave", "pointercancel"].forEach((ev) => cv.addEventListener(ev, stop));
    cv.tabIndex = 0;
    cv.addEventListener("keydown", (e) => { if ((e.key === " " || e.key === "Enter") && !e.repeat) start(e); });
    cv.addEventListener("keyup", (e) => { if (e.key === " " || e.key === "Enter") stop(); });
  }

  // 2. Close elections behave like coin flips
  {
    const box = document.querySelector('[data-play="elections"]');
    const cv = box.querySelector("canvas"), out = box.querySelector(".readout");
    const BINS = 40, bins = new Array(BINS).fill(0);
    let total = 0, close = 0, closeWins = 0;
    const s = setup(cv, () => draw());
    const randn = () => Math.sqrt(-2 * Math.log(Math.random() || 1e-9)) * Math.cos(6.283 * Math.random());
    function draw() {
      const { ctx, W, H } = s; const c = colors(); if (!ctx || !W) return; // hidden tab: nothing to draw yet
      ctx.clearRect(0, 0, W, H);
      const pad = 20, bw = (W - 2 * pad) / BINS, max = Math.max(5, ...bins);
      ctx.fillStyle = c.accent; ctx.globalAlpha = 0.08;
      ctx.fillRect(pad + bw * (BINS / 2 - 2), 8, bw * 4, H - 36); ctx.globalAlpha = 1;
      bins.forEach((v, i) => {
        const h = (v / max) * (H - 50);
        ctx.fillStyle = i < BINS / 2 ? c.ink3 : c.accent;
        ctx.fillRect(pad + i * bw + 1, H - 28 - h, bw - 2, h);
      });
      ctx.strokeStyle = c.ink3; ctx.setLineDash([3, 4]);
      ctx.beginPath(); ctx.moveTo(W / 2, 8); ctx.lineTo(W / 2, H - 28); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = c.ink3; ctx.font = "11px " + c.mono; ctx.textAlign = "left";
      ctx.fillText("lost", pad, H - 10); ctx.textAlign = "right"; ctx.fillText("won", W - pad, H - 10);
      ctx.textAlign = "center"; ctx.fillText("winning margin of the indigenous candidate", W / 2, H - 10);
    }
    function hold(n) {
      for (let i = 0; i < n; i++) {
        const m = Math.max(-0.499, Math.min(0.499, randn() * 0.15));
        bins[Math.floor((m + 0.5) * BINS)]++; total++;
        if (Math.abs(m) < 0.05) { close++; if (m > 0) closeWins++; }
      }
      out.textContent = `${total} races · close ones won: ${close ? Math.round((100 * closeWins) / close) : 0}% of ${close}`;
      draw();
    }
    box.querySelectorAll("button").forEach((b) => b.addEventListener("click", () => hold(+b.dataset.n)));
    hold(60);
  }

  // 3. Place the candidate on a left–right scale vs. (simulated) other visitors
  {
    const box = document.querySelector('[data-play="placement"]');
    const cv = box.querySelector("canvas"), slider = box.querySelector("input"), btn = box.querySelector("button");
    const crowd = Array.from({ length: 300 }, () => { // shortcut: simulated crowd until real responses are stored
      let u = 0; for (let k = 0; k < 4; k++) u += Math.random(); return Math.min(99, Math.max(0, (u / 4) * 70 + 22));
    });
    let mine = null;
    const s = setup(cv, () => draw());
    function draw() {
      const { ctx, W, H } = s; const c = colors(); if (!ctx || !W) return; // hidden tab: nothing to draw yet
      ctx.clearRect(0, 0, W, H);
      const pad = 12, X = (v) => pad + (v / 100) * (W - 2 * pad), base = H - 30;
      const B = 30, hist = new Array(B).fill(0); crowd.forEach((v) => hist[Math.floor((v / 100) * B)]++);
      const max = Math.max(...hist);
      if (mine !== null) hist.forEach((v, i) => {
        const h = (v / max) * (base - 20); ctx.fillStyle = c.ink3; ctx.globalAlpha = 0.5;
        ctx.fillRect(X((i / B) * 100) + 1, base - h, (W - 2 * pad) / B - 2, h); ctx.globalAlpha = 1;
      });
      ctx.strokeStyle = c.rule; ctx.beginPath(); ctx.moveTo(pad, base); ctx.lineTo(W - pad, base); ctx.stroke();
      const v = mine ?? +slider.value;
      ctx.fillStyle = c.accent; ctx.beginPath(); ctx.arc(X(v), base, 7, 0, 7); ctx.fill();
      ctx.fillStyle = c.ink3; ctx.font = "11px " + c.mono; ctx.textAlign = "center";
      if (mine !== null) {
        const share = crowd.filter((x) => (v < 50 ? x < v : x > v)).length / crowd.length;
        ctx.fillText(`${Math.round(share * 100)}% of visitors placed them further ${v < 50 ? "left" : "right"} (simulated)`, W / 2, H - 8);
      } else ctx.fillText("drag the slider, then place", W / 2, H - 8);
    }
    slider.addEventListener("input", () => { mine = null; btn.textContent = "Place"; draw(); });
    btn.addEventListener("click", () => { mine = +slider.value; btn.textContent = "Placed"; draw(); });
  }

  // 4. A record you can spin
  {
    const box = document.querySelector('[data-play="vinyl"]');
    const cv = box.querySelector("canvas"), out = box.querySelector(".readout");
    const words = ["saudade", "amor", "chuva", "mar", "cidade", "noite", "festa", "terra", "sertão", "baile"]; // placeholder corpus
    let ang = 0, vel = 0.004, drag = null, flying = [], raf = null, lastT = 0;
    const s = setup(cv, () => draw());
    function draw() {
      const { ctx, W, H } = s; const c = colors(); if (!ctx || !W) return; // hidden tab: nothing to draw yet
      ctx.clearRect(0, 0, W, H);
      const cx = W / 2, cy = H / 2, R = Math.min(W, H) / 2 - 16;
      ctx.fillStyle = "#141514"; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.fill(); // vinyl is black in both themes
      ctx.strokeStyle = "#ffffff"; ctx.globalAlpha = 0.12; ctx.lineWidth = 1;
      for (let r = R * 0.42; r < R - 4; r += 4) { ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.stroke(); }
      ctx.globalAlpha = 0.25; ctx.lineWidth = 6; // sheen that shows rotation
      ctx.beginPath(); ctx.arc(cx, cy, R * 0.7, ang, ang + 0.5); ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy, R * 0.7, ang + Math.PI, ang + Math.PI + 0.5); ctx.stroke(); ctx.globalAlpha = 1;
      ctx.fillStyle = c.accent; ctx.beginPath(); ctx.arc(cx, cy, R * 0.36, 0, 7); ctx.fill();
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(ang);
      ctx.fillStyle = "#f3efe6"; ctx.font = `italic ${Math.round(R * 0.13)}px Geist, sans-serif`; ctx.textAlign = "center";
      ctx.fillText("Songs", 0, -R * 0.08); ctx.font = `${Math.round(R * 0.06)}px ${c.mono}`; ctx.fillText("side A", 0, R * 0.14);
      ctx.restore();
      ctx.fillStyle = "#f3efe6"; ctx.beginPath(); ctx.arc(cx, cy, 4, 0, 7); ctx.fill();
      ctx.font = `14px Geist, sans-serif`; ctx.textAlign = "center";
      flying.forEach((w) => { ctx.globalAlpha = Math.max(0, w.life); ctx.fillStyle = c.ink2; ctx.fillText(w.t, w.x, w.y); });
      ctx.globalAlpha = 1;
    }
    function tick(ts) {
      const dt = Math.min(32, ts - (lastT || ts)); lastT = ts;
      if (!drag) { vel *= 0.985; ang += vel * dt; } // while dragging, pointermove sets the angle
      if (Math.abs(vel) > 0.008 && Math.random() < Math.abs(vel) * 3) {
        const { W, H } = s, R = Math.min(W, H) / 2 - 16, a = Math.random() * 6.28;
        flying.push({ t: words[(Math.random() * words.length) | 0], x: W / 2 + Math.cos(a) * R, y: H / 2 + Math.sin(a) * R, vx: Math.cos(a + Math.sign(vel) * 1.57) * 2, vy: Math.sin(a + Math.sign(vel) * 1.57) * 2, life: 1 });
      }
      flying.forEach((w) => { w.x += w.vx; w.y += w.vy; w.life -= 0.015; });
      flying = flying.filter((w) => w.life > 0);
      out.textContent = Math.round(Math.abs(vel) * 60000 / 6.283) + " rpm";
      draw();
      raf = (drag || Math.abs(vel) > 0.0002 || flying.length) && !reduce ? requestAnimationFrame(tick) : null;
      if (!raf) lastT = 0;
    }
    const angleAt = (e) => { const r = cv.getBoundingClientRect(); return Math.atan2(e.clientY - r.top - s.H / 2, e.clientX - r.left - s.W / 2); };
    cv.addEventListener("pointerdown", (e) => { cv.setPointerCapture(e.pointerId); drag = { a: angleAt(e), t: performance.now() }; vel = 0; if (!raf) raf = requestAnimationFrame(tick); });
    cv.addEventListener("pointermove", (e) => {
      if (!drag) return;
      const a = angleAt(e), now = performance.now();
      let d = a - drag.a; if (d > Math.PI) d -= 6.283; if (d < -Math.PI) d += 6.283;
      ang += d; vel = d / Math.max(8, now - drag.t); drag = { a, t: now };
    });
    cv.addEventListener("pointerup", () => { drag = null; });
    if (!reduce) raf = requestAnimationFrame(tick);
  }
})();
