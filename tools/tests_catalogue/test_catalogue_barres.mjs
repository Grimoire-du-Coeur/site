// Banc de la page catalogue /jeux/ (site#84, lot 3) : barres collantes sur mobile, espacement des bandeaux de série,
// descriptions de série non tronquées, saut vers une série. Chrome headless (aucune dépendance npm), même banc que
// tools/tests_carrousel/test_mur_fonds.mjs (serveur HTTP local, Chrome --mute-audio, arrêt par PID).
//
//   node tools/tests_catalogue/test_catalogue_barres.mjs [--racine <dossier www>] [--captures <dossier hors dépôt>]
//        [--prefixe <préfixe des captures, apres_ par défaut>] [--filtre <morceau du nom d'un cas>] [--garder]
//
// Profils : mobile 375x812 DPR 3 (tactile émulé) ; bureau 1440x900 DPR 1 ; tablette 1024x768 (saut_serie seulement).
// Cas (chacun repart d'un chargement neuf de /jeux/index.html, 12 .series-banner attendus) :
//   barres_mobile (mobile) : 13 positions vers le bas puis 9 vers le haut, échantillons après 2 images, 60 ms et 450 ms :
//     intersection verticale .tools / .cons-nav <= 0,5 px ; |top(.tools) - top précédent| <= |delta de défilement| + 0,5 ;
//     top(.tools) >= bas de header.top - 0,5 ; pas de classe tools-away ; transform calculé « none » ; puis un défilement
//     tactile synthétisé (Input.synthesizeScrollGesture, bas puis haut) avec un enregistreur par image (requestAnimationFrame) ;
//   ecart_mobile, ecart_bureau : écart h3 - .series-banner identique (1 px) pour toutes les séries, aussi en mode compact
//     (clic sur [data-filter="green"]) ; mobile dans [40,110], bureau dans [96,200] ; image <= bas du bandeau + 1 ;
//   descriptions (mobile, bureau) : chaque .series-banner p:not(.start) entière (hauteur > 0, scrollHeight <= clientHeight + 1,
//     line-clamp none, text-overflow pas ellipsis, bas <= bas du bandeau + 1, texte identique à SERIES de www/grimoire.js,
//     ne finit pas par « … ») ;
//   saut_serie (mobile, tablette) : « Séries » > serie-catherine, 3,5 s plus tard le h3 est sous le bas de .tools.
// Captures (avec --captures, hors dépôt) : <préfixe>mobile_defilement_*, <préfixe>mobile_banniere_serie-*, <préfixe>bureau_banniere_serie-*.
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
const PAGE = "/jeux/index.html";
const NB_SERIES = 12;
const PHRASE_SMT = "Nocturne HD Remaster et Shin Megami Tensei V: Vengeance sont sortis en français";
const FIN_SMT = "Shin Megami Tensei II.";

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
const arrondi = (x, n = 1) => (Number.isFinite(x) ? Math.round(x * 10 ** n) / 10 ** n : x);

// ---------- scripts de la page ----------
// Échantillon des barres : rectangles de .tools, .cons-nav, bas de l'en-tête collant, classe tools-away, transform.
const JS_M = `const M=()=>{const q=s=>document.querySelector(s),tl=q('.tools'),t=tl.getBoundingClientRect(),c=q('.cons-nav').getBoundingClientRect(),h=q('header.top').getBoundingClientRect();
  return {y:scrollY,tt:t.top,tb:t.bottom,ct:c.top,cb:c.bottom,hb:h.bottom,away:tl.classList.contains('tools-away'),tr:getComputedStyle(tl).transform}};`;
const jsPas = (y) => `(async()=>{${JS_M}
  const raf=()=>new Promise(r=>requestAnimationFrame(r)),dor=ms=>new Promise(r=>setTimeout(r,ms));
  const t0=performance.now();scrollTo({top:${y},behavior:'instant'});
  await raf();await raf();const a=M();
  await dor(Math.max(0,60-(performance.now()-t0)));const b=M();
  await dor(Math.max(0,450-(performance.now()-t0)));const c=M();
  return [a,b,c]})()`;
const JS_ETAT0 = `(()=>{${JS_M}scrollTo({top:0,behavior:'instant'});return M()})()`;
const JS_REC_DEBUT = `(()=>{${JS_M}window.__rec=[];window.__recOn=true;const f=()=>{if(!window.__recOn)return;window.__rec.push(M());requestAnimationFrame(f)};requestAnimationFrame(f);return true})()`;
const JS_REC_FIN = `(()=>{window.__recOn=false;return window.__rec})()`;
const JS_BANNIERES = `document.querySelectorAll('.series-banner').length`;
// Écarts : h3 - bandeau (rect), image <= bas du bandeau, pour chaque série.
const JS_ECARTS = `(()=>[...document.querySelectorAll('.series')].map(s=>{const b=s.querySelector('.series-banner'),h=s.querySelector('h3'),im=b.querySelector('img'),br=b.getBoundingClientRect();
  return {id:s.id,nom:h.textContent,gap:h.getBoundingClientRect().top-br.top,imgDep:im?im.getBoundingClientRect().bottom-br.bottom:null}}))()`;
const JS_DESCR = `(()=>[...document.querySelectorAll('.series-banner p:not(.start)')].map(p=>{const b=p.closest('.series-banner'),h=b.querySelector('h3'),cs=getComputedStyle(p),r=p.getBoundingClientRect(),br=b.getBoundingClientRect();
  return {nom:h?h.textContent:null,h:r.height,sh:p.scrollHeight,ch:p.clientHeight,clamp:cs.webkitLineClamp,to:cs.textOverflow,dep:r.bottom-br.bottom,txt:p.textContent}}))()`;
const jsAmener = (id, haut) => `(()=>{const s=document.getElementById(${JSON.stringify(id)}).querySelector('.series-banner');scrollTo({top:scrollY+s.getBoundingClientRect().top-${haut},behavior:'instant'});const r=s.getBoundingClientRect();return {x:r.left,y:r.top+scrollY,w:r.width,h:r.height}})()`;

// Textes de série lus dans www/grimoire.js (même source que la page).
function lireSources(racine) {
  const js = fs.readFileSync(path.join(racine, "grimoire.js"), "utf8");
  const i = js.indexOf("const SERIES = {"), j = js.indexOf("const seriesOf");
  if (i < 0 || j < i) throw Object.assign(new Error("bloc SERIES introuvable dans grimoire.js"), { banc: true });
  const bloc = js.slice(i, j), src = new Map();
  for (const m of bloc.matchAll(/"([^"]+)":\s*\{[^}]*?text:\s*("(?:[^"\\]|\\.)*")/g)) src.set(m[1], JSON.parse(m[2]));
  return src;
}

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
  let echecs = 0, n = 0;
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
    async function ouvrir() {
      const p = new Promise((r) => { chargee = r; });
      await P("Page.navigate", { url: S.base + PAGE });
      await Promise.race([p, dormir(15000)]);
      chargee = null;
      for (let i = 0; i < 150; i++) {
        try { if ((await S.eval(JS_BANNIERES)) >= NB_SERIES) { await dormir(400); return; } } catch { /* navigation en cours */ }
        await dormir(100);
      }
      throw Object.assign(new Error(`moins de ${NB_SERIES} .series-banner après 15 s`), { banc: true });
    }
    async function capturer(nom, clip) {
      if (!a.captures) return;
      await S.eval(`(()=>{if(document.activeElement&&document.activeElement.blur)document.activeElement.blur();return true})()`);
      const arg = { format: "png" };
      if (clip) arg.clip = { x: clip.x, y: clip.y, width: clip.w, height: clip.h, scale: 1 };
      const sh = await P("Page.captureScreenshot", arg);
      fs.writeFileSync(path.join(path.resolve(a.captures), prefixe + nom + ".png"), Buffer.from(sh.data, "base64"));
    }
    async function capturerBanniere(pf, id, haut) {
      if (!a.captures) return;
      const clip = await S.eval(jsAmener(id, haut));
      await dormir(500);
      await capturer(`${pf}_banniere_${id}`, clip);
    }
    const sleep = dormir;

    // ---------- cas ----------
    const CAS = [
      ["barres", ["mobile"], async (pf) => {
        const ec = [];
        await ouvrir();
        const init = await S.eval(JS_ETAT0);
        let prec = init;
        let pireInter = 0, pireSaut = -Infinity, pireEntete = -Infinity, nEch = 0, nAway = 0, nTr = 0;
        const verifier = (s, p, lib) => {
          nEch++;
          const inter = Math.max(0, Math.min(s.tb, s.cb) - Math.max(s.tt, s.ct));
          const saut = Math.abs(s.tt - p.tt) - Math.abs(s.y - p.y);
          const ent = s.hb - s.tt;
          pireInter = Math.max(pireInter, inter); pireSaut = Math.max(pireSaut, saut); pireEntete = Math.max(pireEntete, ent);
          if (inter > 0.5) ec.push(`${lib} : .tools et .cons-nav se chevauchent de ${arrondi(inter)} px`);
          if (saut > 0.5) ec.push(`${lib} : top de .tools bouge de ${arrondi(Math.abs(s.tt - p.tt))} px pour ${arrondi(Math.abs(s.y - p.y))} px de défilement`);
          if (ent > 0.5) ec.push(`${lib} : .tools (top ${arrondi(s.tt)}) passe sous l'en-tête (bas ${arrondi(s.hb)})`);
          if (s.away) { nAway++; ec.push(`${lib} : classe tools-away présente`); }
          if (s.tr !== "none") { nTr++; ec.push(`${lib} : transform ${s.tr}`); }
        };
        const montee = [60, 120, 240, 360, 480, 600, 720, 800, 850, 900, 1500, 2100, 3300];
        const descente = [3200, 3000, 2900, 1200, 900, 850, 600, 300, 0];
        const sens = [...montee.map((y) => [y, "bas"]), ...descente.map((y) => [y, "haut"])];
        for (const [y, dir] of sens) {
          const ech = await S.eval(jsPas(y));
          const noms = ["2 images", "60 ms", "450 ms"];
          ech.forEach((s, k) => { verifier(s, prec, `y=${y} ${dir} ${noms[k]}`); prec = s; });
          if ((y === 240 && dir === "bas") || (y === 2100 && dir === "bas") || (y === 2900 && dir === "haut")) await capturer(`mobile_defilement_${dir}_${y}`);
        }
        await S.eval(JS_ETAT0); await sleep(300);
        await capturer("mobile_defilement_0");
        // défilement tactile synthétisé, enregistreur par image
        let nImg = 0, pireInterG = 0, pireSautG = -Infinity;
        await S.eval(`scrollTo({top:300,behavior:'instant'});true`);
        await sleep(300);
        for (const dist of [-1500, 1500]) {
          await S.eval(JS_REC_DEBUT);
          await P("Input.synthesizeScrollGesture", { x: 187, y: 500, yDistance: dist, speed: 700, gestureSourceType: "touch" });
          await sleep(500);
          const rec = await S.eval(JS_REC_FIN);
          for (let i = 1; i < rec.length; i++) {
            const s = rec[i], p = rec[i - 1];
            nImg++;
            const inter = Math.max(0, Math.min(s.tb, s.cb) - Math.max(s.tt, s.ct));
            const saut = Math.abs(s.tt - p.tt) - Math.abs(s.y - p.y);
            pireInterG = Math.max(pireInterG, inter); pireSautG = Math.max(pireSautG, saut);
            if (inter > 0.5) ec.push(`geste ${dist < 0 ? "bas" : "haut"} image ${i} (y ${arrondi(s.y)}) : chevauchement ${arrondi(inter)} px`);
            if (saut > 0.5) ec.push(`geste ${dist < 0 ? "bas" : "haut"} image ${i} (y ${arrondi(s.y)}) : top de .tools bouge de ${arrondi(Math.abs(s.tt - p.tt))} px pour ${arrondi(Math.abs(s.y - p.y))} px de défilement`);
          }
          if (rec.length < 5) ec.push(`geste ${dist < 0 ? "bas" : "haut"} : ${rec.length} image(s) seulement enregistrée(s)`);
        }
        const uniq = [...new Set(ec)];
        return { ec: uniq.slice(0, 8), n: uniq.length, detail: `${nEch} échantillons : chevauchement max ${arrondi(pireInter)} px, saut en excès max ${arrondi(pireSaut)} px, .tools sous l'en-tête max ${arrondi(pireEntete)} px, tools-away ${nAway}, transform ${nTr} ; geste ${nImg} images : chevauchement max ${arrondi(pireInterG)} px, saut en excès max ${arrondi(pireSautG)} px` };
      }],

      ["ecart", ["mobile", "bureau"], async (pf) => {
        const ec = [];
        const [bas, haut] = pf === "mobile" ? [40, 110] : [96, 200];
        await ouvrir();
        const mesurer = (lib, liste) => {
          const gaps = liste.map((x) => x.gap);
          const mn = Math.min(...gaps), mx = Math.max(...gaps);
          if (!liste.length) ec.push(`${lib} : aucun bandeau`);
          if (mx - mn > 1) ec.push(`${lib} : écarts inégaux ${arrondi(mn)}..${arrondi(mx)} (${liste.filter((x) => x.gap - mn > 1).slice(0, 4).map((x) => x.id + " " + arrondi(x.gap)).join(", ")})`);
          return [mn, mx];
        };
        const liste = await S.eval(JS_ECARTS);
        if (liste.length !== NB_SERIES) ec.push(`${liste.length} séries, ${NB_SERIES} attendues`);
        const [mn, mx] = mesurer("défaut", liste);
        if (mn < bas || mx > haut) ec.push(`écart ${arrondi(mn)}..${arrondi(mx)} hors de [${bas},${haut}]`);
        let imgMax = -Infinity;
        for (const x of liste) {
          if (x.imgDep === null) { ec.push(`${x.id} : pas d'image de bandeau`); continue; }
          imgMax = Math.max(imgMax, x.imgDep);
          if (x.imgDep > 1) ec.push(`${x.id} : image dépasse le bandeau de ${arrondi(x.imgDep)} px`);
        }
        if (a.captures) {
          const ids = pf === "mobile" ? liste.map((x) => x.id) : liste.filter((x) => ["Persona", "Shin Megami Tensei", "Metaphor: ReFantazio", "Last Bible", "Digital Devil Story"].includes(x.nom)).map((x) => x.id);
          for (const id of ids) await capturerBanniere(pf, id, 200);
        }
        // mode compact
        await S.eval(`document.querySelector('[data-filter="green"]').click();true`);
        await dormir(700);
        const lc = await S.eval(JS_ECARTS);
        const cp = await S.eval(`document.getElementById('universo-catalog').classList.contains('compact')`);
        if (!cp) ec.push("le mode compact n'est pas actif après le clic sur Officielles");
        let detC = "compact : -";
        if (!lc.length) ec.push("compact : aucun bandeau");
        else { const [cmn, cmx] = mesurer("compact", lc); detC = `compact ${lc.length} séries ${arrondi(cmn)}..${arrondi(cmx)}`; }
        return { ec, n: ec.length, detail: `écart ${arrondi(mn)}..${arrondi(mx)} px (borne [${bas},${haut}]), image au plus ${arrondi(imgMax)} px sous le bas du bandeau, ${detC}` };
      }],

      ["descriptions", ["mobile", "bureau"], async (pf) => {
        const ec = [];
        const src = lireSources(racine);
        if (src.size !== NB_SERIES) ec.push(`${src.size} textes dans SERIES, ${NB_SERIES} attendus`);
        await ouvrir();
        const ds = await S.eval(JS_DESCR);
        if (ds.length !== src.size) ec.push(`${ds.length} descriptions affichées pour ${src.size} textes source`);
        const nb = await S.eval(JS_BANNIERES);
        if (src.size !== nb) ec.push(`${src.size} textes source pour ${nb} bandeaux`);
        let tronques = 0, pireDep = -Infinity, pireSh = -Infinity;
        for (const d of ds) {
          const k = d.nom;
          const pb = [];
          if (!(d.h > 0)) pb.push("hauteur nulle");
          if (d.sh > d.ch + 1) pb.push(`scrollHeight ${d.sh} > clientHeight ${d.ch} + 1`);
          if (d.clamp !== "none") pb.push(`line-clamp ${d.clamp}`);
          if (d.to === "ellipsis") pb.push("text-overflow ellipsis");
          if (d.dep > 1) pb.push(`dépasse le bandeau de ${arrondi(d.dep)} px`);
          if (!src.has(k)) pb.push("série absente de SERIES");
          else if (d.txt !== src.get(k)) pb.push("texte différent de la source");
          if (/…\s*$/.test(d.txt)) pb.push("finit par « … »");
          pireDep = Math.max(pireDep, d.dep); pireSh = Math.max(pireSh, d.sh - d.ch);
          if (pb.length) { tronques++; ec.push(`${k} : ${pb.join(", ")}`); }
        }
        const smt = ds.find((d) => d.nom === "Shin Megami Tensei");
        if (!smt) ec.push("description SMT introuvable");
        else {
          if (!smt.txt.includes(PHRASE_SMT)) ec.push("SMT affiché : phrase « Nocturne HD Remaster et Shin Megami Tensei V: Vengeance sont sortis en français » absente");
          if (!smt.txt.endsWith(FIN_SMT)) ec.push("SMT affiché : ne finit pas par « Shin Megami Tensei II. »");
        }
        const sm = src.get("Shin Megami Tensei");
        if (!sm || !sm.includes(PHRASE_SMT) || !sm.endsWith(FIN_SMT)) ec.push("SMT source : phrase ou fin attendue absente");
        return { ec: ec.slice(0, 8), n: ec.length, detail: `${ds.length} descriptions, ${tronques} fautive(s), scrollHeight - clientHeight max ${pireSh} px, dépassement du bandeau max ${arrondi(pireDep)} px` };
      }],

      ["saut_serie", ["mobile", "tablette"], async () => {
        const ec = [];
        await ouvrir();
        await S.eval(`document.querySelector('#seriesPick .pick-btn').click();true`);
        await dormir(500);
        const ok = await S.eval(`(()=>{const b=document.querySelector('[data-jump="serie-catherine"]');if(!b)return false;b.click();return true})()`);
        if (!ok) { ec.push("bouton [data-jump=\"serie-catherine\"] introuvable"); return { ec, n: 1, detail: "" }; }
        await dormir(3500);
        const m = await S.eval(`(()=>{const h=document.getElementById('serie-catherine-t').getBoundingClientRect(),t=document.querySelector('.tools').getBoundingClientRect();return {h:h.top,t:t.bottom,y:scrollY}})()`);
        if (m.h < m.t - 0.5) ec.push(`h3 de Catherine (top ${arrondi(m.h)}) sous la barre .tools (bas ${arrondi(m.t)})`);
        return { ec, n: ec.length, detail: `h3 top ${arrondi(m.h)} px, bas de .tools ${arrondi(m.t)} px, marge ${arrondi(m.h - m.t)} px, scrollY ${arrondi(m.y)}` };
      }],
    ];

    const filtre = a.filtre || null;
    const cas = CAS.filter(([nom, profils]) => !filtre || nom.includes(filtre) || profils.some((p) => (nom + "_" + p).includes(filtre)));
    if (!cas.length) { console.log("Aucun cas ne correspond au filtre."); return 2; }
    S.exceptions.splice(0);
    for (const [nom, profils, f] of cas) {
      for (const pf of profils) {
        if (filtre && !nom.includes(filtre) && !(nom + "_" + pf).includes(filtre)) continue;
        await profil(pf);
        let res;
        try { res = await f(pf); } catch (e) { if (e.banc) throw e; res = { ec: ["erreur du banc : " + plat(e.message, 300)], n: 1, detail: "" }; }
        const ex = S.exceptions.splice(0);
        if (ex.length) { res.ec.push("exception(s) JS non capturée(s) : " + ex.join(" || ")); res.n = (res.n || 0) + ex.length; }
        n++;
        const ko = res.ec.length > 0;
        if (ko) echecs++;
        console.log(`${ko ? "FAIL" : "PASS"} ${nom}_${pf} | ${plat(res.detail, 500)}${ko ? ` | ${res.n || res.ec.length} problème(s) : ${plat(res.ec.join(" ; "), 900)}` : ""}`);
      }
    }
    console.log(`\nRésultat : ${echecs} échec(s) sur ${n} cas.`);
  } catch (e) {
    console.log("Banc : " + plat(e.stack || e.message, 500));
    return 2;
  } finally {
    S.nettoyer();
  }
  return echecs ? 1 : 0;
}

principal().then((c) => setTimeout(() => process.exit(c), 100));
