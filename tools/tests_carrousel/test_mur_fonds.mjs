// Banc du mur de jaquettes de l'accueil (site#84, lot 1) : netteté des fonds et des bandeaux, stabilité du retournement
// mobile, bureau inchangé, poids des images chargées. Chrome headless (aucune dépendance npm), même banc que
// tools/tests_carrousel/test_carrousel_tactile.mjs (serveur HTTP local, Chrome --mute-audio, arrêt par PID).
//
//   node tools/tests_carrousel/test_mur_fonds.mjs [--racine <dossier www>] [--captures <dossier hors dépôt>]
//        [--filtre <morceau du nom d'un cas>] [--garder]
//
// Profils : bureau 1440x900 DPR 1 ; mobile 375x812 DPR 3 (tactile émulé).
// Cas (chacun repart d'un chargement neuf de « / ») :
//   nettete_fond (bureau, mobile) : toutes les jaquettes du mur défilées avec ArrowRight ; pour chacune, le calque
//     .cat-amb.on dont l'image est chargée : boîte, largeur naturelle, dessinée = max(L, H*natL/natH), besoin = dessinée*DPR ;
//     réussi si natL >= besoin. Même ligne pour .cat-bg (l'image fixe de repli) ;
//     Captures : <profil>_mur (écran entier, onglets et introduction dans le cadre, après blur) et <profil>_onglets (bande claire) ;
//   nettete_bandeau (bureau, mobile) : chaque jaquette du centre retournée, image .cf-shot chargée ; besoin = largeur
//     dessinée (calcul « cover » sur offsetWidth/offsetHeight) * échelle à plat (rectW / W de .cf-shot, donc le 1,16 de .cf compte,
//     mesurée après l'animation) * DPR ; réussi si <= 800 ;
//   dos_tient (bureau, mobile) : pour chaque carte du mur, bas du lien .cf-link + padding bas de .cf-body - hauteur de .cf-body
//     <= 0,5 px (rien ne déborde du dos) ; sur mobile, hauteur .cf-shot >= un quart de la hauteur de .cf-back ;
//   cadrage (bureau, mobile) : PQ2 et P5R (slugs lus dans tools/cadrages.json) amenées au centre ; li.dataset.pos, object-position
//     de .cf-shot img et de .cat-amb.on égaux à la valeur du JSON ; captures <profil>_cadrage_<slug> (carte retournée) et
//     <profil>_cadrage_ecran_<slug> (écran entier) ;
//   flip_stable (mobile, persona-q2-new-cinema-labyrinth-fr) : hauteur et largeur de .cf-shot (offsetHeight/offsetWidth),
//     object-position de l'image, taille de police de .cf-t, avant ; 150, 400, 650 ms après le début du retournement ; après ;
//     150, 400, 650 ms après le début du retour ; après ; retournée, passage à la suivante, ancienne jaquette à 100 ms :
//     toutes les valeurs doivent être identiques (tailles de mise en page, pas getBoundingClientRect) ; captures avant, +150/400/650,
//     fini (vraies images de face, mi-course, dos) ; puis une deuxième jaquette lue à l'exécution (la première du mur) : .cf-shot
//     identique (hauteur, largeur, object-position) avant et après son retournement ;
//   bureau_inchange (bureau) : .cf-shot 198x89 avant, pendant et après ; matrice de .cf-in retournée d'échelle 1,2 ;
//     rectangle retourné d'environ 276x124 (tolérance 2 px) ;
//   poids (bureau, mobile) : chargement, 3 s, mur amené au centre de l'écran, 3 s, sans retourner ; somme des encodedDataLength par
//     URL d'image unique (le banc désactive le cache) ; total et sous-total heroes/series ; au plus 2 fichiers images/heroes/m/.
// Avant chaque capture, document.activeElement est flouté (sinon l'anneau de focus du .click() scripté apparaît).
// Dans chaque cas : aucune exception JS non capturée, aucune requête non GET vers le serveur local ; le réseau est isolé
// (seules les requêtes vers le serveur local, data:, blob: et about: passent ; le fetch Discord du chargement est bloqué,
// c'est attendu et rapporté).
// Code de sortie : 0 = tout passe, 1 = au moins un échec, 2 = Chrome introuvable, erreur du banc, filtre vide.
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
  bureau: { largeur: 1440, hauteur: 900, dpr: 1 },
  mobile: { largeur: 375, hauteur: 812, dpr: 3 },
};
const SLUG_FLIP = "persona-q2-new-cinema-labyrinth-fr";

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
const tronc = (u) => { try { const x = new URL(u); return x.pathname.replace(/^\//, ""); } catch { return u; } };

// ---------- scripts de la page ----------
const JS_SLUG_CENTRE = `(()=>{const c=document.querySelector('.cat-wall li.is-centre');return c?c.dataset.slug:null})()`;
const JS_PRET = `(()=>{const w=document.querySelector('.cat-wall');if(w)w.scrollIntoView({block:'center',behavior:'instant'});return !!document.querySelector('.cat-wall li.is-centre')})()`;
const JS_CENTRE_MUR = `(()=>{const w=document.querySelector('.cat-wall');w.scrollIntoView({block:'center',behavior:'instant'});return true})()`;
const JS_FOCUS = `(()=>{const b=document.querySelector('.cat-flow');if(b.contains(document.activeElement))return true;
  const f=document.querySelector('.cat-wall li.is-centre .cf-front');if(f)f.focus({preventScroll:true});return b.contains(document.activeElement)})()`;
const JS_CLIC_CENTRE = `(()=>{const f=document.querySelector('.cat-wall li.is-centre .cf-front');if(!f)return false;f.click();return true})()`;
const JS_BLUR = `(()=>{if(document.activeElement&&document.activeElement.blur)document.activeElement.blur();return true})()`;
const JS_FLIPPEE = `(()=>{const c=document.querySelector('.cat-wall li.is-centre');return !!c&&c.classList.contains('flip')})()`;

// Largeur dessinée d'une image object-fit: cover dans sa boîte (offsetWidth/offsetHeight).
// Largeur réelle du fichier (pas naturalWidth, corrigé par la densité d'un srcset) : image neuve sur currentSrc.
const JS_COUVRE = `const couvre=(W,H,nw,nh)=>Math.max(W,H*nw/nh);
  const reel=(el)=>{const u=el.currentSrc||el.src;window.__reel=window.__reel||{};
    if(!(u in window.__reel)){window.__reel[u]=null;const i=new Image();i.onload=()=>{window.__reel[u]={w:i.naturalWidth,h:i.naturalHeight}};i.onerror=()=>{window.__reel[u]={w:0,h:0}};i.src=u}
    return window.__reel[u]};`;

// Les calques de fond : cherchés partout (enfants de section.cat avant le changement, de .cat-flow après).
const jsFond = (slug) => `(()=>{
  ${JS_COUVRE}
  const slug=${JSON.stringify(slug)},re={test:u=>u.includes('/'+slug+'.webp')||u.includes('/'+slug+'-800.webp')};
  const c=document.querySelector('.cat-wall li.is-centre');
  const hero=!!c&&(c.hasAttribute('data-fond')||c.hasAttribute('data-hero'));
  const dpr=window.devicePixelRatio;
  const calques=[...document.querySelectorAll('.cat-amb')];
  const on=calques.filter(a=>a.classList.contains('on'));
  const bon=on.find(a=>re.test(a.dataset.src||'')&&a.complete&&a.naturalWidth>0);
  if(!hero) return {hero:false,calques:calques.length,on:on.length};
  if(!bon) return {hero:true,pret:false,calques:calques.length,on:on.map(a=>(a.dataset.src||'')+':'+a.complete)};
  const rr=reel(bon);
  if(!rr) return {hero:true,pret:false,calques:calques.length,on:['taille réelle en cours']};
  const W=bon.offsetWidth,H=bon.offsetHeight,nw=rr.w,nh=rr.h;
  const dessine=couvre(W,H,nw,nh);
  return {hero:true,pret:true,src:bon.currentSrc||bon.dataset.src||bon.src,W,H,nw,nh,dessine,besoin:dessine*dpr,dpr};
})()`;

const JS_CAT_BG = `(()=>{
  ${JS_COUVRE}
  const b=document.querySelector('img.cat-bg');
  if(!b) return {absent:true};
  const dpr=window.devicePixelRatio;
  if(!(b.complete&&b.naturalWidth>0)) return {absent:false,pret:false,src:b.currentSrc||b.src};
  const rr=reel(b);
  if(!rr) return {absent:false,pret:false,src:b.currentSrc||b.src};
  const W=b.offsetWidth,H=b.offsetHeight,nw=rr.w,nh=rr.h,dessine=couvre(W,H,nw,nh);
  return {absent:false,pret:true,src:b.currentSrc||b.src,W,H,nw,nh,dessine,besoin:dessine*dpr,dpr};
})()`;

const JS_BANDEAU = `(()=>{
  ${JS_COUVRE}
  const c=document.querySelector('.cat-wall li.is-centre');
  if(!c) return {pret:false,raison:'pas de centre'};
  const s=c.querySelector('.cf-shot'),im=s&&s.querySelector('img'),ci=c.querySelector('.cf-in');
  if(!im||!im.getAttribute('src')||!(im.complete&&im.naturalWidth>0)) return {pret:false,raison:'image non chargée'};
  const W=s.offsetWidth,H=s.offsetHeight,nw=im.naturalWidth,nh=im.naturalHeight,dessine=couvre(W,H,nw,nh);
  const dpr=window.devicePixelRatio,r=s.getBoundingClientRect();
  const echelle=W?r.width/W:1;
  return {pret:true,slug:c.dataset.slug,src:im.currentSrc||im.src,W,H,nw,nh,dessine,echelle,dpr,besoin:dessine*echelle*dpr,rectW:r.width,rectH:r.height};
})()`;

// Le dos tient dans la carte : même expression que le banc d'essai du plan (lien + padding bas - hauteur du corps).
const JS_DOS = `(()=>{const r=[];for(const li of document.querySelectorAll('.cat-wall li')){const b=li.querySelector('.cf-body'),l=li.querySelector('.cf-link'),sh=li.querySelector('.cf-shot'),bk=li.querySelector('.cf-back');
  if(!b||!l||!sh||!bk){r.push({slug:li.dataset.slug,manque:true});continue}
  const pb=parseFloat(getComputedStyle(b).paddingBottom)||0;
  r.push({slug:li.dataset.slug,dep:l.offsetTop+l.offsetHeight+pb-b.offsetHeight,shotH:sh.offsetHeight,backH:bk.offsetHeight,shot:sh.offsetWidth+'x'+sh.offsetHeight})}return r})()`;
const jsCadrage = (slug) => `(()=>{const li=document.querySelector('.cat-wall li[data-slug='+${JSON.stringify(JSON.stringify(slug))}+']');
  if(!li) return null;
  const im=li.querySelector('.cf-shot img'),on=document.querySelector('.cat-amb.on');
  return {centre:li.classList.contains('is-centre'),pos:li.dataset.pos||'',img:im?getComputedStyle(im).objectPosition:null,amb:on?getComputedStyle(on).objectPosition:null,ambSrc:on?(on.dataset.src||''):''}})()`;
const jsCentrer = (slug) => `(()=>{const li=document.querySelector('.cat-wall li[data-slug='+${JSON.stringify(JSON.stringify(slug))}+']');if(!li)return false;li.scrollIntoView({inline:'center',block:'center',behavior:'instant'});return true})()`;
const jsRefSlug = (slug) => `document.querySelector('.cat-wall li[data-slug='+${JSON.stringify(JSON.stringify(slug))}+']')`;

// Valeurs de mise en page d'une jaquette (pas de getBoundingClientRect).
const jsEchantillon = (ref) => `(()=>{
  const c=${ref};
  if(!c) return null;
  const s=c.querySelector('.cf-shot'),im=s&&s.querySelector('img'),t=c.querySelector('.cf-t');
  return {h:s.offsetHeight,w:s.offsetWidth,op:getComputedStyle(im).objectPosition,fs:getComputedStyle(t).fontSize};
})()`;
const REF_CENTRE = `document.querySelector('.cat-wall li.is-centre')`;
const REF_VIEILLE = `window.__vieille`;

async function principal() {
  const a = lireArgs(process.argv.slice(2));
  if (a.captures && dansDepot(a.captures)) { console.log("--captures doit pointer hors du dépôt : " + a.captures); return 2; }
  if (a.captures) { try { fs.mkdirSync(path.resolve(a.captures), { recursive: true }); } catch (e) { console.log("Dossier de captures : " + e.message); return 2; } }
  let S;
  try {
    S = await demarrerSession({ racine: a.racine || RACINE_DEFAUT, garder: a.garder });
  } catch (e) {
    if (e.code === "CHROME") { console.log("Chrome introuvable (définir la variable CHROME)."); return 2; }
    console.log("Banc : " + e.message);
    return 2;
  }
  let echecs = 0, n = 0;
  try {
    console.log(`Chrome : ${S.versionChrome} | racine : ${S.racine}`);
    const P = (m, p) => S.page.send(m, p);
    let chargee = null;
    const bloques = [];
    // images chargées (poids) : requestId -> {url, type}, url -> octets
    const reqs = new Map(), poids = new Map();
    let compter = false;
    S.page.ecouter((m, p) => {
      if (m === "Page.loadEventFired" && chargee) chargee();
      else if (m === "Fetch.requestPaused") {
        const u = p.request.url;
        const ok = u.startsWith(S.base + "/") || u.startsWith("data:") || u.startsWith("blob:") || u.startsWith("about:");
        if (!ok) bloques.push(`${p.request.method} ${plat(u, 100)}`);
        (ok ? P("Fetch.continueRequest", { requestId: p.requestId }) : P("Fetch.failRequest", { requestId: p.requestId, errorReason: "BlockedByClient" })).catch(() => {});
      } else if (m === "Network.responseReceived") {
        if (compter) reqs.set(p.requestId, { url: p.response.url, type: p.type });
      } else if (m === "Network.loadingFinished") {
        const r = reqs.get(p.requestId);
        if (compter && r && r.type === "Image" && r.url.startsWith(S.base + "/")) poids.set(r.url, Math.max(poids.get(r.url) || 0, p.encodedDataLength));
      }
    });
    await P("Fetch.enable", { patterns: [{ urlPattern: "*" }] });

    let profilActif = null;
    async function profil(nom) {
      const pr = PROFILS[nom];
      await P("Emulation.setDeviceMetricsOverride", { width: pr.largeur, height: pr.hauteur, deviceScaleFactor: pr.dpr, mobile: nom === "mobile" });
      await P("Emulation.setUserAgentOverride", { userAgent: nom === "mobile" ? UA_MOBILE : UA_BUREAU });
      await P("Emulation.setTouchEmulationEnabled", nom === "mobile" ? { enabled: true, maxTouchPoints: 1 } : { enabled: false });
      profilActif = nom;
    }
    // chargement neuf de « / » ; jusqu'au mur initialisé (le carrousel démarre quand il approche de l'écran)
    async function ouvrir(attendreInit = true) {
      const p = new Promise((r) => { chargee = r; });
      await P("Page.navigate", { url: S.base + "/" });
      await Promise.race([p, dormir(15000)]);
      chargee = null;
      if (!attendreInit) return;
      for (let i = 0; i < 100; i++) {
        try { if (await S.eval(JS_PRET)) return; } catch { /* navigation en cours */ }
        await dormir(100);
      }
      throw new Error("le mur ne s'est pas initialisé");
    }
    async function attendre(expr, ms, pas = 50) {
      const t0 = Date.now();
      while (Date.now() - t0 < ms) {
        let v = null;
        try { v = await S.eval(expr); } catch { /* page en mouvement */ }
        if (v) return v;
        await dormir(pas);
      }
      return null;
    }
    const slugCentre = () => S.eval(JS_SLUG_CENTRE);
    async function touche(key, code, vk) {
      const ev = { key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk };
      await P("Input.dispatchKeyEvent", { type: "keyDown", ...ev });
      await P("Input.dispatchKeyEvent", { type: "keyUp", ...ev });
    }
    // ArrowRight : attend que le centre change ; rend le nouveau slug (null si inchangé après 4 s)
    async function suivante() {
      const avant = await slugCentre();
      await S.eval(JS_FOCUS);
      await touche("ArrowRight", "ArrowRight", 39);
      const t0 = Date.now();
      while (Date.now() - t0 < 4000) {
        await dormir(50);
        const s = await slugCentre();
        if (s && s !== avant) return s;
      }
      return null;
    }
    async function capturer(nom) {
      if (!a.captures) return;
      const r = await S.eval(`(()=>{const c=document.querySelector('.cat-wall li.is-centre')||document.querySelector('.cat-wall');const r=c.getBoundingClientRect();return {x:Math.max(0,r.left-30+scrollX),y:Math.max(0,r.top-30+scrollY),w:Math.min(innerWidth,r.width+60),h:r.height+60}})()`);
      await S.eval(JS_BLUR);
      const sh = await P("Page.captureScreenshot", { format: "png", clip: { x: r.x, y: r.y, width: r.w, height: r.h, scale: 1 } });
      fs.writeFileSync(path.join(path.resolve(a.captures), nom + ".png"), Buffer.from(sh.data, "base64"));
    }
    async function capturerEcran(nom) {
      if (!a.captures) return;
      await S.eval(JS_BLUR);
      const sh = await P("Page.captureScreenshot", { format: "png" });
      fs.writeFileSync(path.join(path.resolve(a.captures), nom + ".png"), Buffer.from(sh.data, "base64"));
    }
    const fmt = (o) => `${o.W}x${o.H} nat ${o.nw} dessinée ${arrondi(o.dessine)} besoin ${arrondi(o.besoin)}`;

    // ---------- cas ----------
    const CAS = [
      ["nettete_fond", ["bureau", "mobile"], async (pf, sortie) => {
        const ec = [];
        await ouvrir();
        // onglets et introduction dans le cadre (haut de la section), puis capture écran entier après blur
        await S.eval(`(()=>{const c=document.querySelector('section.cat')||document.querySelector('.cat-wall');c.scrollIntoView({block:'start',behavior:'instant'});return true})()`);
        await dormir(1200);
        await capturerEcran(`${pf}_mur`);
        // bande claire : les onglets au milieu de l'écran, sur le fond de la jaquette courante
        await S.eval(`(()=>{const t=document.querySelector('.cat-tabs')||document.querySelector('.cat-wall');t.scrollIntoView({block:'center',behavior:'instant'});return true})()`);
        await dormir(800);
        await capturerEcran(`${pf}_onglets`);
        await S.eval(JS_CENTRE_MUR);
        await dormir(500);
        let slug = await slugCentre();
        const premier = slug;
        let nb = 0, sansHero = 0, mauvais = 0, pire = 0, mesures = 0;
        for (let i = 0; i < 120 && slug; i++) {
          const m = await attendre(`(()=>{const r=${jsFond(slug)};return r.hero===false||r.pret?r:null})()`, 5000, 80);
          nb++;
          if (!m) {
            const etat = await S.eval(jsFond(slug));
            ec.push(`${slug} : calque de fond non chargé en 5 s (${plat(JSON.stringify(etat), 160)})`);
            sortie.push(`  ${slug} | calque absent`);
          } else if (m.hero === false) {
            sansHero++;
            sortie.push(`  ${slug} | sans illustration (fond fixe .cat-bg)`);
          } else {
            mesures++;
            const ok = m.nw + 0.01 >= m.besoin;
            if (!ok) { mauvais++; pire = Math.max(pire, m.besoin / m.nw); }
            sortie.push(`  ${slug} | ${fmt(m)} | rapport ${arrondi(m.besoin / m.nw, 2)} | ${tronc(m.src)} ${ok ? "ok" : "FLOU"}`);
            if (!ok) ec.push(`${slug} : natL ${m.nw} < besoin ${arrondi(m.besoin)}`);
          }
          const s = await suivante();
          if (s === null) { ec.push(`ArrowRight sans effet après ${slug}`); break; }
          slug = s;
          if (slug === premier) break;
        }
        const bg = await attendre(`(()=>{const r=${JS_CAT_BG};return r.absent||r.pret?r:null})()`, 6000, 100);
        let ligneBg;
        if (!bg || bg.absent) { ligneBg = "cat-bg absent ou non chargé"; ec.push("cat-bg : absent ou non chargé"); }
        else {
          const ok = bg.nw + 0.01 >= bg.besoin;
          ligneBg = `${fmt(bg)} | rapport ${arrondi(bg.besoin / bg.nw, 2)} | ${tronc(bg.src)} ${ok ? "ok" : "FLOU"}`;
          if (!ok) { mauvais++; pire = Math.max(pire, bg.besoin / bg.nw); ec.push(`cat-bg : natL ${bg.nw} < besoin ${arrondi(bg.besoin)}`); }
        }
        sortie.push(`  .cat-bg | ${ligneBg}`);
        if (!mesures) ec.push("aucun calque .cat-amb mesuré");
        return { ec, detail: `${nb} jaquettes (${sansHero} sans illustration), ${mauvais} floue(s), rapport besoin/natL max ${arrondi(pire, 2)}` };
      }],

      ["nettete_bandeau", ["bureau", "mobile"], async (pf, sortie) => {
        const ec = [];
        await ouvrir();
        let slug = await slugCentre();
        const premier = slug;
        let nb = 0, mauvais = 0, maxi = 0;
        for (let i = 0; i < 120 && slug; i++) {
          await S.eval(JS_FOCUS);
          if (!(await S.eval(JS_CLIC_CENTRE))) { ec.push(`${slug} : clic de retournement impossible`); break; }
          const t0 = Date.now();
          const m = await attendre(`(()=>{const r=${JS_BANDEAU};return r.pret?r:null})()`, 6000, 80);
          const reste = 1100 - (Date.now() - t0);
          if (reste > 0) await dormir(reste);
          nb++;
          if (!m) { ec.push(`${slug} : bandeau non chargé en 6 s`); sortie.push(`  ${slug} | bandeau absent`); }
          else {
            const f = await S.eval(JS_BANDEAU);
            const x = f.pret ? f : m;
            const ok = x.besoin <= 800;
            if (!ok) mauvais++;
            maxi = Math.max(maxi, x.besoin);
            sortie.push(`  ${slug} | ${x.W}x${x.H} nat ${x.nw}x${x.nh} dessinée ${arrondi(x.dessine)} échelle ${arrondi(x.echelle, 3)} besoin ${arrondi(x.besoin)} | rect ${arrondi(x.rectW)}x${arrondi(x.rectH)} | ${tronc(x.src)} ${ok ? "ok" : "TROP GRAND"}`);
            if (!ok) ec.push(`${slug} : besoin ${arrondi(x.besoin)} > 800`);
          }
          const s = await suivante();
          if (s === null) { ec.push(`ArrowRight sans effet après ${slug}`); break; }
          slug = s;
          if (slug === premier) break;
        }
        return { ec, detail: `${nb} jaquettes retournées, ${mauvais} hors limite, besoin max ${arrondi(maxi)} px (limite 800)` };
      }],

      ["flip_stable", ["mobile"], async (pf, sortie) => {
        const ec = [];
        await ouvrir();
        let slug = await slugCentre();
        for (let i = 0; i < 80 && slug !== SLUG_FLIP; i++) { slug = await suivante(); if (slug === null) break; }
        if (slug !== SLUG_FLIP) throw new Error("précondition : " + SLUG_FLIP + " introuvable au mur");
        await dormir(700);
        const sam = [];
        const prendre = async (nom, ref = REF_CENTRE) => {
          const v = await S.eval(jsEchantillon(ref));
          if (!v) { ec.push(nom + " : jaquette introuvable"); return; }
          sam.push([nom, v]);
          sortie.push(`  ${nom} | .cf-shot ${v.w}x${v.h} | object-position ${v.op} | .cf-t ${v.fs}`);
        };
        await prendre("avant");
        await capturer(`${pf}_flip_avant`);
        // aller : 150, 400, 650 ms
        await S.eval(JS_FOCUS);
        await S.eval(JS_CLIC_CENTRE);
        let t0 = Date.now();
        for (const t of [150, 400, 650]) {
          const r = t0 + t - Date.now(); if (r > 0) await dormir(r);
          await prendre(`flip+${t}`);
          await capturer(`${pf}_flip_${t}`);
        }
        const r1 = t0 + 1300 - Date.now(); if (r1 > 0) await dormir(r1);
        await prendre("flip_fini");
        await capturer(`${pf}_flip_fini`);
        // retour
        await S.eval(JS_CLIC_CENTRE);
        t0 = Date.now();
        for (const t of [150, 400, 650]) {
          const r = t0 + t - Date.now(); if (r > 0) await dormir(r);
          await prendre(`retour+${t}`);
          await capturer(`${pf}_retour_${t}`);
        }
        const r2 = t0 + 1300 - Date.now(); if (r2 > 0) await dormir(r2);
        await prendre("retour_fini");
        // retournée, puis la suivante : l'ancienne jaquette à 100 ms
        await S.eval(JS_CLIC_CENTRE);
        await dormir(1300);
        await S.eval(`window.__vieille=${REF_CENTRE};true`);
        await S.eval(JS_FOCUS);
        await touche("ArrowRight", "ArrowRight", 39);
        await dormir(100);
        await prendre("ancienne+100", REF_VIEILLE);
        // deuxième jaquette lue à l'exécution (la première du mur, autre que SLUG_FLIP) : .cf-shot identique avant / après retournement
        const slug2 = await S.eval(`(()=>{const l=[...document.querySelectorAll('.cat-wall li')].find(x=>x.dataset.slug!==${JSON.stringify(SLUG_FLIP)});return l?l.dataset.slug:null})()`);
        if (!slug2) ec.push("deuxième jaquette introuvable");
        else {
          await S.eval(jsCentrer(slug2));
          const ok2 = await attendre(`document.querySelector('.cat-wall li.is-centre')&&document.querySelector('.cat-wall li.is-centre').dataset.slug===${JSON.stringify(slug2)}`, 5000);
          if (!ok2) ec.push(`${slug2} : jamais au centre`);
          else {
            await dormir(700);
            const refB = jsRefSlug(slug2);
            const a2 = await S.eval(jsEchantillon(refB));
            await S.eval(JS_FOCUS);
            await S.eval(JS_CLIC_CENTRE);
            await dormir(1300);
            const b2 = await S.eval(jsEchantillon(refB));
            await capturer(`${pf}_flip_fini_2`);
            sortie.push(`  2e jaquette ${slug2} | avant ${a2 && a2.w}x${a2 && a2.h} ${a2 && a2.op} | fini ${b2 && b2.w}x${b2 && b2.h} ${b2 && b2.op}`);
            if (!a2 || !b2) ec.push(`${slug2} : échantillon absent`);
            else for (const k of ["h", "w", "op"]) if (a2[k] !== b2[k]) ec.push(`${slug2} : ${k} = ${b2[k]} après retournement (avant : ${a2[k]})`);
          }
        }
        const ref = sam[0] && sam[0][1];
        if (ref) {
          for (const [nom, v] of sam) {
            for (const k of ["h", "w", "op", "fs"]) if (v[k] !== ref[k]) ec.push(`${nom} : ${k} = ${v[k]} (avant : ${ref[k]})`);
          }
        }
        const uniques = (k) => [...new Set(sam.map(([, v]) => v[k]))].join("/");
        return { ec: [...new Set(ec)].slice(0, 12), detail: `${sam.length} échantillons ; hauteurs ${uniques("h")} | largeurs ${uniques("w")} | object-position ${uniques("op")} | police ${uniques("fs")}` };
      }],

      ["dos_tient", ["bureau", "mobile"], async (pf, sortie) => {
        const ec = [];
        await ouvrir();
        await dormir(700);
        const r = await S.eval(JS_DOS);
        const manque = r.filter((x) => x.manque);
        for (const x of manque) ec.push(`${x.slug} : éléments .cf-body/.cf-link/.cf-shot/.cf-back absents`);
        const m = r.filter((x) => !x.manque);
        const deb = m.filter((x) => x.dep > 0.5).sort((x, y) => y.dep - x.dep);
        const pire = m.reduce((acc, x) => Math.max(acc, x.dep), -Infinity);
        for (const x of deb.slice(0, 5)) sortie.push(`  déborde ${arrondi(x.dep)} px | ${x.slug} | .cf-shot ${x.shot} dos ${x.backH}`);
        if (deb.length) ec.push(`${deb.length} carte(s) dont le dos déborde (> 0,5 px), pires : ${deb.slice(0, 3).map((x) => x.slug + " " + arrondi(x.dep)).join(", ")}`);
        let ratioMin = null;
        if (pf === "mobile") {
          const pet = m.filter((x) => x.backH && x.shotH * 4 < x.backH);
          for (const x of m) if (x.backH) ratioMin = ratioMin === null ? x.shotH / x.backH : Math.min(ratioMin, x.shotH / x.backH);
          for (const x of pet.slice(0, 3)) sortie.push(`  bandeau trop petit | ${x.slug} | .cf-shot ${x.shotH} / dos ${x.backH}`);
          if (pet.length) ec.push(`${pet.length} bandeau(x) sous un quart du dos, ex. ${pet.slice(0, 3).map((x) => x.slug + " " + x.shotH + "/" + x.backH).join(", ")}`);
        }
        if (!m.length) ec.push("aucune carte mesurée");
        return { ec, detail: `${m.length} cartes, ${deb.length} débordent, débordement max ${arrondi(pire)} px, .cf-shot ${m[0] && m[0].shot} dos ${m[0] && m[0].backH}${ratioMin === null ? "" : ", rapport bandeau/dos min " + arrondi(ratioMin, 3)}` };
      }],

      ["cadrage", ["bureau", "mobile"], async (pf, sortie) => {
        const ec = [];
        const cad = JSON.parse(fs.readFileSync(path.join(DEPOT, "tools", "cadrages.json"), "utf8"));
        const chercher = (m) => Object.keys(cad).find((k) => !k.startsWith("_") && k.includes(m));
        const slugs = [["persona-q2", chercher("persona-q2")], ["persona-5-royal", chercher("persona-5-royal")]];
        await ouvrir();
        const norm = (v) => String(v ?? "").replace(/\s+/g, " ").trim();
        for (const [motif, slug] of slugs) {
          if (!slug) { ec.push(`aucun slug contenant ${motif} dans cadrages.json`); continue; }
          const attendu = norm(cad[slug]);
          if (!(await S.eval(jsCentrer(slug)))) { ec.push(`${slug} : absente du mur`); continue; }
          const ok = await attendre(`document.querySelector('.cat-wall li.is-centre')&&document.querySelector('.cat-wall li.is-centre').dataset.slug===${JSON.stringify(slug)}`, 5000);
          if (!ok) { ec.push(`${slug} : jamais au centre`); continue; }
          await dormir(900);
          await S.eval(JS_FOCUS);
          await S.eval(JS_CLIC_CENTRE);
          await dormir(1300);
          // le fond .cat-amb.on suit la jaquette centrale avec un délai : attendre la bonne valeur ou 4 s
          const v = (await attendre(`(()=>{const r=${jsCadrage(slug)};return r&&r.amb===${JSON.stringify(attendu)}?r:null})()`, 4000, 100)) || (await S.eval(jsCadrage(slug)));
          sortie.push(`  ${slug} | JSON ${attendu} | data-pos ${v && v.pos} | .cf-shot img ${v && v.img} | .cat-amb.on ${v && v.amb}`);
          if (!v) { ec.push(`${slug} : carte introuvable`); continue; }
          if (norm(v.pos) !== attendu) ec.push(`${slug} : data-pos ${v.pos}, ${attendu} attendu`);
          if (norm(v.img) !== attendu) ec.push(`${slug} : object-position de .cf-shot img ${v.img}, ${attendu} attendu`);
          if (norm(v.amb) !== attendu) ec.push(`${slug} : object-position de .cat-amb.on ${v.amb}, ${attendu} attendu`);
          await capturer(`${pf}_cadrage_${slug}`);
          await capturerEcran(`${pf}_cadrage_ecran_${slug}`);
        }
        return { ec, detail: slugs.map(([, s]) => s).join(", ") + " : data-pos, .cf-shot img et .cat-amb.on comparés à cadrages.json" };
      }],

      ["bureau_inchange", ["bureau"], async (pf, sortie) => {
        const ec = [];
        await ouvrir();
        await dormir(700);
        const mes = (ref) => S.eval(`(()=>{const c=${ref};const s=c.querySelector('.cf-shot'),ci=c.querySelector('.cf-in');const m=getComputedStyle(ci).transform;
          const v=m.startsWith('matrix3d(')?m.slice(9,-1).split(',').map(Number):[1,0,0];const r=s.getBoundingClientRect();
          return {w:s.offsetWidth,h:s.offsetHeight,echelle:Math.hypot(v[0],v[1],v[2]||0),rw:r.width,rh:r.height}})()`);
        const avant = await mes(REF_CENTRE);
        await S.eval(JS_FOCUS);
        await S.eval(JS_CLIC_CENTRE);
        await dormir(400);
        const pendant = await mes(REF_CENTRE);
        await dormir(1100);
        const apres = await mes(REF_CENTRE);
        sortie.push(`  avant | ${avant.w}x${avant.h}`, `  pendant (400 ms) | ${pendant.w}x${pendant.h}`,
          `  après | ${apres.w}x${apres.h} échelle ${arrondi(apres.echelle, 3)} rect ${arrondi(apres.rw)}x${arrondi(apres.rh)}`);
        for (const [nom, v] of [["avant", avant], ["pendant", pendant], ["après", apres]]) if (v.w !== 198 || v.h !== 89) ec.push(`${nom} : .cf-shot ${v.w}x${v.h}, 198x89 attendu`);
        if (Math.abs(apres.echelle - 1.2) > 0.01) ec.push(`échelle de .cf-in retournée ${arrondi(apres.echelle, 3)}, 1.2 attendu`);
        if (Math.abs(apres.rw - 276) > 2 || Math.abs(apres.rh - 124) > 2) ec.push(`rectangle retourné ${arrondi(apres.rw)}x${arrondi(apres.rh)}, environ 276x124 attendu`);
        return { ec, detail: `.cf-shot ${avant.w}x${avant.h} / ${pendant.w}x${pendant.h} / ${apres.w}x${apres.h}, échelle ${arrondi(apres.echelle, 3)}, rect ${arrondi(apres.rw)}x${arrondi(apres.rh)}` };
      }],

      ["poids", ["bureau", "mobile"], async (pf, sortie) => {
        const ec = [];
        reqs.clear(); poids.clear(); compter = true;
        try {
          await ouvrir(false);
          await dormir(3000);
          await S.eval(JS_CENTRE_MUR);
          await dormir(3000);
        } finally { compter = false; }
        let total = 0, sousHeroes = 0, sousSeries = 0, nHeroes = 0, nSeries = 0, nM = 0;
        const lignes = [];
        for (const [u, o] of poids) {
          const c = tronc(u);
          total += o;
          if (c.startsWith("images/heroes/")) { sousHeroes += o; nHeroes++; if (c.startsWith("images/heroes/m/")) nM++; }
          else if (c.startsWith("images/series/")) { sousSeries += o; nSeries++; }
          lignes.push([o, c]);
        }
        lignes.sort((x, y) => y[0] - x[0]);
        for (const [o, c] of lignes.filter(([, c]) => c.startsWith("images/heroes/") || c.startsWith("images/series/"))) sortie.push(`  ${o} o | ${c}`);
        const mo = (x) => arrondi(x / 1048576, 3) + " Mo";
        sortie.push(`  ${poids.size} images uniques : total ${total} o (${mo(total)}) ; heroes ${nHeroes} fichiers ${sousHeroes} o ; series ${nSeries} fichiers ${sousSeries} o ; sous-total heroes+series ${sousHeroes + sousSeries} o (${mo(sousHeroes + sousSeries)}) ; heroes/m : ${nM} fichier(s)`);
        if (nM > 2) ec.push(`${nM} fichiers images/heroes/m/ chargés, 2 au plus attendus`);
        if (!poids.size) ec.push("aucune image comptée (encodedDataLength absent ?)");
        return { ec, detail: `total images ${total} o (${mo(total)}), heroes+series ${sousHeroes + sousSeries} o (${mo(sousHeroes + sousSeries)}), ${poids.size} images, ${nM} fichier(s) heroes/m` };
      }],
    ];

    const filtre = a.filtre || null;
    const cas = CAS.filter(([nom]) => !filtre || nom.includes(filtre));
    if (!cas.length) { console.log("Aucun cas ne correspond au filtre."); return 2; }
    S.exceptions.splice(0);
    for (const [nom, profils, f] of cas) {
      for (const pf of profils) {
        bloques.length = 0;
        S.violationsReseau.length = 0;
        S.violationsServeur.length = 0;
        await profil(pf);
        const sortie = [];
        let res;
        try { res = await f(pf, sortie); } catch (e) { res = { ec: ["erreur du banc : " + plat(e.message, 300)], detail: "" }; }
        const ex = S.exceptions.splice(0);
        if (ex.length) res.ec.push("exception(s) non capturée(s) : " + ex.join(" || "));
        // réseau : les requêtes externes sont bloquées (attendu) ; toute requête non GET vers le serveur local est une violation
        const nonGet = S.violationsReseau.filter((v) => !/^GET /.test(v) || v.includes(S.base));
        const loc = nonGet.filter((v) => !/^GET /.test(v));
        if (loc.length) res.ec.push("requête(s) non GET : " + loc.join(" || "));
        if (S.violationsServeur.length) res.ec.push("requête(s) non GET côté serveur : " + S.violationsServeur.join(" || "));
        n++;
        if (res.ec.length) echecs++;
        for (const l of sortie) console.log(l);
        console.log(`[${res.ec.length ? "ECHEC" : "OK"}] ${nom} [${pf}] | ${plat(res.detail, 420)}${res.ec.length ? " | " + plat(res.ec.join("; "), 700) : ""}${bloques.length ? ` | réseau externe bloqué : ${bloques.length} (${[...new Set(bloques)].slice(0, 3).join(", ")})` : ""}`);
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
