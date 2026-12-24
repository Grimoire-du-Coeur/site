/* Ma collection : la page. Les états sont lus et changés par window.maCollection (pages.js).
   Lien de partage : /ma-collection/#v1.fini-abc-def.cours-ghi, trois signes par œuvre (empreinte de son slug).
   La partie après # n'est jamais envoyée au serveur. */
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
  const DEBUT = 10;

  // empreinte courte et stable d'un slug (FNV-1a), pour un lien qui survit aux ajouts au catalogue
  const code = slug => {
    let h = 0x811c9dc5;
    for (const c of slug) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193) >>> 0;
    return (h % 46656).toString(36).padStart(3, "0");
  };
  const PAR_CODE = new Map(OEUVRES.map(o => [code(o.folder_name), o.folder_name]));
  const ecrire = etats => "v1" + RANGEES.map(([e]) => {
    const l = Object.keys(etats).filter(s => etats[s] === e && PAR_SLUG.has(s)).map(code);
    return l.length ? "." + e.replace("-", "") + "-" + l.join("-") : "";
  }).join("");
  const lire = texte => {
    if (!texte.startsWith("v1.")) return null;
    const etats = {};
    texte.split(".").slice(1).forEach(bloc => {
      const [nom, ...codes] = bloc.split("-");
      const r = RANGEES.find(([e]) => e.replace("-", "") === nom);
      if (r) codes.forEach(c => { if (PAR_CODE.has(c)) etats[PAR_CODE.get(c)] = r[0]; });
    });
    return Object.keys(etats).length ? etats : null;
  };

  let recue = null, tout = false;
  const favoris = () => { try { const f = JSON.parse(localStorage.getItem("grimoire_favorites_v1")); return Array.isArray(f) ? f : []; } catch (e) { return []; } };
  const carte = s => {
    const o = PAR_SLUG.get(s);
    return `<li><a href="../jeux/${esc(s)}/"><img src="../${esc(o.coverUrl)}" alt="" width="200" height="300" loading="lazy" decoding="async"><span>${esc(o.title)}</span></a></li>`;
  };
  const phrase = etats => {
    const n = e => Object.keys(etats).filter(s => etats[s] === e && PAR_SLUG.has(s)).length;
    const f = n("fini"), c = n("cours"), p = n("plus-tard");
    const m = [f && `${f} ${f > 1 ? "terminés" : "terminé"}`, c && `${c} en cours`, p && `${p} pour plus tard`].filter(Boolean);
    return m.length > 1 ? m.slice(0, -1).join(", ") + " et " + m.at(-1) + "." : m.length ? m[0] + "." : "";
  };

  function montrer(avecListe = true) {
    const etats = recue || C.tout();
    const pleine = Object.keys(etats).some(s => PAR_SLUG.has(s));
    let html = RANGEES.map(([e, titre]) => {
      const l = OEUVRES.map(o => o.folder_name).filter(s => etats[s] === e);
      return l.length ? `<section class="coll-rangee"><h2>${titre}</h2><ul class="work-grid">${l.map(carte).join("")}</ul></section>` : "";
    }).join("");
    const f = recue ? [] : favoris().filter(s => PAR_SLUG.has(s) && !etats[s]);
    if (f.length) html += `<section class="coll-rangee"><h2>Vos favoris du catalogue</h2><ul class="work-grid">${f.map(carte).join("")}</ul></section>`;
    racine.innerHTML = html || `<p class="coll-vide">Rien ici pour l'instant. Choisissez un premier titre dans la liste ci-dessous.</p>`;
    $("#collPhrase").textContent = phrase(etats);
    $("#collTitre").textContent = recue ? "Une collection partagée" : "Ma collection";
    $("#collIntro").textContent = recue
      ? "Quelqu'un vous a envoyé sa collection. Rien n'est changé dans la vôtre tant que vous ne le demandez pas."
      : "Les jeux, mangas et animés Atlus que vous avez finis, commencés ou gardés pour plus tard. La liste reste dans ce navigateur : pas de compte, rien n'est envoyé.";
    $("#collMoi").hidden = !!recue || !pleine;
    $("#collRecue").hidden = !recue;
    $("#collChoisir").hidden = !!recue;
    if (!recue && avecListe) lister();
  }

  const champ = $("#collCherche"), liste = $("#collListe"), plus = $("#collPlus");
  function lister() {
    const q = plier(champ.value).trim().split(/\s+/).filter(Boolean);
    const l = OEUVRES.filter(o => { const t = plier([o.title, o.series, o.subcategory, o.platform].join(" ")); return q.every(m => t.includes(m)); });
    const vus = q.length || tout ? l : l.slice(0, DEBUT);
    liste.innerHTML = vus.map(o => `<li><img src="../${esc(o.coverUrl)}" alt="" width="40" height="60" loading="lazy" decoding="async"><a href="../jeux/${esc(o.folder_name)}/">${esc(o.title)}</a><div data-coll="${esc(o.folder_name)}"${o.status === "blue" ? " data-coll-avenir" : ""}></div></li>`).join("")
      || `<li class="coll-vide">Aucune œuvre du catalogue ne correspond.</li>`;
    plus.hidden = vus.length === l.length;
    plus.textContent = `Voir les ${l.length} œuvres`;
    C.poser(liste);
  }
  champ.addEventListener("input", lister);
  plus.addEventListener("click", () => {
    tout = true; lister();
    liste.children[DEBUT]?.querySelector("a")?.focus({ preventScroll: true });
  });

  // un clic dans la liste met les rangées à jour ; la liste reste en place, le bouton garde le focus
  document.addEventListener("macollection", () => {
    if (recue) return;
    const y = liste.getBoundingClientRect().top;
    montrer(false);
    scrollBy(0, liste.getBoundingClientRect().top - y);
  });

  $("#collPartage").addEventListener("click", async e => {
    const b = e.currentTarget, lien = location.origin + location.pathname + "#" + ecrire(C.tout()), avant = "Copier le lien de ma collection";
    try { await navigator.clipboard.writeText(lien); b.textContent = "Lien copié"; setTimeout(() => { b.textContent = avant; }, 2000); }
    catch (err) { window.prompt("Copiez ce lien :", lien); }
  });
  $("#collVider").addEventListener("click", () => {
    if (confirm("Effacer toute votre collection ? C'est définitif.")) { C.remplacer({}); montrer(); }
  });
  const quitter = () => { recue = null; history.replaceState(null, "", location.pathname); montrer(); scrollTo(0, 0); };
  $("#collGarder").addEventListener("click", () => {
    if (Object.keys(C.tout()).length && !confirm("Remplacer votre collection par celle-ci ?")) return;
    C.remplacer(recue); quitter();
  });
  $("#collRetour").addEventListener("click", quitter);
  const depuisAdresse = () => { recue = lire(location.hash.slice(1)); montrer(); };
  addEventListener("hashchange", depuisAdresse);
  addEventListener("storage", e => { if (!recue && (e.key === C.CLE || e.key === null)) montrer(); });
  depuisAdresse();
})();
