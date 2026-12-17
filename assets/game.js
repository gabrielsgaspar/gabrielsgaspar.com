// "A life in eight bits": São Luís → Brasília → Washington → London → Synthesis Partners.
(function () {
  const { fitCanvas } = window.GG;
  const box = document.querySelector(".game");
  const cv = box.querySelector("canvas"), hud = box.querySelector(".score"), card = document.querySelector(".stop-card");
  const MONO = getComputedStyle(document.documentElement).getPropertyValue("--mono");

  const VH = 180, GROUND = 150, WORLD = 4600;
  // look = what the character wears from this stop on
  const STOPS = [
    { x: 170, name: "São Luís", yrs: "[years]", look: "kid", title: "Growing up in São Luís, Maranhão", text: "[One line about home: the tiled façades, the bay, bumba-meu-boi in June.]" },
    { x: 1020, name: "Brasília", yrs: "[years]", look: "college", title: "BA in International Relations", text: "Catholic University of Brasília. [One line.]" },
    { x: 1620, name: "Georgetown", yrs: "[years]", look: "grad", title: "MSc in Foreign Service", text: "Georgetown University, Washington, DC. [One line.]" },
    { x: 2020, name: "World Bank", yrs: "[years]", look: "suit", title: "The World Bank", text: "[One line on what you worked on, and what made you want a PhD.]" },
    { x: 2560, name: "LSE", yrs: "[years]", look: "backpack", title: "MSc in Economics", text: "London School of Economics. [One line.]" },
    { x: 3150, name: "Sciences Po (remote)", yrs: "[years]", look: "remote", title: "Data scientist, Sciences Po", text: "Pre-doc years, during COVID: Paris on the screen, home outside it. [One line on the work.]" },
    { x: 3600, name: "LBS", yrs: "[years]", look: "phd", title: "PhD in Economics", text: "London Business School, Regent's Park. [One line on the research.]" },
    { x: 4140, name: "Synthesis Partners", yrs: "[year]–now", look: "hoodie", title: "Data science at Synthesis Partners", text: "[One line on the work.]" },
    { x: 4480, name: "next?", yrs: "", look: "hoodie", title: "To be continued", text: "[Placeholder: what you're looking for next.]" },
  ];
  // the pixel world has its own palette, independent of the site theme
  const ZONES = [
    { name: "saoluis", to: 760, sky: ["#4fb3e8", "#c9ecf7"], ground: "#9a8468", top: "#c9b48f" },   // bright, stone streets
    { name: "brasilia", to: 1460, sky: ["#f0a15c", "#f8dcaa"], ground: "#b4552f", top: "#7e9a3c" }, // dusk, red earth
    { name: "dc", to: 2280, sky: ["#78afe0", "#d8edf8"], ground: "#6f5a42", top: "#5f9c45" },       // spring
    { name: "london", to: 2880, sky: ["#86b8e0", "#e3eef5"], ground: "#5a564f", top: "#5d8a4e" },   // mostly sunny
    { name: "home", to: 3420, sky: ["#e6d7bd", "#f1e7d4"], ground: "#9b7552", top: "#7d5c40" },     // lockdown: a room, wall and floorboards
    { name: "london", to: 4000, sky: ["#86b8e0", "#e3eef5"], ground: "#5a564f", top: "#5d8a4e" },
    { name: "data", to: WORLD, sky: ["#0f2233", "#1f4258"], ground: "#24313b", top: "#3fb0a0" },    // Synthesis
  ];
  const DATA_FROM = ZONES[5].to;
  const DOTS = [];
  for (let x = 120; x < WORLD - 180; x += 85) DOTS.push({ x: x + ((x * 7) % 30), y: GROUND - (x % 3 === 0 ? 44 : 20), got: false });

  const P = { x: 60, y: GROUND, vx: 0, vy: 0, ground: true, face: 1, t: 0 };
  const keys = {};
  let S = 2, VW = 400, ctx, cam = 0, got = 0, active = -1, started = false, visible = true, last = 0, look = "kid";
  const rain = Array.from({ length: 80 }, () => ({ x: Math.random() * 700, y: Math.random() * VH }));
  let shower = 0, showerT = 0; // London showers: rare, short
  const pops = [], poofs = [];

  function size() {
    const w = cv.clientWidth, h = cv.clientHeight;
    ctx = fitCanvas(cv, w, h); S = h / VH; VW = w / S;
    ctx.imageSmoothingEnabled = false;
  }
  new ResizeObserver(size).observe(cv);
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(cv);

  const lerp = (a, b, t) => a + (b - a) * t;
  const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  const mix = (c1, c2, t) => { const a = hex(c1), b = hex(c2); return "#" + a.map((v, i) => Math.round(lerp(v, b[i], t)).toString(16).padStart(2, "0")).join(""); };
  function zoneAt(wx) { const i = ZONES.findIndex((z) => wx < z.to); return i < 0 ? ZONES.length - 1 : i; }
  function zoneColors(wx) {
    const i = zoneAt(wx), z = ZONES[i], n = ZONES[i + 1];
    const t = n ? Math.max(0, Math.min(1, (wx - (z.to - 120)) / 240)) : 0;
    const k = (a, b) => (n ? mix(a, b, t) : a);
    return { i, name: z.name, sky0: k(z.sky[0], n && n.sky[0]), sky1: k(z.sky[1], n && n.sky[1]), ground: k(z.ground, n && n.ground), top: k(z.top, n && n.top) };
  }

  const R = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), w, h); };
  const circ = (x, y, r, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); };
  // background landmark with parallax p, centred on screen when the camera is centred on wx
  const bg = (wx, p) => VW / 2 + (wx - (cam + VW / 2)) * p;
  const near = (wx, p, pad = 140) => { const s = bg(wx, p); return s > -pad && s < VW + pad; };

  function landmarks(ts) {
    const sil = "rgba(40,30,40,.28)", sil2 = "rgba(40,30,40,.18)";
    // São Luís: the bay with a sailing boat, tiled colonial façades, palm trees
    if (near(380, 0.5, 400)) {
      const sx = bg(380, 0.3);
      R(sx - 400, GROUND - 34, 800, 20, "#2f86b8");
      for (let i = 0; i < 30; i++) R(sx - 400 + i * 27 + ((ts / 90) % 27), GROUND - 30 + (i % 3) * 5, 8, 1, "rgba(255,255,255,.5)");
      const bx = bg(520, 0.3) + Math.sin(ts / 1500) * 6;
      R(bx - 10, GROUND - 36, 20, 4, "#6b4a2e"); ctx.fillStyle = "#d9452b"; ctx.beginPath(); ctx.moveTo(bx - 1, GROUND - 37); ctx.lineTo(bx - 1, GROUND - 58); ctx.lineTo(bx + 11, GROUND - 38); ctx.fill();
      const fac = ["#f2c14e", "#6fa8dc", "#e58f8f", "#f5f0e6", "#8fc6a0"];
      for (let h = 0; h < 5; h++) {
        const x = bg(250 + h * 62, 0.75), w = 40, ht = 44 + (h % 2) * 8, top = GROUND - ht;
        R(x, top, w, ht, fac[h]); R(x - 2, top - 4, w + 4, 4, "#b5523b");
        for (let ty = top + 4; ty < GROUND - 4; ty += 4) for (let tx = x + 2; tx < x + w - 2; tx += 4) R(tx, ty, 2, 2, (tx + ty) % 8 ? "rgba(40,80,160,.35)" : "rgba(255,255,255,.4)"); // azulejo tiles
        for (const wx of [x + 6, x + 25]) { R(wx, top + 8, 9, 12, "#f5f0e6"); R(wx + 1, top + 9, 7, 11, "#3a4b5c"); R(wx, GROUND - 18, 9, 18, "#f5f0e6"); R(wx + 1, GROUND - 17, 7, 17, "#6b4a2e"); }
      }
      for (const tx of [120, 620, 720]) {
        const s = bg(tx, 0.85);
        for (let k = 0; k < 9; k++) R(s + Math.sin(k / 3) * 3, GROUND - k * 5 - 5, 3, 5, "#8a6a45");
        const cx = s + 3, cy = GROUND - 48;
        ctx.strokeStyle = "#3f8f3a"; ctx.lineWidth = 3;
        for (const a of [-2.8, -2.2, -1.6, -1, -0.4]) { ctx.beginPath(); ctx.moveTo(cx, cy); ctx.quadraticCurveTo(cx + Math.cos(a) * 12, cy + Math.sin(a) * 12, cx + Math.cos(a) * 18, cy + Math.sin(a) * 6 + 8); ctx.stroke(); }
      }
    }
    // Brasília: Congress towers and bowls, ipê trees
    let x = bg(1180, 0.5);
    if (near(1180, 0.5)) {
      R(x - 60, GROUND - 14, 130, 6, sil); R(x - 2, GROUND - 72, 7, 58, sil); R(x + 8, GROUND - 72, 7, 58, sil);
      ctx.fillStyle = sil; ctx.beginPath(); ctx.arc(x - 34, GROUND - 14, 16, Math.PI, 0); ctx.fill();
      ctx.beginPath(); ctx.arc(x + 46, GROUND - 30, 18, 0, Math.PI); ctx.fill();
    }
    for (const tx of [880, 1330, 1430]) { if (!near(tx, 0.8)) continue; const s = bg(tx, 0.8); R(s, GROUND - 26, 3, 26, "#6b4a2e"); for (const [dx, dy] of [[-6, -30], [2, -36], [7, -28], [-1, -26]]) circ(s + dx, GROUND + dy, 7, "#f2c230"); }
    // Washington: Capitol dome, obelisk, cherry trees
    if (near(1820, 0.5)) {
      x = bg(1820, 0.5);
      R(x - 40, GROUND - 26, 80, 20, sil); R(x - 12, GROUND - 40, 24, 14, sil);
      ctx.fillStyle = sil; ctx.beginPath(); ctx.arc(x, GROUND - 40, 14, Math.PI, 0); ctx.fill(); R(x - 2, GROUND - 62, 4, 9, sil);
    }
    if (near(2140, 0.4)) { x = bg(2140, 0.4); ctx.fillStyle = sil2; ctx.beginPath(); ctx.moveTo(x - 5, GROUND - 6); ctx.lineTo(x - 3, GROUND - 100); ctx.lineTo(x, GROUND - 106); ctx.lineTo(x + 3, GROUND - 100); ctx.lineTo(x + 5, GROUND - 6); ctx.fill(); }
    for (const tx of [1540, 1920, 2220]) { if (!near(tx, 0.8)) continue; const s = bg(tx, 0.8); R(s, GROUND - 22, 3, 22, "#5b4030"); for (const [dx, dy] of [[-6, -26], [3, -31], [8, -23], [0, -21]]) circ(s + dx, GROUND + dy, 7, "#f2b8c8"); }
    // London: clock tower, terraces, a red bus, then Regent's Park with a white Nash terrace
    if (near(2700, 0.5)) {
      x = bg(2700, 0.5);
      R(x, GROUND - 96, 14, 90, sil); ctx.fillStyle = sil; ctx.beginPath(); ctx.moveTo(x - 1, GROUND - 96); ctx.lineTo(x + 7, GROUND - 118); ctx.lineTo(x + 15, GROUND - 96); ctx.fill();
      circ(x + 7, GROUND - 82, 4, "rgba(255,255,240,.6)");
    }
    for (let i = 0; i < 5; i++) if (near(2380 + i * 34, 0.5)) R(bg(2380 + i * 34, 0.5) - 15, GROUND - 34 - (i % 2) * 6, 30, 30 + (i % 2) * 6, sil2);
    if (near(2780, 0.9)) {
      const b = bg(2780, 0.9);
      R(b, GROUND - 22, 34, 18, "#c63a2f"); R(b, GROUND - 22, 34, 2, "#9e2d24");
      for (let i = 0; i < 4; i++) { R(b + 3 + i * 8, GROUND - 19, 5, 4, "#cfe3ef"); R(b + 3 + i * 8, GROUND - 12, 5, 4, "#cfe3ef"); }
      R(b + 5, GROUND - 4, 5, 4, "#222"); R(b + 24, GROUND - 4, 5, 4, "#222");
    }
    // Sciences Po, remote: a lockdown room, with Paris on the laptop screen
    if (cam + VW > ZONES[3].to - 140 && cam < ZONES[4].to + 140) {
      x = bg(2990, 0.6); // window onto an empty street
      R(x, GROUND - 104, 56, 46, "#f7f1e4"); R(x + 3, GROUND - 101, 50, 40, "#9cc9e8");
      R(x + 3, GROUND - 74, 50, 13, "#b9b2a6"); R(x + 27, GROUND - 101, 2, 40, "#f7f1e4"); R(x + 3, GROUND - 82, 50, 2, "#f7f1e4");
      x = bg(3110, 0.6); // calendar, every day crossed off
      R(x, GROUND - 100, 30, 34, "#fffdf6"); R(x, GROUND - 100, 30, 6, "#c63a2f");
      ctx.fillStyle = "#2b231b"; ctx.font = "5px " + MONO; ctx.textAlign = "center"; ctx.fillText("2020", x + 15, GROUND - 95);
      ctx.strokeStyle = "rgba(198,58,47,.8)"; ctx.lineWidth = 1;
      for (let r = 0; r < 4; r++) for (let c = 0; c < 5; c++) { const cx = x + 3 + c * 5.5, cy = GROUND - 90 + r * 6; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + 3, cy + 3); ctx.moveTo(cx + 3, cy); ctx.lineTo(cx, cy + 3); ctx.stroke(); }
      x = bg(3330, 0.6); // bookshelf
      R(x, GROUND - 76, 44, 70, "#7d5c40");
      for (let sh = 0; sh < 3; sh++) { R(x + 2, GROUND - 74 + sh * 23, 40, 2, "#5e4430"); for (let b = 0; b < 8; b++) R(x + 3 + b * 5, GROUND - 70 + sh * 23 + (b % 3), 4, 18 - (b % 3), ["#2f6fb0", "#c63a2f", "#3f8f3a", "#f2c230", "#6b4a8c"][(b + sh) % 5]); }
      const d = bg(3210, 1); // desk, laptop on a video call
      R(d - 26, GROUND - 22, 52, 3, "#6b4a2e"); R(d - 24, GROUND - 19, 2, 19, "#6b4a2e"); R(d + 22, GROUND - 19, 2, 19, "#6b4a2e");
      R(d - 14, GROUND - 40, 28, 18, "#2b2f36"); R(d - 13, GROUND - 39, 26, 16, "#1b2230"); R(d - 16, GROUND - 23, 32, 2, "#2b2f36");
      const tiles = [[d - 12, GROUND - 38], [d + 1, GROUND - 38], [d - 12, GROUND - 30], [d + 1, GROUND - 30]];
      tiles.forEach(([tx, ty], k) => {
        R(tx, ty, 11, 7, k === 3 ? "#9cc9e8" : "#36445a");
        if (k === 3) { ctx.fillStyle = "#3a3f4a"; ctx.beginPath(); ctx.moveTo(tx + 3, ty + 7); ctx.lineTo(tx + 5.5, ty + 1); ctx.lineTo(tx + 8, ty + 7); ctx.fill(); } // Paris
        else { circ(tx + 5.5, ty + 3, 1.6, "#c98d68"); R(tx + 3, ty + 5, 5, 2, ["#a9c7e2", "#e58f8f", "#8fc6a0"][k]); }
      });
      R(d + 18, GROUND - 26, 4, 4, "#f4ecd8"); R(d + 22, GROUND - 25, 1, 2, "#f4ecd8"); // mug
      R(d - 40, GROUND - 14, 10, 14, "#b5523b"); circ(d - 35, GROUND - 18, 7, "#4f8a43"); // plant
    }
    if (near(3720, 0.6)) {
      x = bg(3720, 0.6);
      R(x - 60, GROUND - 40, 120, 34, "#efe9dc"); R(x - 64, GROUND - 44, 128, 4, "#d9d1c0");
      for (let c = 0; c < 9; c++) R(x - 54 + c * 13, GROUND - 38, 3, 32, "#d9d1c0");
      for (const tx of [3660, 3800]) { const s = bg(tx, 0.9); R(s, GROUND - 20, 3, 20, "#5b4030"); circ(s + 1, GROUND - 28, 12, "#4f8a43"); }
    }
    // Synthesis Partners: a data world, with a grid, floating charts, a network, a desk
    if (cam + VW > DATA_FROM - 200) {
      const fade = Math.max(0, Math.min(1, (cam + VW / 2 - (DATA_FROM - 120)) / 240));
      ctx.globalAlpha = fade;
      ctx.strokeStyle = "rgba(63,176,160,.18)"; ctx.lineWidth = 1;
      const off = (cam * 0.3) % 20;
      for (let gx = -off; gx < VW; gx += 20) { ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, GROUND); ctx.stroke(); }
      for (let gy = 10; gy < GROUND; gy += 20) { ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(VW, gy); ctx.stroke(); }
      const nodes = [[4020, 40], [4080, 70], [4160, 30], [4240, 62], [4320, 36], [4400, 72], [4480, 44]].map(([wx, y]) => [bg(wx, 0.5), y + Math.sin(ts / 900 + wx) * 3]);
      ctx.strokeStyle = "rgba(111,191,140,.45)";
      nodes.forEach((a, i) => nodes.slice(i + 1, i + 3).forEach((b) => { ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); }));
      nodes.forEach(([nx, ny]) => circ(nx, ny, 2.5, "#9fe3c8"));
      for (const [wx, n] of [[4060, 5], [4360, 6]]) {
        const s = bg(wx, 0.7), bob = Math.sin(ts / 700 + wx) * 2;
        R(s - 2, GROUND - 70 + bob, n * 6 + 4, 40, "rgba(15,34,51,.7)");
        for (let i = 0; i < n; i++) { const h = 6 + ((i * 7 + Math.floor(ts / 600)) % 5) * 6; R(s + 1 + i * 6, GROUND - 32 + bob - h, 4, h, i % 2 ? "#3fb0a0" : "#f2c14e"); }
      }
      const d = bg(4200, 1);
      R(d - 20, GROUND - 16, 40, 3, "#8a6a45"); R(d - 18, GROUND - 13, 2, 13, "#8a6a45"); R(d + 16, GROUND - 13, 2, 13, "#8a6a45");
      R(d - 12, GROUND - 32, 24, 15, "#0b141c"); R(d - 11, GROUND - 31, 22, 13, "#12324a"); R(d - 1, GROUND - 17, 2, 2, "#0b141c");
      ctx.strokeStyle = "#6fbf8c"; ctx.beginPath(); ctx.moveTo(d - 9, GROUND - 21);
      for (let i = 1; i <= 6; i++) ctx.lineTo(d - 9 + i * 3, GROUND - 21 - ((i * 5 + Math.floor(ts / 400)) % 7)); ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }

  // ---- the character, ageing as the route goes on ----
  const LOOKS = {
    kid:      { legs: 3, torso: 4, w: 6, top: "#f2c230", bottom: "#2f6fb0", arm: "skin" },
    college:  { legs: 4, torso: 5, w: 7, top: "#3f8f3a", bottom: "#33507a", arm: "skin" },
    grad:     { legs: 5, torso: 5, w: 8, top: "#a9c7e2", bottom: "#c9b48f", arm: "skin" },
    suit:     { legs: 5, torso: 5, w: 8, top: "#25304a", bottom: "#25304a", arm: "#25304a", tie: true },
    backpack: { legs: 5, torso: 5, w: 8, top: "#7a5a8c", bottom: "#3a3f4a", arm: "#7a5a8c", pack: true },
    remote:   { legs: 5, torso: 5, w: 8, top: "#f4f4f4", bottom: "#c96f6f", arm: "#f4f4f4", mask: true }, // work shirt, pyjama bottoms
    phd:      { legs: 5, torso: 5, w: 8, top: "#16161c", bottom: "#16161c", arm: "#16161c", gown: true, cap: true },
    hoodie:   { legs: 5, torso: 5, w: 8, top: "#5f6b78", bottom: "#2d3440", arm: "#5f6b78", hood: true },
  };
  const SKIN = "#c98d68", HAIR = "#2a1c14";
  function sprite(x, y) {
    const o = LOOKS[look], f = P.face, w = o.w, hw = w / 2;
    const walk = P.ground && Math.abs(P.vx) > 0.2 ? Math.floor(P.t / 6) % 2 : -1;
    const legTop = y - o.legs, torsoTop = legTop - o.torso, headTop = torsoTop - 5;
    if (o.pack) R(f > 0 ? x - hw - 3 : x + hw, torsoTop, 3, o.torso, "#c0532f");
    R(x - 3, headTop - 1, 6, 2, HAIR);
    R(x - 3, headTop + 1, 6, 4, SKIN);
    R(x + (f > 0 ? 1 : -2), headTop + 2, 1, 1, "#20140c");
    R(f > 0 ? x - 3 : x + 2, headTop + 1, 1, 2, HAIR);
    if (o.hood) R(x - hw, torsoTop - 1, w, 2, "#4d5763");
    R(x - hw, torsoTop, w, o.torso, o.top);
    if (o.tie) { R(x - 1, torsoTop, 3, 1, "#f4f4f4"); R(x, torsoTop + 1, 1, o.torso - 1, "#b8322a"); }
    if (o.hood) { R(x - 1, torsoTop + 1, 1, 2, "#e8e8e8"); R(x + 1, torsoTop + 1, 1, 2, "#e8e8e8"); }
    if (o.gown) { R(x - hw, legTop, w, o.legs - 1, o.top); R(x - 1, torsoTop, 3, 3, "#1f5d3a"); }
    const arm = o.arm === "skin" ? SKIN : o.arm;
    R(x - hw - 1, torsoTop + (walk === 0 ? 1 : 0), 1, o.torso - 1, arm); R(x + hw, torsoTop + (walk === 1 ? 1 : 0), 1, o.torso - 1, arm);
    const L = (a, b, h) => { R(x + a, y - h, 2, h, o.gown ? "#16161c" : o.bottom); R(x + b, y - h, 2, h, o.gown ? "#16161c" : o.bottom); };
    const lh = o.gown ? 1 : o.legs;
    if (!P.ground) { R(x - 3, y - lh - 1, 2, lh, o.bottom); R(x + 1, y - lh, 2, lh, o.bottom); }
    else if (walk === 0) L(-4, 1, lh); else if (walk === 1) L(-2, 2, lh); else L(-3, 1, lh);
    if (o.mask) { R(x - 3, headTop + 3, 6, 2, "#bfe3f2"); R(f > 0 ? x - 3 : x + 2, headTop + 2, 1, 1, "#bfe3f2"); }
    if (o.cap) { R(x - 5, headTop - 3, 10, 1, "#111"); R(x - 2, headTop - 2, 5, 1, "#111"); R(x + (f > 0 ? -5 : 4), headTop - 3, 1, 4, "#e8b923"); }
  }

  function showStop(i) {
    if (i === active) return; active = i;
    const s = STOPS[i];
    let extra = "";
    if (s.name === "next?" && got === DOTS.length) extra = ` <b>All ${DOTS.length} observations collected. Enough to run a regression.</b>`;
    const ph = (t) => t.replace(/\[([^\]]+)\]/g, '<span class="ph">[$1]</span>'); // hidden on the live site by site.css
    card.innerHTML = `<span class="label">${s.yrs ? `<span class="${s.yrs.includes("[") ? "ph" : ""}">${s.yrs} · </span>` : ""}${s.name}</span><h3>${s.title}</h3><p>${ph(s.text)}${extra}</p>`;
  }

  function update(dt) {
    const k = dt / 16.7;
    const dir = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    if (dir) { P.vx = lerp(P.vx, dir * 1.8, 0.2 * k); P.face = dir; started = true; } else P.vx = lerp(P.vx, 0, 0.25 * k);
    if (keys.jump && P.ground) { P.vy = -5.4; P.ground = false; started = true; }
    P.vy += 0.33 * k; P.x += P.vx * k; P.y += P.vy * k;
    if (P.y >= GROUND) { P.y = GROUND; P.vy = 0; P.ground = true; }
    P.x = Math.max(10, Math.min(WORLD - 10, P.x)); P.t += k;
    cam = Math.max(0, Math.min(WORLD - VW, P.x - VW * 0.4));

    // outfit follows the last signpost you've reached
    let li = 0; STOPS.forEach((s, i) => { if (P.x >= s.x - 50) li = i; });
    if (STOPS[li].look !== look) { look = STOPS[li].look; for (let i = 0; i < 10; i++) poofs.push({ x: P.x, y: P.y - 8, vx: Math.cos(i * 0.63) * 1.2, vy: Math.sin(i * 0.63) * 1.2, life: 1 }); }
    poofs.forEach((p) => { p.x += p.vx * k; p.y += p.vy * k; p.life -= 0.04 * k; });
    while (poofs.length && poofs[0].life <= 0) poofs.shift();

    // London weather: a short shower now and then, otherwise sunshine
    const inLondon = ZONES[zoneAt(cam + VW / 2)].name === "london";
    if (showerT > 0) showerT -= dt; else if (inLondon && Math.random() < dt / 9000) showerT = 3000 + Math.random() * 2500;
    shower = lerp(shower, showerT > 0 && inLondon ? 1 : 0, 0.04 * k);

    for (const d of DOTS) if (!d.got && Math.abs(d.x - P.x) < 7 && Math.abs(d.y - (P.y - 9)) < 12) { d.got = true; got++; pops.push({ x: d.x, y: d.y, life: 1 }); }
    pops.forEach((p) => { p.y -= 0.4 * k; p.life -= 0.02 * k; });
    while (pops.length && pops[0].life <= 0) pops.shift();
    let best = -1, bd = 160;
    STOPS.forEach((s, i) => { const d = Math.abs(s.x - P.x); if (d < bd) { bd = d; best = i; } });
    if (best >= 0) showStop(best);
    hud.textContent = `data points collected: ${got} / ${DOTS.length}`;
  }

  function draw(ts) {
    const zc = zoneColors(cam + VW / 2);
    ctx.save(); ctx.scale(S, S);
    const g = ctx.createLinearGradient(0, 0, 0, GROUND);
    g.addColorStop(0, mix(zc.sky0, "#7d8794", shower * 0.7)); g.addColorStop(1, mix(zc.sky1, "#b9c0c7", shower * 0.7));
    ctx.fillStyle = g; ctx.fillRect(0, 0, VW + 1, GROUND);
    if (zc.name !== "data" && zc.name !== "home") { const dusk = zc.name === "brasilia"; ctx.globalAlpha = 1 - shower; circ(VW * 0.82, dusk ? 70 : 32, dusk ? 16 : 11, dusk ? "#ffd38a" : "#fff3b0"); ctx.globalAlpha = 1; }
    landmarks(ts);
    R(0, GROUND, VW + 1, VH - GROUND, zc.ground); R(0, GROUND, VW + 1, 3, zc.top);
    for (let wx = Math.floor(cam / 37) * 37; wx < cam + VW; wx += 37) R(wx - cam + ((wx * 13) % 17), GROUND + 8 + ((wx * 7) % 18), 3, 2, "rgba(0,0,0,.18)");
    ctx.font = "6px " + MONO; ctx.textAlign = "center";
    for (const s of STOPS) {
      const x = s.x - cam; if (x < -60 || x > VW + 60) continue;
      R(x - 1, GROUND - 22, 2, 22, "#5a3d26");
      const w = ctx.measureText(s.name).width + 8;
      R(x - w / 2, GROUND - 34, w, 12, "#f4ecd8"); R(x - w / 2, GROUND - 34, w, 1, "#5a3d26"); R(x - w / 2, GROUND - 23, w, 1, "#5a3d26");
      ctx.fillStyle = "#2b231b"; ctx.fillText(s.name, x, GROUND - 26);
    }
    for (const d of DOTS) {
      if (d.got) continue;
      const x = d.x - cam, bob = Math.sin(ts / 300 + d.x) * 1.5; if (x < -5 || x > VW + 5) continue;
      circ(Math.round(x), Math.round(d.y + bob), 3, d.x >= DATA_FROM ? "#9fe3c8" : "#1f5d3a");
      R(x - 1, d.y + bob - 1, 1, 1, "rgba(255,255,255,.7)");
    }
    for (const p of pops) { ctx.globalAlpha = Math.max(0, p.life); ctx.fillStyle = "#1f5d3a"; ctx.fillText("+1", p.x - cam, p.y); }
    for (const p of poofs) { ctx.globalAlpha = Math.max(0, p.life); circ(p.x - cam, p.y, 2, "#ffffff"); }
    ctx.globalAlpha = 1;
    sprite(P.x - cam, P.y);
    if (shower > 0.02) {
      ctx.fillStyle = `rgba(225,235,245,${0.55 * shower})`;
      for (const r of rain) { r.y += 3; r.x -= 0.6; if (r.y > GROUND) { r.y = -5; r.x = Math.random() * (VW + 40); } ctx.fillRect(Math.round(r.x), Math.round(r.y), 1, 4); }
    }
    if (!started) {
      R(0, 0, VW + 1, VH, "rgba(0,0,0,.35)");
      ctx.fillStyle = "#fff"; ctx.font = "8px " + MONO;
      ctx.fillText(document.activeElement === cv ? "→ to walk · space to jump" : "click to play", VW / 2, VH / 2);
    }
    ctx.restore();
  }

  function loop(ts) {
    const dt = Math.min(50, ts - (last || ts)); last = ts;
    if (cv.clientWidth && Math.abs(cv.clientWidth - VW * S) > 1) size(); // catches a missed resize (e.g. laid out while hidden)
    if (visible && ctx) { update(dt); draw(ts); }
    requestAnimationFrame(loop);
  }

  const map = { ArrowLeft: "left", a: "left", ArrowRight: "right", d: "right", " ": "jump", ArrowUp: "jump", w: "jump" };
  cv.tabIndex = 0;
  cv.addEventListener("pointerdown", () => cv.focus());
  cv.addEventListener("keydown", (e) => { const k = map[e.key]; if (k) { keys[k] = true; e.preventDefault(); } });
  cv.addEventListener("keyup", (e) => { const k = map[e.key]; if (k) keys[k] = false; });
  cv.addEventListener("blur", () => { keys.left = keys.right = keys.jump = false; });
  box.querySelectorAll(".pads button").forEach((b) => {
    const k = b.dataset.k;
    b.addEventListener("pointerdown", (e) => { e.preventDefault(); keys[k] = true; });
    ["pointerup", "pointerleave", "pointercancel"].forEach((ev) => b.addEventListener(ev, () => { keys[k] = false; }));
  });

  // debug/preview hook: jump the character to a world x
  window.GGgame = { goto(x) { P.x = x; started = true; } };

  size(); showStop(0); requestAnimationFrame(loop);
})();
