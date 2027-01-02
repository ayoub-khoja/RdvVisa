import { sql } from "drizzle-orm";
import { index, integer, primaryKey, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import {
  APPOINTMENT_STATUS, CLIENT_STATUS, CLIENT_STEP, EMAIL_STATUS, PAYMENT_METHOD, PLAN, REVIEW_REASON, TICKET_PRIORITY, TICKET_STATUS,
  keysOf,
} from "@/lib/constants";

const id = () => integer("id").primaryKey({ autoIncrement: true });
const timestamp = (name: string) => integer(name, { mode: "timestamp_ms" });
const createdAt = () => timestamp("created_at").notNull().default(sql`(unixepoch() * 1000)`);

export const agencies = sqliteTable("agencies", {
  id: id(),
  name: text("name").notNull(),
  contactName: text("contact_name").notNull().default(""),
  phone: text("phone").notNull().default(""),
  city: text("city").notNull().default(""),
  /** Zéro : accès gratuit. Sinon l'agence paie le tarif commun (`planPrices`), quel que soit le montant écrit ici. */
  monthlyFee: integer("monthly_fee").notNull().default(0),
  active: integer("active", { mode: "boolean" }).notNull().default(true),
  /** L'agence interne regroupe les clients directs de l'administrateur. */
  isInternal: integer("is_internal", { mode: "boolean" }).notNull().default(false),
  isDemo: integer("is_demo", { mode: "boolean" }).notNull().default(false),
  createdAt: createdAt(),
});

/** Inscriptions envoyées depuis le site. Aucun compte n'existe avant la validation de l'administrateur. */
export const agencyRequests = sqliteTable("agency_requests", {
  id: id(),
  agencyName: text("agency_name").notNull(),
  contactName: text("contact_name").notNull(),
  phone: text("phone").notNull(),
  city: text("city").notNull(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  createdAt: createdAt(),
});

const agencyId = () =>
  integer("agency_id").notNull().references(() => agencies.id, { onDelete: "cascade" });

/** Logo d'agence, en base : en ligne, le serveur n'a pas de disque. À part, pour ne jamais le charger avec une liste. */
export const agencyLogos = sqliteTable("agency_logos", {
  agencyId: integer("agency_id").primaryKey().references(() => agencies.id, { onDelete: "cascade" }),
  type: text("type", { enum: ["image/png", "image/jpeg", "image/webp"] }).notNull(),
  /** Image en base64. */
  data: text("data").notNull(),
  updatedAt: timestamp("updated_at").notNull(),
});

export const users = sqliteTable("users", {
  id: id(),
  role: text("role", { enum: ["admin", "agency"] }).notNull(),
  agencyId: integer("agency_id").references(() => agencies.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  mustChangePassword: integer("must_change_password", { mode: "boolean" }).notNull().default(false),
  active: integer("active", { mode: "boolean" }).notNull().default(true),
  lastLoginAt: timestamp("last_login_at"),
  createdAt: createdAt(),
}, (t) => [index("users_agency_idx").on(t.agencyId)]);

export const sessions = sqliteTable("sessions", {
  /** Empreinte SHA-256 du jeton : le jeton lui-même n'est jamais stocké. */
  tokenHash: text("token_hash").primaryKey(),
  userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at").notNull(),
}, (t) => [index("sessions_user_idx").on(t.userId)]);

export const mailboxes = sqliteTable("mailboxes", {
  id: id(),
  agencyId: agencyId(),
  address: text("address").notNull().unique(),
  lastEmailAt: timestamp("last_email_at"),
  createdAt: createdAt(),
}, (t) => [index("mailboxes_agency_idx").on(t.agencyId)]);

export const clients = sqliteTable("clients", {
  id: id(),
  agencyId: agencyId(),
  mailboxId: integer("mailbox_id").references(() => mailboxes.id, { onDelete: "set null" }),
  fullName: text("full_name").notNull(),
  phone: text("phone").notNull().default(""),
  reference: text("reference").notNull().default(""),
  visaType: text("visa_type").notNull().default(""),
  /** Date d'inscription sur la liste d'attente TLScontact. */
  waitlistedOn: text("waitlisted_on"),
  notes: text("notes").notNull().default(""),
  status: text("status", { enum: keysOf(CLIENT_STATUS) }).notNull().default("waiting"),
  /** Nom, référence et téléphone sans accents, pour la recherche. */
  searchText: text("search_text").notNull(),
  createdAt: createdAt(),
}, (t) => [
  index("clients_agency_status_idx").on(t.agencyId, t.status),
  index("clients_status_waitlist_idx").on(t.status, t.waitlistedOn),
  index("clients_mailbox_idx").on(t.mailboxId),
]);

/** Adresse créée par RdvVisa pour un seul client. C'est une boîte comme une autre, dont le client est toujours connu. */
export const clientAddresses = sqliteTable("client_addresses", {
  mailboxId: integer("mailbox_id").primaryKey().references(() => mailboxes.id, { onDelete: "cascade" }),
  clientId: integer("client_id").notNull().unique().references(() => clients.id, { onDelete: "cascade" }),
  createdAt: createdAt(),
});

/** Étape d'un client avant son rendez-vous. Absente : son compte France-Visas reste à créer. */
export const clientSteps = sqliteTable("client_steps", {
  clientId: integer("client_id").primaryKey().references(() => clients.id, { onDelete: "cascade" }),
  step: text("step", { enum: keysOf(CLIENT_STEP) }).notNull(),
});

/**
 * Passeports d'un client, le dernier ajouté étant le bon. Les anciens restent visibles avec leur date.
 * Photo et informations sont chiffrées : une copie de la base ne suffit pas pour les lire.
 */
export const clientPassports = sqliteTable("client_passports", {
  id: id(),
  clientId: integer("client_id").notNull().references(() => clients.id, { onDelete: "cascade" }),
  /** Informations du passeport (`PassportDetails`), chiffrées. */
  details: text("details").notNull(),
  /** Photo JPEG chiffrée. Vide si les informations ont été recopiées sans photo. */
  photo: text("photo").notNull().default(""),
  createdAt: createdAt(),
}, (t) => [index("client_passports_client_idx").on(t.clientId)]);

/** Emails déjà pris chez Resend, même ceux qui ne sont pas gardés : aucun n'est téléchargé deux fois. */
export const receivedEmails = sqliteTable("received_emails", {
  id: text("id").primaryKey(),
  takenAt: timestamp("taken_at").notNull(),
});

export const emails = sqliteTable("emails", {
  id: id(),
  messageId: text("message_id").notNull().unique(),
  mailboxId: integer("mailbox_id").references(() => mailboxes.id, { onDelete: "cascade" }),
  sender: text("sender").notNull(),
  subject: text("subject").notNull(),
  body: text("body").notNull(),
  receivedAt: timestamp("received_at").notNull(),
  status: text("status", { enum: keysOf(EMAIL_STATUS) }).notNull(),
  reason: text("reason", { enum: keysOf(REVIEW_REASON) }),
  foundDate: text("found_date"),
  foundTime: text("found_time"),
  foundReference: text("found_reference"),
  createdAt: createdAt(),
}, (t) => [
  index("emails_status_idx").on(t.status, t.receivedAt),
  index("emails_mailbox_idx").on(t.mailboxId, t.status),
]);

export const appointments = sqliteTable("appointments", {
  id: id(),
  agencyId: agencyId(),
  clientId: integer("client_id").notNull().references(() => clients.id, { onDelete: "cascade" }),
  emailId: integer("email_id").references(() => emails.id, { onDelete: "set null" }),
  date: text("date").notNull(),
  time: text("time").notNull().default(""),
  center: text("center").notNull().default(""),
  status: text("status", { enum: keysOf(APPOINTMENT_STATUS) }).notNull().default("to_confirm"),
  createdAt: createdAt(),
}, (t) => [
  index("appointments_agency_date_idx").on(t.agencyId, t.date),
  index("appointments_status_date_idx").on(t.status, t.date),
  index("appointments_date_idx").on(t.date),
  index("appointments_client_idx").on(t.clientId),
]);

/**
 * Paiement demandé par TLScontact pour garder un rendez-vous. Absent quand rien n'est à payer.
 * L'heure limite n'est pas stockée : elle suit le délai choisi dans les réglages.
 */
export const slotPayments = sqliteTable("slot_payments", {
  appointmentId: integer("appointment_id").primaryKey().references(() => appointments.id, { onDelete: "cascade" }),
  /** Réception de l'email, et non sa lecture : c'est elle qui lance le délai. */
  assignedAt: timestamp("assigned_at").notNull(),
  paidAt: timestamp("paid_at"),
});

export const charges = sqliteTable("charges", {
  id: id(),
  agencyId: agencyId(),
  label: text("label").notNull(),
  amount: integer("amount").notNull(),
  dueDate: text("due_date").notNull(),
  /** « AAAA-MM » pour un mois d'abonnement, « AAAA-MM/12 » pour une année qui commence ce mois : empêche de les créer deux fois. */
  period: text("period"),
  cancelled: integer("cancelled", { mode: "boolean" }).notNull().default(false),
  createdAt: createdAt(),
}, (t) => [
  index("charges_agency_due_idx").on(t.agencyId, t.dueDate),
  uniqueIndex("charges_agency_period_idx").on(t.agencyId, t.period),
]);

/** Une seule ligne (id = 1) : tarif de l'abonnement, le même pour toutes les agences. */
export const planPrices = sqliteTable("plan_prices", {
  id: integer("id").primaryKey(),
  monthly: integer("monthly").notNull(),
  /** Remise sur douze mois payés en une fois. */
  yearlyDiscount: integer("yearly_discount").notNull(),
});

/** Offre choisie par une agence. Absente : au mois. */
export const subscriptions = sqliteTable("subscriptions", {
  agencyId: integer("agency_id").primaryKey().references(() => agencies.id, { onDelete: "cascade" }),
  plan: text("plan", { enum: keysOf(PLAN) }).notNull(),
});

export const payments = sqliteTable("payments", {
  id: id(),
  chargeId: integer("charge_id").notNull().references(() => charges.id, { onDelete: "cascade" }),
  amount: integer("amount").notNull(),
  method: text("method", { enum: keysOf(PAYMENT_METHOD) }).notNull(),
  paidOn: text("paid_on").notNull(),
  createdAt: createdAt(),
}, (t) => [index("payments_charge_idx").on(t.chargeId), index("payments_paid_on_idx").on(t.paidOn)]);

export const tickets = sqliteTable("tickets", {
  id: id(),
  agencyId: agencyId(),
  subject: text("subject").notNull(),
  priority: text("priority", { enum: keysOf(TICKET_PRIORITY) }).notNull().default("normal"),
  status: text("status", { enum: keysOf(TICKET_STATUS) }).notNull().default("open"),
  lastAuthorRole: text("last_author_role", { enum: ["admin", "agency"] }).notNull(),
  updatedAt: timestamp("updated_at").notNull(),
  createdAt: createdAt(),
}, (t) => [index("tickets_agency_idx").on(t.agencyId, t.status), index("tickets_status_idx").on(t.status, t.updatedAt)]);

export const ticketMessages = sqliteTable("ticket_messages", {
  id: id(),
  ticketId: integer("ticket_id").notNull().references(() => tickets.id, { onDelete: "cascade" }),
  authorId: integer("author_id").references(() => users.id, { onDelete: "set null" }),
  authorRole: text("author_role", { enum: ["admin", "agency"] }).notNull(),
  body: text("body").notNull(),
  createdAt: createdAt(),
}, (t) => [index("ticket_messages_ticket_idx").on(t.ticketId)]);

/** Connexion directe à une boîte, en lecture seule. Le mot de passe d'application est chiffré. */
export const mailboxAccess = sqliteTable("mailbox_access", {
  mailboxId: integer("mailbox_id").primaryKey().references(() => mailboxes.id, { onDelete: "cascade" }),
  host: text("host").notNull(),
  port: integer("port").notNull(),
  passwordEncrypted: text("password_encrypted").notNull(),
  /** Dernier message lu dans chaque dossier : { dossier: [uidValidity, uid] }. */
  positions: text("positions", { mode: "json" }).$type<Record<string, [validity: string, uid: number]>>().notNull(),
  lastReadAt: timestamp("last_read_at"),
  lastError: text("last_error"),
  /** Mot de passe refusé : réessayer n'y changera rien. */
  refused: integer("refused", { mode: "boolean" }).notNull().default(false),
  failedSince: timestamp("failed_since"),
  nextReadAt: timestamp("next_read_at").notNull(),
  /** Une seule lecture à la fois, même quand plusieurs serveurs répondent. */
  lockedUntil: timestamp("locked_until"),
});

/** Essais de mot de passe ou de code ratés, comptés par clé jusqu'à leur expiration. */
export const failedAttempts = sqliteTable("failed_attempts", {
  key: text("key").primaryKey(),
  count: integer("count").notNull(),
  expiresAt: timestamp("expires_at").notNull(),
});

/** Une seule ligne (id = 1) : choix de l'administrateur. */
export const preferences = sqliteTable("preferences", {
  id: integer("id").primaryKey(),
  /** Minutes laissées par TLScontact pour payer un rendez-vous. */
  paymentDelay: integer("payment_delay").notNull(),
});

/** Une seule ligne (id = 1) : clés qui signent les notifications. Créées toutes seules, la clé privée est chiffrée. */
export const pushKeys = sqliteTable("push_keys", {
  id: integer("id").primaryKey(),
  publicKey: text("public_key").notNull(),
  privateKeyEncrypted: text("private_key_encrypted").notNull(),
});

/** Un appareil qui reçoit les notifications d'un compte. */
export const pushDevices = sqliteTable("push_devices", {
  /** Empreinte de l'adresse, gardée aussi dans un cookie de l'appareil. */
  id: text("id").primaryKey(),
  userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  endpoint: text("endpoint").notNull(),
  p256dh: text("p256dh").notNull(),
  auth: text("auth").notNull(),
  locale: text("locale").notNull(),
  createdAt: createdAt(),
}, (t) => [index("push_devices_user_idx").on(t.userId)]);

/** Notifications déjà envoyées : chacune ne part qu'une fois, même avec plusieurs serveurs. */
export const sentAlerts = sqliteTable("sent_alerts", {
  key: text("key").primaryKey(),
  sentAt: timestamp("sent_at").notNull(),
});

/** Alarmes arrêtées par « J'ai vu », d'un côté ou de l'autre. */
export const seenAlarms = sqliteTable("seen_alarms", {
  key: text("key").notNull(),
  side: text("side", { enum: ["admin", "agency"] }).notNull(),
  seenAt: timestamp("seen_at").notNull(),
}, (t) => [primaryKey({ columns: [t.key, t.side] })]);
