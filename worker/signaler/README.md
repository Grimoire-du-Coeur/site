# Worker « Signaler un bug »

La page `www/signaler/` envoie le formulaire à `https://personalegrimoireducoeur.fr/api/signaler`.
Ce Worker Cloudflare répond sur cette adresse. Il reçoit les **signalements de bugs** et les
**suggestions** : il vérifie l'anti-robot Turnstile, range les captures dans le dépôt public
`Grimoire-du-Coeur/signalements`, puis ouvre le ticket au nom de l'application GitHub
**Grimoire Signalements** : dans le dépôt du jeu, ou dans le dépôt public `signalements` pour les jeux
sans dépôt public, le site et « autre ». Le dépôt `site` est privé et ne reçoit rien.

Les requêtes `/api/*` passent par le Worker avant OVH : aucun DNS à toucher, le reste du site ne change pas.

## Ce qu'il faut

| Élément | Où | Secret ? |
|---|---|---|
| Application GitHub « Grimoire Signalements » (Issues et Contents en lecture-écriture), installée sur l'organisation avec les dépôts P2-IS-FR-PSP, P1-FR-PSP, JackBros-FR-VB, SMT-II-FR-PSX, PQ2-FR-3DS et signalements (les tickets sont écrits dans ces cinq dépôts de jeux et dans `signalements` ; le Worker n'a plus besoin de `site`) | Paramètres de l'organisation > Developer settings > GitHub Apps | non |
| `GITHUB_APP_ID` : l'identifiant de l'application | `wrangler.toml`, section `[vars]` | non |
| `GITHUB_APP_PRIVATE_KEY` : le fichier `.pem` généré par GitHub, collé tel quel (le Worker accepte le format `BEGIN RSA PRIVATE KEY`, aucune conversion à faire) | Cloudflare > Workers > signaler-grimoire > Settings > Variables and Secrets, type **Secret** | **oui** |
| Widget Turnstile « Signaler un bug », domaine `personalegrimoireducoeur.fr`, mode Managed | Cloudflare > Turnstile | |
| Sa **Site key** | `www/signaler/index.html`, attribut `data-sitekey` | non |
| Sa **Secret key** → `TURNSTILE_SECRET` | même endroit que la clé `.pem`, type **Secret** | **oui** |
| Espace KV relié sous le nom `LIMITES` (voir « Limites ») | créé au premier déploiement en ligne de commande, ou à la main dans le tableau de bord (voir « Déployer ») | non |

Les secrets ne vont jamais dans le dépôt.

### Étiquettes à créer sur GitHub

- `signalement` et `suggestion` dans les cinq dépôts de jeux (P2-IS-FR-PSP, P1-FR-PSP, JackBros-FR-VB, SMT-II-FR-PSX, PQ2-FR-3DS) et dans `signalements`.
- `jeu : Persona 2 Eternal Punishment`, `jeu : Synchronicity Prologue`, `le site` et `autre jeu` dans `signalements`.

Si GitHub refuse le ticket à cause d'une étiquette absente (réponse 422), le Worker le crée sans aucune étiquette.
Un tel ticket n'a aucune étiquette, mais son titre nomme toujours le jeu.

## Champs acceptés

Le formulaire est envoyé en `multipart/form-data`.

| Nom | Obligatoire | Maximum | Remarque |
|---|---|---|---|
| `type` | non | | `bug` (par défaut, aussi si la valeur est inconnue) ou `suggestion`. Une suggestion a le titre `[Suggestion]`, l'étiquette `suggestion` au lieu de `signalement`, et `lieu` est ignoré. |
| `jeu` | oui | | Une clé du tableau des jeux ci-dessous. |
| `autre_jeu` | seulement si `jeu` vaut `autre` | 80 caractères | Nom du jeu ou du patch. |
| `version` | non | 60 caractères | Version du patch. |
| `support` | non | 40 caractères | Une valeur non prévue pour ce jeu est ignorée, sans erreur. |
| `lieu` | non | 200 caractères | Endroit dans le jeu. |
| `description` | oui | 5000 caractères | Au moins 20 caractères. |
| `contact` | non | 60 caractères | Pseudo Discord ou GitHub. Facultatif pour le Worker ; la page le demande, sauf si « Je n'ai ni Discord ni GitHub » est cochée, et alors rien n'est envoyé. L'ancien nom `discord` est encore accepté. |
| `images` | non | 8 fichiers | JPG, PNG ou WebP, 4 Mo chacun, 18 Mo en tout. La page allège les images lourdes avant l'envoi ; les limites du Worker ne changent pas. |
| `turnstile` | oui | | Jeton anti-robot de Turnstile. |
| `site_web` | non | | Champ caché servant de piège à robots : il doit rester vide. |

### Jeux

| Clé | Jeu | Dépôt (`Grimoire-du-Coeur/…`) | Étiquette en plus | Supports |
|---|---|---|---|---|
| `p2is` | Persona 2: Innocent Sin | `P2-IS-FR-PSP` | | liste PPSSPP |
| `p1` | Persona 1 (PSP) | `P1-FR-PSP` | | liste PPSSPP |
| `p2ep` | Persona 2: Eternal Punishment | `signalements` | `jeu : Persona 2 Eternal Punishment` | liste PPSSPP |
| `smt2` | Shin Megami Tensei II | `SMT-II-FR-PSX` | | DuckStation, PS1, PS2 |
| `jackbros` | Jack Bros. | `JackBros-FR-VB` | | Mednafen, RetroArch, Virtual Boy |
| `pq2` | Persona Q2 | `PQ2-FR-3DS` | | Azahar / Citra, Nintendo 3DS |
| `synchro` | Synchronicity Prologue | `signalements` | `jeu : Synchronicity Prologue` | PC |
| `site` | Le site lui-même | `signalements` | `le site` | Ordinateur, Téléphone, Tablette |
| `autre` | Autre jeu ou autre patch | `signalements` | `autre jeu` | texte libre |

`p2ep` ira dans le dépôt de DenshoTrad dès qu'il existera.

Liste PPSSPP : PPSSPP PC, PPSSPP Steam Deck, PPSSPP Mac, PPSSPP Linux, PPSSPP Android, PPSSPP iOS, PSP, PS Vita.
La valeur « Autre » est acceptée pour tous les jeux.

### Réponses

Le Worker répond en JSON :

- réussite : `{ "ok": true, "url": "adresse du ticket" }`, avec `"doublon": true` quand le texte avait déjà été envoyé ;
- échec : `{ "ok": false, "erreur": "message à afficher" }`.

| Code | Sens |
|---|---|
| 400 | Champ manquant ou non valable, image refusée, formulaire illisible |
| 403 | Origine non autorisée ou vérification anti-robot échouée |
| 413 | Images trop lourdes en tout |
| 429 | Limite atteinte ou adresse bloquée |
| 502 | GitHub n'a pas enregistré la capture ou le ticket |
| 500 | Configuration manquante ou erreur inattendue |

## Limites

- 8 captures au maximum, 4 Mo chacune, 18 Mo en tout.
- 5 envois par connexion et par heure.
- 30 tickets créés par jour en tout ; ensuite, les personnes sont renvoyées vers Discord (https://discord.gg/personafr).
- 10 refus de la limite horaire en une heure : la connexion est bloquée 24 h.
- Doublons : même type, même jeu et même texte (sans tenir compte des majuscules ni des espaces) dans les 30 jours : un commentaire est ajouté au ticket existant, sans nouveau ticket. Si le commentaire échoue, un ticket normal est créé. Un ticket mémorisé qui se trouve dans un autre dépôt est ignoré et un ticket normal est créé. Un doublon compte dans les 5 envois par heure, mais pas dans les 30 tickets par jour.

Toutes les limites, sauf celles des captures, ont besoin de l'espace KV `LIMITES`.
Elles sont vérifiées après Turnstile et avant tout envoi de capture.

**Les compteurs sont approximatifs.** KV est « à cohérence différée » : un changement peut mettre environ
une minute, parfois plus, à être vu partout. Il n'accepte aussi qu'une écriture par seconde sur la même clé.

**Sans KV, ou si KV échoue** (quota dépassé compris), les tickets sont toujours créés et seul Turnstile
protège le formulaire. Un ticket coûte jusqu'à 3 écritures KV.

| Clé | Contenu | Disparaît toute seule après |
|---|---|---|
| `ip:<adresse>:<heure>` | envois de l'heure | environ 1 h |
| `refus:<adresse>:<heure>` | refus de l'heure | environ 1 h |
| `bloque:<adresse>` | adresse bloquée | 24 h (blocage automatique) |
| `jour:<AAAA-MM-JJ>` | tickets créés ce jour-là (heure UTC) | 2 jours |
| `doublon:<empreinte>` | ticket déjà créé pour ce texte | 30 jours |

Les clés écrites par le Worker expirent seules. L'adresse IP n'est enregistrée que dans le nom de clés KV,
jamais dans un ticket ni dans les journaux.

## Bloquer et débloquer à la main

L'adresse de la personne se trouve dans Cloudflare, dans **Security > Events**. Elle n'est ni dans le
ticket, ni dans les journaux du Worker.

En ligne de commande, dans le dossier `worker/signaler`, après le premier déploiement. Si une commande ne
trouve pas l'espace KV, ajoutez sous `binding = "LIMITES"` dans `wrangler.toml` la ligne `id = "..."`, avec
l'identifiant affiché dans le tableau de bord. Remplacez `ADRESSE_IP` par l'adresse.

```sh
# Bloquer pendant 24 h. Sans "--ttl 86400" : jusqu'à ce que vous l'enleviez.
npx wrangler kv key put --binding=LIMITES "bloque:ADRESSE_IP" 1 --ttl 86400 --remote

# Débloquer
npx wrangler kv key delete --binding=LIMITES "bloque:ADRESSE_IP" --remote
```

`--remote` agit sur le vrai espace KV ; sans lui, `key put` n'écrit que sur votre ordinateur.

Sans ligne de commande : **Storage & Databases > KV**, ouvrez l'espace relié sous le nom `LIMITES` (s'il a été créé par Wrangler, son nom commence par `signaler-grimoire`), puis ajoutez l'entrée
`bloque:ADRESSE_IP` (valeur `1`) ou supprimez-la. Les noms des menus de Cloudflare peuvent changer.

Le blocage peut mettre environ une minute à être pris en compte partout.

## Déployer

Choisissez **une** des deux méthodes. Les noms des menus de Cloudflare peuvent changer.

`LIMITES` est activé dans `wrangler.toml`, sans identifiant : au premier `npx wrangler deploy`, Wrangler
crée l'espace KV (son nom commence par celui du Worker) et écrit son identifiant dans `wrangler.toml`
([documentation](https://developers.cloudflare.com/workers/wrangler/configuration/#automatic-provisioning)).

> **Attention si vous mélangez les deux méthodes.** Cloudflare recommande de considérer `wrangler.toml`
> comme la référence. Si vous avez relié `LIMITES` dans le tableau de bord, ajoutez son identifiant
> (`id = "..."`) sous `binding = "LIMITES"` dans `wrangler.toml` avant de déployer en ligne de commande,
> pour être sûr de garder le même espace.

### A. En ligne de commande

1. Installez [Node.js](https://nodejs.org/).
2. Ouvrez un terminal dans le dossier `worker/signaler`.
3. Tapez `npx wrangler login` et autorisez l'accès dans le navigateur.
4. Si vous avez déjà un espace KV pour ce Worker, ajoutez `id = "son identifiant"` sous `binding = "LIMITES"` dans `wrangler.toml`. Sinon, ne changez rien.
5. Tapez `npx wrangler deploy`. Si Wrangler a écrit un identifiant dans `wrangler.toml`, gardez cette modification (à commiter).
6. Dans le tableau de bord, vérifiez que les deux secrets `TURNSTILE_SECRET` et `GITHUB_APP_PRIVATE_KEY` existent (ajoutez ceux qui manquent).

### B. Avec le tableau de bord Cloudflare

1. Ouvrez **Workers & Pages > signaler-grimoire > Edit code** (si le Worker n'existe pas, créez-le sous ce nom).
2. Remplacez tout le code par le contenu de `index.js`, puis cliquez sur **Deploy**.
3. Dans **Settings > Bindings**, ajoutez un espace KV avec le nom de variable `LIMITES` (créez l'espace s'il n'existe pas).
4. Vérifiez la variable `GITHUB_APP_ID`, les secrets `TURNSTILE_SECRET` et `GITHUB_APP_PRIVATE_KEY`, et la route `personalegrimoireducoeur.fr/api/*`.

## Vérifier après le déploiement

1. Envoyez un vrai message d'essai depuis `https://personalegrimoireducoeur.fr/signaler/` et ouvrez le ticket.
2. Renvoyez exactement le même texte : le même lien revient et le ticket a un nouveau commentaire.
3. Dans l'espace KV relié sous le nom `LIMITES`, vérifiez la présence des clés `ip:`, `jour:` et `doublon:`, puis fermez le ticket d'essai.

## Tester

En local (`http://localhost:8000/signaler/`), Turnstile accepte ses clés de test officielles
(Site key `1x00000000000000000000AA`, Secret key `1x0000000000000000000000000000000AA`).

Test automatique, sans réseau, depuis la racine du dépôt :

```sh
node tools/tests_signaler/test_worker.mjs
```
