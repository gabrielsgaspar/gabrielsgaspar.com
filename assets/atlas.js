// Songs atlas (songs.html): a world map of song counts or topic averages, and song samples per country.
// Data: data/songs-atlas/ (contract in docs/data/songs-atlas.md), written by scripts/export_songs_atlas.py.
(function () {
  const $ = (s) => document.querySelector(s);
  const DATA = "data/songs-atlas/";
  const NS = "http://www.w3.org/2000/svg";
  const fmt = (n) => n.toLocaleString("en-GB");
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const ord = (n) => n + (n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th");
  const fold = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const COUNT_BREAKS = [10, 100, 1e3, 1e4, 1e5];
  const COUNT_LABELS = ["1", "10", "100", "1k", "10k", "100k"];

  const q = new URLSearchParams(location.search);
  const state = { topic: q.get("topic") || "", iso: (q.get("c") || "").toUpperCase(), bucket: 0 };
  let meta, geo, scale, ranked = [], rank = {};
  const paths = {}, rows = {}, samples = {};

  Promise.all(["countries.json", "map.json"].map((f) => fetch(DATA + f).then((r) => { if (!r.ok) throw new Error(f); return r.json(); })))
    .then(([m, g]) => { meta = m; geo = g; init(); })
    .catch(() => { $("#panel").innerHTML = `<p class="hint">Couldn't load the data. Try reloading the page.</p>`; });

  // ---------- setup ----------
  function init() {
    const cs = meta.countries;
    const stat = { songs: fmt(Object.values(cs).reduce((a, c) => a + c.songs, 0)), countries: Object.keys(cs).length,
      min: meta.min_scored, sample: meta.sample_size, release: meta.release };
    document.querySelectorAll("[data-stat]").forEach((el) => { el.textContent = stat[el.dataset.stat]; });

    const sel = $("#topic");
    for (const f of meta.families) {
      const g = document.createElement("optgroup"); g.label = f.label;
      for (const t of f.topics) g.append(new Option(meta.topics[t].label, t));
      sel.append(g);
    }
    if (!meta.topics[state.topic]) state.topic = "";
    sel.value = state.topic;
    sel.addEventListener("change", () => { state.topic = sel.value; render(); });

    buildMap();
    buildTable();
    if (!cs[state.iso]) state.iso = "";
    render();
  }

  function buildMap() {
    const svg = $("#map");
    svg.setAttribute("viewBox", `0 0 ${geo.width} ${geo.height}`);
    svg.innerHTML = `<defs><pattern id="few-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">` +
      `<rect width="6" height="6" style="fill:var(--nodata)"/><rect width="2.5" height="6" style="fill:var(--few)"/></pattern></defs>`;
    for (const [iso, d] of Object.entries(geo.paths)) {
      const p = document.createElementNS(NS, "path");
      p.setAttribute("d", d); p.dataset.iso = iso;
      svg.append(p); paths[iso] = p;
    }
    const box = svg.parentElement, tip = $("#tip");
    svg.addEventListener("pointermove", (e) => {
      const iso = e.target.dataset && e.target.dataset.iso;
      if (!iso || e.pointerType === "touch") { tip.hidden = true; return; }
      const r = box.getBoundingClientRect();
      tip.innerHTML = `<b>${esc(name(iso))}</b><span>${esc(describe(iso))}</span>`;
      tip.style.left = e.clientX - r.left + "px"; tip.style.top = e.clientY - r.top + "px";
      tip.hidden = false;
    });
    svg.addEventListener("pointerleave", () => { tip.hidden = true; });
    svg.addEventListener("click", (e) => {
      const iso = e.target.dataset && e.target.dataset.iso;
      if (iso && meta.countries[iso]) select(iso);
    });
  }

  function buildTable() {
    const body = $("#table tbody");
    for (const [iso, c] of Object.entries(meta.countries)) {
      const tr = document.createElement("tr");
      tr.innerHTML = `<td><button type="button">${esc(c.name)}</button></td><td class="num"><span>${fmt(c.songs)}</span></td><td class="num val"><span></span></td>`;
      tr.querySelector("button").addEventListener("click", () => { select(iso); $("#map").scrollIntoView({ behavior: "smooth", block: "nearest" }); });
      tr.dataset.key = fold(c.name + " " + iso);
      body.append(tr); rows[iso] = tr;
    }
    $("#filter").addEventListener("input", (e) => {
      const k = fold(e.target.value.trim());
      for (const tr of Object.values(rows)) tr.hidden = k !== "" && !tr.dataset.key.includes(k);
    });
  }

  // ---------- values ----------
  const ti = () => Number(state.topic.slice(1)) - 1;
  const name = (iso) => (meta.countries[iso] ? meta.countries[iso].name : iso);
  function value(iso) { // number, null (too few scored songs) or undefined (no songs)
    const c = meta.countries[iso];
    if (!c || !c.songs) return undefined;
    if (!state.topic) return c.songs;
    return c.mean ? c.mean[ti()] : null;
  }
  function klass(v) {
    if (v === undefined) return "nd";
    if (v === null) return "few";
    if (!state.topic) return "q" + (1 + COUNT_BREAKS.filter((b) => v >= b).length);
    return "q" + (1 + scale.breaks.filter((b) => v >= b).length);
  }
  function describe(iso) {
    const v = value(iso), c = meta.countries[iso];
    if (v === undefined) return "No songs yet";
    if (!state.topic) return `${fmt(v)} songs, ${ord(rank[iso])} of ${ranked.length}`;
    if (v === null) return `${fmt(c.scored)} scored songs, too few for an average`;
    return `Average ${v.toFixed(1)}, ${ord(rank[iso])} of ${ranked.length}`;
  }

  // ---------- render ----------
  function render() {
    const isos = Object.keys(meta.countries).filter((i) => typeof value(i) === "number");
    ranked = isos.sort((a, b) => value(b) - value(a));
    rank = Object.fromEntries(ranked.map((iso, k) => [iso, k + 1]));
    if (state.topic) { // six equal-sized groups of countries, so a few outliers don't wash out the map
      const vals = ranked.map(value).reverse();
      const breaks = [1, 2, 3, 4, 5].map((k) => vals[Math.floor((k * vals.length) / 6)]);
      scale = { lo: vals[0], hi: vals[vals.length - 1], breaks };
    }
    for (const [iso, p] of Object.entries(paths)) p.setAttribute("class", klass(value(iso)) + (iso === state.iso ? " sel" : ""));
    if (state.iso && paths[state.iso]) paths[state.iso].parentNode.append(paths[state.iso]); // selected outline on top
    legend(); table(); panel(); url();
    const t = meta.topics[state.topic];
    $("#topic-def").textContent = t ? t.definition : "How many songs of each country are in the research dataset.";
  }

  function legend() {
    let sw = "";
    for (let k = 0; k < 6; k++) {
      const label = state.topic ? round(k ? scale.breaks[k - 1] : scale.lo) : COUNT_LABELS[k];
      sw += `<span class="sw"><i style="background:var(--q${k + 1})"></i>${label}</span>`;
    }
    const few = state.topic ? `<span class="extra"><i class="few-sw"></i>Too few</span>` : "";
    $("#legend").innerHTML = sw + few + `<span class="extra"><i style="background:var(--nodata)"></i>No data</span>`;
  }
  const round = (v) => v.toFixed(1);

  function table() {
    const t = $("#table");
    t.classList.toggle("no-val", !state.topic);
    $("#th-value").textContent = "Average";
    const body = t.tBodies[0];
    const order = [...ranked, ...Object.keys(rows).filter((i) => !rank[i]).sort((a, b) => name(a).localeCompare(name(b)))];
    for (const iso of order) {
      const tr = rows[iso], v = value(iso);
      tr.querySelector(".val span").textContent = state.topic ? (typeof v === "number" ? v.toFixed(1) : "–") : "";
      tr.classList.toggle("sel", iso === state.iso);
      body.append(tr);
    }
  }

  function select(iso) {
    state.iso = iso === state.iso ? "" : iso;
    render();
  }

  function chips(list, attr) {
    return `<ul class="chips">${list.map(([key, label, v]) => `<li><button type="button" data-${attr}="${esc(key)}">${esc(label)}<span class="v">${esc(v)}</span></button></li>`).join("")}</ul>`;
  }

  function panel() {
    const p = $("#panel");
    if (!state.iso) {
      const top = ranked.slice(0, 6).map((i) => [i, name(i), state.topic ? value(i).toFixed(1) : compact(value(i))]);
      p.innerHTML = `<p class="hint">Pick a country on the map, or find it in the table below.</p>` +
        `<p class="sub">${state.topic ? "Sung about most" : "Most songs"}</p>` + chips(top, "iso");
      return wire(p);
    }
    const c = meta.countries[state.iso];
    const years = c.years ? `, ${c.years[0]} to ${c.years[1]}` : "";
    let html = `<h2>${esc(c.name)}</h2><p class="meta">${fmt(c.songs)} songs${years}</p>`;
    if (!state.topic) {
      if (c.mean) {
        const top = c.mean.map((v, k) => ["T" + String(k + 1).padStart(2, "0"), v]).sort((a, b) => b[1] - a[1]).slice(0, 6);
        html += `<p class="sub">Highest average topics here</p>` + chips(top.map(([t, v]) => [t, meta.topics[t].label, v.toFixed(1)]), "topic");
      }
      p.innerHTML = html + `<p class="note">Pick a topic to sample this country's songs.</p>`;
      return wire(p);
    }
    const v = value(state.iso);
    html += `<p class="avg">${typeof v === "number" ? `Average <b>${v.toFixed(1)}</b> on ${esc(meta.topics[state.topic].label)}, ${ord(rank[state.iso])} of ${ranked.length}` : `Too few scored songs for an average on ${esc(meta.topics[state.topic].label)}.`}</p>`;
    const s = samples[state.iso];
    if (s === undefined) {
      p.innerHTML = html + `<p class="note">Loading songs…</p>`;
      const iso = state.iso;
      fetch(`${DATA}samples/${iso}.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null)
        .then((d) => { samples[iso] = d; if (state.iso === iso) panel(); });
      return;
    }
    if (!s) { p.innerHTML = html + `<p class="empty-list">There are no song titles to sample for this country yet.</p>`; return; }
    const t = s.topics[state.topic];
    html += `<div class="ranges" role="group" aria-label="Score range">` + meta.buckets.map((b, k) =>
      `<button type="button" data-bucket="${k}" aria-pressed="${k === state.bucket}">${esc(b.label)}<span class="n">${compact(t.n[k])}</span></button>`).join("") + `</div>`;
    const yr = (i) => s.songs[i][2] ?? 9999; // oldest first shows the spread across decades
    const list = t.s[state.bucket].slice().sort((x, y) => yr(x[0]) - yr(y[0])), b = meta.buckets[state.bucket];
    if (!list.length) {
      html += `<p class="empty-list">No songs from ${esc(c.name)} score ${esc(b.label.toLowerCase())} on this topic.</p>`;
    } else {
      html += `<ul class="songs">` + list.map(([i, sc]) => {
        const [title, artist, year] = s.songs[i];
        const yt = "https://www.youtube.com/results?search_query=" + encodeURIComponent(`${artist} ${title}`);
        return `<li><div><span class="t">${esc(title)}</span><span class="a">${esc(artist)}${year ? ", " + year : ""}</span></div>` +
          `<span class="sc" title="Score">${sc}</span>` +
          `<a class="play" href="${yt}" target="_blank" rel="noopener" aria-label="Search YouTube for ${esc(title)} by ${esc(artist)}"><svg class="i" aria-hidden="true"><use href="assets/icons.svg#play"/></svg></a></li>`;
      }).join("") + `</ul>`;
      const total = t.n[state.bucket];
      html += `<p class="note">${list.length < total ? `A sample of ${list.length} of ${fmt(total)} songs.` : total === 1 ? "The only one." : `All ${fmt(total)} songs.`}</p>`;
    }
    p.innerHTML = html;
    wire(p);
  }
  const compact = (n) => (n >= 1e6 ? (n / 1e6).toFixed(1) + "M" : n >= 1e4 ? Math.round(n / 1e3) + "k" : fmt(n));

  function wire(p) {
    p.querySelectorAll("[data-iso]").forEach((b) => b.addEventListener("click", () => select(b.dataset.iso)));
    p.querySelectorAll("[data-topic]").forEach((b) => b.addEventListener("click", () => { state.topic = b.dataset.topic; $("#topic").value = state.topic; render(); }));
    p.querySelectorAll("[data-bucket]").forEach((b) => b.addEventListener("click", () => { state.bucket = Number(b.dataset.bucket); panel(); }));
  }

  function url() { // keep the view in the address so it can be shared
    const u = new URLSearchParams(location.search);
    state.topic ? u.set("topic", state.topic) : u.delete("topic");
    state.iso ? u.set("c", state.iso) : u.delete("c");
    const s = u.toString();
    history.replaceState(null, "", location.pathname + (s ? "?" + s : ""));
  }
})();
