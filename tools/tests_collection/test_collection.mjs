// « Ma collection », dans un vrai Chrome (même banc que tools/tests_patcher/test_navigateur.mjs).
//   node tools/tests_collection/test_collection.mjs [--racine <dossier www>]
// Code de sortie : 0 = tout passe, 1 = au moins un échec, 2 = Chrome introuvable.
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
  const presse = (slug, etat) => js(`(document.querySelector('[data-coll="${slug}"] [data-etat="${etat}"]').click(), document.querySelector('[data-coll="${slug}"] [data-etat="${etat}"]').getAttribute("aria-pressed"))`);
  const P5R = "persona-5-royal-fr", P3R = "persona-3-reload-fr";

  await aller(`/jeux/${P5R}/`, `document.querySelector("[data-coll] button")`);
  dire(await presse(P5R, "fini") === "true" && (await etats())[P5R] === "fini", "fiche : « Terminé » est gardé", await etats());
  await presse(P5R, "fini");
  dire(!(P5R in await etats()), "fiche : un second clic l'enlève", await etats());
  await presse(P5R, "fini");
  await aller("/jeux/persona-6-fr/", `document.querySelector("[data-coll] button")`);
  dire(await js(`document.querySelectorAll("[data-coll] button").length`) === 1, "jeu pas encore sorti : seulement « Plus tard »");

  await aller(`/jeux/#${P3R}`, `document.querySelector("#sheet [data-coll] button")`);
  dire(await presse(P3R, "cours") === "true" && (await etats())[P3R] === "cours", "fenêtre du catalogue", await etats());

  await aller("/ma-collection/", `document.querySelector("#collListe li")`);
  dire(await js(`[...document.querySelectorAll("#collection h2")].map(h => h.textContent).join()`) === "En cours,Terminés", "page : les deux rangées");
  dire(await js(`document.querySelector("#collPhrase").textContent`) === "1 terminé et 1 en cours.", "page : la phrase", await js(`document.querySelector("#collPhrase").textContent`));
  await js(`(document.querySelector("#collPlus").click(), 1)`);
  dire(await js(`document.querySelectorAll("#collListe li").length === megatenData.length`), "page : tout le catalogue");
  await js(`(()=>{const c=document.querySelector("#collCherche");c.value="metaphor refan";c.dispatchEvent(new Event("input"))})()`);
  await presse("metaphor-refantazio-fr", "plus-tard");
  dire(await js(`document.querySelectorAll("#collection li").length`) === 3, "page : recherche puis ajout");
  dire(await js(`[...document.querySelectorAll("#collection img, #collListe img")].every(i => i.getAttribute("src").startsWith("../covers/"))`), "page : jaquettes");

  // lien : copié, ouvert ailleurs sans rien changer, puis gardé
  const lien = await js(`(async()=>{let l="";Object.defineProperty(navigator,"clipboard",{value:{writeText:async t=>{l=t}},configurable:true});document.querySelector("#collPartage").click();await new Promise(r=>setTimeout(r,50));return l})()`);
  const ancre = lien.split("#")[1] || "";
  dire(/^v1(\.[a-z]+(-[0-9a-z]{3})+){3}$/.test(ancre), "lien court", lien);
  const avant = await etats();
  await js(`(localStorage.setItem("grimoire_collection_v1", '{"catherine-full-body-fr":"fini"}'), 1)`);
  await aller("/ma-collection/#" + ancre, `document.querySelector("#collection li")`);
  dire(await js(`document.querySelector("#collTitre").textContent`) === "Une collection partagée" && await js(`document.querySelectorAll("#collection li").length`) === 3, "lien : la collection reçue s'affiche");
  dire(JSON.stringify(await etats()) === '{"catherine-full-body-fr":"fini"}', "lien : la mienne n'est pas touchée", await etats());
  await js(`(window.confirm = () => true, document.querySelector("#collGarder").click(), 1)`);
  const apres = await etats(), tri = (o) => JSON.stringify(Object.entries(o).sort());
  dire(tri(apres) === tri(avant), "lien : « Garder » remplace", apres);
  dire(await js(`location.hash`) === "", "lien : l'adresse est nettoyée");

  // stockage abîmé, lien inventé : la page tient
  await js(`(localStorage.setItem("grimoire_collection_v1", "[[["), 1)`);
  await aller("/ma-collection/#v1.fini-<b>-zzzz.autre-abc", `document.querySelector("#collListe li")`);
  dire(await js(`!!document.querySelector("#collection .coll-vide")`), "données abîmées et lien inventé : page vide, sans erreur");
  dire(new Set(await js(`(()=>{const c=s=>{let h=0x811c9dc5;for(const x of s)h=Math.imul(h^x.charCodeAt(0),0x01000193)>>>0;return (h%46656).toString(36)};return megatenData.map(o=>c(o.folder_name))})()`)).size === await js(`megatenData.length`), "aucune empreinte en double dans le catalogue");
  for (const largeur of [320, 390, 1280]) {
    await S.page.send("Emulation.setDeviceMetricsOverride", { width: largeur, height: 800, deviceScaleFactor: 1, mobile: largeur < 700 });
    for (const [p, q] of [["/ma-collection/", "#collListe li"], [`/jeux/${P5R}/`, "[data-coll] button"]]) {
      await aller(p, `document.querySelector("${q}")`);
      const l = await js(`document.documentElement.scrollWidth`);
      dire(l <= largeur, `rien ne dépasse, ${largeur} px ${p}`, l);
    }
  }
  dire(!S.exceptions.length, "aucune erreur JavaScript", S.exceptions);
} catch (e) { dire(false, "banc", String(e.message || e)); }
finally { S.nettoyer(); }
console.log(`Bilan : ${n - echecs} réussis, ${echecs} échecs.`);
process.exit(echecs ? 1 : 0);
