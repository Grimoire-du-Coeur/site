// Test de non-régression du carrousel « Nos autres traductions » de l'accueil (site#43), dans Chrome headless
// (aucune dépendance npm). Il réutilise le banc de tools/tests_patcher/test_navigateur.mjs (serveur HTTP local,
// Chrome --mute-audio, arrêt par PID).
//
//   node tools/tests_carrousel/test_carrousel_tactile.mjs [--filtre <regex>] [--racine <dossier www>] [--garder]
//
// Cas (page « / », #projsList amené au milieu de l'écran) :
//   lent_texte, lent_image, lent_bouton : glisser lent de 40 pas de 3,5 px, parti du texte, de l'image ou d'un bouton
//     de l'affiche du centre (profil Android 390x844, tactile) : l'affiche du centre change d'exactement 1 ;
//   rapide : 12 pas de 6 px, exactement +1 ; vertical : la page défile et l'affiche du centre ne change pas ;
//   souris_glisser, fleche_suivant, touche_droite : sur bureau 1280x800 (les flèches .projs-nav sont cachées à
//     390 px, d'où ce profil pour ces trois cas) : +1 chacun ;
//   tap_lien : un tap sans mouvement sur « Voir le projet » navigue vers smt2/ (ou, à défaut, le clic part sans
//     être annulé) ; il émet aussi une balise, acceptée en 204.
// Mesure des clics (clic.php) : navigator.sendBeacon est enveloppé (window.__balises) et la requête POST exactement vers
// <base>/clic.php est interceptée par Fetch.requestPaused (vérifié : la balise y apparaît), enregistrée côté Node dans
// `balises` avec son postData, puis acceptée par Fetch.fulfillRequest 204 (le banc répondrait 501 aux POST).
//   clic_compte (mobile) : tap sur .btn-heart de l'affiche 1 (SMT II) : une seule balise en 3 s, corps « smt2:bouton »,
//     URL /clic.php, toujours une seule 700 ms plus tard ;
//   clic_fiche (bureau) : clic souris sur « Fiche du jeu » (a.btn-line) du centre : une balise « …:fiche » égale au
//     data-clic du lien (navigation annulée par un écouteur window en phase de remontée) ;
//   glisser_sans_compte : chaque cas de glisser (lent_*, rapide, vertical, souris_glisser) vérifie 0 balise ; de même
//     fleche_suivant et touche_droite ;
//   cote_sans_compte (bureau) : clic sur un lien d'une affiche de côté : le centre change, pathname « / », 0 balise ;
//   sans_sendbeacon : navigator.sendBeacon = undefined, clic sur un lien du centre (navigation annulée) : le clic arrive
//     à window non annulé, 0 balise, aucune exception.
// Le réseau est isolé : seules les requêtes vers le serveur local, data:, blob: et about: passent (le fetch Discord
// du chargement est bloqué, c'est attendu). Une exception JS non capturée fait échouer le cas.
// Code de sortie : 0 = tout passe, 1 = au moins un échec, 2 = Chrome introuvable, erreur du banc ou filtre vide.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { demarrerSession } from "../tests_patcher/test_navigateur.mjs";

const ICI = path.dirname(fileURLToPath(import.meta.url));
const RACINE_DEFAUT = path.resolve(ICI, "..", "..", "www");
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const plat = (s, n = 300) => { s = String(s ?? "").replace(/\s+/g, " ").trim(); return s.length > n ? s.slice(0, n) + "…" : s; };
const UA_MOBILE = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
const UA_BUREAU = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

function lireArgs(argv) {
  const a = {};
  for (let i = 0; i < argv.length; i++) {
    if (!argv[i].startsWith("--")) continue;
    const k = argv[i].slice(2);
    if (k === "garder") a[k] = true; else a[k] = argv[++i];
  }
  return a;
}

const JS_CENTRE = `(()=>{const l=[...document.querySelectorAll('#projsList > li')];return l.findIndex(x=>x.classList.contains('is-centre'))})()`;

// Cherche un point de l'affiche du centre dont l'élément touché est du genre voulu.
const jsViser = (kind) => `(async()=>{
  const L=document.getElementById('projsList');
  L.scrollIntoView({block:'center',behavior:'instant'});
  await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
  const C=L.querySelector('.proj.is-centre'); if(!C) return {erreur:'aucune affiche au centre'};
  const vw=innerWidth, vh=innerHeight, kind=${JSON.stringify(kind)};
  const bon=e=>{
    if(!e||!C.contains(e)||e===L||e===C) return false;
    if(kind==='image') return (e.tagName==='IMG'&&e.classList.contains('proj-bg'))||(e.tagName==='IMG'&&!!e.closest('.proj-cover'));
    if(kind==='texte') return !!e.closest('.syn,.credit');
    return !!e.closest('.actions a.btn');
  };
  const cands=[];
  const sel=kind==='texte'?['.syn','.credit']:kind==='bouton'?['.actions a.btn']:[null];
  for(const s of sel){
    if(s){const el=C.querySelector(s); if(!el) continue; const r=el.getBoundingClientRect();
      const x0=Math.max(r.left,0),x1=Math.min(r.right,vw),y0=Math.max(r.top,0),y1=Math.min(r.bottom,vh);
      if(x1>x0&&y1>y0) cands.push([(x0+x1)/2,(y0+y1)/2]);
    }
  }
  if(kind==='image'){const ci=C.querySelector('.proj-cover img');
    if(ci){const r=ci.getBoundingClientRect();
      for(const fx of [.95,.85,.7,.5])for(const fy of [.5,.3,.7]){const x=r.left+r.width*fx,y=r.top+r.height*fy; if(y>=0&&y<vh&&x>=0&&x<vw)cands.push([x,y]);}}
    const r=C.getBoundingClientRect();
    for(let fy=.05;fy<=.95;fy+=.05)for(const fx of [.5,.45,.55,.4,.6]){const x=vw*fx,y=r.top+r.height*fy; if(y>=0&&y<vh)cands.push([x,y]);}}
  let choisi=null,dernier=null;
  for(const [x,y] of cands){
    const e=document.elementFromPoint(x,y); dernier={tag:e&&e.tagName,cls:e&&e.className&&e.className.baseVal===undefined?e.className:'',x,y};
    if(bon(e)){choisi={x,y,tag:e.tagName,cls:String(e.className)};break;}
  }
  if(!choisi) return {erreur:'aucun point '+kind+' atteignable dans l affiche du centre (dernier : '+JSON.stringify(dernier)+')'};
  const h=document.elementFromPoint(choisi.x,choisi.y);
  const pb=[];
  if(choisi.x<0||choisi.x>=vw||choisi.y<0||choisi.y>=vh) pb.push('point hors de la fenêtre');
  if(choisi.x<vw*.3||choisi.x>vw*.7) pb.push('x hors de 30-70% de la largeur ('+Math.round(choisi.x)+'/'+vw+')');
  if(h===L||h.tagName==='LI') pb.push('élément touché = '+h.tagName);
  if(!C.contains(h)) pb.push('élément touché hors de l affiche du centre');
  return {x:choisi.x,y:choisi.y,tag:choisi.tag,cls:choisi.cls,pb};
})()`;

async function principal() {
  const a = lireArgs(process.argv.slice(2));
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
    const balises = [];
    const URL_CLIC = S.base + "/clic.php";
    S.page.ecouter((m, p) => {
      if (m === "Page.loadEventFired" && chargee) chargee();
      else if (m === "Fetch.requestPaused") {
        const u = p.request.url;
        if (p.request.method === "POST" && u === URL_CLIC) {
          balises.push({ url: u, corps: p.request.postData ?? "" });
          P("Fetch.fulfillRequest", { requestId: p.requestId, responseCode: 204, responseHeaders: [] }).catch(() => {});
          return;
        }
        const ok = u.startsWith(S.base + "/") || u.startsWith("data:") || u.startsWith("blob:") || u.startsWith("about:");
        (ok ? P("Fetch.continueRequest", { requestId: p.requestId }) : P("Fetch.failRequest", { requestId: p.requestId, errorReason: "BlockedByClient" })).catch(() => {});
      }
    });
    await P("Fetch.enable", { patterns: [{ urlPattern: "*" }] });
    await P("Page.addScriptToEvaluateOnNewDocument", { source: `(()=>{window.__balises=[];if(navigator.sendBeacon){const o=navigator.sendBeacon.bind(navigator);navigator.sendBeacon=function(u,d){try{window.__balises.push([String(u),d])}catch(_){}return o(u,d)}}})()` });

    let relache = 0;
    const centre = () => S.eval(JS_CENTRE);
    async function ouvrir(chemin) {
      const p = new Promise((r) => { chargee = r; });
      await P("Page.navigate", { url: S.base + chemin });
      await Promise.race([p, dormir(15000)]);
      chargee = null;
      for (let i = 0; i < 100; i++) {
        try { if (await S.eval(`!!document.querySelector('#projsList.pile .proj.is-centre')`)) return; } catch { /* navigation en cours */ }
        await dormir(100);
      }
      throw new Error("le carrousel ne s'est pas initialisé");
    }
    let profilActif = null;
    async function profil(nom) {
      if (profilActif === nom) return;
      if (nom === "mobile") {
        await P("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 3, mobile: true });
        await P("Emulation.setUserAgentOverride", { userAgent: UA_MOBILE });
        await P("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 1 });
      } else {
        await P("Emulation.setTouchEmulationEnabled", { enabled: false });
        await P("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
        await P("Emulation.setUserAgentOverride", { userAgent: UA_BUREAU });
      }
      profilActif = nom;
      await ouvrir("/");
    }
    async function viser(kind) {
      const r = await S.eval(jsViser(kind));
      if (r.erreur) throw new Error("précondition : " + r.erreur);
      if (r.pb.length) throw new Error("précondition : " + r.pb.join(", "));
      return r;
    }
    async function stable() {
      let der = await centre(), depuis = Date.now();
      const t0 = Date.now();
      while (Date.now() - depuis < 700 && Date.now() - t0 < 3000) {
        await dormir(100);
        const c = await centre();
        if (c !== der) { der = c; depuis = Date.now(); }
      }
      const reste = relache + 450 - Date.now();
      if (reste > 0) await dormir(reste);
      return der;
    }
    async function glisserTactile(x, y, dx, dy, pas, attente) {
      await P("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y, id: 1 }] });
      await dormir(30);
      for (let i = 1; i <= pas; i++) {
        await P("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x + dx * i, y: y + dy * i, id: 1 }] });
        await dormir(attente);
      }
      await P("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      relache = Date.now();
    }
    const chemin = () => S.eval("location.pathname");
    const razBalises = () => { balises.length = 0; };
    const verifSans = (ec) => { if (balises.length) ec.push(`${balises.length} balise(s) reçue(s), 0 attendue`); };
    // point cliquable d'un lien : sel dans la carte désignée (centre ou côté)
    const jsLien = (sel, cote) => `(async()=>{
      const L=document.getElementById('projsList');
      L.scrollIntoView({block:'center',behavior:'instant'});
      await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
      const cartes=[...L.querySelectorAll('.proj')].filter(c=>${cote ? "!c.classList.contains('is-centre')" : "c.classList.contains('is-centre')"});
      for(const c of cartes){
        for(const a of c.querySelectorAll(${JSON.stringify(sel)})){
          const r=a.getBoundingClientRect();
          const x0=Math.max(r.left,0),x1=Math.min(r.right,innerWidth),y0=Math.max(r.top,0),y1=Math.min(r.bottom,innerHeight);
          if(x1<=x0||y1<=y0) continue;
          const x=(x0+x1)/2,y=(y0+y1)/2,h=document.elementFromPoint(x,y);
          if(h&&a.contains(h)) return {x,y,clic:a.dataset.clic||null,href:a.href};
        }
      }
      return {erreur:'aucun lien '+${JSON.stringify(sel)}+' atteignable'};
    })()`;
    async function cliquerSouris(x, y) {
      await P("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
      await P("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", buttons: 1, clickCount: 1 });
      await P("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", buttons: 0, clickCount: 1 });
      relache = Date.now();
    }
    const ANNULER = `window.__clic=null;window.addEventListener('click',e=>{window.__clic={href:e.target.closest('a')&&e.target.closest('a').href,dp:e.defaultPrevented};e.preventDefault()})`;

    // glisser vers la gauche : l'affiche du centre doit passer à (avant+1)%4
    async function casSwipe(kind, pasN, dx, attente, extra) {
      await profil("mobile");
      await stable();
      const avant = await centre();
      const pt = await viser(kind);
      razBalises();
      const total = Math.abs(pasN * dx);
      if (extra && (total < 40 || total > 97)) throw new Error("parcours hors de 40-97 px : " + total);
      await glisserTactile(pt.x, pt.y, dx, 0, pasN, attente);
      const apres = await stable();
      const ec = [];
      if ((apres - avant + 4) % 4 !== 1) ec.push(`centre ${avant} -> ${apres}, +1 attendu`);
      if ((await chemin()) !== "/") ec.push("pathname = " + (await chemin()));
      verifSans(ec);
      return { ec, detail: `départ ${pt.tag}.${plat(pt.cls, 30)} (${Math.round(pt.x)},${Math.round(pt.y)}), ${pasN} pas de ${dx} px, centre ${avant} -> ${apres}` };
    }

    const CAS = [
      ["lent_texte", () => casSwipe("texte", 40, -3.5, 16)],
      ["lent_image", () => casSwipe("image", 40, -3.5, 16)],
      ["lent_bouton", () => casSwipe("bouton", 40, -3.5, 16)],
      ["rapide", () => casSwipe("texte", 12, -6, 4, true)],
      ["vertical", async () => {
        await profil("mobile");
        await stable();
        const pt = await viser("texte");
        const avant = await centre();
        const mesure = () => S.eval("({y:scrollY,max:document.documentElement.scrollHeight-innerHeight})");
        const m0 = await mesure();
        razBalises();
        const ec = [];
        let sens = m0.y + 260 <= m0.max ? -1 : 1;
        let info = "";
        let m1 = m0;
        for (const [pasN, attente] of [[30, 16], [60, 24]]) {
          await glisserTactile(pt.x, pt.y, 0, sens * 8, pasN, attente);
          await dormir(500);
          m1 = await mesure();
          if (Math.abs(m1.y - m0.y) > 50) break;
          info += ` (swipe ${pasN} pas sans défilement)`;
        }
        if (Math.abs(m1.y - m0.y) <= 50) {
          // repli : geste de défilement synthétique, sur l'affiche
          const pt2 = await viser("texte");
          await P("Input.synthesizeScrollGesture", { x: pt2.x, y: pt2.y, yDistance: sens * 240, gestureSourceType: "touch", speed: 600 });
          await dormir(500);
          m1 = await mesure();
          info += " (repli synthesizeScrollGesture)";
        }
        const apres = await centre();
        if (Math.abs(m1.y - m0.y) <= 50) ec.push(`scrollY ${m0.y} -> ${m1.y}, défilement > 50 attendu`);
        if (apres !== avant) ec.push(`centre ${avant} -> ${apres}, inchangé attendu`);
        if ((await chemin()) !== "/") ec.push("pathname = " + (await chemin()));
        verifSans(ec);
        return { ec, detail: `scrollY ${m0.y} -> ${m1.y}, centre ${avant} -> ${apres}${info}` };
      }],
      ["souris_glisser", async () => {
        await profil("bureau");
        await stable();
        const avant = await centre();
        const pt = await viser("image");
        razBalises();
        await P("Input.dispatchMouseEvent", { type: "mouseMoved", x: pt.x, y: pt.y });
        await P("Input.dispatchMouseEvent", { type: "mousePressed", x: pt.x, y: pt.y, button: "left", buttons: 1, clickCount: 1 });
        for (let i = 1; i <= 20; i++) {
          await P("Input.dispatchMouseEvent", { type: "mouseMoved", x: pt.x - 10 * i, y: pt.y, button: "left", buttons: 1 });
          await dormir(16);
        }
        await P("Input.dispatchMouseEvent", { type: "mouseReleased", x: pt.x - 200, y: pt.y, button: "left", buttons: 0, clickCount: 1 });
        relache = Date.now();
        const apres = await stable();
        const ec = [];
        if ((apres - avant + 4) % 4 !== 1) ec.push(`centre ${avant} -> ${apres}, +1 attendu`);
        if ((await chemin()) !== "/") ec.push("pathname = " + (await chemin()));
        verifSans(ec);
        return { ec, detail: `1280x800, 20 pas de -10 px, centre ${avant} -> ${apres}` };
      }],
      ["fleche_suivant", async () => {
        await profil("bureau");
        await stable();
        const avant = await centre();
        await viser("texte");
        const b = await S.eval(`(()=>{const e=document.querySelector('button[data-projs="1"]');const r=e.getBoundingClientRect();const h=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return {x:r.left+r.width/2,y:r.top+r.height/2,w:r.width,h:r.height,hit:!!h&&(h===e||e.contains(h))}})()`);
        const ec = [];
        if (!(b.w > 0)) throw new Error("précondition : flèche suivant invisible (largeur " + b.w + ")");
        if (!b.hit) throw new Error("précondition : la flèche n'est pas l'élément touché au centre du bouton");
        razBalises();
        await P("Input.dispatchMouseEvent", { type: "mouseMoved", x: b.x, y: b.y });
        await P("Input.dispatchMouseEvent", { type: "mousePressed", x: b.x, y: b.y, button: "left", buttons: 1, clickCount: 1 });
        await P("Input.dispatchMouseEvent", { type: "mouseReleased", x: b.x, y: b.y, button: "left", buttons: 0, clickCount: 1 });
        relache = Date.now();
        const apres = await stable();
        if ((apres - avant + 4) % 4 !== 1) ec.push(`centre ${avant} -> ${apres}, +1 attendu`);
        verifSans(ec);
        return { ec, detail: `flèche en (${Math.round(b.x)},${Math.round(b.y)}), centre ${avant} -> ${apres}` };
      }],
      ["touche_droite", async () => {
        await profil("bureau");
        await stable();
        const avant = await centre();
        await viser("texte");
        await S.eval("document.getElementById('projsList').focus({preventScroll:true})");
        razBalises();
        const ev = { key: "ArrowRight", code: "ArrowRight", windowsVirtualKeyCode: 39, nativeVirtualKeyCode: 39 };
        await P("Input.dispatchKeyEvent", { type: "keyDown", ...ev });
        await P("Input.dispatchKeyEvent", { type: "keyUp", ...ev });
        relache = Date.now();
        const apres = await stable();
        const ec = [];
        if ((apres - avant + 4) % 4 !== 1) ec.push(`centre ${avant} -> ${apres}, +1 attendu`);
        verifSans(ec);
        return { ec, detail: `ArrowRight, centre ${avant} -> ${apres}` };
      }],
      ["tap_lien", async () => {
        profilActif = null;
        await profil("mobile");
        await stable();
        // un glisser amène l'affiche 1 (« Voir le projet », smt2/) au centre
        const pt0 = await viser("texte");
        await glisserTactile(pt0.x, pt0.y, -3.5, 0, 40, 16);
        const avant = await stable();
        if (avant !== 1) throw new Error("précondition : l'affiche 1 n'est pas au centre (" + avant + ")");
        const lien = await S.eval(`(()=>{const a=document.querySelector('.is-centre .actions a.btn-heart');return a?{href:a.href,texte:a.textContent.trim(),mem:new URL(a.href).origin===location.origin}:null})()`);
        if (!lien) throw new Error("précondition : lien .btn-heart absent");
        if (!lien.mem) throw new Error("précondition : lien externe " + lien.href);
        await S.eval(`window.__clic=null;window.addEventListener('click',e=>{window.__clic={href:e.target.closest('a')&&e.target.closest('a').href,dp:e.defaultPrevented}})`);
        const pt = await viser("bouton");
        razBalises();
        await P("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: pt.x, y: pt.y, id: 1 }] });
        await dormir(60);
        await P("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
        const ec = [];
        let preuve = null, clic = null;
        const t0 = Date.now();
        while (Date.now() - t0 < 3000) {
          try {
            const p = await chemin();
            if (p.endsWith("/smt2/")) { preuve = "navigation vers " + p; break; }
            clic = await S.eval("window.__clic");
          } catch { /* navigation en cours */ }
          await dormir(100);
        }
        if (!preuve) {
          if (clic && clic.dp === false && clic.href === lien.href) preuve = "clic non annulé sur " + clic.href + " (sans navigation)";
          else ec.push("ni navigation vers /smt2/ ni clic non annulé (clic : " + JSON.stringify(clic) + ")");
        }
        await dormir(300);
        return { ec, detail: `${lien.texte} -> ${lien.href} ; preuve : ${preuve || "aucune"} ; balises ${balises.length}` };
      }],
      ["clic_compte", async () => {
        profilActif = null;
        await profil("mobile");
        await stable();
        const pt0 = await viser("texte");
        await glisserTactile(pt0.x, pt0.y, -3.5, 0, 40, 16);
        const avant = await stable();
        if (avant !== 1) throw new Error("précondition : l'affiche 1 n'est pas au centre (" + avant + ")");
        const cl = await S.eval(`document.querySelector('.is-centre .actions a.btn-heart')?.dataset.clic`);
        await S.eval(ANNULER);
        const pt = await viser("bouton");
        razBalises();
        await P("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: pt.x, y: pt.y, id: 1 }] });
        await dormir(60);
        await P("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
        const t0 = Date.now();
        while (!balises.length && Date.now() - t0 < 3000) await dormir(50);
        const ec = [];
        const n1 = balises.length;
        await dormir(700);
        const n2 = balises.length;
        if (n1 !== 1) ec.push(n1 + " balise(s) en 3 s, 1 attendue");
        if (n2 !== 1) ec.push(n2 + " balise(s) 700 ms plus tard, 1 attendue");
        const b = balises[0];
        if (b && b.corps !== "smt2:bouton") ec.push("corps = " + JSON.stringify(b.corps));
        if (b && !/\/clic\.php$/.test(b.url)) ec.push("url = " + b.url);
        if (cl !== "smt2:bouton") ec.push("data-clic = " + cl);
        const vue = await S.eval("window.__balises.length");
        if (vue !== 1) ec.push("sendBeacon appelé " + vue + " fois côté page");
        return { ec, detail: `data-clic ${cl}, balises ${n1} puis ${n2}, corps ${JSON.stringify(b && b.corps)}` };
      }],
      ["clic_fiche", async () => {
        profilActif = null;
        await profil("bureau");
        await stable();
        const l = await S.eval(jsLien("a.btn-line", false));
        if (l.erreur) throw new Error("précondition : " + l.erreur);
        await S.eval(ANNULER);
        razBalises();
        await cliquerSouris(l.x, l.y);
        const t0 = Date.now();
        while (!balises.length && Date.now() - t0 < 3000) await dormir(50);
        await dormir(700);
        const ec = [];
        if (balises.length !== 1) ec.push(balises.length + " balise(s), 1 attendue");
        const b = balises[0];
        if (b && !b.corps.endsWith(":fiche")) ec.push("corps = " + JSON.stringify(b.corps));
        if (b && b.corps !== l.clic) ec.push(`corps ${JSON.stringify(b.corps)} != data-clic ${l.clic}`);
        if (b && !/\/clic\.php$/.test(b.url)) ec.push("url = " + b.url);
        return { ec, detail: `data-clic ${l.clic}, ${balises.length} balise(s), corps ${JSON.stringify(b && b.corps)}` };
      }],
      ["cote_sans_compte", async () => {
        profilActif = null;
        await profil("bureau");
        await stable();
        const avant = await centre();
        const l = await S.eval(jsLien("a[data-clic]", true));
        if (l.erreur) throw new Error("précondition : " + l.erreur);
        razBalises();
        await cliquerSouris(l.x, l.y);
        const apres = await stable();
        await dormir(700);
        const ec = [];
        if (apres === avant) ec.push(`centre inchangé (${avant})`);
        if ((await chemin()) !== "/") ec.push("pathname = " + (await chemin()));
        verifSans(ec);
        return { ec, detail: `lien de côté ${l.clic}, centre ${avant} -> ${apres}` };
      }],
      ["sans_sendbeacon", async () => {
        profilActif = null;
        await profil("bureau");
        await stable();
        const l = await S.eval(jsLien("a[data-clic]", false));
        if (l.erreur) throw new Error("précondition : " + l.erreur);
        await S.eval(`navigator.sendBeacon=undefined`);
        const ok = await S.eval(`navigator.sendBeacon===undefined`);
        if (!ok) throw new Error("précondition : sendBeacon n'a pas pu être retiré");
        await S.eval(ANNULER);
        S.exceptions.splice(0);
        razBalises();
        await cliquerSouris(l.x, l.y);
        await dormir(1000);
        const clic = await S.eval("window.__clic");
        const ec = [];
        if (!clic) ec.push("le clic n'est pas arrivé à window");
        else if (clic.dp !== false) ec.push("clic annulé avant d'arriver à window (dp = " + clic.dp + ")");
        verifSans(ec);
        return { ec, detail: `sendBeacon retiré, lien ${l.clic}, clic ${JSON.stringify(clic)}, ${balises.length} balise(s)` };
      }],
    ];

    const filtre = a.filtre ? new RegExp(a.filtre) : null;
    const cas = CAS.filter(([nom]) => !filtre || filtre.test(nom));
    if (!cas.length) { console.log("Aucun cas ne correspond au filtre."); return 2; }
    await profil("mobile");
    S.exceptions.splice(0);
    for (const [nom, f] of cas) {
      let res;
      try { res = await f(); } catch (e) { res = { ec: ["erreur du banc : " + plat(e.message, 300)], detail: "" }; }
      const ex = S.exceptions.splice(0);
      if (ex.length) res.ec.push("exception(s) non capturée(s) : " + ex.join(" || "));
      n++;
      if (res.ec.length) echecs++;
      console.log(`[${res.ec.length ? "ECHEC" : "OK"}] ${nom} | ${plat(res.detail, 420)}${res.ec.length ? " | " + res.ec.join("; ") : ""}`);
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
