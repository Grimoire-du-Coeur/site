# Ce qu'il te reste à faire (v15)

Tout le reste est automatique. Ce fichier dit, simplement, les trois choses qui demandent ta main.

---

## 1. Vérifier la PR avant de la merger (10 minutes)

1. Double-clique sur `C:\Users\guyon\Documents\PLGDC\lancer-site.bat`.
2. Ouvre ces pages dans ton navigateur et regarde si ça te plaît :

| Page | Ce qu'il faut regarder |
| --- | --- |
| http://localhost:8000/chronologie/ | La frise, comme ton Canva. Glisse pour te déplacer, molette ou deux doigts pour zoomer, clique sur un logo. Teste le bouton « Ce qui existe en français ». |
| http://localhost:8000/jeux/persona-5-royal-fr/ | À droite : le tableau « Prix du jour » (Steam, PlayStation, Xbox, Switch) et le moins cher en vert. En bas du texte : « Quelle version choisir ? ». |
| http://localhost:8000/ | Le filtre « Je joue sur… » au-dessus du catalogue, la recherche (essaie « persna 5 » ou « p4g »), et sélectionne le titre d'une carte pour vérifier qu'on peut le copier. |
| http://localhost:8000/patcher/ | Le patcher accepte maintenant tous les jeux et les formats .bps, .ups, .ppf, .aps. |
| http://localhost:8000/faq.html | 75 questions au lieu de 96. |

3. Si tout va bien : sur GitHub, ouvre la pull request v15 et clique sur **Merge pull request**. Le site se met en ligne tout seul quelques minutes après.

---

## 2. Rapport Search Console tous les 15 jours (facultatif, 15 minutes, une seule fois)

**À quoi ça sert :** le 1er et le 15 de chaque mois, une issue GitHub apparaît avec les recherches Google qui amènent des visiteurs, ce qui monte, ce qui baisse, et 5 choses à corriger.

**Pourquoi il faut une clé :** Google ne donne ces chiffres qu'à quelqu'un qui a le droit. On crée donc un « compte robot » Google qui a seulement le droit de **lire** les statistiques. Il ne peut rien modifier.

**Les étapes, en clair :**

1. **Créer le robot Google.** Va sur https://console.cloud.google.com/ (ton compte Google habituel). En haut : « Sélectionner un projet » → « Nouveau projet » → nom `grimoire` → Créer.
2. **Lui ouvrir la Search Console.** Menu ☰ → « API et services » → « Bibliothèque » → cherche « Google Search Console API » → Activer.
3. **Créer sa clé.** Menu ☰ → « IAM et administration » → « Comptes de service » → « Créer un compte de service » → nom `rapport` → Créer et continuer → OK. Clique sur le compte créé → onglet « Clés » → « Ajouter une clé » → « Créer une clé » → JSON → Créer. Un fichier `.json` se télécharge : **c'est la clé, ne l'envoie à personne.** Note l'adresse e-mail du compte (elle finit par `.iam.gserviceaccount.com`).
4. **Donner au robot le droit de lire.** Va sur https://search.google.com/search-console/ → propriété `https://personalegrimoireducoeur.fr/` → Paramètres → « Utilisateurs et autorisations » → « Ajouter un utilisateur » → colle l'adresse e-mail du robot → autorisation « Restreint » → Ajouter.
5. **Donner la clé à GitHub.** Sur https://github.com/Grimoire-du-Coeur/site → Settings → « Secrets and variables » → Actions → « New repository secret ». Nom : `GSC_CLE_JSON`. Valeur : ouvre le fichier `.json` avec le Bloc-notes, Ctrl+A, Ctrl+C, colle. « Add secret ». Tu peux ensuite supprimer le fichier `.json`.
6. **Tester.** Onglet Actions → « Rapport Search Console » → « Run workflow ». Une minute après, une issue apparaît dans l'onglet Issues.

Je peux faire les étapes 1 à 4 avec toi dans le navigateur intégré. L'étape 5 (coller la clé), c'est toi qui la fais : je ne recopie jamais une clé secrète.

---

## 3. Formulaire « Signaler un bug » (facultatif, 30 à 45 minutes)

**À quoi ça sert :** un visiteur sans compte GitHub remplit un formulaire (jeu, version, captures d'écran) et ça crée un ticket dans le bon dépôt.

**Ce qu'il faut :** un petit programme chez Cloudflare (gratuit), un compte GitHub robot qui crée les tickets, et une protection anti-spam Cloudflare. Tant que ce n'est pas fait, la page existe mais n'est reliée nulle part et Google ne la voit pas.

Les étapes détaillées sont dans `worker/signaler/README.md`. En résumé :

1. Créer un compte GitHub robot (ex. `grimoire-robot`) et l'inviter dans l'organisation.
2. Créer un dépôt public `signalements` (pour les captures d'écran).
3. Avec le compte robot, créer un jeton (« fine-grained token ») qui peut écrire des issues.
4. Dans Cloudflare : créer un widget Turnstile (anti-spam), puis publier le programme avec `npx wrangler deploy` dans `worker/signaler`.
5. Remplacer deux valeurs dans `www/signaler/` (la clé Turnstile et l'adresse du programme).

Si ça te paraît trop lourd, on peut le laisser de côté : le site marche très bien sans.

---

## Ce qui tourne tout seul, sans rien faire

- **Prix des jeux** : chaque matin, un robot relève les prix sur Steam, PlayStation, Xbox et Nintendo et met à jour les fiches.
- **Liens morts** : chaque lundi, un robot teste tous les liens vers d'autres sites. S'il en trouve un cassé, il ouvre une issue « Liens externes morts ».
- **Mise en ligne** : à chaque merge, le site se met en ligne. Un envoi raté ne casse plus le site et il est relancé tout seul.
