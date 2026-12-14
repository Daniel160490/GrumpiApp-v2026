self.addEventListener('install', event => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('push', event => {
  const defaultTitle = 'Tienes nuevos avisos';
  const defaultBody = 'Abre la aplicación para consultar tus notificaciones.';
  let payload = {};
  try {
    if (event.data) {
      const data = event.data.json();
      if (data && typeof data === 'object' && !Array.isArray(data)) payload = data;
      else console.error('Invalid push payload');
    }
  } catch {
    console.error('Invalid push payload');
  }
  const title = typeof payload.title === 'string' ? payload.title.trim() : '';
  const body = typeof payload.body === 'string' ? payload.body.trim() : '';
  const genericTitle = !title || ['los grumpis', 'grumpis', 'grumpiapp'].includes(title.toLowerCase());
  let url = new URL('/menu', self.location.origin);
  if (typeof payload.url === 'string') {
    try {
      const requestedUrl = new URL(payload.url, self.location.origin);
      if (requestedUrl.origin === self.location.origin) url = requestedUrl;
      else console.error('Invalid push destination');
    } catch {
      console.error('Invalid push destination');
    }
  }
  event.waitUntil(self.registration.showNotification(
    genericTitle ? defaultTitle : title,
    {
      body: !body || body === 'Tienes novedades en la aplicación.' ? defaultBody : body,
      icon: '/assets/icons/icon-192.png',
      data: { url: url.href }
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
