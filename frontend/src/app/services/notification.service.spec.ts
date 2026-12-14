import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed, fakeAsync, flushMicrotasks, tick } from '@angular/core/testing';
import { AuthService } from './auth.service';
import { API_BASE_URL } from './api-config';
import { NotificationService, StudentNotification } from './notification.service';

describe('NotificationService', () => {
  const session = signal<string | null>('first');
  let service: NotificationService;
  let http: HttpTestingController;
  let importKey: jasmine.Spy;
  const endpoint = `${API_BASE_URL}/notifications`;
  const vapidKey = btoa(String.fromCharCode(4, ...Array(64).fill(1)))
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

  beforeEach(() => {
    session.set('first');
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(), provideHttpClientTesting(),
        { provide: AuthService, useValue: { studentSessionKey: session } }
      ]
    });
    http = TestBed.inject(HttpTestingController);
    service = TestBed.inject(NotificationService);
    importKey = spyOn(window.crypto.subtle, 'importKey').and.resolveTo({} as CryptoKey);
    TestBed.flushEffects();
  });

  afterEach(() => {
    session.set(null);
    TestBed.flushEffects();
    http.verify();
  });

  it('loads the preference and events and clears them for another student', fakeAsync(() => {
    http.expectOne(`${endpoint}/preferences`).flush({ notifications_enabled: true });
    service.refresh();
    const oldRequest = http.expectOne(endpoint);
    session.set('second');
    TestBed.flushEffects();
    expect(service.enabled()).toBeNull();
    expect(service.notifications()).toEqual([]);
    oldRequest.flush({ notifications: [{ id: 1 }], unread_count: 1, next_before_id: null });
    expect(service.unreadCount()).toBe(0);
    http.expectOne(`${endpoint}/preferences`).flush({ notifications_enabled: false });
    service.refresh();
    http.expectOne(endpoint).flush({ notifications: [], unread_count: 0, next_before_id: null });
    expect(service.enabled()).toBeFalse();
    session.set(null);
    TestBed.flushEffects();
  }));

  it('persists disabling and retains the previous preference on an error', fakeAsync(() => {
    http.expectOne(`${endpoint}/preferences`).flush({ notifications_enabled: true });
    service.refresh();
    http.expectOne(endpoint).flush({ notifications: [], unread_count: 0, next_before_id: null });
    void service.setEnabled(false);
    const save = http.expectOne(`${endpoint}/preferences`);
    expect(save.request.method).toBe('PUT');
    expect(save.request.body).toEqual({ notifications_enabled: false });
    save.flush({ error: 'offline' }, { status: 500, statusText: 'Error' });
    flushMicrotasks();
    expect(service.enabled()).toBeTrue();
    expect(service.error()).toBe('SETTINGS.NOTIFICATION_SAVE_ERROR');
    session.set(null);
    TestBed.flushEffects();
  }));

  it('registers a browser subscription after permission and preference are granted', fakeAsync(() => {
    http.expectOne(`${endpoint}/preferences`).flush({ notifications_enabled: false });
    spyOn(Notification, 'requestPermission').and.resolveTo('granted');
    const subscription = jasmine.createSpyObj<PushSubscription>('PushSubscription', ['toJSON', 'unsubscribe']);
    subscription.toJSON.and.returnValue({
      endpoint: 'https://fcm.googleapis.com/fcm/send/test',
      keys: { p256dh: 'public', auth: 'auth' }
    });
    const manager = jasmine.createSpyObj<PushManager>('PushManager', ['getSubscription', 'subscribe']);
    manager.getSubscription.and.resolveTo(null);
    manager.subscribe.and.resolveTo(subscription);
    const registration = jasmine.createSpyObj<ServiceWorkerRegistration>('ServiceWorkerRegistration', ['unregister'], { pushManager: manager });
    spyOn(navigator.serviceWorker, 'register').and.resolveTo(registration);
    spyOnProperty(navigator.serviceWorker, 'ready', 'get').and.returnValue(Promise.resolve(registration));
    void service.setEnabled(true);
    flushMicrotasks();
    http.expectOne(`${endpoint}/preferences`).flush({ notifications_enabled: true });
    flushMicrotasks();
    http.expectOne(`${endpoint}/push/public-key`).flush({
      public_key: ` \n${vapidKey.slice(0, 20)} \r\n${vapidKey.slice(20)} \t`
    });
    flushMicrotasks();
    const options = manager.subscribe.calls.mostRecent().args[0];
    expect(options?.userVisibleOnly).toBeTrue();
    expect(options?.applicationServerKey).toEqual(
      Uint8Array.from([4, ...Array(64).fill(1)])
    );
    expect(importKey).toHaveBeenCalled();
    const request = http.expectOne(`${endpoint}/push/subscription`);
    expect(request.request.body).toEqual(subscription.toJSON());
    request.flush({ registered: true });
    flushMicrotasks();
    expect(service.enabled()).toBeTrue();
    expect(service.pushMessage()).toBe('SETTINGS.PUSH_ENABLED');
    http.expectOne(endpoint).flush({ notifications: [], unread_count: 0, next_before_id: null });
    session.set(null);
    TestBed.flushEffects();
  }));

  it('accepts a real P-256 VAPID public key before subscribing', async () => {
    http.expectOne(`${endpoint}/preferences`).flush({ notifications_enabled: false });
    importKey.and.callThrough();
    const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
    const raw = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
    const publicKey = btoa(String.fromCharCode(...raw)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    spyOn(Notification, 'requestPermission').and.resolveTo('granted');
    let subscribed!: () => void;
    const subscriptionStarted = new Promise<void>(resolve => { subscribed = resolve; });
    const subscription = jasmine.createSpyObj<PushSubscription>('PushSubscription', ['toJSON']);
    subscription.toJSON.and.returnValue({ endpoint: 'https://fcm.googleapis.com/fcm/send/test' });
    const manager = jasmine.createSpyObj<PushManager>('PushManager', ['getSubscription', 'subscribe']);
    manager.getSubscription.and.resolveTo(null);
    manager.subscribe.and.callFake(() => {
      subscribed();
      return Promise.resolve(subscription);
    });
    const registration = jasmine.createSpyObj<ServiceWorkerRegistration>(
      'ServiceWorkerRegistration', ['unregister'], { pushManager: manager }
    );
    spyOn(navigator.serviceWorker, 'register').and.resolveTo(registration);
    spyOnProperty(navigator.serviceWorker, 'ready', 'get').and.returnValue(Promise.resolve(registration));
    const activation = service.setEnabled(true);
    await new Promise<void>(resolve => setTimeout(resolve, 0));
    http.expectOne(`${endpoint}/preferences`).flush({ notifications_enabled: true });
    await Promise.resolve();
    http.expectOne(`${endpoint}/push/public-key`).flush({ public_key: publicKey });
    await subscriptionStarted;
    await new Promise<void>(resolve => setTimeout(resolve, 0));
    http.expectOne(`${endpoint}/push/subscription`).flush({ registered: true });
    await activation;
    expect(service.pushMessage()).toBe('SETTINGS.PUSH_ENABLED');
    http.match(endpoint).forEach(item => item.flush({ notifications: [], unread_count: 0, next_before_id: null }));
    http.match(endpoint).forEach(item => item.flush({ notifications: [], unread_count: 0, next_before_id: null }));
  });

  it('keeps in-app notices enabled if the browser permission is denied', fakeAsync(() => {
    http.expectOne(`${endpoint}/preferences`).flush({ notifications_enabled: false });
    spyOn(Notification, 'requestPermission').and.resolveTo('denied');
    void service.setEnabled(true);
    flushMicrotasks();
    http.expectOne(`${endpoint}/preferences`).flush({ notifications_enabled: true });
    flushMicrotasks();
    expect(service.enabled()).toBeTrue();
    expect(service.pushMessage()).toBe('SETTINGS.PUSH_DENIED');
    http.expectNone(`${endpoint}/push/subscription`);
    http.expectOne(endpoint).flush({ notifications: [], unread_count: 0, next_before_id: null });
    session.set(null);
    TestBed.flushEffects();
  }));

  it('explains the iPhone home-screen requirement without requesting push permission', fakeAsync(() => {
    http.expectOne(`${endpoint}/preferences`).flush({ notifications_enabled: false });
    spyOnProperty(navigator, 'userAgent', 'get').and.returnValue('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0)');
    spyOn(window, 'matchMedia').and.returnValue({ matches: false } as MediaQueryList);
    const permission = spyOn(Notification, 'requestPermission');
    void service.setEnabled(true);
    http.expectOne(`${endpoint}/preferences`).flush({ notifications_enabled: true });
    flushMicrotasks();
    expect(permission).not.toHaveBeenCalled();
    expect(service.enabled()).toBeTrue();
    expect(service.pushMessage()).toBe('SETTINGS.PUSH_IOS_INSTALL');
    http.expectOne(endpoint).flush({ notifications: [], unread_count: 0, next_before_id: null });
    session.set(null);
    TestBed.flushEffects();
  }));

  it('keeps in-app notices active if checking browser capabilities fails', fakeAsync(() => {
    http.expectOne(`${endpoint}/preferences`).flush({ notifications_enabled: false });
    spyOn(console, 'error');
    spyOnProperty(navigator, 'userAgent', 'get').and.returnValue('Mozilla/5.0 (iPhone)');
    spyOn(window, 'matchMedia').and.throwError('unavailable');
    void service.setEnabled(true);
    http.expectOne(`${endpoint}/preferences`).flush({ notifications_enabled: true });
    flushMicrotasks();
    expect(service.enabled()).toBeTrue();
    expect(service.pushMessage()).toBe('SETTINGS.PUSH_UNSUPPORTED');
    expect(service.busy()).toBeFalse();
    http.expectOne(endpoint).flush({ notifications: [], unread_count: 0, next_before_id: null });
  }));

  it('reports absent VAPID configuration while continuing to load in-app notices', fakeAsync(() => {
    http.expectOne(`${endpoint}/preferences`).flush({ notifications_enabled: false });
    spyOn(console, 'error');
    spyOn(Notification, 'requestPermission').and.resolveTo('granted');
    void service.setEnabled(true);
    flushMicrotasks();
    http.expectOne(`${endpoint}/preferences`).flush({ notifications_enabled: true });
    flushMicrotasks();
    http.expectOne(`${endpoint}/push/public-key`).flush(
      { error: { code: 'PUSH_NOT_CONFIGURED' } }, { status: 503, statusText: 'Unavailable' }
    );
    flushMicrotasks();
    expect(service.pushMessage()).toBe('SETTINGS.PUSH_CONFIG_ERROR');
    expect(service.enabled()).toBeTrue();
    http.expectOne(endpoint).flush({ notifications: [], unread_count: 2, next_before_id: null });
    expect(service.unreadCount()).toBe(2);
    session.set(null);
    TestBed.flushEffects();
  }));

  it('rejects a malformed public key before registering a worker', fakeAsync(() => {
    http.expectOne(`${endpoint}/preferences`).flush({ notifications_enabled: false });
    spyOn(console, 'error');
    spyOn(Notification, 'requestPermission').and.resolveTo('granted');
    const register = spyOn(navigator.serviceWorker, 'register');
    void service.setEnabled(true);
    flushMicrotasks();
    http.expectOne(`${endpoint}/preferences`).flush({ notifications_enabled: true });
    flushMicrotasks();
    http.expectOne(`${endpoint}/push/public-key`).flush({ public_key: 'AQID' });
    flushMicrotasks();
    expect(register).not.toHaveBeenCalled();
    expect(service.pushMessage()).toBe('SETTINGS.PUSH_CONFIG_ERROR');
    expect(service.enabled()).toBeTrue();
    http.expectOne(endpoint).flush({ notifications: [], unread_count: 0, next_before_id: null });
    session.set(null);
    TestBed.flushEffects();
  }));

  it('rejects a point that is not a valid P-256 public key', fakeAsync(() => {
    http.expectOne(`${endpoint}/preferences`).flush({ notifications_enabled: false });
    spyOn(console, 'error');
    spyOn(Notification, 'requestPermission').and.resolveTo('granted');
    importKey.and.rejectWith(new Error('invalid point'));
    const register = spyOn(navigator.serviceWorker, 'register');
    void service.setEnabled(true);
    flushMicrotasks();
    http.expectOne(`${endpoint}/preferences`).flush({ notifications_enabled: true });
    flushMicrotasks();
    http.expectOne(`${endpoint}/push/public-key`).flush({ public_key: vapidKey });
    flushMicrotasks();
    expect(register).not.toHaveBeenCalled();
    expect(service.pushMessage()).toBe('SETTINGS.PUSH_CONFIG_ERROR');
    expect(service.busy()).toBeFalse();
    http.expectOne(endpoint).flush({ notifications: [], unread_count: 0, next_before_id: null });
  }));

  it('reports a stalled key request and allows another attempt', fakeAsync(() => {
    http.expectOne(`${endpoint}/preferences`).flush({ notifications_enabled: false });
    spyOn(console, 'error');
    spyOn(Notification, 'requestPermission').and.resolveTo('granted');
    void service.setEnabled(true);
    flushMicrotasks();
    http.expectOne(`${endpoint}/preferences`).flush({ notifications_enabled: true });
    flushMicrotasks();
    const request = http.expectOne(`${endpoint}/push/public-key`);
    tick(15000);
    expect(request.cancelled).toBeTrue();
    expect(service.pushMessage()).toBe('SETTINGS.PUSH_KEY_LOAD_ERROR');
    expect(service.busy()).toBeFalse();
    http.match(endpoint).forEach(item => item.flush({ notifications: [], unread_count: 0, next_before_id: null }));
    http.match(endpoint).forEach(item => item.flush({ notifications: [], unread_count: 0, next_before_id: null }));
  }));

  it('distinguishes service-worker and server subscription failures', fakeAsync(() => {
    http.expectOne(`${endpoint}/preferences`).flush({ notifications_enabled: false });
    spyOn(console, 'error');
    spyOn(Notification, 'requestPermission').and.resolveTo('granted');
    const register = spyOn(navigator.serviceWorker, 'register').and.rejectWith(new Error('worker'));
    void service.setEnabled(true);
    flushMicrotasks();
    http.expectOne(`${endpoint}/preferences`).flush({ notifications_enabled: true });
    flushMicrotasks();
    http.expectOne(`${endpoint}/push/public-key`).flush({ public_key: vapidKey });
    flushMicrotasks();
    expect(service.pushMessage()).toBe('SETTINGS.PUSH_WORKER_ERROR');
    http.expectOne(endpoint).flush({ notifications: [], unread_count: 0, next_before_id: null });

    const subscription = jasmine.createSpyObj<PushSubscription>('PushSubscription', ['toJSON']);
    subscription.toJSON.and.returnValue({ endpoint: 'https://fcm.googleapis.com/fcm/send/test' });
    const manager = jasmine.createSpyObj<PushManager>('PushManager', ['getSubscription', 'subscribe']);
    manager.getSubscription.and.resolveTo(null);
    manager.subscribe.and.resolveTo(subscription);
    const registration = jasmine.createSpyObj<ServiceWorkerRegistration>('ServiceWorkerRegistration', ['unregister'], { pushManager: manager });
    register.and.resolveTo(registration);
    spyOnProperty(navigator.serviceWorker, 'ready', 'get').and.returnValue(Promise.resolve(registration));
    void service.setEnabled(true);
    flushMicrotasks();
    http.expectOne(`${endpoint}/preferences`).flush({ notifications_enabled: true });
    flushMicrotasks();
    http.expectOne(`${endpoint}/push/public-key`).flush({ public_key: vapidKey });
    flushMicrotasks();
    http.expectOne(`${endpoint}/push/subscription`).flush({}, { status: 500, statusText: 'Error' });
    flushMicrotasks();
    expect(service.pushMessage()).toBe('SETTINGS.PUSH_SAVE_ERROR');
    expect(service.enabled()).toBeTrue();
    http.expectOne(endpoint).flush({ notifications: [], unread_count: 0, next_before_id: null });
    session.set(null);
    TestBed.flushEffects();
  }));

  it('distinguishes a dismissed permission request from a denial', fakeAsync(() => {
    http.expectOne(`${endpoint}/preferences`).flush({ notifications_enabled: false });
    spyOn(Notification, 'requestPermission').and.resolveTo('default');
    void service.setEnabled(true);
    flushMicrotasks();
    http.expectOne(`${endpoint}/preferences`).flush({ notifications_enabled: true });
    flushMicrotasks();
    expect(service.pushMessage()).toBe('SETTINGS.PUSH_PERMISSION_DEFAULT');
    expect(service.enabled()).toBeTrue();
    http.expectOne(endpoint).flush({ notifications: [], unread_count: 0, next_before_id: null });
    session.set(null);
    TestBed.flushEffects();
  }));

  it('reports a permission request that never completes without disabling in-app notices', fakeAsync(() => {
    http.expectOne(`${endpoint}/preferences`).flush({ notifications_enabled: false });
    spyOn(console, 'error');
    spyOn(Notification, 'requestPermission').and.returnValue(new Promise(() => undefined));
    void service.setEnabled(true);
    expect(service.pushActivating()).toBeTrue();
    tick(60000);
    http.expectOne(`${endpoint}/preferences`).flush({ notifications_enabled: true });
    flushMicrotasks();
    expect(service.enabled()).toBeTrue();
    expect(service.busy()).toBeFalse();
    expect(service.pushMessage()).toBe('SETTINGS.PUSH_PERMISSION_ERROR');
    http.match(endpoint).forEach(item => item.flush({ notifications: [], unread_count: 0, next_before_id: null }));
    http.match(endpoint).forEach(item => item.flush({ notifications: [], unread_count: 0, next_before_id: null }));
  }));

  it('reports an unavailable push manager and a failed browser subscription separately', fakeAsync(() => {
    http.expectOne(`${endpoint}/preferences`).flush({ notifications_enabled: false });
    spyOn(console, 'error');
    spyOn(Notification, 'requestPermission').and.resolveTo('granted');
    const manager = jasmine.createSpyObj<PushManager>('PushManager', ['getSubscription', 'subscribe']);
    manager.getSubscription.and.resolveTo(null);
    manager.subscribe.and.rejectWith(new Error('browser'));
    const workerWithoutPush = jasmine.createSpyObj<ServiceWorkerRegistration>(
      'ServiceWorkerRegistration', ['unregister'], { pushManager: undefined }
    );
    const worker = jasmine.createSpyObj<ServiceWorkerRegistration>(
      'ServiceWorkerRegistration', ['unregister'], { pushManager: manager }
    );
    const register = spyOn(navigator.serviceWorker, 'register').and.resolveTo(workerWithoutPush);
    const ready = spyOnProperty(navigator.serviceWorker, 'ready', 'get').and.returnValue(Promise.resolve(workerWithoutPush));
    void service.setEnabled(true);
    flushMicrotasks();
    http.expectOne(`${endpoint}/preferences`).flush({ notifications_enabled: true });
    flushMicrotasks();
    http.expectOne(`${endpoint}/push/public-key`).flush({ public_key: vapidKey });
    flushMicrotasks();
    expect(service.pushMessage()).toBe('SETTINGS.PUSH_WORKER_ERROR');
    http.expectOne(endpoint).flush({ notifications: [], unread_count: 0, next_before_id: null });
    register.and.resolveTo(worker);
    ready.and.returnValue(Promise.resolve(worker));
    void service.setEnabled(true);
    flushMicrotasks();
    http.expectOne(`${endpoint}/preferences`).flush({ notifications_enabled: true });
    flushMicrotasks();
    http.expectOne(`${endpoint}/push/public-key`).flush({ public_key: vapidKey });
    flushMicrotasks();
    expect(service.pushMessage()).toBe('SETTINGS.PUSH_SUBSCRIBE_ERROR');
    expect(service.enabled()).toBeTrue();
    http.expectOne(endpoint).flush({ notifications: [], unread_count: 0, next_before_id: null });
    session.set(null);
    TestBed.flushEffects();
  }));

  it('loads more notices using the cursor and marks an event as read', fakeAsync(() => {
    http.expectOne(`${endpoint}/preferences`).flush({ notifications_enabled: true });
    service.refresh();
    const notice: StudentNotification = { id: 10, tipo: 'objeto', titulo: 'Objeto', mensaje: 'Nuevo', destino: '/profile', blog_post_id: null, created_at: '2026-01-01', leida: false };
    http.expectOne(endpoint).flush({ notifications: [notice], unread_count: 1, next_before_id: 10 });
    service.loadMore();
    http.expectOne(`${endpoint}?before_id=10`).flush({ notifications: [{ ...notice, id: 9 }], unread_count: 1, next_before_id: null });
    expect(service.notifications().length).toBe(2);
    service.markRead(notice);
    http.expectOne(`${endpoint}/10/read`).flush({ notification: { ...notice, leida: true } });
    expect(service.notifications().length).toBe(2);
    expect(service.unreadCount()).toBe(0);
    session.set(null);
    TestBed.flushEffects();
  }));

  it('marks notices unread and deletes individual or all notices only after success', fakeAsync(() => {
    http.expectOne(`${endpoint}/preferences`).flush({ notifications_enabled: false });
    service.refresh();
    const notice: StudentNotification = { id: 10, tipo: 'objeto', titulo: 'Objeto', mensaje: 'Nuevo', destino: '/profile', blog_post_id: null, created_at: '2026-01-01', leida: true };
    http.expectOne(endpoint).flush({ notifications: [notice, { ...notice, id: 9, leida: false }], unread_count: 1, next_before_id: 9 });
    service.setRead(notice, false);
    const unread = http.expectOne(`${endpoint}/10/unread`);
    expect(unread.request.method).toBe('POST');
    expect(service.notifications()[0].leida).toBeTrue();
    unread.flush({ notification: { ...notice, leida: false } });
    expect(service.notifications()[0].leida).toBeFalse();
    expect(service.unreadCount()).toBe(2);

    service.deleteNotification(service.notifications()[0]);
    const deletion = http.expectOne(`${endpoint}/10`);
    expect(deletion.request.method).toBe('DELETE');
    deletion.flush(null, { status: 204, statusText: 'No Content' });
    expect(service.notifications().map(item => item.id)).toEqual([9]);
    expect(service.unreadCount()).toBe(1);

    service.deleteAll();
    const all = http.expectOne(endpoint);
    expect(all.request.method).toBe('DELETE');
    all.flush({ deleted_count: 3 });
    expect(service.notifications()).toEqual([]);
    expect(service.unreadCount()).toBe(0);
    expect(service.nextBeforeId()).toBeNull();
    session.set(null);
    TestBed.flushEffects();
  }));

  it('preserves state on failure and does not apply an old session response', fakeAsync(() => {
    http.expectOne(`${endpoint}/preferences`).flush({ notifications_enabled: true });
    service.refresh();
    const notice: StudentNotification = { id: 10, tipo: 'objeto', titulo: 'Objeto', mensaje: 'Nuevo', destino: '/profile', blog_post_id: null, created_at: '2026-01-01', leida: false };
    http.expectOne(endpoint).flush({ notifications: [notice], unread_count: 1, next_before_id: null });
    service.deleteNotification(notice);
    service.refresh();
    http.expectOne(`${endpoint}/10`).flush({}, { status: 500, statusText: 'Error' });
    expect(service.actionError()).toBeTrue();
    expect(service.notifications()).toEqual([notice]);
    http.expectOne(endpoint).flush({ notifications: [notice], unread_count: 1, next_before_id: null });
    service.deleteAll();
    const oldRequest = http.expectOne(endpoint);
    session.set('second');
    TestBed.flushEffects();
    oldRequest.flush({ deleted_count: 1 });
    expect(service.notifications()).toEqual([]);
    expect(service.actionBusy()).toBeFalse();
    http.expectOne(`${endpoint}/preferences`).flush({ notifications_enabled: true });
    session.set(null);
    TestBed.flushEffects();
  }));

  it('discards a stale list response when deletion finishes first', fakeAsync(() => {
    http.expectOne(`${endpoint}/preferences`).flush({ notifications_enabled: true });
    const notice: StudentNotification = { id: 10, tipo: 'objeto', titulo: 'Objeto', mensaje: 'Nuevo', destino: '/profile', blog_post_id: null, created_at: '2026-01-01', leida: false };
    service.refresh();
    http.expectOne(endpoint).flush({ notifications: [notice], unread_count: 1, next_before_id: null });
    service.refresh();
    const stale = http.expectOne(endpoint);
    service.deleteAll();
    http.expectOne(endpoint).flush({ deleted_count: 1 });
    stale.flush({ notifications: [notice], unread_count: 1, next_before_id: null });
    expect(service.notifications()).toEqual([]);
    http.expectOne(endpoint).flush({ notifications: [], unread_count: 0, next_before_id: null });
    expect(service.unreadCount()).toBe(0);
    session.set(null);
    TestBed.flushEffects();
  }));
});
