// Banc des boutons de catégorie de la F.A.Q (site#84, lot 5) : un seul style pour tous les « .faq-side a », et rien qui
// bouge quand la catégorie active change pendant le défilement. Chrome headless (aucune dépendance npm), même banc que
// tools/tests_catalogue/test_catalogue_barres.mjs (serveur HTTP local, Chrome --mute-audio, arrêt par PID).
//
//   node tools/tests_faq/test_faq_boutons.mjs [--racine <dossier www>] [--captures <dossier hors dépôt>]
//        [--prefixe <préfixe des captures, apres_ par défaut>] [--filtre <morceau du nom d'un cas>] [--garder]
//
// Profils : bureau 1440x900 DPR 1 ; mobile 375x812 DPR 3 (tactile émulé) ; tablette 1024x768 DPR 1 (capture seulement).
// Cas (chacun repart d'un chargement neuf de /faq.html, 16 « .faq-side a » attendus, polices chargées) :
//   repos (bureau, mobile) : une seule valeur de font-size, font-weight, des quatre largeurs de bordure, padding-top,
//     padding-bottom, margin-top et hauteur rendue (au 1/100 px) ; une seule couleur parmi les liens sans la classe « on » ;
//     contraste de cette couleur sur le fond >= 4,5 (formule WCAG, couleurs calculées) ; aucun libellé tronqué
//     (scrollWidth <= clientWidth) ; mobile : hauteur >= 40 px et un seul décalage vertical dans la liste ;
//   defilement (bureau, mobile) : largeur, hauteur et décalage de chaque lien dans le « ol » relevés au repos ; puis chaque
//     « .faq .faq-cat » (14) amenée à 36 % de la hauteur de la fenêtre, 700 ms plus tard : exactement un « .on » ; chaque lien
//     à 0,5 px près de ses largeur, hauteur et décalages ; une seule couleur au repos ; le lien actif garde ses propres
//     font-size, font-weight, bordures, paddings verticaux et padding-left relevés au repos (le padding-left n'est pas
//     comparé d'un lien à l'autre : les sous-sections Persona 2 peuvent être en retrait) ; sa couleur diffère de la couleur
//     au repos ; mobile : le lien actif est dans la partie visible de la liste. Au total, 14 liens différents allumés
//     (« Les plus demandées » et le parent « Persona 2: Innocent Sin » ne s'allument jamais : normal) ;
//   saut_mobile (mobile) : clic sur « Persona 1 (PSP) », 1,5 s plus tard le haut de #persona-1 est sous le bas de .faq-side.
// Captures (avec --captures, hors dépôt), faites à part des cas, donc écrites même quand un cas échoue :
//   <préfixe>bureau_haut, bureau_milieu, mobile_haut, mobile_milieu, mobile_barre, tablette_milieu, bureau_focus (.png) ;
//   « milieu » = catégorie persona-2-sauvegardes-progression active ; « focus » = un bouton atteint au clavier ;
//   « mobile_barre » = la rangée des boutons à la jonction entre titres de jeu et sous-sections.
// Dans chaque cas : aucune exception JS non capturée (Runtime.exceptionThrown).
// Code de sortie : 0 = tout passe, 1 = au moins un échec, 2 = Chrome introuvable ou erreur du banc.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { demarrerSession } from "../tests_patcher/test_navigateur.mjs";

const ICI = path.dirname(fileURLToPath(import.meta.url));
const DEPOT = path.resolve(ICI, "..", "..");
const RACINE_DEFAUT = path.resolve(DEPOT, "www");
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const plat = (s, n = 300) => { s = String(s ?? "").replace(/\s+/g, " ").trim(); return s.length > n ? s.slice(0, n) + "…" : s; };
const UA_MOBILE = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
const UA_BUREAU = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const PROFILS = {
  mobile: { largeur: 375, hauteur: 812, dpr: 3, mobile: true },
  bureau: { largeur: 1440, hauteur: 900, dpr: 1, mobile: false },
  tablette: { largeur: 1024, hauteur: 768, dpr: 1, mobile: false },
};
const PAGE = "/faq.html";
const NB_LIENS = 16;
const NB_CATS = 14;
const CAT_MILIEU = "persona-2-sauvegardes-progression";
const BORDURES = ["border-top-width", "border-right-width", "border-bottom-width", "border-left-width"];
const UNIQUES = ["font-size", "font-weight", ...BORDURES, "padding-top", "padding-bottom", "margin-top"];
const PROPRES_ACTIF = ["font-size", "font-weight", ...BORDURES, "padding-top", "padding-bottom", "padding-left"];

function lireArgs(argv) {
  const a = {};
  for (let i = 0; i < argv.length; i++) {
    if (!argv[i].startsWith("--")) continue;
    const k = argv[i].slice(2);
    if (k === "garder") a[k] = true; else a[k] = argv[++i];
  }
  return a;
}
const dansDepot = (p) => { const r = path.relative(DEPOT, path.resolve(p)); return r === "" || (!r.startsWith("..") && !path.isAbsolute(r)); };
const arrondi = (x, n = 2) => (Number.isFinite(x) ? Math.round(x * 10 ** n) / 10 ** n : x);
const distincts = (l) => [...new Set(l)];

// ---------- couleurs (WCAG) ----------
function couleur(s) {
  let m = /^rgba?\(\s*([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)(?:\s*[,/]\s*([\d.]+))?\s*\)$/.exec(s);
  if (m) return [+m[1], +m[2], +m[3], m[4] === undefined ? 1 : +m[4]];
  m = /^color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+))?\)$/.exec(s);
  if (m) return [m[1] * 255, m[2] * 255, m[3] * 255, m[4] === undefined ? 1 : +m[4]];
  throw new Error("couleur calculée illisible : " + s);
}
const melanger = (dessus, dessous) => [0, 1, 2].map((i) => dessus[i] * dessus[3] + dessous[i] * (1 - dessus[3])).concat(1);
const luminance = (c) => {
  const [r, g, b] = c.slice(0, 3).map((v) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
// fonds : couleurs de fond calculées, du lien vers la racine.
function contraste(texte, fonds) {
  const couches = [];
  for (const f of fonds.map(couleur)) { if (f[3] > 0) couches.push(f); if (f[3] >= 1) break; }
  if (!couches.length || couches[couches.length - 1][3] < 1) throw new Error("aucun fond opaque sous le lien : " + fonds.join(" / "));
  const fond = couches.reduceRight((dessous, dessus) => melanger(dessus, dessous), couches.pop());
  const l1 = luminance(melanger(couleur(texte), fond)), l2 = luminance(fond);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

// ---------- scripts de la page ----------
const JS_PRET = `document.querySelectorAll('.faq-side a').length`;
const JS_LIENS = `(()=>{const props=${JSON.stringify(distincts([...UNIQUES, ...PROPRES_ACTIF, "color"]))};
  return [...document.querySelectorAll('.faq-side a')].map(a=>{const ol=a.closest('ol'),o=ol.getBoundingClientRect(),r=a.getBoundingClientRect(),cs=getComputedStyle(a);
    const st={};for(const p of props)st[p]=cs.getPropertyValue(p);
    const fonds=[];for(let e=a;e;e=e.parentElement)fonds.push(getComputedStyle(e).backgroundColor);
    return {href:a.getAttribute('href'),on:a.classList.contains('on'),st,fonds,w:r.width,h:r.height,x:r.left-o.left+ol.scrollLeft,y:r.top-o.top+ol.scrollTop,
      sw:a.scrollWidth,cw:a.clientWidth,gauche:r.left,droite:r.right,olg:Math.max(0,o.left),old:Math.min(document.documentElement.clientWidth,o.right)}})})()`;
const JS_CATS = `[...document.querySelectorAll('.faq .faq-cat')].map(c=>c.id)`;
const jsAmener = (id) => `(()=>{const c=document.getElementById(${JSON.stringify(id)});scrollTo({top:scrollY+c.getBoundingClientRect().top-innerHeight*0.36,behavior:'instant'});return true})()`;
const jsHaut = (id) => `(()=>100*document.getElementById(${JSON.stringify(id)}).getBoundingClientRect().top/innerHeight)()`;
const JS_DEFIL_OL = `document.querySelector('.faq-side ol').scrollLeft`;

async function principal() {
  const a = lireArgs(process.argv.slice(2));
  if (a.captures && dansDepot(a.captures)) { console.log("--captures doit pointer hors du dépôt : " + a.captures); return 2; }
  if (a.captures) { try { fs.mkdirSync(path.resolve(a.captures), { recursive: true }); } catch (e) { console.log("Dossier de captures : " + e.message); return 2; } }
  const prefixe = a.prefixe === undefined ? "apres_" : a.prefixe;
  const racine = a.racine || RACINE_DEFAUT;
  let S;
  try {
    S = await demarrerSession({ racine, garder: a.garder });
  } catch (e) {
    if (e.code === "CHROME") { console.log("Chrome introuvable (définir la variable CHROME)."); return 2; }
    console.log("Banc : " + e.message);
    return 2;
  }
  let echecs = 0, n = 0, erreurBanc = false;
  try {
    const P = (m, p) => S.page.send(m, p);
    let chargee = null;
    S.page.ecouter((m) => { if (m === "Page.loadEventFired" && chargee) chargee(); });
    await P("Fetch.enable", { patterns: [{ urlPattern: "*" }] });
    S.page.ecouter((m, p) => {
      if (m !== "Fetch.requestPaused") return;
      const u = p.request.url;
      const ok = u.startsWith(S.base + "/") || u.startsWith("data:") || u.startsWith("blob:") || u.startsWith("about:");
      (ok ? P("Fetch.continueRequest", { requestId: p.requestId }) : P("Fetch.failRequest", { requestId: p.requestId, errorReason: "BlockedByClient" })).catch(() => {});
    });

    async function profil(nom) {
      const pr = PROFILS[nom];
      await P("Emulation.setDeviceMetricsOverride", { width: pr.largeur, height: pr.hauteur, deviceScaleFactor: pr.dpr, mobile: pr.mobile });
      await P("Emulation.setUserAgentOverride", { userAgent: pr.mobile ? UA_MOBILE : UA_BUREAU });
      await P("Emulation.setTouchEmulationEnabled", pr.mobile ? { enabled: true, maxTouchPoints: 1 } : { enabled: false });
    }
    async function naviguer(url) {
      const p = new Promise((r) => { chargee = r; });
      await P("Page.navigate", { url });
      await Promise.race([p, dormir(15000)]);
      chargee = null;
    }
    async function ouvrir() {
      await naviguer("about:blank");
      await naviguer(S.base + PAGE);
      for (let i = 0; i < 150; i++) {
        try {
          if ((await S.eval(JS_PRET)) >= NB_LIENS) {
            await S.eval(`document.fonts.ready.then(()=>true)`);
            await dormir(400);
            return;
          }
        } catch { /* navigation en cours */ }
        await dormir(100);
      }
      throw Object.assign(new Error(`moins de ${NB_LIENS} « .faq-side a » après 15 s`), { banc: true });
    }
    // Amène une catégorie à 36 % de la fenêtre, puis attend la fin du défilement doux de la liste (mobile).
    async function amener(id) {
      await S.eval(jsAmener(id));
      await dormir(700);
      let avant = await S.eval(JS_DEFIL_OL);
      for (let i = 0; i < 20; i++) {
        await dormir(150);
        const apres = await S.eval(JS_DEFIL_OL);
        if (apres === avant) break;
        avant = apres;
      }
    }

    // ---------- cas ----------
    const CAS = [
      ["repos", ["bureau", "mobile"], async (pf) => {
        const ec = [];
        await ouvrir();
        const l = await S.eval(JS_LIENS);
        if (l.length !== NB_LIENS) ec.push(`${l.length} liens, ${NB_LIENS} attendus`);
        const resume = [];
        for (const p of UNIQUES) {
          const v = distincts(l.map((x) => x.st[p]));
          resume.push(`${p} ${v.join("/")}`);
          if (v.length !== 1) ec.push(`${v.length} valeurs de ${p} : ${v.join(", ")}`);
        }
        const hs = distincts(l.map((x) => arrondi(x.h)));
        resume.push(`hauteur ${hs.join("/")}`);
        if (hs.length !== 1) ec.push(`${hs.length} hauteurs : ${hs.join(", ")} px`);
        const repos = l.filter((x) => !x.on);
        const coul = distincts(repos.map((x) => x.st.color));
        resume.push(`couleur ${coul.join("/")}`);
        if (coul.length !== 1) ec.push(`${coul.length} couleurs au repos : ${coul.join(", ")}`);
        const cs = repos.map((x) => contraste(x.st.color, x.fonds));
        const cmin = Math.min(...cs);
        resume.push(`contraste min ${arrondi(cmin)}`);
        if (!(cmin >= 4.5)) ec.push(`contraste ${arrondi(cmin)} < 4,5`);
        const tronques = l.filter((x) => x.sw > x.cw);
        if (tronques.length) ec.push(`libellé(s) tronqué(s) : ${tronques.map((x) => `${x.href} ${x.sw} > ${x.cw}`).join(", ")}`);
        if (pf === "mobile") {
          const mn = Math.min(...l.map((x) => x.h));
          if (mn < 40) ec.push(`hauteur tactile ${arrondi(mn)} px < 40`);
          const ys = distincts(l.map((x) => arrondi(x.y)));
          resume.push(`décalage vertical ${ys.join("/")}`);
          if (ys.length !== 1) ec.push(`${ys.length} décalages verticaux dans la liste : ${ys.join(", ")} px`);
        }
        return { ec, n: ec.length, detail: `${l.length} liens : ${resume.join(", ")}` };
      }],

      ["defilement", ["bureau", "mobile"], async (pf) => {
        const fautes = new Map(); // type de faute -> exemples distincts
        const noter = (type, ex) => { if (!fautes.has(type)) fautes.set(type, new Set()); fautes.get(type).add(ex); };
        await ouvrir();
        const repos = await S.eval(JS_LIENS);
        const ref = new Map(repos.map((x) => [x.href, x]));
        if (repos.length !== NB_LIENS) noter("nombre de liens", `${repos.length} au lieu de ${NB_LIENS}`);
        if (repos.some((x) => x.on)) noter("lien déjà actif au chargement", repos.filter((x) => x.on).map((x) => x.href).join(" "));
        const cats = await S.eval(JS_CATS);
        if (cats.length !== NB_CATS) noter("nombre de catégories", `${cats.length} au lieu de ${NB_CATS}`);
        const allumes = new Set();
        let pireEcart = 0, hMin = Infinity, hMax = -Infinity;
        for (const id of cats) {
          await amener(id);
          const haut = await S.eval(jsHaut(id));
          hMin = Math.min(hMin, haut); hMax = Math.max(hMax, haut);
          if (Math.abs(haut - 36) > 0.5) noter("catégorie hors de 36 %", `${id} à ${arrondi(haut, 1)} %`);
          const l = await S.eval(JS_LIENS);
          const on = l.filter((x) => x.on);
          if (on.length !== 1) noter("nombre de liens actifs différent de 1", `${id} : ${on.length}`);
          for (const x of l) {
            const r = ref.get(x.href);
            for (const [k, nom] of [["w", "largeur"], ["h", "hauteur"], ["x", "décalage horizontal"], ["y", "décalage vertical"]]) {
              const d = Math.abs(x[k] - r[k]);
              pireEcart = Math.max(pireEcart, d);
              if (d > 0.5) noter(`${nom} qui change`, `${x.href} ${arrondi(r[k])} -> ${arrondi(x[k])} (${id})`);
            }
          }
          const coul = distincts(l.filter((x) => !x.on).map((x) => x.st.color));
          if (coul.length !== 1) noter("plusieurs couleurs au repos", coul.sort().join(" / "));
          for (const x of on) {
            allumes.add(x.href);
            const r = ref.get(x.href);
            for (const p of PROPRES_ACTIF) {
              if (x.st[p] !== r.st[p]) noter(`lien actif : ${p} change`, `${x.href} ${r.st[p]} -> ${x.st[p]}`);
            }
            if (coul.includes(x.st.color)) noter("couleur active identique à une couleur au repos", `${x.href} ${x.st.color}`);
            if (pf === "mobile" && (x.gauche < x.olg - 0.5 || x.droite > x.old + 0.5)) noter("lien actif hors de la partie visible de la liste", `${x.href} [${arrondi(x.gauche)}, ${arrondi(x.droite)}] hors de [${arrondi(x.olg)}, ${arrondi(x.old)}]`);
          }
        }
        if (allumes.size !== NB_CATS) noter("liens allumés", `${allumes.size} différents au lieu de ${NB_CATS} : ${[...allumes].join(" ")}`);
        const ec = [...fautes].map(([type, ex]) => { const l = [...ex]; return `${type} (${l.length}) : ${l.slice(0, 3).join(", ")}`; });
        return { ec, n: ec.length, detail: `${cats.length} catégories, ${allumes.size} liens différents allumés, catégorie à ${arrondi(hMin, 1)}..${arrondi(hMax, 1)} % de la fenêtre, écart max de taille ou de place ${arrondi(pireEcart)} px` };
      }],

      ["saut", ["mobile"], async () => {
        const ec = [];
        await ouvrir();
        const ok = await S.eval(`(()=>{const l=document.querySelector('.faq-side a[href="#persona-1"]');if(!l)return false;l.click();return true})()`);
        if (!ok) return { ec: ["lien #persona-1 introuvable"], n: 1, detail: "" };
        await dormir(1500);
        const m = await S.eval(`(()=>({h:document.getElementById('persona-1').getBoundingClientRect().top,b:document.querySelector('.faq-side').getBoundingClientRect().bottom,y:scrollY,ha:location.hash}))()`);
        if (m.h < m.b - 0.5) ec.push(`haut de #persona-1 (${arrondi(m.h)}) sous la barre .faq-side (bas ${arrondi(m.b)})`);
        return { ec, n: ec.length, detail: `#persona-1 top ${arrondi(m.h)} px, bas de .faq-side ${arrondi(m.b)} px, marge ${arrondi(m.h - m.b)} px, scrollY ${arrondi(m.y)}, ancre ${m.ha}` };
      }],
    ];

    const filtre = a.filtre || null;
    const retenu = (nom, pf) => !filtre || (nom + "_" + pf).includes(filtre);
    if (!CAS.some(([nom, profils]) => profils.some((pf) => retenu(nom, pf)))) { console.log("Aucun cas ne correspond au filtre."); return 2; }
    S.exceptions.splice(0);
    for (const [nom, profils, f] of CAS) {
      for (const pf of profils) {
        if (!retenu(nom, pf)) continue;
        let res;
        try { await profil(pf); res = await f(pf); } catch (e) { if (e.banc) erreurBanc = true; res = { ec: ["erreur du banc : " + plat(e.message, 300)], n: 1, detail: "" }; }
        const ex = S.exceptions.splice(0);
        if (ex.length) { res.ec.push("exception(s) JS non capturée(s) : " + ex.join(" || ")); res.n = (res.n || 0) + ex.length; }
        n++;
        const ko = res.ec.length > 0;
        if (ko) echecs++;
        const nomCas = nom === "saut" ? "saut_mobile" : `${nom}_${pf}`;
        console.log(`${ko ? "FAIL" : "PASS"} ${nomCas} | ${plat(res.detail, 700)}${ko ? ` | ${res.n || res.ec.length} problème(s) : ${plat(res.ec.join(" ; "), 1600)}` : ""}`);
      }
    }

    // ---------- captures (à part des cas : écrites même après un échec) ----------
    if (a.captures) {
      const capturer = async (nom) => {
        const sh = await P("Page.captureScreenshot", { format: "png" });
        const fichier = path.join(path.resolve(a.captures), prefixe + nom + ".png");
        fs.writeFileSync(fichier, Buffer.from(sh.data, "base64"));
        console.log("Capture : " + fichier);
      };
      const milieu = async (nom) => {
        await ouvrir();
        await amener(CAT_MILIEU);
        const actif = await S.eval(`[...document.querySelectorAll('.faq-side a.on')].map(x=>x.getAttribute('href')).join(' ')`);
        await capturer(nom);
        if (actif !== "#" + CAT_MILIEU) throw new Error(`${nom} : lien actif « ${actif} » au lieu de #${CAT_MILIEU}`);
      };
      const haut = async (nom) => { await ouvrir(); await capturer(nom); };
      const barre = async (nom) => {
        await ouvrir();
        await S.eval(`(()=>{const s=document.querySelector('.faq-side'),ol=s.querySelector('ol'),l=ol.querySelectorAll('a');scrollTo({top:scrollY+s.getBoundingClientRect().top-document.querySelector('header.top').getBoundingClientRect().bottom,behavior:'instant'});ol.scrollLeft+=l[2].getBoundingClientRect().left-ol.getBoundingClientRect().left;return true})()`);
        await dormir(700);
        await capturer(nom);
      };
      const focus = async (nom) => {
        await ouvrir();
        await S.eval(`document.getElementById('faqSearch').focus();true`);
        const tab = { key: "Tab", code: "Tab", windowsVirtualKeyCode: 9, nativeVirtualKeyCode: 9 };
        for (let i = 0; i < 4; i++) { await P("Input.dispatchKeyEvent", { type: "rawKeyDown", ...tab }); await P("Input.dispatchKeyEvent", { type: "keyUp", ...tab }); }
        await dormir(500);
        const vu = await S.eval(`(()=>{const e=document.activeElement;return e.matches('.faq-side a:focus-visible')?e.getAttribute('href'):''})()`);
        await capturer(nom);
        if (!vu) throw new Error(`${nom} : aucun bouton avec :focus-visible`);
        console.log("Focus clavier : " + vu);
      };
      for (const [nom, pf, f] of [["bureau_haut", "bureau", haut], ["bureau_milieu", "bureau", milieu], ["mobile_haut", "mobile", haut], ["mobile_milieu", "mobile", milieu], ["mobile_barre", "mobile", barre], ["tablette_milieu", "tablette", milieu], ["bureau_focus", "bureau", focus]]) {
        try { await profil(pf); await f(nom); } catch (e) { erreurBanc = true; console.log("Banc (capture) : " + plat(e.message, 300)); }
        const ex = S.exceptions.splice(0);
        if (ex.length) { echecs++; console.log(`FAIL capture ${nom} | exception(s) JS non capturée(s) : ${plat(ex.join(" || "), 600)}`); }
      }
    }
    console.log(`\nRésultat : ${echecs} échec(s) sur ${n} cas.`);
  } catch (e) {
    console.log("Banc : " + plat(e.stack || e.message, 500));
    return 2;
  } finally {
    S.nettoyer();
  }
  return erreurBanc ? 2 : echecs ? 1 : 0;
}

principal().then((c) => setTimeout(() => process.exit(c), 100));
