# Product

<!-- impeccable:product-schema 1 -->

Écrit le 6 déc. 2026 à partir des demandes de chenetulipe (créateur du site) depuis la refonte de 2026, consignées dans son Obsidian (« Exigences et goûts »). Toute IA qui modifie le site (Claude, Gemini / Antigravity…) lit ce fichier et DESIGN.md d'abord.

## Platform

web

## Stack

Site statique : HTML, CSS et JavaScript sans framework, dans `www/`. Hébergé chez OVH, derrière Cloudflare. Un merge sur `main` déploie `www/` (GitHub Actions). Les pages sont modifiées directement dans `www/` ; après chaque retouche : `python tools/finition.py` (fichiers compactés et versions `?v=`).

## Users

- Des joueurs francophones de Persona et Shin Megami Tensei qui veulent savoir si un jeu existe en français, et comment y jouer.
- Des joueurs qui viennent installer un patch de traduction de fans (Persona 2: Innocent Sin, Persona 1, Jack Bros., Synchronicity, SMT II) : souvent sur téléphone, souvent pour la première fois sur émulateur.
- La communauté du serveur Discord du Grimoire (plus de 3 000 membres).

## Product Purpose

Le Grimoire du Cœur est la communauté francophone autour de Persona, Shin Megami Tensei et de l'univers Atlus. Le site publie ses traductions de fans, et tient l'annuaire de tout ce qui existe en français (le catalogue « Les jeux Atlus en français », sous-titré Universo Atlus FR : 56 jeux, mangas, romans et animés, officiels ou traduits par des fans), avec une page par œuvre.

Réussir, c'est : un visiteur trouve en quelques secondes si son jeu existe en français, et installe un patch sans aide.

## Positioning

Le seul annuaire francophone complet de l'univers Atlus, tenu par une équipe qui traduit elle-même des jeux. Hommage assumé au portail brésilien Phantasie Translate.

## Capabilities and Constraints

- Catalogue interactif sur `/jeux/` (recherche, filtres par statut, tri, liens vers les pages par console, fiches, favoris) et une page par œuvre.
- Patcher web (.xdelta, .ips) qui marche dans le navigateur, hors ligne compris.
- Avancement des traductions lu en direct sur GitHub ; nombre de membres Discord tiré d'un script PHP.
- Annuaire, pas de piratage : le site ne fournit jamais d'ISO ni de ROM. Copie légale du jeu obligatoire.
- Le site doit rester très rapide (objectif Lighthouse 100 en mobile et PC) et beau sur téléphone.
- Ne jamais casser une page qui marchait.

## Brand Commitments

- Nom : « Le Grimoire du Cœur ». Site créé et géré par chenetulipe ; serveur Discord dirigé par Vikmor.
- Noms exacts à respecter : Arsenetheiv (pas « Arsène ») ; Kana Likes est un homme.
- Vrai logo du Grimoire, jamais un cœur à sa place.
- Écriture en français, comme un humain : phrases courtes, faits précis, un peu de chaleur, aucun remplissage. Pas d'éloges vagues, pas d'énumérations en trois, pas de chiffres empilés.
- Statuts harmonisés : Traduction officielle, Fan-trad terminée, Fan-trad en cours.

## Evidence on Hand

- Jaquettes (`www/covers/`), illustrations officielles et de SteamGridDB (`www/images/series/`, `www/images/heroes/`), captures des patchs en jeu et images créditées des versions françaises (`www/images/captures/`).
- Vidéos des créateurs partenaires (page Vidéos). Des tutoriels vidéo de chenetulipe, jeu par jeu, sont prévus.
- Aucun témoignage de joueur : n'en inventer aucun. N'inventer aucun fait sur une personne.

## Product Principles

1. Répondre d'abord à la question du visiteur (« ça existe en français ? », « comment j'installe ? »), avant toute présentation.
2. Le jeu est la star : de vraies illustrations en grand, pas de décor générique.
3. Rien qui fasse « fait par une IA » : chaque élément doit avoir une raison d'être.
4. Le mobile compte autant que le PC.
5. Ne rien casser : vérifier toutes les pages après chaque passe.

## Accessibility & Inclusion

Contraste AA, navigation au clavier, `prefers-reduced-motion` respecté, textes alternatifs sur les images qui portent du sens (alt vide sur les fonds décoratifs).
