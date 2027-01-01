import "server-only";
import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { z } from "zod";
import { getViewer } from "./auth/session";
import type { Viewer } from "./auth/viewer";
import { UserError } from "./errors";

export type ActionState = {
  ok: boolean;
  message: string;
  fields?: Record<string, string>;
  /** Identifiants affichés une seule fois après la création d'un compte. */
  credentials?: { email: string; password: string };
} | null;

type Result = { message: string; credentials?: { email: string; password: string } };
type AdminViewer = Extract<Viewer, { role: "admin" }>;
type ViewerFor<R> = R extends "admin" ? AdminViewer : Viewer;

/** Exécute une action, transforme les erreurs attendues en messages et masque les autres. */
export async function runAction<S extends z.ZodType>(
  schema: S,
  formData: FormData,
  handler: (input: z.output<S>) => Result | Promise<Result>,
): Promise<ActionState> {
  const raw: Record<string, unknown> = {};
  for (const key of new Set(formData.keys())) {
    const values = formData.getAll(key);
    raw[key] = key.endsWith("[]") ? values : values[0];
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const fields: Record<string, string> = {};
    for (const issue of parsed.error.issues) fields[String(issue.path[0] ?? "")] ??= issue.message;
    return { ok: false, message: Object.values(fields)[0] ?? "Formulaire incomplet.", fields };
  }
  try {
    const result = await handler(parsed.data);
    revalidatePath("/", "layout");
    return { ok: true, ...result };
  } catch (error) {
    unstable_rethrow(error);
    if (error instanceof UserError) return { ok: false, message: error.message };
    console.error("[action]", error);
    return { ok: false, message: "Une erreur est survenue. Réessayez ; le détail est dans la fenêtre du serveur." };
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
    if (!viewer) return { ok: false, message: "Votre session a expiré. Reconnectez-vous." };
    if (viewer.mustChangePassword) return { ok: false, message: "Choisissez d'abord votre nouveau mot de passe." };
    if (role === "admin" && viewer.role !== "admin") return { ok: false, message: "Action réservée à l'administrateur." };
    return runAction(schema, formData, (input) => handler(viewer as ViewerFor<R>, input));
  };
}
