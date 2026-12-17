// Loaded in <head> (not deferred) so the theme and loader apply before first paint.
(function () {
  const root = document.documentElement;
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
  };
  const saved = store.get("theme");
  if (saved) root.setAttribute("data-theme", saved);

  // Unfinished copy shows on localhost and with ?preview=1; on the real domain it is hidden (site.css, "live site").
  const q = new URLSearchParams(location.search);
  const local = /^(localhost|127\.0\.0\.1|\[::1\]|)$/.test(location.hostname);
  const live = q.has("preview") ? false : q.has("live") || !local;
  if (live) root.setAttribute("data-live", "");

  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;


  // ---- colours from CSS tokens, refreshed on theme change ----
  let C = null;
  function colors() {
    if (!C) {
      const s = getComputedStyle(root);
      const v = (n) => s.getPropertyValue(n).trim();
      C = { paper: v("--paper"), ink: v("--ink"), ink2: v("--ink-2"), ink3: v("--ink-3"), rule: v("--rule"), accent: v("--accent"), yellow: v("--yellow"), mono: v("--mono") };
    }
    return C;
  }
  const resetColors = () => { C = null; };
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", resetColors);

  function fitCanvas(cv, w, h) {
    const d = Math.min(devicePixelRatio || 1, 2);
    cv.width = Math.round(w * d); cv.height = Math.round(h * d);
    const ctx = cv.getContext("2d"); ctx.setTransform(d, 0, 0, d, 0, 0);
    return ctx;
  }

  // OLS of y on x; returns [a, b] or null
  function ols(pts) {
    const n = pts.length; if (n < 3) return null;
    let sx = 0, sy = 0, sxx = 0, sxy = 0;
    for (const p of pts) { sx += p.x; sy += p.y; sxx += p.x * p.x; sxy += p.x * p.y; }
    const den = n * sxx - sx * sx; if (Math.abs(den) < 1e-9) return null;
    const b = (n * sxy - sx * sy) / den; return [(sy - b * sx) / n, b];
  }
  window.GG = { colors, fitCanvas, ols, reduce, store, live };

  // ---- RD loader: once per session, home page only ----
  let seen = false;
  try { seen = sessionStorage.getItem("rd-seen") === "1"; sessionStorage.setItem("rd-seen", "1"); } catch (e) {}
  if (root.hasAttribute("data-rd-loader") && !seen && !reduce) rdLoader();

  function rdLoader() {
    const ov = document.createElement("div");
    ov.id = "rd-loader";
    ov.setAttribute("role", "progressbar"); ov.setAttribute("aria-label", "Loading");
    ov.innerHTML = '<figure><canvas></canvas><figcaption><span class="pct">0%</span><span class="tau">τ̂ = —</span></figcaption></figure>';
    root.appendChild(ov); // body doesn't exist yet; html accepts it and it paints first
    const cv = ov.querySelector("canvas"), pctEl = ov.querySelector(".pct"), tauEl = ov.querySelector(".tau");
    const W = 440, H = 280, pad = 18;
    let ctx = null;
    const pts = Array.from({ length: 80 }, () => {
      const x = Math.random() * 2 - 1;
      return { x, y: 0.32 + 0.22 * x + (x >= 0 ? 0.26 : 0) + (Math.random() - 0.5) * 0.14 };
    }).sort((a, b) => a.x - b.x);
    const X = (x) => pad + ((x + 1) / 2) * (W - 2 * pad);
    const Y = (y) => H - pad - y * (H - 2 * pad);
    const DUR = 1700; let t0 = null, finished = false;

    function finish() {
      if (finished) return; finished = true;
      ov.classList.add("done"); setTimeout(() => ov.remove(), 500);
    }
    ov.addEventListener("click", finish);
    setTimeout(finish, 4000); // fail-safe

    function frame(ts) {
      if (finished) return;
      if (!ctx) ctx = fitCanvas(cv, W, H);
      if (t0 === null) t0 = ts;
      const p = Math.min(1, (ts - t0) / DUR), e = 1 - Math.pow(1 - p, 3), sweep = -1 + 2 * e;
      const c = colors();
      ctx.clearRect(0, 0, W, H);
      ctx.strokeStyle = c.rule; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(pad, H - pad); ctx.lineTo(W - pad, H - pad); ctx.stroke();
      ctx.setLineDash([3, 4]); ctx.strokeStyle = c.ink3;
      ctx.beginPath(); ctx.moveTo(X(0), pad); ctx.lineTo(X(0), H - pad); ctx.stroke(); ctx.setLineDash([]);
      const L = [], R = [];
      for (const q of pts) {
        if (q.x > sweep) break;
        (q.x < 0 ? L : R).push(q);
        ctx.fillStyle = q.x < 0 ? c.ink3 : c.accent;
        ctx.beginPath(); ctx.arc(X(q.x), Y(q.y), 2.6, 0, 7); ctx.fill();
      }
      const fl = ols(L), fr = ols(R);
      ctx.lineWidth = 2;
      if (fl) { ctx.strokeStyle = c.ink; ctx.beginPath(); ctx.moveTo(X(-1), Y(fl[0] - fl[1])); ctx.lineTo(X(Math.min(0, sweep)), Y(fl[0] + fl[1] * Math.min(0, sweep))); ctx.stroke(); }
      if (fr) { ctx.strokeStyle = c.accent; ctx.beginPath(); ctx.moveTo(X(0), Y(fr[0])); ctx.lineTo(X(sweep), Y(fr[0] + fr[1] * sweep)); ctx.stroke(); }
      pctEl.textContent = Math.round(p * 100) + "%";
      if (fl && fr) tauEl.textContent = "τ̂ = " + (fr[0] - fl[0]).toFixed(2);
      if (p < 1) requestAnimationFrame(frame);
      else { pctEl.textContent = "loaded"; setTimeout(finish, 450); }
    }
    requestAnimationFrame(frame);
  }

  document.addEventListener("DOMContentLoaded", () => {
    const btn = document.querySelector(".theme-btn");
    if (btn) btn.addEventListener("click", () => {
      const dark = getComputedStyle(root).colorScheme.includes("dark");
      const next = dark ? "light" : "dark";
      root.setAttribute("data-theme", next); store.set("theme", next); resetColors();
    });

    const cv = document.querySelector("canvas.field");
    if (cv) pointField(cv);
    document.querySelectorAll("[data-email-user]").forEach(copyEmail);

    capybara();
    const pic = document.querySelector(".portrait");
    if (pic) bothered(pic);
  });

  // ---- the portrait doesn't love being hovered ----
  function bothered(pic) {
    const oval = pic.querySelector(".oval");
    oval.insertAdjacentHTML("beforeend", '<svg class="sweat" viewBox="0 0 12 18" aria-hidden="true"><path d="M6 0C6 0 0 8 0 12a6 6 0 0 0 12 0C12 8 6 0 6 0z"/></svg>');
    pic.insertAdjacentHTML("afterbegin", '<span class="say" aria-hidden="true"></span>');
    const say = pic.querySelector(".say");
    const lines = ["Can I help you?", "Personal space, please.", "I can see your cursor.", "…hi?", "Do you mind?", "That's my face."];
    let n = 0, t1, t2, bye;
    const speak = (s) => { say.textContent = s; say.classList.add("on"); };
    pic.addEventListener("pointerenter", () => {
      clearTimeout(bye);
      pic.classList.add("bothered");
      speak(lines[n++ % lines.length]);
      t1 = setTimeout(() => pic.classList.add("sweating"), 1400);
      t2 = setTimeout(() => speak("Still here, I see."), 3200);
    });
    pic.addEventListener("pointermove", (e) => {
      const r = oval.getBoundingClientRect();
      const dx = (e.clientX - (r.left + r.width / 2)) / (r.width / 2), dy = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
      oval.style.setProperty("--dx", dx.toFixed(2)); oval.style.setProperty("--dy", dy.toFixed(2));
    });
    pic.addEventListener("pointerleave", () => {
      clearTimeout(t1); clearTimeout(t2);
      pic.classList.remove("bothered", "sweating");
      speak("Thank you.");
      bye = setTimeout(() => say.classList.remove("on"), 1100);
    });
  }

  // ---- home background: a quiet field of data points that make way for the cursor ----
  function pointField(cv) {
    let W, H, ctx, pts = [], mx = -1e4, my = -1e4, last = 0;
    function build() {
      W = innerWidth; H = innerHeight; ctx = fitCanvas(cv, W, H);
      pts = Array.from({ length: Math.min(700, Math.round((W * H) / 2600)) }, () => {
        const hx = Math.random() * W, hy = Math.random() * H;
        return { hx, hy, x: hx, y: hy, vx: (Math.random() - 0.5) * 0.12, vy: (Math.random() - 0.5) * 0.08 };
      });
    }
    function draw(t) {
      const dt = Math.min(40, t - (last || t)); last = t;
      const c = colors(), R = 120;
      ctx.clearRect(0, 0, W, H);
      for (const p of pts) {
        if (!reduce) {
          p.hx += p.vx * dt * 0.06; p.hy += p.vy * dt * 0.06;
          if (p.hx < -10) p.hx = W + 10; else if (p.hx > W + 10) p.hx = -10;
          if (p.hy < -10) p.hy = H + 10; else if (p.hy > H + 10) p.hy = -10;
        }
        let tx = p.hx, ty = p.hy, k = 0;
        const dx = p.hx - mx, dy = p.hy - my, d = Math.hypot(dx, dy);
        if (d < R) { k = 1 - d / R; const push = k * k * 28; tx += (dx / (d || 1)) * push; ty += (dy / (d || 1)) * push; }
        p.x += (tx - p.x) * (reduce ? 1 : 0.08); p.y += (ty - p.y) * (reduce ? 1 : 0.08);
        ctx.globalAlpha = 0.16 + k * 0.6;
        ctx.fillStyle = k > 0.05 ? c.accent : c.ink;
        ctx.beginPath(); ctx.arc(p.x, p.y, 1.4 + k * 1.1, 0, 7); ctx.fill();
      }
      ctx.globalAlpha = 1;
      if (!reduce) requestAnimationFrame(draw);
    }
    addEventListener("pointermove", (e) => { mx = e.clientX; my = e.clientY; if (reduce) draw(0); }, { passive: true });
    document.documentElement.addEventListener("pointerleave", () => { mx = my = -1e4; if (reduce) draw(0); });
    addEventListener("resize", () => { build(); if (reduce) draw(0); });
    build(); requestAnimationFrame(draw);
  }

  // ---- copy to clipboard with a small confirmation ----
  let toastEl, toastT;
  function toast(msg) {
    if (!toastEl) { toastEl = document.createElement("div"); toastEl.className = "toast"; toastEl.setAttribute("role", "status"); document.body.appendChild(toastEl); }
    toastEl.textContent = msg; toastEl.classList.add("on");
    clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove("on"), 1800);
  }
  async function copy(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch (e) { return false; }
  }
  window.GG.copy = copy; window.GG.toast = toast;

  // email is assembled on click so the plain address never sits in the HTML
  function copyEmail(btn) {
    const tip = btn.querySelector(".tip"), label = tip.textContent;
    btn.addEventListener("click", async () => {
      const addr = btn.dataset.emailUser + "@" + btn.dataset.emailDomain;
      if (!(await copy(addr))) { location.href = "mailto:" + addr; return; }
      toast("Email copied: " + addr);
      btn.classList.add("done"); tip.textContent = "Copied";
      setTimeout(() => { btn.classList.remove("done"); tip.textContent = label; }, 1800);
    });
  }

  // ---- Capi, the capybara: floating chat bot (placeholder replies) ----
  function capybara() {
    const SVG = `<svg viewBox="0 -6 72 66" aria-hidden="true">
      <ellipse cx="34" cy="57" rx="24" ry="2.5" fill="currentColor" opacity=".12"/>
      <path d="M10 40c0-12 10-20 24-20h10c10 0 18 6 18 16v6c0 8-6 13-14 13H22c-7 0-12-6-12-15z" fill="#9a6b45"/>
      <rect x="16" y="48" width="7" height="9" rx="3" fill="#7d5536"/><rect x="42" y="48" width="7" height="9" rx="3" fill="#7d5536"/>
      <path d="M40 18c0-6 5-10 12-10h4c7 0 12 5 12 12v6c0 5-4 8-9 8H48c-5 0-8-4-8-8z" fill="#a8774f"/>
      <rect x="58" y="16" width="11" height="15" rx="5" fill="#8c5f3d"/>
      <ellipse cx="66" cy="20" rx="1.3" ry="1.6" fill="#3b2617"/>
      <rect x="44" y="6" width="7" height="6" rx="3" fill="#8c5f3d"/>
      <g class="eye"><ellipse cx="54" cy="18" rx="2" ry="2.2" fill="#24170e"/><circle cx="54.7" cy="17.3" r=".6" fill="#fff"/></g>
      <path d="M63 28q2 1.5 4 0" stroke="#3b2617" stroke-width="1" fill="none" stroke-linecap="round"/>
      <circle cx="50" cy="3.5" r="4.2" fill="#e8952b"/><path d="M50 -1q2 -2 4 -1" stroke="#3f7a3a" stroke-width="1.6" fill="none"/>
    </svg>`;
    const wrap = document.createElement("div");
    wrap.className = "capi";
    wrap.innerHTML = `
      <div class="capi-panel" role="dialog" aria-label="Chat with Capi" hidden>
        <div class="capi-head"><div><b>Capi</b><span>Gabriel's capybara. A placeholder, not connected yet.</span></div><button type="button" class="capi-x" aria-label="Close chat">×</button></div>
        <div class="capi-log" aria-live="polite"><p class="bot">Oi! I'm Capi. Ask me about Gabriel's research, projects or why there's an orange on my head.</p></div>
        <div class="capi-chips"><button type="button">What's Gabriel working on?</button><button type="button">Why Brazil?</button><button type="button">Why the orange?</button></div>
        <form class="capi-form"><label class="sr" for="capi-q">Message Capi</label><input id="capi-q" autocomplete="off" placeholder="Ask Capi something…"><button type="submit">Send</button></form>
      </div>
      <button type="button" class="capi-btn" aria-label="Open chat with Capi, Gabriel's capybara assistant. Drag up or down to move.">${SVG}<span class="capi-bubble">ask me!</span></button>`;
    document.body.appendChild(wrap);

    const btn = wrap.querySelector(".capi-btn"), panel = wrap.querySelector(".capi-panel");
    const log = wrap.querySelector(".capi-log"), form = wrap.querySelector("form"), input = form.querySelector("input");

    // vertical position, remembered per viewer
    let y = parseFloat(store.get("capi-y"));
    const clampY = (v) => Math.max(70, Math.min(innerHeight - 90, v));
    const place = () => { y = clampY(isNaN(y) ? innerHeight - 110 : y); wrap.style.top = y + "px"; panel.classList.toggle("below", y < 380); };
    place(); addEventListener("resize", place);

    let drag = null;
    btn.addEventListener("pointerdown", (e) => { drag = { sy: e.clientY, y0: y, moved: false }; btn.setPointerCapture(e.pointerId); });
    btn.addEventListener("pointermove", (e) => {
      if (!drag) return;
      const d = e.clientY - drag.sy;
      if (Math.abs(d) > 4) drag.moved = true;
      if (drag.moved) { y = drag.y0 + d; place(); }
    });
    btn.addEventListener("pointerup", () => {
      if (drag && drag.moved) store.set("capi-y", String(y));
      else toggle();
      drag = null;
    });
    btn.addEventListener("keydown", (e) => {
      if (e.key === "ArrowUp" || e.key === "ArrowDown") { e.preventDefault(); y += e.key === "ArrowUp" ? -30 : 30; place(); store.set("capi-y", String(y)); }
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggle(); }
    });
    function toggle(open = panel.hidden) {
      panel.hidden = !open; wrap.classList.toggle("open", open);
      if (open) input.focus(); else btn.focus();
    }
    wrap.querySelector(".capi-x").addEventListener("click", () => toggle(false));
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !panel.hidden) toggle(false); });

    const canned = {
      "Why the orange?": "Capybaras are famously chill. Things get stacked on their heads and they don't mind. I'm the same about economics questions.",
    };
    function say(q) {
      if (!q.trim()) return;
      const a = document.createElement("p"); a.className = "me"; a.textContent = q;
      const b = document.createElement("p"); b.className = "bot";
      b.textContent = canned[q] || "I'm not connected yet. Soon I'll answer from Gabriel's papers, CV and notes.";
      log.append(a); log.scrollTop = log.scrollHeight;
      setTimeout(() => { log.append(b); log.scrollTop = log.scrollHeight; }, 450);
      input.value = "";
    }
    form.addEventListener("submit", (e) => { e.preventDefault(); say(input.value); });
    wrap.querySelectorAll(".capi-chips button").forEach((b) => b.addEventListener("click", () => say(b.textContent)));
  }
})();
