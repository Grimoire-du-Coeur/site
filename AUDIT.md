# Audit du site — 27 octobre 2026

Relevé fait sur l'archive `PLDC.7z`, puis vérifié en navigateur réel (Playwright) sur
les 11 pages du site. Ce qui est corrigé l'est dans le commit initial de ce dépôt ;
ce qui reste demande une décision ou des fichiers que je n'ai pas.

---

## Corrigé

### 1. Le favicon ne s'affichait sur aucune page

Toutes les pages pointaient vers un fichier absent.

| Page | Référence | Fichier réel |
|---|---|---|
| `index`, `changelog`, `partenaires`, `mentions-legales` | `favicon.ico` | `favicon/favicon.ico` |
| `p2is/index`, `p2is/faq`, `p2is/comparaison`, `patcher/index` | `../favicon.ico` | idem |
| `p2is/beta`, `credits`, `patch-notes`, `mentions-legales` | `images/favicon/*` | dossier inexistant |

→ `favicon.ico` ajouté à la racine (les navigateurs le demandent d'office, en plus des
quatre pages qui le référençaient déjà là), et les quatre pages de `/p2is/` repointées
vers `/favicon/`.

### 2. Le bouton « Voir la fiche » ne faisait rien sur 10 pages

Sur l'accueil, c'est un `<button>` qui ouvre la fiche du patch SMT: Synchronicity via JS.
Sur **toutes les autres pages**, c'est un lien vers `index.html#synchronicity` — or
aucun élément du DOM ne porte cet `id`. Le visiteur arrivait en haut de l'accueil, sans
rien d'ouvert.

`window.openSynchronicityModal()` existait déjà et était exposé (y compris dans
`app.min.js`) : il ne manquait que le relais depuis l'URL. Onze lignes ajoutées en bas
de `index.html`, aucun rebuild nécessaire.

> `#synchronicity` apparaît aussi dans le JSON-LD de l'accueil comme `@id` schema.org.
> Là c'est normal : un `@id` est un identifiant de graphe, il n'a pas besoin d'ancre.

### 3. Le header changeait d'une page à l'autre

C'est ce qui donnait l'impression de « liens incohérents ».

| Même lien | S'appelait | Partout maintenant |
|---|---|---|
| `#universo` | `Traductions` (accueil) / `Universo Atlus` (4 autres) | **Universo Atlus** |
| `index.html#patch` | `Patch FR` / `Le Patch` / `Télécharger le Patch` | **Patch FR** |
| `faq.html` | `F.A.Q` / `F.A.Q & Guide` | **F.A.Q** |
| Discord | `Discord` / `Rejoindre le Discord` | **Discord** |

Les footers divergeaient de la même façon : ils sont alignés aussi.

### 4. Deux invitations Discord coexistaient

`discord.gg/personafr` (40 occurrences) et `discord.gg/rd4ckSWHNm` (5, toutes dans
`/p2is/`). Unifié sur `personafr` : une URL vanity n'expire pas, un code aléatoire peut
être révoqué sans que personne ne s'en aperçoive.

### 5. `llms.txt` — lien mort et chiffre périmé

- `github.com/chenetulipe/p2-tool` → **404**. Remplacé par le lien de l'organisation.
- `P1-FR-PSP` pointait encore sur `CodeByHaamza` → repointé sur `Grimoire-du-Coeur`.
- « plus de 2 400 membres » → **2 800** (relevé sur l'API Discord le 27/10/2026).

### 6. `.htaccess` — `ErrorDocument 404` déclaré deux fois

Doublon retiré, la directive de la section 5 conservée.

---

## À décider

### 7. Deux pages retirées sont toujours annoncées à Google

D'après chene, `p2is/beta.html` et `p2is/comparaison.html` **ne servent plus** et ne sont
plus censées être accessibles. C'est cohérent avec le code : plus aucune page du gabarit
actuel (`p2is/index.html`, `p2is/faq.html`, ni le site racine) ne pointe vers elles.

Sauf que le site continue activement de les mettre en avant :

| Où | Quoi |
|---|---|
| `sitemap.xml` | les deux y figurent, priorité `0.70` — on demande à Google de les indexer |
| `.htaccess` l. 40 | `RewriteRule ^beta(\.html)?$ → /p2is/beta.html [R=301]` |
| `.htaccess` l. 43 | `RewriteRule ^comparaison(\.html)?$ → /p2is/comparaison.html [R=301]` |
| `credits`, `patch-notes`, `mentions-legales` de `/p2is/` | lient encore `comparaison.html` |

**Et `comparaison.html` est visiblement cassée.** `p2is/script.js` y construit
`patch/<cat>/<nom>.webp` et `original/<cat>/<nom>.webp` pour 37 textures, soit 74 images.
Aucune n'existe, ni dans l'archive ni en production :

```text
https://personalegrimoireducoeur.fr/p2is/patch/Text/CardTypes.webp  →  404
```

Comme `.htaccess` fait `ErrorDocument 404 /index.html`, **chaque image manquante renvoie
les 69 Ko de la page d'accueil** : un chargement de `/p2is/comparaison.html` télécharge
~**4,9 Mo** pour n'afficher aucune image. Une page morte, mais coûteuse — et indexée.

**À trancher :**

- **Si elles sont bien retirées** → les sortir du `sitemap.xml`, supprimer les deux
  `RewriteRule`, retirer les liens restants dans `credits` / `patch-notes` /
  `mentions-legales`, et supprimer les fichiers (ou les servir en `410 Gone`, ce qui dit
  explicitement à Google de les désindexer — un 301 vers l'accueil garderait l'URL en vie).
- **Si `comparaison` doit revivre** → il faut retrouver et téléverser les 74 captures.
  `.deployignore` protège déjà `p2is/patch/` et `p2is/original/` d'un `rsync --delete`,
  elles peuvent être déposées à la main sans risque d'être effacées au déploiement suivant.

Je n'ai rien supprimé : c'est une décision de contenu, pas une correction.

### 7 bis. Le `ErrorDocument 404` renvoie l'accueil

Indépendamment de ce qui précède : renvoyer la page d'accueil sur une 404 est un
« soft 404 ». Google le pénalise, et ça transforme chaque ressource manquante en 69 Ko de
trafic inutile. Une vraie page 404 légère coûte quelques lignes.

### 8. <a name="minification"></a>Minification appliquée à moitié

| Page | Charge |
|---|---|
| Racine | `styles.min.css` · `app.min.js` · `data.min.js` |
| `/p2is/` | `styles.css` (119 Ko) · `script.js` (26 Ko) — **non minifiés** |

Deux conséquences : `/p2is/` est plus lourd que nécessaire, et les sources de la racine
(`styles.css` 172 Ko, `app.js`, `data.js` — ~300 Ko) sont déployées alors qu'aucune page
ne les charge.

Surtout, **il n'y a aucun outil de minification dans le dépôt** : les `.min` ont été
produits à la main, hors projet. Le risque est réel — modifier `app.js` sans régénérer
`app.min.js` ne change rien en ligne, silencieusement.

Piste : ajouter un job GitHub Actions qui régénère les `.min` à chaque push
(`esbuild` ou `lightningcss`, quelques lignes), et aligner `/p2is/` dessus.

### 9. Du code mort pointe vers des éléments disparus

Fonctionnalités dont le JS cherche des `id` absents du HTML :

- `p2is/script.js` : un carrousel entier (`carouselTrack`, `prevSlide`, `nextSlide`,
  `carouselDots`), un encart de statistiques GitHub (`github-stats-container`,
  `gh-stars`, `gh-contributors`, `gh-lastcommit`), un ancien menu mobile (`mobileMenuBtn`).
- `app.js` : `discord-members`, `discord-online`, `modalFavBtn`, `modalFavBtnText`,
  `modalShareBtnText`, `p1AnnouncementBar`, `p1OpenModalBtn`.

**Rien ne plante** — tout est protégé par des `if (el)` ou des `||`. C'est du poids mort,
pas un bug. À nettoyer quand `/p2is/` sera repassé en minifié.

### 10. `p2is/mentions-legales.html` est inatteignable

Le fichier existe (33 Ko) mais `.htaccess` redirige `p2is/mentions-legales` en 301 vers
`/mentions-legales.html`. Son `rel=canonical` pointe d'ailleurs déjà correctement vers la
page racine. À supprimer.

### 11. `og:image` en WebP

Les 12 pages déclarent `og:image` en `.webp`. Discord l'affiche, mais plusieurs
générateurs d'aperçus (dont X) gèrent mal le WebP en Open Graph. Le PNG équivalent est
déjà là, à côté : `images/og-banner.png`. Un basculement à coût nul.

### 12. Deux pages de `/p2is/` n'ont pas le menu complet

`beta`, `credits`, `patch-notes` et `mentions-legales` tournent sur un ancien gabarit :
pas de `#siteNavMenu`, pas d'entrée **Patcher Web**. Et côté racine, **Projets**
(`#projets-en-cours`) n'existe que sur l'accueil — depuis une page secondaire, la section
est hors d'atteinte.

Je n'ai pas touché à la structure : ajouter des entrées veut dire toucher au balisage de
chaque gabarit, et ça mérite une passe assumée plutôt qu'un correctif en aveugle.

### 13. Le sitemap ne bouge plus

`lastmod` figé au `2026-09-29` sur toutes les URLs. À régénérer au déploiement, à partir
de la date du dernier commit touchant chaque fichier.

---

## Ce qui est déjà très bien

Pour équilibrer, parce que le reste est soigné :

- `.htaccess` sérieux : HTTPS forcé, canonique sans `www`, HSTS, `X-Content-Type-Options`,
  `Referrer-Policy`, `Permissions-Policy`, cache immuable sur les assets, et une exception
  d'une heure sur `discord_icon.webp` pour que la synchro cron soit visible.
- `rel=canonical` correct sur les 12 pages, y compris sur le doublon de mentions légales.
- `llms.txt` et `ai-catalog.json` : très peu de sites francophones font ça.
- Le patcher tourne entièrement dans le navigateur — aucun fichier de jeu n'est téléversé.
- Les scripts de synchro Discord ne contiennent aucun secret : ils tapent l'API publique
  des invitations.
