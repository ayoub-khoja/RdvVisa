"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { AccountEmailNotice } from "@/components/account-email-notice";
import { AlarmDialog } from "@/components/alarm";
import { useToast } from "@/components/ui/toaster";
import { useI18n } from "@/i18n/client";
import { unlockSound } from "@/lib/alarm-sound";
import type { Counters } from "@/server/modules/dashboard/service";
import type { AccountEmail } from "@/server/modules/mail/service";
import { seeAlarmsAction } from "@/server/modules/push/actions";
import type { Alarm } from "@/server/modules/push/alerts";

const INTERVAL_MS = 60_000;
/** Pendant une alarme : une autre personne peut déjà l'avoir arrêtée ailleurs. */
const RINGING_INTERVAL_MS = 10_000;
const CHANNEL = "rdvvisa-alarme";

/** Garde la page ouverte à jour et fait sonner l'alarme. Les notifications, elles, arrivent même quand le site est fermé. */
export function LiveUpdates({ counters, alarms: loaded, emails }: { counters: Counters; alarms: Alarm[]; emails: AccountEmail[] }) {
  const { t } = useI18n();
  const router = useRouter();
  const toast = useToast();
  const known = useRef(counters);
  // Dernière lecture, valable tant que le serveur n'a pas renvoyé la page.
  const [polled, setPolled] = useState<{ since: Alarm[]; alarms: Alarm[] } | null>(null);
  const alarms = polled?.since === loaded ? polled.alarms : loaded;
  const ringing = alarms.length > 0;

  useEffect(() => { known.current = counters; }, [counters]);

  const check = useCallback(async () => {
    const response = await fetch("/api/compteurs").catch(() => null);
    if (!response) return;
    if (response.status === 401) return router.refresh();
    if (!response.ok) return;
    const next = (await response.json()) as { counters: Counters; alarms: Alarm[] };
    setPolled({ since: loaded, alarms: next.alarms });
    const previous = known.current;
    if (JSON.stringify(next.counters) === JSON.stringify(previous)) return;
    known.current = next.counters;
    if (next.counters.latestAppointment > previous.latestAppointment) toast(t("Nouveau rendez-vous reçu. {toConfirm} à confirmer.", { toConfirm: next.counters.toConfirm }));
    if (next.counters.requests > previous.requests) toast(t("Une agence demande un compte."));
    router.refresh();
  }, [loaded, router, toast, t]);

  useEffect(() => {
    const timer = setInterval(check, ringing ? RINGING_INTERVAL_MS : INTERVAL_MS);
    return () => clearInterval(timer);
  }, [check, ringing]);

  // Une notification reçue, ou une alarme arrêtée dans un autre onglet, se voit tout de suite ici.
  useEffect(() => {
    const channel = new BroadcastChannel(CHANNEL);
    const now = () => void check();
    channel.addEventListener("message", now);
    navigator.serviceWorker?.addEventListener("message", now);
    return () => { channel.close(); navigator.serviceWorker?.removeEventListener("message", now); };
  }, [check]);

  // Le premier clic sur la page autorise le son des alarmes suivantes.
  useEffect(() => {
    const unlock = () => void unlockSound().catch(() => undefined);
    const events = ["pointerdown", "keydown"] as const;
    for (const event of events) window.addEventListener(event, unlock);
    return () => { for (const event of events) window.removeEventListener(event, unlock); };
  }, []);

  async function seen() {
    const data = new FormData();
    for (const { key } of alarms) data.append("keys[]", key);
    setPolled({ since: loaded, alarms: [] });
    const result = await seeAlarmsAction(null, data).catch(() => null);
    if (!result?.ok) return check();
    const channel = new BroadcastChannel(CHANNEL);
    channel.postMessage("vu");
    channel.close();
  }

  return <><AccountEmailNotice emails={emails} ringing={ringing} />{ringing && <AlarmDialog alarms={alarms} onSeen={seen} />}</>;
}
