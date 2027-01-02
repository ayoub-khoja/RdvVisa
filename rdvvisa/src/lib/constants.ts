export const APP_NAME = "RdvVisa";
export const SITE_URL = "https://www.rdvvisa.app";
/** Sous-domaine des adresses données aux clients. Ses emails arrivent par Resend. */
export const CLIENT_MAIL_DOMAIN = "mail.rdvvisa.app";

/** Coordonnées affichées sur la page d'accueil publique. */
export const CONTACT = { phone: "+216 99 957 980", whatsapp: "21699957980", email: "ramez.it.solutions@gmail.com" } as const;

/** Délai annoncé par le consulat pour l'attribution après inscription (déc. 2026). */
export const WAITLIST_DAYS = 60;
export const WAITLIST_ALERT_DAYS = 10;
export const PAGE_SIZE = 25;

export const CLIENT_STATUS = {
  waiting: { label: "En attente", tone: "neutral" },
  to_confirm: { label: "RDV à confirmer", tone: "warning" },
  confirmed: { label: "RDV confirmé", tone: "success" },
  done: { label: "RDV passé", tone: "info" },
  closed: { label: "Dossier fermé", tone: "muted" },
} as const;

/** Où en est un client sans rendez-vous. Affichée à la place de « En attente ». */
export const CLIENT_STEP = {
  france_visas: { label: "France-Visas à créer", tone: "warning" },
  tls: { label: "TLScontact à créer", tone: "info" },
  ready: { label: "En attente de RDV", tone: "neutral" },
} as const;

/** Sites où l'agence ouvre les deux comptes d'un client. */
export const ACCOUNT_SITES = {
  france_visas: { name: "France-Visas", url: "https://france-visas.gouv.fr/" },
  tls: { name: "TLScontact", url: "https://visas-fr.tlscontact.com/" },
} as const;

export const APPOINTMENT_STATUS = {
  to_confirm: { label: "À confirmer", tone: "warning" },
  confirmed: { label: "Confirmé", tone: "success" },
  done: { label: "Effectué", tone: "info" },
  missed: { label: "Manqué", tone: "danger" },
  cancelled: { label: "Annulé", tone: "muted" },
  replaced: { label: "Remplacé", tone: "muted" },
} as const;

export const CHARGE_STATUS = {
  paid: { label: "Payé", tone: "success" },
  partial: { label: "Payé en partie", tone: "info" },
  due: { label: "À payer", tone: "warning" },
  late: { label: "En retard", tone: "danger" },
  cancelled: { label: "Annulé", tone: "muted" },
} as const;

export const TICKET_STATUS = {
  open: { label: "Ouvert", tone: "warning" },
  in_progress: { label: "En cours", tone: "info" },
  closed: { label: "Résolu", tone: "muted" },
} as const;

export const TICKET_PRIORITY = {
  normal: { label: "Normale", tone: "neutral" },
  urgent: { label: "Urgente", tone: "danger" },
} as const;

export const EMAIL_STATUS = {
  review: { label: "À vérifier", tone: "warning" },
  processed: { label: "Traité", tone: "success" },
  info: { label: "Information", tone: "info" },
  ignored: { label: "Ignoré", tone: "muted" },
} as const;

export const PAYMENT_METHOD = {
  cash: "Espèces",
  transfer: "Virement",
  card: "Carte",
  check: "Chèque",
  other: "Autre",
} as const;

/** Offres d'abonnement des agences. */
export const PLAN = { month: "Par mois", year: "Par an" } as const;
/** Tarif de départ, en millimes. L'administrateur le change dans la page Abonnements. */
export const DEFAULT_PRICES = { monthly: 100_000, yearlyDiscount: 200_000 } as const;

export const REVIEW_REASON = {
  no_date: "Aucune date de rendez-vous trouvée",
  ambiguous_date: "Plusieurs dates possibles",
  unknown_client: "Client non reconnu",
  several_clients: "Plusieurs clients possibles",
  unknown_mailbox: "Boîte de réception inconnue",
  cancellation: "L'email semble annoncer une annulation",
  older_email: "Un rendez-vous plus récent existe déjà",
  sender: "L'expéditeur n'est pas TLScontact",
} as const;

export type ClientStatus = keyof typeof CLIENT_STATUS;
export type ClientStep = keyof typeof CLIENT_STEP;
export type AccountSite = keyof typeof ACCOUNT_SITES;
export type AppointmentStatus = keyof typeof APPOINTMENT_STATUS;
export type ChargeStatus = keyof typeof CHARGE_STATUS;
export type TicketStatus = keyof typeof TICKET_STATUS;
export type TicketPriority = keyof typeof TICKET_PRIORITY;
export type EmailStatus = keyof typeof EMAIL_STATUS;
export type Plan = keyof typeof PLAN;
export type PaymentMethod = keyof typeof PAYMENT_METHOD;
export type ReviewReason = keyof typeof REVIEW_REASON;
export type Tone = "neutral" | "warning" | "success" | "info" | "danger" | "muted";

/** Statut affiché d'un client : son étape tant qu'il attend, puis son rendez-vous. */
export const clientBadge = ({ status, step }: { status: ClientStatus; step: ClientStep | null }) => (status === "waiting" ? CLIENT_STEP[step ?? "france_visas"] : CLIENT_STATUS[status]);

/** Clés typées d'un dictionnaire, au format attendu par Drizzle et Zod. */
export function keysOf<K extends string>(record: Record<K, unknown>) {
  return Object.keys(record) as [K, ...K[]];
}

/** Minutes laissées pour payer un rendez-vous attribué par TLScontact. Réglable par l'administrateur. */
export const PAYMENT_DELAY = { default: 120, min: 15, max: 1440 } as const;
/** Minutes restantes à partir desquelles un paiement devient très pressé. */
export const PAYMENT_ALERT_MINUTES = 30;

export const payDeadline = (assignedAt: Date, delayMinutes: number) => new Date(assignedAt.getTime() + delayMinutes * 60_000);
