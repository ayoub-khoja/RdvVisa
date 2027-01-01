import type { ReviewReason } from "@/lib/constants";
import { normalize, normalizeReference } from "@/lib/text";

export type Candidate = { id: number; agencyId: number; fullName: string; reference: string; mailboxId: number | null };
export type Match = { clients: Candidate[]; reason: null } | { clients: Candidate[]; reason: Extract<ReviewReason, "unknown_client" | "several_clients"> };

/** Mots du texte, pour chercher une référence entière et non un morceau de numéro. */
function referenceTokens(text: string) {
  return new Set(text.split(/[\s:;,()<>"']+/).map(normalizeReference).filter((token) => token.length >= 4));
}

function namedIn(paddedText: string, fullName: string) {
  const words = normalize(fullName).split(" ").filter(Boolean);
  if (words.length < 2) return false;
  const orders = [words, [...words].reverse(), [...words.slice(1), words[0]!], [words.at(-1)!, ...words.slice(0, -1)]];
  return orders.some((order) => paddedText.includes(` ${order.join(" ")} `));
}

/**
 * Retrouve le ou les clients d'un email, du plus sûr au moins sûr.
 * 1. Référence du dossier : plusieurs clients peuvent la partager (famille).
 * 2. Nom complet, seulement si l'email ne cite pas la référence d'un autre dossier.
 * Sinon, les clients de la boîte sont proposés mais rien n'est enregistré sans vérification.
 */
export function matchClients(text: string, foundReference: string | null, mailboxId: number | null, candidates: Candidate[]): Match {
  const tokens = referenceTokens(text);
  const byReference = candidates.filter((c) => c.reference && tokens.has(normalizeReference(c.reference)));
  if (byReference.length) {
    const references = new Set(byReference.map((c) => `${c.agencyId}|${normalizeReference(c.reference)}`));
    return references.size === 1 ? { clients: byReference, reason: null } : { clients: byReference, reason: "several_clients" };
  }

  const padded = ` ${normalize(text).replace(/[.@]/g, " ").replace(/\s+/g, " ")} `;
  const named = candidates.filter((c) => namedIn(padded, c.fullName));
  const first = named[0];
  if (named.length === 1 && first && !(foundReference && first.reference)) return { clients: named, reason: null };
  if (named.length > 1) return { clients: named, reason: "several_clients" };

  const sameMailbox = mailboxId ? candidates.filter((c) => c.mailboxId === mailboxId) : [];
  return { clients: named.length ? named : sameMailbox.slice(0, 8), reason: "unknown_client" };
}
