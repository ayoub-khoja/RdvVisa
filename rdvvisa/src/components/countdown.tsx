"use client";

import { useEffect, useState } from "react";
import { useI18n } from "@/i18n/client";
import { PAYMENT_ALERT_MINUTES } from "@/lib/constants";

const TICK_MS = 10_000;

/** Temps restant avant une heure limite. `now` vient du serveur, pour que le premier affichage soit le même partout. */
export function Countdown({ deadline, now }: { deadline: number; now: number }) {
  const { t } = useI18n();
  const [current, setCurrent] = useState(now);
  useEffect(() => {
    const timer = setInterval(() => setCurrent(Date.now()), TICK_MS);
    return () => clearInterval(timer);
  }, []);

  const minutes = Math.ceil((deadline - current) / 60_000);
  if (minutes <= 0) return <span className="inline-block rounded-lg bg-danger px-3 py-1.5 font-semibold text-white">{t("Délai dépassé")}</span>;
  const [hours, rest] = [Math.floor(minutes / 60), minutes % 60];
  return (
    <span className={`inline-block rounded-lg px-3 py-1.5 font-semibold tabular-nums ${minutes <= PAYMENT_ALERT_MINUTES ? "bg-danger-soft text-danger" : "bg-warning-soft text-warning"}`}>
      {hours ? t("Reste {hours} h {minutes} min", { hours, minutes: String(rest).padStart(2, "0") }) : t("Reste {minutes} min", { minutes })}
    </span>
  );
}
