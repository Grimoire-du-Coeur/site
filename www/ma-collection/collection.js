/* Ma collection : la page. Les états sont lus et changés par window.maCollection (pages.js).
   Lien de partage : /ma-collection/#v1.fini-abc-def.cours-ghi, trois signes par œuvre (empreinte de son slug).
   Facultatif, si la collection est personnalisée : .g-abc (en grand), .j (vue en jaquettes), .n-… (son nom, en base64url).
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

  // la présentation choisie : nom, ordre des rubriques, titres en grand, vue
  const CLE_STYLE = "grimoire_collection_style_v1", NOM_MAX = 40;
  const styleNet = s => {
    const o = s && typeof s === "object" ? s : {}, l = x => Array.isArray(x) ? x : [];
    const ordre = l(o.ordre).filter((e, i, t) => RANGEES.some(([r]) => r === e) && t.indexOf(e) === i);
    return {
      nom: typeof o.nom === "string" ? o.nom.trim().slice(0, NOM_MAX) : "",
      ordre: [...ordre, ...RANGEES.map(([e]) => e).filter(e => !ordre.includes(e))],
      grands: l(o.grands).filter(s => PAR_SLUG.has(s)),
      vue: o.vue === "jaquettes" ? "jaquettes" : "illustrations"
    };
  };
  const lireStyle = () => { try { return styleNet(JSON.parse(localStorage.getItem(CLE_STYLE))); } catch (e) { return styleNet(null); } };
  const garderStyle = s => { try { localStorage.setItem(CLE_STYLE, JSON.stringify(s)); } catch (e) {} };
  const en64 = t => btoa(String.fromCharCode(...new TextEncoder().encode(t))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const de64 = t => { try { return new TextDecoder().decode(Uint8Array.from(atob(t.replace(/-/g, "+").replace(/_/g, "/")), x => x.charCodeAt(0))); } catch (e) { return ""; } };

  const ecrire = (etats, style) => "v1" + style.ordre.map(e => {
    const l = Object.keys(etats).filter(s => etats[s] === e && PAR_SLUG.has(s)).map(code);
    return l.length ? "." + e.replace("-", "") + "-" + l.join("-") : "";
  }).join("") + (g => g.length ? ".g-" + g.map(code).join("-") : "")(style.grands.filter(s => etats[s]))
    + (style.vue === "jaquettes" ? ".j" : "") + (style.nom ? ".n-" + en64(style.nom) : "");
  const lire = texte => {
    if (!texte.startsWith("v1.")) return null;
    const etats = {}, style = { ordre: [] };
    texte.split(".").slice(1).forEach(bloc => {
      const [nom, ...codes] = bloc.split("-");
      const slugs = codes.filter(c => PAR_CODE.has(c)).map(c => PAR_CODE.get(c));
      const r = RANGEES.find(([e]) => e.replace("-", "") === nom);
      if (r) { slugs.forEach(s => { etats[s] = r[0]; }); style.ordre.push(r[0]); }
      else if (nom === "g") style.grands = slugs;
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
  const fleche = (cmd, sens, dit, fermee) => `<button type="button" class="coll-fleche ${sens}" data-cmd="${cmd}" aria-label="${esc(dit)}"${fermee ? " disabled" : ""}></button>`;
  // les commandes du mode Personnaliser, posées sur chaque titre
  const commandes = (o, i, n, grand) => `<div class="coll-cmd">${fleche("avant", "gauche", "Avancer " + o.title, !i)}${fleche("apres", "droite", "Reculer " + o.title, i === n - 1)}<button type="button" data-cmd="taille" aria-pressed="${grand}" aria-label="${esc((grand ? "Réduire " : "Agrandir ") + o.title)}">${grand ? "Réduire" : "Agrandir"}</button></div>`;
  // sur ordinateur, des rangées de même longueur : cinq titres font 3 + 2, jamais 4 et un seul tout étiré
  const PAR_RANGEE = { cours: 3, "plus-tard": 3, fini: 4 };
  const parRangee = (e, n) => {
    const rangees = Math.ceil(n / PAR_RANGEE[e]), courte = Math.floor(n / rangees), longues = n % rangees;
    return k => k < longues * (courte + 1) ? courte + 1 : courte;
  };
  const attributs = (o, grand, c) => ` data-titre="${esc(o.folder_name)}"${c ? ` style="--c:${c}"` : ""}${grand ? ' class="grand"' : ""}${perso ? ' draggable="true"' : ""}`;
  const carte = (o, attr = "", cmd = "") => `<li${attr}><a href="../jeux/${esc(o.folder_name)}/" draggable="false"><img src="../${esc(o.coverUrl)}" alt="" width="200" height="300" loading="lazy" decoding="async" draggable="false"><span>${esc(o.title)}</span></a>${recue ? "" : menu(o)}${cmd}</li>`;
  // un panneau : l'illustration du jeu ; la jaquette en plus quand plusieurs œuvres partagent la même illustration
  const panneau = (o, attr, cmd) => {
    const s = o.folder_name;
    return `<li${attr}><img class="coll-art" src="${esc(illustration(s, true))}" srcset="${esc(illustration(s, true))} 800w, ${esc(illustration(s))} 1920w" sizes="(max-width: 760px) 800px, 1200px" alt="" loading="lazy" decoding="async" draggable="false"${CADRAGES[s] ? ` style="object-position:${CADRAGES[s]}"` : ""}>`
      + (FOND.has(s) ? `<img class="coll-couv" src="../${esc(o.coverUrl)}" alt="" width="200" height="300" loading="lazy" decoding="async" draggable="false">` : "")
      + `<a href="../jeux/${esc(s)}/" draggable="false">${esc(o.title)}</a>${recue ? "" : menu(o)}${cmd}</li>`;
  };

  function montrer(avecListe = true) {
    if (recue) perso = false;
    const etats = recue ? recue.etats : C.tout(), style = recue ? recue.style : lireStyle();
    // l'ordre des titres est celui dans lequel ils sont gardés
    const l = Object.fromEntries(RANGEES.map(([e]) => [e, Object.keys(etats).filter(s => etats[s] === e && PAR_SLUG.has(s)).map(s => PAR_SLUG.get(s))]));
    const total = l.cours.length + l["plus-tard"].length + l.fini.length;
    if (!total) perso = false;
    if (tri && !l[tri].length) tri = "";
    const nom = Object.fromEntries(RANGEES), jaquettes = style.vue === "jaquettes";

    const ordre = style.ordre.filter(e => (!tri || tri === e) && (l[e].length || (perso && !tri)));
    racine.innerHTML = ordre.map((e, i) => {
      const seuls = !l[e].some(o => style.grands.includes(o.folder_name)) && parRangee(e, l[e].length);
      const titres = l[e].map((o, k) => {
        const grand = style.grands.includes(o.folder_name);
        return (jaquettes ? carte : panneau)(o, attributs(o, grand, !jaquettes && seuls && seuls(k)), perso ? commandes(o, k, l[e].length, grand) : "");
      }).join("");
      const liste = titres ? `<ul class="${jaquettes ? "coll-mur" : "coll-scene"}">${titres}</ul>` : `<p class="coll-depot">Faites glisser un titre ici.</p>`;
      return `<section class="coll-rub" data-rub="${e}"><div class="wrap coll-rub-tete"><h2>${nom[e]}</h2>`
        + (perso && !tri ? `<div class="coll-cmd">${fleche("monter", "haut", "Monter la rubrique " + nom[e], !i)}${fleche("descendre", "bas", "Descendre la rubrique " + nom[e], i === ordre.length - 1)}</div>` : "")
        + `</div>${jaquettes || !titres ? `<div class="wrap">${liste}</div>` : liste}</section>`;
    }).join("");
    racine.classList.toggle("perso", perso);

    const f = recue || tri || perso ? [] : favoris().filter(s => PAR_SLUG.has(s) && !etats[s]).map(s => PAR_SLUG.get(s));
    $("#collFavoris").hidden = !f.length;
    $("#collFavoris ul").innerHTML = f.map(o => carte(o)).join("");

    const onglets = [["", "Tout", total], ...style.ordre.map(e => [e, nom[e], l[e].length])].filter(([, , n]) => n);
    $("#collTri").hidden = onglets.length < 3;
    $("#collTri").innerHTML = onglets.map(([e, t, n]) => `<button type="button" data-tri="${e}" aria-pressed="${e === tri}">${t}<span>${n}</span></button>`).join("");
    $("#collTitre").textContent = style.nom || (recue ? "Une collection partagée" : "Ma collection");
    $("#collIntro").textContent = recue
      ? "C'est la liste de la personne qui vous a envoyé ce lien. La vôtre n'a pas changé."
      : "Rangez les jeux, mangas et animés Atlus que vous avez finis, commencés ou gardés pour plus tard.";
    $("#collMoi").hidden = !!recue;
    $("#collRecue").hidden = !recue;
    $("#collVider").hidden = $("#collPerso").hidden = !total;
    $("#collPartage").hidden = !total || perso;
    $("#collAjout").hidden = perso;
    $("#collPerso").classList.toggle("btn-heart", perso);
    $("#collPerso").classList.toggle("btn-line", !perso);
    $("#collPerso").textContent = perso ? "Terminer" : "Personnaliser";
    $("#collPerso").setAttribute("aria-expanded", String(perso));
    $("#collReglages").hidden = !perso;
    if (perso) {
      if (document.activeElement !== $("#collNom")) $("#collNom").value = style.nom;
      document.querySelectorAll("#collVue button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.vue === style.vue)));
    }
    $("#collChoisir").hidden = !!recue || perso;
    C.poser();
    if (!recue && avecListe) lister();
  }

  /* --- Personnaliser --- */
  const changerStyle = f => { const s = lireStyle(); f(s); garderStyle(s); montrer(false); };
  const dire = t => { $("#collDit").textContent = t; };
  // place un titre dans une rubrique, avant ou après un autre (à la fin sans repère)
  const deplacer = (slug, etat, repere, apres) => {
    const l = Object.entries(C.tout()).filter(([s]) => s !== slug);
    const k = repere ? l.findIndex(([s]) => s === repere) : -1;
    l.splice(k < 0 ? l.length : k + (apres ? 1 : 0), 0, [slug, etat]);
    C.remplacer(Object.fromEntries(l));
    montrer(false);
  };
  const permis = (slug, etat) => etat === "plus-tard" || PAR_SLUG.get(slug)?.status !== "blue";
  $("#collPerso").addEventListener("click", () => { perso = !perso; tri = ""; dire(""); montrer(); });
  $("#collNom").addEventListener("input", e => changerStyle(s => { s.nom = e.target.value.trim().slice(0, NOM_MAX); }));
  $("#collVue").addEventListener("click", e => {
    const b = e.target.closest("button");
    if (b) changerStyle(s => { s.vue = b.dataset.vue; });
  });
  $("#collOrigine").addEventListener("click", () => { $("#collNom").value = ""; garderStyle(styleNet(null)); montrer(false); dire("Présentation d'origine remise."); });
  racine.addEventListener("click", e => {
    const b = e.target.closest("[data-cmd]");
    if (!b) return;
    const cmd = b.dataset.cmd, li = b.closest("[data-titre]"), rub = b.closest("[data-rub]").dataset.rub;
    let ou = "";
    if (li) {
      const slug = li.dataset.titre, nom = PAR_SLUG.get(slug).title;
      ou = `[data-titre="${slug}"]`;
      if (cmd === "taille") {
        changerStyle(s => { s.grands = s.grands.includes(slug) ? s.grands.filter(x => x !== slug) : [...s.grands, slug]; });
        dire(nom + (racine.querySelector(ou).classList.contains("grand") ? " : en grand." : " : taille normale."));
      } else {
        const voisin = cmd === "avant" ? li.previousElementSibling : li.nextElementSibling;
        if (!voisin) return;
        deplacer(slug, rub, voisin.dataset.titre, cmd === "apres");
        const l = [...racine.querySelector(ou).parentElement.children];
        dire(`${nom} : place ${l.findIndex(x => x.dataset.titre === slug) + 1} sur ${l.length}.`);
      }
    } else {
      ou = `[data-rub="${rub}"] .coll-rub-tete`;
      changerStyle(s => {
        const i = s.ordre.indexOf(rub), j = i + (cmd === "monter" ? -1 : 1);
        if (s.ordre[j]) [s.ordre[i], s.ordre[j]] = [s.ordre[j], s.ordre[i]];
      });
    }
    // le clavier reste sur la même commande, ou sur sa voisine si elle vient de se fermer
    const suite = racine.querySelector(`${ou} [data-cmd="${cmd}"]:not(:disabled)`) || racine.querySelector(`${ou} [data-cmd]:not(:disabled)`);
    suite?.focus({ preventScroll: true });
    suite?.scrollIntoView({ block: "nearest" });
  });
  // à la souris : glisser un titre à sa place, ou dans une autre rubrique
  let glisse = null;
  const cible = e => {
    const rub = e.target.closest?.("[data-rub]");
    if (!glisse || !rub || !permis(glisse, rub.dataset.rub)) return null;
    const li = e.target.closest("[data-titre]"), r = li?.getBoundingClientRect();
    return { rub: rub.dataset.rub, el: li || rub, li, apres: !!r && e.clientX > r.left + r.width / 2 };
  };
  const effacerRepere = () => racine.querySelectorAll(".ici-avant, .ici-apres, .ici").forEach(x => x.classList.remove("ici-avant", "ici-apres", "ici"));
  racine.addEventListener("dragstart", e => {
    const li = e.target.closest?.("[data-titre]");
    if (!perso || !li) return;
    glisse = li.dataset.titre;
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", glisse);
    li.classList.add("glisse");
  });
  racine.addEventListener("dragover", e => {
    const c = cible(e);
    effacerRepere();
    if (!c) return;
    e.preventDefault();
    if (c.li?.dataset.titre !== glisse) c.el.classList.add(!c.li ? "ici" : c.apres ? "ici-apres" : "ici-avant");
  });
  racine.addEventListener("drop", e => {
    const c = cible(e);
    if (!c) return;
    e.preventDefault();
    if (c.li?.dataset.titre !== glisse) deplacer(glisse, c.rub, c.li?.dataset.titre, c.apres);
  });
  racine.addEventListener("dragend", () => {
    glisse = null; effacerRepere();
    racine.querySelector(".glisse")?.classList.remove("glisse");
  });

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
    liste.innerHTML = vus.map(o => carte(o)).join("") || `<li class="coll-vide">Aucune œuvre du catalogue ne correspond.</li>`;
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
    if (bas) scrollBy(0, liste.getBoundingClientRect().top - y);
    else if (actif) (racine.querySelector(`[data-coll="${actif.dataset.coll}"] select`) || $("#collAjout")).focus({ preventScroll: true });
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
    if (confirm("Effacer toute votre collection ? C'est définitif.")) { C.remplacer({}); garderStyle(styleNet(null)); montrer(); scrollTo(0, 0); }
  });
  const quitter = () => { recue = null; history.replaceState(null, "", location.pathname); montrer(); scrollTo(0, 0); };
  $("#collGarder").addEventListener("click", () => {
    if (Object.keys(C.tout()).length && !confirm("Remplacer votre collection par celle-ci ?")) return;
    C.remplacer(recue.etats); garderStyle(recue.style); quitter();
  });
  $("#collRetour").addEventListener("click", quitter);
  const depuisAdresse = () => { recue = lire(location.hash.slice(1)); tri = ""; montrer(); };
  addEventListener("hashchange", depuisAdresse);
  addEventListener("storage", e => { if (!recue && ([C.CLE, CLE_STYLE, null].includes(e.key))) montrer(); });
  depuisAdresse();
})();
