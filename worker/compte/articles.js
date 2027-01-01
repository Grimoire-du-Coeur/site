// Les articles écrits depuis le site (page /ecrire/). Appelé par index.js, qui a déjà vérifié la méthode et l'origine.
//   GET    /api/compte/articles                        mes articles (tous, pour l'administration) et mon rôle
//   POST   /api/compte/articles                        nouvel article
//   GET    /api/compte/articles/<id>                   un article
//   PUT    /api/compte/articles/<id>                   garde le brouillon
//   DELETE /api/compte/articles/<id>                   supprime un brouillon jamais publié
//   POST   /api/compte/articles/<id>/relire|reprendre|publier|retirer
//   POST   /api/compte/articles/<id>/image             ajoute une image
//   GET    /api/compte/articles/<id>/image/<n>         montre une image du brouillon
//   PUT    /api/compte/articles/equipe                 nomme ou retire un rédacteur (administration)
//   GET    /api/compte/articles/publies[/<id>/<n>]     ce qui est validé, lu par le robot du site ; public, comme le site
// Rôles : l'administration est dans le secret ADMINS_DISCORD (identifiants Discord), les rédacteurs sont gardés ici.
// Un article est une liste de blocs vérifiés, jamais du HTML : rien de ce qui est écrit ne peut devenir du code.

const MAX_TEXTE = 200 * 1024, MAX_IMAGE = 1024 * 1024, MAX_IMAGES = 40, MAX_BROUILLONS = 30;
const SLUG = /^[a-z0-9][a-z0-9-]{1,79}$/, ID = /^[a-z0-9]{12}$/, DISCORD = /^\d{5,25}$/;
const IMAGE = /^(envoi:\d{1,4}|images\/(?:[a-z0-9_-]+\/)*[a-z0-9_-]+\.webp)$/i;
const PARTIES = ["titre", "resume", "sujet", "image", "credit"];

export const estAdmin = (env, id) => String(env.ADMINS_DISCORD || "").split(/[\s,]+/).filter(x => DISCORD.test(x)).includes(id);
const objet = x => x && typeof x === "object" && !Array.isArray(x);
const ligne = (x, max) => typeof x === "string" ? x.replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, " ").trim().slice(0, max) : "";

// liens : adresses https complètes, ou pages du site commençant par une seule barre
export function lien(x) {
  if (typeof x !== "string" || x.length > 600 || /[\s"'<>\\\u0000-\u001f|]/.test(x)) return "";
  if (/^\/(?!\/)/.test(x)) return x;
  try { const u = new URL(x); return ["https:", "http:"].includes(u.protocol) && !u.username && !u.password ? u.href : ""; } catch (e) { return ""; }
}
function texte(l) {
  const r = [];
  let total = 0;
  for (const m of Array.isArray(l) ? l.slice(0, 400) : []) {
    if (!objet(m) || typeof m.x !== "string") continue;
    const x = m.x.replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, " ").slice(0, 10000 - total);
    if (!x) continue;
    total += x.length;
    const a = lien(m.l);
    r.push({ x, ...(m.b === true ? { b: true } : {}), ...(m.i === true ? { i: true } : {}), ...(a ? { l: a } : {}) });
  }
  return r;
}
const plein = l => l.some(m => m.x.trim());
function bloc(b) {
  if (!objet(b)) return null;
  if (["p", "h2", "h3"].includes(b.t)) { const c = texte(b.c); return plein(c) ? { t: b.t, c } : null; }
  if (["ul", "ol", "citation"].includes(b.t)) { const l = (Array.isArray(b.l) ? b.l : []).slice(0, 100).map(texte).filter(plein); return l.length ? { t: b.t, l } : null; }
  if (b.t === "image") return IMAGE.test(b.src) ? { t: "image", src: b.src, alt: ligne(b.alt, 250), legende: ligne(b.legende, 250), ...(b.moitie === true ? { moitie: true } : {}) } : null;
  if (b.t === "video") return /^[\w-]{11}$/.test(b.yt) ? { t: "video", yt: b.yt, titre: ligne(b.titre, 150) } : null;
  if (b.t === "code") { const code = ligne(b.code, 60); return code ? { t: "code", avant: ligne(b.avant, 120), code, apres: ligne(b.apres, 200) } : null; }
  return null;
}
export function nettoyer(d) {
  if (!objet(d)) return null;
  return {
    titre: ligne(d.titre, 120), resume: ligne(d.resume, 300), sujet: ligne(d.sujet, 60), credit: ligne(d.credit, 150),
    image: IMAGE.test(d.image) ? d.image : "",
    sources: (Array.isArray(d.sources) ? d.sources : []).slice(0, 10).filter(objet).map(s => ({ nom: ligne(s.nom, 100).replace(/\|/g, "/"), url: /^http/.test(s.url) ? lien(s.url) : "" })).filter(s => s.nom),
    fiches: [...new Set((Array.isArray(d.fiches) ? d.fiches : []).filter(s => typeof s === "string" && SLUG.test(s)))].slice(0, 12),
    blocs: (Array.isArray(d.blocs) ? d.blocs : []).slice(0, 300).map(bloc).filter(Boolean),
  };
}
const manques = c => [...PARTIES.filter(k => !c[k]), ...(c.sources.length ? [] : ["source"]), ...(c.blocs.length ? [] : ["texte"])];
const envois = c => new Set([c.image, ...c.blocs.filter(b => b.t === "image").map(b => b.src)].filter(s => s.startsWith("envoi:")).map(s => s.slice(6)));
const enSlug = t => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/œ/g, "oe").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60).replace(/-+$/, "");
// le type est lu dans le fichier lui-même, jamais dans ce qu'annonce le navigateur
const type = o => o[0] === 0xff && o[1] === 0xd8 && o[2] === 0xff ? "image/jpeg"
  : String.fromCharCode(...o.slice(0, 4)) === "RIFF" && String.fromCharCode(...o.slice(8, 12)) === "WEBP" ? "image/webp"
  : o[0] === 0x89 && String.fromCharCode(...o.slice(1, 4)) === "PNG" ? "image/png" : "";

const lireLimite = async (request, max) => {
  if (Number(request.headers.get("Content-Length") || 0) > max) return null;
  const b = await request.arrayBuffer();
  return b.byteLength <= max ? b : null;
};
const lireJson = async request => {
  if (!(request.headers.get("Content-Type") || "").startsWith("application/json")) return null;
  const b = await lireLimite(request, MAX_TEXTE);
  try { const o = b && JSON.parse(new TextDecoder().decode(b)); return objet(o) ? o : null; } catch (e) { return null; }
};

export const appelerArticles = async (env, action, corps = {}) => {
  const e = env.ARTICLES.jurisdiction("eu");
  return e.get(e.idFromName("articles")).fetch("https://articles/" + action, { method: "POST", body: JSON.stringify({ ...corps, maintenant: Date.now() }) });
};
export const roleDe = async (env, id) => estAdmin(env, id) ? "admin" : env.ARTICLES ? (await (await appelerArticles(env, "role", { id })).json()).role : "";

const refus = (statut, erreur) => Response.json({ erreur }, { status: statut });
const METHODES = [[/^$/, "GET POST"], [/^equipe$/, "PUT"], [/^publies(\/[a-z0-9]{12}\/\d{1,4})?$/, "GET"], [/^[a-z0-9]{12}$/, "GET PUT DELETE"],
  [/^[a-z0-9]{12}\/(relire|reprendre|publier|retirer|image)$/, "POST"], [/^[a-z0-9]{12}\/image\/\d{1,4}$/, "GET"]];
export const methodes = reste => METHODES.find(([m]) => m.test(reste))?.[1].split(" ") || null;

// ce que le robot vient chercher : sans session, seulement ce qui est validé
export const publies = (env, reste) => {
  const [, id, n] = reste.split("/");
  return appelerArticles(env, id ? "image" : "publies", id ? { id, n, public: true } : {});
};

// qui = { id, pseudo }, déjà connu par sa session
export async function articles(request, env, reste, qui) {
  const admin = estAdmin(env, qui.id), q = { qui: { ...qui, admin } }, m = request.method, [id, quoi, n] = reste.split("/");
  if (!reste && m === "GET") return appelerArticles(env, "liste", q);
  if (reste === "equipe") {
    if (!admin) return refus(403, "Réservé à l'administration.");
    const o = await lireJson(request);
    if (!o || !DISCORD.test(o.id) || !["", "redacteur"].includes(o.role)) return refus(400, "Cet identifiant Discord n'est pas valable.");
    return appelerArticles(env, "equipe", { ...q, id: o.id, role: o.role, nom: ligne(o.nom, 40) });
  }
  if (quoi === "image" && m === "GET") return appelerArticles(env, "image", { ...q, id, n });
  if (quoi === "image") {
    const b = await lireLimite(request, MAX_IMAGE), o = b && new Uint8Array(b), t = o && type(o);
    if (!t) return refus(400, "Image refusée : WebP, JPEG ou PNG, 1 Mo au plus.");
    let s = "";
    for (let i = 0; i < o.length; i += 8192) s += String.fromCharCode(...o.subarray(i, i + 8192));
    return appelerArticles(env, "ajouterImage", { ...q, id, type: t, b64: btoa(s) });
  }
  if (m === "GET") return appelerArticles(env, "lire", { ...q, id });
  if (m === "DELETE") return appelerArticles(env, "supprimer", { ...q, id });
  const o = await lireJson(request);
  if (!o) return refus(400, "Article illisible ou trop long.");
  if (quoi) return appelerArticles(env, quoi, { ...q, id, rev: o.rev });
  const contenu = nettoyer(o.contenu);
  if (!contenu) return refus(400, "Article illisible.");
  if (!reste) {
    // reprendre un article déjà en ligne, écrit avant l'éditeur
    const i = objet(o.importe) && SLUG.test(o.importe.slug) && /^20\d\d-[01]\d-[0-3]\d$/.test(o.importe.date) ? { slug: o.importe.slug, date: o.importe.date, auteur: ligne(o.importe.auteur, 80) } : null;
    return appelerArticles(env, "creer", { ...q, contenu, importe: i });
  }
  return appelerArticles(env, "garder", { ...q, id, rev: o.rev, contenu, auteur: admin ? ligne(o.auteur, 80) : "" });
}

// Un seul objet durable pour tous les articles : les demandes passent une par une.
export class Articles {
  constructor(etat) { this.garde = etat.storage; }
  async fetch(request) {
    const action = new URL(request.url).pathname.slice(1), q = await request.json();
    if (!["role", "liste", "equipe", "publies", "image", "ajouterImage", "lire", "garder", "creer", "supprimer", "relire", "reprendre", "publier", "retirer", "oublier"].includes(action)) return refus(404, "Introuvable.");
    if (q.qui && !q.qui.admin) {
      const moi = (await this.equipiers())[q.qui.id];
      if (!moi) return refus(403, "Votre compte n'écrit pas encore sur le site.");
    }
    if (q.id && !["equipe", "role", "oublier"].includes(action)) {
      const a = ID.test(q.id) ? await this.garde.get("a:" + q.id) : null;
      if (!a || (q.qui && !q.qui.admin && a.proprio !== q.qui.id)) return refus(404, "Cet article n'existe pas.");
      q.a = a;
    }
    const r = await this[action](q);
    return r instanceof Response ? r : Response.json(r);
  }
  async equipiers() { return (await this.garde.get("equipe")) || {}; }
  async tous() { return [...(await this.garde.list({ prefix: "a:" })).values()]; }
  async poser(a, maintenant) { a.rev++; a.maj = maintenant; await this.garde.put("a:" + a.id, a); return this.montrer(a); }
  montrer(a) {
    const { enLigne, images, ...r } = a;
    return { ...r, enLigne: !!enLigne, modifie: !!enLigne && JSON.stringify(enLigne) !== JSON.stringify(a.contenu), manque: manques(a.contenu) };
  }
  async role({ id }) { return { role: (await this.equipiers())[id] ? "redacteur" : "" }; }
  async liste({ qui }) {
    const l = (await this.tous()).filter(a => qui.admin || a.proprio === qui.id).sort((a, b) => b.maj - a.maj)
      .map(a => { const { contenu: c, ...r } = this.montrer(a); return { ...r, titre: c.titre, image: c.image, sujet: c.sujet }; });
    return { id: qui.id, pseudo: qui.pseudo, role: qui.admin ? "admin" : "redacteur", articles: l, ...(qui.admin ? { equipe: await this.equipiers() } : {}) };
  }
  async equipe({ id, role, nom }) {
    const e = await this.equipiers();
    if (role) e[id] = { nom: nom || "Sans nom" }; else delete e[id];
    await this.garde.put("equipe", e);
    return { equipe: e };
  }
  async creer({ qui, contenu, importe, maintenant }) {
    const l = await this.tous();
    if (importe) {
      if (!qui.admin) return refus(403, "Réservé à l'administration.");
      const deja = l.find(a => a.slug === importe.slug);
      if (deja) return this.montrer(deja);
    }
    if (l.filter(a => a.proprio === qui.id && !a.slug).length >= MAX_BROUILLONS) return refus(429, "Vous avez déjà 30 brouillons. Supprimez-en un d'abord.");
    const id = [...crypto.getRandomValues(new Uint8Array(12))].map(x => (x % 36).toString(36)).join("");
    const a = { id, proprio: qui.id, auteur: importe?.auteur || qui.pseudo, etat: "brouillon", slug: importe?.slug || "", date: importe?.date || "", importe: !!importe, cree: maintenant, rev: 0, images: 0, contenu, enLigne: null };
    return this.poser(a, maintenant);
  }
  async lire({ a }) { return this.montrer(a); }
  ancien(a, rev) { return rev === a.rev ? null : Response.json({ erreur: "Cet article a changé ailleurs.", conflit: true, article: this.montrer(a) }, { status: 409 }); }
  async garder({ a, rev, contenu, auteur, maintenant }) {
    const vieux = this.ancien(a, rev);
    if (vieux) return vieux;
    Object.assign(a, { contenu, etat: "brouillon" }, auteur ? { auteur } : {}); // un changement après l'envoi demande une nouvelle relecture
    return this.poser(a, maintenant);
  }
  async ajouterImage({ a, type: t, b64 }) {
    const utiles = new Set([...envois(a.contenu), ...(a.enLigne ? envois(a.enLigne) : [])]);
    if (a.images >= MAX_IMAGES) {
      const libre = [...Array(a.images).keys()].map(String).find(n => !utiles.has(n));
      if (libre === undefined) return refus(429, "40 images au plus par article.");
      if (a.images >= 2000) return refus(429, "Trop d'images ont été envoyées dans cet article.");
      for (const k of (await this.garde.list({ prefix: `i:${a.id}:` })).keys()) if (!utiles.has(k.split(":")[2])) await this.garde.delete(k);
    }
    const n = a.images++;
    await this.garde.put(`i:${a.id}:${n}`, { type: t, b64 });
    await this.garde.put("a:" + a.id, a); // ni rev ni date : le texte en cours d'écriture n'est pas dérangé
    return { src: "envoi:" + n };
  }
  async image({ a, n, public: p }) {
    const i = p && !(a.enLigne && envois(a.enLigne).has(n)) ? null : await this.garde.get(`i:${a.id}:${n}`);
    return i ? new Response(Uint8Array.from(atob(i.b64), c => c.charCodeAt(0)), { headers: { "Content-Type": i.type } }) : refus(404, "Image introuvable.");
  }
  async relire({ a, rev, maintenant }) {
    const vieux = this.ancien(a, rev), manque = manques(a.contenu);
    if (vieux) return vieux;
    if (manque.length) return Response.json({ erreur: "Il manque encore quelque chose.", manque }, { status: 400 });
    a.etat = "relire";
    return this.poser(a, maintenant);
  }
  async reprendre({ a, rev, maintenant }) {
    const vieux = this.ancien(a, rev);
    if (vieux) return vieux;
    a.etat = "brouillon";
    return this.poser(a, maintenant);
  }
  // rev : ce qui part en ligne est exactement ce que la personne avait sous les yeux
  async publier({ qui, a, rev, maintenant }) {
    if (!qui.admin) return refus(403, "Réservé à l'administration.");
    const vieux = this.ancien(a, rev), manque = manques(a.contenu);
    if (vieux) return vieux;
    if (manque.length) return Response.json({ erreur: "Il manque encore quelque chose.", manque }, { status: 400 });
    if (!a.slug) {
      const pris = new Set((await this.tous()).map(x => x.slug)), base = enSlug(a.contenu.titre) || "article-" + a.id;
      let s = base;
      for (let k = 2; pris.has(s); k++) s = `${base}-${k}`;
      a.slug = s;
      a.date = new Intl.DateTimeFormat("fr-CA", { timeZone: "Europe/Paris" }).format(maintenant);
    }
    Object.assign(a, { etat: "publie", enLigne: a.contenu, retire: false });
    return this.poser(a, maintenant);
  }
  async retirer({ qui, a, rev, maintenant }) {
    if (!qui.admin) return refus(403, "Réservé à l'administration.");
    const vieux = this.ancien(a, rev);
    if (vieux) return vieux;
    if (!a.slug) return refus(400, "Cet article n'est pas en ligne.");
    Object.assign(a, { etat: "brouillon", enLigne: null, retire: true });
    return this.poser(a, maintenant);
  }
  async effacer(a) {
    for (const k of (await this.garde.list({ prefix: `i:${a.id}:` })).keys()) await this.garde.delete(k);
    await this.garde.delete("a:" + a.id);
  }
  async supprimer({ a }) {
    if (a.slug && !a.importe || a.enLigne || a.retire) return refus(400, "Cet article a déjà été publié : il peut être retiré du site, pas supprimé.");
    await this.effacer(a);
    return { supprime: true };
  }
  // compte supprimé : ses brouillons partent, ses articles publiés restent sur le site
  async oublier({ id }) {
    for (const a of await this.tous()) {
      if (a.proprio !== id) continue;
      if (!a.enLigne && !a.retire) await this.effacer(a);
      else { a.proprio = ""; await this.garde.put("a:" + a.id, a); }
    }
    const e = await this.equipiers();
    if (e[id]) { delete e[id]; await this.garde.put("equipe", e); }
    return { ok: true };
  }
  async publies() {
    const l = await this.tous();
    return { articles: l.filter(a => a.enLigne).map(a => ({ id: a.id, slug: a.slug, date: a.date, auteur: a.auteur, importe: a.importe, contenu: a.enLigne })), retires: l.filter(a => a.retire).map(a => ({ id: a.id, slug: a.slug })) };
  }
}
