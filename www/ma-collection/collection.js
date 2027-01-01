/* Ma collection : la page. Les états sont lus et changés par window.maCollection (pages.js).
   Lien de partage : /ma-collection/#v1.fini-abc-def.cours-ghi, trois signes par œuvre (empreinte de son slug).
   Facultatif, si la collection est personnalisée : .u-abc (l'image du haut), .l (une par ligne) ou .j (jaquettes), .n-… (son nom, en base64url).
   L'ordre des rubriques et des titres est celui du lien. La partie après # n'est jamais envoyée au serveur. */
(() => {
  "use strict";
  const C = window.maCollection, racine = document.getElementById("collection");
  if (!C || !racine || typeof megatenData === "undefined") return;
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const plier = s => String(s ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  const OEUVRES = megatenData.filter(o => o.folder_name && (o.publishedNow === true || !o.publishDate || Date.now() >= new Date(o.publishDate).getTime()));
  const PAR_SLUG = new Map(OEUVRES.map(o => [o.folder_name, o]));
  const RANGEES = [["cours", "En cours"], ["plus-tard", "Plus tard"], ["fini", "Terminés"]];
  const DEBUT = 12;
  // l'illustration de chaque fiche : images/heroes/<slug>.webp, sauf ces œuvres qui en partagent une
  const FONDS = {
    "series/digital-devil-saga": ["digital-devil-saga-thats-catch-22-roman-fr"],
    "series/digital-devil-story": ["digital-devil-story-megami-tensei-famicom-fr", "digital-devil-story-megami-tensei-roman-fr"],
    "series/majin-tensei": ["majin-tensei-fr"],
    "series/metaphor": ["metaphor-refantazio-manga-fr"],
    "series/persona-p3r": ["persona-3-manga-fr", "persona-3-the-movie-vostfr"],
    "heroes/persona-3-portable-p3p-fr": ["persona-3-portable-comic-anthology-fr"],
    "series/persona-p4g": ["persona-4-manga-fr", "persona-4-the-animation-vostfr"],
    "heroes/persona-4-golden-fr": ["persona-4-the-golden-animation-vostfr"],
    "series/persona-p5r": ["persona-5-manga-fr", "persona-5-the-animation-the-day-breakers-vostfr", "persona-5-the-animation-vostfr"],
    "heroes/persona-2-eternal-punishment-psp-fr": ["persona-crime-et-ch-timent-fr"],
    "heroes/shin-megami-tensei-if-fr": ["shin-megami-tensei-kahn-fr"]
  };
  const FOND = new Map(Object.entries(FONDS).flatMap(([f, l]) => l.map(s => [s, f])));
  // la partie de l'illustration à garder visible : les valeurs de tools/cadrages.json
  const CADRAGES = {"catherine-classic-fr": "100% 30%", "catherine-full-body-fr": "50% 15%", "digital-devil-story-megami-tensei-famicom-fr": "50% 60%", "etrian-odyssey-1-hd-fr": "75% 10%", "etrian-odyssey-2-hd-fr": "50% 25%", "etrian-odyssey-3-hd-fr": "70% 20%", "jack-bros-virtual-boy-fr": "100% 40%", "majin-tensei-fr": "45% 40%", "megami-tensei-gaiden-last-bible-fr": "0% 80%", "megami-tensei-gaiden-last-bible-ii-fr": "100% 50%", "megami-tensei-gaiden-last-bible-special-fr": "70% 25%", "metaphor-refantazio-fr": "100% 40%", "persona-1-psp-fr": "20% 25%", "persona-2-eternal-punishment-psp-fr": "70% 50%", "persona-2-innocent-sin-psp-fr": "40% 15%", "persona-3-dancing-moon-night-fr": "70% 10%", "persona-3-portable-p3p-fr": "50% 25%", "persona-3-reload-fr": "50% 30%", "persona-4-arena-ultimax-fr": "50% 5%", "persona-4-golden-fr": "80% 15%", "persona-4-revival-fr": "65% 20%", "persona-5-dancing-star-night-fr": "100% 15%", "persona-5-royal-fr": "30% 15%", "persona-5-scramble-the-phantom-strikers-fr": "85% 15%", "persona-5-tactica-fr": "100% 40%", "persona-5-the-phantom-x-fr": "30% 15%", "persona-6-fr": "50% 40%", "persona-q-shadow-of-the-labyrinth-fr": "50% 50%", "persona-q2-new-cinema-labyrinth-fr": "50% 5%", "raidou-remastered-the-mystery-of-the-soulless-army-fr": "100% 40%", "shin-megami-tensei-1-psx-fr": "90% 5%", "shin-megami-tensei-ii-psx-fr": "70% 5%", "shin-megami-tensei-iii-nocturne-hd-remaster-fr": "100% 60%", "shin-megami-tensei-iv-fr": "100% 10%", "shin-megami-tensei-lucifers-call-fr": "100% 60%", "shin-megami-tensei-synchronicity-prologue-pc-fr": "100% 40%", "shin-megami-tensei-v-fr": "50% 15%", "shin-megami-tensei-v-vengeance-fr": "100% 50%", "soul-hackers-2-fr": "40% 10%", "tokyo-mirage-sessions-fe-encore-fr": "50% 15%", "trauma-center-new-blood-wii-fr": "100% 25%", "trauma-center-second-opinion-wii-fr": "100% 25%", "trauma-center-under-the-knife-ds-fr": "0% 25%"};
  const illustration = (s, petite) => {
    const f = FOND.get(s) || "heroes/" + s;
    return "../images/" + (petite ? f.replace("/", "/m/") + "-800" : f) + ".webp";
  };

  // empreinte courte et stable d'un slug (FNV-1a), pour un lien qui survit aux ajouts au catalogue
  const code = slug => {
    let h = 0x811c9dc5;
    for (const c of slug) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193) >>> 0;
    return (h % 46656).toString(36).padStart(3, "0");
  };
  const PAR_CODE = new Map(OEUVRES.map(o => [code(o.folder_name), o.folder_name]));

  // la présentation choisie : nom, image du haut, affichage, ordre des rubriques
  const CLE_STYLE = "grimoire_collection_style_v1", NOM_MAX = 40;
  const styleNet = s => {
    const o = s && typeof s === "object" ? s : {}, l = x => Array.isArray(x) ? x : [];
    const ordre = l(o.ordre).filter((e, i, t) => RANGEES.some(([r]) => r === e) && t.indexOf(e) === i);
    return {
      nom: typeof o.nom === "string" ? o.nom.trim().slice(0, NOM_MAX) : "",
      ordre: [...ordre, ...RANGEES.map(([e]) => e).filter(e => !ordre.includes(e))],
      haut: PAR_SLUG.has(o.haut) ? o.haut : "",
      vue: ["une", "jaquettes"].includes(o.vue) ? o.vue : "deux"
    };
  };
  const lireStyle = () => { try { return styleNet(JSON.parse(localStorage.getItem(CLE_STYLE))); } catch (e) { return styleNet(null); } };
  const garderStyle = s => { try { localStorage.setItem(CLE_STYLE, JSON.stringify(s)); } catch (e) {} document.dispatchEvent(new CustomEvent("grimoire:garde")); };
  const en64 = t => btoa(String.fromCharCode(...new TextEncoder().encode(t))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const de64 = t => { try { return new TextDecoder().decode(Uint8Array.from(atob(t.replace(/-/g, "+").replace(/_/g, "/")), x => x.charCodeAt(0))); } catch (e) { return ""; } };

  const ecrire = (etats, style) => "v1" + style.ordre.map(e => {
    const l = Object.keys(etats).filter(s => etats[s] === e && PAR_SLUG.has(s)).map(code);
    return l.length ? "." + e.replace("-", "") + "-" + l.join("-") : "";
  }).join("") + (etats[style.haut] ? ".u-" + code(style.haut) : "")
    + ({ une: ".l", jaquettes: ".j" }[style.vue] || "") + (style.nom ? ".n-" + en64(style.nom) : "");
  const lire = texte => {
    if (!texte.startsWith("v1.")) return null;
    const etats = {}, style = { ordre: [] };
    texte.split(".").slice(1).forEach(bloc => {
      const [nom, ...codes] = bloc.split("-");
      const slugs = codes.filter(c => PAR_CODE.has(c)).map(c => PAR_CODE.get(c));
      const r = RANGEES.find(([e]) => e.replace("-", "") === nom);
      if (r) { slugs.forEach(s => { etats[s] = r[0]; }); style.ordre.push(r[0]); }
      else if (nom === "u") style.haut = slugs[0];
      else if (nom === "l") style.vue = "une";
      else if (nom === "j") style.vue = "jaquettes";
      else if (nom === "n") style.nom = de64(bloc.slice(2));
    });
    return Object.keys(etats).length ? { etats, style: styleNet(style) } : null;
  };

  C.illustration = illustration;
  C.cadrages = CADRAGES;

  let recue = null, tout = false, tri = "", perso = false;
  const favoris = () => { try { const f = JSON.parse(localStorage.getItem("grimoire_favorites_v1")); return Array.isArray(f) ? f : []; } catch (e) { return []; } };
  const avenir = o => o.status === "blue" ? " data-coll-avenir" : "";
  const menu = o => `<div data-coll="${esc(o.folder_name)}" data-coll-nom="${esc(o.title)}"${avenir(o)}></div>`;
  const carte = o => `<li><a href="../jeux/${esc(o.folder_name)}/"><img src="../${esc(o.coverUrl)}" alt="" width="200" height="300" loading="lazy" decoding="async"><span>${esc(o.title)}</span></a>${recue ? "" : menu(o)}</li>`;
  const cadrage = s => CADRAGES[s] ? ` style="object-position:${CADRAGES[s]}"` : "";
  const art = (s, sizes) => `<img class="coll-art" src="${esc(illustration(s, true))}" srcset="${esc(illustration(s, true))} 800w, ${esc(illustration(s))} 1920w" sizes="${sizes}" alt="" loading="lazy" decoding="async"${cadrage(s)}>`;
  // une carte : l'illustration, puis le titre et l'état dessous ; la jaquette en plus quand plusieurs œuvres partagent la même illustration
  const panneau = o => {
    const s = o.folder_name;
    return `<li><a href="../jeux/${esc(s)}/"><span class="coll-cadre">${art(s, "(max-width: 760px) 100vw, 640px")}`
      + (FOND.has(s) ? `<img class="coll-couv" src="../${esc(o.coverUrl)}" alt="" width="200" height="300" loading="lazy" decoding="async">` : "")
      + `</span><b>${esc(o.title).replace(" :", "\u00a0:")}</b></a>${recue ? "" : menu(o)}</li>`;
  };
  const parRubrique = etats => Object.fromEntries(RANGEES.map(([e]) => [e, Object.keys(etats).filter(s => etats[s] === e && PAR_SLUG.has(s)).map(s => PAR_SLUG.get(s))]));
  const NOMS = Object.fromEntries(RANGEES);
  // sans choix, le haut prend le premier titre terminé, sinon le premier de la collection
  const hautAuto = (style, l) => [...l.fini, ...style.ordre.flatMap(e => l[e])][0]?.folder_name || "";

  function montrer(avecListe = true) {
    if (recue) perso = false;
    const etats = recue ? recue.etats : C.tout(), style = recue ? recue.style : lireStyle();
    const l = parRubrique(etats); // l'ordre des titres est celui dans lequel ils sont gardés
    const total = l.cours.length + l["plus-tard"].length + l.fini.length;
    if (!total) perso = false;
    if (tri && !l[tri].length) tri = "";

    racine.innerHTML = perso ? "" : style.ordre.filter(e => (!tri || tri === e) && l[e].length).map(e =>
      `<section class="coll-rub" data-rub="${e}"><div class="wrap"><h2>${NOMS[e]}</h2></div>`
      + (style.vue === "jaquettes" ? `<div class="wrap"><ul class="coll-mur">${l[e].map(carte).join("")}</ul></div>`
        : `<div class="wrap"><ul class="coll-scene${style.vue === "une" || (e === "cours" && l[e].length === 1) ? " seule" : e === "cours" && [2, 4].includes(l[e].length) ? " paire" : ""}">${l[e].map(panneau).join("")}</ul></div>`) + `</section>`).join("");

    const f = recue || tri || perso ? [] : favoris().filter(s => PAR_SLUG.has(s) && !etats[s]).map(s => PAR_SLUG.get(s));
    $("#collFavoris").hidden = !f.length;
    $("#collFavoris ul").innerHTML = f.map(carte).join("");

    const onglets = [["", "Tout", total], ...style.ordre.map(e => [e, NOMS[e], l[e].length])].filter(([, , n]) => n);
    $("#collTri").hidden = perso || onglets.length < 3;
    $("#collTri").innerHTML = onglets.map(([e, t, n]) => `<button type="button" data-tri="${e}" aria-pressed="${e === tri}">${t}<span>${n}</span></button>`).join("");
    const haut = etats[style.haut] ? style.haut : hautAuto(style, l);
    $("#collHaut").classList.toggle("illustre", !!haut);
    if ($("#collFond").dataset.de !== haut) { $("#collFond").dataset.de = haut; $("#collFond").innerHTML = haut ? art(haut, "100vw") : ""; }
    $("#collTitre").textContent = style.nom || (recue ? "Une collection partagée" : "Ma collection");
    $("#collIntro").textContent = recue
      ? "C'est la liste de la personne qui vous a envoyé ce lien. La vôtre n'a pas changé."
      : "Rangez les jeux, mangas et animés Atlus que vous avez finis, commencés ou gardés pour plus tard.";
    $("#collIntro").hidden = !recue && !!total;
    $("#collMoi").hidden = !!recue;
    montrerCompte();
    $("#collRecue").hidden = !recue;
    $("#collVider").hidden = !total;
    $("#collPerso").hidden = $("#collPartage").hidden = !total || perso;
    $("#collAjout").hidden = perso;
    $("#collFini").hidden = $("#collReglages").hidden = !perso;
    if (perso) regler(style, l);
    $("#collChoisir").hidden = !!recue || perso;
    C.poser();
    if (!recue && avecListe) lister();
  }

  /* --- Personnaliser : un écran à part, une question par bloc --- */
  const fleche = (cmd, sens, dit, fermee) => `<button type="button" class="coll-fleche ${sens}" data-cmd="${cmd}" aria-label="${esc(dit)}"${fermee ? " disabled" : ""}></button>`;
  function regler(style, l) {
    const champNom = $("#collNom");
    if (document.activeElement !== champNom) champNom.value = style.nom;
    document.querySelectorAll("#collVue button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.vue === style.vue)));
    const tous = style.ordre.flatMap(e => l[e]), haut = tous.some(o => o.folder_name === style.haut) ? style.haut : "";
    const rail = $("#collImages"), x = rail.scrollLeft;
    rail.innerHTML = `<button type="button" data-haut="" aria-pressed="${!haut}"><img src="${esc(illustration(hautAuto(style, l), true))}" alt="" width="800" height="258" decoding="async"${cadrage(hautAuto(style, l))}>Automatique</button>`
      + tous.map(({ folder_name: s, title }) => `<button type="button" data-haut="${esc(s)}" aria-pressed="${s === haut}"><img src="${esc(illustration(s, true))}" alt="" width="800" height="258" loading="lazy" decoding="async"${cadrage(s)}>${esc(title)}</button>`).join("");
    rail.scrollLeft = x;
    $("#collOrdre").innerHTML = style.ordre.map((e, i) => `<section data-rub="${e}"><div class="coll-ordre-tete"><h3>${NOMS[e]}</h3>${fleche("monter", "haut", "Monter la rubrique " + NOMS[e], !i)}${fleche("descendre", "bas", "Descendre la rubrique " + NOMS[e], i === 2)}</div>`
      + `<ul>${l[e].map((o, k) => `<li data-titre="${esc(o.folder_name)}"><span class="coll-poignee" aria-hidden="true"></span><img src="${esc(illustration(o.folder_name, true))}" alt="" width="800" height="258" loading="lazy" decoding="async" draggable="false"${cadrage(o.folder_name)}><b>${esc(o.title)}</b>${menu(o)}<span class="coll-monter">${fleche("avant", "haut", "Monter " + o.title, !k)}${fleche("apres", "bas", "Descendre " + o.title, k === l[e].length - 1)}</span></li>`).join("")}</ul></section>`).join("");
  }
  const changerStyle = f => { const s = lireStyle(); f(s); garderStyle(s); montrer(false); };
  const dire = t => { $("#collDit").textContent = t; };
  const permis = (slug, etat) => etat === "plus-tard" || PAR_SLUG.get(slug)?.status !== "blue";
  const ouvrir = oui => {
    perso = oui; tri = ""; dire(""); montrer();
    scrollTo({ top: 0, behavior: "instant" });
    $(oui ? "#collFini" : "#collPerso").focus({ preventScroll: true });
  };
  $("#collPerso").addEventListener("click", () => ouvrir(true));
  $("#collFini").addEventListener("click", () => ouvrir(false));
  $("#collFiniBas").addEventListener("click", () => ouvrir(false));
  $("#collNom").addEventListener("input", e => changerStyle(s => { s.nom = e.target.value.trim().slice(0, NOM_MAX); }));
  $("#collVue").addEventListener("click", e => {
    const b = e.target.closest("button");
    if (b) changerStyle(s => { s.vue = b.dataset.vue; });
  });
  $("#collImages").addEventListener("click", e => {
    const b = e.target.closest("button");
    if (!b) return;
    const s = b.dataset.haut;
    changerStyle(x => { x.haut = s; });
    $(`#collImages [data-haut="${s}"]`).focus({ preventScroll: true });
  });
  $("#collOrigine").addEventListener("click", () => { $("#collNom").value = ""; garderStyle(styleNet(null)); montrer(false); dire("Présentation d'origine remise."); });

  const ordre = $("#collOrdre");
  // l'ordre à l'écran devient l'ordre gardé ; une œuvre retirée du catalogue reste dans la liste
  const garderOrdre = () => {
    const avant = C.tout(), neuf = {};
    ordre.querySelectorAll("[data-titre]").forEach(li => { neuf[li.dataset.titre] = li.closest("[data-rub]").dataset.rub; });
    C.remplacer({ ...neuf, ...Object.fromEntries(Object.entries(avant).filter(([s]) => !(s in neuf))) });
    montrer(false);
  };
  ordre.addEventListener("click", e => {
    const b = e.target.closest("[data-cmd]");
    if (!b) return;
    const cmd = b.dataset.cmd, li = b.closest("[data-titre]"), rub = b.closest("[data-rub]");
    const ou = li ? `[data-titre="${li.dataset.titre}"]` : `[data-rub="${rub.dataset.rub}"] .coll-ordre-tete`;
    if (li) {
      if (cmd === "avant") li.previousElementSibling?.before(li); else li.nextElementSibling?.after(li);
      garderOrdre();
      const l = [...ordre.querySelector(ou).parentElement.children];
      dire(`${ordre.querySelector(ou + " b").textContent} : place ${l.indexOf(ordre.querySelector(ou)) + 1} sur ${l.length}.`);
    } else changerStyle(s => {
      const i = s.ordre.indexOf(rub.dataset.rub), j = i + (cmd === "monter" ? -1 : 1);
      if (s.ordre[j]) [s.ordre[i], s.ordre[j]] = [s.ordre[j], s.ordre[i]];
    });
    // le clavier reste sur la même flèche, ou sur l'autre si elle vient de se fermer
    const suite = ordre.querySelector(`${ou} [data-cmd="${cmd}"]:not(:disabled)`) || ordre.querySelector(`${ou} [data-cmd]:not(:disabled)`);
    suite?.focus({ preventScroll: true });
    suite?.scrollIntoView({ block: "nearest" });
  });
  // à la souris on attrape la ligne, au doigt sa poignée ; la ligne suit tout de suite
  let tenue = null;
  ordre.addEventListener("pointerdown", e => {
    const li = e.target.closest("[data-titre]");
    if (!li || e.button || e.target.closest("select, button") || (e.pointerType !== "mouse" && !e.target.closest(".coll-poignee"))) return;
    e.preventDefault();
    tenue = { li, id: e.pointerId, y: e.clientY };
    li.classList.add("tenue");
    ordre.setPointerCapture(e.pointerId);
  });
  const suivre = (x, y) => {
    const rub = [...ordre.querySelectorAll("[data-rub]")].find(s => y < s.getBoundingClientRect().bottom) || ordre.lastElementChild;
    if (!permis(tenue.li.dataset.titre, rub.dataset.rub)) return;
    const ul = rub.querySelector("ul");
    const apres = [...ul.children].find(li => li !== tenue.li && y < li.getBoundingClientRect().top + li.offsetHeight / 2);
    if (apres ? apres.previousElementSibling !== tenue.li : ul.lastElementChild !== tenue.li) ul.insertBefore(tenue.li, apres || null);
  };
  ordre.addEventListener("pointermove", e => {
    if (!tenue || e.pointerId !== tenue.id) return;
    tenue.y = e.clientY;
    suivre(e.clientX, e.clientY);
    // près d'un bord, la page défile
    if (!tenue.boucle) {
      const pas = () => {
        if (!tenue) return;
        const v = tenue.y < 120 ? -10 : tenue.y > innerHeight - 90 ? 10 : 0;
        if (!v) { tenue.boucle = 0; return; }
        scrollBy({ top: v, behavior: "instant" }); suivre(0, tenue.y);
        tenue.boucle = requestAnimationFrame(pas);
      };
      tenue.boucle = requestAnimationFrame(pas);
    }
  });
  const lacher = garder => {
    if (!tenue) return;
    tenue.li.classList.remove("tenue");
    tenue = null;
    if (garder) garderOrdre(); else montrer(false);
  };
  ordre.addEventListener("pointerup", () => lacher(true));
  ordre.addEventListener("pointercancel", () => lacher(false));
  addEventListener("keydown", e => { if (e.key === "Escape") lacher(false); });

  $("#collTri").addEventListener("click", e => {
    const b = e.target.closest("button");
    if (!b) return;
    tri = b.dataset.tri; montrer(false);
    $(`#collTri [data-tri="${tri}"]`).focus({ preventScroll: true });
  });

  const champ = $("#collCherche"), liste = $("#collListe"), plus = $("#collPlus");
  function lister() {
    const q = plier(champ.value).trim().split(/\s+/).filter(Boolean);
    const l = OEUVRES.filter(o => { const t = plier([o.title, o.series, o.subcategory, o.platform].join(" ")); return q.every(m => t.includes(m)); });
    const vus = q.length || tout ? l : l.slice(0, DEBUT);
    liste.innerHTML = vus.map(carte).join("") || `<li class="coll-vide">Aucune œuvre du catalogue ne correspond.</li>`;
    plus.hidden = vus.length === l.length;
    plus.textContent = `Voir les ${l.length} œuvres`;
    C.poser(liste);
  }
  champ.addEventListener("input", lister);
  plus.addEventListener("click", () => {
    tout = true; lister();
    liste.children[DEBUT]?.querySelector("a")?.focus({ preventScroll: true });
  });

  // un choix redessine le haut : la liste du bas reste en place, et le clavier reste sur le même titre
  document.addEventListener("macollection", () => {
    if (recue) return;
    const actif = document.activeElement?.closest("[data-coll]"), bas = actif && liste.contains(actif);
    const y = liste.getBoundingClientRect().top;
    montrer(false);
    if (bas) scrollBy({ top: liste.getBoundingClientRect().top - y, behavior: "instant" });
    else if (actif) ($(`#collection [data-coll="${actif.dataset.coll}"] select, #collOrdre [data-coll="${actif.dataset.coll}"] select`) || $(perso ? "#collFini" : "#collAjout")).focus({ preventScroll: true });
  });

  $("#collAjout").addEventListener("click", () => {
    $("#collChoisir").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    champ.focus({ preventScroll: true });
  });
  const dialogue = $("#collDialogue"), champLien = $("#collLien"), copier = $("#collCopier");
  $("#collPartage").addEventListener("click", () => {
    champLien.value = location.origin + location.pathname + "#" + ecrire(C.tout(), lireStyle());
    copier.textContent = "Copier le lien";
    dialogue.showModal();
    copier.focus();
  });
  copier.addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(champLien.value); }
    catch (err) { champLien.select(); if (!document.execCommand("copy")) return; }
    copier.textContent = "Lien copié";
  });
  dialogue.addEventListener("click", e => { if (e.target === dialogue) dialogue.close(); });
  $("#collVider").addEventListener("click", () => {
    if (confirm(C.compte.etat().connecte ? "Effacer toute votre collection, ici et dans votre compte ? C'est définitif." : "Effacer toute votre collection ? C'est définitif.")) { C.remplacer({}); garderStyle(styleNet(null)); montrer(); scrollTo(0, 0); }
  });
  const quitter = () => { recue = null; history.replaceState(null, "", location.pathname); montrer(); scrollTo(0, 0); };
  $("#collGarder").addEventListener("click", () => {
    if (Object.keys(C.tout()).length && !confirm("Remplacer votre collection par celle-ci ?")) return;
    C.remplacer(recue.etats); garderStyle(recue.style); quitter();
  });
  $("#collRetour").addEventListener("click", quitter);
  /* --- le compte, facultatif --- */
  const PROBLEMES = {
    refus: "Connexion annulée. Rien n'a changé.",
    erreur: "La connexion n'a pas marché. Réessayez dans un moment.",
    attendre: "Trop d'essais. Attendez une minute, puis réessayez.",
    session: "Vous n'êtes plus connecté. Votre collection est toujours sur cet appareil.",
    reseau: "Pas de réponse du serveur. Vos changements sont gardés ici et partiront à la prochaine visite."
  };
  const boite = $("#compteDialogue"), dansBoite = $("#compteDit");
  function montrerCompte() {
    const e = C.compte.etat(), zone = $("#collCompte");
    zone.hidden = !!recue || perso;
    $("#compteOuvrir").classList.toggle("connecte", e.connecte);
    $("#compteOuvrir span").textContent = e.connecte ? "Mon compte" : "Se connecter avec Discord";
    $("#compteNom").textContent = e.connecte ? `Enregistrée dans le compte de ${e.pseudo}.` : "Gardée sur cet appareil seulement.";
    const img = $("#compteAvatar");
    img.hidden = !e.avatar;
    if (e.avatar && img.getAttribute("src") !== e.avatar) img.src = e.avatar;
    $("#compteProbleme").textContent = PROBLEMES[e.probleme] || "";
    $("#compteSans").hidden = e.connecte;
    $("#compteAvec").hidden = !e.connecte;
    $("#compteTitre").textContent = e.connecte ? `Connecté : ${e.pseudo}` : "Se connecter avec Discord";
  }
  $("#compteAvatar").addEventListener("error", e => { e.target.hidden = true; });
  document.addEventListener("macompte", montrerCompte);
  const ouvrirCompte = () => { dansBoite.textContent = ""; if (!boite.open) boite.showModal(); };
  $("#compteOuvrir").addEventListener("click", ouvrirCompte);
  // le lien du menu « Plus » mène ici : /ma-collection/#compte
  const parLeMenu = () => { if (location.hash === "#compte") { history.replaceState(null, "", location.pathname + location.search); ouvrirCompte(); } };
  parLeMenu();
  addEventListener("hashchange", parLeMenu);
  boite.addEventListener("click", e => { if (e.target === boite) boite.close(); });
  const agir = (bouton, quoi, reussi) => $(bouton).addEventListener("click", async e => {
    if (bouton === "#compteEffacer" && !confirm("Supprimer votre compte et tout ce qu'il contient ? C'est définitif. La collection affichée ici reste sur cet appareil.")) return;
    e.target.disabled = true;
    try { await C.compte[quoi](); boite.close(); montrer(); dire(reussi); }
    catch (err) { dansBoite.textContent = "Le serveur n'a pas répondu. Rien n'a été changé, réessayez dans un moment."; }
    e.target.disabled = false;
  });
  agir("#compteQuitter", "quitter", "Vous êtes déconnecté. Votre collection reste dans votre compte.");
  agir("#compteEffacer", "effacer", "Votre compte est supprimé. La collection reste sur cet appareil.");

  const depuisAdresse = () => { recue = lire(location.hash.slice(1)); tri = ""; montrer(); };
  addEventListener("hashchange", depuisAdresse);
  addEventListener("storage", e => { if (!recue && ([C.CLE, CLE_STYLE, null].includes(e.key))) montrer(); });
  depuisAdresse();
})();
