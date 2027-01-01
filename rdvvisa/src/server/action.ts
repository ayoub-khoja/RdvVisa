import "server-only";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { unstable_rethrow } from "next/navigation";
import { z } from "zod";
import { getI18n } from "@/i18n/server";
import type { Message, Params } from "@/i18n/translate";
import { getViewer } from "./auth/session";
import type { Viewer } from "./auth/viewer";
import { UserError } from "./errors";
import { runAlerts } from "./modules/push/alerts";

export type ActionState = {
  ok: boolean;
  message: string;
  fields?: Record<string, string>;
  /** Identifiants affichés une seule fois après la création d'un compte. */
  credentials?: { email: string; password: string };
  /** Page à ouvrir après la réussite. */
  href?: string;
} | null;

type Result = { message: Message; params?: Params; credentials?: { email: string; password: string }; href?: string };
type AdminViewer = Extract<Viewer, { role: "admin" }>;
type ViewerFor<R> = R extends "admin" ? AdminViewer : Viewer;

/** Exécute une action, transforme les erreurs attendues en messages et masque les autres. */
export async function runAction<S extends z.ZodType>(
  schema: S,
  formData: FormData,
  handler: (input: z.output<S>) => Result | Promise<Result>,
): Promise<ActionState> {
  const { t, issue } = await getI18n();
  const raw: Record<string, unknown> = {};
  for (const key of new Set(formData.keys())) {
    const values = formData.getAll(key);
    raw[key] = key.endsWith("[]") ? values : values[0];
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const fields: Record<string, string> = {};
    for (const { path, message } of parsed.error.issues) fields[String(path[0] ?? "")] ??= issue(message);
    return { ok: false, message: Object.values(fields)[0] ?? t("Formulaire incomplet."), fields };
  }
  try {
    const { message, params, credentials, href } = await handler(parsed.data);
    after(runAlerts);
    revalidatePath("/", "layout");
    return { ok: true, message: t(message, params), credentials, href };
  } catch (error) {
    unstable_rethrow(error);
    if (error instanceof UserError) return { ok: false, message: t(error.text, error.params) };
    console.error("[action]", error);
    return { ok: false, message: t("Une erreur est survenue. Réessayez dans un instant.") };
  }
}

/** Action réservée aux personnes connectées : droits vérifiés avant toute lecture des données. */
export function protectedAction<R extends "admin" | "user", S extends z.ZodType>(
  role: R,
  schema: S,
  handler: (viewer: ViewerFor<R>, input: z.output<S>) => Result | Promise<Result>,
) {
  return async (_previous: ActionState, formData: FormData): Promise<ActionState> => {
    const viewer = await getViewer();
    const { t } = await getI18n();
    if (!viewer) return { ok: false, message: t("Votre session a expiré. Reconnectez-vous.") };
    if (viewer.mustChangePassword) return { ok: false, message: t("Choisissez d'abord votre nouveau mot de passe.") };
    if (role === "admin" && viewer.role !== "admin") return { ok: false, message: t("Action réservée à l'administrateur.") };
    return runAction(schema, formData, (input) => handler(viewer as ViewerFor<R>, input));
  };
}
