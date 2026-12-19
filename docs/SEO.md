# Audit SEO du site

Ce document résume l'audit SEO de personalegrimoireducoeur.fr, ce qui a été corrigé, ce qui a volontairement été laissé en l'état et ce qu'il reste à faire côté Search Console. Il complète `docs/rapport-search-console.md`, produit par `tools/rapport_search_console.py`.

## 1. Périmètre et données

Les chiffres viennent du rapport Search Console publié dans l'issue n° 33 du dépôt.

| Requête ou page | Constat |
|---|---|
| "xdelta patcher online" | position moyenne 8,6, 34 impressions, 0 clic |
| Persona 4 Golden (fiche) | position passée de 7,4 à 12,6 |
| Persona 3 Reload (fiche) | position passée de 9,0 à 13,6 |
| /p1/ | position passée de 3,3 à 6,6, avec "persona 1 psp patch fr" en hausse et un CTR de 57 % |
| /p2is/ | position 1,1, rien à corriger |

Priorités qui en découlent : donner à la page du patcher une réponse claire à "xdelta patcher online", reprendre la fiche de Persona 4 Golden et celle de Persona 1 PSP avec des informations exactes et des liens internes, et ne pas toucher à ce qui marche déjà (/p1/ et /p2is/).

Pages concernées par l'audit : accueil, `en/`, toutes les fiches `jeux/*`, `consoles/*`, patcher, guide PPSSPP, Jack Bros, p1, p2is, iqc-covers, faq, changelog, kit de presse, mentions légales, 404.

## 2. Ce qui a été vérifié

Ce qui n'allait pas avant la branche (relevé de l'audit, corrigé depuis, voir la section 3) :

- Accueil : le logo d'`Organization` pointait vers la mauvaise image ; l'`ItemList` écrite à la main comptait 53 éléments alors que le catalogue en compte 57 ; un `FAQPage` était déclaré sans aucune FAQ visible ; une balise `meta keywords` était présente.
- Les 57 fiches de jeux : le `BreadcrumbList` comptait 4 éléments dont le troisième s'appelait « Toutes les œuvres », alors que le fil d'Ariane visible nomme la série à cet endroit (Accueil > Universo Atlus > série > titre).
- Fiches de jeux : descriptions coupées en pleine phrase par « … ».
- Pages consoles : aucun `BreadcrumbList` ni `ItemList` sur les six pages ; aucun `BreadcrumbList` non plus sur `promos/` et `en/`.
- Descriptions trop longues (plus de 160 caractères) ou vagues sur `consoles/retro/`, `promos/`, `mentions-legales.html`, `guide-ppsspp/` et `changelog.html`.
- En-têtes hérités sur `changelog.html`, `mentions-legales.html`, `partenaires.html`, `p2is/patch-notes.html` et `patcher/` : `meta keywords`, pas de `max-image-preview`, pas de `theme-color` ni de `manifest` (selon la page).
- `og:image:alt` et `twitter:image:alt` manquants sur les six pages consoles, `en/`, `guide-ppsspp/`, `iqc-covers/` et `promos/`.
- HTML mal fermé : `</main>` manquant sur `jack-bros/`, `smt2/` et `synchronicity/` ; `</div>` manquant sur `p1/` et `p2is/`.
- Pas d'`imagesrcset` sur le `preload` de l'image principale de `/p1/` et `/p2is/` ; pas de `srcset` sur l'image principale de la fiche Persona 1.
- Aucun lien dans le texte des fiches Persona 4 (animé, manga, Arena Ultimax) vers la fiche Persona 4 Golden, seulement la vignette de la grille des œuvres liées.
- Noms du `BreadcrumbList` différents du fil d'Ariane visible sur `en/`, `changelog.html`, `partenaires.html`, `patcher/`, `p1/`, `p2is/`, `p2is/patch-notes.html` et `mentions-legales.html`.
- `llms.txt` et `ai-catalog.json` décrivaient `iqc-covers/` comme des jaquettes alors que la page présente un mod et un outil de covers.
- Le sitemap n'était vérifié par aucun outil.

Déjà conforme avant le chantier, et resté conforme :

- 82 pages indexables, chacune avec un titre et une description uniques.
- Un seul h1 par page, et aucun niveau de titre sauté sur les 83 pages.
- Une balise canonical par page.
- Balise viewport et attribut `lang` présents partout.
- Images avec `alt` et dimensions `width` et `height`.
- Scripts chargés en différé.
- Une seule feuille de style, `site.min.css`.
- Polices hébergées sur le site, avec `font-display: swap`.
- Vraie page 404 renvoyant le code 404, en `noindex`.
- `robots.txt` correct et déclarant le sitemap.
- Page faq : données structurées FAQPage avec 75 questions, toutes visibles dans la page.
- hreflang `fr`, `en` et `x-default` par paires : /patcher/ avec /en/patcher/, x-default sur la page française ; /en/ avec /, x-default sur /.

Note du 2026-12-19 (site#43, lot 11) : bloc « Questions » sous le patcher, vraie page /en/patcher/ et accueil anglais court /en/. Les paires hreflang ci-dessus relient ces pages entre elles ; entrée v16.19 au changelog.

Note du 2026-12-19 (site#43, lot 12) : le filtre de plateforme du catalogue est remplacé par des liens vers les pages /consoles/… indexables ; le fil d'Ariane de la page rétro (visible et BreadcrumbList) devient « Consoles rétro » ; canonical, title et h1 ne changent pas.

Vérifié par famille de pages :

- Fiches de jeux : titres, descriptions, JSON-LD, fil d'Ariane, liens vers la console, la faq et les promos.
- Pages consoles : générées par `tools/consoles.py`, contrôlées avec `--check`.
- Patcher et pages p1 et p2is : titres, descriptions, préchargement de l'image principale. Sur /p1/ et /p2is/, les URL `imagesrcset` du `preload` portent exactement les mêmes `?v=` que le `srcset` de l'image principale.
- Pages éditoriales (guide PPSSPP, Jack Bros, iqc-covers, changelog, kit de presse, mentions légales) : métadonnées et liens.
- Fichiers machine : `sitemap.xml`, `llms.txt`, `ai-catalog.json`.

Chargement différé des images : 1487 balises `<img>` sur l'ensemble des pages, dont 1172 avec `loading="lazy"`. Les 315 autres sont des images du haut de page (logo, image principale, premières jaquettes), qu'il ne faut pas différer. Rien n'a été changé.

Poids des pages et ressources bloquantes : aucun script sans `defer` ; une seule feuille de style par page, `site.min.css`, de 114 Ko ; `grimoire.min.js` 37 Ko, `pages.min.js` 43 Ko et `data.min.js` 60 Ko, tous inchangés. `www/index.html` passe de 118 695 à 97 398 octets après la suppression du JSON-LD écrit à la main. Sur /p1/, /p2is/ et la fiche Persona 1, un téléphone ne télécharge plus que l'image principale de 800 px : 87 Ko pour `persona-1-main-800.webp` au lieu de 405 Ko, et 68 Ko pour `persona-2-boxart-800.webp` au lieu de 410 Ko.

Sitemap : `www/sitemap.xml` contient 82 URL, toutes avec `lastmod` (avant, 73 sur 82 : 9 dates manquaient). `python tools/sitemap.py --check` passe.

## 3. Ce qui a changé

### Patcher (/patcher/)

- Titre avant : "Patcher xdelta, IPS, BPS, UPS, PPF en ligne | Le Grimoire du Cœur".
- Titre après : "Patcher xdelta en ligne (online xdelta patcher) : IPS, BPS, UPS, PPF".
- Description avant : "Appliquez un patch xdelta, IPS, BPS, UPS, PPF ou APS à la ROM ou à l'ISO de n'importe quel jeu, dans le navigateur, sans rien installer, même sur téléphone. Le fichier ne quitte pas votre appareil."
- Description après : "Patcher xdelta en ligne : appliquez un patch .xdelta, IPS, BPS, UPS, PPF ou APS à votre jeu dans le navigateur, même sur téléphone. Aucun fichier envoyé."
- Les balises Open Graph reprennent le nouveau titre et la nouvelle description.
- Nouvelle section "Un patcher xdelta en ligne, sans rien installer", avec un paragraphe en anglais qui répond directement à la requête "xdelta patcher online".
- Dans la liste des jeux compatibles, une ligne sur Persona 1 (PSP) renvoie vers /p1/.

### Fiche Persona 4 Golden

- Titre avant : "Persona 4 Golden en français : officiel sur PC, PS4, Switch, Xbox, patch FR sur PS Vita".
- Titre après : "Persona 4 Golden en français : officiel, et patch FR sur PS Vita".
- Description avant : coupée par des points de suspension ("... Sur PS Vita, où il n'existe qu'en anglais, une traduction de…").
- Description après : "Oui. Persona 4 Golden est traduit officiellement en français sur PC, PS4, Switch et Xbox. Sur PS Vita, il faut le patch FR de fans du Projet Golden." (phrase complète, 148 caractères).
- Nouvelle section "Faut-il un patch FR ?" : selon la console, avec liens vers les promos, la faq et les pages consoles.
- Nouvelle section "Autour de Persona 4, en français" : liens vers le manga et les animations déjà présents sur le site.

### Fiche Persona 1 PSP

- Titre inchangé : "Shin Megami Tensei: Persona en français | Grimoire du Cœur".
- Description avant : "Bientôt : Hamza et l'équipe du Grimoire du Cœur ont traduit tout le texte de la version PSP. La relecture est en cours, et le patch n'est pas encore…" (coupée).
- Description après : "Bientôt. Hamza et le Grimoire du Cœur ont traduit tout le texte de Shin Megami Tensei: Persona (PSP). La relecture est en cours, le patch FR n'est pas sorti."
- Nouveau texte d'état d'avancement et de mode d'emploi à venir, avec liens vers /p1/, le patcher en ligne, le guide PPSSPP et la fiche Persona 2: Innocent Sin. Le JSON-LD de la fiche gagne aussi `alternateName` ("Persona 1", "Revelations: Persona").

### Page /p1/

- Titre inchangé (la page est bien placée).
- Description avant : "... Avancement, captures en français et comment être prévenu de la sortie."
- Description après : "... Avancement et captures." (raccourcie pour ne plus être tronquée).
- Nouvelle section "Où en est le patch FR ?" (texte traduit à 100 %, relecture des 284 scripts en cours, aucune date annoncée) et deux questions de plus dans la liste : "Où trouver l'ISO du jeu ?" et "Et la version PlayStation, Revelations: Persona ?".
- Liens ajoutés vers la fiche du jeu, la page PSP et l'outil de relecture en ligne.

### Accueil

- JSON-LD : logo d'`Organization` remplacé par `images/logo.webp`, `publisher` du `WebSite` renvoyé à l'`Organization` par son `@id`.
- `ItemList` de 53 éléments écrite à la main et `FAQPage` sans FAQ visible supprimées ; `meta keywords` retirée.
- Nouvelle `ItemList` de 57 éléments, générée par `tools/accueil.py` depuis `www/data.js` (marqueur `data-accueil="catalogue-ld"`).
- Nœuds Jack Bros. et Synchronicity : `url` vers `/jack-bros/` et `/synchronicity/`, avec le dépôt GitHub en `sameAs`.
- Formats du patcher : `.aps` ajouté à la liste.
- Le paragraphe sur les covers d'IQC renvoie vers Persona 3 Reload, Persona 4 Golden et Persona 5 Royal.
- Poids de `www/index.html` : de 118 695 à 97 398 octets, grâce à la suppression du JSON-LD écrit à la main.

### Fiches de jeux

- `BreadcrumbList` : le niveau « Toutes les œuvres » a été retiré. Le JSON-LD compte 3 éléments par conception (Accueil, Universo Atlus, titre de la fiche), alors que le fil d'Ariane visible garde un niveau de série, qui n'est qu'une ancre sur `/jeux/`.
- Descriptions réécrites sans coupure en pleine phrase (53 fiches modifiées, dont Persona 4 Golden et Persona 1 PSP ci-dessus). Trois se terminent encore par « … » et ont entre 146 et 152 caractères : Digital Devil Story (roman), Last Bible Special et Persona 4 The Animation (les descriptions de Persona 2 Innocent Sin, Persona Q2 et SMT V Vengeance ont été reformulées sans coupure). Elles ont été fixées une fois par un script à partir du début de la première réponse de la fiche ; `tools/fiches.py` ne génère pas les descriptions.
- Les fiches du manga Persona 4, de l'animé Persona 4 (The Animation) et d'Arena Ultimax renvoient vers la fiche Persona 4 Golden par un lien dans le texte (en plus de la vignette de la grille des œuvres liées). Celle de The Golden Animation a aussi reçu un lien dans le texte.
- Fiche Persona 1 : l'image principale reçoit un `srcset` (800 px et 1600 px).

### Pages consoles, promos et `en/`

- `tools/consoles.py` écrit maintenant le JSON-LD des six pages consoles (`BreadcrumbList` et `ItemList`) et son `--check` compare tout le `<head>`, plus seulement le titre.
- `BreadcrumbList` ajouté sur `promos/` et `en/`.
- `og:image:alt` et `twitter:image:alt` ajoutés sur les six pages consoles, `en/`, `guide-ppsspp/`, `iqc-covers/` et `promos/`.
- `consoles/retro/`, `consoles/psp/` : descriptions raccourcies (la liste des consoles et la phrase « La liste complète, avec les patchs » disparaissent de la méta description).
- `/en/` : nouveau `h2` "A free online xdelta patcher for any game" avec un lien vers le patcher, libellé du premier niveau du fil d'Ariane passé à "Home", description raccourcie et mise à jour (format APS).

### Pages éditoriales

- Descriptions réécrites : `promos/`, `mentions-legales.html`, `guide-ppsspp/` (méta et JSON-LD `HowTo`), `changelog.html`.
- En-têtes hérités nettoyés (suppression de `meta keywords`, ajout de `max-image-preview:large`, de `theme-color` et du `manifest` quand ils manquaient) sur `changelog.html`, `mentions-legales.html`, `partenaires.html`, `p2is/patch-notes.html` et `patcher/`.
- Noms du `BreadcrumbList` alignés sur le fil d'Ariane visible : `changelog.html`, `partenaires.html`, `patcher/`, `p1/`, `p2is/`, `p2is/patch-notes.html`, `mentions-legales.html`, `en/`.
- Descriptions raccourcies sous 160 caractères : `faq.html`, `jeux/`, `videos.html`, `kit-presse.html`, `en/`.
- `jeux/` : la description n'emploie plus le mot inventé « fantraduits ». Elle devient « Persona, Shin Megami Tensei, Metaphor, Etrian Odyssey : les 57 jeux, mangas, romans et animés Atlus en français, officiels ou traduits par des fans. » (148 caractères, identique dans `description`, `og:description` et `twitter:description`).
- `jack-bros/`, `smt2/`, `synchronicity/` : `</main>` ajouté. `p1/` et `p2is/` : `</div>` manquant ajouté.
- `/p1/` et `/p2is/` : `imagesrcset` sur le `preload` de l'image principale.
- `iqc-covers/` : `og:image:alt` décrit la miniature.
- `p2is/` : description à jour (v1.1), lien vers `en/` et vers `/p1/`.
- `p2is/patch-notes.html` : notes de la v1.1, libellé "Dernière version" déplacé sur la v1.1.
- Le contenu v1.1 de `p2is/` et de `p2is/patch-notes.html` (description, JSON-LD `SoftwareApplication`, liens de téléchargement, liste des versions) vient de `origin/main` (commit `db43da6`, automatisation quotidienne), pas du travail SEO.

### Fichiers machine et outils

- `llms.txt` : la ligne des notes de version dit maintenant « de la première bêta de juillet 2026 à la v1.1 ». Patcher décrit avec tous les formats (.xdelta, .ips, .bps, .ups, .ppf, .aps), Kit presse ajouté, `iqc-covers/` décrit comme un mod PC Reloaded-II et un outil Covers Lab (et non des jaquettes).
- `ai-catalog.json` : description du patcher mise à jour, cinq ressources ajoutées (Jack Bros., Synchronicity, SMT II, Covers FR dans Persona, résumé en anglais) et formulation de `iqc-covers/` corrigée.
- `tools/finition.py` et `tools/verifier_liens.py` gèrent `imagesrcset` ; `finition.py` ne réécrit plus `data-srcset` en `srcset`.
- `tools/consoles.py` : voir plus haut.
- `tools/sitemap.py` (nouveau) met à jour et contrôle `sitemap.xml` (lastmod sur les 82 URL) ; étape correspondante dans `.github/workflows/verifications.yml` ; entrées dans `README.md`.
- Aucun fichier CSS ou JavaScript source n'a été modifié : `site.min.css`, `grimoire.min.js`, `pages.min.js`, `data.min.js` et le nom de cache de `sw.js` sont identiques à ceux du dépôt.

## 4. Ce qui n'a pas été touché, et pourquoi

- `.htaccess` : le comportement serveur (redirections, en-têtes, 404) est correct, aucun gain SEO à y gagner.
- `robots.txt` : déjà conforme.
- Déploiement (workflows et configuration OVH) : hors périmètre, le déploiement se fait au push sur `main`.
- `sync_discord_icon.php` : script protégé par jeton, sans lien avec le référencement.
- Fichiers de vérification Google : à conserver tels quels pour garder la propriété Search Console.
- Titres de /p1/ et /p2is/ : /p1/ est passée de la position 3,3 à 6,6 (une baisse), mais la requête "persona 1 psp patch fr" progresse (CTR de 57 %) et le titre porte justement cette requête ; /p2is/ est en position 1,1. Changer ces titres risquerait de faire reculer des requêtes qui fonctionnent.

## 5. Ce qu'il reste à faire au propriétaire

1. Soumettre de nouveau `https://personalegrimoireducoeur.fr/sitemap.xml` dans Search Console (menu Sitemaps).
2. Inspecter les URL suivantes et cliquer sur "Demander une indexation" : `/patcher/`, `/jeux/persona-4-golden-fr/`, `/p1/`, `/jeux/persona-1-psp-fr/`, `/en/`.
3. Ouvrir le rapport "Pages" et regarder les URL exclues (explorée non indexée, doublon, etc.).
4. Passer le Rich Results Test sur `/`, `/patcher/`, `/faq.html` et une fiche de jeu.
5. Comparer le rapport du 1er janvier avec celui de l'issue n° 33 pour "xdelta patcher online", Persona 4 Golden, Persona 3 Reload et /p1/.
6. Décider si Persona 2 reste en "Fan-trad en cours" dans `data.js` maintenant que le patch est sorti (v1.1).
7. Images Open Graph par jeu : aujourd'hui les fiches partagent une image commune, une image par jeu améliorerait les aperçus.
8. Ajouter si vous le souhaitez une entrée au changelog.
9. `images/og-banner.png` (environ 467 Ko) et `images/banner.png` (environ 417 Ko) ne sont plus référencés par les pages du site ni par les outils. Ils peuvent être supprimés si aucun service extérieur (Discord, partenaires, presse) n'utilise leur adresse.
10. Sur `/jeux/`, six jaquettes ont `fetchpriority="high"` : à vérifier, une seule ou deux suffisent normalement pour l'image principale (LCP).
11. Fiche Persona 2 Innocent Sin : la réponse visible (`<p class="work-answer">`) de `www/jeux/persona-2-innocent-sin-psp-fr/index.html` dit encore « La v1.0 est sortie » alors que la v1.1 est sortie (les trois descriptions, `description`, `og:description` et `twitter:description`, ne mentionnent plus de version). Modifier ce seul paragraphe directement dans le HTML de la fiche, puis lancer `tools/finition.py`. `data.js` ne contient pas cette phrase et `tools/fiches.py` ne génère ni réponses ni descriptions. Trois autres endroits annoncent encore la v1.0 comme la version sortie : `www/llms.txt` ligne 9 (« la v1.0 du patch est sortie le 12 décembre 2026 »), `www/ai-catalog.json` ligne 25, entrée Persona 2 (« La v1.0 est sortie le 12 décembre 2026 : jouable en français du début à la fin. ») et `www/en/index.html` ligne 91 (« Version 1.0 is out: the game is playable in French from start to finish. »). C'est exact, mais la v1.1 (14 décembre 2026) est la version actuelle : au propriétaire de décider s'il faut les mettre à jour.
12. `og:image` en WebP sur `en/`, `guide-ppsspp/` et `iqc-covers/` : certains réseaux sociaux préfèrent le JPEG ou le PNG. À tester sur les aperçus réels avant de convertir.
13. Titres de plus de 70 caractères, laissés tels quels (décision du propriétaire). Longueurs mesurées par script, suffixe " | Grimoire du Cœur" compris : `persona-5-royal` (88), `consoles/retro/` (87), `synchronicity/` (87), `p1/` (85, voulu, la page est bien placée), `persona-2-eternal-punishment-psp-fr` (80), `consoles/psp/` (79), `persona-3-portable-p3p-fr` (79), `smt2/` (78), `persona-5-the-phantom-x-fr` (78), `faq.html` (76), `index.html` (75), `consoles/playstation/` (75), `en/` (73), `consoles/switch/` (71), `promos/` (71). Le titre de `/p2is/` ne dépasse pas 70 caractères et reste inchangé.
14. Description de `/p2is/` : 220 caractères, gardée volontairement (la page est en position 1,1).
15. `tools/sorties.py` écrit `tools/sorties.json` en CRLF sous Windows : lui faire utiliser `newline="\n"` (ou `write_bytes`) pour ne plus devoir reconvertir le fichier avant chaque commit.

## 6. Comment revérifier

Depuis la racine du dépôt :

```
python tools/fiches.py --check
python tools/consoles.py --check
python tools/entete.py --check
python tools/accueil.py --check
python tools/sitemap.py --check
python tools/finition.py --check
python tools/sorties.py --hors-ligne --check
python tools/verifier_liens.py
python tools/verifier_statuts.py
python tools/tests_patcher/test_patcher.py
python tools/tests_sync_discord/test_garde.py --exiger-php
```

Pour régénérer, dans cet ordre : `fiches.py`, `consoles.py`, `entete.py`, `accueil.py`, `sitemap.py`, `finition.py`.

Résultats attendus : "Pages consoles à jour.", "Fiches à jour.", "En-têtes à jour.", "Accueil à jour.", "OK : 82 URL dans le sitemap, toutes les pages indexables y sont.", "Finition à jour.", "Tous les liens internes mènent quelque part.", "Les statuts des 57 œuvres concordent partout.", "0 échec(s). JS : OK.".

Résultats de la dernière passe (branche `seo`, 15 décembre 2026) :

**Contrôles du dépôt : tous passent.**

- `finition.py --check` : "Finition à jour." (les compacteurs `rcssmin` et `rjsmin` sont installés).
- `fiches.py --check`, `entete.py --check`, `consoles.py --check`, `accueil.py --check` : à jour.
- `sitemap.py --check` : "OK : 82 URL dans le sitemap, toutes les pages indexables y sont."
- `sorties.py --hors-ligne --check` : "Nouveautés à jour." (dernière version du patch : v1.1, 14 décembre 2026).
- `verifier_liens.py` : "Tous les liens internes mènent quelque part."
- `verifier_statuts.py` : "Les statuts des 57 œuvres concordent partout."
- `node --check` sur `grimoire.js`, `pages.js`, `data.js`, `sw.js` : sans erreur.
- `tests_patcher/test_patcher.py` : "0 échec(s). JS : OK."
- `tests_sync_discord/test_garde.py` (sans `--exiger-php`) : s'exécute, mais PHP n'est pas installé sur la machine de test, donc la partie PHP n'a pas tourné. Les étapes `php -l` et `--exiger-php` de `tests.yml`, ainsi que l'étape Impeccable (informative, non bloquante) de `verifications.yml`, n'ont pas été exécutées ici ; la CI s'en charge.

**Audit des 83 fichiers HTML (82 indexables + `404.html` en noindex).**

- Tous les blocs JSON-LD se lisent. Aucun `FAQPage` hors de `faq.html`. Le logo d'`Organization` existe.
- `BreadcrumbList` : positions de 1 à n, URL uniques, dernier élément égal à la canonique.
- Accueil : `ItemList` de 57 éléments, positions continues, toutes les URL correspondent à un fichier.
- Un seul `h1` par page, aucun `<meta name="keywords">`, `og:image:alt` partout où `og:image` existe, toutes les `<img>` ont `alt`, `width` et `height`.
- Titres uniques, descriptions uniques.
- `sitemap.xml` se lit avec `xml.etree` : 82 URL uniques, 251 `image:loc` dont chaque fichier existe, chaque canonique des pages indexables y figure et chaque `loc` est une canonique.
- `llms.txt` (29 URL) et `ai-catalog.json` (18 URL, JSON valide) : toutes les adresses mènent à un fichier.
- Imbrication HTML (`html.parser`) : 0 `<main>` ou `<div>` non fermé. `jack-bros`, `smt2` et `synchronicity` n'avaient pas de `</main>` dans la version de départ ; `p1` et `p2is` avaient un `</div>` manquant. Tout est corrigé.

**Seconde passe de vérification (15 décembre 2026).** Tous les contrôles ci-dessus ont été relancés à l'identique : mêmes résultats (82 URL du sitemap, 251 `image:loc`, 392 adresses explorées sans lien cassé, 83 pages HTML sans bloc JSON-LD illisible, sans `div` ni `main` non fermé). Navigateur : aucun défilement horizontal à 1280 px et 375 px sur les onze pages demandées ; sur `/patcher/` le bouton passe de désactivé à actif une fois deux fichiers fournis ; les cinq `<details>` de `/p1/` s'ouvrent et se referment avec Entrée ; le carrousel de l'accueil avance ; l'image principale de `/p1/` et de `/p2is/` n'est demandée qu'une fois au serveur à 375 px, DPR 2 (le journal du serveur le confirme, l'outil de réseau en affiche deux lignes pour la même requête à cause du `preload`). Les différences de `p1`, `p2is`, `jack-bros`, `smt2` et `synchronicity` par rapport à `HEAD` se limitent aux ajouts prévus (et au `</main>` manquant). Le serveur de test a été arrêté par son identifiant de processus. Aucun fichier minifié ni `sw.js` modifié, aucune mention d'outil ou d'assistant dans le diff.

**Explorateur de liens.** `python -m http.server` sur un port libre (processus arrêté ensuite). Départ de `/` et des 82 URL du sitemap : 392 adresses internes (pages, images, scripts, feuilles de style, `srcset`) vérifiées, 392 réponses 200, 0 cassée.

**Navigateur (1280 px et 375 px, DPR 2).** Aucun défilement horizontal (largeur de défilement égale à celle de la fenêtre) sur `/patcher/`, `/jeux/persona-4-golden-fr/`, `/jeux/persona-1-psp-fr/`, `/p1/`, `/p2is/`, `/en/`, `/consoles/retro/`, `/promos/`, `/`, `/faq.html`, `/404.html`. Aucune image cassée.

- `/patcher/` : la nouvelle section "Un patcher xdelta en ligne, sans rien installer" est une bande `band` avec le même fond et les mêmes marges que ses voisines ; le bouton "Appliquer le patch" reste désactivé après un seul fichier et s'active après deux.
- `/jeux/persona-4-golden-fr/` : les deux nouveaux `h2` ("Faut-il un patch FR ?" et "Autour de Persona 4, en français") sont là ; la liste "Bon à savoir" (11 puces) n'a pas été modifiée par rapport à la version de départ ; le bloc de prix et le comparatif "Quelle version choisir ?" sont présents.
- `/jeux/persona-1-psp-fr/` : sections remplies, image principale servie en `srcset` (version 800 px sur mobile).
- `/p1/` : la nouvelle bande "Où en est le patch FR ?" est présente, les cinq détails s'ouvrent et se ferment au clavier (focus sur le résumé puis Entrée), la section de l'équipe est inchangée.
- `/p2is/` : mise en page inchangée, deux lignes ajoutées (lien vers `/en/` et lien vers `/p1/`) ; la v1.1 vient de `sorties.json`.
- `/` : liens vers `iqc-covers/` présents, le carrousel des projets avance (carte centrale suivante).
- Comparaison avec la version de départ (`git diff` de `p1`, `p2is`, `jack-bros`, `smt2`, `synchronicity`) : jack-bros, smt2 et synchronicity n'ont qu'un `</main>` en plus, donc aucun décalage ; `p1` et `p2is` n'ont que les ajouts décrits ci-dessus.
- Réseau à 375 px, DPR 2 : l'image principale de `/p1/` (`persona-1-main-800.webp`) et celle de `/p2is/` (`persona-2-boxart-800.webp`) ne sont téléchargées qu'une seule fois.
- Console : aucune erreur de la page. La seule ligne est "An unknown error occurred when fetching the script" : le panneau de navigation de l'outil de test refuse l'enregistrement du service worker (`sw.js` répond 200 et le code ignore l'échec avec `.catch`). Le serveur Python n'a pas la règle de 404 d'OVH, `/404.html` a donc été ouvert directement : page bien rendue, en noindex.

**Statut Git.** `git status` ne montre que des fichiers prévus : les générateurs (`accueil.py`, `consoles.py`, `finition.py`, `verifier_liens.py`, `sitemap.py`), `verifications.yml`, `README.md`, `docs/SEO.md`, `www/ai-catalog.json`, `www/llms.txt`, `www/sitemap.xml`, `www/changelog.html` et les pages. `tools/sorties.json` est désormais identique à `origin/main` (aucune différence). Fins de ligne conservées dans tous les autres fichiers. Pas d'autre réécriture complète : la seule grosse différence est `www/index.html`, où le `ItemList` du catalogue passe d'un JSON indenté à une ligne compacte générée par `accueil.py` (11 lignes ajoutées, 452 retirées). Aucune mention d'outil ou d'assistant dans le diff, dans `docs/SEO.md` et dans `tools/sitemap.py`. Fichiers compactés (`*.min.js`, `site.min.css`), `sw.js`, `grimoire.js`, `pages.js`, `data.js`, `grimoire.css`, `pages.css` : inchangés.

**Écarts restants (aucun ne bloque).**

- Description de plus de 160 caractères, gardée volontairement : `p2is/` (220), voir la section 5. Celle de Persona Q2 (161 caractères après décodage) a été ramenée à 159 en remplaçant « et architecturée » par « , architecturée » (meta, Open Graph et Twitter) : plus aucune autre fiche ne dépasse 160.
- Trois fiches ont une description qui se termine par « … » (146 à 152 caractères, première réponse de la fiche coupée, comme dans la version de départ) : Digital Devil Story Roman, Last Bible Special et Persona 4 The Animation. Celle de Persona Q2 coupait un nom propre (« architecturée par… ») : elle s'arrête maintenant sur « Hamza. » (meta, Open Graph et Twitter). Shin Megami Tensei Kahn se termine par « if... », qui fait partie du titre de l'œuvre, pas une coupure. `tools/fiches.py` ne génère pas les descriptions.
- `tools/sorties.json` : identique à `origin/main`. `origin/main` (db43da6, qui contient déjà la version 1.1 de Persona 2) doit être fusionné dans la branche `seo` avant d'ouvrir la pull request.
- `404.html` n'a pas de lien canonique, ce qui est voulu pour une page en noindex.

## 7. Note du 2026-12-19 : titre du catalogue

- `/jeux/` a un nouveau titre et une nouvelle description : « Les jeux Atlus en français », avec « Universo Atlus FR » en sous-titre.
- Le niveau « /jeux/ » du fil d'Ariane s'appelle désormais « Jeux Atlus en français » ; `tools/fiches.py` et `tools/consoles.py` l'écrivent.
- Le `BreadcrumbList` garde 3 éléments par conception. Les lignes historiques plus haut ne sont pas réécrites.

## 8. Note du 2026-12-19 : Trauma Team retiré du catalogue

- Le catalogue compte désormais 56 œuvres ; le `ItemList` de la page d'accueil et `verifier_statuts.py` indiquent 56.
- Le sitemap compte 83 URL.
- `/jeux/trauma-team-wii-fr/` est une redirection 301 vers `/jeux/#serie-trauma-center` ; les lignes historiques plus haut ne sont pas réécrites.
