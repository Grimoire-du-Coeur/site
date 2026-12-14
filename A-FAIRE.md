# Ce qu'il te reste à faire (v15)

Tout le reste est automatique. Ce fichier dit, simplement, ce qui demande ta main.

---

## 1. Vérifier la PR avant de la merger (10 minutes)

1. Double-clique sur `C:\Users\guyon\Documents\PLGDC\lancer-site.bat`.
2. Ouvre ces pages dans ton navigateur et regarde si ça te plaît :

| Page | Ce qu'il faut regarder |
| --- | --- |
| http://localhost:8000/jeux/persona-5-royal-fr/ | À droite : le tableau « Prix du jour » (Steam, PlayStation, Xbox, Switch) et le moins cher en vert. En bas du texte : « Quelle version choisir ? ». |
| http://localhost:8000/ | Le filtre « Je joue sur… » au-dessus du catalogue, la recherche (essaie « persna 5 » ou « p4g »), et sélectionne le titre d'une carte pour vérifier qu'on peut le copier. |
| http://localhost:8000/patcher/ | Le patcher accepte maintenant tous les jeux et les formats .bps, .ups, .ppf, .aps. |
| http://localhost:8000/faq.html | 75 questions au lieu de 96. |

3. Si tout va bien : sur GitHub, ouvre la pull request v15 et clique sur **Merge pull request**. Le site se met en ligne tout seul quelques minutes après.

---

## 2. Vérifier la tâche planifiée OVH (une fois, après le merge)

À présent, un appel HTTP anonyme à `sync_discord_icon.php` reçoit `403`. Ouvre une fois le rapport d'exécution de la tâche planifiée OVH. S'il affiche « Accès refusé », suis le mode 2 du [README](README.md#icône-discord--sync_discord_iconphp-et-son-jeton). En attendant, la seule conséquence est que l'icône Discord ne se rafraîchit plus ; rien ne casse.

---

## Plus tard

Le formulaire « Signaler un bug » et le rapport Search Console sont mis de côté : voir l'issue #25. Leur code est gardé sur la branche `idees/signaler-et-search-console`.

---

## Ce qui tourne tout seul, sans rien faire

- **Prix des jeux** : quatre fois par jour (vers 2 h, 7 h, 13 h et 19 h 30, heure de Paris), un robot relève les prix sur Steam, PlayStation, Xbox et Nintendo et les enregistre dans `www/prix.json`. Si un prix a changé, il remet le site en ligne ; sinon il ne fait rien. Le passage de 19 h 30 suit le changement des promos Steam (10 h heure du Pacifique). Le robot vérifie aussi que chaque lien de boutique mène au bon jeu : s'il voit « le lien mène à … » ou « aucun prix lu » dans son journal, le lien du catalogue est à corriger. La page `/promos/` liste les jeux en réduction. Pour forcer un relevé : onglet Actions → « Prix des jeux » → Run workflow.
- **Liens morts** : chaque lundi, un robot teste tous les liens vers d'autres sites. S'il en trouve un cassé, il ouvre une issue « Liens externes morts ».
- **Mise en ligne** : à chaque merge, le site se met en ligne. Un envoi raté ne casse plus le site et il est relancé tout seul.
