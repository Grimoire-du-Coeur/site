# personalegrimoireducoeur.fr

Le portail du **Grimoire du Cœur** : catalogue *Universo Atlus FR*, documentation du
patch Persona 2 Innocent Sin, patcher web, partenaires.

Site statique — pas de build, pas de dépendances. Ce qui est dans `www/` est ce qui
part en ligne.

| | |
|---|---|
| 🌐 En ligne | <https://personalegrimoireducoeur.fr/> |
| 🚀 Déploiement | automatique au merge sur `main` → [DEPLOIEMENT.md](DEPLOIEMENT.md) |
| 🔍 Audit & pistes | [AUDIT.md](AUDIT.md) |
| 💬 Discord | <https://discord.gg/personafr> |

## Travailler dessus

```bash
cd www && python -m http.server 8000
```

Puis <http://localhost:8000>. Pas de rechargement automatique : `F5`.

## Arborescence

```
www/
├── index.html              accueil + catalogue Universo Atlus
├── data.js / data.min.js   les 53 œuvres du catalogue
├── app.js  / app.min.js    catalogue, filtres, fiches, compteur Discord
├── styles.css / .min.css
├── p2is/                   patch Persona 2: Innocent Sin (hub, FAQ, patch notes…)
├── patcher/                patcher xdelta3/IPS en WebAssembly, 100 % côté navigateur
├── covers/ images/ favicon/
├── .htaccess               HTTPS, redirections 301, cache, en-têtes de sécurité
└── sync_discord_icon.php   tâche cron OVH : resynchronise l'icône du serveur
```

> **Les pages chargent les fichiers `.min`** (`styles.min.css`, `app.min.js`,
> `data.min.js`) — sauf `/p2is/`, qui charge les sources non minifiées. Si tu modifies
> un `.js`/`.css` à la racine, pense à régénérer le `.min` correspondant, sinon ton
> changement ne se verra pas en ligne. Voir [AUDIT.md](AUDIT.md#minification).

## Conventions

- **Une seule invitation Discord** partout : `discord.gg/personafr`. C'est une URL
  vanity, elle n'expire pas — contrairement aux invitations à code aléatoire.
- **Libellés de navigation** : `Universo Atlus`, `Patch FR`, `F.A.Q`, `Discord`.
  Les mêmes sur toutes les pages, header comme footer.
- **Fins de ligne CRLF**, comme le reste du dépôt.

## Licence et droits

Projet de fans, bénévole et non lucratif. *Persona*, *Shin Megami Tensei* et les œuvres
citées appartiennent à **ATLUS** et **SEGA**. Aucun jeu n'est distribué : les patchs
s'appliquent sur une copie possédée légalement.
