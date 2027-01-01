/* Écrire un article depuis le site (worker/compte/articles.js garde les brouillons).
   La zone de texte est lue bloc par bloc : paragraphe, titre, liste, citation, image, vidéo, code. Rien d'autre ne part,
   même si on colle du texte venu d'un autre site. Le serveur et le robot revérifient tout. */
(() => {
  "use strict";
  const $ = s => document.querySelector(s), API = "/api/compte/articles", SITE = "https://personalegrimoireducoeur.fr";
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const plier = s => String(s ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const JEUX = typeof megatenData === "undefined" ? [] : megatenData.filter(o => o.folder_name);
  const zone = $("#ecrTexte"), dit = $("#ecrDit");
  let moi = null, art = null, garde = "", minuteur = 0, enCours = null, ouvert = 0;
  try { document.execCommand("defaultParagraphSeparator", false, "p"); } catch (e) {}

  /* --- le serveur --- */
  async function demander(methode, chemin = "", corps) {
    const fichier = corps instanceof Blob;
    const r = await fetch(API + chemin, { method: methode, credentials: "same-origin", cache: "no-store", ...(corps ? { headers: { "Content-Type": fichier ? corps.type : "application/json" }, body: fichier ? corps : JSON.stringify(corps) } : {}) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(d.erreur || (r.status === 401 ? "Vous n'êtes plus connecté. Reconnectez-vous dans un autre onglet, puis revenez ici." : "Le serveur n'a pas répondu. Réessayez dans un moment.")), { statut: r.status, d });
    return d;
  }
  const dire = (t, grave) => { dit.textContent = t; dit.classList.toggle("grave", !!grave); };

  /* --- du texte affiché vers les blocs --- */
  const EN_BLOC = /^(P|DIV|H[1-6]|UL|OL|LI|BLOCKQUOTE|FIGURE|SECTION|ARTICLE|MAIN|HEADER|FOOTER|TABLE|TBODY|TR|TD|TH|PRE|HR|DL|DT|DD)$/;
  function adresse(a) {
    let u;
    try { u = new URL(a.getAttribute("href"), location.href); } catch (e) { return ""; }
    if (!/^https?:$/.test(u.protocol)) return "";
    return u.origin === location.origin || u.origin === SITE ? u.pathname + u.search + u.hash : u.href;
  }
  // renvoie des lignes, chacune faite de morceaux { x, b, i, l } ; <br> change de ligne
  function lignes(noeud) {
    const r = [[]];
    (function suivre(n, s) {
      if (n.nodeType === 3) { const x = n.data.replace(/[\s\u200b]+/g, c => /^\u00a0+$/.test(c) ? "\u00a0" : c.includes("\u202f") ? "\u202f" : " "); if (x) r.at(-1).push({ x, ...s }); return; }
      if (n.nodeType !== 1 || /^(SCRIPT|STYLE|TEMPLATE|SVG|BUTTON|INPUT|TEXTAREA)$/i.test(n.tagName)) return;
      if (n.tagName === "BR") { r.push([]); return; }
      const t = { ...s }, p = n.style.fontWeight;
      if (/^(B|STRONG)$/.test(n.tagName) && !/^(normal|[1-5]00)$/.test(p) || /^(bold|[6-9]00)$/.test(p)) t.b = true;
      if (/^(I|EM|CITE)$/.test(n.tagName) || n.style.fontStyle === "italic") t.i = true;
      if (n.tagName === "A" && n.hasAttribute("href")) { const a = adresse(n); if (a) t.l = a; }
      n.childNodes.forEach(e => suivre(e, t));
    })(noeud, {});
    return r.map(l => {
      const f = [];
      for (const m of l) { const d = f.at(-1); if (d && d.b === m.b && d.i === m.i && d.l === m.l) d.x += m.x; else f.push({ ...m }); }
      if (f.length) { f[0].x = f[0].x.replace(/^ +/, ""); f.at(-1).x = f.at(-1).x.replace(/ +$/, ""); }
      return f.filter(m => m.x);
    }).filter(l => l.some(m => m.x.trim()));
  }
  const sansGras = c => c.map(({ b, ...m }) => m); // un titre est déjà en gras
  const val = (n, s) => (n.querySelector(s)?.value || "").trim();
  // document sans vie : ce qu'on y range ne charge aucune image et ne lance aucun code, même collé d'un site piégé
  const inerte = document.implementation.createHTMLDocument("");
  function lireBlocs(racine, images = true) {
    const r = [];
    let libre = null;
    const vider = () => { if (libre) { lignes(libre).forEach(c => r.push({ t: "p", c })); libre = null; } };
    const image = (f, moitie) => {
      const i = f.querySelector("img");
      if (!i || !images) return;
      let src = f.dataset.src;
      if (!src) { const m = new URL(i.getAttribute("src"), location.href).pathname.match(/\/(images\/[\w/-]+\.webp)$/); src = m && m[1]; }
      if (src) r.push({ t: "image", src, alt: f.dataset.src ? val(f, ".ecr-alt") : i.alt, legende: f.dataset.src ? val(f, ".ecr-legende") : (f.querySelector("figcaption")?.textContent || "").trim(), ...(moitie || f.dataset.moitie ? { moitie: true } : {}) });
    };
    for (const n of racine.childNodes) {
      const t = n.nodeType === 1 ? n.tagName : "";
      if (!EN_BLOC.test(t)) { (libre ||= inerte.createElement("p")).append(inerte.importNode(n, true)); continue; }
      vider();
      if (n.dataset.t === "video") r.push({ t: "video", yt: n.dataset.yt, titre: val(n, "input") });
      else if (n.dataset.t === "code") r.push({ t: "code", avant: val(n, ".ecr-avant"), code: val(n, ".ecr-code"), apres: val(n, ".ecr-apres") });
      else if (n.classList.contains("article-paire")) n.querySelectorAll("figure").forEach(f => image(f, true));
      else if (n.classList.contains("videos")) n.querySelectorAll("[data-yt]").forEach(a => r.push({ t: "video", yt: a.dataset.yt, titre: a.textContent.trim() }));
      else if (n.classList.contains("article-code")) { const p = n.querySelectorAll("p"); r.push({ t: "code", avant: p[0]?.textContent || "", code: n.querySelector("strong")?.textContent || "", apres: p[1]?.textContent || "" }); }
      else if (t === "FIGURE") image(n);
      else if (/^H[12]$/.test(t)) lignes(n).forEach(c => r.push({ t: "h2", c: sansGras(c) }));
      else if (/^H[3-6]$/.test(t)) lignes(n).forEach(c => r.push({ t: "h3", c: sansGras(c) }));
      else if (/^[UO]L$/.test(t)) { const l = [...n.querySelectorAll("li")].map(li => { const c = li.cloneNode(true); c.querySelectorAll("ul, ol").forEach(x => x.remove()); return lignes(c).flatMap((x, k) => k ? [{ x: " " }, ...x] : x); }).filter(c => c.length); if (l.length) r.push({ t: t.toLowerCase(), l }); }
      else if (t === "BLOCKQUOTE") { const l = lireBlocs(n, false).flatMap(b => b.c ? [b.c] : b.l || []); if (l.length) r.push({ t: "citation", l }); }
      else if ([...n.children].some(e => EN_BLOC.test(e.tagName))) r.push(...lireBlocs(n, images));
      else lignes(n).forEach(c => r.push({ t: "p", c }));
    }
    vider();
    return r;
  }

  /* --- des blocs vers le texte affiché --- */
  const voir = src => !src ? "" : src.startsWith("envoi:") ? `${API}/${art.id}/image/${src.slice(6)}` : "../" + src;
  const rendre = c => c.map(m => { let x = esc(m.x); if (m.i) x = `<em>${x}</em>`; if (m.b) x = `<strong>${x}</strong>`; return m.l ? `<a href="${esc(m.l)}">${x}</a>` : x; }).join("");
  const outils = plus => `<div class="ecr-outils">${plus || ""}<button type="button" data-cmd="haut">Monter</button><button type="button" data-cmd="bas">Descendre</button><button type="button" data-cmd="retirer">Retirer</button></div>`;
  const dessinerBloc = b => b.c ? `<${b.t}>${rendre(b.c)}</${b.t}>`
    : b.t === "citation" ? `<blockquote>${b.l.map(c => `<p>${rendre(c)}</p>`).join("")}</blockquote>`
    : b.l ? `<${b.t}>${b.l.map(c => `<li>${rendre(c)}</li>`).join("")}</${b.t}>`
    : b.t === "image" ? `<figure contenteditable="false" data-t="image" data-src="${esc(b.src)}"${b.moitie ? ' data-moitie="1"' : ""}><img src="${esc(voir(b.src))}" alt=""><input class="ecr-legende" maxlength="250" placeholder="Légende, sous l'image (facultatif)" aria-label="Légende" value="${esc(b.legende)}"><input class="ecr-alt" maxlength="250" placeholder="Ce qu'on voit, pour les personnes aveugles" aria-label="Description de l'image" value="${esc(b.alt)}">${outils(`<button type="button" data-cmd="moitie" aria-pressed="${!!b.moitie}">Demi-largeur</button>`)}</figure>`
    : b.t === "video" ? `<figure contenteditable="false" data-t="video" data-yt="${esc(b.yt)}"><img src="https://i.ytimg.com/vi/${esc(b.yt)}/hqdefault.jpg" alt=""><input maxlength="150" placeholder="Titre de la vidéo" aria-label="Titre de la vidéo" value="${esc(b.titre)}">${outils()}</figure>`
    : `<figure contenteditable="false" data-t="code"><input class="ecr-avant" maxlength="120" placeholder="Le code à entrer dans le jeu" aria-label="Texte avant le code" value="${esc(b.avant)}"><input class="ecr-code" maxlength="60" placeholder="CODE" aria-label="Code" value="${esc(b.code)}"><input class="ecr-apres" maxlength="200" placeholder="Ce qu'il donne, et jusqu'à quand" aria-label="Texte après le code" value="${esc(b.apres)}">${outils()}</figure>`;
  const finir = () => { if (!zone.lastElementChild || zone.lastElementChild.tagName === "FIGURE") zone.insertAdjacentHTML("beforeend", "<p><br></p>"); zone.classList.toggle("vide", !zone.querySelector("figure, li, h2, h3, blockquote") && !zone.textContent.trim()); };
  const dessiner = blocs => { zone.innerHTML = blocs.map(dessinerBloc).join(""); finir(); };

  /* --- la liste --- */
  const etatDe = a => a.etat === "relire" ? "À relire" : a.enLigne ? a.modifie ? "En ligne, modifications pas encore publiées" : "En ligne" : a.retire ? "Retiré du site" : "Brouillon";
  const jour = t => new Date(t).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }).replace(/^1 /, "1er ");
  const montrer = quoi => ["#ecrEntree", "#ecrListe", "#ecrEditeur"].forEach(s => { $(s).hidden = s !== quoi; });
  function vignette(a) { return !a.image ? '<span class="ecr-rien"></span>' : `<img src="${a.image.startsWith("envoi:") ? `${API}/${a.id}/image/${a.image.slice(6)}` : "../" + esc(a.image)}" alt="" loading="lazy">`; }
  async function lister() {
    moi = await demander("GET");
    const l = [...moi.articles].sort((a, b) => (b.etat === "relire") - (a.etat === "relire"));
    $("#ecrArticles").innerHTML = l.map(a => `<li><a href="#${a.id}">${vignette(a)}<span><b>${esc(a.titre || "Sans titre")}</b><em>${etatDe(a)}</em><small>${moi.role === "admin" ? esc(a.auteur) + ", " : ""}modifié le ${jour(a.maj)}</small></span></a></li>`).join("");
    $("#ecrAucun").hidden = !!l.length;
    $("#ecrEquipe").hidden = moi.role !== "admin";
    if (moi.role === "admin") { equiper(moi.equipe); anciens(new Set(moi.articles.map(a => a.slug))); }
    document.title = "Écrire un article | Grimoire du Cœur";
    montrer("#ecrListe");
  }
  const equiper = e => { $("#ecrMembres").innerHTML = Object.entries(e).map(([id, m]) => `<li><b>${esc(m.nom)}</b><span>${id}</span><button type="button" data-id="${id}">Retirer</button></li>`).join("") || "<li>Personne pour l'instant.</li>"; };
  $("#ecrMembres").addEventListener("click", async e => {
    const b = e.target.closest("button");
    if (!b || !confirm("Cette personne ne pourra plus écrire. Ses articles restent. Continuer ?")) return;
    try { equiper((await demander("PUT", "/equipe", { id: b.dataset.id, role: "" })).equipe); } catch (x) { dire(x.message, true); }
  });
  $("#ecrNommer").addEventListener("submit", async e => {
    e.preventDefault();
    const f = e.target;
    try { equiper((await demander("PUT", "/equipe", { id: f.qui.value.trim(), nom: f.nom.value, role: "redacteur" })).equipe); f.reset(); dire("C'est fait. Cette personne peut écrire dès sa prochaine visite."); }
    catch (x) { dire(x.message, true); }
  });
  // les articles écrits avant l'éditeur : lus sur la page Actualités, repris au premier clic
  async function anciens(pris) {
    try {
      const d = new DOMParser().parseFromString(await (await fetch("../actualites/")).text(), "text/html");
      const l = [...d.querySelectorAll(".actu > a")].map(a => ({ slug: a.getAttribute("href").match(/([a-z0-9-]+)\/$/)?.[1], titre: a.querySelector("b").textContent })).filter(a => a.slug && !pris.has(a.slug));
      $("#ecrAnciens").hidden = !l.length;
      $("#ecrAnciens ul").innerHTML = l.map(a => `<li><button type="button" data-slug="${a.slug}">${esc(a.titre)}</button></li>`).join("");
    } catch (e) { $("#ecrAnciens").hidden = true; }
  }
  $("#ecrAnciens").addEventListener("click", async e => {
    const b = e.target.closest("button");
    if (!b) return;
    b.disabled = true;
    try {
      const d = new DOMParser().parseFromString(await (await fetch(`../actualites/${b.dataset.slug}/`)).text(), "text/html"), a = d.querySelector("article.article");
      const t = s => (a.querySelector(s)?.textContent || "").trim(), src = a.querySelector(".work-src"), prose = a.querySelector(".prose");
      // les liens de l'article partent de sa page, pas de celle-ci
      prose.querySelectorAll("a[href]").forEach(x => x.setAttribute("href", new URL(x.getAttribute("href"), `${location.origin}/actualites/${b.dataset.slug}/`).href));
      const meta = a.querySelector(".actu-meta"), sources = [...src.childNodes].slice(2).flatMap(n => n.nodeType === 1 ? [{ nom: n.textContent, url: n.href }] : n.data.replace(/^\. Sources\s*:\s*/, "").split(", ").map(x => ({ nom: x.trim(), url: "" })).filter(x => x.nom && x.nom !== ","));
      const contenu = {
        titre: t("h1"), resume: t(".lead"), sujet: meta.firstChild.data.trim(), credit: t("figure figcaption").replace(/^Image\s*:\s*/, ""),
        image: a.querySelector("figure img").getAttribute("src").replace(/^(\.\.\/)+|\?.*$/g, ""), sources, fiches: (a.dataset.fiches || "").split(",").filter(Boolean), blocs: lireBlocs(prose)
      };
      const n = await demander("POST", "", { contenu, importe: { slug: b.dataset.slug, date: meta.querySelector("time").dateTime, auteur: src.querySelector("a").textContent } });
      location.hash = n.id;
    } catch (x) { dire(x.message, true); b.disabled = false; }
  });
  $("#ecrNouveau").addEventListener("click", async e => {
    e.target.disabled = true;
    try { location.hash = (await demander("POST", "", { contenu: {} })).id; } catch (x) { dire(x.message, true); }
    e.target.disabled = false;
  });

  /* --- l'éditeur --- */
  const champs = { titre: $("#ecrTitre"), resume: $("#ecrResume"), sujet: $("#ecrSujet"), credit: $("#ecrCredit") };
  const contenu = () => ({
    ...Object.fromEntries(Object.entries(champs).map(([k, c]) => [k, c.value.replace(/\s*\n\s*/g, " ").trim()])),
    image: art.image,
    sources: [...document.querySelectorAll("#ecrSources li")].map(li => ({ nom: val(li, ".ecr-nom"), url: val(li, ".ecr-url") })).filter(s => s.nom || s.url).map(s => ({ nom: s.nom || s.url.replace(/^https?:\/\/(www\.)?|\/.*$/g, ""), url: s.url })),
    fiches: art.fiches, blocs: lireBlocs(zone)
  });
  const empreinte = () => JSON.stringify([contenu(), $("#ecrAuteur").value]);
  const grandir = c => { c.style.height = "auto"; c.style.height = c.scrollHeight + "px"; };
  const source = (s = { nom: "", url: "" }) => `<li><input class="ecr-nom" maxlength="100" placeholder="Nom : Famitsu, site officiel…" aria-label="Nom de la source" value="${esc(s.nom)}"><input class="ecr-url" type="url" maxlength="600" placeholder="https://… (facultatif)" aria-label="Adresse de la source" value="${esc(s.url)}"><button type="button" data-cmd="oter">Retirer</button></li>`;
  function montrerFiches() { $("#ecrFiches").innerHTML = art.fiches.map(s => `<li>${esc(JEUX.find(o => o.folder_name === s)?.title || s)}<button type="button" data-oter="${esc(s)}">Retirer</button></li>`).join(""); }
  function montrerImage() {
    $("#ecrUne").classList.toggle("vide", !art.image);
    $("#ecrUne img").hidden = !art.image;
    if (art.image) $("#ecrUne img").src = voir(art.image);
    $("#ecrUneBouton").textContent = art.image ? "Changer l'image" : "Choisir l'image principale";
  }
  function montrerEtat() {
    const admin = moi.role === "admin", r = art.etat === "relire";
    $("#ecrEtat").textContent = etatDe(art);
    $("#ecrPublier").textContent = admin ? art.enLigne ? "Publier les modifications" : "Publier" : r ? "Envoyé en relecture" : "Envoyer en relecture";
    $("#ecrPublier").disabled = admin ? art.enLigne && !art.modifie : r || (art.enLigne && !art.modifie);
    $("#ecrRetirer").hidden = !admin || !art.enLigne;
    $("#ecrSupprimer").hidden = !!(art.slug && !art.importe || art.enLigne || art.retire);
    $("#ecrVoir").hidden = !art.enLigne;
    $("#ecrVoir").href = `../actualites/${art.slug}/`;
  }
  const garderEtat = a => { const { contenu: c, ...r } = a; art = { ...art, ...r }; montrerEtat(); };
  function remplir(a) {
    art = { ...a, image: a.contenu.image, fiches: [...a.contenu.fiches] };
    for (const [k, c] of Object.entries(champs)) c.value = a.contenu[k];
    $("#ecrAuteur").value = a.auteur;
    $("#ecrAuteur").readOnly = moi.role !== "admin";
    $("#ecrSources").innerHTML = (a.contenu.sources.length ? a.contenu.sources : [undefined]).map(s => source(s)).join("");
    montrer("#ecrEditeur");
    dessiner(a.contenu.blocs);
    montrerFiches(); montrerImage(); montrerEtat();
    [champs.titre, champs.resume].forEach(grandir);
    garde = empreinte();
    dire("Tout est enregistré.");
    document.title = (a.contenu.titre || "Nouvel article") + " | Écrire";
  }
  const change = () => { if (!art) return; clearTimeout(minuteur); if (empreinte() !== garde) { dire("Modifications en cours…"); minuteur = setTimeout(enregistrer, 1200); } };
  // une seule demande à la fois ; ce qui est tapé pendant l'envoi part juste après
  function enregistrer() {
    clearTimeout(minuteur);
    return enCours ||= (async () => {
      await null; // enCours doit être posé avant d'être effacé, même s'il n'y a rien à envoyer
      try {
        while (art && empreinte() !== garde) {
          const e = empreinte(), id = art.id, a = await demander("PUT", "/" + id, { rev: art.rev, contenu: contenu(), auteur: $("#ecrAuteur").value });
          if (!art || art.id !== id) return true;
          garde = e;
          garderEtat(a);
        }
        dire("Tout est enregistré.");
        return true;
      } catch (x) {
        if (x.d?.conflit) { dire("Cet article a été modifié ailleurs. Copiez ce que vous venez d'écrire, puis rechargez la page.", true); return false; }
        dire("Pas encore enregistré. " + x.message, true);
        if (x.statut !== 401) minuteur = setTimeout(enregistrer, 8000);
        return false;
      } finally { enCours = null; }
    })();
  }
  const perdu = () => art && empreinte() !== garde;
  addEventListener("beforeunload", e => { if (perdu()) { enregistrer(); e.preventDefault(); } });
  document.addEventListener("visibilitychange", () => { if (document.hidden && perdu()) enregistrer(); });
  $("#ecrEditeur").addEventListener("input", e => { if (e.target === champs.titre || e.target === champs.resume) grandir(e.target); if (e.target === zone) finir(); change(); });
  const ajuster = () => { if (!$("#ecrEditeur").hidden) [champs.titre, champs.resume].forEach(grandir); };
  addEventListener("resize", ajuster);
  document.fonts?.ready.then(ajuster);
  champs.titre.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); champs.resume.focus(); } });

  /* la barre : gras, titres, listes… */
  let marque = null;
  const memoriser = () => { const s = getSelection(); if (s.rangeCount && zone.contains(s.anchorNode) && !s.anchorNode.parentElement?.closest("figure")) marque = s.getRangeAt(0).cloneRange(); };
  const reprendre = () => { zone.focus({ preventScroll: true }); if (marque && zone.contains(marque.startContainer)) { const s = getSelection(); s.removeAllRanges(); s.addRange(marque); } else { const r = document.createRange(); r.selectNodeContents(zone); r.collapse(false); const s = getSelection(); s.removeAllRanges(); s.addRange(r); } };
  const dans = nom => { let n = getSelection().anchorNode; while (n && n !== zone) { if (n.nodeName === nom) return n; n = n.parentNode; } return null; };
  document.addEventListener("selectionchange", () => {
    if ($("#ecrEditeur").hidden) return;
    memoriser();
    if (document.activeElement !== zone) return;
    const ici = { gras: document.queryCommandState("bold") && !dans("H2") && !dans("H3"), italique: document.queryCommandState("italic"), h2: dans("H2"), h3: dans("H3"), ul: dans("UL"), ol: dans("OL"), citation: dans("BLOCKQUOTE"), lien: dans("A") };
    document.querySelectorAll("#ecrBarre [data-f]").forEach(b => { if (b.dataset.f in ici) b.setAttribute("aria-pressed", String(!!ici[b.dataset.f])); });
  });
  const faire = (c, v) => document.execCommand(c, false, v);
  // un bloc (image, vidéo, code) se pose après le paragraphe où se trouve le curseur
  function poserBloc(b) {
    let n = marque && zone.contains(marque.startContainer) ? marque.startContainer : zone.lastElementChild;
    while (n && n.parentNode !== zone) n = n.parentNode;
    const d = document.createElement("template");
    d.innerHTML = dessinerBloc(b);
    const f = d.content.firstChild;
    if (n) n.after(f); else zone.append(f);
    if (n && n.tagName === "P" && !n.textContent.trim()) n.remove();
    if (!f.nextElementSibling || f.nextElementSibling.tagName === "FIGURE") f.insertAdjacentHTML("afterend", "<p><br></p>");
    const r = document.createRange(); r.setStart(f.nextElementSibling, 0); marque = r;
    finir(); change();
    return f;
  }
  const boiteLien = $("#ecrLien"), champLien = boiteLien.querySelector("input");
  let suiteLien = null;
  const demanderAdresse = (titre, aide, valeur, suite) => { $("#ecrLienTitre").textContent = titre; $("#ecrLienAide").textContent = aide; champLien.value = valeur; suiteLien = suite; boiteLien.returnValue = ""; boiteLien.showModal(); champLien.select(); };
  boiteLien.addEventListener("close", () => { if (boiteLien.returnValue === "ok") suiteLien(champLien.value.trim()); });
  const COMMANDES = {
    gras: () => faire("bold"), italique: () => faire("italic"),
    h2: () => faire("formatBlock", dans("H2") ? "p" : "h2"), h3: () => faire("formatBlock", dans("H3") ? "p" : "h3"),
    ul: () => faire("insertUnorderedList"), ol: () => faire("insertOrderedList"),
    citation: () => dans("BLOCKQUOTE") ? faire("outdent") : faire("formatBlock", "blockquote"),
    annuler: () => faire("undo"), retablir: () => faire("redo"),
    lien: () => {
      const a = dans("A");
      if (a) { const r = document.createRange(); r.selectNodeContents(a); getSelection().removeAllRanges(); getSelection().addRange(r); memoriser(); }
      if (getSelection().isCollapsed) return dire("Sélectionnez d'abord les mots qui porteront le lien.", true);
      demanderAdresse("Mettre un lien", "Collez l'adresse. Laissez vide pour enlever le lien.", a ? a.getAttribute("href") : "", u => {
        reprendre();
        if (!u) faire("unlink");
        else if (/^(https?:\/\/[^\s"'<>]+|\/(?!\/)[^\s"'<>]*)$/i.test(u)) faire("createLink", u);
        else return dire("Cette adresse n'est pas valable : elle doit commencer par https://", true);
        change();
      });
    },
    image: () => { cible = poserImage; $("#ecrFichier").click(); },
    video: () => demanderAdresse("Ajouter une vidéo YouTube", "Collez l'adresse de la vidéo.", "", u => {
      const m = u.match(/(?:youtu\.be\/|[?&]v=|\/(?:shorts|live|embed)\/)([\w-]{11})(?![\w-])/);
      if (m) poserBloc({ t: "video", yt: m[1], titre: "" }).querySelector("input").focus(); else if (u) dire("Ce lien ne mène pas à une vidéo YouTube.", true);
    }),
    code: () => poserBloc({ t: "code", avant: "", code: "", apres: "" }).querySelector("input").focus()
  };
  $("#ecrBarre").addEventListener("pointerdown", e => { if (e.target.closest("button")) e.preventDefault(); }); // le curseur reste dans le texte
  $("#ecrBarre").addEventListener("click", e => { const b = e.target.closest("[data-f]"); if (!b) return; if (document.activeElement !== zone) reprendre(); COMMANDES[b.dataset.f](); finir(); change(); });
  zone.addEventListener("keydown", e => {
    if (e.target !== zone) { e.stopPropagation(); return; }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); COMMANDES.lien(); }
  });
  zone.addEventListener("click", e => {
    if (e.target.closest("a")) e.preventDefault();
    const b = e.target.closest("[data-cmd]"), f = b && b.closest("figure");
    if (!f) return;
    const voisin = s => { let n = f[s]; while (n && n.tagName === "P" && !n.textContent.trim()) n = n[s]; return n; };
    if (b.dataset.cmd === "retirer") f.remove();
    else if (b.dataset.cmd === "moitie") { if (f.dataset.moitie) delete f.dataset.moitie; else f.dataset.moitie = "1"; b.setAttribute("aria-pressed", String(!!f.dataset.moitie)); }
    else if (b.dataset.cmd === "haut") voisin("previousElementSibling")?.before(f);
    else voisin("nextElementSibling")?.after(f);
    if (b.dataset.cmd !== "retirer") { f.scrollIntoView({ block: "nearest" }); b.focus({ preventScroll: true }); }
    finir(); change();
  });

  /* les images : réduites ici avant l'envoi */
  let cible = null;
  async function alleger(f) {
    const im = await createImageBitmap(f).catch(() => { throw new Error("Cette image ne peut pas être lue. Essayez en JPEG, PNG ou WebP."); });
    const k = Math.min(1, 1600 / im.width), c = document.createElement("canvas");
    c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
    const x = c.getContext("2d"); x.fillStyle = "#000"; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height);
    for (const q of [.84, .7, .5]) for (const t of ["image/webp", "image/jpeg"]) {
      const b = await new Promise(r => c.toBlob(r, t, q));
      if (b && b.type === t && b.size < 1000000) return b;
    }
    throw new Error("Cette image est trop grande.");
  }
  async function envoyer(fichiers, suite) {
    const id = art.id, l = [...fichiers].filter(f => f.type.startsWith("image/"));
    for (const [k, f] of l.entries()) {
      dire(l.length > 1 ? `Envoi de l'image ${k + 1} sur ${l.length}…` : "Envoi de l'image…");
      try { const { src } = await demander("POST", `/${id}/image`, await alleger(f)); if (!art || art.id !== id) return; suite(src); }
      catch (x) { dire(x.message, true); return; }
    }
    if (l.length) change();
  }
  const poserImage = src => poserBloc({ t: "image", src, alt: "", legende: "" });
  const poserUne = src => { art.image = src; montrerImage(); change(); };
  $("#ecrFichier").addEventListener("change", e => { envoyer(e.target.files, cible).then(() => { e.target.value = ""; }); });
  $("#ecrUneBouton").addEventListener("click", () => { cible = poserUne; $("#ecrFichier").click(); });
  zone.addEventListener("paste", e => {
    if (e.target.closest("figure")) return;
    e.preventDefault(); memoriser();
    const html = e.clipboardData.getData("text/html"), brut = e.clipboardData.getData("text/plain");
    if (e.clipboardData.files.length && !brut) return void envoyer(e.clipboardData.files, poserImage);
    if (!html) return void brut.split(/\r?\n/).filter((l, k, t) => l.trim() || t.length === 1).forEach((l, k) => { if (k) faire("insertParagraph"); faire("insertText", l); });
    const blocs = lireBlocs(new DOMParser().parseFromString(html, "text/html").body, false);
    faire("insertHTML", blocs.length === 1 && blocs[0].t === "p" ? rendre(blocs[0].c) : blocs.filter(b => b.c || b.l).map(dessinerBloc).join(""));
    finir(); change();
  });
  zone.addEventListener("dragover", e => { if (e.dataTransfer.types.includes("Files")) e.preventDefault(); });
  zone.addEventListener("drop", e => { e.preventDefault(); if (e.dataTransfer.files.length) envoyer(e.dataTransfer.files, poserImage); });

  /* sources et jeux */
  $("#ecrSource").addEventListener("click", () => { $("#ecrSources").insertAdjacentHTML("beforeend", source()); $("#ecrSources li:last-child input").focus(); });
  $("#ecrSources").addEventListener("click", e => { if (e.target.closest("[data-cmd]")) { e.target.closest("li").remove(); change(); } });
  const champJeu = $("#ecrJeu"), jeux = $("#ecrJeux");
  champJeu.addEventListener("input", () => {
    const q = plier(champJeu.value).trim().split(/\s+/).filter(Boolean);
    jeux.innerHTML = q.length ? JEUX.filter(o => !art.fiches.includes(o.folder_name) && q.every(m => plier(o.title).includes(m))).slice(0, 6).map(o => `<li><button type="button" data-slug="${esc(o.folder_name)}">${esc(o.title)}</button></li>`).join("") || "<li>Aucun jeu trouvé.</li>" : "";
  });
  jeux.addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; if (art.fiches.length < 12) art.fiches.push(b.dataset.slug); champJeu.value = jeux.innerHTML = ""; champJeu.focus(); montrerFiches(); change(); });
  $("#ecrFiches").addEventListener("click", e => { const b = e.target.closest("[data-oter]"); if (!b) return; art.fiches = art.fiches.filter(s => s !== b.dataset.oter); montrerFiches(); change(); });

  /* publier, retirer, supprimer */
  const NOMS = { titre: ["le titre", champs.titre], resume: ["le résumé", champs.resume], image: ["l'image principale", $("#ecrUneBouton")], credit: ["le crédit de l'image", champs.credit], texte: ["le texte", zone], sujet: ["le sujet", champs.sujet], source: ["une source", null] };
  async function agir(action, question, apres) {
    if (!(await enregistrer())) return;
    const manque = ["publier", "relire"].includes(action) ? art.manque : [];
    if (manque.length) { dire("Il manque encore : " + manque.map(k => NOMS[k][0]).join(", ") + ".", true); (NOMS[manque[0]][1] || $("#ecrSources input")).focus(); return; }
    if (question && !confirm(question)) return;
    try { garderEtat(await demander("POST", `/${art.id}/${action}`, { rev: art.rev })); dire(apres); } catch (x) { dire(x.message, true); }
  }
  $("#ecrPublier").addEventListener("click", () => moi.role === "admin"
    ? agir("publier", "Publier cet article sur le site ?", "C'est validé. L'article sera en ligne dans l'heure.")
    : agir("relire", "", "C'est envoyé. L'article sera publié après relecture."));
  $("#ecrRetirer").addEventListener("click", () => agir("retirer", "Retirer cet article du site ? Le texte reste ici.", "C'est noté. L'article disparaîtra du site dans l'heure."));
  $("#ecrSupprimer").addEventListener("click", async () => {
    if (!confirm("Supprimer cet article et ses images ? C'est définitif.")) return;
    clearTimeout(minuteur); await enCours;
    try { await demander("DELETE", "/" + art.id); art = null; location.hash = ""; } catch (x) { dire(x.message, true); }
  });

  /* --- où on est : la liste, ou #identifiant --- */
  async function aller() {
    const tour = ++ouvert, id = location.hash.slice(1);
    if (art && art.id === id) return;
    if (art) { if (!(await enregistrer()) && !confirm("Les derniers changements ne sont pas enregistrés. Quitter quand même ?")) { history.replaceState(null, "", "#" + art.id); return; } art = null; clearTimeout(minuteur); marque = null; }
    if (tour !== ouvert) return;
    dire("");
    try {
      if (!/^[a-z0-9]{12}$/.test(id)) { await lister(); return; }
      if (!moi) moi = await demander("GET");
      const a = await demander("GET", "/" + id);
      if (tour === ouvert) { remplir(a); scrollTo({ top: 0, behavior: "instant" }); }
    } catch (x) {
      if (x.statut === 404 && moi) { history.replaceState(null, "", location.pathname); await lister(); dire(x.message, true); }
      else await entree(x);
    }
  }
  const CONNEXION = { refus: "Connexion annulée.", erreur: "La connexion n'a pas marché. Réessayez dans un moment.", attendre: "Trop d'essais. Attendez une minute, puis réessayez." };
  async function entree(x) {
    const c = await fetch("/api/compte", { credentials: "same-origin", cache: "no-store" }).then(r => r.json()).catch(() => null);
    montrer("#ecrEntree");
    $("#ecrConnexion").hidden = !c || c.connecte;
    $("#ecrAttente").hidden = !c?.connecte || x.statut !== 403;
    $("#ecrMoi").textContent = c?.id || "";
    if (!c || (c.connecte && x.statut !== 403)) dire(x.message, true);
  }
  $("#ecrCopier").addEventListener("click", async e => { try { await navigator.clipboard.writeText($("#ecrMoi").textContent); e.target.textContent = "Copié"; } catch (x) { getSelection().selectAllChildren($("#ecrMoi")); } });
  const mot = new URLSearchParams(location.search).get("connexion");
  if (mot) history.replaceState(null, "", location.pathname + location.hash);
  addEventListener("hashchange", aller);
  aller().then(() => { if (CONNEXION[mot]) dire(CONNEXION[mot], true); });
})();
