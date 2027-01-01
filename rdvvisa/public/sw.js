// Reçoit les notifications de RdvVisa, même quand aucune page n'est ouverte. Ne garde aucune page en mémoire.
const REPEATS = 5;
const PAUSE_MS = 7000;
const pause = () => new Promise((resolve) => setTimeout(resolve, PAUSE_MS));

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  const { title = "RdvVisa", body = "", url = "/tableau-de-bord", tag = "rdvvisa", lang, alarm = false } = event.data?.json() ?? {};
  const show = () => self.registration.showNotification(title, {
    body, tag, lang, dir: lang === "ar" ? "rtl" : "ltr", renotify: true, requireInteraction: alarm,
    vibrate: alarm ? [400, 150, 400, 150, 800] : [200], icon: "/icone-192.png", badge: "/badge-96.png", data: { url },
  });
  event.waitUntil((async () => {
    await show();
    const pages = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const page of pages) page.postMessage("nouveau");
    // Un site ne peut pas faire sonner un appareil en boucle : on rejoue l'alerte jusqu'à ce qu'elle soit touchée ou fermée.
    for (let turn = 0; alarm && turn < REPEATS; turn++) {
      await pause();
      const [still, open] = await Promise.all([self.registration.getNotifications({ tag }), self.clients.matchAll({ type: "window" })]);
      if (!still.length || open.some((page) => page.visibilityState === "visible")) return;
      await show();
    }
  })());
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data.url, self.location.origin).href;
  event.waitUntil((async () => {
    const [open] = await self.clients.matchAll({ type: "window" });
    if (!open) return self.clients.openWindow(url);
    await open.focus();
    return open.navigate(url);
  })());
});
