// Frise Persona, reprise de la timeline Canva de chenetulipe : mêmes logos,
// mêmes places, mêmes flèches. On peut la déplacer, zoomer et cliquer sur
// chaque œuvre. L'état en français vient de data.js (comme le catalogue).
(() => {
  "use strict";
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const DATA = typeof megatenData !== "undefined" ? megatenData : [];
  const bySlug = Object.fromEntries(DATA.map(e => [e.folder_name, e]));
  const SVGNS = "http://www.w3.org/2000/svg";

  // couleurs des époques, comme sur le Canva
  const C = { k: "#222", p1: "#9b59b6", p2: "#e67e22", p3: "#14b1e7", p4: "#f2d20f", p5: "#e0302f", gris: "#9a958c" };

  // [id, x, y, largeur, hauteur, titre, type, année, fiche du catalogue, époque]
  const NODES = [
    ["if", 54, 2322, 251, 145, "Shin Megami Tensei if...", "Jeu", 1994, "shin-megami-tensei-if-fr", "k"],
    ["atc", 415, 2200, 265, 68, "Persona ~Anomalous Tower Chronicle~", "", null, null, "p1"],
    ["p1", 405, 2370, 280, 75, "Shin Megami Tensei: Persona", "Jeu", 1996, "persona-1-psp-fr", "p1"],
    ["digital", 788, 2283, 262, 249, "Megami Ibunroku Persona: Digital Collection", "", null, null, "p1"],
    ["p2is", 1089, 2379, 390, 57, "Persona 2: Innocent Sin", "Jeu", 1999, "persona-2-innocent-sin-psp-fr", "p2"],
    ["lostmem", 1509, 2291, 322, 242, "Persona 2: Tsumi – Lost Memories", "", null, null, "p2"],
    ["crime", 1862, 2217, 335, 397, "Persona: Crime et Châtiment", "Manga", null, "persona-crime-et-ch-timent-fr", "p2"],
    ["p2ep", 2228, 2384, 388, 66, "Persona 2: Eternal Punishment", "Jeu", 2000, "persona-2-eternal-punishment-psp-fr", "p2"],
    ["infinity", 2644, 2291, 323, 242, "Persona 2: Batsu – Infinity Mask", "", null, null, "p2"],
    ["aegis", 2422, 2718, 372, 145, "Aegis: The First Mission", "", null, null, "p3"],
    ["p3p", 3087, 2050, 336, 164, "Persona 3 Portable", "Jeu", 2009, "persona-3-portable-p3p-fr", "p3"],
    ["p3r", 3088, 2296, 284, 235, "Persona 3 Reload", "Jeu", 2024, "persona-3-reload-fr", "p3"],
    ["p3", 3128, 2584, 220, 156, "Persona 3", "Jeu", 2006, null, "p3"],
    ["social", 3098, 2802, 286, 220, "Persona 3 Social et Persona 3 Escape", "Jeux pour téléphone", null, null, "p3"],
    ["p3d", 3190, 3052, 245, 217, "Persona 3: Dancing in Moonlight", "Jeu", 2018, "persona-3-dancing-moon-night-fr", "p3"],
    ["pq", 3394, 1530, 461, 210, "Persona Q: Shadow of the Labyrinth", "Jeu", 2014, "persona-q-shadow-of-the-labyrinth-fr", "p3"],
    ["epaigis", 3488, 2332, 317, 136, "Persona 3 Reload: Episode Aigis", "Extension", 2024, null, "p3"],
    ["p3fes", 3497, 2582, 323, 165, "Persona 3 FES", "Jeu", 2007, null, "p3"],
    ["p4g", 4024, 2286, 283, 236, "Persona 4 Golden", "Jeu", 2012, "persona-4-golden-fr", "p4"],
    ["p4r", 4024, 2574, 261, 210, "Persona 4 Revival", "Jeu annoncé", null, null, "p4"],
    ["p4", 4064, 1990, 181, 233, "Persona 4", "Jeu", 2008, null, "p4"],
    ["pq2", 4078, 1492, 442, 245, "Persona Q2: New Cinema Labyrinth", "Jeu", 2018, "persona-q2-new-cinema-labyrinth-fr", "p4"],
    ["p4a", 4382, 2304, 377, 218, "Persona 4 Arena", "Jeu", 2012, null, "p4"],
    ["p4au", 4819, 2289, 391, 264, "Persona 4 Arena Ultimax", "Jeu", 2013, "persona-4-arena-ultimax-fr", "p4"],
    ["p4d", 5083, 2602, 224, 210, "Persona 4: Dancing All Night", "Jeu", 2015, null, "p4"],
    ["naoto", 5111, 2906, 283, 347, "Persona × Détective Naoto", "Roman", null, null, "p4"],
    ["p5r", 5380, 2260, 390, 260, "Persona 5 Royal", "Jeu", 2019, "persona-5-royal-fr", "p5"],
    ["p5x", 5415, 1965, 370, 195, "Persona 5: The Phantom X", "Jeu", 2024, "persona-5-the-phantom-x-fr", "p5"],
    ["p5", 5395, 2650, 320, 180, "Persona 5", "Jeu", 2016, null, "p5"],
    ["p5d", 5713, 2855, 297, 231, "Persona 5: Dancing in Starlight", "Jeu", 2018, "persona-5-dancing-star-night-fr", "p5"],
    ["p5t", 5973, 2314, 243, 186, "Persona 5 Tactica", "Jeu", 2023, "persona-5-tactica-fr", "p5"],
    ["p5s", 6255, 2644, 281, 242, "Persona 5 Strikers", "Jeu", 2020, "persona-5-scramble-the-phantom-strikers-fr", "p5"],
    ["trinity", 6760, 1484, 475, 189, "Persona: Trinity Soul", "Série animée", 2008, null, "p3"],
  ];
  // œuvres du catalogue absentes du Canva : rangée des adaptations, sous leur époque
  const EXTRA = [
    ["p3manga", 2600, "persona-3-manga-fr", "p3"], ["p3movie", 2830, "persona-3-the-movie-vostfr", "p3"],
    ["p3anth", 3060, "persona-3-portable-comic-anthology-fr", "p3"],
    ["p4manga", 3980, "persona-4-manga-fr", "p4"], ["p4anim", 4210, "persona-4-the-animation-vostfr", "p4"],
    ["p4ganim", 4440, "persona-4-the-golden-animation-vostfr", "p4"],
    ["p5manga", 5400, "persona-5-manga-fr", "p5"], ["p5anim", 5630, "persona-5-the-animation-vostfr", "p5"],
    ["p5day", 5860, "persona-5-the-animation-the-day-breakers-vostfr", "p5"],
  ];
  const KIND = slug => {
    const s = (bySlug[slug] && bySlug[slug].subcategory) || "";
    return /Anim/.test(s) ? (/movie|film/i.test(slug) ? "Films" : "Série animée") : /Manga/.test(s) ? "Manga" : "";
  };
  EXTRA.forEach(([id, x, slug, era]) => {
    const e = bySlug[slug];
    if (e) NODES.push([id, x, 3440, 150, 212, e.title, KIND(slug), null, slug, era, "../" + e.coverUrl]);
  });

  // flèches : [de, côté, vers, côté, genre, époque]
  // genre : suite (flèche pleine), version (trait sans flèche), derive (tirets), lien (pointillés)
  const EDGES = [
    ["if", "r", "p1", "l", "suite", "k"], ["atc", "b", "p1", "t", "version", "p1"],
    ["p1", "r", "digital", "l", "suite", "p1"], ["digital", "r", "p2is", "l", "suite", "p1"],
    ["p2is", "r", "lostmem", "l", "suite", "p2"], ["lostmem", "r", "crime", "l", "suite", "p2"],
    ["crime", "r", "p2ep", "l", "suite", "p2"], ["p2ep", "r", "infinity", "l", "suite", "p2"],
    ["infinity", "r", "p3r", "l", "suite", "p2"],
    ["aegis", "r", "p3r", "bl", "suite", "p3"], ["p3p", "b", "p3r", "t", "version", "p3"],
    ["p3r", "b", "p3", "t", "version", "p3"], ["p3", "r", "p3fes", "l", "suite", "p3"],
    ["epaigis", "b", "p3fes", "t", "version", "p3"], ["p3r", "r", "epaigis", "l", "suite", "p3"],
    ["epaigis", "r", "p4g", "l", "suite", "p3"], ["p3", "b", "social", "t", "suite", "p3"],
    ["p3", "br", "p3d", "t", "derive", "p3"], ["p3p", "t", "pq2", "l", "suite", "p3"],
    ["p3r", "tr", "pq", "b", "suite", "p3"], ["p3r", "tr", "trinity", "l", "lien", "p3"],
    ["p3r", "tr", "p5x", "l", "derive", "p3"], ["p3r", "br", "p4a", "bl", "suite", "p3"],
    ["p4", "b", "p4g", "t", "version", "p4"], ["p4g", "b", "p4r", "t", "version", "p4"],
    ["p4", "t", "pq", "br", "suite", "p4"], ["p4g", "tr", "pq2", "b", "suite", "p4"],
    ["p4g", "r", "p4a", "l", "suite", "p4"], ["p4a", "r", "p4au", "l", "suite", "p4"],
    ["p4au", "r", "p5r", "l", "suite", "p4"], ["p4au", "b", "p4d", "t", "derive", "p4"],
    ["p4a", "b", "naoto", "l", "derive", "p4"],
    ["p5x", "b", "p5r", "t", "version", "p5"], ["p5r", "b", "p5", "t", "version", "p5"],
    ["p5r", "r", "p5t", "l", "suite", "p5"], ["p5", "r", "p5s", "l", "suite", "p5"],
    ["p5", "b", "p5d", "t", "derive", "p5"], ["p5", "tl", "pq2", "r", "suite", "p5"],
  ];

  const FR = {
    green: ["En français", "st-green"], yellow: ["Traduit par des fans", "st-yellow"],
    orange: ["Traduction en cours", "st-orange"], none: ["Pas de version FR connue", "st-none"],
  };
  const statusOf = n => n[8] && bySlug[n[8]] ? bySlug[n[8]].status : "none";
  const href = slug => slug === "persona-2-innocent-sin-psp-fr" ? "../p2is/" : slug === "persona-1-psp-fr" ? "../p1/" : `../jeux/${slug}/`;
  const node = Object.fromEntries(NODES.map(n => [n[0], n]));

  const board = $("#board"), svg = $("#boardSvg");
  if (!board || !svg) return;
  const el = (tag, attrs, parent) => {
    const e = document.createElementNS(SVGNS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  };

  // pointes de flèche, une par couleur
  const defs = el("defs", {}, svg);
  Object.entries(C).forEach(([k, col]) => {
    const m = el("marker", { id: "fl-" + k, viewBox: "0 0 10 10", refX: 8, refY: 5, markerWidth: 5, markerHeight: 5, orient: "auto-start-reverse" }, defs);
    el("path", { d: "M1 1 L9 5 L1 9", fill: "none", stroke: col, "stroke-width": 1.8, "stroke-linecap": "round", "stroke-linejoin": "round" }, m);
  });

  const point = (n, side) => {
    const [, x, y, w, h] = n;
    const P = {
      l: [x - 8, y + h / 2, -1, 0], r: [x + w + 8, y + h / 2, 1, 0], t: [x + w / 2, y - 10, 0, -1], b: [x + w / 2, y + h + 10, 0, 1],
      tl: [x + w * .25, y - 10, 0, -1], tr: [x + w * .8, y - 10, .6, -1], bl: [x + w * .25, y + h + 10, 0, 1], br: [x + w * .75, y + h + 10, 0, 1],
    };
    return P[side];
  };
  const edgesG = el("g", { class: "edges" }, svg);
  const edgeEls = [];
  EDGES.forEach(([a, sa, b, sb, kind, era]) => {
    const p = point(node[a], sa), q = point(node[b], sb);
    // logos très proches : une petite flèche centrée dans l'espace
    if (sa === "r" && sb === "l" && q[0] - p[0] < 60) { const m = (p[0] + q[0]) / 2; p[0] = m - 30; q[0] = m + 30; }
    if (sa === "b" && sb === "t" && q[1] - p[1] < 40) { const m = (p[1] + q[1]) / 2; p[1] = m - 20; q[1] = m + 20; }
    const dist = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const k = Math.min(dist * .45, 900);
    const straight = (sa === "r" && sb === "l" && Math.abs(p[1] - q[1]) < 30) || (sa === "b" && sb === "t" && Math.abs(p[0] - q[0]) < 30);
    const d = straight ? `M${p[0]} ${p[1]} L${q[0]} ${q[1]}`
      : `M${p[0]} ${p[1]} C${p[0] + p[2] * k} ${p[1] + p[3] * k} ${q[0] + q[2] * k} ${q[1] + q[3] * k} ${q[0]} ${q[1]}`;
    const attrs = { d, fill: "none", stroke: C[era], "stroke-width": kind === "version" ? 7 : 8, "stroke-linecap": "round" };
    if (kind !== "version") attrs["marker-end"] = `url(#fl-${era})`;
    if (kind === "derive") attrs["stroke-dasharray"] = "34 22";
    if (kind === "lien") attrs["stroke-dasharray"] = "2 20";
    const pth = el("path", attrs, edgesG);
    pth.dataset.a = a; pth.dataset.b = b;
    edgeEls.push(pth);
  });

  // rangée des adaptations
  const exG = el("g", { class: "extras" }, svg);
  const t = el("text", { x: 2600, y: 3395, class: "band-label" }, exG);
  t.textContent = "Mangas, séries et films (dans le catalogue)";
  [["p3", 2600, 3210], ["p4", 3980, 4590], ["p5", 5400, 6010]].forEach(([era, x0, x1]) =>
    el("line", { x1: x0, x2: x1, y1: 3418, y2: 3418, stroke: C[era], "stroke-width": 6 }, exG));

  // œuvres
  const nodesG = el("g", { class: "nodes" }, svg);
  const nodeEls = {};
  NODES.forEach(n => {
    const [id, x, y, w, h, title, kind, year, slug, era, img] = n;
    const st = statusOf(n);
    const g = el("g", { class: `node ${FR[st][1]}`, tabindex: 0, role: "button", "aria-label": `${title}, ${FR[st][0]}` }, nodesG);
    g.dataset.id = id;
    el("rect", { x: x - 14, y: y - 14, width: w + 28, height: h + 28, rx: 14, class: "hit" }, g);
    el("image", { href: img || `logos/${id}.webp`, x, y, width: w, height: h, preserveAspectRatio: "xMidYMid meet" }, g);
    const label = id === "p4r" ? "Annoncé" : st === "none" ? "" : FR[st][0];
    if (label) {
      const ly = y + h + 46, cx = x + w / 2, tw = label.length * 12.5;
      el("circle", { cx: cx - tw / 2 - 8, cy: ly - 9, r: 9, class: "dot" }, g);
      const lt = el("text", { x: cx + 8, y: ly, class: "lab", "text-anchor": "middle" }, g);
      lt.textContent = label;
    }
    const tt = el("title", {}, g); tt.textContent = title;
    nodeEls[id] = g;
  });

  // fiche de l'œuvre choisie
  const card = $("#nodeCard");
  function select(id) {
    const n = node[id];
    const neigh = new Set([id]);
    EDGES.forEach(([a, , b]) => { if (a === id) neigh.add(b); if (b === id) neigh.add(a); });
    board.classList.toggle("focus", !!id);
    Object.entries(nodeEls).forEach(([k, g]) => g.classList.toggle("on", neigh.has(k)));
    edgeEls.forEach(p => p.classList.toggle("on", p.dataset.a === id || p.dataset.b === id));
    if (!n || !card) return;
    const [, , , , , title, kind, year, slug] = n;
    const st = statusOf(n);
    const e = slug && bySlug[slug];
    const linked = [...neigh].filter(k => k !== id).map(k => node[k][5]);
    card.innerHTML = `<button type="button" class="nc-close" aria-label="Fermer">×</button>
      <h3>${esc(title)}</h3>
      <p class="nc-meta">${[kind, year].filter(Boolean).map(esc).join(" · ")}</p>
      <p class="nc-fr ${FR[st][1]}"><span class="dot"></span>${id === "p4r" ? "Annoncé, pas encore sorti" : FR[st][0]}</p>
      ${e && e.traduction ? `<p class="nc-by">${esc(e.traduction)}</p>` : ""}
      ${linked.length ? `<p class="nc-links">Lié à : ${linked.map(esc).join(", ")}</p>` : ""}
      ${slug ? `<a class="btn btn-line" href="${href(slug)}">Voir la fiche</a>` : ""}`;
    card.hidden = false;
    card.querySelector(".nc-close").onclick = () => { select(null); };
  }
  function clear() { board.classList.remove("focus"); if (card) card.hidden = true; }
  const _sel = select;
  select = id => id ? _sel(id) : clear(); // eslint-disable-line no-func-assign

  // déplacement et zoom
  const FULL = { x: -40, y: 1380, w: 7320, h: 2330 };
  let vb = { ...FULL };
  const apply = () => svg.setAttribute("viewBox", `${vb.x} ${vb.y} ${vb.w} ${vb.h}`);
  const ratio = () => board.clientHeight / board.clientWidth;
  function fit(all) {
    const r = ratio();
    if (all || board.clientWidth > 900) { vb.h = FULL.h; vb.w = Math.max(FULL.h / r, all ? FULL.w : FULL.h / r); vb.h = vb.w * r; vb.x = FULL.x; vb.y = FULL.y + (FULL.h - vb.h) / 2; }
    // téléphone : on part du début de la frise (if... et Persona 1), assez grand pour lire les logos
    else { vb.w = 1000; vb.h = vb.w * r; vb.x = FULL.x; vb.y = 2420 - vb.h / 2; }
    apply();
  }
  function zoom(f, cx, cy) {
    const r = ratio();
    const nw = Math.min(Math.max(vb.w * f, 600), FULL.w * 1.6);
    const px = cx ?? .5, py = cy ?? .5;
    vb.x += (vb.w - nw) * px; vb.y += (vb.w * r - nw * r) * py;
    vb.w = nw; vb.h = nw * r; apply();
  }
  board.addEventListener("wheel", e => {
    e.preventDefault();
    const b = svg.getBoundingClientRect();
    zoom(Math.exp(e.deltaY * .0015), (e.clientX - b.left) / b.width, (e.clientY - b.top) / b.height);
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
  addEventListener("resize", () => fit(false));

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
