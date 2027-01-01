"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { setDeviceLocale } from "@/server/auth/device";
import { LOCALE_COOKIE, isLocale } from "./config";

const ONE_YEAR = 365 * 24 * 3600;

/** Retient la langue sur cet appareil, puis affiche la page dans cette langue. */
export async function setLanguageAction(locale: string) {
  if (!isLocale(locale)) return;
  (await cookies()).set(LOCALE_COOKIE, locale, { maxAge: ONE_YEAR, path: "/", sameSite: "lax", secure: process.env.VERCEL !== undefined });
  await setDeviceLocale(locale);
  revalidatePath("/", "layout");
}
