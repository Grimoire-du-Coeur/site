# Worker « Signaler un bug »

Ce petit programme tourne chez Cloudflare. Il reçoit le formulaire de la page `/signaler/`, vérifie que c'est un humain, puis crée un ticket (issue) GitHub à la place du visiteur. Le visiteur n'a donc pas besoin de compte GitHub.

Les captures d'écran sont déposées dans un dépôt à part, `Grimoire-du-Coeur/signalements`, puis affichées dans le ticket.

## Table jeu → dépôt

| Jeu | Dépôt qui reçoit le ticket |
| --- | --- |
| Persona 2: Innocent Sin | `Grimoire-du-Coeur/P2-IS-FR-PSP` |
| Persona 1 (PSP) | `Grimoire-du-Coeur/P1-FR-PSP` |
| Jack Bros. | `Grimoire-du-Coeur/JackBros-FR-VB` |
| Shin Megami Tensei II | `Grimoire-du-Coeur/SMT-II-FR-PSX` |
| Synchronicity Prologue | `Grimoire-du-Coeur/site`, étiquette « jeu : Synchronicity Prologue » (le dépôt du projet n'est pas chez nous) |
| Persona Q2 | `Grimoire-du-Coeur/PQ2-FR-3DS` |
| Le site lui-même | `Grimoire-du-Coeur/site` |

La table est dans `index.js` (constante `JEUX`). Pour ajouter un jeu, ajoutez une ligne ici et une dans `www/signaler/signaler.js`.

## Mise en place

### 1. Le compte robot GitHub

1. Créez un compte GitHub dédié (par exemple `grimoire-robot`). Ne prenez pas votre compte personnel.
2. Invitez-le dans l'organisation `Grimoire-du-Coeur`, avec le rôle « Membre » (ou « Collaborateur » sur les dépôts concernés). Il doit pouvoir écrire sur les dépôts de la table ci-dessus.

### 2. Le dépôt des captures

1. Dans l'organisation, créez le dépôt `signalements`, **public** (sinon les images ne s'affichent pas dans les tickets).
2. Initialisez-le avec un fichier `README.md` : la branche `main` doit exister.

### 3. Le jeton GitHub (token)

1. Connecté avec le compte robot : Settings, Developer settings, Personal access tokens, **Fine-grained tokens**, Generate new token.
2. Resource owner : `Grimoire-du-Coeur`. Durée : un an au plus (notez la date de fin dans votre agenda).
3. Repositories : « Only select repositories », puis cochez `P2-IS-FR-PSP`, `P1-FR-PSP`, `JackBros-FR-VB`, `SMT-II-FR-PSX`, `PQ2-FR-3DS`, `site` et `signalements`.
4. Permissions : **Issues : Read and write** et **Metadata : Read** pour tous ; **Contents : Read and write** (utile seulement pour `signalements`, mais GitHub l'applique à la sélection : si possible, faites un second jeton limité à `signalements` pour les images, sinon gardez un seul jeton).
5. Copiez le jeton : il ne s'affiche qu'une fois.

Si l'organisation exige une approbation des jetons, un propriétaire doit l'accepter dans Settings, Personal access tokens.

### 4. Le widget Turnstile

1. Tableau de bord Cloudflare, Turnstile, Add widget.
2. Nom : « Signaler un bug ». Domaines : `personalegrimoireducoeur.fr` (ajoutez `localhost` pour tester). Mode : Managed.
3. Notez la **clé de site** (publique) et la **clé secrète**.

### 5. Déployer le worker

Il faut Node.js. Dans un terminal :

```
cd worker/signaler
npx wrangler login
npx wrangler deploy
```

Limite de débit (facultatif, recommandé) :

```
npx wrangler kv namespace create LIMITES
```

Copiez l'identifiant affiché dans `wrangler.toml` (bloc `kv_namespaces`, retirez les `#`), puis relancez `npx wrangler deploy`. Sans cela, le worker n'a pas de limite par adresse IP (5 signalements par heure avec).

### 6. Ajouter les secrets

```
npx wrangler secret put TURNSTILE_SECRET
npx wrangler secret put GITHUB_TOKEN
```

Collez la clé secrète Turnstile, puis le jeton GitHub, quand le terminal les demande.

### 7. Le sous-domaine

`wrangler.toml` demande déjà `signaler.personalegrimoireducoeur.fr` en domaine personnalisé. Le domaine doit être dans votre compte Cloudflare ; le déploiement crée l'enregistrement DNS tout seul. Sinon : Workers & Pages, le worker `signaler-grimoire`, Settings, Domains & Routes, Add, Custom domain.

Vérification : ouvrir `https://signaler.personalegrimoireducoeur.fr` dans le navigateur doit répondre `{"ok":false,"erreur":"Méthode non autorisée."}`. C'est normal.

### 8. Brancher la page

Dans `www/signaler/`, remplacez deux valeurs :

1. `index.html` : dans `data-sitekey="0x4AAAAAAA_REMPLACER"`, mettez la clé de site Turnstile.
2. `signaler.js` : la constante `URL_WORKER` en haut (`https://signaler.personalegrimoireducoeur.fr`), seulement si vous avez choisi une autre adresse.

Puis lancez `python tools/finition.py` et publiez comme d'habitude.

## Ce que le worker vérifie

- Origine : seules `https://personalegrimoireducoeur.fr` et `http://localhost:8000` sont acceptées (CORS).
- Jeton Turnstile, auprès de Cloudflare.
- Champ piège caché (les robots le remplissent, pas les humains).
- Description d'au moins 20 caractères ; jusqu'à 4 images, 4 Mo chacune, JPG, PNG ou WebP, avec contrôle du vrai contenu du fichier.
- Débit : 5 signalements par heure et par adresse IP (si le KV `LIMITES` est lié).
- Les `@pseudo` du texte sont neutralisés pour ne prévenir personne sur GitHub.

Les images gardent leur format réel (le navigateur les passe en WebP quand elles pèsent plus de 1 Mo) : le chemin est `AAAA/MM/<uuid>.webp` (ou `.jpg`, `.png`).

## Tester en local

```
npx wrangler dev
```

Pour essayer sans vrai robot-test, Cloudflare publie des clés Turnstile de test : clé de site `1x00000000000000000000AA` et clé secrète `1x0000000000000000000000000000000AA` (toujours valides). Mettez-les temporairement, jamais en production.
