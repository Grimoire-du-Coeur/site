// La connexion avec Discord : sécurité du Worker, puis parcours complet dans un vrai Chrome, contre un faux Discord.
//   node tools/tests_compte/test_compte.mjs [--sans-chrome]
// Code de sortie : 0 = tout passe, 1 = au moins un échec, 2 = Chrome introuvable.
import { demarrerSession } from "../tests_patcher/test_navigateur.mjs";
import { demarrer, PERSONNES } from "./serveur.mjs";

const T = await demarrer(), dormir = ms => new Promise(r => setTimeout(r, ms));
const [YU, MAKOTO] = Object.keys(PERSONNES);
let n = 0, echecs = 0, S = null;
const dire = (ok, nom, info = "") => { n++; if (!ok) echecs++; console.log(`${ok ? "OK" : "ÉCHEC"} ${nom}${ok ? "" : " : " + JSON.stringify(info)}`); };
const appel = (chemin, methode = "GET", h = {}, corps) => fetch(T.site + "/api/compte" + chemin, { method: methode, redirect: "manual", headers: h, body: corps });
const cookies = r => r.headers.getSetCookie();
const valeur = (r, nom) => (cookies(r).find(c => c.startsWith(nom + "=")) || "").split(";")[0];
const ETAT = "__Host-grimoire_etat", SESSION = "__Host-grimoire_session", JSON_H = { "Content-Type": "application/json" };
const compte = id => T.env.COMPTES.tous.get(id);
async function entrer(id) {
  const d = await appel("/connexion"), q = new URLSearchParams(d.headers.get("location").split("?")[1]);
  const r = await appel(`/retour?code=${T.discord.accepter(q, id)}&state=${q.get("state")}`, "GET", { Cookie: valeur(d, ETAT) });
  return { r, d, q, cookie: valeur(r, SESSION) };
}
const plein = { collection: { "persona-5-royal-fr": "fini" }, favoris: ["persona-6-fr"], style: {} };
const garder = (cookie, donnees, rev, h = {}) => appel("", "PUT", { Origin: T.site, Cookie: cookie, ...JSON_H, ...h }, JSON.stringify({ rev, donnees }));

try {
  // --- le Worker ---
  const { r, d, q, cookie } = await entrer(YU);
  dire(q.get("scope") === "identify" && q.get("code_challenge_method") === "S256" && q.get("state").length === 43, "départ : identité seulement, state et PKCE");
  dire(cookies(d).concat(cookies(r)).every(c => /^__Host-/.test(c) && /; Path=\/;/.test(c) && /HttpOnly; Secure; SameSite=(Lax|Strict)$/.test(c)), "cookies fermés au JavaScript et aux autres sites", cookies(r));
  dire(r.headers.get("location") === T.site + "/ma-collection/?connexion=ok" && cookie.length > 80, "retour : session ouverte");
  const brut = JSON.stringify([...compte(YU).v]);
  dire(!/@|acces\d/.test(brut) && !brut.includes(cookie.split(".")[1]) && !T.discord.acces.size, "gardé : ni e-mail, ni jeton Discord, ni jeton de session en clair", brut);
  dire([...T.env.COMPTES.juridictions].join() === "eu", "stockage dans l'Union européenne");
  dire(!("sessions" in await (await appel("", "GET", { Cookie: cookie })).json()), "les sessions ne sortent jamais");

  const faux = await appel("/retour?code=codedetest999&state=" + "a".repeat(43), "GET", { Cookie: `${ETAT}=${"b".repeat(43)}.${"c".repeat(43)}` });
  dire(/connexion=erreur/.test(faux.headers.get("location")) && !valeur(faux, SESSION), "state faux : refusé");
  dire(/connexion=erreur/.test((await appel(`/retour?code=codedetest1&state=${q.get("state")}`)).headers.get("location")), "retour sans cookie : refusé");
  const d2 = await appel("/connexion"), q2 = new URLSearchParams(d2.headers.get("location").split("?")[1]);
  const vole = await appel(`/retour?code=${T.discord.accepter(q, YU)}&state=${q2.get("state")}`, "GET", { Cookie: valeur(d2, ETAT) });
  dire(/connexion=erreur/.test(vole.headers.get("location")), "code d'une autre connexion : refusé (PKCE)");
  dire(!/discord/.test((await appel("/connexion", "GET", { "Sec-Fetch-Site": "cross-site" })).headers.get("location")), "connexion lancée depuis un autre site : ignorée");

  const [id, jeton, sceau] = cookie.split("=")[1].split(".");
  const avantFaux = T.env.COMPTES.tous.size;
  for (const [nom, c] of [["un autre identifiant", [MAKOTO, jeton, sceau]], ["un autre jeton", [id, "a".repeat(43), sceau]], ["une signature inventée", [id, jeton, "a".repeat(43)]]])
    dire((await (await appel("", "GET", { Cookie: `${SESSION}=${c.join(".")}` })).json()).connecte === false, `cookie avec ${nom} : refusé`);
  dire(T.env.COMPTES.tous.size === avantFaux, "un cookie inventé ne crée aucun compte");
  for (const [nom, h] of [["un autre site", { Origin: "https://exemple.org" }], ["une origine absente", {}]])
    for (const [c, m] of [["", "PUT"], ["", "DELETE"], ["/deconnexion", "POST"]])
      dire((await appel(c, m, { Cookie: cookie, ...JSON_H, ...h }, m === "PUT" ? JSON.stringify({ rev: 0, donnees: plein }) : undefined)).status === 403, `${m} depuis ${nom} : refusé`);
  dire((await garder("", plein, 0)).status === 401, "sans session : rien n'est gardé");

  dire((await (await garder(cookie, plein, 0)).json()).rev === 1, "la collection est gardée");
  const conflit = await garder(cookie, plein, 0);
  dire(conflit.status === 409 && (await conflit.json()).donnees.collection["persona-5-royal-fr"] === "fini", "version dépassée : le compte n'est pas écrasé");
  await garder(cookie, { collection: { "persona-6-fr": "plus-tard", "<script>": "fini", "a": "autre", "__proto__x": "fini" }, favoris: ["ok", 4, "<b>"], style: { nom: "x".repeat(90), vue: "?", ordre: ["fini", "zzz"], haut: "<i>", autre: 1 }, autre: "texte libre" }, 1);
  const propre = (await (await appel("", "GET", { Cookie: cookie })).json()).donnees;
  dire(JSON.stringify(propre) === JSON.stringify({ collection: { "persona-6-fr": "plus-tard" }, favoris: ["ok"], style: { nom: "x".repeat(40), ordre: ["fini"], haut: "", vue: "deux" } }), "seules les formes connues passent", propre);
  for (const [nom, x] of [["trop gros", { ...plein, favoris: Array(501).fill("a") }], ["pas une collection", []]]) dire((await garder(cookie, x, 2)).status === 400, `envoi ${nom} : refusé`);
  dire((await garder(cookie, { ...plein, x: "y".repeat(70000) }, 2)).status === 400, "plus de 64 Kio : refusé");
  dire((await garder(cookie, plein, 2, { "Content-Type": "text/plain" })).status === 400, "autre chose que du JSON : refusé");

  const seconde = (await entrer(YU)).cookie, autre = (await entrer(MAKOTO)).cookie;
  dire((await (await appel("", "GET", { Cookie: autre })).json()).donnees === null, "un autre compte ne voit rien du premier");
  await appel("/deconnexion", "POST", { Origin: T.site, Cookie: seconde });
  dire(!(await (await appel("", "GET", { Cookie: seconde })).json()).connecte && (await (await appel("", "GET", { Cookie: cookie })).json()).connecte, "déconnexion : cet appareil seulement");
  for (let k = 0; k < 12; k++) await entrer(MAKOTO);
  dire(Object.keys(compte(MAKOTO).v.get("compte").sessions).length === 10, "dix sessions au plus");
  const vraie = Date.now;
  Date.now = () => vraie() + 91 * 86400000;
  dire(!(await (await appel("", "GET", { Cookie: cookie })).json()).connecte, "session : finie après 90 jours");
  Date.now = vraie;
  dire(Math.abs(compte(YU).alarme - Date.now() - 730 * 86400000) < 60000, "effacement prévu après deux ans sans visite");
  await compte(MAKOTO).compte.alarm();
  dire(!compte(MAKOTO).v.size, "alarme : tout est effacé");
  const fin = await appel("", "DELETE", { Origin: T.site, Cookie: cookie });
  dire((await fin.json()).efface && !compte(YU).v.size && compte(YU).alarme === null, "suppression du compte : plus rien");
  T.env.LIMITE_CONNEXION = { limit: async () => ({ success: false }) };
  dire(/connexion=attendre/.test((await appel("/connexion")).headers.get("location")), "trop d'essais : il faut attendre");
  delete T.env.LIMITE_CONNEXION;

  // --- le site, dans Chrome ---
  if (!process.argv.includes("--sans-chrome")) {
    try { S = await demarrerSession({ racine: "www" }); }
    catch (e) { console.log(e.code === "CHROME" ? "Chrome introuvable (définir la variable CHROME)." : "Banc : " + e.message); process.exit(2); }
    const js = e => S.eval(e);
    const attendre = async (cond, quoi) => { for (let t = 0; t < 80; t++) { if (await js(`!!(${cond})`).catch(() => false)) return true; await dormir(100); } throw new Error("attente : " + quoi); };
    const aller = async chemin => { await S.page.send("Page.navigate", { url: T.site + chemin }); await dormir(150); await attendre(`document.readyState==="complete" && window.maCollection`, chemin); };
    const clic = s => js(`(document.querySelector('${s}').click(), 1)`);
    const choisir = (slug, etat) => js(`(()=>{const s=document.querySelector('[data-coll="${slug}"] select');s.value="${etat}";s.dispatchEvent(new Event("change",{bubbles:true}))})()`);
    const ici = () => js(`JSON.parse(localStorage.getItem("grimoire_collection_v1")||"{}")`);
    const la = id => compte(id)?.v.get("compte")?.donnees;
    const jusqua = async (f, quoi) => { for (let t = 0; t < 60; t++) { if (f()) return true; await dormir(100); } return false; };
    const passer = async id => { await aller("/ma-collection/"); await clic("#compteOuvrir"); await clic("#compteDiscord"); await attendre(`document.querySelector("[data-id]")`, "faux Discord"); await clic(`[data-id="${id}"]`); await dormir(200); await attendre(`location.pathname==="/ma-collection/" && window.maCollection`, "retour"); };
    const P5R = "persona-5-royal-fr", P3R = "persona-3-reload-fr", P4G = "persona-4-golden-fr";

    await aller("/ma-collection/");
    await js(`(localStorage.setItem("grimoire_collection_v1", '{"${P5R}":"fini"}'), localStorage.setItem("grimoire_favorites_v1", '["${P3R}"]'), 1)`);
    const demandes = [];
    S.page.ecouter((m, p) => { if (m === "Network.requestWillBeSent" && p.request.url.includes("/api/compte")) demandes.push(p.request.method); });
    await aller("/ma-collection/"); await choisir(P5R, "cours"); await dormir(1000);
    dire(!demandes.length && await js(`document.querySelector("#compteNom").textContent`) === "Gardée sur cet appareil seulement.", "sans compte : aucune demande au serveur", demandes);
    await passer("non");
    dire(/annulée/.test(await js(`document.querySelector("#compteProbleme").textContent`)) && await js(`location.search`) === "", "refus sur Discord : dit clairement, adresse nettoyée");
    await passer(YU);
    dire(await jusqua(() => la(YU)?.collection[P5R] === "cours" && la(YU).favoris[0] === P3R), "première connexion : la collection et les favoris partent dans le compte", la(YU));
    dire(/Yu Narukami/.test(await js(`document.querySelector("#compteNom").textContent`)) && await js(`document.cookie`) === "", "la page montre le pseudo, le JavaScript ne voit pas le cookie");
    await choisir(P5R, "fini");
    dire(await jusqua(() => la(YU).collection[P5R] === "fini"), "un choix s'enregistre tout seul");
    await aller(`/jeux/${P4G}/`); await choisir(P4G, "plus-tard");
    dire(await jusqua(() => la(YU).collection[P4G] === "plus-tard"), "depuis une fiche aussi");
    await choisir(P4G, "cours"); await aller("/faq.html");
    dire(await jusqua(() => la(YU).collection[P4G] === "cours"), "page quittée aussitôt : le choix part quand même");

    // un autre appareil change le même compte
    const loin = (await entrer(YU)).cookie, c1 = await (await appel("", "GET", { Cookie: loin })).json();
    await garder(loin, { ...c1.donnees, collection: { [P3R]: "fini", [P4G]: "cours" }, style: { ...c1.donnees.style, nom: "Chez Yu" } }, c1.rev);
    await js(`(localStorage.setItem("grimoire_favorites_v1", '["${P3R}","${P5R}"]'), 1)`);
    await aller("/ma-collection/"); await attendre(`document.querySelector("#collTitre").textContent==="Chez Yu"`, "reçu");
    dire(JSON.stringify(Object.entries(await ici()).sort()) === JSON.stringify([[P3R, "fini"], [P4G, "cours"]]) && await jusqua(() => la(YU).favoris.length === 2 && la(YU).collection[P3R]), "deux appareils : chacun garde ses changements", [await ici(), la(YU)]);
    const c2 = await (await appel("", "GET", { Cookie: loin })).json();
    await garder(loin, { ...c2.donnees, collection: { ...c2.donnees.collection, [P5R]: "plus-tard" } }, c2.rev);
    await choisir(P4G, "fini");
    dire(await jusqua(() => la(YU).collection[P4G] === "fini" && la(YU).collection[P5R] === "plus-tard"), "changements au même moment : rien n'est perdu", la(YU));

    T.panne = true;
    await choisir(P3R, "cours"); await dormir(1200);
    dire(/gardés ici/.test(await js(`document.querySelector("#compteProbleme").textContent`)), "panne : la page le dit");
    await clic("#compteOuvrir"); await clic("#compteQuitter"); await dormir(400);
    dire(/pas répondu/.test(await js(`document.querySelector("#compteDit").textContent`)) && (await ici())[P3R] === "cours", "panne : pas de déconnexion, rien n'est perdu");
    T.panne = false;
    await aller("/ma-collection/");
    dire(await jusqua(() => la(YU).collection[P3R] === "cours"), "après la panne : le choix part");

    await clic("#compteOuvrir"); await clic("#compteQuitter"); await attendre(`!document.querySelector("#compteDialogue").open`, "déconnexion");
    dire(!Object.keys(await ici()).length && Object.keys(la(YU).collection).length === 3 && await js(`["grimoire_compte_v1","grimoire_favorites_v1","grimoire_collection_style_v1"].every(k=>!localStorage.getItem(k))`), "déconnexion : l'appareil est vidé, le compte est plein");
    await passer(MAKOTO); await jusqua(() => la(MAKOTO));
    dire(!Object.keys(la(MAKOTO).collection).length, "la personne suivante ne reçoit rien de la première", la(MAKOTO));
    await clic("#compteOuvrir"); await clic("#compteQuitter"); await attendre(`!document.querySelector("#compteDialogue").open`, "déconnexion");
    await passer(YU); await attendre(`document.querySelectorAll("#collection li").length===3`, "retrouvée");
    dire(Object.keys(await ici()).length === 3, "reconnexion : la collection revient");
    compte(YU).v.get("compte").sessions = {};
    await aller("/ma-collection/"); await attendre(`/plus connecté/.test(document.querySelector("#compteProbleme").textContent)`, "session perdue");
    dire(Object.keys(await ici()).length === 3, "session fermée ailleurs : dit clairement, la collection reste ici");
    await passer(YU); await attendre(`maCollection.compte.etat().connecte`, "reconnecté");
    await js(`(window.confirm=()=>true,1)`); await clic("#compteOuvrir"); await clic("#compteEffacer"); await attendre(`!document.querySelector("#compteDialogue").open`, "suppression");
    dire(!compte(YU).v.size && Object.keys(await ici()).length === 3 && !(await js(`maCollection.compte.etat().connecte`)), "compte supprimé : rien là-bas, la collection reste ici");
    for (const l of [320, 1280]) {
      await S.page.send("Emulation.setDeviceMetricsOverride", { width: l, height: 800, deviceScaleFactor: 1, mobile: l < 700 });
      await aller("/ma-collection/"); await clic("#compteOuvrir");
      dire(await js(`document.documentElement.scrollWidth<=${l} && document.querySelector("#compteDialogue").scrollWidth<=document.querySelector("#compteDialogue").clientWidth`), `rien ne dépasse, ${l} px`);
    }
    const err = S.exceptions.filter(x => !x.includes("/faux-discord")); // la fausse page n'est pas le site
    dire(!err.length, "aucune erreur JavaScript", err);
  }
} catch (e) { dire(false, "banc", String(e.stack || e)); }
finally { S?.nettoyer(); T.fermer(); }
console.log(`Bilan : ${n - echecs} réussis, ${echecs} échecs.`);
process.exit(echecs ? 1 : 0);
