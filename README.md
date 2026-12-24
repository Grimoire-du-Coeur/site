# personalegrimoireducoeur.fr

Le site du **Grimoire du Cœur** : nos traductions françaises de jeux Persona et
Shin Megami Tensei, le catalogue de tout ce qui existe en français dans l'univers Atlus,
et un patcher qui applique les patchs dans le navigateur.

Site statique : pas de framework ni d'étape de build. Ce qui est dans `www/` est ce qui
part en ligne.

| | |
|---|---|
| En ligne | <https://personalegrimoireducoeur.fr/> |
| Déploiement | automatique à chaque merge sur `main` ([DEPLOIEMENT.md](DEPLOIEMENT.md)) |
| Discord | <https://discord.gg/personafr> |

## Voir le site en local

```bash
cd www && python -m http.server 8000
```

Puis <http://localhost:8000>. Pas de rechargement automatique : `F5`.

## Ce qu'il y a dans `www/`

```
www/
├── index.html               accueil
├── p2is/  p1/               nos traductions Persona 2 et Persona 1 (PSP)
├── smt2/  synchronicity/    Shin Megami Tensei II (PS1), Synchronicity Prologue (PC)
├── jack-bros/               Jack Bros. (Virtual Boy)
├── iqc-covers/              covers françaises dans Persona
├── jeux/                    une fiche par œuvre du catalogue, plus la liste complète
├── consoles/                « en français sur Switch, PlayStation, PC… », une page par console
├── promos/                  prix du jour et promos des jeux en français
├── patcher/                 patcher xdelta, IPS, BPS, UPS, PPF, APS, RUP et BDF, 100 % dans le navigateur
├── en/                      accueil en anglais (en/) et patcher en anglais (en/patcher/)
├── guide-ppsspp/            réglages de l'émulateur PSP, captures à l'appui
├── faq.html  videos.html  partenaires.html  mentions-legales.html  kit-presse.html  credits.html
├── data.js                  le catalogue : la source de vérité des œuvres et de leurs statuts
├── grimoire.css  pages.css  styles ; les pages chargent site.min.css
├── grimoire.js  pages.js    scripts ; les pages chargent les .min.js
├── prix.json                prix relevés chaque jour (tools/prix.py) ; liens_externes.py vérifie ses liens de boutiques
├── clic.php                 compteur de clics des cartes du carrousel (sans cookie, sans IP)
├── stats/                   page des chiffres, protégée par un mot de passe
├── sitemap.xml  robots.txt  llms.txt
└── .htaccess                HTTPS, redirections, cache, en-têtes de sécurité
```

Les pages sont écrites directement dans `www/`. Les scripts de `tools/` recopient ce qui
est commun et refont les fichiers compactés.

## Après une modification

Lancer dans cet ordre (Python 3, depuis la racine du dépôt) :

```bash
python tools/consoles.py   # pages par console, si data.js ou prix.json a changé
python tools/entete.py     # même en-tête et même menu sur toutes les pages
python tools/actualites.py # actualités : un article = un fichier dans tools/actualites/ (mode d'emploi en tête du script)
python tools/accueil.py    # chiffres et statuts de l'accueil, tirés de data.js
python tools/sitemap.py    # sitemap.xml : dates (lastmod) à jour et pages ajoutées
python tools/finition.py   # data.min.js, site.min.css, *.min.js, les ?v= des liens et l'activation des transitions de page (view-transition) dans le <head>
```

Les transitions de page (view-transition) sont activées en ligne dans le `<head>` de chaque page, écrites par `finition.py`, jamais dans `grimoire.css` (qui ne garde que les règles d'animation).

Chaque mise à jour du site ajoute une entrée en haut de `www/changelog.html`, et « Version actuelle » passe à cette entrée. Le bandeau de l'accueil reprend tout seul cette première entrée (`tools/sorties.py`, lancé par `prix.yml` quatre fois par jour) : rien à faire à la main. Une nouvelle page apparaît dans le bandeau par son entrée de changelog. Aucune adresse e-mail, aucun chemin de fichier, aucune clé dans le changelog : `test_sorties.py` les refuse.

Puis vérifier (la CI refait tous ces contrôles : `verifications.yml` pour les vérifications, `tests.yml` pour les tests du patcher) :

```bash
python tools/finition.py --check
python tools/fiches.py --check
python tools/entete.py --check
python tools/consoles.py --check
python tools/accueil.py --check
python tools/sitemap.py --check     # sitemap complet, sans doublon, URL = canonical
python tools/verifier_liens.py      # liens internes, images, ancres
python tools/verifier_statuts.py    # même statut partout pour chaque œuvre
python tools/tests_patcher/test_patcher.py
node tools/tests_patcher/test_navigateur.mjs   # la vraie page du patcher dans Chrome headless, /patcher/ et /en/patcher/ (option --page fr|en) (en local, hors CI ; variable CHROME si Chrome est ailleurs)
node tools/tests_carrousel/test_carrousel_tactile.mjs   # le carrousel « Nos autres traductions » de l'accueil au doigt (émulation tactile Android), à la souris, aux flèches et au clavier dans Chrome headless (en local, hors CI ; variable CHROME si Chrome est ailleurs) ; couvre aussi la mesure des clics : une balise (`sendBeacon`) par clic sur la carte du centre, aucune au glissé, sur une carte latérale, aux flèches ni au clavier, et rien de cassé si `sendBeacon` manque
node tools/tests_carrousel/test_mur_fonds.mjs   # le mur de fonds de l'accueil dans Chrome headless (bureau et mobile) : bandeau jamais plus haut que le fichier, bon fichier (1920 ou 800), cadrage lu dans `tools/cadrages.json`, dos qui tient dans la jaquette (« le dos tient dans la jaquette »), cas `barre_series` (bouton pause : nom accessible et `aria-pressed`, pas de boîte, centrage, contenu de l'onglet SMT) et `menu_mobile` (menu mobile en grille régulière, libellé court « Covers FR »), poids des images chargées (en local, hors CI) ; options `--racine` (dossier du site), `--captures` (dossier des captures d'écran), `--filtre` (ne lancer que les cas dont le nom contient le texte, par exemple `poids`)
node tools/tests_catalogue/test_catalogue_barres.mjs   # la page /jeux/ dans Chrome headless : sur mobile la barre de filtres ne recouvre jamais la rangée des consoles, les titres des bandeaux de série ont tous le même écart, et la présentation de chaque série s'affiche en entier (en local, hors CI ; option --captures <dossier hors dépôt> ; variable CHROME si Chrome est ailleurs)
node tools/tests_faq/test_faq_boutons.mjs   # la F.A.Q dans Chrome headless : un seul style pour tous les boutons de catégorie, et aucun ne bouge quand la catégorie active change pendant le défilement, sur ordinateur et sur téléphone (en local, hors CI ; option --captures <dossier hors dépôt> ; variable CHROME si Chrome est ailleurs)
python tools/tests_clics/test_clics.py   # clic.php et stats/ : clés, attributs data-clic de l'accueil (toujours) ; partie PHP sautée avec un message clair si php est absent, `--exiger-php` la rend obligatoire (CI)
python tools/tests_sorties/test_sorties.py   # version mise en avant, bandeau de l'accueil, ordre et contenu du changelog (hors ligne)
python tools/tests_liens/test_liens_externes.py   # liens des boutiques de prix.json inclus (hors ligne)
python tools/tests_p1_sortie/test_p1_sortie.py   # page préparée de Persona 1 (hors ligne)
node --test tools/tests_validation/test_validation.mjs   # une pull request non relue ne part pas en ligne (hors ligne)
python tools/tests_captures/test_captures.py   # bloc « En images » des fiches : création, mise à jour, retrait, image manquante (hors ligne, sur une copie temporaire)
node tools/tests_signaler/test_worker.mjs   # Worker « Signaler » : champs, jeux, supports, captures, limites et doublons, avec un faux GitHub et un faux KV (hors ligne)
node tools/tests_signaler/test_page.mjs   # page « Signaler » : mêmes jeux, supports et limites que le Worker, champs envoyés et HTML du formulaire (hors ligne ; options `--worker` et `--page` pour viser une autre copie)
node tools/tests_compte/test_compte.mjs   # connexion avec Discord : sécurité du Worker `worker/compte` et parcours complet dans Chrome, contre un faux Discord (hors ligne)
```

L'aller-retour sur une vraie ISO (`--iso`, `--xdelta`, `--mauvais-jeu`, `--travail`) se lance à la main avec sa propre ISO et ne va jamais dans la CI.

Le détail de l'audit SEO et ce qui reste à faire côté Search Console : [docs/SEO.md](docs/SEO.md).

`finition.py` a besoin de `rcssmin` et `rjsmin` (`pip install rcssmin rjsmin`).

## Fonds des fiches (`www/images/heroes/`)

Chaque fond de fiche a deux fichiers, en WebP avec perte (yuv420p, qualité 75) :

- `www/images/heroes/<slug>.webp` en 1920x620 ;
- `www/images/heroes/m/<slug>-800.webp` en 800x258.

`tools/accueil.py` et le carrousel de l'accueil reconnaissent un fond à l'existence de `www/images/heroes/<slug>.webp` : pour un nouveau slug, aucun changement de code, il suffit de créer les deux fichiers et de relancer les outils. En revanche, le `<img class="work-bg">` de la fiche, dans `www/jeux/<slug>/index.html`, s'écrit à la main (avec son propre `object-position`).

Sur le mur de l'accueil, le fond s'affiche en bandeau, jamais plus haut que ce que permet le fichier. Le carrousel prend le fichier 1920 complet quand la densité de l'écran l'exige, sinon la variante 800. Le cadrage (`object-position`) est lu dans `tools/cadrages.json` : un nouveau slug sur le mur demande d'y ajouter une ligne, que `tools/accueil.py` valide. L'URL du fond est portée par l'attribut `data-fond` (empreinte ajoutée par `finition.py`, vérifiée par `verifier_liens.py`).

Toute image SteamGridDB doit être créditée dans `www/mentions-legales.html`, section « Fonds d'écran des fiches (SteamGridDB) » : titre, auteur, lien vers la page du hero.

Les deux commandes (ffmpeg avec libwebp), depuis la racine du dépôt :

```bash
ffmpeg -v error -y -i <source> -vf "scale=1920:620:flags=lanczos,format=yuv420p" -c:v libwebp -quality 75 -compression_level 6 -frames:v 1 www/images/heroes/<slug>.webp
ffmpeg -v error -y -i <source> -vf "scale=800:258:flags=lanczos,format=yuv420p" -c:v libwebp -quality 75 -compression_level 6 -frames:v 1 www/images/heroes/m/<slug>-800.webp
```

## Captures des fiches (`www/images/captures/`)

Une fiche affiche un bloc « En images » à partir du champ `captures` de son entrée dans `data.js`. Chaque capture a ce format :

```
{"fichier": "<fichier>.webp", "legende": "…", "credit": {"nom": "<auteur>", "lien": "https://…"}}
```

`credit` est obligatoire pour une image qui n'est pas de nous, et absent pour les nôtres. Le lien mène à la vidéo ou à la page d'origine, au bon moment si possible (`&t=…s`).

Une liste vide, ou l'absence du champ, n'affiche rien.

Chaque capture a deux fichiers, tirés d'une source en 16:9 (recadrer d'abord si elle ne l'est pas) :

- `www/images/captures/<fichier>.webp` en 1280x720 ;
- `www/images/captures/m/<fichier>.webp` en 640x360.

Les noms sont en minuscules, avec des tirets.

La règle :

- le jeu doit être en français à l'image, sans webcam ni gros habillage ;
- nos propres captures d'abord ; à défaut, une image d'une vidéo, d'une équipe de traduction ou de l'éditeur, toujours créditée sur la fiche et dans `www/mentions-legales.html`, section « Images des fiches » ;
- aucune capture de Steam ;
- si un auteur demande le retrait de son image, on la retire.

Les anciennes captures des patchs, sur les pages de projets, restent dans le même dossier avec leurs miniatures `mini/`.

Les deux commandes (ffmpeg avec libwebp), depuis la racine du dépôt :

```bash
ffmpeg -v error -y -i <source> -vf "scale=1280:720:flags=lanczos,format=yuv420p" -c:v libwebp -quality 75 -compression_level 6 -frames:v 1 www/images/captures/<fichier>.webp
ffmpeg -v error -y -i <source> -vf "scale=640:360:flags=lanczos,format=yuv420p" -c:v libwebp -quality 75 -compression_level 6 -frames:v 1 www/images/captures/m/<fichier>.webp
```

Ensuite, lancer `python tools/fiches.py` puis `python tools/finition.py`.

## Le jour de la sortie de Persona 1

La page de Persona 1 est préparée dans `tools/p1_sortie_blocs.html`. Rien n'est publié tant qu'on ne lance pas `--publier`.

```bash
python tools/p1_sortie.py                          # dit si une release existe, ne change rien
python tools/p1_sortie.py --apercu <dossier hors du dépôt>   # aperçu avec une release d'exemple
python tools/p1_sortie.py --publier                # la commande qui publie
```

Après `--publier`, on lance les outils habituels (`python tools/finition.py`, `python tools/sitemap.py`), puis les vérifications ci-dessus. La version, la date, la taille, le lien et le CRC32 viennent de la release GitHub ; le CRC32 n'est repris que si les notes de la release l'indiquent, comme dans les notes de Persona 2.

À faire à la main ensuite :

- le statut de `persona-1-psp-fr` dans `www/data.js`, puis `fiches.py`, `accueil.py` et `consoles.py` ;
- la carte de Persona 1 sur l'accueil (« Comment ça s'installera ») ;
- la ligne de `llms.txt` ;
- `ai-catalog.json` ;
- la question `q70` de la FAQ ;
- les mentions « en cours de traduction » sur `patcher/`, `guide-ppsspp/`, `smt2/` et `p2is/` ;
- une entrée de changelog, ce jour-là seulement.

## Ce qui tourne tout seul (GitHub Actions)

| Workflow | Quand | Ce qu'il fait |
|---|---|---|
| `verifications.yml` | chaque pull request | les vérifications ci-dessus, plus `node --check` sur les scripts |
| `tests.yml` | chaque pull request et chaque arrivée sur `main` | tests du patcher (Python + vrai `patcher.js` sous Node), test de la page préparée de Persona 1, garde d'accès de `sync_discord_icon.php` et, dans le job `clics-php`, syntaxe et tests PHP de `clic.php` et `stats/` |
| `deploy.yml` | merge sur `main` | envoie `www/` sur l'hébergement OVH |
| `prix.yml` | plusieurs fois par jour | relève les prix (Steam, PlayStation, Xbox, eShop) et la dernière version du patch Persona 2 |
| `liens-externes.yml` | chaque lundi | ouvre une issue si des liens externes et des liens des boutiques de prix.json sont morts |
| `rapport-search-console.yml` | le 1er et le 15 du mois | ouvre une issue avec les recherches Google qui amènent des visiteurs ([pas à pas](docs/rapport-search-console.md)) |

Les actions tierces sont épinglées par leur commit SHA complet, la version restant en commentaire
à côté. `.github/dependabot.yml` propose chaque semaine les mises à jour (`github-actions`).

## Icône Discord : `sync_discord_icon.php` et son jeton

`www/sync_discord_icon.php` rafraîchit `images/grimoire-du-coeur-icone-discord.webp`. Son accès
est gardé : en ligne de commande, il passe ; en HTTP, il répond `403` sauf si l'en-tête
`X-Sync-Token` correspond au jeton. Sans jeton configuré, tout appel HTTP est refusé. Un jeton de
moins de 32 caractères est ignoré, et `?token=` dans l'adresse n'est jamais accepté.

Le jeton est cherché dans cet ordre : la variable d'environnement `SYNC_DISCORD_TOKEN`, puis le
fichier `.sync_discord_icon.token.php` dans le dossier au-dessus de la racine du site
(recommandé), puis le même fichier à la racine du site. Il contient :
`<?php return 'LE_JETON';`. Ce fichier est ignoré par Git et exclu des déploiements
(`.deployignore`) : `lftp` et `rsync --delete` ne le suppriment donc pas.

### Mode 1 (recommandé) : la tâche planifiée OVH, sans jeton

Dans le manager OVH → Hébergement → Tâches planifiées, la tâche pointe sur
`sync_discord_icon.php` à la racine du site et s'exécute en ligne de commande, sans jeton. Après
le premier déploiement, lis le rapport d'exécution de la tâche : un JSON avec `"success": true`
signifie que ça marche ; « Accès refusé » signifie que la tâche ne tourne pas en ligne de
commande, passe alors au mode 2.

### Mode 2 : appel HTTP depuis un planificateur externe capable d'envoyer un en-tête

1. Génère un jeton : `python -c "import secrets; print(secrets.token_hex(32))"`.
2. Par SFTP, crée `.sync_discord_icon.token.php` contenant `<?php return 'LE_JETON';` dans le
   dossier au-dessus de la racine du site (à défaut, à la racine du site), ou définis
   `SYNC_DISCORD_TOKEN` si l'hébergeur le permet ailleurs que dans `.htaccess`.
3. Appelle : `curl -fsS -H "X-Sync-Token: LE_JETON" https://personalegrimoireducoeur.fr/sync_discord_icon.php`

### À retenir

- Le jeton ne va jamais dans l'adresse, le dépôt, une issue ni Discord.
- Un jeton de moins de 32 caractères est ignoré.
- Pour le révoquer ou le renouveler, remplace le fichier.

## Mesure des clics : `clic.php`, `stats/` et le mot de passe

Le carrousel « Nos autres traductions » de l'accueil compte les clics sur ses cartes, sans cookie, sans adresse IP, sans identifiant. `www/clic.php` n'accepte qu'une requête POST portant une clé de la liste autorisée, et ajoute 1 au compteur du mois.

- **Où sont les chiffres** : dans `.grimoire_clics.json`, dans le dossier au-dessus de la racine du site (jamais dans le dossier public). Le fichier est créé au premier clic. Forme : `{"mois": {"clé": nombre}}`, par exemple un objet par mois (`2026-12`) qui donne un nombre par clé.
- **Les 16 clés** : les slugs `pq2`, `smt2`, `synchronicity` et `jack-bros`, chacun avec `jaquette`, `titre`, `bouton` et `fiche` (4 x 4).
- **Ajouter une carte** : poser l'attribut `data-clic` sur ses liens dans `www/index.html`, puis ajouter ses clés à la liste autorisée de `clic.php`. `tools/tests_clics/test_clics.py` vérifie que les deux restent d'accord.
- **Voir les chiffres** : `/stats/`, protégé par un mot de passe.
- **Apparence de `/stats/`** : style intégré à `www/stats/index.php` (couleurs et polices du site, sans JS). `finition.py` ne lit pas les `.php` : si une police de `www/fonts/` change, recopier à la main son `?v=` depuis `www/grimoire.css` (`test_clics.py` le vérifie).
- **Créer le mot de passe** : chene génère le hachage en une commande, puis envoie le fichier par SFTP dans le dossier au-dessus de la racine du site (à côté du dossier du site, pas dedans) :

```bash
php -r 'echo "<?php return ", var_export(password_hash("MON_MOT_DE_PASSE", PASSWORD_DEFAULT), true), ";\n";' > .grimoire_stats.pass.php
```

- **Conseils** : une longue phrase de passe ; le mot de passe et le hachage ne vont jamais dans le dépôt, une issue ni Discord ; pour changer le mot de passe, remplace le fichier ; sans le fichier, la page répond `403`.
- **Les chiffres sont indicatifs** : sans IP, rien n'empêche un même visiteur de cliquer plusieurs fois.

## Règles de la maison

- **Aucun jeu n'est fourni** : ni ISO, ni ROM, ni lien vers l'un ou l'autre. Les patchs
  s'appliquent sur la copie du joueur.
- **Le style** est décrit dans [DESIGN.md](DESIGN.md), le ton et le public dans
  [PRODUCT.md](PRODUCT.md). À lire avant de toucher une page.
- **Une seule invitation Discord** partout : `discord.gg/personafr` (elle n'expire pas).
- **Toute bibliothèque, police ou image tierce** ajoutée est créditée dans
  `www/mentions-legales.html` et dans `LICENSE` (le texte de la licence Apache 2.0 de
  xdelta3 est dans `www/patcher/LICENSE-xdelta3.txt`, celui des licences MIT et NCSA
  d'Emscripten dans `www/patcher/LICENSE-emscripten.txt`).
- **Fins de ligne** : `.gitattributes` laisse chaque fichier comme il est. On garde
  celles du fichier qu'on modifie, pour que les diffs restent lisibles.
- **Aucune clé dans le dépôt** : elles vivent dans les secrets GitHub (`GSC_CLE_JSON`,
  accès SSH du déploiement). Le jeton de `sync_discord_icon.php` ne vit que sur le serveur
  ([voir plus haut](#icône-discord--sync_discord_iconphp-et-son-jeton)). Le hachage du mot de passe de `stats/` (`.grimoire_stats.pass.php`) non plus
  ([voir plus bas](#mesure-des-clics--clicphp-stats-et-le-mot-de-passe)).

## Droits

Projet de fans, bénévole et non lucratif. *Persona*, *Shin Megami Tensei* et les œuvres
citées appartiennent à **ATLUS** et **SEGA**.
