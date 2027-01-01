// Le site, le vrai Worker worker/compte et un faux Discord, sur un seul port local. Rien ne sort de la machine.
//   node tools/tests_compte/serveur.mjs [port]     puis http://localhost:<port>/ma-collection/
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const RACINE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const { default: worker, Compte, Articles } = await import(pathToFileURL(path.join(RACINE, "worker", "compte", "index.js")));
const TYPES = { html: "text/html; charset=utf-8", js: "text/javascript", css: "text/css", svg: "image/svg+xml", webp: "image/webp", jpg: "image/jpeg", png: "image/png", woff2: "font/woff2", json: "application/json", xml: "text/xml", txt: "text/plain" };
export const SECRET = "secret-de-test";
export const PERSONNES = { "100000000000000001": "Yu Narukami", "100000000000000002": "Makoto Yuki" };

// objets durables en mémoire, avec la même promesse que les vrais : une demande à la fois par compte
export function fauxComptes(Classe = Compte) {
  const tous = new Map(), juridictions = new Set();
  const espace = {
    idFromName: n => n,
    get: n => {
      if (!tous.has(n)) {
        const v = new Map(), o = { v, alarme: null, file: Promise.resolve() };
        o.compte = new Classe({ storage: {
          delete: async k => v.delete(k), list: async ({ prefix }) => new Map([...v].filter(([k]) => k.startsWith(prefix)).sort().map(([k, x]) => [k, structuredClone(x)])),
          get: async k => structuredClone(v.get(k)), put: async (k, x) => { v.set(k, structuredClone(x)); },
          deleteAll: async () => v.clear(), setAlarm: async t => { o.alarme = t; }, deleteAlarm: async () => { o.alarme = null; } } });
        tous.set(n, o);
      }
      const o = tous.get(n);
      return { fetch: (u, i) => (o.file = o.file.catch(() => {}).then(() => o.compte.fetch(new Request(u, i)))) };
    },
  };
  return { tous, juridictions, jurisdiction: j => { juridictions.add(j); return espace; } };
}

// faux Discord : vérifie comme le vrai l'identité de l'application, l'adresse de retour, le code et PKCE
export function fauxDiscord(site) {
  const codes = new Map(), acces = new Map(), journal = [];
  let numero = 0;
  const accepter = (q, id) => { const code = "codedetest" + ++numero; codes.set(code, { id, defi: q.get("code_challenge") }); return code; };
  const repondre = async (url, i = {}) => {
    const h = new Headers(i.headers), corps = new URLSearchParams(i.body);
    journal.push([url, i.method || "GET"]);
    if (url.endsWith("/users/@me")) {
      const id = acces.get((h.get("Authorization") || "").replace("Bearer ", ""));
      return id ? Response.json({ id, username: "x", global_name: PERSONNES[id], avatar: null, email: "ne-doit-jamais-etre-garde@example.org" }) : new Response("", { status: 401 });
    }
    if (h.get("Authorization") !== "Basic " + btoa("1585633002149646389:" + SECRET)) return new Response("", { status: 401 });
    if (url.endsWith("/revoke")) { acces.delete(corps.get("token")); return Response.json({}); }
    const c = codes.get(corps.get("code")); codes.delete(corps.get("code"));
    const defi = Buffer.from(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(corps.get("code_verifier") || ""))).toString("base64url");
    if (!c || c.defi !== defi || corps.get("redirect_uri") !== site + "/api/compte/retour") return new Response("", { status: 400 });
    const t = "acces" + ++numero; acces.set(t, c.id);
    return Response.json({ access_token: t, token_type: "Bearer" });
  };
  return { accepter, repondre, journal, acces };
}

export async function demarrer({ racine = path.join(RACINE, "www"), port = 0 } = {}) {
  const env = { DISCORD_CLIENT_ID: "1585633002149646389", DISCORD_CLIENT_SECRET: SECRET, COMPTES: fauxComptes(), ARTICLES: fauxComptes(Articles), ADMINS_DISCORD: "100000000000000001" };
  const S = { env, panne: false };
  const serveur = http.createServer(async (req, res) => {
    const u = new URL(req.url, env.SITE);
    if (u.pathname.startsWith("/api/compte")) {
      if (S.panne) { res.writeHead(503).end("{}"); return; }
      const morceaux = [];
      for await (const m of req) morceaux.push(m);
      const r = await worker.fetch(new Request(u, { method: req.method, headers: Object.entries(req.headers).filter(([k]) => k !== "connection"), ...(morceaux.length ? { body: Buffer.concat(morceaux) } : {}) }), env);
      const h = {};
      r.headers.forEach((v, k) => { if (k !== "set-cookie") h[k] = v; });
      if (h.location) h.location = h.location.replace("https://discord.com/oauth2/authorize", "/faux-discord");
      const c = r.headers.getSetCookie();
      res.writeHead(r.status, c.length ? { ...h, "set-cookie": c } : h).end(Buffer.from(await r.arrayBuffer()));
      return;
    }
    if (u.pathname === "/faux-discord") {
      const q = u.searchParams, vers = p => `/api/compte/retour?${new URLSearchParams({ ...p, state: q.get("state") })}`.replace(/&/g, "&amp;");
      res.writeHead(200, { "content-type": TYPES.html }).end(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Faux Discord</title><body style="font:18px/1.6 sans-serif;background:#1e1f22;color:#fff;padding:40px"><h1>Faux Discord (essai local)</h1><p>Ici, la vraie page de Discord demandera votre accord.</p>`
        + Object.entries(PERSONNES).map(([id, nom]) => `<p><a style="color:#8ea1ff" data-id="${id}" href="${vers({ code: S.discord.accepter(q, id) })}">Accepter en tant que ${nom}</a></p>`).join("")
        + `<p><a style="color:#8ea1ff" data-id="non" href="${vers({ error: "access_denied" })}">Refuser</a></p>`);
      return;
    }
    let f = path.join(racine, path.normalize(decodeURIComponent(u.pathname)));
    if (f.startsWith(racine) && fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, "index.html");
    if (!f.startsWith(racine) || !fs.existsSync(f)) { res.writeHead(404).end("Introuvable"); return; }
    res.writeHead(200, { "content-type": TYPES[path.extname(f).slice(1)] || "application/octet-stream", "cache-control": "no-cache" }).end(fs.readFileSync(f));
  });
  await new Promise((ok, ko) => serveur.on("error", ko).listen(port, "127.0.0.1", ok));
  S.site = env.SITE = "http://localhost:" + serveur.address().port;
  S.discord = fauxDiscord(S.site);
  const vrai = globalThis.fetch;
  globalThis.fetch = (u, i) => String(u).startsWith("https://discord.com/") ? S.discord.repondre(String(u), i) : vrai(u, i);
  S.fermer = () => { globalThis.fetch = vrai; serveur.close(); };
  return S;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const S = await demarrer({ port: Number(process.argv[2] || 8000) });
  console.log(`Essai local, avec un faux Discord : ${S.site}/ma-collection/ et ${S.site}/ecrire/   (Ctrl+C pour arrêter)`);
}
