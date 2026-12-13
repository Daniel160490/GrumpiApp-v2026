import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed, fakeAsync, flushMicrotasks } from '@angular/core/testing';
import { AuthService } from './auth.service';
import { API_BASE_URL } from './api-config';
import { NotificationService, StudentNotification } from './notification.service';

describe('NotificationService', () => {
  const session = signal<string | null>('first');
  let service: NotificationService;
  let http: HttpTestingController;
  const endpoint = `${API_BASE_URL}/notifications`;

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
    http.expectOne(`${endpoint}/push/public-key`).flush({ public_key: 'AQID' });
    flushMicrotasks();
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

  it('loads more notices using the cursor and marks an event as read', fakeAsync(() => {
    http.expectOne(`${endpoint}/preferences`).flush({ notifications_enabled: true });
    service.refresh();
    const notice: StudentNotification = { id: 10, tipo: 'objeto', titulo: 'Objeto', mensaje: 'Nuevo', destino: '/profile', blog_post_id: null, created_at: '2026-01-01', leida: false };
    http.expectOne(endpoint).flush({ notifications: [notice], unread_count: 1, next_before_id: 10 });
    service.loadMore();
    http.expectOne(`${endpoint}?before_id=10`).flush({ notifications: [{ ...notice, id: 9 }], unread_count: 1, next_before_id: null });
    expect(service.notifications().length).toBe(2);
    service.markRead(notice);
    http.expectOne(`${endpoint}/10/read`).flush({});
    http.expectOne(endpoint).flush({ notifications: [{ ...notice, leida: true }], unread_count: 0, next_before_id: null });
    expect(service.unreadCount()).toBe(0);
    session.set(null);
    TestBed.flushEffects();
  }));
});
