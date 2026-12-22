// Test hors ligne : la page www/signaler et le Worker worker/signaler ont les mêmes jeux, supports et limites.
// Aucune dépendance, aucun accès au réseau, aucun navigateur.
// Usage : node tools/tests_signaler/test_page.mjs [--worker <chemin d'un index.js>] [--page <chemin d'un signaler.js>]
// Le HTML contrôlé est toujours celui du dépôt : www/signaler/index.html, et les pages des jeux
// (bouton de téléchargement) pour vérifier que les versions publiées sont proposées.

import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const RACINE = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const DEBUT_TABLES = "// --- TABLES (début)";
const FIN_TABLES = "// --- TABLES (fin)";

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

// Un cas : la fonction lève une erreur en cas d'échec.
function cas(groupe, nom, fonction) {
  let raison = null;
  try {
    fonction();
  } catch (e) {
    raison = String((e && e.message) || e);
  }
  compteRendu(groupe, nom, raison);
}

function exiger(condition, message) {
  if (!condition) throw new Error(message);
}
function egal(obtenu, attendu, quoi) {
  const a = JSON.stringify(obtenu);
  const b = JSON.stringify(attendu);
  exiger(a === b, quoi + " : page " + a + ", Worker " + b);
}

function argument(nom, defaut) {
  const i = process.argv.indexOf(nom);
  if (i < 0) return defaut;
  exiger(process.argv[i + 1], "chemin manquant après " + nom);
  return resolve(process.argv[i + 1]);
}

// ---- Côté Worker

// Copie en .mjs avec un export ajouté, pour lire les constantes sans toucher au dépôt.
async function chargerWorker(chemin) {
  const source = readFileSync(chemin, "utf8");
  const dossier = mkdtempSync(join(tmpdir(), "test-signaler-page-"));
  try {
    const copie = join(dossier, "worker.mjs");
    writeFileSync(copie, source + "\nexport { JEUX as __JEUX, MAX_IMAGES as __MAX_IMAGES, MAX_OCTETS_IMAGE as __MAX_OCTETS_IMAGE, MAX_OCTETS_TOTAL as __MAX_OCTETS_TOTAL };\n");
    const module = await import(pathToFileURL(copie).href);
    return { source, module };
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}

// Les limites de texte sont écrites en dur dans le Worker : on exige exactement une occurrence de chacune.
function limiteUnique(source, motif, quoi) {
  const trouves = [...source.replace(/^\s*\/\/.*$/gm, "").matchAll(motif)];
  exiger(trouves.length === 1, quoi + " : " + trouves.length + " occurrence(s) dans le Worker, 1 attendue");
  return Number(trouves[0][1]);
}

// ---- Côté page

function chargerTables(chemin) {
  const lignes = readFileSync(chemin, "utf8").split(/\r?\n/);
  const reperes = (marque) => lignes.flatMap((l, i) => (l.trim().startsWith(marque) ? [i] : []));
  const debuts = reperes(DEBUT_TABLES);
  const fins = reperes(FIN_TABLES);
  exiger(debuts.length === 1, "repère « " + DEBUT_TABLES + " » présent " + debuts.length + " fois, 1 attendue");
  exiger(fins.length === 1, "repère « " + FIN_TABLES + " » présent " + fins.length + " fois, 1 attendue");
  exiger(debuts[0] < fins[0], "les repères des tables sont dans le désordre");
  const tranche = lignes.slice(debuts[0], fins[0] + 1).join("\n");
  return new Function(tranche + "\nreturn { JEUX: JEUX, LIMITES: LIMITES, VERSIONS: VERSIONS };")();
}

// ---- Lecture du HTML, élément par élément

function attributs(balise) {
  const sortie = {};
  for (const m of balise.replace(/^<[\w-]+/, "").matchAll(/([\w-]+)(?:\s*=\s*"([^"]*)")?/g)) sortie[m[1]] = m[2] === undefined ? "" : m[2];
  return sortie;
}

function baliseUnique(html, id) {
  const trouvees = (html.match(/<[a-z][^<>]*>/gi) || []).filter((b) => attributs(b).id === id);
  exiger(trouvees.length === 1, "élément #" + id + " présent " + trouvees.length + " fois, 1 attendue");
  return trouvees[0];
}

// ---- Déroulement

async function executer() {
  let worker, tables, html, script;
  try {
    const cheminWorker = argument("--worker", join(RACINE, "worker", "signaler", "index.js"));
    worker = await chargerWorker(cheminWorker);
    compteRendu("chargement", "Worker", null);
  } catch (e) {
    compteRendu("chargement", "Worker", String((e && e.message) || e));
  }
  try {
    const cheminPage = argument("--page", join(RACINE, "www", "signaler", "signaler.js"));
    script = readFileSync(cheminPage, "utf8");
    tables = chargerTables(cheminPage);
    compteRendu("chargement", "tables de signaler.js", null);
  } catch (e) {
    compteRendu("chargement", "tables de signaler.js", String((e && e.message) || e));
  }
  try {
    html = readFileSync(join(RACINE, "www", "signaler", "index.html"), "utf8").replace(/<!--[\s\S]*?-->/g, "");
    compteRendu("chargement", "index.html", null);
  } catch (e) {
    compteRendu("chargement", "index.html", String((e && e.message) || e));
  }

  if (worker && tables) comparer(worker, tables);
  if (tables) {
    controlerVersionsPubliees(tables.VERSIONS);
    controlerDepots(tables.JEUX);
  }
  if (tables && html) controlerHtml(html, tables.LIMITES);
  if (html) controlerContact(html);
  if (script !== undefined) {
    controlerEnvoi(script);
    controlerContactScript(script);
    controlerEspaces(script);
  }
}

function comparer({ source, module }, { JEUX, LIMITES, VERSIONS }) {
  const jeux = module.__JEUX;
  cas("jeux", "mêmes clés dans le même ordre", () => egal(Object.keys(JEUX), Object.keys(jeux), "clés"));
  for (const cle of new Set([...Object.keys(jeux), ...Object.keys(JEUX)])) {
    cas("jeux", cle + " : nom, dépôt, supports et saisie libre", () => {
      exiger(Object.hasOwn(JEUX, cle), "absent de la page");
      exiger(Object.hasOwn(jeux, cle), "absent du Worker");
      egal(JEUX[cle].nom, jeux[cle].nom, "nom");
      egal(JEUX[cle].depot, jeux[cle].depot, "dépôt");
      egal(JEUX[cle].supports, jeux[cle].supports, "supports");
      egal(!!JEUX[cle].libre, !!jeux[cle].libre, "libre");
    });
  }

  for (const [nom, constante] of [["images", "__MAX_IMAGES"], ["octetsImage", "__MAX_OCTETS_IMAGE"], ["octetsTotal", "__MAX_OCTETS_TOTAL"]]) {
    cas("limites", nom, () => egal(LIMITES[nom], module[constante], nom));
  }
  const champ = (nom) => new RegExp('\\btexte\\(\\s*form\\s*,\\s*"' + nom + '"\\s*,\\s*(\\d+)\\s*\\)', "g");
  for (const [nom, motif] of [
    ["autreJeu", champ("autre_jeu")],
    ["description", champ("description")],
    ["descriptionMin", /\bdescription\.length\s*<\s*(\d+)/g],
    ["support", champ("support")],
    ["version", champ("version")],
    ["lieu", champ("lieu")],
    ["contact", champ("contact")],
  ]) {
    cas("limites", nom, () => egal(LIMITES[nom], limiteUnique(source, motif, nom), nom));
  }

  for (const [cle, versions] of Object.entries(VERSIONS)) {
    cas("versions", cle, () => {
      exiger(Object.hasOwn(JEUX, cle), "jeu inconnu");
      exiger(cle !== "site" && cle !== "autre", "ce jeu ne doit pas avoir de liste de versions");
      exiger(Array.isArray(versions) && versions.length > 0, "liste vide");
      exiger(versions.every((v) => typeof v === "string" && v.trim()), "libellé vide");
      exiger(new Set(versions).size === versions.length, "libellé en double");
      exiger(versions.every((v) => v.length <= LIMITES.version), "libellé de plus de " + LIMITES.version + " caractères");
    });
  }

  cas("supports", "ni « Autre » ni chaîne vide dans les listes", () => {
    for (const [cote, table] of [["page", JEUX], ["Worker", jeux]]) {
      for (const [cle, jeu] of Object.entries(table)) {
        exiger(!jeu.supports.includes("Autre") && !jeu.supports.includes(""), cote + ", jeu " + cle);
      }
    }
  });
}

function controlerHtml(html, LIMITES) {
  cas("html", "#jeu sans <option> écrite en dur", () => {
    baliseUnique(html, "jeu");
    const bloc = html.match(/<select\b[^<>]*\sid="jeu"[^<>]*>([\s\S]*?)<\/select>/i);
    exiger(bloc, "<select id=\"jeu\"> introuvable");
    exiger(!/<option\b/i.test(bloc[1]), "une <option> est écrite dans le HTML");
  });

  cas("html", "boutons radio « type » : bug et suggestion, seul bug coché", () => {
    const radios = (html.match(/<input\b[^<>]*>/gi) || []).map(attributs).filter((a) => a.name === "type");
    exiger(radios.every((a) => a.type === "radio"), "un champ « type » n'est pas un bouton radio");
    const valeurs = radios.map((a) => a.value);
    exiger(JSON.stringify(valeurs) === '["bug","suggestion"]', "valeurs " + JSON.stringify(valeurs));
    const coches = radios.filter((a) => "checked" in a).map((a) => a.value);
    exiger(JSON.stringify(coches) === '["bug"]', "cochés " + JSON.stringify(coches));
  });

  for (const [id, nom] of [
    ["autre-jeu", "autreJeu"],
    ["version-texte", "version"],
    ["support-libre", "support"],
    ["lieu", "lieu"],
    ["contact", "contact"],
    ["description", "description"],
  ]) {
    cas("html", "maxlength de #" + id, () => {
      const max = attributs(baliseUnique(html, id)).maxlength;
      exiger(max === String(LIMITES[nom]), "maxlength " + max + ", LIMITES." + nom + " " + LIMITES[nom]);
    });
  }

  cas("html", "<noscript> avec un lien discord.gg", () => {
    const corps = html.match(/<body\b[^<>]*>([\s\S]*)<\/body>/i);
    exiger(corps, "<body> introuvable");
    const blocs = [...corps[1].matchAll(/<noscript\b[^<>]*>([\s\S]*?)<\/noscript>/gi)];
    exiger(blocs.length > 0, "aucun <noscript> dans le corps de la page");
    exiger(blocs.some((b) => /<a\b[^<>]*\shref="https:\/\/discord\.gg\/[^"]+"/i.test(b[1])), "aucun lien discord.gg dans le <noscript>");
  });
}

// Texte d'un fragment de HTML : sans balises, espaces regroupées.
function texteSeul(fragment) {
  return fragment.replace(/<[^<>]*>/g, "").replace(/&nbsp;|&#160;/g, " ").replace(/\s+/g, " ").trim();
}

// Pages de nos jeux. pq2 et p2ep n'ont pas de page à nous.
const PAGES_JEUX = { p2is: "p2is", jackbros: "jack-bros", synchro: "synchronicity", p1: "p1", smt2: "smt2" };
// Versions déjà publiées : le bouton doit les annoncer, sinon le contrôle passerait sans rien vérifier.
const DEJA_PUBLIES = ["p2is", "jackbros", "synchro"];

function controlerVersionsPubliees(VERSIONS) {
  for (const [cle, dossier] of Object.entries(PAGES_JEUX)) {
    cas("versions publiées", cle, () => {
      const page = readFileSync(join(RACINE, "www", dossier, "index.html"), "utf8").replace(/<!--[\s\S]*?-->/g, "");
      baliseUnique(page, "f-patch");
      const bouton = page.match(/<a\b[^<>]*\sid="f-patch"[^<>]*>[\s\S]*?<\/a>/i);
      exiger(bouton, "<a id=\"f-patch\"> introuvable dans www/" + dossier + "/index.html");
      const trouve = texteSeul(bouton[0]).match(/Télécharger le patch(?:er)?\s+(v\d+(?:\.\d+)*)/);
      if (!trouve) {
        exiger(!DEJA_PUBLIES.includes(cle), "aucune version lue sur le bouton « " + texteSeul(bouton[0]) + " »");
        return;
      }
      const version = trouve[1];
      exiger(Object.hasOwn(VERSIONS, cle), "la page publie " + version + ", VERSIONS n'a pas « " + cle + " »");
      const premiere = String(VERSIONS[cle][0]);
      exiger(premiere === version || premiere.startsWith(version + "."), "la page publie " + version + ", VERSIONS commence par " + premiere);
    });
  }
}

function controlerDepots(JEUX) {
  cas("dépôts", "aucun jeu n'envoie vers le dépôt privé site", () => {
    const fautifs = Object.keys(JEUX).filter((cle) => JEUX[cle].depot === "Grimoire-du-Coeur/site");
    exiger(!fautifs.length, fautifs.join(", "));
  });
  for (const cle of ["p2ep", "synchro", "site", "autre"]) {
    cas("dépôts", cle + " va dans signalements", () => {
      exiger(Object.hasOwn(JEUX, cle), "absent de la page");
      exiger(JEUX[cle].depot === "Grimoire-du-Coeur/signalements", "dépôt " + JEUX[cle].depot);
    });
  }
}

function controlerContact(html) {
  const libelles = [...html.matchAll(/<label\b([^<>]*)>([\s\S]*?)<\/label>/gi)].map((m) => ({ pour: attributs("<label" + m[1] + ">").for, corps: m[2] }));

  cas("contact", "#contact obligatoire et décrit par contact-aide", () => {
    const a = attributs(baliseUnique(html, "contact"));
    exiger("required" in a, "#contact n'est pas « required »");
    exiger((a["aria-describedby"] || "").split(/\s+/).includes("contact-aide"), "aria-describedby « " + a["aria-describedby"] + " »");
  });
  cas("contact", "#err-contact présent une fois", () => {
    baliseUnique(html, "err-contact");
  });
  cas("contact", "#sans-compte est une case non cochée", () => {
    const a = attributs(baliseUnique(html, "sans-compte"));
    exiger(a.type === "checkbox", "type " + a.type);
    exiger(!("checked" in a), "la case est cochée d'avance");
  });
  cas("contact", "libellé de #contact", () => {
    const trouves = libelles.filter((l) => l.pour === "contact");
    exiger(trouves.length === 1, trouves.length + " libellé(s), 1 attendu");
    const texte = texteSeul(trouves[0].corps);
    exiger(texte === "Votre pseudo Discord ou GitHub", "libellé « " + texte + " »");
  });
  cas("contact", "libellé de la case « sans compte »", () => {
    const trouves = libelles.filter((l) => l.pour === "sans-compte" || /\sid="sans-compte"/.test(l.corps));
    exiger(trouves.length === 1, trouves.length + " libellé(s), 1 attendu");
    const texte = texteSeul(trouves[0].corps);
    exiger(texte === "Je n'ai ni Discord ni GitHub", "libellé « " + texte + " »");
  });
}

function controlerContactScript(script) {
  cas("contact", "CHAMPS vérifie « contact »", () => {
    const tableau = script.match(/\bCHAMPS\s*=\s*(\[[^\]]*\])/);
    exiger(tableau, "tableau CHAMPS introuvable");
    exiger(JSON.parse(tableau[1]).includes("contact"), "CHAMPS = " + tableau[1]);
  });
  cas("contact", "rien n'est envoyé quand la case est cochée", () => {
    const lignes = script.split(/\r?\n/).filter((l) => /\bdata\.append\(\s*"contact"/.test(l));
    exiger(lignes.length === 1, lignes.length + " ligne(s) data.append(\"contact\"), 1 attendue");
    exiger(/^\s*if\s*\(\s*!\s*sansCompte\.checked\s*\)\s*data\.append\(/.test(lignes[0]), "envoi non conditionné par !sansCompte.checked : " + lignes[0].trim());
  });
}

// Les textes réécrits par le script gardent l'espace insécable avant « ? ».
function controlerEspaces(script) {
  for (const id of ["sig-accroche", "label-lieu"]) {
    cas("typographie", "espace insécable avant « ? » dans #" + id, () => {
      const affectation = script.match(new RegExp('\\$\\("' + id + '"\\)\\.textContent\\s*=([\\s\\S]*?);[ \\t]*$', "m"));
      exiger(affectation, "affectation de #" + id + " introuvable");
      const textes = (affectation[1].match(/"(?:[^"\\\n]|\\.)*"/g) || []).map((t) => JSON.parse(t)).filter((t) => t.includes("?"));
      exiger(textes.length === 2, textes.length + " texte(s) avec « ? », 2 attendus");
      const fautifs = textes.filter((t) => /(^|[^\u00a0\u202f])\?/.test(t));
      exiger(!fautifs.length, "sans espace insécable : " + fautifs.join(" / "));
    });
  }
}

function controlerEnvoi(script) {
  const attendus = ["type", "jeu", "autre_jeu", "description", "support", "version", "lieu", "contact", "site_web", "turnstile", "images"];
  const appels = [...script.matchAll(/\bdata\.append\(\s*([^,)]*)/g)].map((m) => m[1].trim());
  const noms = appels.flatMap((a) => (/^(["'])[\w-]+\1$/.test(a) ? [a.slice(1, -1)] : []));

  cas("envoi", "chaque data.append nomme son champ en clair", () => {
    exiger(appels.length > 0, "aucun data.append trouvé");
    exiger(noms.length === appels.length, "nom calculé : " + JSON.stringify(appels));
  });
  cas("envoi", "aucun champ inconnu", () => {
    const inconnus = noms.filter((n) => !attendus.includes(n));
    exiger(!inconnus.length, inconnus.join(", "));
  });
  cas("envoi", "tous les champs attendus sont envoyés", () => {
    const manquants = attendus.filter((n) => !noms.includes(n));
    exiger(!manquants.length, "manquants : " + manquants.join(", "));
  });
  cas("envoi", "l'ancien champ « discord » n'est plus envoyé", () => {
    exiger(!noms.includes("discord"), "« discord » est envoyé");
  });
}

await executer();
process.stdout.write("Bilan : " + reussis + " réussis, " + echecs + " échecs, " + (reussis + echecs) + " cas.\n");
process.exitCode = echecs ? 1 : 0;
