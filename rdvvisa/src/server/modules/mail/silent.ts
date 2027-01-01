import "server-only";
import { and, eq, isNotNull, lt, or } from "drizzle-orm";
import { mailboxAccess } from "@/server/db/schema";

/** Une coupure plus courte se répare souvent seule. */
const SILENT_AFTER_MS = 10 * 60_000;

/** Boîte connectée mais muette : mot de passe refusé, ou panne qui dure. */
export const isSilent = () => and(
  isNotNull(mailboxAccess.failedSince),
  or(eq(mailboxAccess.refused, true), lt(mailboxAccess.failedSince, new Date(Date.now() - SILENT_AFTER_MS))),
);
