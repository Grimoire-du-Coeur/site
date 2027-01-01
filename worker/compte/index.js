// Worker Cloudflare : la connexion facultative avec Discord, et la copie de « Ma collection ».
// Il répond sur https://personalegrimoireducoeur.fr/api/compte (route du site, aucun DNS à toucher).
//   GET    /api/compte/connexion    part vers Discord (OAuth2 avec state et PKCE, portée « identify » seulement)
//   GET    /api/compte/retour       revient de Discord et ouvre la session
//   GET    /api/compte              qui suis-je, et ma collection
//   PUT    /api/compte              garde ma collection
//   POST   /api/compte/deconnexion  ferme la session de cet appareil
//   DELETE /api/compte              efface le compte et tout ce qu'il contient
// Ce qui est gardé : l'identifiant Discord, le pseudo, l'avatar et la collection. Jamais d'e-mail ni de jeton Discord.
// Chaque compte a son propre objet durable (classe Compte), stocké dans l'Union européenne.
//   /api/compte/articles…           les articles écrits depuis le site (voir articles.js)
// Variables : SITE, DISCORD_CLIENT_ID. Secrets : DISCORD_CLIENT_SECRET, ADMINS_DISCORD (qui valide les articles).

import { appelerArticles, articles, methodes, publies, roleDe } from "./articles.js";
export { Articles } from "./articles.js";

const JOUR = 86400000;
const DUREE_SESSION = 90 * JOUR;
const DUREE_INACTIF = 730 * JOUR; // deux ans sans visite : le compte s'efface tout seul
const DUREE_ETAT = 600; // secondes pour accepter sur Discord
const MAX_SESSIONS = 10;
const MAX_OCTETS = 64 * 1024;
const MAX_TITRES = 500;
const COOKIE = "__Host-grimoire_session", COOKIE_ETAT = "__Host-grimoire_etat";
const RUBRIQUES = ["plus-tard", "cours", "fini"], VUES = ["deux", "une", "jaquettes"];
const SLUG = /^[a-z0-9-]{1,100}$/;

// où revenir après Discord : seulement ces pages, jamais une adresse reçue
const PAGES = { collection: "/ma-collection/", ecrire: "/ecrire/" };

const json = (statut, corps, entetes = {}) => new Response(JSON.stringify(corps), {
  status: statut,
  headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", ...entetes },
});
const partir = (adresse, ...cookies) => {
  const h = new Headers({ Location: adresse, "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" });
  cookies.forEach(c => h.append("Set-Cookie", c));
  return new Response(null, { status: 302, headers: h });
};
// Le préfixe __Host- interdit au navigateur de les accepter d'un autre domaine ou sans HTTPS.
const poser = (nom, valeur, secondes, memeSite) => `${nom}=${valeur}; Path=/; Max-Age=${secondes}; HttpOnly; Secure; SameSite=${memeSite}`;
const retirer = (nom, memeSite) => poser(nom, "", 0, memeSite);
const lireCookie = (request, nom) => {
  for (const c of (request.headers.get("Cookie") || "").split(";")) {
    const i = c.indexOf("=");
    if (i > 0 && c.slice(0, i).trim() === nom) return c.slice(i + 1).trim();
  }
  return "";
};

const octets = t => new TextEncoder().encode(t);
const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const hasard = () => b64(crypto.getRandomValues(new Uint8Array(32)));
const empreinte = async t => b64(await crypto.subtle.digest("SHA-256", octets(t)));
async function signer(secret, texte) {
  const cle = await crypto.subtle.importKey("raw", octets(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64(await crypto.subtle.sign("HMAC", cle, octets(texte)));
}
function egal(a, b) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

// La session : identifiant.jeton.signature. La signature évite de réveiller un compte pour un cookie inventé ;
// le compte ne garde que l'empreinte du jeton. Changer le secret Discord ferme donc toutes les sessions.
const ouvrirCookie = async (env, id, jeton) => `${id}.${jeton}.${await signer(env.DISCORD_CLIENT_SECRET, `session:${id}.${jeton}`)}`;
async function session(request, env) {
  const m = lireCookie(request, COOKIE).match(/^(\d{5,25})\.([\w-]{43})\.([\w-]{43})$/);
  if (!m || !egal(m[3], await signer(env.DISCORD_CLIENT_SECRET, `session:${m[1]}.${m[2]}`))) return null;
  return { id: m[1], jeton: await empreinte(m[2]) };
}
const appeler = async (env, id, action, corps = {}) => {
  const espace = env.COMPTES.jurisdiction("eu");
  const r = await espace.get(espace.idFromName(id)).fetch("https://compte/" + action, { method: "POST", body: JSON.stringify({ ...corps, maintenant: Date.now() }) });
  return r.json();
};
// même habillage pour les réponses des articles : rien en cache, type jamais deviné, image jamais exécutée
const habiller = async r => new Response(await r.arrayBuffer(), { status: r.status, headers: { "Content-Type": r.headers.get("Content-Type") || "application/json", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'; sandbox" } });
const permis = async (limite, cle) => !limite || (await limite.limit({ key: cle })).success;

export default {
  async fetch(request, env) {
    const url = new URL(request.url), chemin = url.pathname.replace(/\/+$/, ""), methode = request.method;
    const routes = { "/api/compte": ["GET", "PUT", "DELETE"], "/api/compte/connexion": ["GET"], "/api/compte/retour": ["GET"], "/api/compte/deconnexion": ["POST"] };
    const reste = chemin === "/api/compte/articles" ? "" : chemin.startsWith("/api/compte/articles/") ? chemin.slice(21) : null;
    const permises = reste === null ? routes[chemin] : env.ARTICLES && methodes(reste);
    if (!permises) return json(404, { erreur: "Introuvable." });
    if (!permises.includes(methode)) return json(405, { erreur: "Méthode non autorisée." });
    // Rien ne change depuis un autre site : l'origine doit être exactement la nôtre.
    if (methode !== "GET" && request.headers.get("Origin") !== env.SITE) return json(403, { erreur: "Origine non autorisée." });
    if (!env.DISCORD_CLIENT_SECRET) return json(503, { erreur: "La connexion n'est pas encore ouverte." });
    try {
      const ip = request.headers.get("CF-Connecting-IP") || "inconnue";
      if (chemin === "/api/compte/connexion") return await connexion(request, env, ip);
      if (chemin === "/api/compte/retour") return await retour(request, env, url, ip);
      if (reste !== null && reste.startsWith("publies")) return await permis(env.LIMITE_COMPTE, "publies:" + ip) ? habiller(await publies(env, reste)) : json(429, { erreur: "Trop de demandes." });

      const s = await session(request, env);
      if (!s) return json(methode === "GET" && reste === null ? 200 : 401, { connecte: false }, lireCookie(request, COOKIE) ? { "Set-Cookie": retirer(COOKIE, "Strict") } : {});
      if (!(await permis(env.LIMITE_COMPTE, s.id))) return json(429, { erreur: "Trop de demandes. Réessayez dans une minute." });

      if (chemin === "/api/compte/deconnexion") {
        await appeler(env, s.id, "fermer", { jeton: s.jeton });
        return json(200, { connecte: false }, { "Set-Cookie": retirer(COOKIE, "Strict") });
      }
      if (reste !== null) {
        const c = await appeler(env, s.id, "lire", { jeton: s.jeton }); // la session est vérifiée dans le compte, pas seulement sa signature
        if (c.refus) return json(401, { connecte: false }, { "Set-Cookie": retirer(COOKIE, "Strict") });
        return habiller(await articles(request, env, reste, { id: s.id, pseudo: c.pseudo }));
      }
      let r;
      if (methode === "PUT") {
        const recu = await lireCorps(request);
        if (!recu) return json(400, { erreur: "Collection illisible ou trop grande." });
        r = await appeler(env, s.id, "garder", { jeton: s.jeton, ...recu });
      } else r = await appeler(env, s.id, methode === "DELETE" ? "effacer" : "lire", { jeton: s.jeton });
      if (r.refus) return json(methode === "GET" ? 200 : 401, { connecte: false }, { "Set-Cookie": retirer(COOKIE, "Strict") });
      if (r.efface && env.ARTICLES) await appelerArticles(env, "oublier", { id: s.id });
      if (r.efface) return json(200, { connecte: false, efface: true }, { "Set-Cookie": retirer(COOKIE, "Strict") });
      const redacteur = methode === "GET" ? { redacteur: !!(await roleDe(env, s.id)) } : {};
      return json(r.conflit ? 409 : 200, { connecte: true, id: s.id, ...r, ...redacteur });
    } catch (e) {
      console.error("Erreur inattendue", e && e.name);
      return chemin.endsWith("/retour") ? partir(env.SITE + "/ma-collection/?connexion=erreur", retirer(COOKIE_ETAT, "Lax")) : json(500, { erreur: "Une erreur est survenue de notre côté. Réessayez dans un moment." });
    }
  },
};

async function connexion(request, env, ip) {
  // Un lien posé sur un autre site ne lance pas la connexion : il faut le bouton de la page.
  if (request.headers.get("Sec-Fetch-Site") === "cross-site") return partir(env.SITE + "/ma-collection/");
  if (!(await permis(env.LIMITE_CONNEXION, ip))) return partir(env.SITE + "/ma-collection/?connexion=attendre");
  const etat = hasard(), preuve = hasard(), vers = new URL(request.url).searchParams.get("vers") === "ecrire" ? "ecrire" : "collection";
  const q = new URLSearchParams({
    client_id: env.DISCORD_CLIENT_ID, response_type: "code", scope: "identify", redirect_uri: env.SITE + "/api/compte/retour",
    state: etat, code_challenge: await empreinte(preuve), code_challenge_method: "S256", prompt: "none",
  });
  return partir("https://discord.com/oauth2/authorize?" + q, poser(COOKIE_ETAT, `${etat}.${preuve}.${vers}`, DUREE_ETAT, "Lax"));
}

async function retour(request, env, url, ip) {
  const [etat, preuve, vers] = lireCookie(request, COOKIE_ETAT).split("."), recu = url.searchParams.get("state") || "";
  const fini = (mot, ...cookies) => partir(`${env.SITE}${vers === "ecrire" ? PAGES.ecrire : PAGES.collection}?connexion=${mot}`, retirer(COOKIE_ETAT, "Lax"), ...cookies);
  if (!etat || !preuve || !egal(etat, recu)) return fini("erreur");
  if (url.searchParams.get("error")) return fini(url.searchParams.get("error") === "access_denied" ? "refus" : "erreur");
  const code = url.searchParams.get("code") || "";
  if (!/^[\w-]{10,200}$/.test(code)) return fini("erreur");
  if (!(await permis(env.LIMITE_CONNEXION, "retour:" + ip))) return fini("attendre");

  const application = { "Content-Type": "application/x-www-form-urlencoded", Authorization: "Basic " + btoa(`${env.DISCORD_CLIENT_ID}:${env.DISCORD_CLIENT_SECRET}`) };
  const echange = await fetch("https://discord.com/api/v10/oauth2/token", {
    method: "POST", headers: application,
    body: new URLSearchParams({ grant_type: "authorization_code", code, redirect_uri: env.SITE + "/api/compte/retour", code_verifier: preuve }),
  });
  if (!echange.ok) { console.error("Discord a refusé l'échange", echange.status); return fini("erreur"); }
  const { access_token: acces } = await echange.json();
  const moi = await fetch("https://discord.com/api/v10/users/@me", { headers: { Authorization: "Bearer " + acces } });
  const qui = moi.ok ? await moi.json() : {};
  // Le jeton Discord n'a servi qu'à lire le pseudo : il est rendu tout de suite, jamais gardé.
  await fetch("https://discord.com/api/v10/oauth2/token/revoke", { method: "POST", headers: application, body: new URLSearchParams({ token: acces, token_type_hint: "access_token" }) }).catch(() => {});
  if (!/^\d{5,25}$/.test(qui.id || "")) return fini("erreur");

  const jeton = hasard();
  await appeler(env, qui.id, "ouvrir", {
    jeton: await empreinte(jeton),
    pseudo: String(qui.global_name || qui.username || "").slice(0, 40),
    avatar: /^(a_)?[0-9a-f]{32}$/.test(qui.avatar || "") ? qui.avatar : "",
  });
  return fini("ok", poser(COOKIE, await ouvrirCookie(env, qui.id, jeton), DUREE_SESSION / 1000, "Strict"));
}

async function lireCorps(request) {
  if (!(request.headers.get("Content-Type") || "").startsWith("application/json")) return null;
  if (Number(request.headers.get("Content-Length") || 0) > MAX_OCTETS) return null;
  const brut = await request.arrayBuffer();
  if (brut.byteLength > MAX_OCTETS) return null;
  let o;
  try { o = JSON.parse(new TextDecoder().decode(brut)); } catch (e) { return null; }
  const donnees = nettoyer(o && o.donnees);
  return donnees && Number.isInteger(o.rev) && o.rev >= 0 ? { donnees, rev: o.rev } : null;
}

// Seules les formes connues passent : aucun texte libre, sauf le nom de la collection (40 signes).
function nettoyer(d) {
  const objet = x => x && typeof x === "object" && !Array.isArray(x);
  if (!objet(d) || !objet(d.collection) || !Array.isArray(d.favoris)) return null;
  const titres = Object.entries(d.collection), s = objet(d.style) ? d.style : {};
  if (titres.length > MAX_TITRES || d.favoris.length > MAX_TITRES) return null;
  const slug = x => typeof x === "string" && SLUG.test(x);
  const uniques = (l, bon) => [...new Set((Array.isArray(l) ? l : []).filter(bon))];
  return {
    collection: Object.fromEntries(titres.filter(([t, e]) => SLUG.test(t) && RUBRIQUES.includes(e))),
    favoris: uniques(d.favoris, slug),
    style: {
      nom: typeof s.nom === "string" ? s.nom.trim().slice(0, 40) : "",
      ordre: uniques(s.ordre, e => RUBRIQUES.includes(e)),
      haut: slug(s.haut) ? s.haut : "",
      vue: VUES.includes(s.vue) ? s.vue : "deux",
    },
  };
}

// Un compte = un objet durable. Ses demandes passent une par une : deux appareils ne s'écrasent pas.
export class Compte {
  constructor(etat) { this.garde = etat.storage; }
  async fetch(request) {
    const action = new URL(request.url).pathname.slice(1), q = await request.json();
    return Response.json(await this[{ ouvrir: "ouvrir", lire: "lire", garder: "garder", fermer: "fermer", effacer: "effacer" }[action]](q));
  }
  async alarm() { await this.vider(); }
  async vider() { await this.garde.deleteAlarm(); await this.garde.deleteAll(); }
  async ouvrir({ jeton, pseudo, avatar, maintenant }) {
    const c = (await this.garde.get("compte")) || { cree: maintenant, rev: 0, donnees: null, sessions: {} };
    const vivantes = Object.entries(c.sessions).filter(([, fin]) => fin > maintenant).sort((a, b) => b[1] - a[1]).slice(0, MAX_SESSIONS - 1);
    c.sessions = Object.fromEntries([[jeton, maintenant + DUREE_SESSION], ...vivantes]);
    Object.assign(c, { pseudo, avatar, vu: maintenant });
    await this.garde.put("compte", c);
    await this.garde.setAlarm(maintenant + DUREE_INACTIF);
    return { ok: true };
  }
  async connu({ jeton, maintenant }) {
    const c = await this.garde.get("compte");
    if (!c || !Object.hasOwn(c.sessions, jeton) || c.sessions[jeton] <= maintenant) return null;
    if (maintenant - c.vu > JOUR) {
      c.vu = maintenant;
      await this.garde.put("compte", c);
      await this.garde.setAlarm(maintenant + DUREE_INACTIF);
    }
    return c;
  }
  montrer(c) { return { pseudo: c.pseudo, avatar: c.avatar, cree: c.cree, rev: c.rev, donnees: c.donnees }; }
  async lire(q) {
    const c = await this.connu(q);
    return c ? this.montrer(c) : { refus: true };
  }
  async garder(q) {
    const c = await this.connu(q);
    if (!c) return { refus: true };
    if (q.rev !== c.rev) return { conflit: true, ...this.montrer(c) };
    c.donnees = q.donnees;
    c.rev++;
    await this.garde.put("compte", c);
    return { rev: c.rev };
  }
  async fermer(q) {
    const c = await this.connu(q);
    if (c) { delete c.sessions[q.jeton]; await this.garde.put("compte", c); }
    return { ok: true };
  }
  async effacer(q) {
    if (!(await this.connu(q))) return { refus: true };
    await this.vider();
    return { efface: true };
  }
}
