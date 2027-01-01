"use server";

import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { z } from "zod";
import { runAction, type ActionState } from "@/server/action";
import { hashPassword, verifyPassword } from "@/server/auth/password";
import { createSession, destroySession, requireUser, revokeOtherSessions } from "@/server/auth/session";
import { clearFailures, isThrottled, recordFailure } from "@/server/auth/throttle";
import { getDb } from "@/server/db";
import { agencies, users } from "@/server/db/schema";
import { UserError } from "@/server/errors";
import { emailField, passwordField, requiredText } from "@/server/fields";
import { loadDemo } from "@/server/modules/demo/service";
import { createFirstAdmin } from "./service";

const loginSchema = z.object({ email: emailField, password: z.string().min(1, "Mot de passe : champ obligatoire.").max(200) });

// Vérifiée quand le compte n'existe pas, pour que la réponse prenne le même temps.
const decoyHash = hashPassword("compte-inexistant");

export async function loginAction(_previous: ActionState, formData: FormData) {
  return runAction(loginSchema, formData, async ({ email, password }) => {
    if (isThrottled(email)) throw new UserError("Trop d'essais. Réessayez dans 15 minutes.");
    const row = getDb().select({ user: users, agencyActive: agencies.active }).from(users)
      .leftJoin(agencies, eq(agencies.id, users.agencyId)).where(eq(users.email, email)).get();
    const valid = await verifyPassword(password, row?.user.passwordHash ?? (await decoyHash));
    if (!row || !valid) {
      recordFailure(email);
      throw new UserError("Email ou mot de passe incorrect.");
    }
    if (!row.user.active || row.agencyActive === false) {
      throw new UserError("Ce compte est suspendu. Contactez l'administrateur.");
    }
    clearFailures(email);
    getDb().update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, row.user.id)).run();
    await createSession(row.user.id);
    redirect("/");
  });
}

export async function logoutAction() {
  await destroySession();
  redirect("/connexion");
}

const setupSchema = z.object({
  name: requiredText("Nom"),
  email: emailField,
  password: passwordField,
  demo: z.literal("on").optional(),
});

export async function setupAction(_previous: ActionState, formData: FormData) {
  return runAction(setupSchema, formData, async ({ demo, password, ...account }) => {
    const userId = createFirstAdmin(account, await hashPassword(password));
    if (demo) await loadDemo();
    await createSession(userId);
    redirect("/");
  });
}

const passwordSchema = z
  .object({ current: z.string().min(1, "Mot de passe actuel : champ obligatoire.").max(200), password: passwordField, confirmation: z.string() })
  .refine((data) => data.password === data.confirmation, { path: ["confirmation"], message: "Les deux mots de passe sont différents." })
  .refine((data) => data.password !== data.current, { path: ["password"], message: "Choisissez un mot de passe différent de l'actuel." });

export async function changePasswordAction(_previous: ActionState, formData: FormData) {
  const viewer = await requireUser();
  return runAction(passwordSchema, formData, async ({ current, password }) => {
    const key = `password:${viewer.userId}`;
    if (isThrottled(key)) throw new UserError("Trop d'essais. Réessayez dans 15 minutes.");
    const user = getDb().select().from(users).where(eq(users.id, viewer.userId)).get();
    if (!user || !(await verifyPassword(current, user.passwordHash))) {
      recordFailure(key);
      throw new UserError("Le mot de passe actuel est incorrect.");
    }
    clearFailures(key);
    getDb().update(users).set({ passwordHash: await hashPassword(password), mustChangePassword: false })
      .where(eq(users.id, viewer.userId)).run();
    await revokeOtherSessions(viewer.userId);
    if (viewer.mustChangePassword) redirect("/");
    return { message: "Mot de passe changé. Les autres appareils sont déconnectés." };
  });
}
