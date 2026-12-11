# Rapport Search Console automatique

Le 1er et le 15 de chaque mois, GitHub crée une issue « Rapport Search Console du JJ/MM au JJ/MM » : clics, recherches en hausse ou en baisse, titres à revoir et 5 actions proposées. Pour que Google accepte de donner ces chiffres, il faut une clé. À faire une seule fois (environ 15 minutes).

## 1. Créer un projet Google Cloud

1. Aller sur https://console.cloud.google.com/ avec ton compte Google.
2. En haut, cliquer sur le sélecteur de projet, puis **Nouveau projet**. Nom : `grimoire-search-console`. Cliquer sur **Créer**.

## 2. Activer l'API Search Console

1. Menu **API et services > Bibliothèque**.
2. Chercher **Google Search Console API**, l'ouvrir, cliquer sur **Activer**.

## 3. Créer le compte de service et sa clé

1. Menu **IAM et administration > Comptes de service > Créer un compte de service**.
2. Nom : `rapport-gsc`. Cliquer sur **Créer et continuer**, ne rien ajouter d'autre, puis **OK**.
3. Cliquer sur le compte créé, onglet **Clés > Ajouter une clé > Créer une clé > JSON > Créer**.
4. Un fichier `.json` se télécharge : c'est la clé. Ne la partage avec personne et ne la mets pas dans le dépôt.
5. Noter l'adresse e-mail du compte de service (elle ressemble à `rapport-gsc@grimoire-search-console.iam.gserviceaccount.com`).

## 4. Donner l'accès en lecture dans la Search Console

1. Aller sur https://search.google.com/search-console/ et choisir la propriété `https://personalegrimoireducoeur.fr/` (la propriété « préfixe d'URL »).
2. **Paramètres > Utilisateurs et autorisations > Ajouter un utilisateur**.
3. Coller l'adresse e-mail du compte de service, autorisation **Restreint**, puis **Ajouter**.

## 5. Ajouter la clé dans GitHub

1. Sur le dépôt GitHub : **Settings > Secrets and variables > Actions > New repository secret**.
2. Nom : `GSC_CLE_JSON`.
3. Valeur : ouvrir le fichier `.json` avec le Bloc-notes, tout sélectionner, copier, coller. Cliquer sur **Add secret**.
4. Tu peux ensuite supprimer le fichier `.json` de ton ordinateur.

## 6. Tester

1. Onglet **Actions > Rapport Search Console > Run workflow**.
2. Au bout d'une minute, une issue « Rapport Search Console du ... » apparaît dans l'onglet **Issues**.

Si le secret manque, le job s'arrête avec un message qui explique quoi faire (voir le résumé de l'exécution). Si l'API répond « 403 », vérifier l'étape 4 (adresse e-mail exacte, bonne propriété).

Les données Google ont environ 3 jours de retard et il faut quelques jours d'historique pour que les comparaisons aient du sens. Pour voir à quoi ressemble un rapport sans clé : `python tools/rapport_search_console.py --demo`.
