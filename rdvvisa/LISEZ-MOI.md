# RdvVisa

Suivi des rendez-vous TLScontact pour un administrateur et ses agences.

## Lancer sur Windows

1. Installez [Node.js](https://nodejs.org) (version LTS) s'il n'est pas déjà sur le PC.
2. Extrayez tout le fichier ZIP dans un dossier, par exemple `Bureau\rdvvisa`.
3. Double-cliquez sur **LANCER.bat**. La première fois dure quelques minutes et demande internet.
4. Le navigateur ouvre http://localhost:3100. Créez votre compte administrateur.

Gardez la fenêtre noire ouverte pendant l'utilisation. Les emails sont lus seulement quand RdvVisa tourne.

Avec les données d'exemple, vous pouvez voir l'espace d'une agence : `tunis@exemple.test`, mot de passe `demo-rdvvisa`.
Supprimez-les dans **Réglages** avant de travailler avec de vrais clients.

## Vous aviez déjà utilisé Convoka

RdvVisa est le nouveau nom de Convoka. Pour garder vos données :

1. Fermez la fenêtre noire de Convoka.
2. Extrayez `RdvVisa.zip` au même endroit que `Convoka.zip`, puis lancez **LANCER.bat** : les données sont copiées.
3. Reconnectez-vous avec le même email et le même mot de passe. Les agences d'exemple déjà créées gardent `demo-convoka`.

Si les dossiers sont ailleurs, copiez vous-même le dossier `data` de `convoka` dans `rdvvisa` avant le premier lancement.
L'ancien dossier n'est pas modifié. Supprimez-le seulement après avoir vérifié vos données.

## Mettre en place vos données

1. **Agences** : créez chaque agence. Son mot de passe provisoire s'affiche une seule fois.
   Une agence peut aussi s'inscrire depuis le site : sa demande attend dans **Agences**, sans aucun accès, jusqu'à votre validation.
   Vos propres clients vont dans « Mes clients directs ».
2. **Boîtes email** : collez les adresses de chaque agence, une par ligne.
3. **Clients** : « Importer une liste », une ligne par client :
   `Nom complet ; Référence ; Téléphone ; Boîte email ; Date d'inscription`
4. **Réglages > Boîte centrale** : connectez la boîte unique qui reçoit les transferts.
   Dans chacune des autres boîtes, créez un transfert automatique des emails TLScontact vers elle.

## Comment un email devient un rendez-vous

1. La boîte d'origine est lue dans les en-têtes ; elle donne l'agence.
2. RdvVisa cherche la date, l'heure, le centre et la référence.
3. Le client est reconnu par sa référence, sinon par son nom complet.
4. Au moindre doute, l'email va dans **À vérifier** et rien n'est enregistré sans vous.

Le format réel des emails TLScontact n'a pas encore été vérifié. Les règles sont dans
`src/server/modules/mail/parser.ts` et se testent dans `tests/parser.test.ts`.

## Payer un rendez-vous à temps

Un rendez-vous reçu par email s'affiche en haut du tableau de bord avec le temps qui reste pour le payer chez TLScontact.
Le délai part de l'heure de réception de l'email : 2 heures, à changer dans **Réglages > Paiement des rendez-vous**.
Après le délai, RdvVisa n'annule rien : il demande de vérifier sur TLScontact. Un email à vérifier a le même compte à rebours.

**Réglages > Notifications** : à activer une fois sur chaque téléphone et ordinateur. Aucune clé à créer, RdvVisa s'en occupe.
Sur iPhone, il faut d'abord ajouter le site à l'écran d'accueil.

**Alarme** : chaque page ouverte sonne jusqu'à « J'ai vu », à l'arrivée du rendez-vous, puis 30 minutes avant la fin et après le délai.
Site fermé, le navigateur ne permet pas un son continu : la notification est rejouée pendant environ 35 secondes, puis renvoyée toutes
les 5 minutes, six fois au plus. « J'ai vu » d'une agence arrête aussi l'alarme de l'administrateur, mais pas l'inverse.
L'alerte part quand RdvVisa lit l'email : voir « Lecture des emails » dans **MISE-EN-LIGNE.md**.

## Accès des agences

En local, RdvVisa est visible seulement depuis ce PC. `npm run start:reseau` l'ouvre aux appareils du même
réseau local, sans chiffrement : à réserver à un réseau de confiance. Pour des agences à distance, suivez
**MISE-EN-LIGNE.md** : le site fonctionne sur Vercel avec une base Turso.

## Données

En local, tout est dans le dossier `data` : la base `rdvvisa.db` et la clé `secret.key`, qui déchiffre le mot de passe de la
boîte centrale. **Réglages > Télécharger une sauvegarde** crée un fichier `.rdvvisa` avec toutes les
données, à reprendre sur la page d'installation d'un autre RdvVisa vide. Il ne contient pas la connexion à la boîte
centrale : reconnectez-la. Ne partagez jamais ce fichier ni ce dossier.

La version locale et la version en ligne sont deux bases séparées : après la mise en ligne, travaillez seulement en ligne.

## Code

Next.js (App Router), TypeScript, SQLite (fichier local ou Turso en ligne) avec Drizzle, Tailwind CSS.

```
src/app/(acces)          connexion, installation, premier mot de passe
src/app/(app)            pages de l'application
src/components/ui        boutons, champs, fenêtres, tableaux
src/components/forms     formulaires métier
src/i18n                 langues : textes en anglais (en.ts) et en arabe (ar.ts), écrits à partir du français
src/lib                  dates, montants, textes, libellés
src/server/db            schéma et connexion
src/server/auth          mots de passe, sessions, droits
src/server/modules       un dossier par domaine : service.ts (règles), actions.ts (formulaires)
public/sw.js             reçoit les notifications, même site fermé
tests                    règles métier, cloisonnement, lecture des emails
```

Règle centrale : toute requête sur des données d'agence passe par `scopeTo(viewer, …)` (`src/server/auth/viewer.ts`).

| Commande | Rôle |
| --- | --- |
| `npm run dev` | développement, rechargement automatique |
| `npm test` | tests |
| `npm run lint`, `npm run typecheck` | contrôles |
| `npm run db:generate` | créer une migration après un changement de `schema.ts` |

Après une modification du code, lancez `npm run build` avant `LANCER.bat`.
Dans une transaction, utilisez seulement `tx` : un appel à `getDb()` y resterait bloqué en local.

## Page d'accueil publique

`/` est la page publique (`src/app/(vitrine)`), `/tableau-de-bord` l'espace connecté. Textes : `src/components/vitrine/content.ts`.
WhatsApp et email : `CONTACT` dans `src/lib/constants.ts`. La carte vient des données libres Natural Earth.
