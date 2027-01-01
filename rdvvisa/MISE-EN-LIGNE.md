# Mettre RdvVisa en ligne sur Vercel

Le disque de Vercel ne garde pas les fichiers : en ligne, les données vont dans une base Turso gratuite.
Faites les étapes dans l'ordre. Ne copiez jamais les clés dans une conversation.

## 1. Installer la nouvelle version sur votre PC

1. Fermez la fenêtre noire de RdvVisa.
2. Extrayez `RdvVisa.zip` au même endroit que l'ancien et acceptez de **remplacer les fichiers**.
   Votre dossier `data` n'est pas dans le ZIP : vos données restent.

## 2. Sauvegarder vos données (si vous en avez déjà saisi)

1. Lancez **LANCER.bat**. Cette fois, il réinstalle tout : quelques minutes.
2. Dans **Réglages**, cliquez sur **Télécharger une sauvegarde**. Gardez le fichier `.rdvvisa`.

## 3. Ajouter la base de données

1. Dans Vercel, ouvrez le projet, puis **Storage** et **Create Database**.
2. Choisissez **Turso**, le plan gratuit, et la région **Ireland** si elle est proposée : le site tourne là-bas.
3. Connectez la base au projet. Vercel ajoute seul `TURSO_DATABASE_URL` et `TURSO_AUTH_TOKEN`.

## 4. Ajouter les clés secrètes

1. Double-cliquez sur **PREPARER-VERCEL.bat**. Le fichier `reglages-vercel.env` s'ouvre, avec trois lignes.
2. Dans Vercel, ouvrez **Settings** puis **Environment Variables**.
3. Copiez les trois lignes et collez-les dans le premier champ **Key** : Vercel les répartit seul. Enregistrez.

Gardez ce fichier. Il n'est pas envoyé sur GitHub. Si `APP_SECRET` change, il faut reconnecter la boîte centrale.

## 5. Envoyer le code

Envoyez le code sur GitHub depuis Cursor, comme la première fois. Vercel crée les tables et publie le site.

Si le site affiche « Il reste un réglage à faire », il indique les variables manquantes. Ajoutez-les, puis
**Deployments**, menu du dernier déploiement, **Redeploy**.

## 6. Premier accès

1. Ouvrez votre site. Le **code d'installation** est la valeur de `SETUP_CODE` dans `reglages-vercel.env`.
2. Avec une sauvegarde : ouvrez « J'ai déjà des données à reprendre » et choisissez le fichier `.rdvvisa`.
   Vous gardez le même email et le même mot de passe. Les agences d'exemple ne sont pas reprises.
   Sans sauvegarde : créez votre compte.
3. Dans **Réglages**, connectez la boîte centrale, même si elle l'était déjà sur le PC.

Ensuite, travaillez seulement en ligne : la version du PC garde sa propre base, séparée.

## Lecture des emails

- Tant que quelqu'un, vous ou une agence, a le site ouvert : toutes les 2 minutes environ.
- Site fermé partout : une fois par jour, entre 7 h et 8 h (heure de Tunis). C'est la limite du plan gratuit de Vercel.
- **Réglages > Lire maintenant** à tout moment.

Aucun email n'est perdu : la lecture reprend où elle s'était arrêtée.

Avec un plan Vercel Pro, changez `"0 6 * * *"` en `"*/2 * * * *"` dans `vercel.json` pour lire toutes les 2 minutes, même site fermé.
C'est nécessaire pour être prévenu à temps d'un rendez-vous à payer en 2 heures quand personne n'a le site ouvert.
Sur le plan gratuit, cette modification ferait échouer la publication.
