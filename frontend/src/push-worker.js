self.addEventListener('push', event => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch (error) {
    console.error('Invalid push payload', error);
  }
  const url = new URL(typeof payload.url === 'string' ? payload.url : '/menu', self.location.origin);
  event.waitUntil(self.registration.showNotification(
    typeof payload.title === 'string' ? payload.title : 'Los Grumpis',
    {
      body: typeof payload.body === 'string' ? payload.body : 'Tienes novedades en la aplicación.',
      icon: '/assets/icons/icon-192.png',
      data: { url: url.origin === self.location.origin ? url.href : new URL('/menu', self.location.origin).href }
    }
  ));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(windows => {
    const target = event.notification.data.url;
    const existing = windows.find(client => new URL(client.url).origin === self.location.origin);
    return existing ? existing.navigate(target).then(client => client && client.focus()) : clients.openWindow(target);
  }));
});
