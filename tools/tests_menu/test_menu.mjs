// Le menu sur téléphone, dans un vrai Chrome (même banc que tools/tests_patcher/test_navigateur.mjs).
// Bug d'origine (v16.58 à v16.59) : après une ouverture, l'icône du bouton devenait invisible.
//
//   node tools/tests_menu/test_menu.mjs [--racine <dossier www>]
//
// Pour chaque page, en 320 et 390 px de large : les trois traits se voient, un clic ouvre le menu et montre une croix,
// un autre clic le ferme et remet les trois traits ; rien ne dépasse à droite.
// « Se voit » = au moins 5 % de la boîte de l'icône est remplie (un tracé fait de lignes sans épaisseur donne 0).
// Code de sortie : 0 = tout passe, 1 = au moins un échec, 2 = Chrome introuvable.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { demarrerSession } from "../tests_patcher/test_navigateur.mjs";

const PAGES = ["/", "/actualites/", "/jeux/persona-5-royal-fr/", "/patcher/", "/en/"];
const i = process.argv.indexOf("--racine");
const racine = i > 0 ? process.argv[i + 1] : path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "www");
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

const ETAT = `(() => {
  const b = document.querySelector("#navToggle"), n = document.querySelector("#siteNav");
  if (!b || !n || document.readyState !== "complete") return null;
  const p = b.querySelector("path"), s = p.ownerSVGElement, r = b.getBoundingClientRect(), pt = s.createSVGPoint();
  let plein = 0;
  for (let x = 0.5; x < 24; x++) for (let y = 0.5; y < 24; y++) { pt.x = x; pt.y = y; if (p.isPointInFill(pt)) plein++; }
  return { trace: p.getAttribute("d"), plein: plein / 576, affiche: getComputedStyle(b).display !== "none",
    ouvert: n.classList.contains("open") && b.getAttribute("aria-expanded") === "true",
    droite: r.right, largeur: innerWidth, page: document.documentElement.scrollWidth };
})()`;

let S;
try {
  S = await demarrerSession({ racine });
} catch (e) {
  console.log(e.code === "CHROME" ? "Chrome introuvable (définir la variable CHROME)." : "Banc : " + e.message);
  process.exit(2);
}
let echecs = 0, n = 0;
try {
  const P = (m, p) => S.page.send(m, p);
  const js = async (expression) => {
    const r = await P("Runtime.evaluate", { expression, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  for (const largeur of [320, 390]) {
    await P("Emulation.setDeviceMetricsOverride", { width: largeur, height: 800, deviceScaleFactor: 1, mobile: true });
    for (const page of PAGES) {
      n++;
      const soucis = [];
      try {
        await P("Page.navigate", { url: `${S.base}${page}?menu=${largeur}` });
        let avant = null;
        for (let t = 0; t < 60 && !avant; t++) {
          await dormir(100);
          avant = await js(`location.search === "?menu=${largeur}" && location.pathname === ${JSON.stringify(page)} ? ${ETAT} : null`).catch(() => null);
        }
        if (!avant) throw new Error("la page ne s'est pas chargée");
        const clic = async () => { await js(`document.querySelector("#navToggle").click()`); await dormir(60); return js(ETAT); };
        const ouvert = await clic(), ferme = await clic();
        if (!avant.affiche) soucis.push("bouton caché");
        if (avant.plein < 0.05) soucis.push("trois traits invisibles au départ");
        if (!ouvert.ouvert) soucis.push("le menu ne s'ouvre pas");
        if (ouvert.plein < 0.05 || ouvert.trace === avant.trace) soucis.push("pas de croix visible");
        if (ferme.ouvert) soucis.push("le menu ne se ferme pas");
        if (ferme.plein < 0.05 || ferme.trace !== avant.trace) soucis.push("les trois traits ne reviennent pas");
        if (avant.page > largeur || avant.droite > largeur) soucis.push(`dépasse à droite (${avant.page} px)`);
      } catch (e) { soucis.push(String(e.message || e)); }
      if (soucis.length) echecs++;
      console.log(`${soucis.length ? "ÉCHEC" : "OK"} ${largeur} px ${page}${soucis.length ? " : " + soucis.join(", ") : ""}`);
    }
  }
} finally {
  S.nettoyer();
}
console.log(`Bilan : ${n - echecs} réussis, ${echecs} échecs.`);
process.exit(echecs ? 1 : 0);
