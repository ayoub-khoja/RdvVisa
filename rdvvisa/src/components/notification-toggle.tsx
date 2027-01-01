"use client";

import { useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";

const noSubscription = () => () => undefined;
const readPermission = () => ("Notification" in window ? Notification.permission : "unsupported");

const TEXT = {
  granted: "Les alertes sont activées sur ce navigateur.",
  denied: "Les alertes sont bloquées. Autorisez-les dans les réglages du navigateur pour ce site.",
  unsupported: "Ce navigateur ne propose pas d'alertes.",
  default: "Recevez une alerte à chaque nouveau rendez-vous, tant que RdvVisa est ouvert dans un onglet.",
} as const;

export function NotificationToggle() {
  const [, refresh] = useState(0);
  const permission = useSyncExternalStore(noSubscription, readPermission, () => "default" as const);
  return (
    <div className="grid justify-items-start gap-3">
      <p>{TEXT[permission]}</p>
      {permission === "default" && <Button onClick={() => Notification.requestPermission().then(() => refresh((n) => n + 1))}>Activer les alertes</Button>}
    </div>
  );
}
