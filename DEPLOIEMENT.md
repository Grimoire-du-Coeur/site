# Déploiement automatique sur OVH

À chaque merge sur `main`, GitHub pousse le contenu de `www/` sur l'hébergement OVH, **si tout ce qui part a été relu**.

## Qui valide une mise en ligne

Le job « Validation de la mise en ligne » (`tools/validation_deploiement.mjs`) passe avant chaque envoi. Une pull
request compte comme relue si une personne de l'équipe **autre que son auteur** a approuvé son dernier commit, ou l'a
fusionnée. Sinon, rien ne part et le job cite la PR en cause.

- **Hamza et chenetulipe** (`SANS_RELECTURE` dans le script) mettent en ligne leurs propres pull requests sans approbation.
- **C'est bloqué ?** Quelqu'un d'autre approuve la PR, même déjà fusionnée, puis on relance le job.
- **Le robot des prix** passe tout seul, mais il n'emporte pas une PR non relue : les prix attendent aussi.
- **L'équipe** est dans la variable `VALIDEURS` du dépôt (des pseudos GitHub séparés par des espaces). Sans elle, la
  liste écrite dans le script s'applique.
- **Un essai à blanc** ou l'affichage de l'arborescence distante ne demandent aucune validation.

---

## Le point important : qui fabrique la clé ?

La règle : **une clé privée ne doit jamais transiter par une messagerie.** Pas par
Discord, pas par mail. Une clé privée envoyée dans un chat est une clé privée brûlée.

Il y a deux façons de s'y prendre, selon qui a les accès.

### Voie A — chene fait tout (recommandé)

Chene est **owner de l'organisation** : il a donc accès aux secrets du dépôt *et* à
l'espace OVH. Il peut faire la chaîne de bout en bout, et **plus rien ne circule** :

```text
   CHENE (seul)
   ────────────
   1. génère la paire de clés
   2. colle la clé PUBLIQUE dans OVH
   3. colle la clé PRIVÉE dans les secrets GitHub du dépôt
   4. prévient que c'est fait
```

C'est la meilleure option : zéro secret échangé, et tu n'as même pas besoin de voir
les identifiants OVH.

### Voie B — tu fabriques la clé, chene l'installe

Si chene préfère ne pas toucher aux réglages GitHub :

```text
   TOI                                  CHENE
   ───                                  ─────
   1. tu génères la paire de clés
   2. clé PRIVÉE  ──→ GitHub Secrets
   3. clé PUBLIQUE ─────────────────→   4. il la colle dans OVH
                                        5. il te donne juste 3 infos
                                           (hôte, utilisateur, chemin)
```

Une clé **publique** est faite pour être diffusée : tu peux la coller dans le chat
sans aucun risque. Ce qui ne doit jamais partir, c'est la privée.

> ⚠️ **Ce qu'il ne faut pas faire** : demander à chene de t'envoyer le mot de passe FTP
> ou une clé privée existante par Discord. Si vous en êtes là, qu'il en **régénère**
> une dédiée au déploiement depuis l'espace OVH, et qu'il la pose lui-même dans les
> secrets (voie A).

---

## Étape 1 — Générer la paire (voie B ; en voie A c'est chene qui la fait)

```bash
ssh-keygen -t ed25519 -C "deploiement-github-grimoire" -f ./cle_ovh -N ""
```

Ça crée deux fichiers :

| Fichier | Contenu | Destination |
|---|---|---|
| `cle_ovh` | clé **privée** | GitHub Secrets, et nulle part ailleurs |
| `cle_ovh.pub` | clé **publique** | à envoyer à chene |

---

## Étape 2 — Ce que tu demandes à chene

Copie-colle ce message :

> Salut, pour brancher le déploiement auto du site depuis GitHub, j'aurais besoin
> de deux choses :
>
> **1.** Ajouter cette clé publique sur l'hébergement OVH (elle est publique, aucun
> risque à la diffuser) :
> ```text
> ssh-ed25519 AAAA....... deploiement-github-grimoire
> ```
> Dans l'espace client OVH : *Hébergements → le domaine → onglet **FTP - SSH*** →
> modifier l'utilisateur → activer **SSH** s'il ne l'est pas. Puis, en te connectant
> en SFTP, créer le fichier `~/.ssh/authorized_keys` et y coller la ligne ci-dessus
> (droits `700` sur `~/.ssh` et `600` sur `authorized_keys`).
>
> **2.** Me donner ces trois infos (ce ne sont pas des secrets) :
> - le **serveur SSH/FTP** : quelque chose comme `ssh.clusterXXX.hosting.ovh.net`
>   (visible dans *FTP - SSH*)
> - le **nom d'utilisateur FTP** : du genre `grimoirXXX`
> - le **chemin du dossier web** : en principe `/home/<utilisateur>/www`
>
> Et dis-moi au passage si l'offre est une **Perso**, **Pro** ou **Performance** :
> les Perso n'ont pas toujours SSH, auquel cas on passera par FTPS (voir plus bas).

---

## Étape 3 — Tu renseignes les secrets GitHub

`Settings → Secrets and variables → Actions` sur le dépôt `Grimoire-du-Coeur/site`.

> ⚠️ Crée d'abord l'environnement `production` (`Settings → Environments`), le workflow
> s'y rattache. Tu peux y exiger une approbation manuelle avant chaque mise en ligne.

### Secrets (onglet *Secrets*)

| Nom | Valeur | Qui la fournit |
|---|---|---|
| `OVH_HOTE` | `ssh.clusterXXX.hosting.ovh.net` | chene |
| `OVH_UTILISATEUR` | `grimoirXXX` | chene |
| `OVH_CHEMIN_DISTANT` | `/home/grimoirXXX/www` | chene |
| `OVH_CLE_PRIVEE` | **tout** le contenu de `cle_ovh`, lignes `BEGIN`/`END` comprises | toi |
| `OVH_EMPREINTE_HOTE` | *(optionnel, recommandé)* sortie de `ssh-keyscan -H <hôte>` | toi |
| `OVH_PORT_SSH` | *(optionnel)* `22` par défaut | — |

`OVH_EMPREINTE_HOTE` épingle l'identité du serveur. Sans lui le déploiement marche,
mais il fait confiance au premier serveur qui répond — le workflow émet un avertissement.

### Variable (onglet *Variables*, pas *Secrets*)

| Nom | Valeur |
|---|---|
| `METHODE_DEPLOIEMENT` | `ssh` (défaut) ou `ftps` |

---

## Si l'offre OVH n'a pas SSH → FTPS

Rien à changer dans le workflow, il gère les deux. Tu mets la variable
`METHODE_DEPLOIEMENT` à `ftps`, et à la place de `OVH_CLE_PRIVEE` tu crées
`OVH_MOT_DE_PASSE` (le mot de passe FTP, que chene peut régénérer depuis l'espace OVH
pour ne pas avoir à transmettre celui qu'il utilise au quotidien).

FTPS marche, mais c'est moins bien : pas de transfert incrémental — chaque déploiement
renvoie l'intégralité des ~7 Mo au lieu des quelques Ko qui ont réellement changé.

---

## Vérifier avant de tout casser

Onglet **Actions** → *Deploiement OVH* → **Run workflow** → coche
**essai à blanc**. Le job liste ce qu'il transférerait et ce qu'il supprimerait,
sans rien écrire sur le serveur. À faire au moins une fois.

---

## Ce qui n'est pas envoyé sur le serveur

La liste est dans [`.deployignore`](.deployignore). En résumé :

- **`.agents/`** — des fiches d'outillage interne. Elles sont actuellement en ligne et
  lisibles par tout le monde : `https://personalegrimoireducoeur.fr/.agents/skills/…/SKILL.md`
  répond `200`. Après le premier déploiement avec `--delete`, elles disparaîtront.
- **`p2is/FAQ.md`**, **`sync_discord_icon.py`** — sources qui doublonnent ce qui est publié.
- **`.sync_discord_icon.token.php`** — le jeton de `sync_discord_icon.php`, créé à la main sur
  le serveur, jamais dans le dépôt. L'exclusion le préserve : `rsync --delete` et `lftp` n'y touchent pas.
- **`.grimoire_*`** — le compteur de clics et le hash du mot de passe des stats, qui vivent
  sur le serveur, hors du dossier public. Une copie égarée dans `www/` n'est ni envoyée ni
  supprimée par `--delete`.
- **`images/discord_icon.webp`** et son `.discord_icon_hash` — écrits *par* la tâche cron
  sur le serveur. La copie du dépôt est toujours plus vieille, on ne l'écrase pas.
- **`p2is/patch/`** et **`p2is/original/`** — les captures de comparaison des textures HD,
  téléversées à la main et absentes du dépôt. Sans cette exclusion, `rsync --delete` les
  effacerait au premier passage. (Elles manquent aussi en production : voir le README.)

## Ce qui part bien, malgré l'apparence

`sync_discord_icon.php` est déployé exprès : la tâche planifiée OVH en a besoin. Il est protégé par
une garde d'accès (ligne de commande, ou en-tête `X-Sync-Token` en HTTP) :
[voir le README](README.md#icône-discord--sync_discord_iconphp-et-son-jeton).

`.htaccess` et `.well-known/discord` commencent par un point mais **sont déployés** —
`rsync` et `lftp` ne les ignorent pas. Seul Git les cacherait, d'où l'absence de
`.gitignore` les concernant.
