import type { Metadata } from "next";
import type { ReactNode } from "react";
import { ToastProvider } from "@/components/ui/toaster";
import { I18nProvider } from "@/i18n/client";
import { LANGUAGES } from "@/i18n/config";
import { getI18n, messagesOf } from "@/i18n/server";
import { APP_NAME, SITE_URL } from "@/lib/constants";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return {
    metadataBase: new URL(SITE_URL),
    title: { default: APP_NAME, template: `%s · ${APP_NAME}` },
    description: t("Suivi des rendez-vous TLScontact pour les agences."),
    robots: { index: false, follow: false },
  };
}

export default async function RootLayout({ children }: { children: ReactNode }) {
  const { locale } = await getI18n();
  return (
    <html lang={locale} dir={LANGUAGES[locale].dir}>
      <body><I18nProvider locale={locale} messages={messagesOf(locale)}><ToastProvider>{children}</ToastProvider></I18nProvider></body>
    </html>
  );
}
