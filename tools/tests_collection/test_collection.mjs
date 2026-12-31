// « Ma collection », dans un vrai Chrome (même banc que tools/tests_patcher/test_navigateur.mjs).
//   node tools/tests_collection/test_collection.mjs [--racine <dossier www>]
// Code de sortie : 0 = tout passe, 1 = au moins un échec, 2 = Chrome introuvable.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { demarrerSession } from "../tests_patcher/test_navigateur.mjs";

const i = process.argv.indexOf("--racine");
const racine = i > 0 ? process.argv[i + 1] : path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "www");
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
let S;
try { S = await demarrerSession({ racine }); }
catch (e) { console.log(e.code === "CHROME" ? "Chrome introuvable (définir la variable CHROME)." : "Banc : " + e.message); process.exit(2); }
let echecs = 0, n = 0;
const dire = (ok, nom, info = "") => { n++; if (!ok) echecs++; console.log(`${ok ? "OK" : "ÉCHEC"} ${nom}${ok ? "" : " : " + JSON.stringify(info)}`); };
try {
  const js = (e) => S.eval(e);
  let tour = 0;
  const aller = async (adresse, pret) => {
    const [chemin, ancre] = adresse.split("#");
    await S.page.send("Page.navigate", { url: `${S.base}${chemin}?t=${++tour}${ancre ? "#" + ancre : ""}` });
    for (let t = 0; t < 80; t++) {
      await dormir(100);
      if (await js(`location.search === "?t=${tour}" && document.readyState === "complete" && !!(${pret})`).catch(() => false)) return;
    }
    throw new Error("page non chargée : " + adresse);
  };
  const etats = () => js(`JSON.parse(localStorage.getItem("grimoire_collection_v1") || "{}")`);
  // choisit un état dans le menu d'un titre ("" = retirer), puis rend l'état affiché
  const choisir = (slug, etat, ou = "") => js(`(()=>{const s=document.querySelector('${ou} [data-coll="${slug}"] select');s.focus();s.value="${etat}";s.dispatchEvent(new Event("change",{bubbles:true}));return s.value})()`);
  const P5R = "persona-5-royal-fr", P3R = "persona-3-reload-fr";

  await aller(`/jeux/${P5R}/`, `document.querySelector("[data-coll] select")`);
  dire(await js(`document.querySelector("[data-coll] select").selectedOptions[0].text`) === "Ajouter à ma collection", "fiche : le menu invite à ajouter");
  dire(await choisir(P5R, "fini") === "fini" && (await etats())[P5R] === "fini", "fiche : « Terminé » est gardé", await etats());
  await choisir(P5R, "");
  dire(!(P5R in await etats()), "fiche : « Retirer » l'enlève", await etats());
  await choisir(P5R, "fini");
  await aller("/jeux/persona-6-fr/", `document.querySelector("[data-coll] select")`);
  dire(await js(`[...document.querySelectorAll("[data-coll] option")].map(o => o.value).join()`) === ",plus-tard", "jeu pas encore sorti : seulement « Plus tard »");

  await aller(`/jeux/#${P3R}`, `document.querySelector("#sheet [data-coll] select")`);
  dire(await choisir(P3R, "cours", "#sheet") === "cours" && (await etats())[P3R] === "cours", "fenêtre du catalogue", await etats());

  await aller("/ma-collection/", `document.querySelector("#collListe li")`);
  const compte = (q) => js(`document.querySelectorAll("${q}").length`);
  dire(await js(`document.querySelector("#collTri").innerText.replace(/\\s+/g, " ").trim()`) === "Tout2 En cours1 Terminés1", "page : le tri", await js(`document.querySelector("#collTri").innerText`));
  dire(await compte("[data-rub=cours] .coll-art") === 1 && await compte("[data-rub=fini] .coll-art") === 1, "page : chaque rubrique montre les illustrations");
  await js(`(document.querySelector('[data-tri="fini"]').click(), 1)`);
  dire(await compte("#collection section") === 1 && await compte("#collection li") === 1 && await js(`document.activeElement.dataset.tri`) === "fini", "page : tri « Terminés »");
  await js(`(document.querySelector('[data-tri=""]').click(), 1)`);
  await js(`(document.querySelector("#collPlus").click(), 1)`);
  dire(await js(`document.querySelectorAll("#collListe li").length === megatenData.length`), "page : tout le catalogue");
  await js(`(()=>{const c=document.querySelector("#collCherche");c.value="metaphor refan";c.dispatchEvent(new Event("input"))})()`);
  await choisir("metaphor-refantazio-fr", "plus-tard", "#collListe");
  dire(await compte("#collection li") === 3 && await js(`!!document.activeElement.closest("#collListe")`), "page : recherche puis ajout, le clavier reste dans la liste");
  dire(await js(`[...document.querySelectorAll("#collListe img")].every(i => i.getAttribute("src").startsWith("../covers/"))`), "page : jaquettes du catalogue");
  await choisir(P3R, "fini", "#collection");
  dire((await etats())[P3R] === "fini" && await compte("[data-rub=cours]") === 0 && await js(`document.activeElement.parentElement.dataset.coll`) === P3R, "panneau : le titre change de rubrique, le clavier suit");
  await choisir(P3R, "cours", "#collection");
  dire(!(await js(`(async()=>{const m=[];for(const o of megatenData)for(const p of [false,true]){const u=maCollection.illustration(o.folder_name,p);if(!(await fetch(u,{method:"HEAD"})).ok)m.push(u)}return m})()`)).length, "chaque œuvre a son illustration");

  // lien : copié depuis la fenêtre, ouvert ailleurs sans rien changer, puis enregistré
  const lien = await js(`(async()=>{let l="";Object.defineProperty(navigator,"clipboard",{value:{writeText:async t=>{l=t}},configurable:true});document.querySelector("#collPartage").click();if(!document.querySelector("#collDialogue").open)return "fenêtre fermée";document.querySelector("#collCopier").click();await new Promise(r=>setTimeout(r,50));return l})()`);
  dire(await js(`document.querySelector("#collCopier").textContent`) === "Lien copié", "partage : « Lien copié »");
  const ancre = lien.split("#")[1] || "";
  dire(/^v1(\.[a-z]+(-[0-9a-z]{3})+){3}$/.test(ancre), "lien court", lien);
  const avant = await etats();
  await js(`(localStorage.setItem("grimoire_collection_v1", '{"catherine-full-body-fr":"fini"}'), 1)`);
  await aller("/ma-collection/#" + ancre, `document.querySelector("#collection li")`);
  dire(await js(`document.querySelector("#collTitre").textContent`) === "Une collection partagée" && await compte("#collection li") === 3 && await compte("#collection select") === 0, "lien : la collection reçue s'affiche, sans menu");
  dire(JSON.stringify(await etats()) === '{"catherine-full-body-fr":"fini"}', "lien : la mienne n'est pas touchée", await etats());
  await js(`(window.confirm = () => true, document.querySelector("#collGarder").click(), 1)`);
  const apres = await etats(), tri = (o) => JSON.stringify(Object.entries(o).sort());
  dire(tri(apres) === tri(avant), "lien : « L'enregistrer » remplace", apres);
  dire(await js(`location.hash`) === "", "lien : l'adresse est nettoyée");

  // personnaliser : nom, image du haut, affichage, ordre (flèches, souris, doigt) ; le tout part dans le lien
  await js(`(localStorage.removeItem("grimoire_collection_style_v1"), localStorage.setItem("grimoire_collection_v1", JSON.stringify({ "persona-6-fr": "plus-tard", "${P5R}": "fini", "${P3R}": "fini", "metaphor-refantazio-fr": "fini" })), 1)`);
  await aller("/ma-collection/", `document.querySelector("#collection li")`);
  const titres = (r) => js(`[...document.querySelectorAll('#collOrdre [data-rub="${r}"] [data-titre]')].map(x => x.dataset.titre).join()`);
  const cmd = (ou, c) => js(`(document.querySelector('#collOrdre ${ou} [data-cmd="${c}"]').click(), 1)`);
  const clic = (q) => js(`(document.querySelector('${q}').click(), 1)`);
  const M = "metaphor-refantazio-fr";
  dire(await compte("[data-cmd]") === 0 && await js(`document.querySelector("#collReglages").hidden`), "personnaliser : aucune commande hors de l'écran");
  await clic("#collPerso");
  dire(await compte("#collection li") === 0 && await js(`!document.querySelector("#collReglages").hidden && document.querySelector("#collChoisir").hidden && document.activeElement.id`) === "collFini", "personnaliser : un écran à part");
  await cmd(`[data-titre="${M}"]`, "avant");
  dire(await titres("fini") === [P5R, M, P3R].join() && await js(`document.activeElement.closest("[data-titre]").dataset.titre`) === M, "ordre : flèche, le clavier suit", await titres("fini"));
  await cmd('[data-rub="fini"] .coll-ordre-tete', "monter");
  dire(await js(`[...document.querySelectorAll("#collOrdre [data-rub]")].map(x => x.dataset.rub).join()`) === "cours,fini,plus-tard", "ordre : les rubriques");
  await choisir(M, "cours", "#collOrdre");
  dire(await titres("cours") === M && await js(`document.activeElement.parentElement.dataset.coll`) === M, "ordre : le menu change de rubrique, le clavier suit");
  await choisir(M, "fini", "#collOrdre");
  await S.page.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 1600, deviceScaleFactor: 1, mobile: false });
  await dormir(400); // la page finit de se redimensionner
  const point = (q, bas) => js(`(()=>{const r=document.querySelector('#collOrdre ${q}').getBoundingClientRect();return [Math.round(r.left+12),Math.round(${bas ? "r.bottom-6" : "r.top+6"})]})()`);
  const glisser = async (slug, vers, bas, doigt, avantLacher) => {
    await js(`(document.querySelector("#collOrdre").scrollIntoView({ behavior: "instant" }), 1)`);
    const [x, y] = await js(`(()=>{const r=document.querySelector('#collOrdre [data-titre="${slug}"] .coll-poignee').getBoundingClientRect();return [Math.round(r.left+12),Math.round(r.top+r.height/2)]})()`);
    const [x2, y2] = await point(vers, bas);
    const geste = (t, a, b) => doigt
      ? S.page.send("Input.dispatchTouchEvent", { type: { d: "touchStart", m: "touchMove", f: "touchEnd" }[t], touchPoints: t === "f" ? [] : [{ x: a, y: b }] })
      : S.page.send("Input.dispatchMouseEvent", { type: { d: "mousePressed", m: "mouseMoved", f: "mouseReleased" }[t], x: a, y: b, button: "left", buttons: t === "f" ? 0 : 1, clickCount: 1 });
    await geste("d", x, y);
    for (let k = 1; k <= 5; k++) { await geste("m", Math.round(x + (x2 - x) * k / 5), Math.round(y + (y2 - y) * k / 5)); await dormir(30); }
    if (avantLacher) await avantLacher();
    await geste("f", x2, y2);
    await dormir(80);
  };
  await glisser(P3R, `[data-titre="${P5R}"]`);
  dire(await titres("fini") === [P3R, P5R, M].join(), "glisser à la souris : devant un autre titre", await titres("fini"));
  await glisser(P5R, '[data-rub="cours"] ul', true);
  dire((await etats())[P5R] === "cours", "glisser : dans une rubrique vide", await etats());
  await glisser("persona-6-fr", '[data-rub="cours"] ul', true);
  dire((await etats())["persona-6-fr"] === "plus-tard", "glisser : un jeu pas sorti reste dans « Plus tard »");
  await glisser(M, '[data-rub="cours"] ul', true, false, () => js(`(dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })), 1)`));
  dire((await etats())[M] === "fini" && await titres("fini") === [P3R, M].join(), "glisser : Échap annule", await etats());
  await S.page.send("Emulation.setTouchEmulationEnabled", { enabled: true });
  await glisser(M, `[data-titre="${P3R}"]`, false, true);
  dire(await titres("fini") === [M, P3R].join(), "glisser au doigt, par la poignée", await titres("fini"));
  await S.page.send("Emulation.setTouchEmulationEnabled", { enabled: false });
  await S.page.send("Emulation.clearDeviceMetricsOverride");
  await clic(`[data-haut="${P3R}"]`);
  dire(await compte("#collHaut.illustre #collFond img") === 1 && await js(`document.activeElement.dataset.haut`) === P3R, "personnaliser : l'image du haut change tout de suite");
  await js(`(()=>{const n=document.querySelector("#collNom");n.value="Mes nuits à Inaba <b>";n.dispatchEvent(new Event("input",{bubbles:true}))})()`);
  await clic('[data-vue="une"]'); await clic("#collFini");
  dire(await compte(".coll-scene.seule") === 3 && await js(`document.querySelector("#collReglages").hidden && document.activeElement.id`) === "collPerso", "personnaliser : en grand, puis « Terminer »");
  await clic("#collPerso"); await clic('[data-vue="jaquettes"]'); await clic("#collFiniBas");
  dire(await js(`document.querySelector("#collTitre").textContent`) === "Mes nuits à Inaba <b>" && await compte("#collection .coll-mur") === 3, "personnaliser : nom et jaquettes");
  await clic("#collPartage");
  const beau = await js(`document.querySelector("#collLien").value.split("#")[1]`), style = await js(`localStorage.getItem("grimoire_collection_style_v1")`);
  await js(`(localStorage.clear(), 1)`);
  await aller("/ma-collection/#" + beau, `document.querySelector("#collection li")`);
  dire(await js(`document.querySelector("#collTitre").textContent`) === "Mes nuits à Inaba <b>" && await compte("#collFond img") === 1 && await compte("#collection .coll-mur") === 3 && await compte("[data-cmd]") === 0, "lien : la présentation est reprise, sans commande", beau);
  await clic("#collGarder");
  dire(await js(`localStorage.getItem("grimoire_collection_style_v1")`) === style, "lien : la présentation est enregistrée");
  await clic("#collPerso"); await clic("#collOrigine"); await clic("#collFini");
  dire(await js(`document.querySelector("#collTitre").textContent`) === "Ma collection" && await compte(".coll-scene") === 3 && await compte('[data-rub]:not([data-rub=cours]) .seule') === 0 && await js(`JSON.parse(localStorage.getItem("grimoire_collection_style_v1")).haut`) === "" && await compte("#collFond img") === 1, "personnaliser : présentation d'origine");
  // un lien et des réglages de la v16.71 (titres « en grand ») marchent encore
  const code = ancre.match(/fini-([0-9a-z]{3})/)[1];
  await aller(`/ma-collection/#v1.fini-${code}.g-${code}`, `document.querySelector("#collection li")`);
  dire(await compte("#collection li") === 1 && await compte("#collection section") === 1, "lien de la v16.71 : toujours lu");

  // stockage abîmé, lien inventé : la page tient
  await js(`(localStorage.setItem("grimoire_collection_v1", "[[["), localStorage.setItem("grimoire_collection_style_v1", '{"ordre":[4,"fini","fini"],"grands":"x","haut":[1],"vue":3,"nom":7}'), 1)`);
  await aller("/ma-collection/#v1.fini-<b>-zzzz.autre-abc", `document.querySelector("#collListe li")`);
  dire(await js(`document.querySelector("#collTri").hidden && !document.querySelector("#collection li") && !document.querySelector("#collChoisir").hidden`), "données abîmées et lien inventé : page vide, sans erreur");
  dire(new Set(await js(`(()=>{const c=s=>{let h=0x811c9dc5;for(const x of s)h=Math.imul(h^x.charCodeAt(0),0x01000193)>>>0;return (h%46656).toString(36)};return megatenData.map(o=>c(o.folder_name))})()`)).size === await js(`megatenData.length`), "aucune empreinte en double dans le catalogue");
  const cad = JSON.parse(fs.readFileSync(path.join(racine, "..", "tools", "cadrages.json"), "utf8")); delete cad._note;
  dire(await js(`JSON.stringify(Object.entries(maCollection.cadrages).sort())`) === JSON.stringify(Object.entries(cad).sort()), "cadrages identiques à tools/cadrages.json");
  await js(`(localStorage.clear(), localStorage.setItem("grimoire_collection_v1", JSON.stringify(Object.fromEntries(megatenData.map((o, i) => [o.folder_name, ["cours", "plus-tard", "fini"][i % 3]])))), 1)`);
  for (const largeur of [320, 390, 1280]) {
    await S.page.send("Emulation.setDeviceMetricsOverride", { width: largeur, height: 800, deviceScaleFactor: 1, mobile: largeur < 700 });
    for (const [p, q] of [["/ma-collection/", "#collListe li"], [`/jeux/${P5R}/`, "[data-coll] select"]]) {
      await aller(p, `document.querySelector("${q}")`);
      if (p[1] === "m") await js(`(document.querySelector("#collPerso").click(), 1)`);
      const l = await js(`document.documentElement.scrollWidth`);
      dire(l <= largeur, `rien ne dépasse, ${largeur} px ${p}`, l);
    }
  }
  dire(!S.exceptions.length, "aucune erreur JavaScript", S.exceptions);
} catch (e) { dire(false, "banc", String(e.message || e)); }
finally { S.nettoyer(); }
console.log(`Bilan : ${n - echecs} réussis, ${echecs} échecs.`);
process.exit(echecs ? 1 : 0);
