// Test hors ligne de tools/validation_deploiement.mjs, avec un faux GitHub.
// Usage : node --test tools/tests_validation/test_validation.mjs

import assert from "node:assert/strict";
import { test } from "node:test";
import { CONTEXTE, commitDuRobot, lireValideurs, nonValides, prValidee, verifier } from "../validation_deploiement.mjs";

const VALIDEURS = lireValideurs("Hamza Chene");
const pr = (extra = {}) => ({ number: 1, user: { login: "Chene" }, merged_by: { login: "Chene" }, head: { sha: "fin" }, merged_at: "x", base: { ref: "main" }, ...extra });
const avis = (login, state = "APPROVED", commit_id = "fin") => ({ user: { login }, state, commit_id });
const robot = { login: "github-actions[bot]" };
const commitPrix = (...noms) => ({ author: robot, committer: robot, files: noms.map((filename) => ({ filename })) });

function fauxGitHub({ prs = {}, avisDe = {}, statuts = {}, commits = {} }) {
  const poses = [];
  return {
    poses,
    commit: async (sha) => commits[sha] ?? { author: { login: "Chene" }, committer: { login: "Chene" }, files: [{ filename: "www/index.html" }] },
    pr: async (n) => Object.values(prs).find((p) => p.number === n),
    avis: async (n) => avisDe[n] ?? [],
    prsDuCommit: async (sha) => (prs[sha] ? [prs[sha]] : []),
    statuts: async (sha) => statuts[sha] ?? [],
    poserStatut: async (sha, etat) => { poses.push([sha, etat]); },
  };
}

test("l'auteur ne peut pas valider sa propre PR", () => {
  assert.equal(prValidee(pr(), [], VALIDEURS), false);
  assert.equal(prValidee(pr(), [avis("Chene")], VALIDEURS), false);
});

test("Hamza et chenetulipe mettent en ligne leurs propres PR sans approbation, mais pas celles des autres", () => {
  const equipe = lireValideurs("");
  for (const login of ["CodeByHaamza", "chenetulipe"]) {
    const sienne = { user: { login }, merged_by: { login } };
    assert.equal(prValidee(pr(sienne), [], equipe), true);
    assert.equal(prValidee(pr({ ...sienne, merged_by: { login: "Inconnu" } }), [], equipe), false);
  }
  assert.equal(prValidee(pr({ user: { login: "RimuruLeThug" }, merged_by: { login: "RimuruLeThug" } }), [], equipe), false);
});

test("une approbation du dernier commit, ou une fusion par quelqu'un d'autre, valide", () => {
  assert.equal(prValidee(pr(), [avis("Hamza")], VALIDEURS), true);
  assert.equal(prValidee(pr({ merged_by: { login: "hamza" } }), [], VALIDEURS), true);
});

test("approbation périmée, retirée, extérieure ou changements demandés : refus", () => {
  assert.equal(prValidee(pr(), [avis("Hamza", "APPROVED", "ancien")], VALIDEURS), false);
  assert.equal(prValidee(pr(), [avis("Hamza"), avis("Hamza", "DISMISSED")], VALIDEURS), false);
  assert.equal(prValidee(pr(), [avis("Inconnu")], VALIDEURS), false);
  assert.equal(prValidee(pr({ merged_by: { login: "Hamza" } }), [avis("Hamza", "CHANGES_REQUESTED")], VALIDEURS), false);
});

test("un simple commentaire n'annule pas une approbation", () => {
  assert.equal(prValidee(pr(), [avis("Hamza"), avis("Hamza", "COMMENTED")], VALIDEURS), true);
});

test("le robot des prix passe, mais seulement sur ses fichiers", () => {
  assert.equal(commitDuRobot(commitPrix("www/prix.json", "tools/sorties.json")), true);
  assert.equal(commitDuRobot(commitPrix("www/actualites/a/index.html", "tools/actualites/2027-01-01-a.html", "tools/images_partage.json")), true);
  assert.equal(commitDuRobot(commitPrix("tools/actualites/a.py")), false);
  assert.equal(commitDuRobot(commitPrix("tools/actualites.py")), false);
  assert.equal(commitDuRobot(commitPrix("www/prix.json", ".github/workflows/deploy.yml")), false);
  assert.equal(commitDuRobot({ ...commitPrix("www/prix.json"), committer: { login: "Chene" } }), false);
  assert.equal(commitDuRobot({ ...commitPrix(), files: [] }), false);
  const deplace = commitPrix("www/a.mjs");
  deplace.files[0].previous_filename = "tools/validation_deploiement.mjs";
  assert.equal(commitDuRobot(deplace), false);
});

test("push direct et PR non relue bloquent ; un prix ne fait pas passer la PR d'avant", async () => {
  const gh = fauxGitHub({ prs: { b: pr() }, commits: { c: commitPrix("www/prix.json") } });
  assert.deepEqual(await nonValides(gh, ["c", "b", "a"], VALIDEURS), [{ sha: "b", pr: 1 }, { sha: "a", pr: null }]);
});

test("on s'arrête au dernier commit validé, si c'est bien le robot qui l'a marqué", async () => {
  const statut = (login) => [{ context: CONTEXTE, state: "success", creator: { login } }];
  const prs = { b: pr({ merged_by: { login: "Hamza" } }) };
  assert.deepEqual(await nonValides(fauxGitHub({ prs, statuts: { a: statut(robot.login) } }), ["b", "a"], VALIDEURS), []);
  assert.equal((await nonValides(fauxGitHub({ prs, statuts: { a: statut("Chene") } }), ["b", "a"], VALIDEURS)).length, 1);
});

test("le statut posé suit la décision, et rien à vérifier vaut accord", async () => {
  const lignes = [];
  const refus = fauxGitHub({ prs: { b: pr() } });
  assert.equal(await verifier(refus, { sha: "b", shas: ["b"], valideurs: VALIDEURS, journal: (l) => lignes.push(l) }), false);
  assert.deepEqual(refus.poses, [["b", "failure"]]);
  assert.match(lignes[0], /PR #1/);
  const accord = fauxGitHub({});
  assert.equal(await verifier(accord, { sha: "b", shas: [], valideurs: VALIDEURS, journal: () => {} }), true);
  assert.deepEqual(accord.poses, [["b", "success"]]);
});

test("sans variable VALIDEURS, l'équipe par défaut", () => {
  assert.ok(lireValideurs("").includes("codebyhaamza"));
  assert.deepEqual(lireValideurs("A, b\nC"), ["a", "b", "c"]);
});
