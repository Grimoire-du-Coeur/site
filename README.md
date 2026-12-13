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
├── patcher/                 patcher xdelta, IPS, BPS, UPS, PPF et APS, 100 % dans le navigateur
├── guide-ppsspp/            réglages de l'émulateur PSP, captures à l'appui
├── faq.html  videos.html  partenaires.html  mentions-legales.html  kit-presse.html
├── data.js                  le catalogue : la source de vérité des œuvres et de leurs statuts
├── grimoire.css  pages.css  styles ; les pages chargent site.min.css
├── grimoire.js  pages.js    scripts ; les pages chargent les .min.js
├── prix.json                prix relevés chaque jour (tools/prix.py)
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
python tools/accueil.py    # chiffres et statuts de l'accueil, tirés de data.js
python tools/finition.py   # data.min.js, site.min.css, *.min.js et les ?v= des liens
```

Puis vérifier (la CI refait ces contrôles, sauf les tests du patcher) :

```bash
python tools/finition.py --check
python tools/fiches.py --check
python tools/entete.py --check
python tools/consoles.py --check
python tools/accueil.py --check
python tools/verifier_liens.py      # liens internes, images, ancres
python tools/verifier_statuts.py    # même statut partout pour chaque œuvre
python tools/tests_patcher/test_patcher.py
```

`finition.py` a besoin de `rcssmin` et `rjsmin` (`pip install rcssmin rjsmin`).

## Ce qui tourne tout seul (GitHub Actions)

| Workflow | Quand | Ce qu'il fait |
|---|---|---|
| `verifications.yml` | chaque pull request | les vérifications ci-dessus, plus `node --check` sur les scripts |
| `deploy.yml` | merge sur `main` | envoie `www/` sur l'hébergement OVH |
| `prix.yml` | plusieurs fois par jour | relève les prix (Steam, PlayStation, Xbox, eShop) et la dernière version du patch Persona 2 |
| `liens-externes.yml` | chaque lundi | ouvre une issue si des liens externes sont morts |
| `rapport-search-console.yml` | le 1er et le 15 du mois | ouvre une issue avec les recherches Google qui amènent des visiteurs ([pas à pas](docs/rapport-search-console.md)) |

## Règles de la maison

- **Aucun jeu n'est fourni** : ni ISO, ni ROM, ni lien vers l'un ou l'autre. Les patchs
  s'appliquent sur la copie du joueur.
- **Le style** est décrit dans [DESIGN.md](DESIGN.md), le ton et le public dans
  [PRODUCT.md](PRODUCT.md). À lire avant de toucher une page.
- **Une seule invitation Discord** partout : `discord.gg/personafr` (elle n'expire pas).
- **Toute bibliothèque, police ou image tierce** ajoutée est créditée dans
  `www/mentions-legales.html`.
- **Fins de ligne** : `.gitattributes` laisse chaque fichier comme il est. On garde
  celles du fichier qu'on modifie, pour que les diffs restent lisibles.
- **Aucune clé dans le dépôt** : elles vivent dans les secrets GitHub (`GSC_CLE_JSON`,
  accès SSH du déploiement).

## Droits

Projet de fans, bénévole et non lucratif. *Persona*, *Shin Megami Tensei* et les œuvres
citées appartiennent à **ATLUS** et **SEGA**.
