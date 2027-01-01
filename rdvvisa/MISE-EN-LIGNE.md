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

Gardez ce fichier. Il n'est pas envoyé sur GitHub. Si `APP_SECRET` change, il faut reconnecter les boîtes email.

## 5. Envoyer le code

Envoyez le code sur GitHub depuis Cursor, comme la première fois. Vercel crée les tables et publie le site.

Si le site affiche « Il reste un réglage à faire », il indique les variables manquantes. Ajoutez-les, puis
**Deployments**, menu du dernier déploiement, **Redeploy**.

## 6. Premier accès

1. Ouvrez votre site. Le **code d'installation** est la valeur de `SETUP_CODE` dans `reglages-vercel.env`.
2. Avec une sauvegarde : ouvrez « J'ai déjà des données à reprendre » et choisissez le fichier `.rdvvisa`.
   Vous gardez le même email et le même mot de passe. Les agences d'exemple ne sont pas reprises.
   Sans sauvegarde : créez votre compte.
3. Dans **Boîtes email**, connectez vos boîtes, même si elles l'étaient déjà sur le PC.

Ensuite, travaillez seulement en ligne : la version du PC garde sa propre base, séparée.

## Lecture des emails

- Automatique : toutes les 2 minutes environ, même si personne n'a le site ouvert.
- **Boîtes email > Lire maintenant** à tout moment.

Aucun email n'est perdu : la lecture reprend où elle s'était arrêtée.

Cette fréquence demande un plan **Vercel Pro**. Le plan gratuit accepte une seule lecture programmée par jour et refuserait la
publication : il faudrait remettre `"0 6 * * *"` dans `vercel.json`, et un rendez-vous à payer en 2 heures pourrait être signalé trop tard.

## Connecter les boîtes Gmail actuelles

RdvVisa lit directement chaque boîte, sans transfert et sans rien y modifier. Commencez par une seule.

1. Connectez-vous au compte Google de la boîte et activez la **validation en deux étapes**.
2. Ouvrez **myaccount.google.com/apppasswords** et créez un mot de passe d'application nommé `RdvVisa`.
3. Dans RdvVisa, **Boîtes email**, **Connecter** : collez les 16 lettres. Elles sont enregistrées chiffrées.

Chaque agence peut faire la même chose dans son espace, avec ses propres boîtes : elle ne donne aucun mot de passe à l'administrateur.

Changer le mot de passe du compte Google annule celui de l'application. RdvVisa prévient quand une boîte ne répond plus :
**Reconnecter** avec un nouveau mot de passe d'application, et la lecture reprend où elle s'était arrêtée.
Outlook et Hotmail n'acceptent plus cette connexion : transférez leurs emails vers l'adresse RdvVisa du client.

## Une adresse email par client (Resend)

Chaque client peut avoir une adresse comme `mohamed.k7x4qp2m@mail.rdvvisa.app`. Resend reçoit ses emails et prévient le site aussitôt.

1. Sur **resend.com**, créez un compte gratuit. Dans **Domains**, **Add Domain** : `mail.rdvvisa.app`, région **Ireland**.
2. Ouvrez ce domaine et activez **Receiving**. Resend affiche les lignes DNS à ajouter, dont une de type **MX**.
3. Dans Vercel, équipe Pro : **Domains**, `rdvvisa.app`, **DNS Records**. Ajoutez chaque ligne de Resend, avec le même type, la même valeur et la même
   priorité. Le nom s'écrit sans `.rdvvisa.app` : `mail` et non `mail.rdvvisa.app`. Ne modifiez aucune ligne existante.
4. Dans Resend, cliquez sur **Verify DNS Records** et attendez **Verified**.
5. Dans Resend, **API Keys**, **Create API Key** avec **Full access** : une clé d'envoi seul ne peut pas lire les emails reçus.
   Collez-la directement dans Vercel, **Environment Variables**, sous le nom `RESEND_API_KEY`.
6. Dans Resend, **Webhooks**, **Add Webhook** : adresse `https://www.rdvvisa.app/api/emails/reception`, événement **email.received**.
   Copiez son **Signing Secret** (`whsec_…`) dans Vercel sous le nom `RESEND_WEBHOOK_SECRET`.
7. Dans Vercel, **Deployments**, dernier déploiement, **Redeploy**. Puis dans RdvVisa, **Réglages > Vérifier la réception**.

Le plan gratuit accepte 100 emails par jour et 3 000 par mois, emails reçus compris. Resend ne garde un email que 30 jours, RdvVisa le garde.
Si le site est en panne, Resend réessaie pendant plus d'une journée, et le site reprend aussi seul les emails des 3 derniers jours.
