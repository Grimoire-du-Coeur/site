/* Le Grimoire du Cœur : accueil et Universo Atlus FR.
   Lit megatenData (data.js). Garde les mêmes liens profonds (#slug, #p2is, #synchronicity…)
   et la même clé de favoris que l'ancienne version. */
(() => {
  "use strict";
  const DATA = (typeof megatenData !== "undefined" && Array.isArray(megatenData)) ? megatenData : [];
  const FAV_KEY = "grimoire_favorites_v1";
  const INVITE = "https://discord.gg/personafr";
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fold = s => String(s ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

  const STATUS = {
    green: { cls: "official", label: "Traduction officielle", short: "Officielle" },
    yellow: { cls: "done", label: "Fan-trad terminée", short: "Fan-trad terminée" },
    orange: { cls: "wip", label: "Fan-trad en cours", short: "Fan-trad en cours" }
  };

  /* ---------- Données ---------- */
  const slugOf = it => it.folder_name || fold(it.title).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  function published(it) {
    if (it.publishedNow === true || !it.publishDate) return true;
    try { const p = new URLSearchParams(location.search).get("preview"); if (p === "all" || p === "true" || p === "p1") return true; } catch (e) {}
    return Date.now() >= new Date(it.publishDate).getTime();
  }
  const ITEMS = DATA.filter(published);
  const bySlug = Object.fromEntries(ITEMS.map(it => [slugOf(it), it]));

  const ALIASES = {
    p1: "persona-1-psp-fr", "persona-1": "persona-1-psp-fr",
    p2is: "persona-2-innocent-sin-psp-fr", "p2-innocent-sin": "persona-2-innocent-sin-psp-fr",
    p2ep: "persona-2-eternal-punishment-psp-fr", "p2-eternal-punishment": "persona-2-eternal-punishment-psp-fr",
    p3p: "persona-3-portable-p3p-fr", p3r: "persona-3-reload-fr", p4g: "persona-4-golden-fr",
    p4a: "persona-4-arena-ultimax-fr", p5r: "persona-5-royal-fr",
    p5s: "persona-5-scramble-the-phantom-strikers-fr", "p5-strikers": "persona-5-scramble-the-phantom-strikers-fr",
    "persona-5-strikers": "persona-5-scramble-the-phantom-strikers-fr", strikers: "persona-5-scramble-the-phantom-strikers-fr",
    p5t: "persona-5-tactica-fr", smt1: "shin-megami-tensei-1-psx-fr",
    smt2: "shin-megami-tensei-ii-psx-fr", pq2: "persona-q2-new-cinema-labyrinth-fr",
    smt3: "shin-megami-tensei-iii-nocturne-hd-remaster-fr", nocturne: "shin-megami-tensei-iii-nocturne-hd-remaster-fr",
    "smt-nocturne": "shin-megami-tensei-iii-nocturne-hd-remaster-fr", smt4: "shin-megami-tensei-iv-fr",
    smt5: "shin-megami-tensei-v-vengeance-fr", smtv: "shin-megami-tensei-v-vengeance-fr",
    "last-bible": "megami-tensei-gaiden-last-bible-fr", "soul-hackers-2": "soul-hackers-2-fr",
    metaphor: "metaphor-refantazio-fr", synchronicity: "shin-megami-tensei-synchronicity-prologue-pc-fr",
    "smt-synchronicity": "shin-megami-tensei-synchronicity-prologue-pc-fr", p5x: "persona-5-the-phantom-x-fr"
  };
  function findByHash(h) {
    const k = fold(decodeURIComponent(String(h || "").replace(/^#/, ""))).trim();
    if (!k || ["accueil", "traductions", "communaute", "compendium", "universo", "contenu"].includes(k)) return null;
    if (bySlug[k]) return bySlug[k];
    if (ALIASES[k] && bySlug[ALIASES[k]]) return bySlug[ALIASES[k]];
    const s = t => fold(t).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
    return ITEMS.find(it => s(it.title) === k) || ITEMS.find(it => slugOf(it).startsWith(k) || s(it.title).startsWith(k)) || null;
  }

  /* ---------- Favoris ---------- */
  const favs = () => { try { return JSON.parse(localStorage.getItem(FAV_KEY)) || []; } catch (e) { return []; } };
  const isFav = slug => favs().includes(slug);
  function toggleFav(slug) {
    const f = favs(), i = f.indexOf(slug);
    i >= 0 ? f.splice(i, 1) : f.push(slug);
    try { localStorage.setItem(FAV_KEY, JSON.stringify(f)); } catch (e) {}
    updateCounts();
    if (filter === "favorites") renderCatalog();
    else $$(`.entry[data-slug="${slug}"] .fav`).forEach(el => el.toggleAttribute("hidden", !isFav(slug)));
  }

  /* ---------- Libellés ---------- */
  function platformText(str, stores) {
    if (!str) return "Non précisé";
    const steam = stores && stores.some(s => s.icon === "steam");
    const out = str.split(",").map(p => p.trim()).filter(Boolean).map(p => {
      const l = p.toLowerCase();
      if (l === "ns" || l === "ns2" || l.includes("switch")) return l === "ns2" ? "Switch 2" : "Switch";
      if (/^ps[1-5]$/.test(l)) return "PS" + l.slice(2);
      if (l === "psx" || l === "playstation") return "PlayStation";
      if (l === "ps vita" || l === "vita") return "PS Vita";
      if (l === "xb1" || l === "xbox one") return "Xbox One";
      if (l === "xsx" || l === "xss" || l.includes("series")) return "Xbox Series";
      if (l.includes("pc") || l.includes("windows") || l.includes("steam")) return steam ? "PC (Steam)" : "PC";
      if (l.includes("3ds")) return "3DS";
      if (l === "ds" || l === "nintendo ds") return "DS";
      if (l.includes("snes") || l.includes("super famicom")) return "Super Nintendo";
      if (l.includes("gbc") || l.includes("game boy")) return "Game Boy Color";
      if (l.includes("virtual boy") || l === "vb") return "Virtual Boy";
      if (l.includes("game gear") || l.includes("gamegear")) return "Game Gear";
      return p;
    });
    return [...new Set(out)].join(", ");
  }
  const ICONS = {
    steam: "images/platforms/steam.webp?v=0cdf3cc4", playstation: "images/platforms/playstation.webp?v=ff1b9de3", xbox: "images/platforms/xbox.webp?v=b98b50c3",
    switch: "images/platforms/switch.webp?v=723c24a1", manabooks: "images/platforms/manabooks-icon.webp?v=190c5706", mangacollec: "images/platforms/mangacollec.svg?v=2732ab0e"
  };
  function mainLink(it) {
    if (fold(it.title).includes("innocent sin")) return { url: "p2is/", label: "Page du patch P2IS FR", local: true };
    if (it.folder_name === "persona-1-psp-fr") return { url: "p1/", label: "Page de la traduction FR", local: true };
    let url = (it.links || "").trim();
    if (!url) return null;
    if (!/^https?:\/\//.test(url) && !url.endsWith(".pdf") && !url.endsWith(".html")) url = "https://" + url;
    const t = fold(it.title);
    const anime = it.subcategory === "Animations Persona" || /anim|film|oav/.test(fold(it.platform));
    let label = "Voir le projet";
    if (t.includes("persona 4: golden") || t.includes("persona 4 golden")) label = "Patch PS Vita (Projet Golden)";
    else if (t.includes("persona 4 the animation")) label = "Regarder sur Anime-Sama";
    else if (url.endsWith(".pdf")) label = "Télécharger le roman (PDF)";
    else if (url.includes("blogspot.com")) label = "Lire le roman sur Blogspot";
    else if (url.includes("mangadex.org")) label = "Lire sur MangaDex";
    else if (url.includes("eklablog.com")) label = "Lire en ligne";
    else if (url.includes("mangacollec.com")) label = "Fiche MangaCollec";
    else if (url.includes("github.com")) label = "Dépôt GitHub";
    else if (url.includes("alltheanime.fr")) label = "Chez All The Anime";
    else if (url.includes("crunchyroll.com")) label = "Regarder sur Crunchyroll";
    else if (url.includes("primevideo.com")) label = "Regarder sur Prime Video";
    else if (url.includes("anime-sama")) label = "Regarder sur Anime-Sama";
    else if (url.includes("youtube.com")) label = "Regarder sur YouTube";
    else if (url.includes("x.com") || url.includes("twitter.com")) label = "Suivre le projet sur X";
    else if (anime) label = "Regarder l'animé";
    if (it.linkLabel) label = it.linkLabel;
    return { url, label, local: !/^https?:/.test(url) };
  }
  // sur /jeux/, le même catalogue est servi depuis un sous-dossier : les chemins du site partent de la racine
  const ROOT = document.documentElement.dataset.root || "";
  const R = p => (p && !/^(?:[a-z][a-z0-9+.-]*:|\/)/i.test(p) ? ROOT + p : p);
  const FULL = document.documentElement.hasAttribute("data-full-catalog");
  const coverImg = (it, cls = "", eager = false) => it.coverUrl
    ? `<img src="${esc(R(it.coverUrl))}" alt="Jaquette de ${esc(it.title)}" width="200" height="300" ${eager ? "" : 'loading="lazy"'} decoding="async"${cls}>`
    : `<div class="nocover">${esc(it.title)}</div>`;

  /* ---------- Compteurs ---------- */
  function updateCounts() {
    const c = { all: ITEMS.length, green: 0, yellow: 0, orange: 0, favorites: favs().filter(s => bySlug[s]).length };
    ITEMS.forEach(it => { if (c[it.status] !== undefined) c[it.status]++; });
    $$("[data-count]").forEach(el => el.textContent = c[el.dataset.count]);
    const f = $("#heroFacts");
    if (f) f.innerHTML = `<b>${c.all}</b> œuvres recensées, dont <b>${c.yellow}</b> fan-trads terminées, <b>${c.orange}</b> en cours et <b>${c.green}</b> traductions officielles.`;
  }

  /* ---------- Les séries : couleur, nom japonais, grande image, texte ---------- */
  const SERIES = {
    "Persona": { color: "#ff2b45", img: "images/series/persona-p5r.webp?v=fdf2fc18", pos: "62% 30%", mpos: "71% 30%",
      text: "Née en 1996 comme spin-off de Shin Megami Tensei, la série de lycéens qui invoquent leur Persona est devenue le plus grand succès d'Atlus. Persona 3 Reload, Persona 4 Golden et Persona 5 Royal sont traduits officiellement en français ; les deux premiers épisodes, sur PSP, passent par des fan-traductions, dont celles du Grimoire. Les mangas et les animés sont listés ici aussi." },
    "Shin Megami Tensei": { color: "#5fd4e6", img: "images/series/smt-v.webp?v=e9bf24ef", pos: "80% 40%", mpos: "86% 40%",
      text: "La série mère, depuis 1992 : un Tokyo dévasté, des démons à négocier et à fusionner, et des choix entre Loi et Chaos. Nocturne HD Remaster et Shin Megami Tensei V: Vengeance sont sortis en français ; les épisodes plus anciens existent grâce aux fan-traductions de Terminus et d'Horologium, et le Grimoire prépare celle de Shin Megami Tensei II." },
    "Devil Summoner": { color: "#e0a73e", img: "images/series/devil-summoner-raidou.webp?v=74f01b0e", pos: "65% 35%", mpos: "93% 35%",
      text: "Des enquêtes surnaturelles menées par des invocateurs de démons : Raidou Kuzunoha dans le Tokyo de l'ère Taishō, puis les hackers de Soul Hackers 2." },
    "Majin Tensei": { color: "#ff6a2b", img: "images/series/majin-tensei.webp?v=d3889ce2", pos: "50% 62%", mpos: "50% 66%",
      text: "Le premier Megami Tensei tactique, sorti sur Super Famicom en 1994 : on déplace ses démons sur une carte au lieu de les envoyer dans des couloirs." },
    "Last Bible": { color: "#b5d33d", img: "images/series/last-bible-illustration.webp?v=7eacc395", pos: "50% 30%", mpos: "50% 40%",
      text: "Megami Tensei Gaiden, la branche fantasy de la licence, née sur Game Boy en 1992. Pas de Tokyo en ruines ici : un monde médiéval où le héros, El, apprend la magie Gaia et recrute des monstres en négociant avec eux, comme dans Megami Tensei. La série a continué avec Last Bible II et Last Bible Special sur Game Gear." },
    "Digital Devil Story": { color: "#5b84ff", img: "images/series/digital-devil-story.webp?v=f038dbae", pos: "25% 40%", mpos: "20% 40%",
      text: "Le roman d'Aya Nishitani paru en 1986, où un lycéen invoque des démons par ordinateur. Toute la saga Megami Tensei vient de là, à commencer par le jeu Famicom de 1987. Les deux sont en cours de traduction en français." },
    "Digital Devil Saga": { color: "#c9ced8", img: "images/series/digital-devil-saga.webp?v=126a9785", pos: "50% 25%", mpos: "50% 22%",
      text: "Le diptyque Avatar Tuner, sur PS2 et en roman : des guerriers de la Junkyard qui se transforment en démons et doivent dévorer leurs ennemis pour survivre." },
    "Jack Bros.": { color: "#ff9f1c", img: "images/heroes/jack-bros-virtual-boy-fr.webp", pos: "70% 40%", mpos: "74% 40%",
      text: "Jack Frost, Pyro Jack et Jack Skelton dans un labyrinthe en rouge et noir, sur Virtual Boy, en 1995." },
    "Metaphor: ReFantazio": { color: "#33c7b0", img: "images/series/metaphor.webp?v=55d66e57", pos: "70% 30%", mpos: "50% 30%",
      text: "Le RPG de fantasy du Studio Zero, l'équipe de Persona, sorti en 2024 avec des textes en français." },
    "Catherine": { color: "#ff3f9c", img: "images/series/catherine.webp?v=3e563fd8", pos: "60% 30%", mpos: "92% 18%",
      text: "Un puzzle-game d'amour et de cauchemars : Vincent escalade des murs de blocs chaque nuit pour ne pas mourir dans son sommeil." },
    "Etrian Odyssey": { color: "#59b56b", img: "images/series/etrian-odyssey.webp?v=4ac807cd", pos: "60% 30%", mpos: "64% 30%",
      text: "Le dungeon crawler où l'on dessine soi-même la carte du labyrinthe. La trilogie HD est sortie en français." },
    "Trauma Center": { color: "#7fe0c0", img: "images/series/trauma-team.webp?v=ff8f5db9", pos: "75% 30%", mpos: "95% 30%",
      text: "Les jeux de chirurgie d'Atlus sur DS et Wii, au stylet et à la Wiimote, sortis en français à l'époque." }
  };
  const seriesOf = name => SERIES[name] || { color: "#ffffff", text: "" };

  /* ---------- Statut des projets maison ---------- */
  $$("[data-status-of]").forEach(el => {
    const it = bySlug[el.dataset.statusOf], s = it && STATUS[it.status];
    if (s) { el.classList.add(s.cls); el.textContent = s.label; } else el.remove();
  });

  /* ---------- Catalogue ---------- */
  let filter = "all", query = "", sortMode = "series", consoleF = "";
  const catalog = $("#universo-catalog");
  const feedback = $("#searchFeedback");
  const jump = $("#seriesList");
  // supports d'une œuvre, sous un nom court et stable (« PC (Steam) » -> « PC », « Manga / MangaDex » -> « Manga »)
  const plats = it => platformText(it.platform, it.stores).split(", ").map(p => {
    const l = p.toLowerCase();
    if (l.includes("manga") || l.includes("comic")) return "Manga";
    if (l.includes("roman")) return "Roman";
    if (l.includes("film") || l.includes("blu-ray")) return "Film";
    if (l.includes("anim") || l.includes("oav") || l.includes("épisode")) return "Série animée";
    return p.replace(/ \(Steam\)$/, "");
  });
  const ST_ORDER = { green: 0, yellow: 1, orange: 2 };
  // « Nouveau » : œuvre ajoutée au catalogue il y a moins de 60 jours (champ « added » de data.js)
  const isNew = it => !!it.added && (Date.now() - Date.parse(it.added)) < 60 * 864e5;
  // par où commencer chaque série (affiché dans son bandeau)
  const START = {
    "Persona": "Persona 3 Reload, Persona 4 Golden et Persona 5 Royal se jouent chacun seul : commencez par celui qui vous tente. Pour les origines, Persona 1 puis Persona 2.",
    "Shin Megami Tensei": "Shin Megami Tensei V: Vengeance est la porte d'entrée la plus simple, en français sur toutes les consoles récentes. Nocturne HD Remaster ensuite.",
    "Catherine": "Catherine: Full Body reprend Catherine Classic en l'enrichissant : un seul des deux suffit.",
    "Devil Summoner": "Raidou Remastered et Soul Hackers 2 racontent deux histoires séparées : l'ordre n'a pas d'importance.",
    "Etrian Odyssey": "Dans l'ordre de sortie : Etrian Odyssey HD, puis II HD, puis III HD.",
    "Trauma Center": "Under the Knife d'abord (ou Second Opinion, sa nouvelle version sur Wii), puis New Blood et Trauma Team.",
    "Last Bible": "Dans l'ordre : Last Bible, Last Bible II, puis Last Bible Special.",
    "Digital Devil Story": "Le roman d'abord, puis le jeu Famicom de 1987 qui l'adapte.",
  };
  let shown = []; // ordre affiché, pour précédent / suivant

  const SEARCH_ALIASES = {
    smt: "shin megami tensei", p2is: "persona 2 innocent sin", p2ep: "persona 2 eternal punishment",
    p3p: "persona 3 portable", p3r: "persona 3 reload", p4g: "persona 4 golden",
    p5r: "persona 5 royal", p5s: "persona 5 strikers", p5t: "persona 5 tactica",
    p5x: "persona 5 the phantom x", pq: "persona q", pq2: "persona q2", dds: "digital devil",
    p1: "shin megami tensei persona psp", p3d: "persona 3 dancing", p4d: "persona 4 dancing", p5d: "persona 5 dancing",
    p4a: "persona 4 arena", p4au: "persona 4 arena ultimax", smt1: "shin megami tensei 1", smt2: "shin megami tensei ii",
    smt3: "shin megami tensei iii", smt4: "shin megami tensei iv", smt5: "shin megami tensei v", smtv: "shin megami tensei v",
    tms: "tokyo mirage", tmsfe: "tokyo mirage", eo: "etrian odyssey", cfb: "catherine full body", fb: "full body",
    sh2: "soul hackers 2", ddsaga: "digital devil saga", mrf: "metaphor", refantazio: "metaphor",
    personna: "persona", perona: "persona", megaten: "megami tensei", atlus: ""
  };
  // expressions entières, avant le découpage en mots
  const SEARCH_PHRASES = [
    [/\bpersona 1\b/g, "shin megami tensei persona psp"],
    [/\bsmt (\d)\b/g, "smt$1"],
    [/\bshin megami tensei (\d)\b/g, (m, d) => "shin megami tensei " + (ROMAN[d] || d)],
    [/\bp (\d)\b/g, "persona $1"],
  ];
  const ROMAN = { 1: "1", 2: "ii", 3: "iii", 4: "iv", 5: "v" };
  // une faute de frappe par mot (deux pour les mots longs) est tolérée
  function near(a, b) {
    if (Math.abs(a.length - b.length) > 2) return false;
    const max = a.length >= 7 ? 2 : 1;
    let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const cur = [i];
      let best = i;
      for (let j = 1; j <= b.length; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (cur[j] < best) best = cur[j];
      }
      if (best > max) return false;
      prev = cur;
    }
    return prev[b.length] <= max;
  }
  // « Je joue sur… » : grandes familles de consoles
  const PLAY_GROUPS = [
    ["switch", "Switch", ["Switch", "Switch 2"]],
    ["playstation", "PS4 et PS5", ["PS4", "PS5"]],
    ["xbox", "Xbox", ["Xbox One", "Xbox Series"]],
    ["pc", "PC", ["PC", "PC (Steam)"]],
    ["vita", "PS Vita", ["PS Vita"]],
    ["psp", "PSP et PPSSPP", ["PSP"]],
    ["3ds", "3DS et DS", ["3DS", "DS"]],
    ["retro", "Rétro", ["PlayStation", "PS2", "Super Nintendo", "Game Boy Color", "Virtual Boy", "Game Gear", "Famicom", "Super Famicom", "Wii", "PS1"]],
    ["lire", "À lire ou à regarder", ["Manga", "Roman", "Film", "Série animée"]],
  ];
  const groupOf = key => PLAY_GROUPS.find(g => g[0] === key);
  function matches(it) {
    if (filter === "favorites" ? !isFav(slugOf(it)) : (filter !== "all" && it.status !== filter)) return false;
    if (consoleF) {
      const g = consoleF.startsWith("g:") && groupOf(consoleF.slice(2));
      const ps = plats(it);
      if (g ? !ps.some(p => g[2].includes(p)) : !ps.includes(consoleF)) return false;
    }
    if (!query) return true;
    const core = fold([it.title, it.originalTitle, it.series, it.subcategory, it.platform, platformText(it.platform, it.stores), it.author, it.developer, it.publisher, it.traduction, it.localization, ...(it.versions || []).map(v => v.by)].join(" "));
    const coreWords = core.split(/[^a-z0-9]+/).filter(Boolean);
    const noteWords = fold(it.notes || "").split(/[^a-z0-9]+/).filter(Boolean);
    let q = query;
    SEARCH_PHRASES.forEach(([re, to]) => { q = q.replace(re, to); });
    const tokens = q.split(/\s+/).flatMap(w => (w in SEARCH_ALIASES ? SEARCH_ALIASES[w] : w).split(/\s+/)).map(w => w.replace(/[^a-z0-9]+/g, "")).filter(Boolean);
    return tokens.every(w => {
      if (/^[1-5]$/.test(w)) return coreWords.includes(w) || coreWords.includes(ROMAN[w]);
      if (w.length === 1) return coreWords.includes(w);
      if (w.length === 2) return coreWords.some(cw => cw.startsWith(w));
      if (core.includes(w) || noteWords.some(nw => nw.startsWith(w))) return true;
      return w.length >= 4 && coreWords.some(cw => cw.length >= 4 && near(w, cw));
    });
  }
  const sid = name => "serie-" + fold(name).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  const heart = '<svg class="fav" width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-label="Dans vos favoris"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>';

  const opened = new Set();
  document.addEventListener("click", e => {
    const b = e.target.closest("[data-unfold]");
    if (!b) return;
    const sec = document.getElementById(b.dataset.unfold);
    opened.add(b.dataset.unfold);
    if (sec) sec.classList.remove("folded");
    const f = sec && sec.querySelector(".entry.more");
    b.remove();
    if (f) f.focus({ preventScroll: true });
  });
  function renderCatalog() {
    const list = ITEMS.filter(matches);
    const narrowed = !!query || filter !== "all" || !!consoleF;
    const dot = $("#optsPick .pick-dot");
    if (dot) dot.hidden = sortMode === "series" && !consoleF;
    $("#optsPick")?.classList.toggle("is-set", !(sortMode === "series" && !consoleF));
    catalog.classList.toggle("compact", narrowed);
    if (feedback) feedback.textContent = query ? (list.length ? `${list.length} résultat${list.length > 1 ? "s" : ""} pour « ${input.value.trim()} »` : "") : "";
    if (!list.length) {
      shown = [];
      jump.innerHTML = `<li class="pick-empty">Aucune série dans cette sélection.</li>`;
      catalog.innerHTML = `<div class="wrap">` + (filter === "favorites" && !query
        ? `<div class="empty"><h3>Aucun favori pour l'instant</h3><p>Ouvrez la fiche d'une œuvre et choisissez « Ajouter aux favoris » pour la retrouver ici. Les favoris restent enregistrés dans ce navigateur.</p><button class="btn btn-line" type="button" data-filter-to="all">Voir toutes les œuvres</button></div>`
        : `<div class="empty"><h3>Rien trouvé</h3><p>Aucune œuvre ne correspond${query ? ` à « ${esc(input.value.trim())} »` : ""}. Essayez un titre, une console (PSP, SNES, Switch) ou le nom d'un traducteur.</p><button class="btn btn-line" type="button" data-filter-to="reset">Effacer la recherche et les filtres</button></div>`) + `</div>`;
      return;
    }
    const groups = new Map();
    list.forEach(it => {
      if (!groups.has(it.series)) groups.set(it.series, new Map());
      const g = groups.get(it.series);
      if (!g.has(it.subcategory)) g.set(it.subcategory, []);
      g.get(it.subcategory).push(it);
    });
    // ordre d'affichage : des séries les plus connues aux plus confidentielles
    const ORDER = ["Persona", "Shin Megami Tensei", "Metaphor: ReFantazio", "Catherine", "Devil Summoner", "Etrian Odyssey", "Digital Devil Saga", "Trauma Center", "Majin Tensei", "Last Bible", "Digital Devil Story", "Jack Bros."];
    const rank = s => { const i = ORDER.indexOf(s); return i < 0 ? ORDER.length - 1 : i; };
    const sorted = new Map([...groups.entries()].sort((a, b) => rank(a[0]) - rank(b[0])));
    groups.clear(); sorted.forEach((v, k) => groups.set(k, v));
    let html = "", opts = "";
    const entry = it => {
      const s = STATUS[it.status] || STATUS.green, slug = slugOf(it);
      return `<div class="entry" role="button" tabindex="0" data-open="${slug}" data-slug="${slug}">
            <span class="pic">${coverImg(it, "", false)}${isFav(slug) ? heart : heart.replace("<svg", "<svg hidden")}</span>
            <span class="t">${esc(it.title)}${isNew(it) ? ' <span class="new-tag">Nouveau</span>' : ""}</span>
            <span class="p">${esc(platformText(it.platform, it.stores))}</span>
            <span class="status ${s.cls}">${s.short}</span>
          </div>`;
    };
    // tri A à Z ou par statut : une seule grille, sans les bandeaux de série
    if (sortMode !== "series") {
      const flat = [...list].sort(sortMode === "az" ? (a, b) => a.title.localeCompare(b.title, "fr")
        : (a, b) => (ST_ORDER[a.status] - ST_ORDER[b.status]) || a.title.localeCompare(b.title, "fr"));
      catalog.innerHTML = `<section class="series series-flat"><div class="wrap series-body"><div class="sub"><h4>${list.length} œuvre${list.length > 1 ? "s" : ""}, ${sortMode === "az" ? "de A à Z" : "par statut"}</h4><div class="grid">${flat.map(entry).join("")}</div></div></div></section>`;
      shown = flat;
      jump.innerHTML = `<li class="pick-empty">Le tri ${sortMode === "az" ? "de A à Z" : "par statut"} est actif. Choisissez « Par série » dans « Trier » pour retrouver les séries.</li>`;
      return;
    }
    // accueil moins long : une grande série montre ses 12 premières œuvres, le reste derrière un bouton
    // (tout s'affiche dès qu'on cherche ou filtre, et une série ouverte le reste jusqu'au rechargement)
    const FOLD = 6;  // une rangée sur PC, deux rangées de 3 sur téléphone
    groups.forEach((subs, series) => {
      const m = seriesOf(series), id = sid(series);
      // petite série (6 œuvres au plus), ou téléphone : jeux, mangas et romans dans une seule rangée, sans sous-titres
      const all = [...subs.values()].flat();
      if (subs.size > 1 && (all.length <= 6 || (!narrowed && matchMedia("(max-width: 760px)").matches))) subs = new Map([["", all]]);
      const count = [...subs.values()].reduce((a, b) => a + b.length, 0);
      const fold = !FULL && !narrowed && count > FOLD + 2 && !opened.has(id);
      let n = 0;
      opts += `<li><button type="button" data-jump="${id}" style="--sc:${m.color}"><span>${esc(series)}</span><span class="n">${count}</span></button></li>`;
      html += `<section class="series${fold ? " folded" : ""}" id="${id}" style="--sc:${m.color}" aria-labelledby="${id}-t">
        <div class="series-banner">
          ${m.img ? `<img src="${R(m.img)}" alt="" loading="lazy" decoding="async"${m.pixel ? ' class="pixel"' : ""} style="object-position:${m.pos || "50% 50%"};--mpos:${m.mpos || m.pos || "50% 50%"}">` : ""}
          <div class="wrap">
            <div>
              <h3 id="${id}-t">${esc(series)}</h3>
              ${m.text ? `<p>${esc(m.text)}</p>` : ""}
              ${START[series] && !narrowed ? `<p class="start"><b>Par où commencer ?</b> ${esc(START[series])}${series === "Persona" ? ` <a href="${R("chronologie/#commencer")}">Choisir en trois questions</a>, ou voir <a href="${R("chronologie/")}">la chronologie</a>.` : ""}</p>` : ""}
              <span class="count">${count} œuvre${count > 1 ? "s" : ""} en français${narrowed ? " dans cette sélection" : ""}</span>
            </div>
          </div>
        </div>
        <div class="wrap series-body">`;
      subs.forEach((items, sub) => {
        const first = n;
        html += `<div class="sub${fold && first >= FOLD ? " more" : ""}">${subs.size > 1 ? `<h4>${esc(sub)}</h4>` : ""}<div class="grid">`;
        items.forEach(it => { html += fold && n >= FOLD ? entry(it).replace('class="entry"', 'class="entry more"') : entry(it); n++; });
        html += `</div></div>`;
      });
      if (fold) html += `<button class="btn btn-line fold-btn" type="button" data-unfold="${id}" aria-expanded="false">Voir les ${count} œuvres de ${esc(series)}</button>`;
      html += `</div></section>`;
    });
    shown = [];
    groups.forEach(subs => subs.forEach(items => shown.push(...items)));
    catalog.innerHTML = html;
    jump.innerHTML = opts;
  }
  /* ---------- Menus « Séries » et « Trier » : faits maison, aux couleurs du site ---------- */
  // sur téléphone ils s'ouvrent en panneau depuis le bas de l'écran (CSS), sur PC en liste déroulante
  const pickScrim = document.createElement("div");
  pickScrim.className = "pick-scrim"; pickScrim.hidden = true;
  document.body.appendChild(pickScrim);
  const pickers = [];
  function picker(id) {
    const root = $("#" + id), btn = $(".pick-btn", root), pop = $(".pick-pop", root);
    const items = () => $$("button", pop).filter(b => b.offsetParent !== null);
    const close = (focus) => {
      if (pop.hidden) return;
      pop.hidden = true; pickScrim.hidden = true;
      btn.setAttribute("aria-expanded", "false");
      if (focus) btn.focus();
    };
    const open = () => {
      pickers.forEach(p => p.close());
      // sur téléphone, le panneau sort de la barre collante (son flou piège les éléments fixes) pour monter du bas de l'écran
      if (matchMedia("(max-width: 760px)").matches) document.body.appendChild(pop); else root.appendChild(pop);
      pop.hidden = false; pickScrim.hidden = false;
      btn.setAttribute("aria-expanded", "true");
      const first = $("[aria-pressed=true]", pop) || items()[0];
      if (first) first.focus({ preventScroll: true });
    };
    btn.addEventListener("click", () => pop.hidden ? open() : close());
    pop.addEventListener("keydown", e => {
      if (e.key === "Escape") { e.preventDefault(); close(true); return; }
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      const list = items(), i = list.indexOf(document.activeElement);
      e.preventDefault();
      list[(i + (e.key === "ArrowDown" ? 1 : -1) + list.length) % list.length].focus();
    });
    const p = { close, pop };
    pickers.push(p);
    return p;
  }
  const seriesPick = picker("seriesPick"), optsPick = picker("optsPick");
  pickScrim.addEventListener("click", () => pickers.forEach(p => p.close()));
  document.addEventListener("click", e => { if (!e.target.closest(".pick, .pick-pop")) pickers.forEach(p => p.close()); });
  document.addEventListener("keydown", e => { if (e.key === "Escape") pickers.forEach(p => p.close(true)); });
  jump.addEventListener("click", e => {
    const b = e.target.closest("[data-jump]");
    if (!b) return;
    seriesPick.close();
    stickTo(document.getElementById(b.dataset.jump));
  });
  // consoles et supports, du plus courant au plus rare
  const consoleCounts = new Map();
  ITEMS.forEach(it => new Set(plats(it)).forEach(p => consoleCounts.set(p, (consoleCounts.get(p) || 0) + 1)));
  const consoleList = $("#consoleList");
  consoleList.innerHTML = `<li><button type="button" data-console="" aria-pressed="true"><span>Tous les supports</span><span class="n">${ITEMS.length}</span></button></li>` +
    [...consoleCounts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "fr"))
      .map(([c, n]) => `<li><button type="button" data-console="${esc(c)}" aria-pressed="false"><span>${esc(c)}</span><span class="n">${n}</span></button></li>`).join("");
  const playsOn = $("#playsOn");
  if (playsOn) {
    const countIn = g => ITEMS.filter(it => plats(it).some(p => g[2].includes(p))).length;
    playsOn.innerHTML = `<span class="plays-label" id="playsLabel">Je joue sur</span><div class="plays-list" role="group" aria-labelledby="playsLabel">` +
      PLAY_GROUPS.map(g => [g, countIn(g)]).filter(([, n]) => n > 0)
        .map(([g, n]) => `<button type="button" data-play="${g[0]}" aria-pressed="false">${esc(g[1])}<span class="n">${n}</span></button>`).join("") + `</div>`;
    playsOn.addEventListener("click", e => {
      const b = e.target.closest("[data-play]");
      if (!b) return;
      const key = "g:" + b.dataset.play;
      setOpts({ cons: consoleF === key ? "" : key });
    });
  }
  function setOpts({ sort = sortMode, cons = consoleF } = {}) {
    sortMode = sort; consoleF = cons;
    $$("[data-sort]", optsPick.pop).forEach(b => b.setAttribute("aria-pressed", String(b.dataset.sort === sortMode)));
    $$("[data-console]", consoleList).forEach(b => b.setAttribute("aria-pressed", String(b.dataset.console === consoleF)));
    if (playsOn) $$("[data-play]", playsOn).forEach(b => b.setAttribute("aria-pressed", String("g:" + b.dataset.play === consoleF)));
    renderCatalog(); toCatalogTop();
  }
  optsPick.pop.addEventListener("click", e => {
    const s = e.target.closest("[data-sort]"), c = e.target.closest("[data-console]");
    if (s) setOpts({ sort: s.dataset.sort });
    if (c) { setOpts({ cons: c.dataset.console }); optsPick.close(true); }
    if (e.target.closest("[data-opts-reset]")) { setOpts({ sort: "series", cons: "" }); optsPick.close(true); }
  });

  // après un filtre ou une recherche, on revient au début du catalogue si on l'avait dépassé
  function toCatalogTop() {
    // la barre d'outils est collante : on se repère sur le titre juste au-dessus
    const target = $("#universo .section-head").getBoundingClientRect().bottom + scrollY - $(".top").offsetHeight;
    if (scrollY > target + 2) scrollTo({ top: target, behavior: "auto" });
  }
  function setFilter(f) {
    filter = f;
    $$("#filters button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.filter === f)));
    renderCatalog();
  }
  $$("#filters button").forEach(b => b.addEventListener("click", () => { setFilter(b.dataset.filter); toCatalogTop(); }));

  // recherche
  const input = $("#universoSearchInput"), box = $("#searchBox");
  let t;
  try { const q = sessionStorage.getItem("universo_search_query"); if (q) { input.value = q; query = fold(q).trim(); box.classList.add("has-text"); } } catch (e) {}
  input.addEventListener("input", () => {
    box.classList.toggle("has-text", input.value.length > 0);
    try { sessionStorage.setItem("universo_search_query", input.value); } catch (e) {}
    clearTimeout(t);
    t = setTimeout(() => { query = fold(input.value).trim(); renderCatalog(); toCatalogTop(); }, 140);
  });
  function clearSearch() {
    input.value = ""; query = ""; box.classList.remove("has-text");
    try { sessionStorage.removeItem("universo_search_query"); } catch (e) {}
  }
  $("#searchClear").addEventListener("click", () => { clearSearch(); renderCatalog(); input.focus(); });

  /* ---------- Fiche ---------- */
  const sheet = $("#sheet"), scrim = $("#scrim");
  let current = null, lastFocus = null;

  function openSheet(it, { updateHash = true } = {}) {
    if (!it) return;
    const slug = slugOf(it), s = STATUS[it.status] || STATUS.green;
    if (!sheet.classList.contains("open")) lastFocus = document.activeElement;
    current = slug;
    const book = /manga|comic|roman|livre/i.test(it.subcategory || "");
    const official = it.status === "green";
    const loc = it.localization || it.traduction || (official ? "Officielle" : "Non précisée");
    const specs = [
      ["Support", platformText(it.platform, it.stores)],
      [book ? "Auteur" : "Développeur", it.developer || it.author || "Atlus"],
      ["Édition", it.publisher || (book ? "Non précisée" : "Atlus / SEGA")],
      ["Traduction", loc]
    ];
    const ml = mainLink(it);
    const stores = (it.stores || []).filter(st => !(it.stores.length === 1 && it.links && st.url.trim() === it.links.trim()));
    const streaming = it.subcategory === "Animations Persona" || stores.some(st => ["crunchyroll", "primevideo", "justwatch", "anime"].includes(st.icon));
    let wiki = (it.wiki || "").trim();
    if (wiki && !/^https?:/.test(wiki)) wiki = "https://megamitensei.fandom.com/wiki/" + encodeURIComponent(wiki);
    const wikiLabel = wiki.includes("etrian") ? "Wiki Etrian Odyssey" : wiki.includes("traumacenter") ? "Wiki Trauma Center" : "Wiki Megami Tensei";
    const ext = 'target="_blank" rel="noopener noreferrer"';

    const list = shown.length && shown.some(x => slugOf(x) === slug) ? shown : ITEMS;
    const i = list.findIndex(x => slugOf(x) === slug);
    const prev = list[i - 1], next = list[i + 1];

    sheet.style.setProperty("--sc", seriesOf(it.series).color);
    sheet.innerHTML = `
      <button class="sheet-close" type="button" data-close>Fermer</button>
      <div class="sheet-scroll">
        <div class="sheet-hero">${it.coverUrl ? `<div class="blur" style="background-image:url('${esc(R(it.coverUrl))}')"></div>` : ""}${coverImg(it, "", true)}</div>
        <div class="sheet-in">
            <p class="path">${esc(it.series)}${it.subcategory ? " › " + esc(it.subcategory) : ""}</p>
            <h2 id="sheetTitle">${esc(it.title)}</h2>
            <p class="status ${s.cls}">${s.label}</p>
            <dl class="specs">${specs.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join("")}</dl>
          <p class="notes">${esc(it.notes || "Pas encore de description pour cette œuvre.")}</p>
          <a class="btn btn-line sheet-page" href="${ROOT}jeux/${slug}/${location.protocol === "file:" ? "index.html" : ""}">Page complète de ${esc(it.title)}</a>
          ${(it.versions || []).length ? `<p class="links-label">Traductions disponibles</p><ul class="versions">${it.versions.map(v => `<li><a href="${esc(v.url)}" ${ext}><b>${esc(v.label)}</b><span class="v-meta">${esc(v.by)}, ${esc(v.year)}. ${esc(v.state)}.</span><span class="v-txt">${esc(v.text)}</span></a></li>`).join("")}</ul>` : ""}
          ${ml || it.readOnlineUrl || it.forumUrl || wiki ? `<div class="link-row">
            ${ml ? `<a class="btn btn-heart" href="${esc(ml.url)}" ${ml.local ? "" : ext}>${esc(ml.label)}</a>` : ""}
            ${it.readOnlineUrl ? `<a class="btn btn-line" href="${esc(it.readOnlineUrl)}" ${ext}>Lire sur le blog</a>` : ""}
            ${it.forumUrl ? `<a class="btn btn-line" href="${esc(it.forumUrl)}" ${ext}>Topic du forum</a>` : ""}
            ${wiki ? `<a class="btn btn-line" href="${esc(wiki)}" ${ext}>${wikiLabel}</a>` : ""}
          </div>` : ""}
          ${stores.length ? `<p class="links-label">${streaming ? "Où le regarder" : "Où l'acheter"}</p><div class="link-row">${stores.map(st => `<a class="btn btn-line" href="${esc(st.url)}" ${ext}>${ICONS[st.icon] ? `<img src="${R(ICONS[st.icon])}" alt="" width="18" height="18">` : ""}${esc(st.name)}</a>`).join("")}</div>` : ""}
          <div class="link-row sheet-tools">
            <button class="btn btn-line ${isFav(slug) ? "is-on" : ""}" type="button" data-fav aria-pressed="${isFav(slug)}">${isFav(slug) ? "Retirer des favoris" : "Ajouter aux favoris"}</button>
            <button class="btn btn-quiet" type="button" data-share>Copier le lien de la fiche</button>
          </div>
          <p class="sheet-report">Une erreur dans cette fiche, un lien mort ? <a href="https://discord.gg/personafr" ${ext}>Signalez-la sur le Discord</a>.</p>
        </div>
      </div>
      <nav class="sheet-nav" aria-label="Autres fiches">
        <button type="button" class="sn-prev" data-go="${prev ? slugOf(prev) : ""}" ${prev ? `aria-label="Fiche précédente : ${esc(prev.title)}"` : "hidden"}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg><span>${esc(prev ? prev.title : "")}</span></button>
        <span class="sn-pos">${i + 1} / ${list.length}</span>
        <button type="button" class="sn-next" data-go="${next ? slugOf(next) : ""}" ${next ? `aria-label="Fiche suivante : ${esc(next.title)}"` : "hidden"}><span>${esc(next ? next.title : "")}</span><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></button>
      </nav>`;

    $("[data-close]", sheet).onclick = closeSheet;
    $("[data-fav]", sheet).onclick = e => {
      toggleFav(slug);
      const on = isFav(slug);
      e.currentTarget.classList.toggle("is-on", on);
      e.currentTarget.setAttribute("aria-pressed", on);
      e.currentTarget.textContent = on ? "Retirer des favoris" : "Ajouter aux favoris";
    };
    $("[data-share]", sheet).onclick = e => {
      const btn = e.currentTarget;
      copy(`${location.origin}${location.pathname}#${slug}`, () => { btn.textContent = "Lien copié"; setTimeout(() => btn.textContent = "Copier le lien de la fiche", 2000); });
    };
    $$("[data-go]", sheet).forEach(b => b.onclick = () => b.dataset.go && openSheet(bySlug[b.dataset.go]));

    // la fiche ajoute une étape à l'historique : le bouton « retour » du téléphone la ferme au lieu de quitter le site
    if (updateHash) try {
      if (sheetEntry) history.replaceState({ sheet: 1 }, "", "#" + slug);
      else { history.pushState({ sheet: 1 }, "", "#" + slug); sheetEntry = true; }
    } catch (e) {}
    sheet.setAttribute("aria-hidden", "false");
    sheet.classList.add("open");
    scrim.classList.add("open");
    document.documentElement.classList.add("locked");
    $(".sheet-scroll", sheet).scrollTop = 0;
    $("[data-close]", sheet).focus({ preventScroll: true });
  }
  function closeSheet(fromBack) {
    if (!current) return;
    current = null;
    sheet.classList.remove("open");
    sheet.setAttribute("aria-hidden", "true");
    scrim.classList.remove("open");
    document.documentElement.classList.remove("locked");
    if (sheetEntry) {
      sheetEntry = false;
      skipHash = true; setTimeout(() => { skipHash = false; }, 300);  // le retour change l'adresse : on ne redéfile pas
      if (fromBack !== true) history.back();
    } else try { history.replaceState(null, "", location.pathname + location.search); } catch (e) {}
    if (lastFocus && lastFocus.isConnected) lastFocus.focus({ preventScroll: true });
  }
  let sheetEntry = false, skipHash = false;
  addEventListener("popstate", () => { if (current && sheetEntry) closeSheet(true); });
  scrim.addEventListener("click", () => closeSheet());
  document.addEventListener("keydown", e => {
    if (!current) return;
    if (e.key === "Escape") { closeSheet(); return; }
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      if (e.target.matches("input, textarea")) return;
      const b = $$("[data-go]", sheet)[e.key === "ArrowRight" ? 1 : 0];
      if (b && b.dataset.go) { e.preventDefault(); openSheet(bySlug[b.dataset.go]); }
    }
    if (e.key === "Tab") {
      const f = $$("button:not([hidden]), a[href]", sheet);
      if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    }
  });

  // cartes du catalogue : Entrée ou Espace ouvrent la fiche, comme un bouton
  document.addEventListener("keydown", e => {
    const o = e.target.closest && e.target.closest('.entry[role="button"][data-open]');
    if (o && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); openSheet(bySlug[o.dataset.open]); }
  });
  // un seul écouteur pour tous les boutons « ouvrir une fiche » et « changer de filtre »
  // on peut sélectionner et copier le texte d'une carte : un clic qui termine une sélection n'ouvre rien
  const selecting = el => { const sel = getSelection(); return sel && !sel.isCollapsed && el.contains(sel.anchorNode); };
  document.addEventListener("click", e => {
    const o = e.target.closest("[data-open]");
    if (o) { if (!selecting(o)) openSheet(bySlug[o.dataset.open]); return; }
    const f = e.target.closest("[data-filter-to]");
    if (f) { if (f.dataset.filterTo === "reset") clearSearch(); setFilter("all"); }
  });

  /* Aller à une partie de l'accueil et y rester : les blocs au-dessus prennent leur vraie hauteur
     en s'affichant (images, catalogue), ce qui faisait arriver 2 000 px trop haut sur téléphone.
     On recale la cible tant que la page bouge, et on arrête dès que le visiteur touche l'écran. */
  function stickTo(el) {
    if (!el) return;
    let done = false;
    const align = () => { if (!done) el.scrollIntoView({ block: "start" }); };
    const ro = new ResizeObserver(align);
    const end = () => { done = true; ro.disconnect(); };
    ["wheel", "touchstart", "pointerdown", "keydown"].forEach(t => addEventListener(t, end, { once: true, passive: true }));
    setTimeout(end, 3000);
    ro.observe(document.body);
    align();
  }

  function fromHash() {
    const it = findByHash(location.hash);
    if (it) { openSheet(it, { updateHash: false }); return; }
    // lien vers une série (#serie-…) alors qu'un filtre ou un tri la cache : on remet tout à zéro, puis on y va
    const h = decodeURIComponent(location.hash.slice(1));
    if (h && document.getElementById(h)) { stickTo(document.getElementById(h)); return; }
    if (!/^serie-/.test(h)) return;
    closeSheet();
    clearSearch(); filter = "all";
    $$("#filters button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.filter === "all")));
    setOpts({ sort: "series", cons: "" });
    stickTo(document.getElementById(h));
  }
  addEventListener("hashchange", () => { if (!skipHash) fromHash(); });

  // compatibilité avec les autres pages (index.html#synchronicity) et l'ancien code
  window.openGameModal = title => {
    const q = fold(title);
    openSheet(ITEMS.find(it => fold(it.title) === q) || ITEMS.find(it => fold(it.title).includes(q)));
  };
  window.openSynchronicityModal = () => openSheet(bySlug["shin-megami-tensei-synchronicity-prologue-pc-fr"]);

  /* ---------- Presse-papiers et Discord ---------- */
  function copy(text, ok) {
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(ok, () => legacy());
    else legacy();
    function legacy() {
      const ta = Object.assign(document.createElement("textarea"), { value: text });
      ta.style.cssText = "position:fixed;left:-9999px"; document.body.appendChild(ta); ta.select();
      try { if (document.execCommand("copy")) ok(); } catch (e) {}
      ta.remove();
    }
  }
  const inv = $("#btnCopyInvite");
  if (inv) inv.addEventListener("click", () => copy(INVITE, () => {
    const s = $("#copyInviteText"); s.textContent = "Invitation copiée";
    setTimeout(() => s.textContent = "Copier l'invitation", 2000);
  }));

  async function discordLive() {
    const KEY = "discord_live_stats_cache_v2", TTL = 10 * 60 * 1000;
    const apply = (online, members, icon) => {
      const nf = n => Number(n).toLocaleString("fr-FR");
      if (online) $("#stat-online-card").textContent = nf(online);
      if (members) $("#stat-members-card").textContent = nf(members);
      if (icon) { const img = $("#discord-server-icon"); if (img && img.src !== icon) img.src = icon; }
    };
    try {
      const c = JSON.parse(sessionStorage.getItem(KEY) || "null");
      if (c) { apply(c.online, c.members, c.iconUrl); if (Date.now() - c.time < TTL) return; }
    } catch (e) {}
    try {
      const r = await fetch("https://discord.com/api/v10/invites/personafr?with_counts=true");
      if (!r.ok) return;
      const d = await r.json();
      const icon = d.guild && d.guild.icon ? `https://cdn.discordapp.com/icons/${d.guild.id}/${d.guild.icon}.webp?size=128` : null;
      apply(d.approximate_presence_count, d.approximate_member_count, icon);
      try { sessionStorage.setItem(KEY, JSON.stringify({ online: d.approximate_presence_count, members: d.approximate_member_count, iconUrl: icon, time: Date.now() })); } catch (e) {}
    } catch (e) { /* on garde les valeurs écrites dans la page */ }
  }

  /* ---------- Menu et section active ---------- */
  // le menu mobile est géré par pages.js, chargé sur toutes les pages
  const nav = $("#siteNav");
  const secLinks = $$("a[data-sec]", nav);
  const secObs = new IntersectionObserver(entries => entries.forEach(e => {
    if (e.isIntersecting) secLinks.forEach(a => a.classList.toggle("on", a.dataset.sec === e.target.id));
  }), { rootMargin: "-40% 0px -55% 0px" });
  ["traductions", "communaute", "universo"].forEach(id => { const s = document.getElementById(id); if (s) secObs.observe(s); });

  /* barre de recherche du catalogue, sur téléphone : elle s'efface quand on descend et revient dès qu'on remonte */
  const tools = $(".tools");
  if (tools) {
    const small = matchMedia("(max-width: 760px)");
    let lastY = scrollY, ticking = false;
    addEventListener("scroll", () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        const y = scrollY, d = y - lastY;
        if (!small.matches || tools.contains(document.activeElement) || document.querySelector(".pick-pop:not([hidden])")) tools.classList.remove("tools-away");
        else if (d > 8) tools.classList.add("tools-away");
        else if (d < -8) tools.classList.remove("tools-away");
        if (Math.abs(d) > 8) lastY = y;
        ticking = false;
      });
    }, { passive: true });
  }

  /* ---------- Démarrage ---------- */
  updateCounts();
  // le catalogue (plus de 600 éléments) n'est construit qu'à l'approche de sa section,
  // ou juste après le chargement : le haut de la page s'affiche sans l'attendre
  const firstRender = () => { if (!catalog.firstElementChild) renderCatalog(); };
  if (/^#(universo|serie-)/.test(location.hash)) firstRender();
  else {
    const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { io.disconnect(); firstRender(); } }, { rootMargin: "1500px 0px" });
    io.observe($("#universo"));
    addEventListener("load", () => setTimeout(firstRender, 2000));
  }
  // recherche arrivée par l'adresse (?q=…), par exemple depuis la page 404 : on cherche tout de suite
  const askedQ = new URLSearchParams(location.search).get("q");
  if (askedQ) {
    firstRender();
    input.value = askedQ.slice(0, 80);
    input.dispatchEvent(new Event("input"));
    $("#universo").scrollIntoView();
  }
  // chiffres Discord en direct : la page affiche d'abord ceux écrits dans le HTML
  addEventListener("load", () => setTimeout(discordLive, 1000));
  fromHash();
})();
