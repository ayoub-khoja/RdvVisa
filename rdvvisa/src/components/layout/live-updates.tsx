"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { useToast } from "@/components/ui/toaster";
import type { Counters } from "@/server/modules/dashboard/service";

const INTERVAL_MS = 60_000;

/** Surveille les nouveaux rendez-vous et prévient, même si l'onglet est en arrière-plan. */
export function LiveUpdates({ counters }: { counters: Counters }) {
  const router = useRouter();
  const toast = useToast();
  const known = useRef(counters);

  useEffect(() => { known.current = counters; }, [counters]);

  useEffect(() => {
    const check = async () => {
      const response = await fetch("/api/compteurs").catch(() => null);
      if (!response) return;
      if (response.status === 401) return router.refresh();
      if (!response.ok) return;
      const next = (await response.json()) as Counters;
      const previous = known.current;
      if (JSON.stringify(next) === JSON.stringify(previous)) return;
      known.current = next;
      const messages = [
        next.latestAppointment > previous.latestAppointment && `Nouveau rendez-vous reçu. ${next.toConfirm} à confirmer.`,
        next.requests > previous.requests && "Une agence demande un compte.",
      ].filter((message) => message !== false);
      for (const message of messages) {
        toast(message);
        if ("Notification" in window && Notification.permission === "granted") new Notification("RdvVisa", { body: message });
      }
      router.refresh();
    };
    const timer = setInterval(check, INTERVAL_MS);
    return () => clearInterval(timer);
  }, [router, toast]);

  return null;
}
