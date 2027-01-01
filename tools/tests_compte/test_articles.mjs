// Les articles écrits depuis le site : droits et contenu (Worker), page /ecrire/ dans Chrome, puis robot sur une copie du site.
//   node tools/tests_compte/test_articles.mjs [--sans-chrome] [--sans-robot] [--captures dossier]
// Code de sortie : 0 = tout passe, 1 = au moins un échec, 2 = Chrome introuvable. Le robot demande Python et Pillow.
import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { demarrerSession } from "../tests_patcher/test_navigateur.mjs";
import { demarrer } from "./serveur.mjs";

const T = await demarrer(), dormir = ms => new Promise(r => setTimeout(r, ms));
const ADMIN = "100000000000000001", REDAC = "100000000000000002", RACINE = path.resolve("."), option = n => process.argv.includes(n);
let n = 0, echecs = 0, S = null, copie = "";
const dire = (ok, nom, info = "") => { n++; if (!ok) echecs++; console.log(`${ok ? "OK" : "ÉCHEC"} ${nom}${ok ? "" : " : " + JSON.stringify(info)}`); };
const valeur = (r, nom) => (r.headers.getSetCookie().find(c => c.startsWith(nom + "=")) || "").split(";")[0];
async function entrer(id, vers = "") {
  const d = await fetch(T.site + "/api/compte/connexion" + vers, { redirect: "manual" }), q = new URLSearchParams(d.headers.get("location").split("?")[1]);
  const r = await fetch(`${T.site}/api/compte/retour?code=${T.discord.accepter(q, id)}&state=${q.get("state")}`, { redirect: "manual", headers: { Cookie: valeur(d, "__Host-grimoire_etat") } });
  return { cookie: valeur(r, "__Host-grimoire_session"), ou: r.headers.get("location") };
}
const appel = async (cookie, methode, chemin = "", corps, h = {}) => {
  const r = await fetch(T.site + "/api/compte/articles" + chemin, { method: methode, headers: { Cookie: cookie, ...(methode === "GET" ? {} : { Origin: T.site }), ...(corps ? { "Content-Type": corps instanceof Uint8Array ? "image/webp" : "application/json" } : {}), ...h }, body: corps && (corps instanceof Uint8Array ? corps : JSON.stringify(corps)) });
  const b = Buffer.from(await r.arrayBuffer());
  let d = {};
  try { d = JSON.parse(b); } catch (e) {}
  return { s: r.status, d, b, h: r.headers };
};
const WEBP = new Uint8Array(fs.readFileSync("www/images/actualites/smt-35-ans/logo-35-ans-800.webp"));
const complet = (x = {}) => ({ titre: "Un essai d'article", resume: "Le résumé.", sujet: "Persona 6", image: "images/heroes/persona-6-fr.webp", credit: "ATLUS / SEGA", sources: [{ nom: "Famitsu", url: "https://www.famitsu.com/" }], fiches: ["persona-6-fr"], blocs: [{ t: "p", c: [{ x: "Bonjour." }] }], ...x });

try {
  const admin = (await entrer(ADMIN)).cookie, l = await entrer(REDAC, "?vers=ecrire"), redac = l.cookie;
  dire(l.ou === T.site + "/ecrire/?connexion=ok" && (await entrer(REDAC, "?vers=https://pirate.example")).ou === T.site + "/ma-collection/?connexion=ok", "retour sur la page d'origine, jamais sur un autre site", l.ou);

  // --- les droits ---
  dire((await appel("", "GET")).s === 401, "sans session : rien");
  dire((await appel(redac, "GET")).s === 403 && (await appel(redac, "POST", "", { contenu: {} })).s === 403, "compte sans rôle : ni lire ni écrire");
  dire((await appel(redac, "PUT", "/equipe", { id: REDAC, role: "redacteur", nom: "x" })).s === 403, "personne ne se nomme soi-même");
  dire((await appel(admin, "PUT", "/equipe", { id: REDAC, role: "redacteur", nom: "Makoto" }, { Origin: "https://pirate.example" })).s === 403, "depuis un autre site : refusé");
  dire((await appel(admin, "PUT", "/equipe", { id: REDAC, role: "redacteur", nom: "Makoto" })).d.equipe?.[REDAC]?.nom === "Makoto", "l'administration nomme un rédacteur");
  const A = (await appel(admin, "POST", "", { contenu: complet({ titre: "À l'administration" }) })).d;
  let R = (await appel(redac, "POST", "", { contenu: complet() })).d;
  const liste = (await appel(redac, "GET")).d;
  dire(liste.articles.length === 1 && liste.articles[0].id === R.id && !liste.equipe && R.auteur === "Makoto Yuki", "un rédacteur ne voit que ses articles", liste);
  const ailleurs = await Promise.all([["GET", ""], ["PUT", "", { rev: A.rev, contenu: complet() }], ["DELETE", ""], ["POST", "/relire", { rev: A.rev }], ["POST", "/image", WEBP]].map(([m, c, b]) => appel(redac, m, `/${A.id}${c}`, b)));
  dire(ailleurs.every(r => r.s === 404), "l'article de quelqu'un d'autre : introuvable", ailleurs.map(r => r.s));
  dire((await appel(redac, "POST", `/${R.id}/publier`, { rev: R.rev })).s === 403, "un rédacteur ne publie pas");
  dire((await appel(redac, "POST", "", { contenu: complet(), importe: { slug: "shin-megami-tensei-35-ans", date: "2026-12-31" } })).s === 403, "un rédacteur ne reprend pas un article du site");
  dire((await appel(redac, "PUT", `/${R.id}`, { rev: R.rev, contenu: complet(), auteur: "chenetulipe" })).d.auteur === "Makoto Yuki", "un rédacteur ne signe pas à la place d'un autre");
  R = (await appel(redac, "GET", `/${R.id}`)).d;

  // --- le contenu ---
  const sale = complet({
    titre: "Titre\nbrouillon: oui\u2028<script>", image: "images/../../secret.webp", fiches: ["persona-6-fr", "../x", 4], sources: [{ nom: "a|b\nc", url: "javascript:alert(1)" }, { nom: "" }],
    blocs: [{ t: "html", c: "<script>" }, { t: "p", c: [{ x: "a", l: "javascript:alert(1)" }, { x: "b", l: "//pirate.example" }, { x: "c", l: "https://u:p@pirate.example" }, { x: "d", l: "/jeux/persona-6-fr/" }, { x: "e", l: 'https://a.fr/"onclick' }] },
      { t: "image", src: "https://pirate.example/x.webp" }, { t: "image", src: "images/../x.webp" }, { t: "video", yt: '"><script>' }, { t: "p", c: "texte" }, null],
  });
  const propre = (await appel(redac, "PUT", `/${R.id}`, { rev: R.rev, contenu: sale })).d;
  dire(propre.contenu.titre === "Titre brouillon: oui <script>" && !propre.contenu.image && JSON.stringify(propre.contenu.fiches) === '["persona-6-fr"]' && JSON.stringify(propre.contenu.sources) === '[{"nom":"a/b c","url":""}]', "titre, image, sources : nettoyés", propre.contenu);
  dire(JSON.stringify(propre.contenu.blocs) === JSON.stringify([{ t: "p", c: [{ x: "a" }, { x: "b" }, { x: "c" }, { x: "d", l: "/jeux/persona-6-fr/" }, { x: "e" }] }]), "blocs : ni HTML, ni lien piégé, ni image d'ailleurs", propre.contenu.blocs);
  const vieux = await appel(redac, "PUT", `/${R.id}`, { rev: R.rev, contenu: complet() });
  dire(vieux.s === 409 && vieux.d.conflit, "version dépassée : rien n'est écrasé");
  dire((await appel(redac, "POST", `/${R.id}/image`, new TextEncoder().encode("<svg onload=alert(1)>"))).s === 400 && (await appel(redac, "POST", `/${R.id}/image`, new Uint8Array(1100000))).s === 400, "fausse image ou image trop lourde : refusées");
  const im = (await appel(redac, "POST", `/${R.id}/image`, WEBP)).d, vue = await appel(redac, "GET", `/${R.id}/image/0`);
  dire(im.src === "envoi:0" && vue.b.equals(Buffer.from(WEBP)) && vue.h.get("x-content-type-options") === "nosniff", "image gardée et relue à l'identique");

  // --- relecture et publication ---
  dire((await appel(redac, "POST", `/${R.id}/relire`, { rev: propre.rev })).d.manque?.includes("image"), "article incomplet : pas de relecture");
  R = (await appel(redac, "PUT", `/${R.id}`, { rev: propre.rev, contenu: complet({ image: "envoi:0" }) })).d;
  R = (await appel(redac, "POST", `/${R.id}/relire`, { rev: R.rev })).d;
  dire(R.etat === "relire" && !(await appel("", "GET", "/publies")).d.articles.length && (await appel("", "GET", `/publies/${R.id}/0`)).s === 404, "en relecture : toujours privé, image comprise");
  const lu = R.rev;
  R = (await appel(redac, "PUT", `/${R.id}`, { rev: R.rev, contenu: complet({ image: "envoi:0", resume: "Changé après l'envoi." }) })).d;
  dire(R.etat === "brouillon" && (await appel(admin, "POST", `/${R.id}/publier`, { rev: lu })).s === 409, "changé après l'envoi : on ne publie que ce qui a été lu");
  R = (await appel(admin, "POST", `/${R.id}/publier`, { rev: R.rev })).d;
  dire(R.slug === "un-essai-d-article" && R.enLigne && !R.modifie, "publication par l'administration", R);
  R = (await appel(redac, "PUT", `/${R.id}`, { rev: R.rev, contenu: complet({ image: "envoi:0", titre: "Autre titre" }) })).d;
  const pub = (await appel("", "GET", "/publies")).d;
  dire(R.modifie && pub.articles.length === 1 && pub.articles[0].contenu.titre === "Un essai d'article" && !JSON.stringify(pub).includes(REDAC) && (await appel("", "GET", `/publies/${R.id}/0`)).s === 200, "modifié ensuite : le site garde la version validée, sans identifiant Discord", pub);
  dire((await appel(redac, "DELETE", `/${R.id}`)).s === 400, "un article publié ne se supprime pas");

  // --- la page, dans Chrome ---
  if (!option("--sans-chrome")) {
    try { S = await demarrerSession({ racine: "www" }); }
    catch (e) { console.log(e.code === "CHROME" ? "Chrome introuvable (définir la variable CHROME)." : "Banc : " + e.message); process.exit(2); }
    const js = e => S.eval(e), dossier = process.argv[process.argv.indexOf("--captures") + 1], clic = s => js(`(document.querySelector('${s}').click(), 1)`);
    const attendre = async (c, quoi) => { for (let t = 0; t < 80; t++) { if (await js(`!!(${c})`).catch(() => false)) return true; await dormir(100); } throw new Error("attente : " + quoi + " / " + await js(`document.querySelector("#ecrDit")?.textContent`)); };
    const aller = async (c, pret) => { await S.page.send("Page.navigate", { url: T.site + c }); await dormir(200); await attendre(`document.readyState==="complete" && ${pret}`, c); };
    const photo = async (nom, l, h) => { if (!option("--captures")) return; await S.page.send("Emulation.setDeviceMetricsOverride", { width: l, height: h, deviceScaleFactor: 1, mobile: l < 700 }); await dormir(700); const p = await S.page.send("Page.captureScreenshot", { format: "jpeg", quality: 84 }); fs.writeFileSync(path.join(dossier, nom + ".jpg"), Buffer.from(p.data, "base64")); await S.page.send("Emulation.clearDeviceMetricsOverride"); };
    const ecrit = f => js(`(()=>{const z=document.querySelector("#ecrTexte");z.focus();${f}})()`), enregistre = () => attendre(`document.querySelector("#ecrDit").textContent==="Tout est enregistré."`, "enregistrement");
    await js(`(window.confirm=()=>true,1)`);

    await aller("/ecrire/", `!document.querySelector("#ecrConnexion").hidden`);
    await photo("ecrire-connexion", 1280, 800);
    await clic("#ecrConnexion a"); await attendre(`document.querySelector("[data-id]")`, "faux Discord"); await clic(`[data-id="${ADMIN}"]`);
    await dormir(200); await attendre(`location.pathname==="/ecrire/" && !document.querySelector("#ecrListe").hidden`, "liste");
    dire(await js(`document.querySelectorAll("#ecrArticles li").length`) === 2 && !(await js(`document.querySelector("#ecrEquipe").hidden`)), "connexion : retour sur la page, articles et équipe");
    await attendre(`document.querySelectorAll("#ecrAnciens button").length>=3`, "anciens articles");
    dire(await attendre(`document.querySelector(".nav-ecrire")`, "menu"), "le menu propose d'écrire à l'équipe");

    // reprendre un ancien article ne perd rien
    await clic('#ecrAnciens [data-slug="p5x-persona-4-revival-elizabeth"]');
    await attendre(`!document.querySelector("#ecrEditeur").hidden && document.querySelector("#ecrTitre").value`, "reprise");
    const repris = [...T.env.ARTICLES.tous.get("articles").v].find(([k, a]) => k.startsWith("a:") && a.importe)[1];
    dire(repris.date === "2026-12-23" && repris.contenu.blocs.filter(b => b.t === "image").length === 6 && repris.contenu.blocs.filter(b => b.moitie).length === 2 && ["code", "video", "ul"].every(t => repris.contenu.blocs.some(b => b.t === t)) && repris.contenu.fiches.length > 0 && repris.contenu.sources.length > 0 && repris.contenu.image.startsWith("images/"), "ancien article repris en entier", repris.contenu.blocs.map(b => b.t).join());
    dire(JSON.stringify(repris.contenu.blocs).includes('"/persona-4-revival/"') && !repris.slug.includes("/"), "ses liens restent des liens du site");
    await photo("ecrire-pc", 1280, 1500);
    dire(!(await js(`document.documentElement.scrollWidth > innerWidth`)), "rien ne dépasse");
    await photo("ecrire-tel", 390, 1300);

    await js(`(location.hash="",1)`); await attendre(`!document.querySelector("#ecrListe").hidden`, "retour à la liste"); await photo("ecrire-liste", 1280, 1300);
    await clic("#ecrNouveau"); await attendre(`!document.querySelector("#ecrEditeur").hidden`, "nouvel article");
    await js(`(window.confirm=()=>true,1)`);
    await js(`(()=>{for(const [s,v] of [["#ecrTitre","Écrit dans le navigateur"],["#ecrResume","Un résumé."],["#ecrSujet","Persona 6"],["#ecrCredit","ATLUS"]]){const c=document.querySelector(s);c.value=v;c.dispatchEvent(new Event("input",{bubbles:true}))}})()`);
    await ecrit(`document.execCommand("insertText",false,"Un mot important.");const r=document.createRange(),t=z.querySelector("p").firstChild;r.setStart(t,3);r.setEnd(t,6);getSelection().removeAllRanges();getSelection().addRange(r);`);
    await clic('[data-f="gras"]');
    await ecrit(`getSelection().selectAllChildren(z);getSelection().collapseToEnd();document.execCommand("insertParagraph");document.execCommand("insertText",false,"Une partie")`);
    await clic('[data-f="h2"]');
    await ecrit(`getSelection().selectAllChildren(z);getSelection().collapseToEnd();document.execCommand("insertParagraph");
      const d=new DataTransfer();d.setData("text/html",'<div onclick="alert(1)"><p style="color:red">Collé <b>fort</b> <a href="javascript:alert(1)">piège</a> <a href="https://atlus.com/">Atlus</a></p><script>window.PIRATE=1</scr'+'ipt><img src=x onerror="window.PIRATE=1"><ul><li>un</li><li>deux</li></ul></div>');d.setData("text/plain","x");
      z.dispatchEvent(new ClipboardEvent("paste",{clipboardData:d,bubbles:true,cancelable:true}))`);
    await js(`(async()=>{const c=document.createElement("canvas");c.width=2400;c.height=1200;c.getContext("2d").fillRect(0,0,9,9);const b=await new Promise(r=>c.toBlob(r,"image/png"));for(const s of ["#ecrUneBouton",'[data-f="image"]']){const i=document.querySelector("#ecrFichier");i.click=()=>{};document.querySelector(s).click();const d=new DataTransfer();d.items.add(new File([b],"a.png",{type:"image/png"}));i.files=d.files;i.dispatchEvent(new Event("change"));await new Promise(r=>setTimeout(r,1200))}})()`);
    await js(`(()=>{const c=document.querySelector("#ecrSources .ecr-nom");c.value="Site d'Atlus";c.dispatchEvent(new Event("input",{bubbles:true}))})()`);
    await js(`(()=>{const c=document.querySelector("#ecrJeu");c.value="persona 6";c.dispatchEvent(new Event("input",{bubbles:true}));document.querySelector("#ecrJeux button").click()})()`);
    await dormir(1500); await enregistre();
    const id = await js(`location.hash.slice(1)`), ici = () => T.env.ARTICLES.tous.get("articles").v.get("a:" + id);
    const b = ici().contenu.blocs, texte = JSON.stringify(b);
    dire(JSON.stringify(b[0]) === '{"t":"p","c":[{"x":"Un "},{"x":"mot","b":true},{"x":" important."}]}' && b[1]?.t === "h2", "gras et titre", b);
    dire(texte.includes('"l":"https://atlus.com/"') && /"x":"fort","b":true/.test(texte) && b.some(x => x.t === "ul" && x.l.length === 2) && !/javascript|onerror|PIRATE/.test(texte) && await js(`window.PIRATE===undefined`), "texte collé : mise en forme gardée, pièges retirés", b);
    dire(ici().contenu.image === "envoi:0" && b.some(x => x.t === "image" && x.src === "envoi:1") && await js(`document.querySelector("#ecrUne img").naturalWidth`) === 1600, "images réduites à 1600 px et envoyées", ici().contenu.image);
    dire(ici().contenu.fiches[0] === "persona-6-fr" && ici().contenu.sources[0]?.nom === "Site d'Atlus", "jeu et source");
    await S.page.send("Page.reload"); await dormir(300); await attendre(`document.querySelector("#ecrTexte h2")`, "rechargement");
    await js(`(window.confirm=()=>true,1)`);
    await dormir(1500);
    dire(ici().etat === "brouillon" && JSON.stringify(ici().contenu.blocs) === texte, "rechargé : rien n'a bougé");
    await clic("#ecrPublier"); await attendre(`/validé/.test(document.querySelector("#ecrDit").textContent)`, "publication");
    dire(ici().slug === "ecrit-dans-le-navigateur" && !!ici().enLigne, "publié depuis la page");
    T.panne = true;
    await ecrit(`getSelection().selectAllChildren(z);getSelection().collapseToEnd();document.execCommand("insertText",false," Suite.")`);
    await attendre(`/Pas encore enregistré/.test(document.querySelector("#ecrDit").textContent)`, "panne");
    T.panne = false; await dormir(8500); await enregistre();
    dire(JSON.stringify(ici().contenu).includes("Suite."), "serveur en panne : dit clairement, puis enregistré tout seul");
    const err = S.exceptions.filter(x => !x.includes("/faux-discord"));
    dire(!err.length, "aucune erreur JavaScript", err);
  }

  // --- le robot, sur une copie du site ---
  if (!option("--sans-robot")) {
    copie = fs.mkdtempSync(path.join(os.tmpdir(), "articles-"));
    for (const d of ["www", "tools"]) fs.cpSync(path.join(RACINE, d), path.join(copie, d), { recursive: true, filter: f => !/node_modules|__pycache__|tests_/.test(f) });
    const py = (...a) => new Promise(ok => execFile(process.env.PYTHON || "python", a, { cwd: copie, env: { ...process.env, PYTHONUTF8: "1" } }, (e, o, x) => ok({ code: e ? e.code : 0, o: o + x })));
    const API = T.site + "/api/compte/articles/publies", fichier = s => path.join(copie, s), page = s => fs.readFileSync(fichier(`www/actualites/${s}/index.html`), "utf8");
    // un Worker piraté ne suffit pas : le robot revérifie
    const g = T.env.ARTICLES.tous.get("articles").v, cle = "a:" + R.id, sain = structuredClone(g.get(cle));
    g.get(cle).enLigne.blocs = [{ t: "p", c: [{ x: "<script>alert(1)</script>", l: "javascript:alert(1)" }, { x: "fiche", l: "/jeux/persona-6-fr/" }, { x: "perdu", l: "/nulle-part/" }, { x: "dehors", l: "/../tools/actualites.py" }] }, { t: "h2", c: [{ x: "Partie" }] }, { t: "image", src: "envoi:0", alt: '"><script>', legende: "Légende" }];
    let r = await py("tools/articles_site.py", API);
    dire(r.code === 0 && /un-essai-d-article/.test(r.o), "le robot récupère les articles validés", r.o);
    r = await py("tools/actualites.py");
    const h = page("un-essai-d-article"), corps = h.slice(h.indexOf('<div class="prose">'), h.indexOf("work-src"));
    dire(r.code === 0 && corps.includes("&lt;script&gt;") && !/<script|javascript:|nulle-part|actualites\.py/.test(corps) && corps.includes('<a href="../../jeux/persona-6-fr/">fiche</a>'), "page écrite, pièges neutralisés", corps || r.o);
    dire(fs.existsSync(fichier("www/images/actualites/un-essai-d-article/photo-0.webp")) && h.includes('"headline":"Un essai d\'article"'), "image réencodée, données pour Google");
    for (const t of ["images_partage", "accueil", "finition"]) { r = await py(`tools/${t}.py`); if (r.code) dire(false, t, r.o.slice(-400)); }
    const c = await Promise.all(["actualites", "images_partage", "finition", "fiches", "entete", "accueil"].map(t => py(`tools/${t}.py`, "--check")).concat(py("tools/verifier_liens.py")));
    const plan = fichier("www/sitemap.xml"), entree = "/actualites/un-essai-d-article/</loc>", avant = fs.readFileSync(plan, "utf8");
    fs.writeFileSync(plan, avant.replace("</urlset>", "<url>\n    <loc>https://personalegrimoireducoeur.fr" + entree + "\n  </url>\n</urlset>"));
    dire(c.every(x => !x.code), "tous les contrôles du site passent", c.filter(x => x.code).map(x => x.o.slice(-300)));
    dire(/^0 article/.test((await py("tools/articles_site.py", API)).o), "deuxième passage : rien à faire");
    g.set(cle, sain);
    const a = (await appel(admin, "GET", `/${R.id}`)).d;
    dire((await appel(admin, "POST", `/${R.id}/retirer`, { rev: a.rev })).d.retire === true, "retrait demandé");
    await py("tools/articles_site.py", API); await py("tools/actualites.py"); r = await py("tools/images_partage.py", "--check");
    dire(!fs.existsSync(fichier("www/actualites/un-essai-d-article")) && !r.code && !/un-essai/.test(fs.readFileSync(fichier("www/actualites/index.html"), "utf8")), "retiré du site", r.o);
    r = await py("tools/sitemap.py", "--check");
    // l'article publié par le test du navigateur n'a pas de place dans ce plan : seul celui-ci compte
    dire(!r.o.includes("un-essai-d-article") && fs.readFileSync(plan, "utf8") === avant, "retiré du plan du site, et rien d'autre", r.o);
  }

  await fetch(T.site + "/api/compte", { method: "DELETE", headers: { Cookie: redac, Origin: T.site } });
  const reste = [...T.env.ARTICLES.tous.get("articles").v];
  dire(!JSON.stringify(reste).includes(REDAC) && reste.some(([k]) => k === "a:" + R.id), "compte supprimé : plus d'identifiant, l'article déjà publié reste");
} catch (e) { dire(false, "banc", e.stack || e.message); }
finally {
  S?.nettoyer();
  T.fermer();
  if (copie) fs.rmSync(copie, { recursive: true, force: true });
}
console.log(`Bilan : ${n - echecs} réussis, ${echecs} échecs.`);
process.exit(echecs ? 1 : 0);
