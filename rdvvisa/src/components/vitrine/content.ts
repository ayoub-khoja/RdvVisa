/** Les 29 pays de l'espace Schengen (Commission européenne, janvier 2027). Chypre doit encore être admis. */
/** Même ordre que les drapeaux dans `public/vitrine/drapeaux.webp` (flag-icons, licence MIT : voir drapeaux-licence.txt). */
export const SCHENGEN = [
  "Allemagne", "Autriche", "Belgique", "Bulgarie", "Croatie", "Danemark", "Espagne", "Estonie", "Finlande", "France", "Grèce", "Hongrie",
  "Islande", "Italie", "Lettonie", "Liechtenstein", "Lituanie", "Luxembourg", "Malte", "Norvège", "Pays-Bas", "Pologne", "Portugal",
  "Roumanie", "Slovaquie", "Slovénie", "Suède", "Suisse", "Tchéquie",
] as const;

/** Code des visas, règlement (CE) 810/2009 : articles 9, 12 et 15. Relu en janvier 2027. */
export const DESTINATIONS = [
  { country: "France", alt: "La tour Eiffel au bout d'une rue de Paris" },
  { country: "Italie", alt: "Le Colisée à Rome" },
  { country: "Espagne", alt: "La place d'Espagne à Séville" },
  { country: "Allemagne", alt: "La porte de Brandebourg à Berlin" },
] as const;

export const TRAVELLER_STEPS = [
  { title: "Vous nous écrivez", text: "Sur WhatsApp, avec le pays et la période de votre voyage." },
  { title: "Nous suivons votre demande", text: "Votre dossier et vos emails de rendez-vous sont surveillés au même endroit." },
  { title: "Nous vous prévenons", text: "Dès qu'une date est attribuée, vous recevez le jour, l'heure et le centre." },
] as const;

export const AGENCY_FEATURES = [
  { title: "Les rendez-vous se remplissent seuls", text: "Les emails TLScontact sont lus et rattachés au bon client. Pour un autre centre, l'agence ajoute la date à la main." },
  { title: "Le doute est signalé", text: "Un email incomplet attend votre vérification. Rien n'est enregistré au hasard." },
  { title: "Abonnement et questions au même endroit", text: "Offre, reste à payer et tickets sont visibles à tout moment." },
  { title: "Chaque agence a son espace", text: "Elle voit seulement ses propres clients, sur ordinateur comme sur téléphone." },
] as const;

export const QUESTIONS = [
  { question: "RdvVisa est-il un site officiel ?", answer: "Non. RdvVisa est un service privé, sans lien avec l'Union européenne, les consulats, TLScontact ou un autre centre de visa." },
  { question: "Est-ce que vous garantissez un visa ou un rendez-vous ?", answer: "Non, et personne ne peut le faire. Les centres attribuent les rendez-vous et les consulats décident des visas. Nous suivons votre demande et nous vous prévenons." },
  { question: "Pour quels pays ?", answer: "Pour les 29 pays de l'espace Schengen. La demande se fait auprès du pays de destination principale de votre voyage." },
  { question: "Comment une agence obtient-elle un compte ?", answer: "Elle remplit le formulaire « Créer un compte agence ». Nous vérifions la demande, puis l'accès s'ouvre. Nous pouvons aussi créer le compte pour elle." },
] as const;
