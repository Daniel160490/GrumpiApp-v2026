import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../src/push-worker.js', import.meta.url), 'utf8');
const origin = 'https://app.example.test';
const title = 'Tienes nuevos avisos';
const body = 'Abre la aplicación para consultar tus notificaciones.';

function worker(clients = { matchAll: () => Promise.resolve([]), openWindow: () => Promise.resolve() }) {
  const handlers = {};
  const notifications = [];
  const errors = [];
  let skipped = false;
  const self = {
    location: { origin },
    addEventListener: (name, handler) => { handlers[name] = handler; },
    skipWaiting: () => { skipped = true; return Promise.resolve(); },
    registration: {
      showNotification: (notificationTitle, options) => {
        notifications.push({ title: notificationTitle, ...options });
        return Promise.resolve();
      }
    }
  };
  runInNewContext(source, {
    self, URL, console: { error: message => errors.push(message) }, clients
  });
  return {
    handlers, notifications, errors, skipped: () => skipped,
    async push(data) {
      let pending;
      handlers.push({ data, waitUntil: promise => { pending = promise; } });
      await pending;
      return notifications.at(-1);
    }
  };
}

test('displays the descriptive server payload without adding the application name', async () => {
  const instance = worker();
  const result = await instance.push({ json: () => ({ title, body, url: '/menu' }) });
  assert.equal(result.title, title);
  assert.equal(result.body, body);
  assert.equal(result.data.url, `${origin}/menu`);
  assert.equal(result.icon, '/assets/icons/icon-192.png');
});

test('uses descriptive fallbacks for legacy, empty and malformed payloads', async () => {
  const instance = worker();
  for (const data of [
    { json: () => ({ title: ' Los Grumpis ', body: 'Tienes novedades en la aplicación.' }) },
    { json: () => ({ title: 'Grumpis', body: '  ' }) },
    { json: () => ({ title: 'GrumpiApp' }) },
    { json: () => null },
    { json: () => { throw new SyntaxError('invalid JSON'); } },
    null
  ]) {
    const result = await instance.push(data);
    assert.equal(result.title, title);
    assert.equal(result.body, body);
    assert.equal(result.data.url, `${origin}/menu`);
  }
  assert.equal(instance.errors.length, 2);
});

test('preserves informative text and confines click destinations to the app', async () => {
  const instance = worker();
  const valid = await instance.push({
    json: () => ({ title: '  Nuevo aviso  ', body: '  Consulta la aplicación.  ', url: '/profile' })
  });
  assert.equal(valid.title, 'Nuevo aviso');
  assert.equal(valid.body, 'Consulta la aplicación.');
  assert.equal(valid.data.url, `${origin}/profile`);
  for (const url of ['https://outside.example.test/', 'http://[']) {
    const result = await instance.push({ json: () => ({ title, body, url }) });
    assert.equal(result.data.url, `${origin}/menu`);
  }
  assert.equal(instance.errors.length, 2);
});

test('activates an updated worker without waiting for open app windows to close', async () => {
  const instance = worker();
  let pending;
  instance.handlers.install({ waitUntil: promise => { pending = promise; } });
  await pending;
  assert.equal(instance.skipped(), true);
});

test('opens the notification destination in an existing app window', async () => {
  let destination;
  let focused = false;
  let closed = false;
  const instance = worker({
    matchAll: () => Promise.resolve([{
      url: `${origin}/profile`,
      navigate: url => {
        destination = url;
        return Promise.resolve({ focus: () => { focused = true; } });
      }
    }]),
    openWindow: () => { throw new Error('An existing window should be reused'); }
  });
  const notification = await instance.push({ json: () => ({ title, body, url: '/menu' }) });
  let pending;
  instance.handlers.notificationclick({
    notification: { data: notification.data, close: () => { closed = true; } },
    waitUntil: promise => { pending = promise; }
  });
  await pending;
  assert.equal(closed, true);
  assert.equal(destination, `${origin}/menu`);
  assert.equal(focused, true);
});
