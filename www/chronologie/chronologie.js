// Chronologie Persona et « par quel Persona commencer ».
// Le statut en français de chaque jeu vient de data.js (même source que le catalogue).
(() => {
  "use strict";
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const DATA = typeof megatenData !== "undefined" ? megatenData : [];
  const bySlug = Object.fromEntries(DATA.map(e => [e.folder_name, e]));

  // année de première sortie, titre, console d'origine, fiche du catalogue,
  // et pour les jeux sans version française : où trouver l'histoire en français
  const GAMES = [
    [1996, "Persona", "PlayStation, puis PSP en 2009", "persona-1-psp-fr"],
    [1999, "Persona 2: Innocent Sin", "PlayStation, puis PSP en 2011", "persona-2-innocent-sin-psp-fr"],
    [2000, "Persona 2: Eternal Punishment", "PlayStation, puis PSP en 2012", "persona-2-eternal-punishment-psp-fr"],
    [2006, "Persona 3", "PS2 (FES en 2007)", null, "persona-3-reload-fr"],
    [2008, "Persona 4", "PS2", null, "persona-4-golden-fr"],
    [2009, "Persona 3 Portable", "PSP, puis consoles actuelles en 2023", "persona-3-portable-p3p-fr"],
    [2012, "Persona 4 Golden", "PS Vita, puis PC et consoles", "persona-4-golden-fr"],
    [2013, "Persona 4 Arena Ultimax", "Arcade, PS3, puis PC et consoles", "persona-4-arena-ultimax-fr"],
    [2014, "Persona Q", "3DS", "persona-q-shadow-of-the-labyrinth-fr"],
    [2016, "Persona 5", "PS3, PS4", null, "persona-5-royal-fr"],
    [2018, "Persona Q2", "3DS", "persona-q2-new-cinema-labyrinth-fr"],
    [2018, "Persona 3: Dancing Moon Night", "PS4", "persona-3-dancing-moon-night-fr"],
    [2018, "Persona 5: Dancing Star Night", "PS4", "persona-5-dancing-star-night-fr"],
    [2019, "Persona 5 Royal", "PS4, puis PC et consoles", "persona-5-royal-fr"],
    [2020, "Persona 5 Strikers", "PS4, Switch, PC", "persona-5-scramble-the-phantom-strikers-fr"],
    [2023, "Persona 5 Tactica", "PC et consoles", "persona-5-tactica-fr"],
    [2024, "Persona 3 Reload", "PC et consoles", "persona-3-reload-fr"],
    [2024, "Persona 5: The Phantom X", "PC et mobile", "persona-5-the-phantom-x-fr"],
  ];
  const FR = { green: "En français", yellow: "Traduit par des fans", orange: "Traduction en cours", none: "Pas en français" };
  const href = slug => slug === "persona-2-innocent-sin-psp-fr" ? "../p2is/" : slug === "persona-1-psp-fr" ? "../p1/" : `../jeux/${slug}/`;
  const cover = slug => bySlug[slug] && bySlug[slug].coverUrl ? "../" + bySlug[slug].coverUrl : "";

  const line = $("#chrono");
  if (line) {
    const years = new Map();
    GAMES.forEach(g => { if (!years.has(g[0])) years.set(g[0], []); years.get(g[0]).push(g); });
    line.innerHTML = [...years].map(([y, list]) => `<section class="year" aria-label="${y}"><h3>${y}</h3><ol>` + list.map(([, title, plat, slug, via]) => {
      const st = slug && bySlug[slug] ? bySlug[slug].status : "none";
      const img = `<img src="${esc(cover(slug || via))}" alt="" loading="lazy" width="58" height="78">`;
      const viaTxt = via && bySlug[via] ? `<span class="via">En français : <a href="${href(via)}">${esc(bySlug[via].title)}</a></span>` : "";
      const inner = `${img}<span><b>${esc(title)}</b><span class="plat">${esc(plat)}</span><span class="fr"><span class="dot"></span>${FR[st] || FR.none}</span>${viaTxt}</span>`;
      return `<li>` + (slug ? `<a class="game st-${st}" href="${href(slug)}">${inner}</a>` : `<div class="game st-none">${inner}</div>`) + `</li>`;
    }).join("") + `</ol></section>`).join("");

    document.querySelectorAll("[data-show]").forEach(b => b.addEventListener("click", () => {
      document.querySelectorAll("[data-show]").forEach(x => x.setAttribute("aria-pressed", String(x === b)));
      line.classList.toggle("only-fr", b.dataset.show === "fr");
    }));
  }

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
  const SHORT = {
    moderne: ["persona-5-tactica-fr", "Persona 5 Tactica", "Si vous voulez plus court : Persona 5 Tactica est un jeu de stratégie bien moins long, en français, mais il vaut mieux connaître les personnages de Persona 5 avant."],
    psp: null,
  };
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
      if (s) html += `<p>${esc(s[2])} <a href="${href(s[0])}">Voir la fiche</a>.</p>`;
    }
    out.innerHTML = html;
  }
  if (form && out) { form.addEventListener("change", answer); answer(); }
})();
