# Message prêt à envoyer à chene

Deux demandes indépendantes : la migration des dépôts, et le déploiement OVH.
Tu peux envoyer les deux d'un coup, ou séparément.

---

## Version courte (Discord)

> Salut chene ! Deux trucs pour finir de brancher l'orga `Grimoire-du-Coeur` 👇
>
> **1 — Migrer tes dépôts vers l'orga**
>
> Si tu es toujours OK pour `P2-FR-IS-PSP`, `JackBros-FR-VB` et `SMT-Synchronicity-FR-PC` :
> sur chaque dépôt → `Settings` → tout en bas, *Danger Zone* → **Transfer ownership** →
> tu tapes `Grimoire-du-Coeur` comme nouveau propriétaire.
>
> Rien ne casse : GitHub garde une redirection depuis l'ancienne URL, les issues, les
> stars (56 ⭐ sur P2-FR-IS !) et les forks suivent. Tu restes admin via l'orga.
> Juste pense à `git remote set-url origin` sur tes clones locaux après coup.
>
> ⚠️ Pour `SMT-Synchronicity-FR-PC`, le dépôt est chez `gc-ultimate117` — c'est lui qui
> doit faire le transfert, pas nous. Tu peux lui demander ?
>
> **2 — Le déploiement auto du site**
>
> J'ai mis le site dans `Grimoire-du-Coeur/site`, avec un workflow qui le pousse sur OVH
> à chaque merge sur `main`. Il manque juste les accès.
>
> **Le mieux, c'est que tu le fasses toi-même** : tu es owner de l'orga, donc tu as accès
> aux secrets du dépôt, et tu as déjà l'OVH. Comme ça aucun mot de passe ni clé ne
> transite par Discord. Je t'ai mis la marche à suivre dans `DEPLOIEMENT.md` à la racine
> du dépôt, c'est 10 min.
>
> En résumé : tu génères une clé SSH, tu mets la **publique** dans OVH, la **privée**
> dans `Settings → Secrets and variables → Actions` du dépôt `site`, plus 3 secrets
> d'info (hôte, utilisateur, chemin). Tu me dis quand c'est fait et je lance un essai
> à blanc pour vérifier avant la première vraie mise en ligne.
>
> Si tu préfères que je m'en occupe, dis-le-moi : dans ce cas **ne m'envoie rien par
> Discord**, je te passerai une clé publique que tu colleras dans OVH, et tu me donneras
> juste l'hôte / l'utilisateur / le chemin (ça, ce n'est pas secret).
>
> **3 — `beta` et `comparaison`**
>
> Tu m'as dit qu'elles ne servaient plus. Effectivement plus rien ne les lie depuis le
> menu — mais elles sont **toujours dans le `sitemap.xml`** (donc on demande à Google de
> les indexer) et `.htaccess` garde des raccourcis `/beta` et `/comparaison` qui
> redirigent dessus. `comparaison` est en plus visiblement cassée : ses 74 captures de
> textures renvoient des 404.
>
> Tu veux qu'on les retire proprement (sortie du sitemap + suppression des redirections
> + `410 Gone` pour que Google les désindexe), ou tu préfères ressusciter `comparaison`
> et je te dis où redéposer les images ?

---

## Version détaillée (si chene veut tout faire lui-même)

> ### Déploiement OVH — marche à suivre
>
> **1. Générer une paire de clés dédiée** (sur ta machine) :
> ```bash
> ssh-keygen -t ed25519 -C "deploiement-github-grimoire" -f ./cle_ovh -N ""
> ```
> Ça produit `cle_ovh` (privée) et `cle_ovh.pub` (publique).
>
> **2. Installer la clé publique sur OVH**
> Espace client OVH → *Hébergements* → le domaine → onglet **FTP - SSH**.
> Vérifie que **SSH est activé** pour l'utilisateur. Puis connecte-toi en SFTP et crée
> `~/.ssh/authorized_keys` avec le contenu de `cle_ovh.pub` dedans.
> Droits : `chmod 700 ~/.ssh` et `chmod 600 ~/.ssh/authorized_keys`.
>
> **3. Renseigner les secrets GitHub**
> Dépôt `Grimoire-du-Coeur/site` → `Settings` → `Secrets and variables` → `Actions`.
>
> D'abord crée l'environnement `production` dans `Settings → Environments`.
> Puis, onglet **Secrets**, bouton *New repository secret* :
>
> | Nom du secret | Ce qu'on y met |
> |---|---|
> | `OVH_HOTE` | `ssh.clusterXXX.hosting.ovh.net` (visible dans *FTP - SSH*) |
> | `OVH_UTILISATEUR` | ton identifiant FTP, genre `grimoirXXX` |
> | `OVH_CHEMIN_DISTANT` | en principe `/home/<utilisateur>/www` |
> | `OVH_CLE_PRIVEE` | **tout** le contenu de `cle_ovh`, lignes `BEGIN`/`END` comprises |
> | `OVH_EMPREINTE_HOTE` | *(optionnel)* la sortie de `ssh-keyscan -H <hôte>` |
>
> **4. Me dire que c'est bon.**
> Je lance *Actions → Deploiement OVH → Run workflow* avec **essai à blanc** coché :
> ça affiche ce qui serait transféré et supprimé, sans rien toucher sur le serveur.
>
> **Si l'offre OVH est une Perso sans SSH** : dis-le-moi, le workflow sait aussi faire du
> FTPS. Dans ce cas, au lieu de `OVH_CLE_PRIVEE`, tu crées `OVH_MOT_DE_PASSE`, et tu
> ajoutes une *variable* (onglet Variables, pas Secrets) `METHODE_DEPLOIEMENT` = `ftps`.
> Régénère un mot de passe FTP dédié plutôt que de réutiliser celui de tous les jours.

---

## Checklist de ton côté, une fois chene parti

- [ ] Les 3 dépôts apparaissent dans <https://github.com/orgs/Grimoire-du-Coeur/repositories>
- [ ] Mettre à jour les liens du README de l'orga (ils pointent encore sur les comptes
      perso — ça marche grâce aux redirections GitHub, mais autant être propre)
- [ ] Mettre à jour `www/llms.txt` et `www/data.js`, qui citent
      `github.com/chenetulipe/P2-FR-IS-PSP` (33 fois) et `JackBros-FR-VB` (7 fois)
- [ ] Lancer l'essai à blanc du déploiement
- [ ] Premier déploiement réel, puis vérifier <https://personalegrimoireducoeur.fr/>
