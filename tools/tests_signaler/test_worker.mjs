// Test hors ligne du Worker worker/signaler : faux fetch, faux KV, horloge figée, clé RSA jetable.
// Aucune dépendance, aucun accès au réseau. Tout passe par l'export par défaut du Worker.
// Usage : node tools/tests_signaler/test_worker.mjs [--worker <chemin d'un index.js>]

import { generateKeyPairSync } from "node:crypto";
import { copyFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ORIGINE = "https://personalegrimoireducoeur.fr";
const ADRESSE = ORIGINE + "/api/signaler";
const ORG = "Grimoire-du-Coeur";
const DEPOT_PRIVE = ORG + "/site"; // seulement pour vérifier que rien n'y va, et pour l'ancien doublon
const DEPOT_CAPTURES = ORG + "/signalements";
const IP_DOREE = "203.0.113.7";
const HEURE = 3600000;
const JOUR = 24 * HEURE;
const MIO = 1024 * 1024;
const DEBUT_HORLOGE = Date.UTC(2026, 11, 22, 10, 0, 0);

const MSG_429_BUG = "Trop de signalements depuis votre connexion. Réessayez dans une heure.";
const MSG_429_SUGGESTION = "Trop de suggestions depuis votre connexion. Réessayez dans une heure.";
const PIED_BUG = "Signalement envoyé depuis le formulaire du site (personalegrimoireducoeur.fr/signaler/).";
const PIED_SUGGESTION = "Suggestion envoyée depuis le formulaire du site (personalegrimoireducoeur.fr/signaler/).";
const LIGNE_CONTACT = "Pseudo Discord ou GitHub";
const LIGNE_AUTRE = "Nom du jeu ou du patch";

const SUPPORTS_ACTUELS = ["PPSSPP PC", "PPSSPP Android", "PPSSPP iOS", "PSP", "PS Vita", "Autre"];
const SUPPORTS_PPSSPP = ["PPSSPP PC", "PPSSPP Steam Deck", "PPSSPP Mac", "PPSSPP Linux", "PPSSPP Android", "PPSSPP iOS", "PSP", "PS Vita", "Autre"];
const SUPPORTS_PAR_JEU = {
  p2is: SUPPORTS_PPSSPP,
  p1: SUPPORTS_PPSSPP,
  p2ep: SUPPORTS_PPSSPP,
  smt2: ["DuckStation", "PS1", "PS2", "Autre"],
  jackbros: ["Mednafen", "RetroArch", "Virtual Boy", "Autre"],
  pq2: ["Azahar / Citra", "Nintendo 3DS", "Autre"],
  synchro: ["PC", "Autre"],
  site: ["Ordinateur", "Téléphone", "Tablette", "Autre"],
  autre: ["Autre", "Amiga 500"],
};

// ---- Horloge figée et déplaçable ----
const VraieDate = Date;
let horloge = DEBUT_HORLOGE;
class FausseDate extends VraieDate {
  constructor(...args) {
    if (args.length) super(...args);
    else super(horloge);
  }
  static now() {
    return horloge;
  }
}

// ---- Clé jetable et environnement factice ----
const { privateKey } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  privateKeyEncoding: { type: "pkcs1", format: "pem" },
  publicKeyEncoding: { type: "spki", format: "pem" },
});

// ---- Faux réseau ----
let monde = null; // état du cas en cours
let numeroIssue = 0;
const appelsGithub = []; // tous les cas confondus, pour le contrôle des adresses IP
const lignesConsole = [];
const ipUtilisees = new Set();

function reponseJson(statut, objet) {
  return new Response(JSON.stringify(objet), { status: statut, headers: { "Content-Type": "application/json" } });
}

async function fauxFetch(entree, options = {}) {
  const url = String(entree && entree.url ? entree.url : entree);
  const methode = (options.method || "GET").toUpperCase();
  let corps = options.body;
  if (corps instanceof FormData) corps = Object.fromEntries(corps.entries());
  const appel = { methode, url, corps };
  monde.appels.push(appel);
  if (url.startsWith("https://api.github.com")) appelsGithub.push(appel);

  if (methode === "POST" && url === "https://challenges.cloudflare.com/turnstile/v0/siteverify") {
    return reponseJson(200, monde.turnstile);
  }
  const u = new URL(url);
  if (u.origin === "https://api.github.com") {
    const chemin = u.pathname;
    if (methode === "GET" && chemin === "/orgs/" + ORG + "/installation") return reponseJson(200, { id: 4242 });
    if (methode === "POST" && chemin === "/app/installations/4242/access_tokens") {
      return reponseJson(201, { token: "jeton-factice", expires_at: new VraieDate(horloge + HEURE).toISOString() });
    }
    if (methode === "PUT" && chemin.startsWith("/repos/" + DEPOT_CAPTURES + "/contents/")) {
      const fichier = chemin.slice(("/repos/" + DEPOT_CAPTURES + "/contents/").length);
      appel.lien = "https://raw.githubusercontent.com/" + DEPOT_CAPTURES + "/main/" + fichier;
      return reponseJson(201, { content: { download_url: appel.lien } });
    }
    const commentaire = chemin.match(/^\/repos\/(.+)\/issues\/(\d+)\/comments$/);
    if (methode === "POST" && commentaire) {
      appel.depot = commentaire[1];
      appel.numero = Number(commentaire[2]);
      if (monde.commentaire === "exception") throw new Error("panne du réseau factice");
      if (monde.commentaire === "500") return reponseJson(500, { message: "erreur factice" });
      return reponseJson(201, { id: 1 });
    }
    const issue = chemin.match(/^\/repos\/(.+)\/issues$/);
    if (methode === "POST" && issue) {
      appel.depot = issue[1];
      appel.ticket = JSON.parse(corps);
      if (monde.refus422 && appel.ticket.labels) return reponseJson(422, { message: "étiquette inconnue" });
      numeroIssue += 1;
      appel.numero = numeroIssue;
      appel.lien = "https://github.com/" + appel.depot + "/issues/" + numeroIssue;
      return reponseJson(201, { number: numeroIssue, html_url: appel.lien });
    }
  }
  monde.violations.push("réseau interdit : " + methode + " " + url);
  throw new Error("réseau interdit");
}

// ---- Faux KV ----
// Les manquements sont notés dans monde.violations : une exception levée ici serait avalée par le Worker.
function fauxKV(panne) {
  const donnees = new Map();
  const operations = [];
  const lire = (cle) => {
    const e = donnees.get(cle);
    if (!e) return null;
    if (e.expire <= horloge) {
      donnees.delete(cle);
      return null;
    }
    return e.valeur;
  };
  return {
    donnees,
    operations,
    async get(cle, options) {
      operations.push({ op: "get", cle });
      if (panne === "get" || panne === "tout") throw new Error("KV en panne (get) sur " + cle);
      const v = lire(cle);
      const type = typeof options === "string" ? options : options && options.type;
      return v !== null && type === "json" ? JSON.parse(v) : v;
    },
    async put(cle, valeur, options) {
      const ttl = options && options.expirationTtl;
      operations.push({ op: "put", cle, valeur, ttl });
      if (!(ttl >= 60)) monde.violations.push("put KV sans expirationTtl >= 60 : " + cle.split(":")[0]);
      if (panne === "put" || panne === "tout") throw new Error("KV en panne (put) sur " + cle);
      donnees.set(cle, { valeur: String(valeur), expire: horloge + ttl * 1000 });
    },
    async delete() {
      monde.violations.push("delete KV interdit");
    },
    async list() {
      monde.violations.push("list KV interdit");
      return { keys: [], list_complete: true };
    },
  };
}

// ---- Outils des cas ----
let compteurIp = 0;
let compteurTexte = 0;

function ipNeuve() {
  compteurIp += 1;
  return "198.51." + (100 + Math.floor(compteurIp / 250)) + "." + ((compteurIp % 250) + 1);
}

function verifie(condition, message) {
  if (!condition) throw new Error(message);
}

function egal(obtenu, attendu, quoi) {
  const a = JSON.stringify(obtenu);
  const b = JSON.stringify(attendu);
  if (a !== b) throw new Error(quoi + " : obtenu " + a + ", attendu " + b);
}

function statut(r, attendu) {
  if (r.statut !== attendu) {
    throw new Error("statut " + r.statut + " au lieu de " + attendu + (r.json && r.json.erreur ? " (« " + r.json.erreur + " »)" : ""));
  }
}

const SIGNATURES = {
  png: { type: "image/png", octets: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] },
  jpg: { type: "image/jpeg", octets: [0xff, 0xd8, 0xff, 0xe0] },
  faux: { type: "image/png", octets: [0x41, 0x42, 0x43, 0x44] },
};

function image(genre = "png", taille = 32) {
  const s = SIGNATURES[genre];
  const octets = new Uint8Array(taille);
  octets.set(s.octets, 0);
  return new File([octets], "capture." + genre, { type: s.type });
}

const images = (n, taille) => Array.from({ length: n }, () => image("png", taille));

function lignes(md) {
  const table = {};
  for (const l of md.split("\n## Description")[0].split("\n")) {
    const m = l.match(/^\| (.*?) \| (.*) \|$/);
    if (m && m[1] !== "Info" && m[1] !== "---") table[m[1]] = m[2];
  }
  return table;
}

function contexte(worker, { panne = null, sansKV = false } = {}) {
  const kv = fauxKV(panne);
  const env = { TURNSTILE_SECRET: "secret-factice", GITHUB_APP_ID: "1", GITHUB_APP_PRIVATE_KEY: privateKey };
  if (!sansKV) env.LIMITES = kv;
  const c = {
    kv,
    ip: ipNeuve(),
    // Repart d'un KV vide et d'une adresse neuve, pour les boucles.
    neuf() {
      kv.donnees.clear();
      c.ip = ipNeuve();
    },
    // Envoie un formulaire. Sans description imposée, elle est unique (jamais un doublon).
    async envoyer(champs = {}, { photos = [], ip = c.ip, origine = ORIGINE } = {}) {
      compteurTexte += 1;
      const tous = { jeu: "p2is", description: "Le texte sort de la bulle, essai numéro " + compteurTexte + ".", turnstile: "jeton", ...champs };
      const form = new FormData();
      for (const [nom, valeur] of Object.entries(tous)) if (valeur !== undefined) form.append(nom, valeur);
      for (const f of photos) form.append("images", f);
      ipUtilisees.add(ip);
      const requete = new Request(ADRESSE, { method: "POST", body: form, headers: { Origin: origine, "CF-Connecting-IP": ip } });
      const r = await worker.fetch(requete, env);
      const brut = await r.text();
      let json = null;
      try {
        json = JSON.parse(brut);
      } catch {
        // réponse non JSON : les vérifications de statut le signaleront
      }
      return { statut: r.status, json };
    },
    issues: () => monde.appels.filter((a) => a.methode === "POST" && a.ticket),
    puts: () => monde.appels.filter((a) => a.methode === "PUT"),
    commentaires: () => monde.appels.filter((a) => a.methode === "POST" && /\/comments$/.test(a.url)),
    github: () => monde.appels.filter((a) => a.url.startsWith("https://api.github.com")),
    // Envoie, exige un 200 avec un nouveau ticket et le renvoie.
    async ticket(champs, options) {
      const avant = c.issues().length;
      const r = await c.envoyer(champs, options);
      statut(r, 200);
      verifie(c.issues().length > avant, "aucun ticket créé");
      const a = c.issues().at(-1);
      return { r, depot: a.depot, numero: a.numero, lien: a.lien, titre: a.ticket.title, md: a.ticket.body, etiquettes: a.ticket.labels, table: lignes(a.ticket.body) };
    },
    // Remplit la limite horaire de l'adresse courante.
    async cinq(champs = {}) {
      for (let i = 0; i < 5; i++) statut(await c.envoyer(champs), 200);
    },
    // Crée n tickets, cinq par adresse.
    async remplirJour(n) {
      let ip = ipNeuve();
      for (let i = 0; i < n; i++) {
        if (i && i % 5 === 0) ip = ipNeuve();
        statut(await c.envoyer({}, { ip }), 200);
      }
    },
  };
  return c;
}

// ---- Les cas ----
const cas = [];
const ajoute = (groupe, nom, fonction, options) => cas.push({ groupe, nom, fonction, options });

// compat : la page en ligne aujourd'hui doit marcher avec l'ancien comme avec le nouveau Worker.
const DOREE = {
  jeu: "p2is",
  version: "1.2",
  support: "PPSSPP PC",
  lieu: "chapitre 2",
  description: "Le texte déborde de la bulle @chene ici.",
  discord: "moi",
  site_web: "",
  turnstile: "jeton",
};

ajoute("compat", "requête de référence de la page actuelle", async (c) => {
  const t = await c.ticket(DOREE, { ip: IP_DOREE });
  egal(t.r.json.ok, true, "ok");
  egal(t.r.json.url, t.lien, "url");
  egal(c.issues()[0].url, "https://api.github.com/repos/" + ORG + "/P2-IS-FR-PSP/issues", "adresse de l'issue");
  egal(t.titre, "[Signalement] Persona 2: Innocent Sin : Le texte déborde de la bulle @\u200bchene ici.", "titre");
  egal(t.etiquettes, ["signalement"], "étiquettes");
  const cle = "ip:" + IP_DOREE + ":" + Math.floor(horloge / HEURE);
  verifie(c.kv.operations.some((o) => o.op === "put" && o.cle === cle), "clé horaire absente du KV");
});

ajoute("compat", "jeu site sans support ni image", async (c) => {
  const t = await c.ticket({ ...DOREE, jeu: "site", support: "" });
  egal(t.depot, DEPOT_CAPTURES, "dépôt");
  egal(t.etiquettes, ["signalement", "le site"], "étiquettes");
  egal(c.puts().length, 0, "PUT");
});

ajoute("compat", "jeu synchro sans support ni image", async (c) => {
  const t = await c.ticket({ ...DOREE, jeu: "synchro", support: "" });
  egal(t.depot, DEPOT_CAPTURES, "dépôt");
  egal(t.etiquettes, ["signalement", "jeu : Synchronicity Prologue"], "étiquettes");
});

ajoute("compat", "formulaire actuel avec quatre images", async (c) => {
  await c.ticket(DOREE, { photos: [image("png"), image("jpg"), image("png"), image("jpg")] });
  egal(c.puts().length, 4, "PUT");
});

for (const jeu of ["p2is", "p1"]) {
  ajoute("compat", "les six supports actuels sont gardés pour " + jeu, async (c) => {
    for (const support of SUPPORTS_ACTUELS) {
      c.neuf();
      const t = await c.ticket({ jeu, support });
      verifie(t.md.includes("| Support | " + support + " |"), "support perdu : " + support);
    }
  });
}

ajoute("compat", "jeu inconnu refusé", async (c) => {
  statut(await c.envoyer({ jeu: "jeu-imaginaire" }), 400);
  egal(c.issues().length, 0, "tickets");
});

ajoute("compat", "description trop courte refusée", async (c) => {
  statut(await c.envoyer({ description: "trop court" }), 400);
  egal(c.issues().length, 0, "tickets");
});

ajoute("compat", "pot de miel : ok sans appeler GitHub", async (c) => {
  const r = await c.envoyer({ site_web: "https://robot.invalid" });
  statut(r, 200);
  egal(r.json.ok, true, "ok");
  egal(c.github().length, 0, "appels GitHub");
});

ajoute("compat", "Turnstile refusé : 403 sans toucher au KV", async (c) => {
  monde.turnstile = { success: false };
  statut(await c.envoyer(), 403);
  egal(c.kv.operations.length, 0, "opérations KV");
  egal(c.github().length, 0, "appels GitHub");
});

ajoute("compat", "sixième envoi de l'heure : 429", async (c) => {
  await c.cinq();
  const r = await c.envoyer();
  statut(r, 429);
  egal(r.json.erreur, MSG_429_BUG, "message");
});

ajoute("compat", "mauvaise origine : 403", async (c) => {
  statut(await c.envoyer({}, { origine: "https://ailleurs.invalid" }), 403);
  egal(c.issues().length, 0, "tickets");
});

// type
const SUGGESTION = { type: "suggestion", lieu: "chapitre 2" };

ajoute("type", "suggestion : titre, étiquette et pied", async (c) => {
  const t = await c.ticket(SUGGESTION);
  verifie(t.titre.startsWith("[Suggestion] "), "titre sans préfixe [Suggestion] : " + t.titre);
  egal(t.etiquettes, ["suggestion"], "étiquettes");
  verifie(t.md.includes(PIED_SUGGESTION), "pied de suggestion absent");
  verifie(!t.md.includes(PIED_BUG), "pied de signalement présent");
});

ajoute("type", "suggestion : pas de ligne « Endroit dans le jeu »", async (c) => {
  const t = await c.ticket(SUGGESTION);
  egal(t.table["Endroit dans le jeu"], undefined, "ligne Endroit");
});

ajoute("type", "suggestion : aucune ligne vide", async (c) => {
  const t = await c.ticket({ ...SUGGESTION, version: "", support: "", contact: "" });
  egal(Object.keys(t.table), ["Jeu"], "lignes du tableau");
  verifie(Object.values(t.table).every((v) => v.trim()), "ligne sans valeur");
});

ajoute("type", "suggestion : le message 429 parle de suggestions", async (c) => {
  await c.cinq({ type: "suggestion" });
  const r = await c.envoyer({ type: "suggestion" });
  statut(r, 429);
  egal(r.json.erreur, MSG_429_SUGGESTION, "message");
});

for (const [nom, type] of [["type inconnu traité comme un bug", "nimporte"], ["type absent traité comme un bug", undefined]]) {
  ajoute("type", nom, async (c) => {
    const t = await c.ticket({ type });
    verifie(t.titre.startsWith("[Signalement] "), "titre : " + t.titre);
    egal(t.etiquettes, ["signalement"], "étiquettes");
    verifie(t.md.includes(PIED_BUG), "pied de signalement absent");
  });
}

// jeux
ajoute("jeux", "p2ep va dans signalements avec son étiquette", async (c) => {
  const t = await c.ticket({ jeu: "p2ep" });
  egal(t.depot, DEPOT_CAPTURES, "dépôt");
  egal(t.etiquettes, ["signalement", "jeu : Persona 2 Eternal Punishment"], "étiquettes");
  verifie(t.titre.startsWith("[Signalement] Persona 2: Eternal Punishment : "), "titre : " + t.titre);
});

ajoute("jeux", "autre sans autre_jeu refusé", async (c) => {
  const r = await c.envoyer({ jeu: "autre" });
  statut(r, 400);
  egal(r.json.erreur, "Indiquez le nom du jeu ou du patch.", "message");
  egal(c.issues().length, 0, "tickets");
});

ajoute("jeux", "autre avec un nom : signalements, étiquette, titre et tableau", async (c) => {
  const t = await c.ticket({ jeu: "autre", autre_jeu: "Mon Patch" });
  egal(t.depot, DEPOT_CAPTURES, "dépôt");
  egal(t.etiquettes, ["signalement", "autre jeu"], "étiquettes");
  verifie(t.titre.startsWith("[Signalement] Mon Patch : "), "titre : " + t.titre);
  egal(t.table[LIGNE_AUTRE], "Mon Patch", "ligne du nom");
});

ajoute("jeux", "autre : les @ du nom sont neutralisés", async (c) => {
  const t = await c.ticket({ jeu: "autre", autre_jeu: "Patch de @chene" });
  verifie(t.titre.includes("@\u200bchene") && !t.titre.includes("@chene"), "titre non neutralisé : " + t.titre);
  egal(t.table[LIGNE_AUTRE], "Patch de @\u200bchene", "ligne du nom");
});

ajoute("jeux", "autre : nom coupé à 80 caractères", async (c) => {
  const nom = "abcdefghij".repeat(10);
  const t = await c.ticket({ jeu: "autre", autre_jeu: nom });
  egal(t.table[LIGNE_AUTRE], nom.slice(0, 80), "ligne du nom");
  verifie(t.titre.includes(nom.slice(0, 80)) && !t.titre.includes(nom.slice(0, 81)), "titre : " + t.titre);
});

ajoute("jeux", "autre : support libre gardé et coupé à 40", async (c) => {
  const court = await c.ticket({ jeu: "autre", autre_jeu: "Mon Patch", support: "Amiga 500" });
  egal(court.table.Support, "Amiga 500", "support libre");
  const long = "0123456789".repeat(6);
  const coupe = await c.ticket({ jeu: "autre", autre_jeu: "Mon Patch", support: long });
  egal(coupe.table.Support, long.slice(0, 40), "support long");
});

ajoute("jeux", "suggestion pour le site : signalements et étiquettes", async (c) => {
  const t = await c.ticket({ type: "suggestion", jeu: "site" });
  egal(t.depot, DEPOT_CAPTURES, "dépôt");
  egal(t.etiquettes, ["suggestion", "le site"], "étiquettes");
});

const DEPOT_PAR_JEU = {
  p2is: ORG + "/P2-IS-FR-PSP",
  p1: ORG + "/P1-FR-PSP",
  p2ep: DEPOT_CAPTURES,
  jackbros: ORG + "/JackBros-FR-VB",
  smt2: ORG + "/SMT-II-FR-PSX",
  synchro: DEPOT_CAPTURES,
  pq2: ORG + "/PQ2-FR-3DS",
  site: DEPOT_CAPTURES,
  autre: DEPOT_CAPTURES,
};

ajoute("jeux", "les neuf jeux : bon dépôt, doublon compris, rien dans le dépôt privé", async (c) => {
  for (const [jeu, depot] of Object.entries(DEPOT_PAR_JEU)) {
    c.neuf();
    const champs = { ...champsDuJeu(jeu), description: "Même texte envoyé deux fois pour " + jeu + "." };
    const premier = await c.ticket(champs, { photos: images(1) });
    egal(premier.depot, depot, "dépôt de " + jeu);
    const r = await c.envoyer(champs, { photos: images(1) });
    statut(r, 200);
    egal(r.json.doublon, true, "drapeau doublon de " + jeu);
    egal(c.commentaires().at(-1).depot, depot, "dépôt du commentaire de " + jeu);
  }
  const prive = c.github().filter((a) => a.url.includes("/repos/" + DEPOT_PRIVE + "/"));
  egal(prive.map((a) => a.url), [], "appels vers le dépôt privé");
});

ajoute("jeux", "jeu=constructor refusé", async (c) => {
  statut(await c.envoyer({ jeu: "constructor" }), 400);
  egal(c.issues().length, 0, "tickets");
});

// supports
const champsDuJeu = (jeu) => (jeu === "autre" ? { jeu, autre_jeu: "Mon Patch" } : { jeu });

for (const [jeu, valeurs] of Object.entries(SUPPORTS_PAR_JEU)) {
  ajoute("supports", "toutes les valeurs prévues sont gardées pour " + jeu, async (c) => {
    for (const support of valeurs) {
      c.neuf();
      const t = await c.ticket({ ...champsDuJeu(jeu), support });
      egal(t.table.Support, support, "support");
    }
  });
}

ajoute("supports", "PSP écarté pour jackbros", async (c) => {
  const t = await c.ticket({ jeu: "jackbros", support: "PSP" });
  egal(t.table.Support, undefined, "support");
});

ajoute("supports", "« Autre » gardé pour tous les jeux", async (c) => {
  for (const jeu of Object.keys(SUPPORTS_PAR_JEU)) {
    c.neuf();
    const t = await c.ticket({ ...champsDuJeu(jeu), support: "Autre" });
    egal(t.table.Support, "Autre", "support de " + jeu);
  }
});

ajoute("supports", "valeur inventée écartée", async (c) => {
  const t = await c.ticket({ support: "Grille-pain @chene" });
  egal(t.table.Support, undefined, "support");
});

// contact
ajoute("contact", "contact l'emporte sur discord", async (c) => {
  const t = await c.ticket({ contact: "nouveau", discord: "ancien" });
  egal(t.table[LIGNE_CONTACT], "nouveau", "ligne du contact");
  verifie(!t.md.includes("ancien"), "l'ancien champ apparaît aussi");
});

ajoute("contact", "discord seul reste utilisé, sous le nouveau libellé", async (c) => {
  const t = await c.ticket({ discord: "ancien" });
  egal(t.table[LIGNE_CONTACT], "ancien", "ligne du contact");
  egal(t.table["Pseudo Discord"], undefined, "ancien libellé");
});

ajoute("contact", "contact coupé à 60 caractères", async (c) => {
  const long = "abcdefghij".repeat(8);
  const t = await c.ticket({ contact: long });
  egal(t.table[LIGNE_CONTACT], long.slice(0, 60), "ligne du contact");
});

ajoute("contact", "@pseudo neutralisé", async (c) => {
  const t = await c.ticket({ contact: "@pseudo" });
  egal(t.table[LIGNE_CONTACT], "@\u200bpseudo", "ligne du contact");
  verifie(!t.md.includes("@pseudo"), "mention active dans le corps");
});

ajoute("contact", "sans contact, pas de ligne", async (c) => {
  const t = await c.ticket({});
  egal(t.table[LIGNE_CONTACT], undefined, "ligne du contact");
  egal(t.table["Pseudo Discord"], undefined, "ancien libellé");
});

ajoute("contact", "suggestion sans contact ni discord : ticket créé", async (c) => {
  const t = await c.ticket({ type: "suggestion", contact: undefined, discord: undefined });
  egal(t.r.statut, 200, "statut");
  egal(t.table[LIGNE_CONTACT], undefined, "ligne du contact");
});

// captures
ajoute("captures", "huit images acceptées, déposées et liées", async (c) => {
  const t = await c.ticket({}, { photos: images(8) });
  egal(c.puts().length, 8, "PUT");
  egal((t.md.match(/!\[Capture \d+\]\(/g) || []).length, 8, "liens d'images");
  verifie(c.puts().every((p) => t.md.includes("](" + p.lien + ")")), "un lien de capture manque");
});

ajoute("captures", "neuf images refusées", async (c) => {
  const r = await c.envoyer({}, { photos: images(9) });
  statut(r, 400);
  egal(r.json.erreur, "Huit images au maximum.", "message");
  egal(c.puts().length, 0, "PUT");
});

ajoute("captures", "une image de 4 Mio + 1 octet refusée", async (c) => {
  statut(await c.envoyer({}, { photos: images(1, 4 * MIO + 1) }), 400);
  egal(c.puts().length, 0, "PUT");
});

ajoute("captures", "4 Mio pour une image et 18 Mio en tout : acceptés", async (c) => {
  await c.ticket({}, { photos: [image("png", 4 * MIO), ...images(4, 3.5 * MIO)] });
  egal(c.puts().length, 5, "PUT");
});

ajoute("captures", "cinq images de 3,8 Mio : 413", async (c) => {
  statut(await c.envoyer({}, { photos: images(5, Math.floor(3.8 * MIO)) }), 413);
  egal(c.puts().length, 0, "PUT");
});

ajoute("captures", "mauvais premiers octets refusés", async (c) => {
  statut(await c.envoyer({}, { photos: [image("faux")] }), 400);
  egal(c.puts().length, 0, "PUT");
  egal(c.issues().length, 0, "tickets");
});

// limites
ajoute("limites", "cinq envois acceptés puis 429", async (c) => {
  await c.cinq();
  statut(await c.envoyer(), 429);
  egal(c.issues().length, 5, "tickets");
});

ajoute("limites", "neuf refus ne bloquent pas", async (c) => {
  await c.cinq();
  for (let i = 0; i < 9; i++) statut(await c.envoyer(), 429);
  horloge += 2 * HEURE;
  statut(await c.envoyer(), 200);
});

ajoute("limites", "dix refus bloquent l'adresse 24 h", async (c) => {
  await c.cinq();
  for (let i = 0; i < 10; i++) statut(await c.envoyer(), 429);
  horloge += 2 * HEURE;
  statut(await c.envoyer(), 429);
  horloge += 23 * HEURE;
  statut(await c.envoyer(), 200);
});

ajoute("limites", "clé bloque: posée à la main", async (c) => {
  c.kv.donnees.set("bloque:" + c.ip, { valeur: "main", expire: Infinity });
  const r = await c.envoyer({}, { photos: images(1) });
  statut(r, 429);
  verifie(r.json.erreur.includes("bloquée") && r.json.erreur.includes("https://discord.gg/personafr"), "message : " + r.json.erreur);
  egal(c.github().length, 0, "appels GitHub");
  egal(c.kv.operations.filter((o) => o.op === "put").length, 0, "écritures KV");
});

ajoute("limites", "31e ticket du jour refusé, accepté le lendemain", async (c) => {
  await c.remplirJour(30);
  const r = await c.envoyer();
  statut(r, 429);
  verifie(r.json.erreur.includes("Discord"), "message sans Discord : " + r.json.erreur);
  egal(c.issues().length, 30, "tickets");
  horloge += JOUR;
  statut(await c.envoyer(), 200);
});

ajoute("limites", "limite horaire dépassée : aucune image déposée", async (c) => {
  await c.cinq();
  statut(await c.envoyer({}, { photos: images(2) }), 429);
  egal(c.puts().length, 0, "PUT");
});

ajoute("limites", "limite du jour dépassée : aucune image déposée", async (c) => {
  await c.remplirJour(30);
  statut(await c.envoyer({}, { photos: images(2) }), 429);
  egal(c.puts().length, 0, "PUT");
});

ajoute("limites", "limites non consultées quand Turnstile échoue", async (c) => {
  c.kv.donnees.set("bloque:" + c.ip, { valeur: "main", expire: Infinity });
  monde.turnstile = { success: true, hostname: "ailleurs.invalid" };
  statut(await c.envoyer(), 403);
  egal(c.kv.operations.length, 0, "opérations KV");
});

ajoute("limites", "422 sur les étiquettes : ticket créé sans elles", async (c) => {
  monde.refus422 = true;
  const t = await c.ticket({});
  egal(c.issues().length, 2, "essais de création");
  egal(t.etiquettes, undefined, "étiquettes du second essai");
  egal(t.r.json.url, t.lien, "url");
});

// doublons
const TEXTE = "Le menu des objets plante au chargement.";
const MEME_TEXTE = "  le MENU   des objets PLANTE au chargement.  ";

function verifieDoublon(r, premier) {
  statut(r, 200);
  egal({ ok: r.json.ok, url: r.json.url, doublon: r.json.doublon }, { ok: true, url: premier.lien, doublon: true }, "réponse");
}

ajoute("doublons", "même texte à la casse et aux espaces près : un commentaire", async (c) => {
  const premier = await c.ticket({ description: TEXTE });
  const r = await c.envoyer({ description: MEME_TEXTE, contact: "@bob" }, { photos: images(2) });
  verifieDoublon(r, premier);
  egal(c.commentaires().length, 1, "commentaires");
  egal(c.commentaires()[0].depot, premier.depot, "dépôt du commentaire");
  egal(c.commentaires()[0].numero, premier.numero, "numéro commenté");
  egal(c.issues().length, 1, "tickets");
  egal(c.puts().length, 0, "PUT");
  egal(JSON.parse(c.commentaires()[0].corps).body, "Signalé de nouveau depuis le formulaire du site.\n\nContact : @\u200bbob", "commentaire");
});

ajoute("doublons", "suggestion répétée : texte de suggestion", async (c) => {
  const premier = await c.ticket({ type: "suggestion", description: TEXTE });
  verifieDoublon(await c.envoyer({ type: "suggestion", description: TEXTE }), premier);
  egal(c.commentaires().length, 1, "commentaires");
  egal(JSON.parse(c.commentaires()[0].corps).body, "Suggestion reçue de nouveau depuis le formulaire du site.", "commentaire");
});

ajoute("doublons", "autre type, autre jeu ou autre texte : nouveau ticket", async (c) => {
  await c.ticket({ description: TEXTE });
  await c.ticket({ description: TEXTE, type: "suggestion" });
  await c.ticket({ description: TEXTE, jeu: "p1" });
  await c.ticket({ description: TEXTE + " Toujours." });
  c.neuf();
  await c.ticket({ description: TEXTE, jeu: "autre", autre_jeu: "Premier patch" });
  await c.ticket({ description: TEXTE, jeu: "autre", autre_jeu: "Second patch" });
  egal(c.commentaires().length, 0, "commentaires");
});

ajoute("doublons", "doublon à 29 jours, nouveau ticket à 31 jours", async (c) => {
  const premier = await c.ticket({ description: TEXTE });
  horloge += 29 * JOUR;
  verifieDoublon(await c.envoyer({ description: TEXTE }), premier);
  horloge += 2 * JOUR;
  const t = await c.ticket({ description: TEXTE });
  egal(t.r.json.doublon, undefined, "drapeau doublon");
});

ajoute("doublons", "commentaire en échec (500 puis exception) : ticket normal avec images", async (c) => {
  await c.ticket({ description: TEXTE });
  let essais = 0;
  for (const panne of ["500", "exception"]) {
    monde.commentaire = panne;
    const t = await c.ticket({ description: TEXTE }, { photos: images(1) });
    essais += 1;
    egal(c.commentaires().length, essais, "commentaires tentés (" + panne + ")");
    egal(c.puts().length, essais, "PUT (" + panne + ")");
    verifie(t.md.includes("![Capture 1]("), "image absente (" + panne + ")");
    egal(t.r.json.doublon, undefined, "drapeau doublon (" + panne + ")");
    // Repart du premier état pour que le second essai retrouve un doublon.
    c.ip = ipNeuve();
  }
});

ajoute("doublons", "valeur mal formée en mémoire : ticket normal", async (c) => {
  await c.ticket({ description: TEXTE });
  const cles = [...c.kv.donnees.keys()].filter((k) => k.startsWith("doublon:"));
  egal(cles.length, 1, "clés doublon: dans le KV");
  c.kv.donnees.set(cles[0], { valeur: "pas du JSON{", expire: Infinity });
  const t = await c.ticket({ description: TEXTE });
  egal(t.r.json.doublon, undefined, "drapeau doublon");
});

ajoute("doublons", "ancien ticket dans le dépôt privé : nouveau ticket, aucun commentaire", async (c) => {
  await c.ticket({ jeu: "site", description: TEXTE });
  const cles = [...c.kv.donnees.keys()].filter((k) => k.startsWith("doublon:"));
  egal(cles.length, 1, "clés doublon: dans le KV");
  const ancien = { numero: 7, url: "https://github.com/" + DEPOT_PRIVE + "/issues/7" };
  c.kv.donnees.set(cles[0], { valeur: JSON.stringify(ancien), expire: Infinity });
  const t = await c.ticket({ jeu: "site", description: TEXTE });
  egal(t.depot, DEPOT_CAPTURES, "dépôt");
  egal(c.commentaires().length, 0, "commentaires");
  egal(t.r.json.doublon, undefined, "drapeau doublon");
});

ajoute("doublons", "compte dans les 5 par heure mais pas dans les 30 du jour", async (c) => {
  await c.ticket({ description: TEXTE });
  for (let i = 0; i < 4; i++) {
    const r = await c.envoyer({ description: TEXTE });
    statut(r, 200);
    egal(r.json.doublon, true, "drapeau doublon");
  }
  statut(await c.envoyer({ description: TEXTE }), 429);
  await c.remplirJour(29);
  statut(await c.envoyer({}, { ip: ipNeuve() }), 429);
  egal(c.issues().length, 30, "tickets");
});

// kv
for (const [nom, options] of [
  ["sans liaison LIMITES", { sansKV: true }],
  ["get en panne", { panne: "get" }],
  ["put en panne", { panne: "put" }],
  ["get et put en panne", { panne: "tout" }],
]) {
  ajoute("kv", nom + " : le ticket est créé", async (c) => {
    await c.ticket({});
    await c.ticket({});
  }, options);
}

// ip : contrôlé en dernier, sur tout ce qui a été envoyé et affiché par les cas précédents.
function fuite(textes) {
  return [...ipUtilisees].find((ip) => textes.some((t) => t.includes(ip)));
}

ajoute("ip", "aucune adresse IP envoyée à GitHub", async () => {
  verifie(appelsGithub.length > 0, "aucun appel GitHub observé");
  const trouvee = fuite(appelsGithub.map((a) => a.url + " " + (typeof a.corps === "string" ? a.corps : JSON.stringify(a.corps) || "")));
  verifie(!trouvee, "adresse présente dans un appel GitHub : " + trouvee);
});

ajoute("ip", "aucune adresse IP dans la console", async () => {
  const trouvee = fuite(lignesConsole);
  verifie(!trouvee, "adresse présente dans un journal : " + trouvee);
});

// ---- Exécution ----
function enTexte(valeur) {
  if (valeur instanceof Error) return valeur.stack || valeur.message;
  if (typeof valeur === "object") return JSON.stringify(valeur);
  return String(valeur);
}

let reussis = 0;
let echecs = 0;
function compteRendu(groupe, nom, raison) {
  if (raison === null) {
    reussis += 1;
    process.stdout.write("OK " + groupe + " : " + nom + "\n");
  } else {
    echecs += 1;
    process.stdout.write("ECHEC " + groupe + " : " + nom + " : " + raison.replace(/\s+/g, " ").slice(0, 300) + "\n");
  }
}

async function executer() {
  const i = process.argv.indexOf("--worker");
  const source = i > -1 && process.argv[i + 1]
    ? resolve(process.argv[i + 1])
    : join(dirname(fileURLToPath(import.meta.url)), "..", "..", "worker", "signaler", "index.js");

  const dossier = mkdtempSync(join(tmpdir(), "test-signaler-"));
  const vraiFetch = globalThis.fetch;
  const vraieConsole = { log: console.log, error: console.error, warn: console.warn, info: console.info };
  try {
    let worker;
    try {
      // Copie octet pour octet en .mjs, pour l'importer comme module sans toucher au dépôt.
      copyFileSync(source, join(dossier, "worker.mjs"));
      worker = (await import(pathToFileURL(join(dossier, "worker.mjs")).href)).default;
    } catch (e) {
      compteRendu("compat", "chargement du Worker", String((e && e.message) || e));
      return;
    }
    globalThis.fetch = fauxFetch;
    globalThis.Date = FausseDate;
    for (const { groupe, nom, fonction, options } of cas) {
      horloge = DEBUT_HORLOGE;
      monde = { appels: [], violations: [], turnstile: { success: true, hostname: "personalegrimoireducoeur.fr" }, refus422: false, commentaire: "ok" };
      for (const methode of Object.keys(vraieConsole)) console[methode] = (...args) => lignesConsole.push(args.map(enTexte).join(" "));
      let raison = null;
      try {
        await fonction(contexte(worker, options));
      } catch (e) {
        raison = String((e && e.message) || e);
      } finally {
        Object.assign(console, vraieConsole);
      }
      if (monde.violations.length) raison = [...new Set(monde.violations)].join(" ; ") + (raison ? " ; " + raison : "");
      compteRendu(groupe, nom, raison);
    }
  } finally {
    globalThis.fetch = vraiFetch;
    globalThis.Date = VraieDate;
    rmSync(dossier, { recursive: true, force: true });
  }
}

await executer();
process.stdout.write("Bilan : " + reussis + " réussis, " + echecs + " échecs, " + (reussis + echecs) + " cas.\n");
process.exitCode = echecs ? 1 : 0;
