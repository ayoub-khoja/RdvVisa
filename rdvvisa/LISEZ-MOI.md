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
   Pour vos propres clients, créez une agence à votre nom, avec une autre adresse email que celle de l'administrateur.
2. **Clients**, dans l'espace de l'agence ou le vôtre : « Importer une liste », une ligne par client :
   `Nom complet ; Référence ; Téléphone ; Boîte email ; Date d'inscription`
3. **Boîtes email > Connecter une boîte**, dans l'espace de l'agence : une fois par boîte déjà utilisée sur TLScontact (étapes dans **MISE-EN-LIGNE.md**).
   Pour un nouveau client, créez plutôt son adresse RdvVisa dans sa fiche.

## Les étapes d'un client

1. **Client ajouté** : il reçoit son adresse RdvVisa.
2. **Compte France-Visas** : l'agence le crée avec cette adresse. L'email de vérification arrive dans la fiche.
3. **Compte TLScontact** : même chose.
4. **En attente de RDV** : l'alarme sonne quand TLScontact donne un rendez-vous à payer.

Dans la fiche, **Compte vérifié** passe à l'étape suivante. Un client importé avec une référence ou une date d'inscription commence à l'étape 4.
L'étape sert seulement au suivi : un rendez-vous reçu sonne toujours, quelle que soit l'étape.
Un email France-Visas n'est jamais une alarme. Son vrai texte n'a pas encore été vu : il est reconnu par son expéditeur (`.gouv.fr`).

Dans la liste, l'œil ouvre la fiche, le crayon la modifie et la poubelle supprime le client après confirmation, avec ses rendez-vous, son adresse et ses emails.

## Le passeport d'un client

Dans **Ajouter un client** ou dans sa fiche, l'agence prend la page du passeport en photo. RdvVisa lit les deux lignes de codes du bas,
remplit les cases et contrôle le numéro et les dates. Le nom n'a pas de chiffre de contrôle : l'agence le compare, puis coche la case.
Chaque information a ensuite son bouton pour la copier dans France-Visas et TLScontact.

- La lecture se fait dans le navigateur (`src/lib/passport-reader.ts`, `src/lib/mrz.ts`) : la photo ne part vers aucun service extérieur.
- La photo et les informations sont chiffrées dans la base, avec `APP_SECRET` en ligne. Si cette clé change, il faut ajouter les passeports de nouveau.
- Seuls l'agence du client et l'administrateur les voient, après connexion. Elles sont effacées avec le client et ne sont pas dans la sauvegarde.
- Un nouveau passeport n'efface pas l'ancien.

## Comment un email devient un rendez-vous

1. La boîte ou l'adresse qui a reçu l'email donne l'agence.
2. RdvVisa cherche la date, l'heure, le centre et la référence.
3. Le client est reconnu par sa référence, sinon par son nom complet.
4. Au moindre doute, l'email va dans **À vérifier** et rien n'est enregistré sans vous.

L'email qui attribue un rendez-vous de la liste d'attente n'a pas encore été vu en vrai. Les règles sont dans
`src/server/modules/mail/parser.ts` et se testent dans `tests/parser.test.ts`.

## Payer un rendez-vous à temps

Un rendez-vous reçu par email s'affiche en haut du tableau de bord avec le temps qui reste pour le payer chez TLScontact.
Le délai part de l'heure de réception de l'email : 2 heures, à changer dans **Réglages > Paiement des rendez-vous**.
Après le délai, RdvVisa n'annule rien : il demande de vérifier sur TLScontact. Un email à vérifier a le même compte à rebours.

**Réglages > Notifications** : à activer une fois sur chaque téléphone et ordinateur. Aucune clé à créer, RdvVisa s'en occupe.
Sur iPhone, il faut d'abord ajouter le site à l'écran d'accueil.

**Alarme** : chaque page ouverte sonne jusqu'à « J'ai vu », à l'arrivée du rendez-vous, puis 30 minutes avant la fin et après le délai.
Site fermé, le navigateur ne permet pas un son continu : la notification est rejouée pendant environ 35 secondes, puis renvoyée toutes
les 5 minutes, six fois au plus.
Seule l'agence du client est prévenue. L'administrateur reçoit seulement les nouveaux tickets et les demandes de compte.

**Lien d'activation ou code** : rien n'est à payer. Une carte s'affiche avec le lien ou le code, et trois gouttes d'eau sonnent une seule fois.
Site fermé, l'appareil joue son propre son de notification. Au moindre doute, RdvVisa garde l'alarme.
Deux sons ne se superposent jamais : pendant une alarme, la carte s'affiche sans les gouttes.

**Clients sans agence** : personne ne reçoit leurs alertes. La page **Clients** propose de les confier à une agence, avec leurs rendez-vous et leurs boîtes.
L'alerte part quand RdvVisa lit l'email : voir « Lecture des emails » dans **MISE-EN-LIGNE.md**.

## Accès des agences

En local, RdvVisa est visible seulement depuis ce PC. `npm run start:reseau` l'ouvre aux appareils du même
réseau local, sans chiffrement : à réserver à un réseau de confiance. Pour des agences à distance, suivez
**MISE-EN-LIGNE.md** : le site fonctionne sur Vercel avec une base Turso.

## Abonnement des agences

Le tarif est le même pour toutes : 100 DT par mois, ou un an avec 200 DT de remise. Il se change dans **Abonnements > Modifier les tarifs**.
Une agence peut aussi avoir un accès gratuit (sa fiche, **Modifier**). Elle choisit elle-même le mois ou l'année dans sa page **Abonnement**.
Au début du mois, **Créer les abonnements du mois** ajoute ce qui manque ; une année déjà commencée n'est pas comptée deux fois.
Le paiement se fait hors du site : l'administrateur l'enregistre dans l'échéance. Son montant s'y corrige avec **Modifier le montant**.

## Données

En local, tout est dans le dossier `data` : la base `rdvvisa.db` et la clé `secret.key`, qui déchiffre les mots de passe des
boîtes email. **Réglages > Télécharger une sauvegarde** crée un fichier `.rdvvisa` avec toutes les
données, à reprendre sur la page d'installation d'un autre RdvVisa vide. Il ne contient pas les mots de passe des
boîtes : reconnectez-les. Ne partagez jamais ce fichier ni ce dossier.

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
