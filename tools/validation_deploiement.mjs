// Validation avant la mise en ligne : refuse de déployer un commit de main dont une pull request
// n'a été relue par personne. Lancé par .github/workflows/deploy.yml, sans dépendance.
//
// Pourquoi ici et pas avec une règle de branche : le robot des prix (prix.yml) pousse sur main quatre
// fois par jour, et GitHub ne permet pas de l'exempter d'une règle « pull request obligatoire ».
//
// Une PR est validée si une personne de VALIDEURS (variable du dépôt) autre que son auteur :
//   - a approuvé son dernier commit (un commit ajouté après coup annule l'approbation) ;
//   - ou l'a fusionnée elle-même.
// Les PR des personnes de SANS_RELECTURE passent sans approbation, quand elles les fusionnent elles-mêmes.
// Les commits des robots (prix, articles validés sur /ecrire/) passent s'ils ne touchent que www/, le texte des articles
// et deux fichiers de suivi.

import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";

export const CONTEXTE = "Validation de la mise en ligne";
// main au moment où la règle a été écrite (PR #113) : ce qui précède n'est pas revérifié.
export const DEPART = "a5b60c52642436f6977987c3fb56eb559cdede0c";
const VALIDEURS_PAR_DEFAUT = "CodeByHaamza chenetulipe RimuruLeThug vikmorp gc-ultimate117 acepliplp";
const SANS_RELECTURE = ["codebyhaamza", "chenetulipe"];
const ROBOT = "github-actions[bot]";
const FICHIERS_ROBOT = /^(www\/.+|tools\/(sorties|images_partage)\.json|tools\/actualites\/[a-z0-9-]+\.html)$/;
const DECISIONS = new Set(["APPROVED", "CHANGES_REQUESTED", "DISMISSED"]);

export function lireValideurs(texte) {
  const noms = String(texte || "").split(/[\s,]+/).filter(Boolean);
  return (noms.length ? noms : VALIDEURS_PAR_DEFAUT.split(" ")).map((n) => n.toLowerCase());
}

export function prValidee(pr, avis, valideurs) {
  const auteur = pr.user?.login?.toLowerCase();
  if (SANS_RELECTURE.includes(auteur) && pr.merged_by?.login?.toLowerCase() === auteur) return true;
  const autres = valideurs.filter((v) => v !== auteur);
  const derniers = new Map();
  for (const a of avis) {
    const qui = a.user?.login?.toLowerCase();
    if (autres.includes(qui) && DECISIONS.has(a.state)) derniers.set(qui, a);
  }
  const decisions = [...derniers.values()];
  if (decisions.some((a) => a.state === "CHANGES_REQUESTED")) return false;
  if (autres.includes(pr.merged_by?.login?.toLowerCase())) return true;
  return decisions.some((a) => a.state === "APPROVED" && a.commit_id === pr.head.sha);
}

export function commitDuRobot(commit) {
  return commit.author?.login === ROBOT && commit.committer?.login === ROBOT && commit.files?.length > 0
    && commit.files.every((f) => [f.filename, f.previous_filename ?? f.filename]
      .every((nom) => FICHIERS_ROBOT.test(nom)));
}

// `shas` : commits de main (premier parent), du plus récent au plus ancien. On s'arrête au premier déjà validé.
export async function nonValides(gh, shas, valideurs) {
  const manquants = [];
  for (const sha of shas) {
    const statut = (await gh.statuts(sha)).find((s) => s.context === CONTEXTE); // le plus récent d'abord
    // Seul ce workflow fait foi : toute personne qui peut pousser peut aussi poser un statut à la main.
    if (statut?.state === "success" && statut.creator?.login === ROBOT) break;
    const trouvee = (await gh.prsDuCommit(sha)).find((p) => p.merged_at && p.base.ref === "main");
    if (trouvee) {
      const pr = await gh.pr(trouvee.number); // merged_by n'est donné que par cet appel
      if (!prValidee(pr, await gh.avis(pr.number), valideurs)) manquants.push({ sha, pr: pr.number });
    } else if (!commitDuRobot(await gh.commit(sha))) {
      manquants.push({ sha, pr: null });
    }
  }
  return manquants;
}

export async function verifier(gh, { sha, shas, valideurs, lien, journal = console.log }) {
  const manquants = await nonValides(gh, shas, valideurs);
  const ok = manquants.length === 0;
  await gh.poserStatut(sha, ok ? "success" : "failure",
    ok ? "Tout ce qui part en ligne a été relu." : "Pas mis en ligne : il manque une relecture.", lien);
  for (const m of manquants) {
    journal(m.pr
      ? `::error::PR #${m.pr} (${m.sha.slice(0, 7)}) fusionnée sans relecture.`
      : `::error::Commit ${m.sha.slice(0, 7)} poussé sur main sans pull request.`);
  }
  journal(ok
    ? "Tout est relu : la mise en ligne peut partir."
    : "Rien n'est mis en ligne. Une autre personne de l'équipe approuve la ou les PR ci-dessus (c'est possible après la fusion), puis on relance ce job.");
  return ok;
}

function client(depot, jeton) {
  const base = `https://api.github.com/repos/${depot}/`;
  async function appel(methode, chemin, corps) {
    const rep = await fetch(base + chemin, {
      method: methode,
      headers: { Authorization: `Bearer ${jeton}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "validation-site" },
      body: corps ? JSON.stringify(corps) : undefined,
    });
    if (!rep.ok) throw new Error(`${methode} ${chemin} : réponse ${rep.status}`);
    return rep.json();
  }
  async function tout(chemin) {
    const liste = [];
    for (let page = 1; ; page++) {
      const lot = await appel("GET", `${chemin}?per_page=100&page=${page}`);
      liste.push(...lot);
      if (lot.length < 100) return liste;
    }
  }
  return {
    commit: (sha) => appel("GET", `commits/${sha}`),
    pr: (n) => appel("GET", `pulls/${n}`),
    avis: (n) => tout(`pulls/${n}/reviews`),
    prsDuCommit: (sha) => tout(`commits/${sha}/pulls`),
    statuts: (sha) => tout(`commits/${sha}/statuses`),
    poserStatut: (sha, etat, description, lien) => appel("POST", `statuses/${sha}`, { context: CONTEXTE, state: etat, description, target_url: lien }),
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { GITHUB_REPOSITORY, GITHUB_TOKEN, GITHUB_SHA, GITHUB_RUN_ID, VALIDEURS } = process.env;
  const shas = execFileSync("git", ["rev-list", "--first-parent", `${DEPART}..${GITHUB_SHA}`], { encoding: "utf8" }).split("\n").filter(Boolean);
  const ok = await verifier(client(GITHUB_REPOSITORY, GITHUB_TOKEN), {
    sha: GITHUB_SHA,
    shas,
    valideurs: lireValideurs(VALIDEURS),
    lien: `https://github.com/${GITHUB_REPOSITORY}/actions/runs/${GITHUB_RUN_ID}`,
  });
  if (!ok) process.exitCode = 1;
}
