// Worker Cloudflare : reçoit le formulaire « Signaler un bug » (et les suggestions) et crée une issue GitHub.
// Il répond sur https://personalegrimoireducoeur.fr/api/signaler (route du site, aucun DNS à toucher).
// Il agit au nom de l'application GitHub « Grimoire Signalements », installée sur l'organisation.
// Variable : GITHUB_APP_ID. Secrets : TURNSTILE_SECRET, GITHUB_APP_PRIVATE_KEY (le .pem de l'application).
// KV facultatif : LIMITES (5 envois par connexion et par heure, 30 tickets par jour en tout,
// blocage de 24 h après des refus répétés ou posé à la main, repérage des doublons sur 30 jours).

const ORIGINES_AUTORISEES = ["https://personalegrimoireducoeur.fr", "http://localhost:8000"];
const ORG = "Grimoire-du-Coeur";
const HOTE_TURNSTILE = "personalegrimoireducoeur.fr";

const DEPOT_CAPTURES = "Grimoire-du-Coeur/signalements";
const LIMITE_PAR_HEURE = 5;
const LIMITE_PAR_JOUR = 30;
const REFUS_AVANT_BLOCAGE = 10;
const DUREE_BLOCAGE = 86400;
const DUREE_DOUBLON = 30 * 86400;
const DISCORD = "https://discord.gg/personafr";
const MAX_IMAGES = 8;
const MAX_OCTETS_IMAGE = 4 * 1024 * 1024;
const MAX_OCTETS_TOTAL = 18 * 1024 * 1024;
const TYPES_IMAGES = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

// Jeu -> dépôt GitHub. La table est ici, pas côté navigateur : on ne peut pas viser un autre dépôt.
// Le dépôt du site est privé : ses tickets répondraient 404 aux visiteurs. Les jeux sans dépôt public à eux,
// le site lui-même et « autre » vont donc dans le dépôt public `signalements`, avec une étiquette.
// p2ep ira dans le dépôt de DenshoTrad dès qu'il existera.
const SIGNALEMENTS = DEPOT_CAPTURES;
// « Autre » est accepté pour tous les jeux ; « libre » accepte n'importe quel texte.
const PPSSPP = ["PPSSPP PC", "PPSSPP Steam Deck", "PPSSPP Mac", "PPSSPP Linux", "PPSSPP Android", "PPSSPP iOS", "PSP", "PS Vita"];
const JEUX = {
  p2is: { nom: "Persona 2: Innocent Sin", depot: "Grimoire-du-Coeur/P2-IS-FR-PSP", supports: PPSSPP },
  p1: { nom: "Persona 1 (PSP)", depot: "Grimoire-du-Coeur/P1-FR-PSP", supports: PPSSPP },
  p2ep: { nom: "Persona 2: Eternal Punishment", depot: SIGNALEMENTS, etiquette: "jeu : Persona 2 Eternal Punishment", supports: PPSSPP },
  jackbros: { nom: "Jack Bros.", depot: "Grimoire-du-Coeur/JackBros-FR-VB", supports: ["Mednafen", "RetroArch", "Virtual Boy"] },
  smt2: { nom: "Shin Megami Tensei II", depot: "Grimoire-du-Coeur/SMT-II-FR-PSX", supports: ["DuckStation", "PS1", "PS2"] },
  synchro: { nom: "Synchronicity Prologue", depot: SIGNALEMENTS, etiquette: "jeu : Synchronicity Prologue", supports: ["PC"] },
  pq2: { nom: "Persona Q2", depot: "Grimoire-du-Coeur/PQ2-FR-3DS", supports: ["Azahar / Citra", "Nintendo 3DS"] },
  site: { nom: "Le site lui-même", depot: SIGNALEMENTS, etiquette: "le site", supports: ["Ordinateur", "Téléphone", "Tablette"] },
  autre: { nom: "Autre jeu ou autre patch", depot: SIGNALEMENTS, etiquette: "autre jeu", supports: [], libre: true },
};

const TYPES = {
  bug: {
    prefixe: "[Signalement]",
    etiquette: "signalement",
    pied: "Signalement envoyé depuis le formulaire du site (personalegrimoireducoeur.fr/signaler/).",
    trop: "Trop de signalements depuis votre connexion. Réessayez dans une heure.",
    capture: "Capture d'un signalement",
    encore: "Signalé de nouveau depuis le formulaire du site.",
  },
  suggestion: {
    prefixe: "[Suggestion]",
    etiquette: "suggestion",
    pied: "Suggestion envoyée depuis le formulaire du site (personalegrimoireducoeur.fr/signaler/).",
    trop: "Trop de suggestions depuis votre connexion. Réessayez dans une heure.",
    capture: "Capture d'une suggestion",
    encore: "Suggestion reçue de nouveau depuis le formulaire du site.",
  },
};

export default {
  async fetch(request, env) {
    const origine = request.headers.get("Origin") || "";
    const autorisee = ORIGINES_AUTORISEES.includes(origine);
    const cors = autorisee
      ? { "Access-Control-Allow-Origin": origine, "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type", "Access-Control-Max-Age": "86400", Vary: "Origin" }
      : { Vary: "Origin" };

    if (new URL(request.url).pathname.replace(/\/$/, "") !== "/api/signaler") return new Response("Introuvable", { status: 404 });

    if (request.method === "OPTIONS") {
      return new Response(null, { status: autorisee ? 204 : 403, headers: cors });
    }
    if (request.method !== "POST") return reponse(405, "Méthode non autorisée.", cors);
    if (!autorisee) return reponse(403, "Origine non autorisée.", cors);

    try {
      return await traiter(request, env, cors);
    } catch (e) {
      console.error("Erreur inattendue", e && e.message);
      return reponse(500, "Une erreur est survenue de notre côté. Réessayez dans un moment ou passez par Discord.", cors);
    }
  },
};

async function traiter(request, env, cors) {
  const longueur = Number(request.headers.get("Content-Length") || 0);
  if (longueur > MAX_OCTETS_TOTAL + 200000) return reponse(413, "Les images sont trop lourdes en tout.", cors);

  let form;
  try {
    form = await request.formData();
  } catch {
    return reponse(400, "Formulaire illisible.", cors);
  }

  // Pot de miel : un humain ne remplit pas ce champ caché. On répond « ok » pour ne rien apprendre aux robots.
  if (texte(form, "site_web", 200)) return json(200, { ok: true, url: "https://github.com/Grimoire-du-Coeur" }, cors);

  const cleJeu = texte(form, "jeu", 30);
  const jeu = Object.hasOwn(JEUX, cleJeu) ? JEUX[cleJeu] : null;
  if (!jeu) return reponse(400, "Choisissez un jeu dans la liste.", cors);

  const type = texte(form, "type", 20) === "suggestion" ? "suggestion" : "bug";
  const autreJeu = cleJeu === "autre" ? texte(form, "autre_jeu", 80).replace(/\s+/g, " ") : "";
  if (cleJeu === "autre" && !autreJeu) return reponse(400, "Indiquez le nom du jeu ou du patch.", cors);

  const description = texte(form, "description", 5000);
  if (description.length < 20) return reponse(400, "La description doit faire au moins 20 caractères.", cors);

  const brut = texte(form, "support", 40);
  const support = jeu.libre || brut === "Autre" || jeu.supports.includes(brut) ? brut : "";
  const version = texte(form, "version", 60);
  const lieu = type === "suggestion" ? "" : texte(form, "lieu", 200);
  // L'ancien champ « discord » reste lu : la page en ligne l'envoie encore.
  const contact = texte(form, "contact", 60) || texte(form, "discord", 60);

  const images = form.getAll("images").filter((f) => f && typeof f === "object" && "size" in f && f.size > 0);
  if (images.length > MAX_IMAGES) return reponse(400, "Huit images au maximum.", cors);
  let total = 0;
  for (const f of images) {
    if (!TYPES_IMAGES[f.type]) return reponse(400, "Les images doivent être en JPG, PNG ou WebP.", cors);
    if (f.size > MAX_OCTETS_IMAGE) return reponse(400, "Une image dépasse 4 Mo.", cors);
    total += f.size;
  }
  if (total > MAX_OCTETS_TOTAL) return reponse(413, "Les images sont trop lourdes en tout.", cors);

  const ip = request.headers.get("CF-Connecting-IP") || "";
  if (!env.TURNSTILE_SECRET || !env.GITHUB_APP_ID || !env.GITHUB_APP_PRIVATE_KEY) return reponse(500, "Le service n'est pas encore configuré.", cors);

  const jeton = texte(form, "turnstile", 4096);
  if (!jeton || !(await verifierTurnstile(jeton, ip, env.TURNSTILE_SECRET))) {
    return reponse(403, "La vérification anti-robot a échoué. Rechargez la page et réessayez.", cors);
  }

  // Limites : après Turnstile, avant tout dépôt d'image. Sans KV (ou KV en panne), on laisse passer.
  const maintenant = Date.now();
  const heure = Math.floor(maintenant / 3600000);
  const jour = new Date(maintenant).toISOString().slice(0, 10);
  if (ip) {
    if ((await kvLire(env, "bloque:" + ip)) !== null) return reponse(429, "Votre connexion est bloquée pour le moment. Écrivez-nous sur Discord : " + DISCORD, cors);
    const cle = "ip:" + ip + ":" + heure;
    const n = Number((await kvLire(env, cle)) || 0);
    if (n >= LIMITE_PAR_HEURE) {
      const cleRefus = "refus:" + ip + ":" + heure;
      const refus = Number((await kvLire(env, cleRefus)) || 0) + 1;
      await kvEcrire(env, cleRefus, String(refus), 3700);
      if (refus >= REFUS_AVANT_BLOCAGE) await kvEcrire(env, "bloque:" + ip, "auto", DUREE_BLOCAGE);
      return reponse(429, TYPES[type].trop, cors);
    }
    await kvEcrire(env, cle, String(n + 1), 3700);
  }
  const cleJour = "jour:" + jour;
  const duJour = Number((await kvLire(env, cleJour)) || 0);
  if (duJour >= LIMITE_PAR_JOUR) return reponse(429, "Le formulaire a déjà reçu beaucoup de messages aujourd'hui. Écrivez-nous sur Discord : " + DISCORD, cors);

  // Doublon : même type, même jeu et même texte depuis moins de 30 jours, on commente le ticket existant.
  const texteNormalise = description.toLowerCase().replace(/\s+/g, " ").trim();
  const cleDoublon = "doublon:" + (await empreinte(type + "\n" + cleJeu + "\n" + autreJeu.toLowerCase() + "\n" + texteNormalise));
  const ancien = ticketConnu(await kvLire(env, cleDoublon));
  // Un ticket mémorisé dans un autre dépôt (ancienne table des jeux) est ignoré.
  if (ancien && ancien.url.startsWith("https://github.com/" + jeu.depot + "/issues/")) {
    try {
      const res = await github(env, "POST", "/repos/" + jeu.depot + "/issues/" + ancien.numero + "/comments", {
        body: TYPES[type].encore + (contact ? "\n\nContact : " + cellule(contact) : ""),
      });
      if (res.ok) return json(200, { ok: true, url: ancien.url, doublon: true }, cors);
      console.error("Commentaire de doublon refusé", res.status);
    } catch {
      console.error("Commentaire de doublon impossible");
    }
  }

  // Images : on vérifie les premiers octets, puis on les dépose dans le dépôt des captures.
  const liens = [];
  const dossier = jour.slice(0, 4) + "/" + jour.slice(5, 7);
  for (const f of images) {
    const octets = new Uint8Array(await f.arrayBuffer());
    const ext = TYPES_IMAGES[f.type];
    if (!signatureValide(octets, ext)) return reponse(400, "Une des images n'est pas un vrai fichier JPG, PNG ou WebP.", cors);
    const chemin = dossier + "/" + crypto.randomUUID() + "." + ext;
    const res = await github(env, "PUT", "/repos/" + DEPOT_CAPTURES + "/contents/" + chemin, {
      message: TYPES[type].capture,
      content: base64(octets),
    });
    if (!res.ok) {
      console.error("Dépôt de l'image refusé", res.status);
      return reponse(502, "Impossible d'enregistrer les captures pour l'instant. Réessayez sans image ou passez par Discord.", cors);
    }
    const data = await res.json();
    liens.push((data.content && data.content.download_url) || "https://raw.githubusercontent.com/" + DEPOT_CAPTURES + "/main/" + chemin);
  }

  const nomTitre = cleJeu === "autre" ? autreJeu : jeu.nom;
  const titre = TYPES[type].prefixe + " " + neutraliser(nomTitre) + " : " + debut(description, 70);
  const corps = construireCorps({ type, jeu, autreJeu, version, support, lieu, contact, description, liens });
  const etiquettes = [TYPES[type].etiquette];
  if (jeu.etiquette) etiquettes.push(jeu.etiquette);

  let res = await github(env, "POST", "/repos/" + jeu.depot + "/issues", { title: titre, body: corps, labels: etiquettes });
  if (res.status === 422) res = await github(env, "POST", "/repos/" + jeu.depot + "/issues", { title: titre, body: corps });
  if (!res.ok) {
    console.error("Création de l'issue refusée", res.status);
    return reponse(502, "Le ticket n'a pas pu être créé. Réessayez plus tard ou passez par Discord.", cors);
  }
  const issue = await res.json();
  await kvEcrire(env, cleJour, String(duJour + 1), 172800);
  await kvEcrire(env, cleDoublon, JSON.stringify({ numero: issue.number, url: issue.html_url }), DUREE_DOUBLON);
  return json(200, { ok: true, url: issue.html_url }, cors);
}

// Les seuls accès au KV. Ni la clé ni le message d'erreur dans les journaux : ils peuvent contenir l'adresse IP.
async function kvLire(env, cle) {
  if (!env.LIMITES) return null;
  try {
    return await env.LIMITES.get(cle);
  } catch {
    console.error("KV LIMITES illisible");
    return null;
  }
}
async function kvEcrire(env, cle, valeur, duree) {
  if (!env.LIMITES) return;
  try {
    await env.LIMITES.put(cle, valeur, { expirationTtl: duree });
  } catch {
    console.error("KV LIMITES non modifiable");
  }
}

async function empreinte(s) {
  const octets = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
  return Array.from(octets, (o) => o.toString(16).padStart(2, "0")).join("");
}

// Ticket mémorisé pour un doublon, ou null si la valeur est absente ou mal formée.
function ticketConnu(valeur) {
  try {
    const { numero, url } = JSON.parse(valeur);
    return Number.isInteger(numero) && numero > 0 && typeof url === "string" && url.startsWith("https://github.com/") ? { numero, url } : null;
  } catch {
    return null;
  }
}

function construireCorps({ type, jeu, autreJeu, version, support, lieu, contact, description, liens }) {
  const lignes = [
    ["Jeu", jeu.nom],
    ["Nom du jeu ou du patch", autreJeu],
    ["Version du patch", version],
    ["Support", support],
    ["Endroit dans le jeu", lieu],
    ["Pseudo Discord ou GitHub", contact],
  ].filter(([, v]) => v);
  let md = "| Info | Valeur |\n| --- | --- |\n";
  for (const [k, v] of lignes) md += "| " + k + " | " + cellule(v) + " |\n";
  md += "\n## Description\n\n" + neutraliser(description) + "\n";
  if (liens.length) {
    md += "\n## Captures d'écran\n\n";
    liens.forEach((u, i) => { md += "![Capture " + (i + 1) + "](" + u + ")\n\n"; });
  }
  md += "\n---\n" + TYPES[type].pied + "\n";
  return md;
}

function texte(form, nom, max) {
  const v = form.get(nom);
  return typeof v === "string" ? v.replace(/\r\n/g, "\n").trim().slice(0, max) : "";
}

// Empêche les mentions @pseudo de prévenir quelqu'un sur GitHub.
function neutraliser(s) {
  return s.replace(/@(?=[A-Za-z0-9_-])/g, "@​");
}
function cellule(s) {
  return neutraliser(s).replace(/\|/g, "\\|").replace(/\n+/g, " ");
}
function debut(s, max) {
  const une = neutraliser(s).replace(/\s+/g, " ");
  return une.length > max ? une.slice(0, max - 1).trimEnd() + "…" : une;
}

function signatureValide(o, ext) {
  if (ext === "png") return o.length > 8 && o[0] === 0x89 && o[1] === 0x50 && o[2] === 0x4e && o[3] === 0x47;
  if (ext === "jpg") return o.length > 3 && o[0] === 0xff && o[1] === 0xd8 && o[2] === 0xff;
  return o.length > 12 && o[0] === 0x52 && o[1] === 0x49 && o[2] === 0x46 && o[3] === 0x46 && o[8] === 0x57 && o[9] === 0x45 && o[10] === 0x42 && o[11] === 0x50;
}

function base64(octets) {
  let s = "";
  for (let i = 0; i < octets.length; i += 0x8000) s += String.fromCharCode.apply(null, octets.subarray(i, i + 0x8000));
  return btoa(s);
}

async function verifierTurnstile(jeton, ip, secret) {
  const corps = new FormData();
  corps.append("secret", secret);
  corps.append("response", jeton);
  if (ip) corps.append("remoteip", ip);
  try {
    const r = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body: corps });
    const d = await r.json();
    // Le jeton doit venir de notre widget, posé sur notre site (ou des clés de test en local).
    return d.success === true && (d.hostname === HOTE_TURNSTILE || d.hostname === "localhost" || d.hostname === "example.com");
  } catch {
    return false;
  }
}

// ---- Authentification de l'application GitHub ----
// 1) un JWT signé avec la clé privée de l'application (RS256, valable 9 minutes) ;
// 2) échangé contre un jeton d'installation (valable 1 heure), gardé en mémoire tant que le Worker vit.
let jetonCache = null;

async function jetonInstallation(env) {
  if (jetonCache && jetonCache.expire - Date.now() > 5 * 60 * 1000) return jetonCache.jeton;
  const jwt = await jwtApplication(env);
  const entetes = { Authorization: "Bearer " + jwt, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "grimoire-signaler" };
  const inst = await fetch("https://api.github.com/orgs/" + ORG + "/installation", { headers: entetes });
  if (!inst.ok) throw new Error("installation introuvable (" + inst.status + ")");
  const { id } = await inst.json();
  const r = await fetch("https://api.github.com/app/installations/" + id + "/access_tokens", { method: "POST", headers: entetes });
  if (!r.ok) throw new Error("jeton d'installation refusé (" + r.status + ")");
  const d = await r.json();
  jetonCache = { jeton: d.token, expire: Date.parse(d.expires_at) };
  return d.token;
}

async function jwtApplication(env) {
  const maintenant = Math.floor(Date.now() / 1000);
  const b64url = (o) => base64(typeof o === "string" ? new TextEncoder().encode(o) : o).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
  const entete = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const charge = b64url(JSON.stringify({ iat: maintenant - 60, exp: maintenant + 540, iss: String(env.GITHUB_APP_ID) }));
  const cle = await crypto.subtle.importKey("pkcs8", cleEnPkcs8(env.GITHUB_APP_PRIVATE_KEY), { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", cle, new TextEncoder().encode(entete + "." + charge));
  return entete + "." + charge + "." + b64url(new Uint8Array(signature));
}

// GitHub fournit la clé au format PKCS#1 (« BEGIN RSA PRIVATE KEY ») que WebCrypto refuse :
// on l'emballe ici en PKCS#8, pour coller le .pem tel quel dans le secret, sans conversion à faire.
function cleEnPkcs8(pem) {
  const pkcs1 = pem.includes("BEGIN RSA PRIVATE KEY");
  const der = Uint8Array.from(atob(pem.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "")), (c) => c.charCodeAt(0));
  if (!pkcs1) return der.buffer;
  const longueur = (n) => (n < 128 ? [n] : n < 256 ? [0x81, n] : [0x82, n >> 8, n & 255]);
  const algo = [0x30, 0x0d, 0x06, 0x09, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x01, 0x01, 0x05, 0x00];
  const octetString = [0x04, ...longueur(der.length)];
  const interieur = 3 + algo.length + octetString.length + der.length;
  const tete = [0x30, ...longueur(interieur), 0x02, 0x01, 0x00, ...algo, ...octetString];
  const sortie = new Uint8Array(tete.length + der.length);
  sortie.set(tete, 0);
  sortie.set(der, tete.length);
  return sortie.buffer;
}

async function github(env, methode, chemin, corps) {
  const jeton = await jetonInstallation(env);
  return fetch("https://api.github.com" + chemin, {
    method: methode,
    headers: {
      Authorization: "Bearer " + jeton,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "grimoire-signaler",
      "Content-Type": "application/json",
    },
    body: JSON.stringify(corps),
  });
}

function json(statut, objet, cors) {
  return new Response(JSON.stringify(objet), { status: statut, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...cors } });
}
function reponse(statut, erreur, cors) {
  return json(statut, { ok: false, erreur }, cors);
}
