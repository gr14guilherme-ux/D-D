// GR14 Service Worker — Push Notifications
self.addEventListener("push", (event) => {
  let data = { title: "GR14", body: "¡Hora de entrenar!" };
  try {
    if (event.data) {
      data = event.data.json();
    }
  } catch (_) {}

  event.waitUntil(
    self.registration.showNotification(data.title || "GR14", {
      body: data.body,
      icon: "/logo-gr14.png",
      badge: "/logo-gr14.png",
      tag: "gr14-daily",
      renotify: true,
      vibrate: [200, 100, 200],
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((clientList) => {
        for (const client of clientList) {
          if (client.url && "focus" in client) {
            return client.focus();
          }
        }
        if (clients.openWindow) {
          return clients.openWindow("/");
        }
      })
  );
});
