import { addDays, isValidIsoDate } from "@/lib/dates";
import type { AccountSite, ReviewReason } from "@/lib/constants";

/**
 * Lecture du texte d'un email de rendez-vous. Fonctions pures, sans base ni réseau.
 *
 * Formes connues : l'activation d'un compte et la confirmation d'un rendez-vous. L'email d'attribution
 * de la liste d'attente n'a pas encore été vu : l'analyse s'appuie sur des formes courantes (français
 * et anglais) et préfère demander une vérification plutôt que deviner.
 */
export type ParsedEmail = {
  date: string | null;
  time: string | null;
  center: string | null;
  reference: string | null;
  issue: Extract<ReviewReason, "no_date" | "ambiguous_date" | "cancellation"> | null;
};

const MONTHS: Record<string, number> = {
  janvier: 1, january: 1, fevrier: 2, february: 2, mars: 3, march: 3, avril: 4, april: 4, mai: 5, may: 5, juin: 6, june: 6,
  juillet: 7, july: 7, aout: 8, august: 8, septembre: 9, september: 9, octobre: 10, october: 10,
  novembre: 11, november: 11, decembre: 12, december: 12,
};
const MONTH = Object.keys(MONTHS).join("|");

const DATE_PATTERNS: { pattern: RegExp; read: (match: RegExpMatchArray) => [string, string | number, string] }[] = [
  { pattern: /(?<!\d)(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})(?!\d)/g, read: (m) => [m[3]!, m[2]!, m[1]!] },
  { pattern: /(?<!\d)(\d{4})-(\d{2})-(\d{2})(?!\d)/g, read: (m) => [m[1]!, m[2]!, m[3]!] },
  {
    pattern: new RegExp(`(?<!\\d)(\\d{1,2})(?:er|st|nd|rd|th)?\\s+(?:of\\s+)?(${MONTH})\\s*,?\\s+(\\d{4})`, "g"),
    read: (m) => [m[3]!, MONTHS[m[2]!]!, m[1]!],
  },
  {
    pattern: new RegExp(`\\b(${MONTH})\\s+(\\d{1,2})(?:st|nd|rd|th)?\\s*,?\\s+(\\d{4})`, "g"),
    read: (m) => [m[3]!, MONTHS[m[1]!]!, m[2]!],
  },
];

const HEADER_LINE = /^\s*>?\s*(de|from|envoye|sent|date|a|to|objet|subject|cc)\s*:/i;
const DEADLINE = /(expir\w*( le| on)?|avant le|avant|before|by|jusqu'?\s?au|until|au plus tard le|inscrit le|inscription( du| le)?|registered on)\s*:?\s*$/;
const LABEL = /(rendez-vous|rendez vous|rdv|appointment|convocation|convoque)/;

const CANCELLED = [
  /(rendez-vous|rdv|appointment)[^.\n]{0,60}(a ete|est|has been|was|is)\s+(annule|cancell?ed)/,
  /(annulation (de|du)|cancellation of) (votre |your |the )?(rendez-vous|rdv|appointment)/,
];

const fold = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").replace(/[’`]/g, "'").toLowerCase();

/** Retire les blocs « De / Envoyé / À / Objet » d'un transfert : leurs dates sont celles de l'envoi. */
function withoutForwardHeaders(text: string) {
  const lines = text.split(/\r?\n/);
  const isHeader = lines.map((line) => HEADER_LINE.test(fold(line)));
  const drop = new Set<number>();
  for (let start = 0; start < lines.length; start++) {
    let end = start;
    while (end < lines.length && isHeader[end]) end++;
    if (end - start >= 3) for (let i = start; i < end; i++) drop.add(i);
    if (end > start) start = end;
  }
  return lines.filter((_, index) => !drop.has(index)).join("\n");
}

function findDates(text: string, receivedOn: string) {
  const limit = addDays(receivedOn, 400);
  const found: { iso: string; end: number; labelled: boolean }[] = [];
  for (const { pattern, read } of DATE_PATTERNS) {
    for (const match of text.matchAll(pattern)) {
      const [year, month, day] = read(match);
      const iso = `${year}-${String(month).padStart(2, "0")}-${day.padStart(2, "0")}`;
      // Les dates passées (naissance, envoi) ou trop lointaines (expiration) ne sont pas des rendez-vous.
      if (!isValidIsoDate(iso) || iso < receivedOn || iso > limit) continue;
      const before = text.slice(Math.max(0, match.index - 90), match.index);
      if (DEADLINE.test(before.trimEnd())) continue;
      found.push({ iso, end: match.index + match[0].length, labelled: LABEL.test(before) });
    }
  }
  return found;
}

const TIME = /(?<![\d/.:-])([01]?\d|2[0-3])\s?(?:h\s?([0-5]\d)?|:([0-5]\d))(?![\d/])\s?(am|pm)?/g;

function readTime(match: RegExpMatchArray) {
  let hour = Number(match[1]);
  if (match[4] === "pm" && hour < 12) hour += 12;
  if (match[4] === "am" && hour === 12) hour = 0;
  return `${String(hour).padStart(2, "0")}:${match[2] ?? match[3] ?? "00"}`;
}

/** L'heure écrite juste après la date, sinon la seule heure du message. */
function findTime(text: string, dateEnd: number) {
  const near = [...text.slice(dateEnd, dateEnd + 80).matchAll(TIME)][0];
  if (near) return readTime(near);
  const all = new Set([...text.matchAll(TIME)].map(readTime));
  return all.size === 1 ? [...all][0]! : null;
}

function findCenter(original: string) {
  const match = /^[ \t>*]*(?:centre|center|lieu|location|adresse|address)\b[^:\n]{0,40}:[ \t]*(.{2,100})$/im.exec(original);
  return match?.[1]?.trim() ?? null;
}

function findReference(original: string) {
  const pattern = /(?:r[ée]f[ée]rence|reference|n[°o]\s*(?:de\s+)?(?:dossier|groupe|demande)|dossier|application|group(?:e)?)\b[^:\n#]{0,40}[:#]\s*([A-Z0-9][A-Z0-9/_-]{3,30})/gi;
  for (const match of original.matchAll(pattern)) if (/\d/.test(match[1]!)) return match[1]!;
  return null;
}

const ACCOUNT = /\b(code|otp|verification|verify|activ\w*|(?:confirm|valid)\w* (?:(?:de|your|votre|of) |l')*(?:e-?mail|adresse|compte|account)|mot de passe|password|bienvenue|welcome)\b/;
const MAYBE_SLOT = /(creneau|slot|attribu|assign|paiement|payment|payer|liste d'attente|waiting list)/;

const ACTIVATION = /(activ\w* (?:de )?(?:votre|mon|your|my) (?:compte|account)|(?:lien|code) (?:d'activation|de (?:confirmation|verification))|(?:activation|confirmation|verification) (?:link|code)|(?:verif|confirm)\w* (?:votre|your) (?:e-?mail|adresse|compte|account))/;
/** « Vous pourrez ensuite prendre rendez-vous » : phrase d'accueil, qui n'annonce rien. */
const BOOKING_LATER = /(prendre|prise de|reserver|book|booking|schedule) (?:(?:un|votre|an|your) )?(rendez-vous|rendez vous|rdv|appointment)/g;
/** Lien de compte propre à TLScontact ou France-Visas (activation, vérification de l'adresse) : un email de rendez-vous n'en contient pas. */
const ACTIVATION_LINK = /https:\/\/(?:[\w-]+\.)*(?:tlscontact\.com|france-visas\.gouv\.fr)\/[^\s<>"\]]*(?:login-actions\/|activat|verify-?email|email-?verif)/i;
/** « Pour activer votre compte, cliquez sur le lien » : la demande même de l'email, quand son lien n'est pas lisible. */
const ACTIVATION_REQUEST = /activ(?:er|ate) (?:votre|mon|your|my) (?:compte|account)[^.!?]{0,60}(?:cliqu|click|lien|link)|(?:cliqu|click)[^.!?]{0,60}activ(?:er|ate) (?:votre|mon|your|my) (?:compte|account)/;
/** Annonce d'un rendez-vous ou d'un paiement à faire, par opposition aux mentions générales d'un pied de page. */
const SLOT_WORD = "(?:rendez-vous|rendez vous|rdv|appointment|creneau|slot)";
const SLOT_NEWS = "(?:attribu|assign|propos|reserv|confirm|fixe|disponible|available|book|offer|obtenu|prevu|schedul|valid|select)";
const ANNOUNCES = [
  /attribu|assign|pre-?reserv|pre-?book/,
  new RegExp(`${SLOT_WORD}[^.!?]{0,80}${SLOT_NEWS}|${SLOT_NEWS}[^.!?]{0,80}${SLOT_WORD}`),
  /(paiement|payment|payer|pay\b)[^.!?]{0,60}(requis|required|attendu|effectu|sous \d|dans les|within|avant|before|maintenant|now)/,
  /(effectu|proced|requis|required|complete|finalis|regl)\w*[^.!?]{0,40}(paiement|payment)/,
  /(payer|pay|regler) (?:(?:les|vos|votre|the|your) )/,
];
const URL_OR_ADDRESS = /https?:\/\/\S+|\S+@\S+/g;

/** Email de compte (code, activation) et non de rendez-vous. Au moindre doute, la réponse est non : un rendez-vous ne doit pas passer inaperçu. */
export function isAccountEmail(subject: string, body = "") {
  const title = fold(subject);
  if (LABEL.test(title) || MAYBE_SLOT.test(title)) return false;
  if (ACCOUNT.test(title)) return true;
  // « Action requise » ne dit rien : c'est le texte qui décide. Les liens et adresses peuvent contenir « rdv » par hasard.
  const text = fold(body).replace(URL_OR_ADDRESS, " ").replace(/\s+/g, " ").replace(BOOKING_LATER, " ");
  // Quand l'email demande clairement d'activer le compte, les mentions générales (« gérer vos rendez-vous ») ne comptent pas, une annonce si.
  if (ACTIVATION_LINK.test(body) || ACTIVATION_REQUEST.test(text)) return !ANNOUNCES.some((pattern) => pattern.test(text));
  return ACTIVATION.test(text) && !LABEL.test(text) && !MAYBE_SLOT.test(text);
}

const ACCOUNT_LINK = /action-token|activ|verif|confirm|valid|token/i;

/** Certains emails n'ont leur bouton que dans la version mise en forme : son lien est ajouté au texte, sinon il serait perdu. */
export function withAccountLink(text: string, html: string) {
  if (!html || findAccountLink(text)) return text;
  const links = [...html.matchAll(/href\s*=\s*["'](https:[^"']+)["']/gi)].map((match) => match[1]!.replace(/&amp;|&#38;/g, "&"));
  const link = findAccountLink(links.join("\n"));
  return link ? `${text}\n\n${link}` : text;
}

/** Lien d'activation, s'il y en a un seul et s'il mène bien chez TLScontact ou France-Visas : un faux email ne doit pas obtenir de bouton. */
export function findAccountLink(body: string) {
  const links = new Set((body.match(/https:\/\/[^\s<>"\]]+/g) ?? []).map((link) => link.replace(/[).,;]+$/, "")).filter((link) => {
    if (!URL.canParse(link)) return false;
    const url = new URL(link);
    return siteOfHost(url.hostname) !== null && ACCOUNT_LINK.test(url.pathname + url.search);
  }));
  return links.size === 1 ? [...links][0]! : null;
}

const FRANCE_VISAS = /france[\s-]?visas?/i;

function siteOfHost(host: string): AccountSite | null {
  return /(^|\.)tlscontact\.com$/i.test(host) ? "tls" : /(^|\.)france-visas\.gouv\.fr$/i.test(host) ? "france_visas" : null;
}

/** Email envoyé par France-Visas : une adresse de l'État français, qui parle de France-Visas. Il n'attribue jamais de rendez-vous. */
export function isFromFranceVisas(sender: string, text: string) {
  const host = sender.split("@").at(-1)!;
  return siteOfHost(host) === "france_visas" || (/\.gouv\.fr$/i.test(host) && FRANCE_VISAS.test(text));
}

/** Site dont parle un email de compte : son expéditeur, sinon son lien, sinon son texte quand il ne cite que l'un des deux. */
export function findSite(sender: string, subject: string, body: string): AccountSite | null {
  const text = `${subject}\n${body}`;
  const link = findAccountLink(body);
  const sent = isFromFranceVisas(sender, text) ? "france_visas" : siteOfHost(sender.split("@").at(-1)!);
  const named = [/tls\s?contact/i.test(text), FRANCE_VISAS.test(text)];
  return sent ?? (link ? siteOfHost(new URL(link).hostname) : null) ?? (named[0] === named[1] ? null : named[0] ? "tls" : "france_visas");
}

/** Code à recopier sur le site, s'il y en a un seul. */
export function findCode(subject: string, body: string) {
  const text = fold(`${subject}\n${body}`);
  const codes = new Set([...text.matchAll(/\b(?:code|otp)\b[^\d]{0,80}(?<![\d/.-])(\d{4,8})(?![\d/.-]\d|\d)/g)].map((match) => match[1]!));
  return codes.size === 1 ? [...codes][0]! : null;
}

export function parseEmail(subject: string, body: string, receivedOn: string): ParsedEmail {
  const original = withoutForwardHeaders(`${subject}\n${body}`);
  const text = fold(original);
  const center = findCenter(original);
  const reference = findReference(original);

  const dates = findDates(text, receivedOn);
  const labelled = dates.filter((date) => date.labelled);
  const candidates = labelled.length ? labelled : dates;
  const distinct = new Set(candidates.map((date) => date.iso));
  const chosen = distinct.size === 1 ? candidates[0]! : null;
  const time = chosen ? findTime(text, chosen.end) : null;

  const cancelled = CANCELLED.some((pattern) => pattern.test(text));
  const issue = cancelled ? "cancellation" : chosen ? null : distinct.size ? "ambiguous_date" : "no_date";
  return { date: chosen?.iso ?? null, time, center, reference, issue };
}
