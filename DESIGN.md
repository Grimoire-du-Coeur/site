---
name: Le Grimoire du Cœur
description: Persona et Shin Megami Tensei en français, sur fond noir, avec de grandes illustrations
colors:
  black: "#000000"
  ink: "#0c0c0d"
  white: "#ffffff"
  text: "#e8e5de"
  dim: "#a3a09a"
  faint: "#8f8c86"
  rule: "#26252a"
  heart: "#e2243f"
  heart-hover: "#c41730"
  status-official: "#ffffff"
  status-done: "#e3b341"
  status-wip: "#ff4d64"
typography:
  display:
    fontFamily: "Zen Old Mincho, Georgia, serif"
    fontSize: "clamp(46px, 8.6vw, 132px)"
    fontWeight: 900
    lineHeight: 0.92
    letterSpacing: "-0.02em"
  heading:
    fontFamily: "Zen Old Mincho, Georgia, serif"
    fontSize: "clamp(28px, 3.4vw, 44px)"
    fontWeight: 900
    lineHeight: 1.05
  body:
    fontFamily: "Zen Kaku Gothic New, Segoe UI, system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.65
  label:
    fontFamily: "Zen Kaku Gothic New, Segoe UI, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 700
rounded:
  none: "0px"
  btn: "2px"
  icon: "18px"
spacing:
  pad: "clamp(16px, 4vw, 56px)"
  band: "clamp(64px, 9vw, 128px)"
  wrap: "1280px"
components:
  button-primary:
    backgroundColor: "{colors.heart}"
    textColor: "{colors.white}"
    rounded: "{rounded.btn}"
    padding: "12px 20px"
  button-primary-hover:
    backgroundColor: "{colors.heart-hover}"
  button-line:
    backgroundColor: "transparent"
    textColor: "{colors.white}"
    rounded: "{rounded.btn}"
    padding: "12px 20px"
---

# Design System: Le Grimoire du Cœur

## Overview

Inspiré du site NERV Archives (Evangelion) : noir pur, très grande typographie à empattements, et une grande illustration officielle par jeu ou par série quand on descend. Le style plaît à chenetulipe : on l'affine, on ne le remplace pas. Le travail consiste à enlever ce qui fait « IA », pas à changer d'univers.

## Colors

### Primary
- **Rouge du cœur** `#e2243f` : action principale (un seul bouton plein par bloc), fan-trads en cours, favoris, sélection de texte. Jamais en décor.

### Neutral
- Fond **noir pur** `#000`, surfaces `#0c0c0d`, filets `#26252a`.
- Texte `#e8e5de`, secondaire `#a3a09a`, tertiaire `#8f8c86` (le minimum lisible sur noir).

### Named Rules
- **Une couleur par série** (`--sc`), tirée de ses jeux : elle souligne le nom de la série et l'encadré au survol d'une jaquette. Jamais sur un mot isolé d'un grand titre.
- **Pas de bleu** comme couleur d'interface.

## Typography

- **Zen Old Mincho 900** pour les titres : énorme (jusqu'à 132 px), serré, sur une ou deux lignes équilibrées (`text-wrap: balance`).
- **Zen Kaku Gothic New** 400 / 700 pour tout le reste. 16 px, interligne 1,65, 75 caractères par ligne au plus, pas de mot seul en fin de paragraphe (`text-wrap: pretty`).
- Polices hébergées sur le site, avec des polices de repli calibrées pour que la page ne saute pas au chargement.

### Named Rules
- Pas d'étiquette en capitales au-dessus des titres, pas de mot en couleur ou en italique dans un grand titre.
- Pas de gros chiffre avec petite légende : un chiffre s'écrit dans une phrase.

## Layout

- Contenu dans `.wrap` (1280 px max, marges `clamp(16px, 4vw, 56px)`).
- Grandes bandes séparées par un filet (`.band`), titre à gauche, phrase d'intro à droite (`.band-head`).
- Blocs projet (`.feature`) : illustration plein cadre, texte à gauche, jaquette à droite. Les deux projets phares (Persona 2, Persona 1) en grand, les autres en version compacte (`.feature.small`).
- Sur téléphone : l'illustration passe en bandeau au-dessus du texte, jamais cachée derrière ; cadrée sur les personnages.

## Elevation & Depth

Aucune ombre décorative. La profondeur vient des dégradés noirs posés sur les illustrations (de gauche à droite et de bas en haut) pour garder le texte lisible. Seule la jaquette d'un bloc projet porte une ombre longue et douce. Effet de flou réservé à l'en-tête.

## Shapes

Angles presque droits : 2 px sur les boutons, 0 sur les images. Seules les icônes de communauté (Discord, PersonaDLE, ICCF ex-IQC) sont arrondies (18 px).

## Icônes

Un seul jeu, « Lame » : formes pleines, pointes nettes, barres penchées, dans un carré de 24. Les 16 tracés sont dans `tools/icones.json` ; toutes les flèches ont la même pointe. Couleur du texte (`fill="currentColor"`), jamais de contour. Ne pas ajouter d'icône d'un autre style, ni de flèche écrite au clavier (→, ›). Les logos de marques gardent leur dessin officiel.

Boutons à icône (flèches, fermer, pause, retour en haut) : carrés noirs, contour blanc fin, 2 px d'arrondi, blancs avec l'icône noire au survol.

## Components

### Buttons
- `.btn-heart` : fond rouge, texte blanc gras, un seul par bloc.
- `.btn-line` : contour fin blanc, fond transparent.

### Ma collection
Un seul petit menu par œuvre (`.coll-etat`, posé par `pages.js` dans tout `<div data-coll="slug">`) : Plus tard, En cours, Terminé, Retirer. Jamais une rangée de boutons répétée sous chaque jeu. Un jeu pas encore sorti n'a que « Plus tard ».
Sur la page, les trois rubriques ont le même traitement : l'illustration large de chaque jeu (1920 × 620), montrée en entier et jamais recoupée en carré, d'un bord à l'autre de l'écran, deux par ligne sur ordinateur, une sur téléphone. Jamais une rubrique belle et les autres en petites jaquettes. Puis le catalogue pour ajouter un titre. « Personnaliser » est un écran à part, avec une question par bloc : le nom, l'image du haut, l'affichage (illustrations, en grand, jaquettes), l'ordre ; on en sort par « Terminer ». Jamais de commandes posées sur les illustrations. Tout se fait à la souris, au doigt et au clavier. Les cadrages viennent de `tools/cadrages.json` (copie dans `collection.js`, vérifiée par le test). « Partager » ouvre une fenêtre qui explique le lien avant de le copier.
La connexion avec Discord est facultative : une ligne sous le titre, puis une fenêtre qui dit ce que le site reçoit avant de partir vers Discord. Jamais de fenêtre ouverte toute seule, jamais de fonction existante réservée aux comptes.

### Fiches des œuvres
L'essentiel reste ouvert, dans cet ordre : la présentation, les images, la version française ou « Jouer en français », « Quelle version choisir ? ». Le reste (dates de sortie, histoire de la traduction, sources) se replie en bas dans `.work-plis`, fermé au chargement. Pas de ligne « Sources » au milieu du texte. Les images sont posées après la première section par `tools/fiches.py`. Le bloc replié est dans `.work-suite`, à part de la ligne de l'encadré `.work-cote` : le déplier ne fait rien bouger à droite. Le signe est la flèche `droite` tournée vers le bas, puis vers le haut ; jamais un plus qui devient une croix. Les autres jeux de la série tiennent sur une rangée qui défile ; sur téléphone, les images aussi.

### Navigation
En-tête commun à toutes les pages, écrit par `tools/entete.py` (ne pas le modifier à la main) : logo, cinq rubriques (Nos traductions, Catalogue, Promos, Patcher, Aide), bouton Discord, recherche. Rubrique en cours soulignée en rouge. Sur téléphone, menu plein écran : rubriques en serif, liens secondaires sur deux colonnes, Discord en bas. Ne pas ajouter de sixième rubrique : le reste va dans `PLUS`.
Le lien « Plus » « Covers FR dans Persona » s'affiche « Covers FR » à 480 px et moins (`.nav-long`, écrit par `tools/entete.py`). Barre des séries de l'accueil : groupe centré, pause réduite à une icône, fondu sur toute la largeur à la place d'une boîte.


### Listes
Listes à filets (une ligne fine entre chaque élément) plutôt que des cartes : versions, œuvres de `/jeux/`, chemins de fichiers.
Sur les fiches, la liste « Prix du jour » se ferme par un filet sous sa dernière boutique, avec 14 px avant la ligne « Prix vérifiés… », et les icônes des boutons de boutique sont des marques carrées lisibles à 18 px.
Les boutons des catégories de la F.A.Q partagent un seul style (14,5 px, graisse 400, `--text`) ; le bouton actif change seulement de couleurs (texte blanc, bordure `--heart`, fond teinté) ; les sous-rubriques Persona 2 ne diffèrent que par un retrait supplémentaire de 14 px sur ordinateur ; hauteur minimale de 40 px sur téléphone.

### Catalogue (« Les jeux Atlus en français »)
Le h1 est « Les jeux Atlus en français » ; le sous-titre « Universo Atlus FR » est en `.head-sub` (texte simple, gras, ni capitales, ni pastille, ni rouge) ; le fil d'Ariane dit « Jeux Atlus en français ».
Grille de jaquettes 2:3 sous un grand bandeau par série, sur `/jeux/` seulement. L'accueil n'en montre qu'une entrée (recherche + liste des séries) : ses chiffres et statuts sont écrits par `tools/accueil.py`.
Sur `/jeux/`, la barre d'outils reste collée sous l'en-tête à toutes les largeurs et ne se cache jamais au défilement. Les bandeaux de série placent le titre à distance fixe du haut (`--ban-top`), l'illustration reste entière avec un dégradé à gauche sur ordinateur, et la présentation de la série n'est jamais tronquée.

### Pages par console
`/consoles/<console>/`, écrites par `tools/consoles.py` depuis `data.js` : liste à filets (jaquette, titre, plateformes, statut, prix du jour de la boutique de la console). Les liens « par console » de l'accueil et de `/jeux/` sont remplis par le même script.
Sur `/jeux/`, le choix de la console n'est que la rangée de liens `cons-nav` (aucun filtre JavaScript) ; le menu « Trier » ne fait que trier. Le libellé court de la page rétro est « Consoles rétro ».

### Images de partage
Ce que Discord ou X affichent sous un lien : une image par page, 1200 × 630, faite par `tools/images_partage.py`. Fond noir, logo et nom du site en haut à gauche, titre en serif en bas à gauche, l'état de la traduction dans la couleur du statut, et l'illustration à droite qui se fond dans le noir. Le visuel montre toujours le sujet de la page : le jeu, la jaquette d'un manga ou d'un roman, un mur de jaquettes pour une liste, les avatars pour les partenaires, le logo pour une page pratique. Jamais une illustration prise au hasard. Pas d'adresse, pas de point rouge. Une nouvelle page s'ajoute dans la table `PAGES` du script.

### Affiches (accueil)
Nos traductions autres que Persona 2 : une rangée d'affiches en hauteur qu'on fait glisser, image recadrée en 4:5 dans `images/affiches/`.

## Do's and Don'ts

### Do:
- Mettre une vraie illustration du jeu (SteamGridDB, Steam, wikis) en fond, recadrée sur les personnages.
- Écrire « Nouveau » comme un mot en couleur après le titre.
- Tirer au sort les illustrations qui tournent (accueil, covers), dès la première image.
- Passer `python tools/finition.py` puis `python tools/verifier_liens.py` après chaque retouche.

### Don't:
- Pas de cartes à fond gris avec une barre de couleur sur un côté.
- Pas de pastilles ni de badges colorés posés sur les images ; pas de pastilles rondes numérotées.
- Pas de barres d'avancement sur l'accueil.
- Pas de jaquette floutée en guise de fond.
- Pas de texte japonais décoratif, pas de grille de quatre cartes identiques, pas de points médians entre les infos.
