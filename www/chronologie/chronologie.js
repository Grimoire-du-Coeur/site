// Frise Persona : une ligne par époque, les années en haut, de Shin Megami Tensei if...
// à Persona 5. Les jeux principaux et leurs versions sont sur la ligne de l'époque ;
// en dessous, les autres jeux, puis les mangas, séries, films et romans.
// L'état en français vient de data.js (comme le catalogue).
(() => {
  "use strict";
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const DATA = typeof megatenData !== "undefined" ? megatenData : [];
  const bySlug = Object.fromEntries(DATA.map(e => [e.folder_name, e]));
  const SVGNS = "http://www.w3.org/2000/svg";

  const C = { k: "#9a958c", p1: "#a66cc4", p2: "#e67e22", p3: "#14b1e7", p4: "#f2d20f", p5: "#e0302f" };
  const LANES = [["k", "Avant Persona"], ["p1", "Persona 1"], ["p2", "Persona 2"], ["p3", "Persona 3"], ["p4", "Persona 4"], ["p5", "Persona 5"]];

  // [id, époque, rangée, année, titre, type, fiche du catalogue, logo, liée à, titre court]
  // rangées : "jeu" (le jeu et ses versions, sur la ligne de l'époque), "autre" (autres jeux), "media" (mangas, animés, romans)
  const W = [
    ["if", "k", "jeu", 1994, "Shin Megami Tensei if...", "Jeu Super Famicom, avant la série Persona", null, "if", []],
    ["p1", "p1", "jeu", 1996, "Megami Ibunroku Persona (Revelations: Persona)", "Jeu PlayStation", null, "p1", ["if"]],
    ["p1psp", "p1", "jeu", 2009, "Shin Megami Tensei: Persona", "Remake PSP", "persona-1-psp-fr", "p1psp", ["p1"]],
    ["digital", "p1", "autre", 1998, "Megami Ibunroku Persona: Digital Collection", "Collection numérique (Japon)", null, null, ["p1"], "Persona: Digital Collection"],
    ["iku", "p1", "autre", 2006, "Megami Ibunroku Persona: Ikū no Tō-hen", "Jeu pour téléphone (Japon)", null, null, ["p1"], "Persona: Ikū no Tō-hen"],
    ["crime", "p1", "media", 2000, "Persona: Crime et Châtiment (Tsumi to Batsu)", "Manga", "persona-crime-et-ch-timent-fr", null, ["p1"], "Persona: Crime et Châtiment"],
    ["p2is", "p2", "jeu", 1999, "Persona 2: Innocent Sin", "Jeu PlayStation (Japon)", null, "p2is", ["p1"]],
    ["p2ep", "p2", "jeu", 2000, "Persona 2: Eternal Punishment", "Jeu PlayStation, suite d'Innocent Sin", null, "p2ep", ["p2is"]],
    ["p2ispsp", "p2", "jeu", 2011, "Persona 2: Innocent Sin (PSP)", "Remake PSP", "persona-2-innocent-sin-psp-fr", "p2is", ["p2is"]],
    ["p2eppsp", "p2", "jeu", 2012, "Persona 2: Eternal Punishment (PSP)", "Remake PSP (Japon)", "persona-2-eternal-punishment-psp-fr", "p2ep", ["p2ep"]],
    ["lostmem", "p2", "autre", 2007, "Persona 2 Tsumi: Lost Memories", "Jeu pour téléphone (Japon)", null, null, ["p2is"]],
    ["infinity", "p2", "autre", 2008, "Persona 2 Batsu: Infinity Mask", "Jeu pour téléphone (Japon)", null, null, ["p2ep"]],
    ["p3", "p3", "jeu", 2006, "Persona 3", "Jeu PS2", null, "p3", ["p2ep"]],
    ["p3fes", "p3", "jeu", 2007, "Persona 3 FES", "Version enrichie PS2, avec un épilogue jouable", null, "p3fes", ["p3"]],
    ["p3p", "p3", "jeu", 2009, "Persona 3 Portable", "Version PSP, puis PC et consoles", "persona-3-portable-p3p-fr", "p3p", ["p3"]],
    ["p3r", "p3", "jeu", 2024, "Persona 3 Reload", "Remake", "persona-3-reload-fr", "p3r", ["p3"]],
    ["aegis", "p3", "autre", 2007, "Aegis: The First Mission", "Jeu pour téléphone (Japon)", null, null, ["p3"]],
    ["p3mob", "p3", "autre", 2007, "Persona 3 Em, Social, Escape…", "Jeux pour téléphone (Japon), de 2007 à 2010", null, null, ["p3"]],
    ["p3d", "p3", "autre", 2018, "Persona 3: Dancing in Moonlight", "Jeu de rythme", "persona-3-dancing-moon-night-fr", "p3d", ["p3"]],
    ["epaigis", "p3", "autre", 2024, "Persona 3 Reload: Episode Aigis", "Extension de Persona 3 Reload", null, null, ["p3r"], "P3 Reload: Episode Aigis"],
    ["p3manga", "p3", "media", 2007, "Persona 3 (manga)", "Manga", "persona-3-manga-fr", null, ["p3"]],
    ["trinity", "p3", "media", 2008, "Persona: Trinity Soul", "Série animée dans l'univers de Persona 3", null, null, ["p3"]],
    ["p3movie", "p3", "media", 2013, "Persona 3 The Movie", "Quatre films, de 2013 à 2016", "persona-3-the-movie-vostfr", null, ["p3"]],
    ["p4", "p4", "jeu", 2008, "Persona 4", "Jeu PS2", null, "p4", ["p3"]],
    ["p4g", "p4", "jeu", 2012, "Persona 4 Golden", "Version enrichie, sur PS Vita puis PC et consoles", "persona-4-golden-fr", "p4g", ["p4"]],
    ["p4r", "p4", "jeu", 2027, "Persona 4 Revival", "Remake annoncé", null, "p4r", ["p4"]],
    ["p4a", "p4", "autre", 2012, "Persona 4 Arena", "Jeu de combat, suite de Persona 3 et 4", null, "p4a", ["p4", "p3"]],
    ["p4au", "p4", "autre", 2013, "Persona 4 Arena Ultimax", "Jeu de combat, suite de Persona 4 Arena", "persona-4-arena-ultimax-fr", "p4au", ["p4a"]],
    ["pq", "p4", "autre", 2014, "Persona Q: Shadow of the Labyrinth", "Jeu 3DS avec les héros de Persona 3 et 4", "persona-q-shadow-of-the-labyrinth-fr", "pq", ["p3", "p4"]],
    ["p4d", "p4", "autre", 2015, "Persona 4: Dancing All Night", "Jeu de rythme", null, "p4d", ["p4"]],
    ["p4manga", "p4", "media", 2009, "Persona 4 (manga)", "Manga", "persona-4-manga-fr", null, ["p4"]],
    ["p4anim", "p4", "media", 2011, "Persona 4 The Animation", "Série animée", "persona-4-the-animation-vostfr", null, ["p4"]],
    ["p4hope", "p4", "media", 2012, "Persona 4 The Animation: The Factor of Hope", "Film qui reprend la série", null, null, ["p4anim"], "P4 The Animation: The Factor of Hope"],
    ["naoto", "p4", "media", 2012, "Persona × Détective Naoto", "Roman", null, null, ["p4"]],
    ["p4ganim", "p4", "media", 2014, "Persona 4 The Golden Animation", "Série animée", "persona-4-the-golden-animation-vostfr", null, ["p4g"]],
    ["p5", "p5", "jeu", 2016, "Persona 5", "Jeu PS3 et PS4", null, "p5", ["p4"]],
    ["p5r", "p5", "jeu", 2019, "Persona 5 Royal", "Version enrichie", "persona-5-royal-fr", "p5r", ["p5"]],
    ["pq2", "p5", "autre", 2018, "Persona Q2: New Cinema Labyrinth", "Jeu 3DS avec les héros de Persona 3, 4 et 5", "persona-q2-new-cinema-labyrinth-fr", "pq2", ["pq", "p5"]],
    ["p5d", "p5", "autre", 2018, "Persona 5: Dancing in Starlight", "Jeu de rythme", "persona-5-dancing-star-night-fr", "p5d", ["p5"]],
    ["p5s", "p5", "autre", 2020, "Persona 5 Strikers", "Suite de Persona 5, en action", "persona-5-scramble-the-phantom-strikers-fr", "p5s", ["p5"]],
    ["p5t", "p5", "autre", 2023, "Persona 5 Tactica", "Jeu de stratégie", "persona-5-tactica-fr", "p5t", ["p5"]],
    ["p5x", "p5", "autre", 2024, "Persona 5: The Phantom X", "Jeu pour téléphone et PC", "persona-5-the-phantom-x-fr", "p5x", ["p5"]],
    ["p5day", "p5", "media", 2016, "Persona 5 The Animation: The Day Breakers", "Épisode spécial", "persona-5-the-animation-the-day-breakers-vostfr", null, ["p5"], "P5: The Day Breakers"],
    ["p5manga", "p5", "media", 2017, "Persona 5 (manga)", "Manga", "persona-5-manga-fr", null, ["p5"]],
    ["p5anim", "p5", "media", 2018, "Persona 5 The Animation", "Série animée", "persona-5-the-animation-vostfr", null, ["p5"]],
  ].map(([id, era, row, year, title, kind, slug, logo, of, short]) => ({ id, era, row, year, title, kind, slug, logo, of, short: short || title }));
  const byId = Object.fromEntries(W.map(w => [w.id, w]));

  // doublage des animés : rien d'officiel connu en français
  const VF = {
    trinity: "Pas d'édition française connue.",
    p4anim: "Pas de VF officielle. Un doublage de fans est en cours.",
  };
  const isAnime = w => /Série|Film|Épisode/.test(w.kind);

  const FR = {
    green: ["En français", "st-green"], yellow: ["Traduit par des fans", "st-yellow"],
    orange: ["Traduction en cours", "st-orange"], none: ["Pas de version FR connue", "st-none"],
  };
  const statusOf = w => w.slug && bySlug[w.slug] ? bySlug[w.slug].status : "none";
  const frLabel = w => {
    if (w.id === "p4r") return "Annoncé";
    const st = statusOf(w);
    if (st === "green" && isAnime(w)) return "En VOSTFR";
    return FR[st][0];
  };
  // version courte, sous chaque œuvre de la frise
  const SHORTFR = { green: "En français", yellow: "Traduit par des fans", orange: "Traduction en cours", none: "Pas en français" };
  const frShort = w => w.id === "p4r" ? "Annoncé" : statusOf(w) === "green" && isAnime(w) ? "En VOSTFR" : SHORTFR[statusOf(w)];
  const href = slug => slug === "persona-2-innocent-sin-psp-fr" ? "../p2is/" : slug === "persona-1-psp-fr" ? "../p1/" : `../jeux/${slug}/`;

  const board = $("#board"), svg = $("#boardSvg");
  if (!board || !svg) return;
  const el = (tag, attrs, parent) => {
    const e = document.createElementNS(SVGNS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  };
  const txt = (parent, x, y, s, cls, anchor) => { const t = el("text", { x, y, class: cls }, parent); if (anchor) t.setAttribute("text-anchor", anchor); t.textContent = s; return t; };
  function wrap(s, max, lines) {
    const out = [""];
    s.split(" ").forEach(w => {
      const cur = out[out.length - 1];
      if (!cur) out[out.length - 1] = w;
      else if ((cur + " " + w).length <= max) out[out.length - 1] = cur + " " + w;
      else out.push(w);
    });
    if (out.length > lines) { out.length = lines; out[lines - 1] = out[lines - 1].replace(/\s*\S*$/, "") + "…"; }
    return out;
  }

  // ---------- placement ----------
  // une année sans œuvre prend peu de place : la frise reste lisible sans grands vides
  const Y0 = 1994, Y1 = 2027, YW = 260, YW0 = 84, X0 = 40, HEAD = 64;
  const used = new Set(W.map(w => w.year));
  const colW = yr => used.has(yr) ? YW : YW0;
  const XS = {}; { let x = X0; for (let yr = Y0; yr <= Y1 + 1; yr++) { XS[yr] = x; x += colW(yr); } }
  const X = y => XS[y];
  const CW = 230, PADX = (YW - CW) / 2;
  const ROWH = { jeu: 196, autre: 180, media: 182 };
  const LANE_TOP = 54, LANE_BOTTOM = 26;
  const geo = {};
  let y = HEAD + 20;
  const laneBox = {};
  LANES.forEach(([era]) => {
    const top = y;
    y += LANE_TOP;
    ["jeu", "autre", "media"].forEach(row => {
      const items = W.filter(w => w.era === era && w.row === row).sort((a, b) => a.year - b.year);
      if (!items.length) return;
      const tracks = [];
      items.forEach(w => {
        let t = tracks.findIndex(last => last < w.year);
        if (t < 0) { t = tracks.length; tracks.push(0); }
        tracks[t] = w.year;
        geo[w.id] = { x: X(w.year) + PADX, y: y + t * ROWH[row], w: CW, h: ROWH[row] - 22 };
      });
      y += tracks.length * ROWH[row];
    });
    y += LANE_BOTTOM;
    laneBox[era] = { top, bottom: y };
  });
  const TOTAL = { w: X(Y1 + 1) + X0, h: y + 20 };

  // ---------- dessin ----------
  const grid = el("g", { class: "grid" }, svg);
  for (let yr = Y0; yr <= Y1 + 1; yr++) el("line", { x1: X(yr), x2: X(yr), y1: HEAD, y2: TOTAL.h, class: yr % 5 === 0 ? "yl yl5" : "yl" }, grid);
  LANES.forEach(([era], i) => {
    if (i) el("line", { x1: 0, x2: TOTAL.w, y1: laneBox[era].top, y2: laneBox[era].top, class: "lane-sep" }, grid);
  });

  const lines = el("g", { class: "lines" }, svg);
  const spineY = {};
  const arrow = (x, yy, col, parent) => el("path", { d: `M${x - 9} ${yy - 11} L${x + 5} ${yy} L${x - 9} ${yy + 11}`, fill: "none", stroke: col, "stroke-width": 5, "stroke-linecap": "round", "stroke-linejoin": "round" }, parent);
  LANES.forEach(([era]) => {
    const games = W.filter(w => w.era === era && w.row === "jeu").sort((a, b) => a.year - b.year);
    const g0 = geo[games[0].id];
    const sy = g0.y + 62;
    spineY[era] = { y: sy, x1: g0.x + CW / 2, x2: geo[games[games.length - 1].id].x + CW / 2 };
    if (games.length > 1) {
      el("line", { x1: spineY[era].x1, x2: spineY[era].x2, y1: sy, y2: sy, stroke: C[era], "stroke-width": 6, class: "spine", "data-era": era }, lines);
      for (let i = 1; i < games.length; i++) arrow((geo[games[i - 1].id].x + CW + geo[games[i].id].x) / 2, sy, C[era], lines);
    }
  });
  // passage d'une époque à la suivante : un trait droit, dans l'espace entre deux années
  LANES.forEach(([era], i) => {
    if (!i) return;
    const prev = LANES[i - 1][0], first = W.filter(w => w.era === era && w.row === "jeu").sort((a, b) => a.year - b.year)[0];
    const xs = X(first.year), p = spineY[prev], q = spineY[era];
    const d = `M${Math.min(p.x2, xs)} ${p.y} L${xs} ${p.y} L${xs} ${q.y} L${geo[first.id].x - 6} ${q.y}`;
    el("path", { d, fill: "none", stroke: C[prev], "stroke-width": 4, "stroke-dasharray": "2 12", "stroke-linecap": "round", class: "era-link", "data-a": first.of[0], "data-b": first.id }, lines);
    arrow(geo[first.id].x - 8, q.y, C[prev], lines);
  });

  const nodesG = el("g", { class: "nodes" }, svg);
  const nodeEls = {};
  W.forEach(w => {
    const { x, y: gy, w: cw, h } = geo[w.id];
    const st = statusOf(w);
    const g = el("g", { class: `node ${FR[st][1]} row-${w.row}`, tabindex: 0, role: "button", "aria-label": `${w.title}, ${w.year}, ${frLabel(w)}` }, nodesG);
    g.dataset.id = w.id;
    el("rect", { x: x - 8, y: gy - 8, width: cw + 16, height: h + 16, rx: 10, class: "hit" }, g);
    if (w.logo) {
      // le logo, posé sur un fond pour couper la ligne de l'époque
      const lh = w.row === "jeu" ? 124 : 104;
      el("rect", { x, y: gy, width: cw, height: lh, class: "logo-bg" }, g);
      el("image", { href: `logos/${w.logo}.webp`, x: x + 6, y: gy + 4, width: cw - 12, height: lh - 8, preserveAspectRatio: "xMidYMid meet" }, g);
      const ly = gy + lh + 28;
      const t = txt(g, x + cw / 2 + 9, ly, `${w.year}  ·  ${frShort(w)}`, "meta", "middle");
      const dot = el("circle", { cx: x + 8, cy: ly - 7, r: 6, class: "dot" }, g);
      // le point se colle au texte centré, une fois la police chargée
      const place = () => dot.setAttribute("cx", x + cw / 2 + 9 - t.getComputedTextLength() / 2 - 13);
      place(); if (document.fonts) document.fonts.ready.then(place);
    } else {
      el("rect", { x, y: gy, width: cw, height: h, rx: 6, class: "card" }, g);
      el("rect", { x, y: gy, width: 5, height: h, class: "stripe", fill: C[w.era] }, g);
      const e = w.slug && bySlug[w.slug];
      let tx = x + 18, max = 16;
      if (e && e.coverUrl) {
        el("image", { href: "../" + e.coverUrl, x: x + 14, y: gy + 14, width: 62, height: 93, preserveAspectRatio: "xMidYMid slice" }, g);
        tx = x + 86; max = 13;
      }
      txt(g, tx, gy + 30, w.kind.split(/[,(]/)[0].trim().slice(0, max + 4), "kind");
      wrap(w.short, max, 3).forEach((l, i) => txt(g, tx, gy + 60 + i * 25, l, "ttl"));
      const ly = gy + h - 16;
      txt(g, x + 34, ly, `${w.year}  ·  ${frShort(w)}`, "meta");
      el("circle", { cx: x + 22, cy: ly - 7, r: 6, class: "dot" }, g);
    }
    const tt = el("title", {}, g); tt.textContent = `${w.title} (${w.year})`;
    nodeEls[w.id] = g;
  });

  // années en haut et noms des époques à gauche : ils restent visibles quand on se déplace
  const axis = el("g", { class: "axis" }, svg);
  el("rect", { x: -5000, y: 0, width: TOTAL.w + 10000, height: HEAD, class: "axis-bg" }, axis);
  for (let yr = Y0; yr <= Y1; yr++) txt(axis, X(yr) + colW(yr) / 2, 42, String(yr), (yr % 5 === 0 ? "yr yr5" : "yr") + (used.has(yr) ? "" : " yr-empty"), "middle");
  const laneLabels = LANES.map(([era, name]) => {
    const g = el("g", { class: "lane-label" }, svg);
    const t = txt(g, 16, laneBox[era].top + 38, name, "lane-name");
    t.setAttribute("fill", C[era]);
    return g;
  });

  // ---------- choix d'une œuvre ----------
  const card = $("#nodeCard");
  const related = id => {
    const s = new Set([id]);
    (byId[id].of || []).forEach(p => s.add(p));
    W.forEach(w => { if (w.of.includes(id)) s.add(w.id); });
    return s;
  };
  function select(id) {
    if (!id) { board.classList.remove("focus"); if (card) card.hidden = true; return; }
    const w = byId[id], rel = related(id);
    board.classList.add("focus");
    Object.entries(nodeEls).forEach(([k, g]) => g.classList.toggle("on", rel.has(k)));
    if (!card) return;
    const st = statusOf(w), e = w.slug && bySlug[w.slug];
    const linked = [...rel].filter(k => k !== id).map(k => byId[k].short);
    card.innerHTML = `<button type="button" class="nc-close" aria-label="Fermer">×</button>
      <h3>${esc(w.title)}</h3>
      <p class="nc-meta">${esc(w.kind)} · ${w.id === "p4r" ? "annoncé pour " : ""}${w.year}</p>
      <p class="nc-fr ${FR[st][1]}"><span class="dot"></span>${w.id === "p4r" ? "Annoncé, pas encore sorti" : esc(frLabel(w))}</p>
      ${e && e.traduction ? `<p class="nc-by">${isAnime(w) ? "En France : " : "Version française : "}${esc(e.traduction)}</p>` : ""}
      ${isAnime(w) ? `<p class="nc-by">Doublage français : ${esc(VF[w.id] || "pas de VF officielle connue.")}</p>` : ""}
      ${linked.length ? `<p class="nc-links">Lié à : ${linked.map(esc).join(", ")}</p>` : ""}
      ${w.slug ? `<a class="btn btn-line" href="${href(w.slug)}">Voir la fiche</a>` : ""}`;
    card.hidden = false;
    card.querySelector(".nc-close").onclick = () => select(null);
  }

  // ---------- déplacement et zoom ----------
  let vb = { x: 0, y: 0, w: TOTAL.w, h: TOTAL.h };
  const ratio = () => board.clientHeight / board.clientWidth;
  function apply() {
    const r = ratio();
    vb.h = vb.w * r;
    // on ne sort pas de la frise
    vb.x = Math.min(Math.max(vb.x, -vb.w * .1), TOTAL.w - vb.w * .9);
    vb.y = Math.min(Math.max(vb.y, 0), Math.max(0, TOTAL.h - vb.h));
    svg.setAttribute("viewBox", `${vb.x} ${vb.y} ${vb.w} ${vb.h}`);
    axis.setAttribute("transform", `translate(0 ${vb.y})`);
    laneLabels.forEach(g => g.setAttribute("transform", `translate(${Math.max(vb.x, 0)} 0)`));
  }
  function fit(all) {
    if (all) {
      const r = ratio();
      vb.w = Math.max(TOTAL.w, TOTAL.h / r); vb.x = 0; vb.y = 0;
    } else {
      // on part du début : Shin Megami Tensei if... et Persona 1, à une taille où tout se lit
      vb.w = board.clientWidth < 600 ? 760 : Math.min(TOTAL.w, board.clientWidth * 1.45);
      vb.x = 0; vb.y = 0;
    }
    apply();
  }
  function zoom(f, cx, cy) {
    const nw = Math.min(Math.max(vb.w * f, 500), Math.max(TOTAL.w, TOTAL.h / ratio()) * 1.05);
    const r = ratio(), px = cx ?? .5, py = cy ?? .5;
    vb.x += (vb.w - nw) * px; vb.y += (vb.w - nw) * r * py;
    vb.w = nw; apply();
  }
  board.addEventListener("wheel", e => {
    e.preventDefault();
    const b = svg.getBoundingClientRect();
    if (e.ctrlKey || Math.abs(e.deltaY) >= Math.abs(e.deltaX) && !e.shiftKey) zoom(Math.exp(e.deltaY * .0015), (e.clientX - b.left) / b.width, (e.clientY - b.top) / b.height);
    else { vb.x += (e.deltaX || e.deltaY) * vb.w / b.width; apply(); }
  }, { passive: false });
  const pts = new Map();
  let moved = 0, pinch = 0;
  board.addEventListener("pointerdown", e => { pts.set(e.pointerId, [e.clientX, e.clientY]); moved = 0; board.setPointerCapture(e.pointerId); });
  board.addEventListener("pointermove", e => {
    if (!pts.has(e.pointerId)) return;
    const prev = pts.get(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]);
    const s = vb.w / svg.getBoundingClientRect().width;
    if (pts.size === 1) {
      vb.x -= (e.clientX - prev[0]) * s; vb.y -= (e.clientY - prev[1]) * s; moved += Math.abs(e.clientX - prev[0]) + Math.abs(e.clientY - prev[1]); apply();
    } else if (pts.size === 2) {
      const [a, b] = [...pts.values()];
      const dd = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (pinch) { const r = svg.getBoundingClientRect(); zoom(pinch / dd, ((a[0] + b[0]) / 2 - r.left) / r.width, ((a[1] + b[1]) / 2 - r.top) / r.height); }
      pinch = dd; moved = 99;
    }
  });
  const up = e => {
    pts.delete(e.pointerId); if (pts.size < 2) pinch = 0;
    if (e.type === "pointerup" && moved < 6) {
      const target = document.elementFromPoint(e.clientX, e.clientY);
      const g = target && target.closest && target.closest(".node");
      select(g ? g.dataset.id : null);
    }
  };
  board.addEventListener("pointerup", up); board.addEventListener("pointercancel", up);
  board.addEventListener("keydown", e => {
    const g = e.target.closest && e.target.closest(".node");
    if (g && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); select(g.dataset.id); }
    if (e.key === "Escape") select(null);
  });
  document.querySelectorAll("[data-zoom]").forEach(b => b.addEventListener("click", () => {
    const z = b.dataset.zoom; if (z === "in") zoom(.7); else if (z === "out") zoom(1.4); else fit(true);
  }));
  document.querySelectorAll("[data-show]").forEach(b => b.addEventListener("click", () => {
    document.querySelectorAll("[data-show]").forEach(x => x.setAttribute("aria-pressed", String(x === b)));
    board.classList.toggle("only-fr", b.dataset.show === "fr");
  }));
  fit(false);
  let lastW = board.clientWidth;
  addEventListener("resize", () => { if (board.clientWidth !== lastW) { lastW = board.clientWidth; fit(false); } });

  // par quel Persona commencer
  const PICKS = {
    moderne: {
      enquete: ["persona-4-golden-fr", "Une bande de lycéens enquête sur des meurtres dans la petite ville d'Inaba. C'est souvent le plus conseillé pour débuter : ambiance chaleureuse, personnages attachants."],
      sombre: ["persona-3-reload-fr", "Le remake de Persona 3 : une heure cachée chaque nuit, des ombres à combattre et une histoire qui parle de la mort. Le plus moderne des trois."],
      style: ["persona-5-royal-fr", "Des lycéens deviennent cambrioleurs pour voler le cœur des adultes corrompus de Tokyo. Le plus connu, et la version la plus complète de Persona 5."],
    },
    psp: {
      enquete: ["persona-4-golden-fr", "Sur PS Vita, la version d'origine est en anglais, mais le Projet Golden l'a traduite en français. Sinon, elle existe aussi en français officiel sur PC et consoles actuelles."],
      sombre: ["persona-2-innocent-sin-psp-fr", "Sur PSP ou émulateur, Persona 2: Innocent Sin se joue en français avec notre patch (en bêta). Une histoire de rumeurs qui deviennent réalité, plus ancienne mais très prenante."],
      style: ["persona-2-innocent-sin-psp-fr", "Persona 5 n'existe pas sur PSP ni sur Vita. Sur ces consoles, le plus jouable en français est Persona 2: Innocent Sin avec notre patch, ou Persona 4 Golden sur Vita avec le patch du Projet Golden."],
    },
  };
  const SHORT = { moderne: ["persona-5-tactica-fr", "Si vous voulez plus court : Persona 5 Tactica est un jeu de stratégie bien moins long, en français, mais il vaut mieux connaître les personnages de Persona 5 avant."] };
  const form = $("#quiz"), out = $("#quizOut");
  function answer() {
    const f = new FormData(form);
    const sup = f.get("sup"), ton = f.get("ton"), duree = f.get("duree");
    const [slug, why] = PICKS[sup][ton];
    const e = bySlug[slug];
    let html = `<h3><a href="${href(slug)}">${esc(e ? e.title : slug)}</a></h3><p>${esc(why)}</p>`;
    if (duree === "court") {
      html += `<p>Les Persona principaux sont longs : comptez souvent plus de 60 heures.</p>`;
      const s = SHORT[sup];
      if (s) html += `<p>${esc(s[1])} <a href="${href(s[0])}">Voir la fiche</a>.</p>`;
    }
    out.innerHTML = html;
  }
  if (form && out) { form.addEventListener("change", answer); answer(); }
})();
