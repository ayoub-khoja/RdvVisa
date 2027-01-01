"use server";

import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { z } from "zod";
import { msg } from "@/i18n/translate";
import { runAction, type ActionState } from "@/server/action";
import { hashPassword, verifyPassword } from "@/server/auth/password";
import { createSession, destroySession, requireUser, revokeOtherSessions } from "@/server/auth/session";
import { attemptLimits, guardAttempts, limitUses } from "@/server/auth/throttle";
import { getDb } from "@/server/db";
import { isOnline, requiredEnv } from "@/server/env";
import { agencies, users } from "@/server/db/schema";
import { UserError } from "@/server/errors";
import { emailField, passwordField, requiredText } from "@/server/fields";
import { restoreBackup } from "@/server/modules/backup/service";
import { loadDemo } from "@/server/modules/demo/service";
import { sameSecret } from "@/server/secrets";
import { findRequest, requestAgency } from "@/server/modules/agencies/requests";
import { createFirstAdmin, isInstalled } from "./service";

const loginSchema = z.object({ email: emailField, password: z.string().min(1, "Mot de passe : champ obligatoire.").max(200) });

// Vérifiée quand le compte n'existe pas, pour que la réponse prenne le même temps.
const decoyHash = hashPassword("compte-inexistant");

export async function loginAction(_previous: ActionState, formData: FormData) {
  return runAction(loginSchema, formData, async ({ email, password }) => {
    const row = await getDb().select({ user: users, agencyActive: agencies.active }).from(users)
      .leftJoin(agencies, eq(agencies.id, users.agencyId)).where(eq(users.email, email)).get();
    const request = row ? undefined : await findRequest(email);
    await guardAttempts(await attemptLimits(`login:${email}`), async () => {
      const valid = await verifyPassword(password, row?.user.passwordHash ?? request?.passwordHash ?? (await decoyHash));
      return valid && (row !== undefined || request !== undefined);
    }, "Email ou mot de passe incorrect.");
    if (request) throw new UserError("Votre demande est bien reçue. Vous pourrez vous connecter dès que l'administrateur l'aura validée.");
    if (!row?.user.active || row.agencyActive === false) {
      throw new UserError("Ce compte est suspendu. Contactez l'administrateur.");
    }
    await getDb().update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, row.user.id)).run();
    await createSession(row.user.id);
    redirect("/tableau-de-bord");
  });
}

const signupSchema = z.object({
  agencyName: requiredText("Nom de l'agence", 100),
  contactName: requiredText("Responsable", 100),
  phone: requiredText("Téléphone", 30).refine((value) => value.replace(/\D/g, "").length >= 8, msg("Téléphone : numéro incomplet.")),
  city: requiredText("Ville", 60),
  email: emailField,
  password: passwordField,
  /** Champ invisible : seul un robot le remplit. */
  website: z.string().max(500).default(""),
});

/** Inscription publique : enregistre une demande, sans ouvrir aucun accès. */
export async function signupAction(_previous: ActionState, formData: FormData) {
  return runAction(signupSchema, formData, async ({ website, password, ...request }) => {
    if (!website) {
      if (!(await isInstalled())) throw new UserError("RdvVisa n'est pas encore installé.");
      // Avant le calcul du mot de passe, qui coûte du temps au serveur.
      await limitUses("signup", { perAddress: 5, total: 40 }, 24 * 3_600_000);
      await requestAgency({ ...request, passwordHash: await hashPassword(password) });
    }
    redirect("/inscription?envoyee=1");
  });
}

export async function logoutAction() {
  await destroySession();
  redirect("/connexion");
}

/** En ligne, n'importe qui peut ouvrir la page d'installation : le code prouve que c'est le propriétaire. */
async function checkSetupCode(code: string) {
  if (!isOnline()) return;
  await guardAttempts(await attemptLimits("setup"), async () => sameSecret(code, requiredEnv("SETUP_CODE")), "Le code d'installation est incorrect.");
}

const setupCode = z.string().trim().max(200).default("");

const setupSchema = z.object({
  code: setupCode,
  name: requiredText("Nom"),
  email: emailField,
  password: passwordField,
  demo: z.literal("on").optional(),
});

export async function setupAction(_previous: ActionState, formData: FormData) {
  return runAction(setupSchema, formData, async ({ code, demo, password, ...account }) => {
    await checkSetupCode(code);
    const userId = await createFirstAdmin(account, await hashPassword(password));
    // Le mot de passe des comptes d'exemple est public : jamais en ligne.
    if (demo && !isOnline()) await loadDemo();
    await createSession(userId);
    redirect("/tableau-de-bord");
  });
}

const restoreSchema = z.object({
  code: setupCode,
  file: z.instanceof(File, { error: msg("Choisissez votre fichier de sauvegarde.") }).refine((file) => file.size > 0, msg("Choisissez votre fichier de sauvegarde.")),
});

export async function restoreAction(_previous: ActionState, formData: FormData) {
  return runAction(restoreSchema, formData, async ({ code, file }) => {
    await checkSetupCode(code);
    await restoreBackup(Buffer.from(await file.arrayBuffer()));
    redirect("/connexion");
  });
}

const passwordSchema = z
  .object({ current: z.string().min(1, "Mot de passe actuel : champ obligatoire.").max(200), password: passwordField, confirmation: z.string() })
  .refine((data) => data.password === data.confirmation, { path: ["confirmation"], message: msg("Les deux mots de passe sont différents.") })
  .refine((data) => data.password !== data.current, { path: ["password"], message: msg("Choisissez un mot de passe différent de l'actuel.") });

export async function changePasswordAction(_previous: ActionState, formData: FormData) {
  const viewer = await requireUser();
  return runAction(passwordSchema, formData, async ({ current, password }) => {
    const user = await getDb().select().from(users).where(eq(users.id, viewer.userId)).get();
    await guardAttempts([{ key: `password:${viewer.userId}`, max: 8 }],
      async () => user !== undefined && await verifyPassword(current, user.passwordHash), "Le mot de passe actuel est incorrect.");
    await getDb().update(users).set({ passwordHash: await hashPassword(password), mustChangePassword: false })
      .where(eq(users.id, viewer.userId)).run();
    await revokeOtherSessions(viewer.userId);
    if (viewer.mustChangePassword) redirect("/tableau-de-bord");
    return { message: "Mot de passe changé. Les autres appareils sont déconnectés." };
  });
}
