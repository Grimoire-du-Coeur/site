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

  // personnaliser : ordre, taille, rubriques, vue, nom, glisser-déposer ; le tout part dans le lien
  await js(`(localStorage.removeItem("grimoire_collection_style_v1"), localStorage.setItem("grimoire_collection_v1", JSON.stringify({ "persona-6-fr": "plus-tard", "${P5R}": "fini", "${P3R}": "fini", "metaphor-refantazio-fr": "fini" })), 1)`);
  await aller("/ma-collection/", `document.querySelector("#collection li")`);
  const titres = (r) => js(`[...document.querySelectorAll('[data-rub="${r}"] [data-titre]')].map(x => x.dataset.titre).join()`);
  const cmd = (ou, c) => js(`(document.querySelector('${ou} [data-cmd="${c}"]').click(), 1)`);
  const M = "metaphor-refantazio-fr";
  dire(await compte("[data-cmd]") === 0, "personnaliser : aucune commande hors du mode");
  await js(`(document.querySelector("#collPerso").click(), 1)`);
  await cmd(`[data-titre="${M}"]`, "avant");
  dire(await titres("fini") === [P5R, M, P3R].join() && await js(`document.activeElement.closest("[data-titre]").dataset.titre`) === M, "personnaliser : flèche, le clavier suit", await titres("fini"));
  await cmd(`[data-titre="${M}"]`, "taille");
  dire(await compte(`[data-titre=${M}].grand`) === 1, "personnaliser : agrandir");
  await cmd('[data-rub="fini"] .coll-rub-tete', "monter");
  dire(await js(`[...document.querySelectorAll("[data-rub]")].map(x => x.dataset.rub).join()`) === "cours,fini,plus-tard", "personnaliser : ordre des rubriques");
  const glisser = (slug, vers) => js(`(()=>{const d=new DataTransfer(),a=document.querySelector('[data-titre="${slug}"]'),b=document.querySelector('${vers}'),r=b.getBoundingClientRect(),o={bubbles:true,cancelable:true,dataTransfer:d,clientX:r.left+4,clientY:r.top+4};a.dispatchEvent(new DragEvent("dragstart",o));b.dispatchEvent(new DragEvent("dragover",o));b.dispatchEvent(new DragEvent("drop",o));(document.querySelector('[data-titre="${slug}"]')).dispatchEvent(new DragEvent("dragend",o));return 1})()`);
  await glisser(P3R, `[data-titre="${P5R}"]`);
  dire(await titres("fini") === [P3R, P5R, M].join(), "glisser : devant un autre titre", await titres("fini"));
  await glisser(P5R, '[data-rub="cours"]');
  dire((await etats())[P5R] === "cours", "glisser : dans une rubrique vide", await etats());
  await glisser("persona-6-fr", '[data-rub="cours"]');
  dire((await etats())["persona-6-fr"] === "plus-tard", "glisser : un jeu pas sorti reste dans « Plus tard »");
  await js(`(()=>{const n=document.querySelector("#collNom");n.value="Mes nuits à Inaba <b>";n.dispatchEvent(new Event("input",{bubbles:true}));document.querySelector('[data-vue="jaquettes"]').click()})()`);
  dire(await js(`document.querySelector("#collTitre").textContent`) === "Mes nuits à Inaba <b>" && await compte("#collection .coll-mur") > 0, "personnaliser : nom et vue en jaquettes");
  await js(`(document.querySelector("#collPerso").click(), document.querySelector("#collPartage").click(), 1)`);
  const beau = await js(`document.querySelector("#collLien").value.split("#")[1]`), style = await js(`localStorage.getItem("grimoire_collection_style_v1")`);
  await js(`(localStorage.clear(), 1)`);
  await aller("/ma-collection/#" + beau, `document.querySelector("#collection li")`);
  dire(await js(`document.querySelector("#collTitre").textContent`) === "Mes nuits à Inaba <b>" && await compte(".grand") === 1 && await compte("#collection .coll-mur") === 3 && await compte("[data-cmd], #collPerso:not([hidden] *)") === 0, "lien : la présentation est reprise, sans commande", beau);
  await js(`(document.querySelector("#collGarder").click(), 1)`);
  dire(await js(`localStorage.getItem("grimoire_collection_style_v1")`) === style, "lien : la présentation est enregistrée");
  await js(`(document.querySelector("#collPerso").click(), document.querySelector("#collOrigine").click(), document.querySelector("#collPerso").click(), 1)`);
  dire(await js(`document.querySelector("#collTitre").textContent`) === "Ma collection" && await compte(".coll-scene") === 3 && await compte(".grand") === 0, "personnaliser : présentation d'origine");

  // stockage abîmé, lien inventé : la page tient
  await js(`(localStorage.setItem("grimoire_collection_v1", "[[["), localStorage.setItem("grimoire_collection_style_v1", '{"ordre":[4,"fini","fini"],"grands":"x","nom":7}'), 1)`);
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
