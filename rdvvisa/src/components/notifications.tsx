"use client";

import { BellRing } from "lucide-react";
import Link from "next/link";
import { useState, useSyncExternalStore, useTransition } from "react";
import { ActionButton } from "@/components/ui/action-form";
import { Button, buttonClass } from "@/components/ui/button";
import { useToast } from "@/components/ui/toaster";
import { useI18n } from "@/i18n/client";
import type { ActionState } from "@/server/action";
import type { Viewer } from "@/server/auth/viewer";
import { disableDeviceAction, enableDeviceAction, sendTestAction } from "@/server/modules/push/actions";

type Support = "unknown" | "iphone" | "unsupported" | "denied" | "ready";

/** Sur iPhone, Safari ne propose les notifications qu'à un site ajouté à l'écran d'accueil. */
function readSupport(): Support {
  if ("Notification" in window && "serviceWorker" in navigator && "PushManager" in window) return Notification.permission === "denied" ? "denied" : "ready";
  const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.userAgent.includes("Macintosh") && navigator.maxTouchPoints > 1);
  return apple ? "iphone" : "unsupported";
}

function watchPermission(changed: () => void) {
  window.addEventListener("focus", changed);
  return () => window.removeEventListener("focus", changed);
}

const useSupport = () => useSyncExternalStore(watchPermission, readSupport, () => "unknown" as const);

async function subscribe(publicKey: string): Promise<ActionState> {
  await navigator.serviceWorker.register("/sw.js");
  const { pushManager } = await navigator.serviceWorker.ready;
  // Une ancienne inscription peut dépendre d'une autre clé : on repart toujours de zéro.
  await (await pushManager.getSubscription())?.unsubscribe();
  const { endpoint, keys } = (await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: publicKey })).toJSON();
  const data = new FormData();
  data.set("endpoint", endpoint ?? "");
  data.set("p256dh", keys?.p256dh ?? "");
  data.set("auth", keys?.auth ?? "");
  return enableDeviceAction(null, data);
}

function EnableButton({ publicKey }: { publicKey: string }) {
  const { t } = useI18n();
  const toast = useToast();
  const [pending, start] = useTransition();
  const enable = () => start(async () => {
    try {
      if ((await Notification.requestPermission()) !== "granted") return toast(t("Le navigateur n'a pas autorisé les notifications."));
      const result = await subscribe(publicKey);
      if (result) toast(result.message);
    } catch {
      toast(t("L'activation a échoué. Réessayez, ou essayez avec Chrome."));
    }
  });
  return <Button onClick={enable} disabled={pending} aria-busy={pending}>{t("Activer les notifications")}</Button>;
}

function IphoneSteps() {
  const { t } = useI18n();
  return (
    <ol className="list-decimal space-y-1 ps-5">
      <li>{t("Ouvrez ce site dans Safari.")}</li>
      <li>{t("Touchez le bouton Partager, puis « Sur l'écran d'accueil ».")}</li>
      <li>{t("Ouvrez RdvVisa depuis sa nouvelle icône et connectez-vous.")}</li>
      <li>{t("Revenez dans Réglages et activez les notifications.")}</li>
    </ol>
  );
}

/** Panneau des réglages : activer, essayer, couper. */
export function NotificationSettings({ publicKey, enabled, role }: { publicKey: string; enabled: boolean; role: Viewer["role"] }) {
  const { t } = useI18n();
  const support = useSupport();
  const disable = async (previous: ActionState, data: FormData) => {
    const registration = await navigator.serviceWorker.getRegistration();
    await (await registration?.pushManager.getSubscription())?.unsubscribe();
    return disableDeviceAction(previous, data);
  };
  if (support === "iphone") return <div className="grid gap-3"><p>{t("Sur iPhone, ajoutez d'abord RdvVisa à l'écran d'accueil :")}</p><IphoneSteps /></div>;
  if (support === "unsupported") return <p>{t("Ce navigateur ne permet pas les notifications.")}</p>;
  if (support === "denied") return <p>{t("Les notifications sont bloquées. Autorisez-les dans les réglages du navigateur pour ce site, puis rechargez la page.")}</p>;
  return (
    <div className="grid justify-items-start gap-3">
      {enabled ? (
        <>
          <p>{role === "admin" ? t("Cet appareil est prévenu d'un nouveau ticket ou d'une agence qui demande un compte, même quand le site est fermé.") : t("Cet appareil est prévenu d'un rendez-vous à payer, d'un email à vérifier ou d'un message, même quand le site est fermé.")}</p>
          <div className="flex flex-wrap gap-2">
            <ActionButton action={sendTestAction} variant="secondary">{t("Envoyer une notification d'essai")}</ActionButton>
            <ActionButton action={disable} variant="danger">{t("Désactiver")}</ActionButton>
          </div>
        </>
      ) : (
        <>
          <p>{role === "admin" ? t("Soyez prévenu d'un nouveau ticket ou d'une agence qui demande un compte. À faire une fois sur chaque téléphone et ordinateur.") : t("Soyez prévenu d'un rendez-vous à payer, même quand le site est fermé. À faire une fois sur chaque téléphone et ordinateur.")}</p>
          {support === "ready" && <EnableButton publicKey={publicKey} />}
        </>
      )}
      <details className="w-full">
        <summary className="cursor-pointer font-medium text-brand-700">{t("Comment faire sur iPhone ?")}</summary>
        <div className="mt-2"><IphoneSteps /></div>
      </details>
    </div>
  );
}

const HIDDEN_KEY = "rdvvisa-rappel-notifications";
const noWatch = () => () => undefined;

/** Rappel du tableau de bord, tant que cet appareil n'est pas prévenu. */
export function NotificationPrompt({ publicKey }: { publicKey: string }) {
  const { t } = useI18n();
  const support = useSupport();
  const stored = useSyncExternalStore(noWatch, () => localStorage.getItem(HIDDEN_KEY) !== null, () => true);
  const [hidden, setHidden] = useState(false);
  if (stored || hidden || (support !== "ready" && support !== "iphone")) return null;
  const hide = () => { localStorage.setItem(HIDDEN_KEY, "1"); setHidden(true); };
  return (
    <section className="mb-6 flex flex-wrap items-center gap-x-4 gap-y-3 rounded-xl border border-line bg-surface p-4">
      <BellRing size={22} aria-hidden="true" className="shrink-0 text-brand-700" />
      <p className="min-w-56 flex-1">{t("Un rendez-vous à payer ne peut pas attendre : recevez une notification sur cet appareil.")}</p>
      <div className="flex flex-wrap gap-2">
        {support === "ready" ? <EnableButton publicKey={publicKey} /> : <Link href="/reglages" className={buttonClass()}>{t("Voir comment faire")}</Link>}
        <Button variant="quiet" onClick={hide}>{t("Plus tard")}</Button>
      </div>
    </section>
  );
}
