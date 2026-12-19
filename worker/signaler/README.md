# Worker « Signaler un bug »

La page `www/signaler/` envoie le formulaire à `https://personalegrimoireducoeur.fr/api/signaler`.
Ce Worker Cloudflare répond sur cette adresse : il vérifie l'anti-robot Turnstile, range les captures
dans le dépôt public `Grimoire-du-Coeur/signalements`, puis ouvre le ticket dans le dépôt du jeu,
au nom de l'application GitHub **Grimoire Signalements**.

Les requêtes `/api/*` passent par le Worker avant OVH : aucun DNS à toucher, le reste du site ne change pas.

## Ce qu'il faut

| Élément | Où | Secret ? |
|---|---|---|
| Application GitHub « Grimoire Signalements » (Issues et Contents en lecture-écriture), installée sur l'organisation avec les dépôts P2-IS-FR-PSP, P1-FR-PSP, JackBros-FR-VB, SMT-II-FR-PSX, PQ2-FR-3DS, site et signalements | Paramètres de l'organisation > Developer settings > GitHub Apps | non |
| `GITHUB_APP_ID` : l'identifiant de l'application | `wrangler.toml`, section `[vars]` | non |
| `GITHUB_APP_PRIVATE_KEY` : le fichier `.pem` généré par GitHub, collé tel quel (le Worker accepte le format `BEGIN RSA PRIVATE KEY`, aucune conversion à faire) | Cloudflare > Workers > signaler-grimoire > Settings > Variables and Secrets, type **Secret** | **oui** |
| Widget Turnstile « Signaler un bug », domaine `personalegrimoireducoeur.fr`, mode Managed | Cloudflare > Turnstile | |
| Sa **Site key** | `www/signaler/index.html`, attribut `data-sitekey` | non |
| Sa **Secret key** → `TURNSTILE_SECRET` | même endroit que la clé `.pem`, type **Secret** | **oui** |

Les secrets ne vont jamais dans le dépôt.

## Déployer

Avec Node : `npx wrangler deploy` dans ce dossier. Sans Node : créer le Worker `signaler-grimoire`
dans le tableau de bord Cloudflare, y coller `index.js`, ajouter la variable et les deux secrets,
puis la route `personalegrimoireducoeur.fr/api/*`.

## Tester

En local (`http://localhost:8000/signaler/`), Turnstile accepte ses clés de test officielles
(Site key `1x00000000000000000000AA`, Secret key `1x0000000000000000000000000000000AA`).

## Limite d'envois (facultatif)

Créer un espace KV `LIMITES` et le relier au Worker (voir `wrangler.toml`) : 5 envois par connexion et par heure.
Sans lui, seul Turnstile protège le formulaire.
