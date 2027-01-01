# Worker « compte » : la connexion facultative avec Discord

Il garde la collection, sa présentation et les favoris des personnes qui se connectent. Il répond sur `/api/compte*` ;
le reste du site n'est pas touché. Sans connexion, le site n'appelle jamais ce Worker.

## Ce qui est gardé

Un objet durable par compte (juridiction `eu`) : identifiant Discord, pseudo, avatar, collection, dates de création et de
dernière visite, empreintes des sessions. Jamais d'e-mail, de jeton Discord ni d'adresse IP. Un compte sans visite pendant
deux ans s'efface tout seul.

## Sécurité

- OAuth2 avec `state` et PKCE, portée `identify` seulement ; le jeton Discord est révoqué juste après la lecture du pseudo.
- Cookies `__Host-`, `HttpOnly`, `Secure`, `SameSite` ; session signée, 90 jours, dix appareils au plus.
- Toute modification exige que l'en-tête `Origin` soit exactement celui du site.
- Seules les formes connues sont gardées (voir `nettoyer`), 64 Kio au plus.
- Limites : 10 connexions par minute et par adresse, 120 demandes par minute et par compte.

## Mise en place

1. Dans l'application Discord, page OAuth2, ajouter l'adresse de retour
   `https://personalegrimoireducoeur.fr/api/compte/retour`.
2. Depuis ce dossier : `npx wrangler deploy`, puis `npx wrangler secret put DISCORD_CLIENT_SECRET` et coller le secret.

Si le secret a fuité : en créer un nouveau dans Discord, puis refaire `secret put`. Toutes les sessions se ferment, les
collections restent.

## Les articles (page `/ecrire/`)

- **Administration** : secret `ADMINS_DISCORD` (identifiants Discord, séparés par des virgules). Elle publie, retire et
  nomme les rédacteurs depuis la page. **Rédacteurs** : ils ne voient que leurs articles et les envoient en relecture.
- Un article est une liste de blocs (paragraphe, titre, liste, citation, image, vidéo, code). Jamais de HTML.
- `GET /api/compte/articles/publies` donne ce qui est validé. Le robot `.github/workflows/articles.yml` le lit, le vérifie
  une seconde fois (`tools/articles_site.py`), réencode les images et met le site à jour. Le Worker n'a aucune clé GitHub.

## Essayer et tester

- `node tools/tests_compte/serveur.mjs 8000` : le site avec un faux Discord, sur http://localhost:8000/ma-collection/.
- `node tools/tests_compte/test_compte.mjs` : tous les contrôles.
