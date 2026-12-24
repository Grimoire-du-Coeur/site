// Test de bout en bout de la vraie page www/patcher/index.html dans Chrome headless (aucune dépendance npm).
//
//   node tools/tests_patcher/test_navigateur.mjs [--filtre <regex>] [--fixtures <dossier>] [--travail <dossier>]
//        [--racine <dossier www>] [--journal-worker] [--garder] [--page fr|en]
//   Mode manuel ISO (jamais par défaut, jamais en CI) :
//        --iso <jeu.iso> --xdelta <patch.xdelta> [--mauvais-jeu <autre.iso>] --travail <dossier>
//
// La page est servie en http://127.0.0.1 (OPFS exige un contexte sécurisé, jamais file://).
// Les fichiers entrent par DOM.setFileInputFiles (chemins absolus, sans copie) et sortent par
// Browser.setDownloadBehavior (allowAndName), hachés en flux. Code de sortie : 0 = tout passe,
// 1 = au moins un échec, 2 = Chrome introuvable ou erreur du banc.
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import http from "node:http";
import net from "node:net";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const ICI = path.dirname(fileURLToPath(import.meta.url));
const RACINE_DEFAUT = path.resolve(ICI, "..", "..", "www");
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const WIN = process.platform === "win32";

// ---------- langues : page, regex des messages (français du manifeste -> anglais), titres ----------
const MOTS_VIDES = /(?<![\p{L}\p{N}_])(le|la|les|des|votre|fichier)(?![\p{L}\p{N}_])/giu;
const MARQUE = "Le Grimoire du Cœur";
const RX_WORKER_MAUVAISE_SOURCE = "ne correspond pas [àa] ce patch";
const LANGUES = {
  fr: {
    page: "/patcher/index.html",
    rx: {},
    noteTitre: /^Patch appliqu[ée], mais le jeu semble diff[ée]rent/,
    noteTexte: /ne permet pas de v[ée]rifier/,
    grosTitre: "Fichier volumineux",
  },
  en: {
    page: "/en/patcher/index.html",
    rx: {
      "attend une autre version du jeu \\(CRC32": /expects a different version of the game \(expected CRC32/,
      "attend une autre version du jeu \\(taille": /expects a different version of the game \(expected size/,
      "attend une autre version du jeu \\(MD5": /expects a different version of the game \(expected MD5/,
      "corrompu ou incomplet": /damaged or incomplete/,
      "n.est pas un patch g[ée]r[ée]": /is not a supported patch/,
      "est une archive": /is an archive/,
      "ISO compress[ée]e": /compressed ISO/,
      "est vide \\(0 octet\\)": /is empty \(0 bytes\)/,
      "est un patch, pas un jeu": /is a patch, not a game/,
      "ressemble [àa] un jeu, pas [àa] un patch": /looks like a game, not a patch/,
      "n.est pas un patch .+ valide": /is not a valid .+ patch/,
      [RX_WORKER_MAUVAISE_SOURCE]: /does not match this patch/,
    },
    noteTitre: /^Patch applied, but the game looks different/,
    noteTexte: /does not allow checking/,
    grosTitre: "Large file",
  },
};

// ---------- utilitaires ----------
// fetch (undici) plante sur les connexions coupées au démarrage : http natif, JSON ou statut.
function requete(url) {
  return new Promise((res, rej) => {
    const r = http.get(url, { agent: false }, (m) => {
      const bouts = [];
      m.on("data", (c) => bouts.push(c));
      m.on("end", () => res({ ok: m.statusCode === 200, corps: Buffer.concat(bouts).toString("utf8") }));
      m.on("error", rej);
    });
    r.on("error", rej);
    r.setTimeout(3000, () => r.destroy(new Error("délai")));
  });
}

export function portLibre() {
  return new Promise((res, rej) => {
    const s = net.createServer();
    s.on("error", rej);
    s.listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => res(p)); });
  });
}

function tuer(pid) {
  if (!pid) return;
  try {
    if (WIN) spawnSync("taskkill", ["/pid", String(pid), "/T", "/F"], { stdio: "ignore" });
    else process.kill(pid, "SIGKILL");
  } catch { /* déjà mort */ }
}

export function hacher(fichier) {
  return new Promise((res, rej) => {
    const h = createHash("sha256");
    let crc = 0, taille = 0;
    const s = fs.createReadStream(fichier);
    s.on("data", (c) => { h.update(c); crc = zlib.crc32(c, crc); taille += c.length; });
    s.on("end", () => res({ sha: h.digest("hex"), crc: (crc >>> 0).toString(16).toUpperCase().padStart(8, "0"), taille }));
    s.on("error", rej);
  });
}

function trouverChrome() {
  const cands = [];
  if (process.env.CHROME) cands.push(process.env.CHROME);
  cands.push("C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe");
  for (const c of cands) if (fs.existsSync(c)) return c;
  const exts = WIN ? [".exe", ""] : [""];
  for (const nom of ["google-chrome", "chromium"]) {
    for (const d of (process.env.PATH || "").split(path.delimiter)) {
      for (const e of exts) { const p = path.join(d, nom + e); if (d && fs.existsSync(p)) return p; }
    }
  }
  return null;
}

function plat(s, n = 300) {
  s = String(s ?? "").replace(/\s+/g, " ").trim();
  return s.length > n ? s.slice(0, n) + "…" : s;
}

// ---------- client CDP minimal ----------
async function connecter(url) {
  const ws = new WebSocket(url);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = () => j(new Error("WebSocket CDP : connexion impossible")); });
  let id = 0;
  const attente = new Map();
  const ecouteurs = [];
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && attente.has(m.id)) {
      const { res, rej } = attente.get(m.id);
      attente.delete(m.id);
      m.error ? rej(new Error(m.error.message || JSON.stringify(m.error))) : res(m.result);
      return;
    }
    if (m.method) for (const f of ecouteurs) f(m.method, m.params);
  };
  return {
    send: (method, params = {}) => new Promise((res, rej) => {
      const i = ++id; attente.set(i, { res, rej });
      ws.send(JSON.stringify({ id: i, method, params }));
    }),
    ecouter: (f) => ecouteurs.push(f),
    fermer: () => { try { ws.close(); } catch { /* rien */ } },
  };
}

const JS_ETAT = `(()=>{const q=i=>document.getElementById(i);const vis=e=>!!e&&getComputedStyle(e).display!=='none';
const a=q('patcherAlert');if(!a||!q('btnApplyPatch'))return {pret:false};
return {pret:true,alerte:vis(a),classes:a.className,titre:q('patcherAlertTitle').textContent,
texte:q('patcherAlertMsg').innerText,progres:vis(q('patcherProgress')),spinner:vis(q('btnApplySpinner')),
bouton:q('btnApplyPatch').disabled?'desactive':'actif'}})()`;

const JS_JOURNAL = `(()=>{const W=window.Worker;
const F=function(u,o){const w=new W(u,o);w.addEventListener('message',e=>{const d=e.data||{};
console.log('WKJ '+JSON.stringify({final:d.final,error:d.error,errorCode:d.errorCode,errorMessage:d.errorMessage,totalSize:d.totalSize}))});
w.addEventListener('error',e=>console.log('WKJ '+JSON.stringify({erreurWorker:String(e.message||'')})));return w};
F.prototype=W.prototype;window.Worker=F})();`;

// CRC32 en flux dans la page (repli quand le téléchargement de 1 Go n'est pas capturable).
const JS_CRC_BLOB = `(async()=>{const a=document.querySelector('#patcherAlertMsg a[download]');
if(!a)return {erreur:'aucun lien Télécharger à nouveau'};
const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0}
const r=await fetch(a.href);const rd=r.body.getReader();let crc=0xFFFFFFFF,n=0;
for(;;){const {done,value}=await rd.read();if(done)break;n+=value.length;for(let i=0;i<value.length;i++)crc=t[(crc^value[i])&255]^(crc>>>8)}
return {taille:n,crc:(((crc^0xFFFFFFFF)>>>0).toString(16).toUpperCase().padStart(8,'0'))}})()`;

// ---------- session : serveur, Chrome, travail ----------
export async function demarrerSession(opt = {}) {
  const racine = path.resolve(opt.racine || RACINE_DEFAUT);
  const travailFourni = !!opt.travail;
  const travail = path.resolve(opt.travail || fs.mkdtempSync(path.join(os.tmpdir(), "patcher_nav_")));
  fs.mkdirSync(travail, { recursive: true });
  const dl = path.join(travail, "dl");
  const profil = path.join(travail, "profil");
  fs.mkdirSync(dl, { recursive: true });
  const crees = [dl, profil];
  const pids = [];
  const S = { racine, travail, dl, profil, crees, pids, travailFourni, exceptions: [], erreursConsole: [], journal: [], downloads: [],
    lang: "fr", L: LANGUES.fr, shaWorker: {}, shaSansExp: new Map(), pagePath: LANGUES.fr.page, fichiersVus: [], violationsReseau: [], violationsServeur: [] };

  const chromeExe = trouverChrome();
  if (!chromeExe) { const e = new Error("Chrome introuvable"); e.code = "CHROME"; throw e; }

  S.nettoyer = () => {
    if (S.fini) return;
    S.fini = true;
    try { S.page?.fermer(); S.nav?.fermer(); } catch { /* rien */ }
    for (const p of pids) tuer(p);
    if (!opt.garder) {
      for (const d of crees) {
        for (let i = 0; i < 10; i++) {
          try { fs.rmSync(d, { recursive: true, force: true }); break; } catch { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 300); }
        }
      }
      try { fs.rmdirSync(travail); } catch { /* non vide ou fourni avec d'autres fichiers : on le laisse */ }
    }
  };
  process.on("exit", S.nettoyer);
  process.on("SIGINT", () => { S.nettoyer(); process.exit(130); });
  process.on("SIGTERM", () => { S.nettoyer(); process.exit(143); });

  // serveur
  const portHttp = await portLibre();
  const py = spawn(WIN ? "python" : "python3", ["-m", "http.server", String(portHttp), "--bind", "127.0.0.1"], { cwd: racine, stdio: ["ignore", "ignore", "pipe"] });
  pids.push(py.pid);
  S.base = `http://127.0.0.1:${portHttp}`;
  // journal d'accès de http.server (stderr) : toute ligne de requête autre que GET est une violation (couvre le worker).
  let reste = "";
  py.stderr.on("data", (c) => {
    reste += c.toString("utf8");
    const lignes = reste.split("\n");
    reste = lignes.pop();
    for (const l of lignes) {
      const m = /^\S+ - - \[[^\]]*\] "(.*)" (\d+|-)/.exec(l);
      if (m && !/^GET /.test(m[1])) S.violationsServeur.push(plat(l, 160));
    }
  });
  let pret = false;
  for (let i = 0; i < 80 && !pret; i++) {
    try { pret = (await requete(S.base + "/patcher/index.html")).ok; } catch { /* pas encore */ }
    if (!pret) await dormir(100);
  }
  if (!pret) throw new Error("serveur HTTP local injoignable");

  // Chrome
  const portCdp = await portLibre();
  const ch = spawn(chromeExe, ["--headless=new", `--remote-debugging-port=${portCdp}`, `--user-data-dir=${profil}`,
    "--no-first-run", "--disable-gpu", "--mute-audio", "about:blank"], { stdio: "ignore" });
  pids.push(ch.pid);
  let cibles, version;
  for (let i = 0; i < 150; i++) {
    try {
      version = JSON.parse((await requete(`http://127.0.0.1:${portCdp}/json/version`)).corps);
      cibles = JSON.parse((await requete(`http://127.0.0.1:${portCdp}/json`)).corps);
      if (cibles.some((t) => t.type === "page")) break;
    } catch { /* pas encore */ }
    await dormir(100);
  }
  const cible = cibles && cibles.find((t) => t.type === "page");
  if (!cible) throw new Error("Chrome n'a pas démarré (aucune page)");
  S.versionChrome = version.Browser;
  S.nav = await connecter(version.webSocketDebuggerUrl);
  S.page = await connecter(cible.webSocketDebuggerUrl);

  S.nav.ecouter((m, p) => {
    if (m === "Browser.downloadWillBegin") S.downloads.push({ guid: p.guid, nom: p.suggestedFilename, etat: "inProgress", recu: 0 });
    else if (m === "Browser.downloadProgress") {
      const d = S.downloads.find((x) => x.guid === p.guid);
      if (d) { d.etat = p.state; d.recu = p.receivedBytes; d.total = p.totalBytes; if (p.filePath) d.chemin = p.filePath; }
    }
  });
  let chargee = null;
  S.page.ecouter((m, p) => {
    if (m === "Page.loadEventFired" && chargee) chargee();
    else if (m === "Network.requestWillBeSent") {
      const r = p.request;
      const permis = r.url.startsWith(S.base + "/") || r.url.startsWith("blob:") || r.url.startsWith("data:") || r.url === "about:blank";
      if (r.method !== "GET" || !permis) S.violationsReseau.push(`${r.method} ${plat(r.url, 120)}`);
    } else if (m === "Runtime.exceptionThrown") {
      const d = p.exceptionDetails;
      S.exceptions.push(plat((d.exception?.description || d.text) + (d.url ? " @ " + d.url : ""), 300));
    } else if (m === "Runtime.consoleAPICalled") {
      const txt = p.args.map((a) => a.value ?? a.description ?? "").join(" ");
      if (txt.startsWith("WKJ ")) { try { S.journal.push(JSON.parse(txt.slice(4))); } catch { /* ignoré */ } }
      else if (p.type === "error") S.erreursConsole.push(plat(txt, 200));
    }
  });
  await S.page.send("Runtime.enable");
  await S.page.send("Page.enable");
  await S.page.send("Network.enable");
  await S.page.send("Network.setBypassServiceWorker", { bypass: true });
  await S.page.send("Network.setCacheDisabled", { cacheDisabled: true });
  await S.nav.send("Browser.setDownloadBehavior", { behavior: "allowAndName", downloadPath: dl, eventsEnabled: true });
  if (opt.journalWorker) await S.page.send("Page.addScriptToEvaluateOnNewDocument", { source: JS_JOURNAL });

  S.ouvrir = async () => {
    S.downloads.length = 0;
    S.journal.length = 0;
    S.fichiersVus.length = 0;
    const p = new Promise((r) => { chargee = r; });
    await S.page.send("Page.navigate", { url: S.base + S.pagePath });
    await Promise.race([p, dormir(15000)]);
    chargee = null;
    for (let i = 0; i < 50; i++) { if ((await S.etat()).pret) return; await dormir(100); }
    throw new Error("la page du patcheur ne s'est pas chargée");
  };
  S.etat = async () => {
    try {
      const r = await S.page.send("Runtime.evaluate", { expression: JS_ETAT, returnByValue: true });
      return r.result.value || { pret: false };
    } catch { return { pret: false }; }
  };
  S.eval = async (expr) => {
    const r = await S.page.send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  S.fichier = async (idInput, chemin) => {
    S.fichiersVus.push(path.basename(chemin));
    const o = await S.page.send("Runtime.evaluate", { expression: `document.getElementById(${JSON.stringify(idInput)})` });
    await S.page.send("DOM.setFileInputFiles", { files: [path.resolve(chemin)], objectId: o.result.objectId });
  };
  // Mots français visibles dans <main> (page anglaise) : noms de fichiers et marque exacte retirés.
  S.motsFrancais = async () => {
    const textes = await S.eval(JS_TEXTES_MAIN);
    const noms = [...S.fichiersVus].sort((x, y) => y.length - x.length);
    const trouves = [];
    for (let t of textes) {
      t = t.split(MARQUE).join(" ");
      for (const n of noms) t = t.split(n).join(" ");
      for (const m of t.matchAll(MOTS_VIDES)) trouves.push(`« ${m[0].toLowerCase()} » dans « ${plat(t, 90)} »`);
    }
    return [...new Set(trouves)];
  };
  S.attendreBouton = async (ms) => {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) { if ((await S.etat()).bouton === "actif") return true; await dormir(100); }
    return false;
  };

  // Applique un patch (jeu + patch) et attend l'état final ou le délai dur.
  S.appliquer = async (rom, patch, { delai = 30000, repliBlob = false } = {}) => {
    const t0 = Date.now();
    const R = { duree: 0, delaiDepasse: false, titresVus: [], etat: null, downloads: [], repli: null, pret: true, mots: [] };
    await S.ouvrir();
    await S.fichier("inputRom", rom);
    await S.fichier("inputPatch", patch);
    R.pret = await S.attendreBouton(15000);
    if (S.lang === "en") R.mots.push(...(await S.motsFrancais()).map((x) => "[fichiers choisis] " + x));
    if (!R.pret) { R.etat = await S.etat(); R.duree = Date.now() - t0; return R; }
    await S.eval(`document.getElementById('btnApplyPatch').click()`);
    let dernier = null, stable = 0;
    while (Date.now() - t0 < delai) {
      const e = await S.etat();
      if (e.alerte && !R.titresVus.includes(e.titre)) R.titresVus.push(e.titre);
      const final = e.alerte && !e.spinner && e.titre !== S.L.grosTitre;
      stable = final && dernier && dernier.texte === e.texte && dernier.titre === e.titre ? stable + 1 : 0;
      dernier = e;
      if (stable >= 2) break;
      await dormir(250);
    }
    R.etat = dernier || (await S.etat());
    const fini = stable >= 2;
    R.delaiDepasse = !fini;
    if (fini) {
      await dormir(700);
      if (S.lang === "en") R.mots.push(...(await S.motsFrancais()).map((x) => "[état final] " + x));
      const succes = /alert-success/.test(R.etat.classes);
      if (succes && repliBlob && !S.downloads.length) {
        for (let i = 0; i < 120 && !S.downloads.length; i++) await dormir(250);
        if (!S.downloads.length) {
          try { R.repli = await S.eval(JS_CRC_BLOB); } catch (e) { R.repli = { erreur: e.message }; }
        }
      }
      while (S.downloads.some((d) => d.etat === "inProgress") && Date.now() - t0 < delai) await dormir(300);
    }
    R.downloads = S.downloads.map((d) => ({ ...d }));
    for (const d of R.downloads) {
      if (d.etat === "completed") {
        const f = d.chemin && fs.existsSync(d.chemin) ? d.chemin : path.join(dl, d.guid);
        if (fs.existsSync(f)) { Object.assign(d, await hacher(f)); fs.rmSync(f, { force: true }); }
      }
    }
    R.duree = Date.now() - t0;
    R.etat = { ...R.etat, ...(R.delaiDepasse ? {} : {}) };
    return R;
  };
  return S;
}

// ---------- cas de test ----------
const BRUT = /Error|undefined|NaN|\[object|exception|failed|cannot|code \?|[•·]|source file|checksum|decoder|too short|invalid input/i;

const JS_TEXTES_MAIN = `(()=>{const m=document.querySelector('main');if(!m)return [];const out=[];
const w=document.createTreeWalker(m,NodeFilter.SHOW_TEXT);
for(let n;(n=w.nextNode());){const t=n.nodeValue.replace(/\\s+/g,' ').trim();if(!t)continue;const e=n.parentElement;
if(!e||e.closest('script,style,noscript,template'))continue;if(!e.getClientRects().length)continue;
const cs=getComputedStyle(e);if(cs.visibility==='hidden'||cs.display==='none')continue;out.push(t)}
return out})()`;

// Regex attendue dans la langue de la page courante (le manifeste porte la regex française).
function rxLangue(S, extra, echecs) {
  if (S.lang === "fr") return new RegExp(extra);
  const en = S.L.rx[extra];
  if (!en) echecs.push("regex française sans équivalent anglais : " + extra);
  return en || null;
}

// ---------- cas « worker » : VCDIFF encodé à la main, bâti dans le dossier de travail ----------
function adler32(b) {
  let a = 1, s = 0;
  for (const x of b) { a = (a + x) % 65521; s = (s + a) % 65521; }
  return ((s << 16) | a) >>> 0;
}

function construireCasWorker(dossier) {
  fs.mkdirSync(dossier, { recursive: true });
  const src = Buffer.alloc(4096);
  for (let i = 0; i < src.length; i++) src[i] = (i * 31 + 7) & 255;
  const cible = Buffer.concat([src.subarray(0, 16), Buffer.from("ABCD")]);
  const ad = Buffer.alloc(4);
  ad.writeUInt32BE(adler32(cible));
  const patch = Buffer.concat([
    Buffer.from([0xD6, 0xC3, 0xC4, 0x00, 0x00, 0x05, 0xA0, 0x00, 0x00, 0x10, 0x14, 0x00, 0x04, 0x02, 0x01]),
    ad, Buffer.from([0x41, 0x42, 0x43, 0x44, 0x20, 0x05, 0x00])]);
  const mauvaise = Buffer.from(src);
  for (let i = 0; i < 16; i++) mauvaise[i] ^= 0xff;
  fs.writeFileSync(path.join(dossier, "xdelta_ok.src"), src);
  fs.writeFileSync(path.join(dossier, "xdelta_ok.patch"), patch);
  fs.writeFileSync(path.join(dossier, "xdelta_ok.exp"), cible);
  fs.writeFileSync(path.join(dossier, "xdelta_mauvaise_source.src"), mauvaise);
  fs.writeFileSync(path.join(dossier, "xdelta_mauvaise_source.patch"), patch);
  return [
    { genre: "ok", nom: "xdelta_ok", fmt: "xdelta", extra: "", dossier },
    { genre: "err", nom: "xdelta_mauvaise_source", fmt: "xdelta", extra: RX_WORKER_MAUVAISE_SOURCE, dossier },
  ];
}

// Parité des tables de messages fr/en (patcher.js chargé dans Node) et message anglais via le moteur.
function verifierParite(S, dossier) {
  const echecs = [];
  const api = createRequire(import.meta.url)(path.join(S.racine, "patcher", "patcher.js"));
  const { fr, en } = api.messages;
  const kf = Object.keys(fr).sort(), ke = Object.keys(en).sort();
  const manque = kf.filter((k) => !(k in en)), trop = ke.filter((k) => !(k in fr));
  if (manque.length) echecs.push("clés absentes de en : " + manque.join(", "));
  if (trop.length) echecs.push("clés absentes de fr : " + trop.join(", "));
  for (const k of kf) {
    if (!(k in en)) continue;
    if (typeof fr[k] !== typeof en[k]) echecs.push(`type différent pour ${k}`);
    else if (typeof fr[k] === "function" && fr[k].length !== en[k].length) echecs.push(`arité différente pour ${k} (${fr[k].length} / ${en[k].length})`);
  }
  const src = path.join(dossier, "bps_mauvaise_source.src"), pat = path.join(dossier, "bps_mauvaise_source.patch");
  if (!fs.existsSync(src) || !fs.existsSync(pat)) echecs.push("fixture bps_mauvaise_source absente");
  else {
    const essai = () => { try { api.applyBps(new Uint8Array(fs.readFileSync(src)), new Uint8Array(fs.readFileSync(pat))); return "(aucune erreur)"; } catch (e) { return e.message; } };
    api.setLang("en");
    const m = essai();
    api.setLang("fr");
    if (!/expects a different version/.test(m)) echecs.push("srcMismatch anglais : " + plat(m, 120));
    const f = essai();
    if (!/attend une autre version/.test(f)) echecs.push("srcMismatch français après setLang(fr) : " + plat(f, 120));
  }
  return { echecs, detail: `${kf.length} clés fr, ${ke.length} clés en` };
}

function lire(dossier) {
  // Python écrit le manifeste dans l'encodage local (cp1252 sous Windows) : UTF-8 strict, sinon cp1252.
  const brut = fs.readFileSync(path.join(dossier, "manifest.txt"));
  let texte;
  try { texte = new TextDecoder("utf-8", { fatal: true }).decode(brut); } catch { texte = new TextDecoder("windows-1252").decode(brut); }
  const man = texte.split("\n").filter(Boolean);
  return man.map((l) => { const [genre, nom, fmt, extra = ""] = l.split("\t"); return { genre, nom, fmt, extra }; });
}

const libelle = (e) => (e && e.alerte ? `« ${plat(e.titre, 120)} : ${plat(e.texte, 260)} »` : "(aucune alerte)");

function verifierErr(R, rx, echecs) {
  const e = R.etat || {};
  if (!e.alerte) echecs.push("aucune alerte");
  if (!/alert-error/.test(e.classes || "")) echecs.push("classe alert-error absente (" + (e.classes || "-") + ")");
  if (R.downloads.length) echecs.push(R.downloads.length + " téléchargement(s) alors qu'une erreur est attendue");
  if (e.progres) echecs.push("#patcherProgress visible");
  if (e.spinner) echecs.push("#btnApplySpinner visible");
  if (e.bouton !== "actif") echecs.push("#btnApplyPatch non réactivé");
  if (rx && !rx.test((e.titre || "") + " : " + (e.texte || ""))) echecs.push("texte ne correspond pas à " + rx);
}

async function jouerCas(S, c, dossier, delai) {
  dossier = c.dossier || dossier;
  const f = (ext) => path.join(dossier, c.nom + ext);
  const echecs = [];
  let R, detail = "";
  if (c.genre === "slot") {
    const rx = rxLangue(S, c.extra, echecs);
    await S.ouvrir();
    if (c.fmt === "patch-apply") {
      await S.fichier("inputRom", f(".jeu"));
      await S.fichier("inputPatch", f(""));
      if (!(await S.attendreBouton(5000))) echecs.push("bouton jamais actif après sélection jeu + patch");
      else {
        R = await S.appliquer(f(".jeu"), f(""), { delai });
        verifierErr(R, rx, echecs);
        if (R.delaiDepasse) echecs.push("silencieux : aucun état final après " + delai / 1000 + " s");
        detail = libelle(R.etat);
      }
      if (!R) detail = libelle(await S.etat());
    } else {
      await S.fichier(c.fmt === "jeu" ? "inputRom" : "inputPatch", f(""));
      let e = await S.etat();
      for (let i = 0; i < 30 && !e.alerte; i++) { await dormir(100); e = await S.etat(); }
      await dormir(300);
      e = await S.etat();
      detail = libelle(e);
      if (!e.alerte) echecs.push("aucune alerte à la sélection");
      else if (rx && !rx.test(e.titre + " : " + e.texte)) echecs.push("texte ne correspond pas à " + rx);
      if (e.bouton !== "desactive") echecs.push("bouton d'application activé (fichier conservé)");
      R = { etat: e, downloads: [], mots: S.lang === "en" ? (await S.motsFrancais()).map((x) => "[refus] " + x) : [] };
    }
  } else {
    R = await S.appliquer(f(".src"), f(".patch"), { delai });
    const e = R.etat || {};
    detail = libelle(e);
    if (!R.pret) echecs.push("bouton d'application jamais activé : " + detail);
    else if (R.delaiDepasse) echecs.push("silencieux : aucun état final après " + delai / 1000 + " s");
    else if (c.genre === "err") verifierErr(R, rxLangue(S, c.extra, echecs), echecs);
    else {
      const exp = fs.existsSync(f(".exp")) ? (await hacher(f(".exp"))).sha : null;
      if (R.downloads.length !== 1) echecs.push(R.downloads.length + " téléchargement(s), 1 attendu");
      const d = R.downloads[0];
      if (d && d.etat !== "completed") echecs.push("téléchargement " + d.etat);
      if (exp && d && d.sha !== exp) echecs.push("sha256 différent de .exp");
      // Sans .exp (cas « note » dont la sortie n'est pas figée) : repli sur l'identité fr/en, vérifiée en fin de run.
      if (!exp && d && d.sha) S.shaSansExp.set(c.nom + "|" + S.lang, d.sha);
      if (c.nom === "xdelta_ok" && d && d.sha) S.shaWorker[S.lang] = d.sha;
      if (c.genre === "ok") {
        if (!/alert-success/.test(e.classes || "")) echecs.push("classe alert-success absente");
        if (d && exp && d.sha === exp) detail = d.sha;
      } else if (c.extra === "bloc") {
        if (!S.L.noteTitre.test(e.titre || "")) echecs.push("titre « Patch appliqué, mais le jeu semble différent » absent");
        if (/alert-success/.test(e.classes || "")) echecs.push("classe alert-success présente");
      } else {
        if (!S.L.noteTexte.test(e.texte || "")) echecs.push("note de limite du format absente");
        if (d && exp && d.sha === exp) detail = d.sha + " " + detail;
      }
    }
    if (R.downloads[0]?.sha && c.genre !== "ok") detail = detail + " | " + R.downloads[0].sha;
  }
  if (R && R.mots && R.mots.length) echecs.push("mot(s) français sur la page anglaise : " + R.mots.join(" || "));
  const e = R && R.etat;
  if (e && e.alerte && BRUT.test(e.titre + " " + e.texte)) echecs.push("texte brut/technique visible (" + (BRUT.exec(e.titre + " " + e.texte) || [""])[0] + ")");
  return { echecs, detail, R };
}

function ligne(ok, nom, detail, echecs, extra) {
  return `[${ok ? "OK" : "ECHEC"}] ${nom} | ${plat(detail, 420)}${echecs.length ? " | " + echecs.join("; ") : ""}${extra || ""}`;
}

function journalTexte(S) {
  const finals = S.journal.filter((j) => j.final || j.erreurWorker);
  const nb = S.journal.length - finals.length;
  const l = finals.map((j) => "    worker: " + plat(JSON.stringify(j), 300));
  if (S.journal.length) l.push(`    worker: ${nb} message(s) de progression`);
  return l.length ? "\n" + l.join("\n") : "";
}

// ---------- mode ISO manuel ----------
async function modeIso(S, a, sortie) {
  let echecs = 0;
  const delai = 20 * 60 * 1000;
  const iso = path.resolve(a.iso), xd = path.resolve(a.xdelta);
  const avant = fs.statSync(iso);
  const r = await S.appliquer(iso, xd, { delai, repliBlob: true });
  const e = r.etat || {};
  const ec = [];
  let det = libelle(e);
  const d = r.downloads[0];
  let taille, crc, methode;
  if (d && d.etat === "completed") { taille = d.taille; crc = d.crc; methode = "téléchargement capturé (sha256 " + d.sha + ")"; }
  else if (r.repli && r.repli.crc) { taille = r.repli.taille; crc = r.repli.crc; methode = "repli : fetch en flux du blob « Télécharger à nouveau » + CRC32 JS"; }
  if (r.delaiDepasse) ec.push("silencieux : aucun état final");
  if (taille !== 1134483456) ec.push("taille " + taille + " au lieu de 1134483456");
  if (crc !== "2825A730") ec.push("CRC32 " + crc + " au lieu de 2825A730");
  const ok = !ec.length;
  echecs += ok ? 0 : 1;
  sortie(ligne(ok, "iso_aller_retour", `taille ${taille} CRC32 ${crc} méthode : ${methode} ; durée ${(r.duree / 1000).toFixed(0)} s ; titres vus : ${r.titresVus.join(" / ")} ; ${det}`, ec) + (a["journal-worker"] ? journalTexte(S) : ""));
  const apres = fs.statSync(iso);
  if (apres.mtimeMs !== avant.mtimeMs || apres.size !== avant.size) { sortie("[ECHEC] iso_lecture_seule | l'ISO a changé de mtime ou de taille"); echecs++; }

  const mauvaisAttendu = async (nom, rom, patch, attendu) => {
    const x = await S.appliquer(rom, patch, { delai });
    const y = x.etat || {};
    const m = [];
    if (/alert-success/.test(y.classes || "")) m.push("« Patch appliqué » affiché (patch invalide accepté)");
    else verifierErr(x, null, m);
    if (y.alerte) {
      const tt = (y.titre || "") + " " + (y.texte || "");
      if (attendu && !attendu.test(tt)) m.push("texte attendu absent (" + attendu + ")");
      if (BRUT.test(tt)) m.push("texte brut/technique visible (" + (BRUT.exec(tt) || [""])[0] + ")");
    }
    if (x.delaiDepasse) m.push("silencieux");
    sortie(ligne(!m.length, nom, `${libelle(y)} ; durée ${(x.duree / 1000).toFixed(1)} s ; titres vus : ${x.titresVus.join(" / ")} ; téléchargements : ${x.downloads.length}`, m) + (a["journal-worker"] ? journalTexte(S) : ""));
    return m.length ? 1 : 0;
  };
  if (a["mauvais-jeu"]) echecs += await mauvaisAttendu("iso_mauvais_jeu", path.resolve(a["mauvais-jeu"]), xd, /ne correspond pas [àa] ce patch/);
  const buf = fs.readFileSync(xd);
  const trq = path.join(S.travail, "patch_tronque_50.xdelta");
  fs.writeFileSync(trq, buf.subarray(0, buf.length >> 1));
  const alt = Buffer.from(buf);
  const p = Math.floor(alt.length * 0.25);
  for (let i = 0; i < 16; i++) alt[p + i] ^= 0xff;
  const flip = path.join(S.travail, "patch_altere_25.xdelta");
  fs.writeFileSync(flip, alt);
  S.crees.push(trq, flip);
  echecs += await mauvaisAttendu("iso_patch_tronque_50", iso, trq, /corrompu ou incomplet/);
  echecs += await mauvaisAttendu("iso_patch_altere_25", iso, flip, /corrompu ou incomplet|[Tt]éléchargez le patch à nouveau/);
  return echecs;
}

// ---------- principal ----------
function lireArgs(argv) {
  const a = {};
  for (let i = 0; i < argv.length; i++) {
    if (!argv[i].startsWith("--")) continue;
    const k = argv[i].slice(2);
    if (["journal-worker", "garder"].includes(k)) a[k] = true;
    else a[k] = argv[++i];
  }
  return a;
}

async function principal() {
  const a = lireArgs(process.argv.slice(2));
  if (a.iso && (!a.xdelta || !a.travail)) { console.log("--iso demande --xdelta et --travail."); return 2; }
  if (a.page && !LANGUES[a.page]) { console.log("--page demande fr ou en."); return 2; }
  let S;
  try {
    S = await demarrerSession({ racine: a.racine, travail: a.travail, garder: a.garder, journalWorker: a["journal-worker"] });
  } catch (e) {
    if (e.code === "CHROME") { console.log("Chrome introuvable (définir la variable CHROME)."); return 2; }
    console.log("Banc : " + e.message);
    return 2;
  }
  let echecs = 0;
  try {
    console.log(`Chrome : ${S.versionChrome} | racine : ${S.racine}`);
    let dossier = a.fixtures ? path.resolve(a.fixtures) : path.join(S.travail, "fixtures");
    if (!fs.existsSync(path.join(dossier, "manifest.txt"))) {
      if (!a.fixtures) S.crees.push(dossier);
      const r = spawnSync(WIN ? "python" : "python3", [path.join(ICI, "test_patcher.py"), "--fixtures", dossier], { encoding: "utf8" });
      if (r.status !== 0) { console.log("Génération des fixtures impossible : " + plat(r.stdout + r.stderr, 400)); return 2; }
    }
    const filtre = a.filtre ? new RegExp(a.filtre) : null;
    const cas = lire(dossier).filter((c) => !filtre || filtre.test(c.nom));
    if (!a.iso && !cas.length) { console.log("Aucun cas ne correspond au filtre."); return 2; }
    const dossierWorker = path.join(S.travail, "cas_worker");
    S.crees.push(dossierWorker);
    const casWorker = construireCasWorker(dossierWorker).filter((c) => !filtre || filtre.test(c.nom));
    const pages = a.page ? [a.page] : ["fr", "en"];
    let n = 0;
    const purger = () => ({ reseau: S.violationsReseau.splice(0), serveur: S.violationsServeur.splice(0) });
    for (const lg of pages) {
      S.lang = lg; S.L = LANGUES[lg]; S.pagePath = S.L.page;
      for (const c of [...cas, ...casWorker]) {
        let res;
        try { res = await jouerCas(S, c, dossier, 30000); } catch (e) { res = { echecs: ["erreur du banc : " + plat(e.message, 200)], detail: "" }; }
        const ex = S.exceptions.splice(0);
        if (ex.length) res.echecs.push("exception(s) non capturée(s) : " + ex.join(" || "));
        await dormir(150);
        const v = purger();
        if (v.reseau.length) res.echecs.push("requête réseau interdite (page) : " + v.reseau.join(" || "));
        if (v.serveur.length) res.echecs.push("requête non GET au serveur : " + v.serveur.join(" || "));
        const ok = !res.echecs.length;
        if (!ok) echecs++;
        n++;
        console.log(`[${lg}] ` + ligne(ok, c.nom, res.detail, res.echecs) + (a["journal-worker"] ? journalTexte(S) : ""));
      }
    }
    if (!filtre || filtre.test("parite_tables")) {
      const p = verifierParite(S, dossier);
      n++;
      if (p.echecs.length) echecs++;
      console.log(ligne(!p.echecs.length, "parite_tables", p.detail, p.echecs));
    }
    if (pages.length === 2) {
      const ec = [];
      let nb = 0;
      for (const [cle, sha] of S.shaSansExp) {
        const [nom, lg] = cle.split("|");
        if (lg !== "en") continue;
        nb++;
        if (S.shaSansExp.get(nom + "|fr") !== sha) ec.push(nom + " : sha256 différent entre fr et en");
      }
      for (const cc of cas) if ((cc.genre === "ok" || cc.genre === "note") && !fs.existsSync(path.join(dossier, cc.nom + ".exp")) && !S.shaSansExp.has(cc.nom + "|en")) ec.push(cc.nom + " : aucun sha256 en");
      n++;
      if (ec.length) echecs++;
      console.log(ligne(!ec.length, "sans_exp_fr_en_identiques", nb + " cas sans .exp comparés fr/en", ec));
    }
    if (pages.length === 2 && casWorker.some((c) => c.nom === "xdelta_ok")) {
      const ec = [];
      if (!S.shaWorker.fr || !S.shaWorker.en) ec.push("sha256 manquant (fr " + S.shaWorker.fr + ", en " + S.shaWorker.en + ")");
      else if (S.shaWorker.fr !== S.shaWorker.en) ec.push("sha256 différent entre fr et en");
      n++;
      if (ec.length) echecs++;
      console.log(ligne(!ec.length, "xdelta_ok_fr_en_identique", S.shaWorker.en || "", ec));
    }
    if (a.iso) {
      S.lang = "fr"; S.L = LANGUES.fr; S.pagePath = LANGUES.fr.page;
      echecs += await modeIso(S, a, console.log);
    }
    const ce = [...new Set(S.erreursConsole)];
    if (ce.length) console.log(`Erreurs console (${ce.length} distinctes, informatif) : ` + ce.slice(0, 5).map((x) => plat(x, 140)).join(" || "));
    console.log(`\nRésultat : ${echecs} échec(s) sur ${n}${a.iso ? " cas synthétiques + ISO" : " cas"}.`);
  } catch (e) {
    console.log("Banc : " + plat(e.stack || e.message, 500));
    return 2;
  } finally {
    S.nettoyer();
  }
  return echecs ? 1 : 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  principal().then((c) => setTimeout(() => process.exit(c), 100));
}
