import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { effect, Injectable, signal } from '@angular/core';
import { firstValueFrom, Observable, Subscription, timeout, timer } from 'rxjs';
import { AuthService } from './auth.service';
import { API_BASE_URL } from './api-config';

export interface StudentNotification {
  id: number;
  tipo: 'blog' | 'grumpi' | 'objeto' | 'encargado';
  titulo: string;
  mensaje: string;
  destino: string;
  blog_post_id: number | null;
  created_at: string;
  leida: boolean;
}

interface NotificationPage {
  notifications: StudentNotification[];
  unread_count: number;
  next_before_id: number | null;
}

type PushFailure =
  | 'SETTINGS.PUSH_CONFIG_ERROR'
  | 'SETTINGS.PUSH_UNSUPPORTED'
  | 'SETTINGS.PUSH_KEY_LOAD_ERROR'
  | 'SETTINGS.PUSH_WORKER_ERROR'
  | 'SETTINGS.PUSH_SUBSCRIBE_ERROR'
  | 'SETTINGS.PUSH_SAVE_ERROR';

class PushSetupError extends Error {
  constructor(readonly messageKey: PushFailure) {
    super(messageKey);
  }
}

@Injectable({ providedIn: 'root' })
export class NotificationService {
  private readonly endpoint = `${API_BASE_URL}/notifications`;
  private poll?: Subscription;
  readonly enabled = signal<boolean | null>(null);
  readonly busy = signal(false);
  readonly pushActivating = signal(false);
  readonly error = signal<string | null>(null);
  readonly pushMessage = signal<string | null>(null);
  readonly notifications = signal<StudentNotification[]>([]);
  readonly unreadCount = signal(0);
  readonly nextBeforeId = signal<number | null>(null);
  readonly listError = signal(false);
  readonly listLoading = signal(false);
  readonly actionBusy = signal(false);
  readonly actionError = signal(false);
  private generation = 0;
  private revision = 0;
  private refreshPending = false;

  constructor(private readonly http: HttpClient, private readonly auth: AuthService) {
    effect(() => {
      const session = this.auth.studentSessionKey();
      this.generation++;
      this.poll?.unsubscribe();
      this.enabled.set(null);
      this.busy.set(false);
      this.pushActivating.set(false);
      this.error.set(null);
      this.pushMessage.set(null);
      this.notifications.set([]);
      this.unreadCount.set(0);
      this.nextBeforeId.set(null);
      this.listError.set(false);
      this.listLoading.set(false);
      this.actionBusy.set(false);
      this.actionError.set(false);
      this.refreshPending = false;
      if (session) {
        this.loadPreference(session);
        this.poll = timer(0, 60000).subscribe(() => this.refresh());
      }
    }, { allowSignalWrites: true });
  }

  loadPreference(session = this.auth.studentSessionKey()): void {
    if (!session) return;
    this.http.get<{ notifications_enabled: boolean }>(`${this.endpoint}/preferences`).subscribe({
      next: result => {
        if (session !== this.auth.studentSessionKey()) return;
        this.enabled.set(result.notifications_enabled);
        this.error.set(null);
      },
      error: () => {
        if (session === this.auth.studentSessionKey()) this.error.set('SETTINGS.NOTIFICATION_LOAD_ERROR');
      }
    });
  }

  async setEnabled(enabled: boolean): Promise<void> {
    const session = this.auth.studentSessionKey();
    if (this.busy()) return;
    if (!session) {
      this.error.set('SETTINGS.NOTIFICATION_SESSION_ERROR');
      return;
    }
    this.busy.set(true);
    this.pushActivating.set(enabled);
    this.error.set(null);
    this.pushMessage.set(null);
    let permission: NotificationPermission | 'error' = 'default';
    try {
      let unavailable: string | null = null;
      if (enabled) {
        try {
          unavailable = this.pushUnavailableReason();
        } catch (error) {
          console.error('No se pudo comprobar la compatibilidad con Web Push.', error);
          unavailable = 'SETTINGS.PUSH_UNSUPPORTED';
        }
      }
      if (enabled && !unavailable) {
        try {
          permission = await this.withTimeout(Notification.requestPermission(), 60000);
        } catch (error) {
          console.error('No se pudo solicitar el permiso de notificaciones.', error);
          permission = 'error';
        }
      }
      if (session !== this.auth.studentSessionKey()) return;
      const result = await firstValueFrom(this.http.put<{ notifications_enabled: boolean }>(
        `${this.endpoint}/preferences`, { notifications_enabled: enabled }
      ).pipe(timeout(15000)));
      if (session !== this.auth.studentSessionKey()) return;
      this.enabled.set(result.notifications_enabled);
      if (result.notifications_enabled !== enabled) {
        this.error.set('SETTINGS.NOTIFICATION_SAVE_ERROR');
        return;
      }
      if (enabled) {
        if (unavailable) {
          this.pushMessage.set(unavailable);
        } else if (permission === 'granted') {
          try {
            await this.registerPush(session);
            if (session === this.auth.studentSessionKey()) this.pushMessage.set('SETTINGS.PUSH_ENABLED');
          } catch (error) {
            console.error('No se pudo activar Web Push.', error);
            if (session === this.auth.studentSessionKey()) {
              this.pushMessage.set(error instanceof PushSetupError ? error.messageKey : 'SETTINGS.PUSH_ERROR');
            }
          }
        } else {
          this.pushMessage.set(permission === 'denied' ? 'SETTINGS.PUSH_DENIED'
            : permission === 'default' ? 'SETTINGS.PUSH_PERMISSION_DEFAULT' : 'SETTINGS.PUSH_PERMISSION_ERROR');
        }
      } else {
        try {
          await this.removePush(session);
        } catch (error) {
          console.error('No se pudo retirar la suscripción push.', error);
          if (session === this.auth.studentSessionKey()) this.pushMessage.set('SETTINGS.PUSH_REMOVE_ERROR');
        }
      }
      if (session === this.auth.studentSessionKey()) this.refresh();
    } catch (error) {
      console.error('No se pudo guardar la preferencia de notificaciones.', error);
      if (session === this.auth.studentSessionKey()) this.error.set('SETTINGS.NOTIFICATION_SAVE_ERROR');
    } finally {
      if (session === this.auth.studentSessionKey()) {
        this.busy.set(false);
        this.pushActivating.set(false);
      }
    }
  }

  refresh(): void {
    if (this.listLoading() || this.actionBusy()) {
      this.refreshPending = true;
      return;
    }
    this.loadPage(null);
  }

  loadMore(): void {
    const cursor = this.nextBeforeId();
    if (cursor !== null && !this.actionBusy()) this.loadPage(cursor);
  }

  markRead(notification: StudentNotification): void {
    if (!notification.leida) this.setRead(notification, true);
  }

  setRead(notification: StudentNotification, read: boolean): void {
    if (notification.leida === read) return;
    this.runAction(
      () => this.http.post<{ notification: StudentNotification }>(
        `${this.endpoint}/${notification.id}/${read ? 'read' : 'unread'}`, {}
      ),
      result => {
        const previous = this.notifications().find(item => item.id === notification.id);
        if (!previous) return;
        this.notifications.update(items => items.map(item => item.id === notification.id ? result.notification : item));
        if (previous.leida !== result.notification.leida) {
          this.unreadCount.update(count => Math.max(0, count + (result.notification.leida ? -1 : 1)));
        }
      }
    );
  }

  deleteNotification(notification: StudentNotification): void {
    this.runAction(
      () => this.http.delete<void>(`${this.endpoint}/${notification.id}`),
      () => {
        const previous = this.notifications().find(item => item.id === notification.id);
        this.notifications.update(items => items.filter(item => item.id !== notification.id));
        if (previous && !previous.leida) this.unreadCount.update(count => Math.max(0, count - 1));
      }
    );
  }

  deleteAll(): void {
    this.runAction(
      () => this.http.delete<{ deleted_count: number }>(this.endpoint),
      () => {
        this.notifications.set([]);
        this.unreadCount.set(0);
        this.nextBeforeId.set(null);
      }
    );
  }

  private runAction<T>(request: () => Observable<T>, onSuccess: (result: T) => void): void {
    const session = this.auth.studentSessionKey();
    if (!session || this.actionBusy()) return;
    const generation = this.generation;
    this.actionBusy.set(true);
    this.actionError.set(false);
    request().subscribe({
      next: result => {
        if (generation !== this.generation || session !== this.auth.studentSessionKey()) return;
        this.revision++;
        onSuccess(result);
        this.actionBusy.set(false);
        this.flushPendingRefresh();
      },
      error: () => {
        if (generation !== this.generation || session !== this.auth.studentSessionKey()) return;
        this.actionBusy.set(false);
        this.actionError.set(true);
        this.flushPendingRefresh();
      }
    });
  }

  private loadPage(cursor: number | null): void {
    const session = this.auth.studentSessionKey();
    if (!session || this.listLoading()) return;
    const generation = this.generation;
    const revision = this.revision;
    this.listLoading.set(true);
    const params: Record<string, string> = cursor === null ? {} : { before_id: String(cursor) };
    this.http.get<NotificationPage>(this.endpoint, { params }).subscribe({
      next: page => {
        if (generation !== this.generation || session !== this.auth.studentSessionKey()) return;
        if (revision !== this.revision || this.actionBusy()) {
          this.listLoading.set(false);
          this.refreshPending = true;
          if (!this.actionBusy()) this.flushPendingRefresh();
          return;
        }
        this.notifications.update(current => cursor === null ? page.notifications : [...current, ...page.notifications]);
        this.unreadCount.set(page.unread_count);
        this.nextBeforeId.set(page.next_before_id);
        this.listError.set(false);
        this.listLoading.set(false);
        this.flushPendingRefresh();
      },
      error: () => {
        if (generation !== this.generation || session !== this.auth.studentSessionKey()) return;
        this.listError.set(true);
        this.listLoading.set(false);
        this.flushPendingRefresh();
      }
    });
  }

  private flushPendingRefresh(): void {
    if (this.refreshPending) {
      this.refreshPending = false;
      this.refresh();
    }
  }

  private pushUnavailableReason(): string | null {
    const ios = /iPad|iPhone|iPod/i.test(navigator.userAgent)
      || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    if (ios) {
      const standalone = ('standalone' in navigator && navigator.standalone === true)
        || (typeof window.matchMedia === 'function' && window.matchMedia('(display-mode: standalone)').matches);
      if (!standalone) return 'SETTINGS.PUSH_IOS_INSTALL';
    }
    if (!window.isSecureContext) return 'SETTINGS.PUSH_SECURE_CONTEXT';
    if (!('serviceWorker' in navigator)) return 'SETTINGS.PUSH_WORKER_UNAVAILABLE';
    if (!('Notification' in window) || !('PushManager' in window)) return 'SETTINGS.PUSH_UNSUPPORTED';
    return null;
  }

  private async registerPush(session: string): Promise<void> {
    let publicKey: string;
    try {
      const result = await firstValueFrom(
        this.http.get<{ public_key: string }>(`${this.endpoint}/push/public-key`).pipe(timeout(15000))
      );
      publicKey = result?.public_key;
    } catch (error) {
      throw new PushSetupError(this.isPushNotConfigured(error)
        ? 'SETTINGS.PUSH_CONFIG_ERROR' : 'SETTINGS.PUSH_KEY_LOAD_ERROR');
    }
    if (session !== this.auth.studentSessionKey()) return;
    let key: Uint8Array;
    try {
      key = this.decodeKey(publicKey);
      if (!window.crypto?.subtle) throw new PushSetupError('SETTINGS.PUSH_UNSUPPORTED');
      await this.withTimeout(crypto.subtle.importKey(
        'raw', key, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']
      ));
    } catch (error) {
      throw error instanceof PushSetupError ? error : new PushSetupError('SETTINGS.PUSH_CONFIG_ERROR');
    }
    if (session !== this.auth.studentSessionKey()) return;
    let registration: ServiceWorkerRegistration;
    try {
      registration = await this.withTimeout(
        navigator.serviceWorker.register(new URL('push-worker.js', document.baseURI).toString())
      );
      const activeRegistration = await this.waitForWorker();
      if (activeRegistration.scope !== registration.scope) throw new Error('Unexpected service worker scope');
      if (!registration.pushManager) throw new Error('PushManager unavailable');
    } catch {
      throw new PushSetupError('SETTINGS.PUSH_WORKER_ERROR');
    }
    if (session !== this.auth.studentSessionKey()) return;
    let subscription: PushSubscription | null;
    try {
      subscription = await this.withTimeout(registration.pushManager.getSubscription());
    } catch {
      throw new PushSetupError('SETTINGS.PUSH_SUBSCRIBE_ERROR');
    }
    if (session !== this.auth.studentSessionKey()) return;
    if (subscription && !this.sameKey(subscription.options.applicationServerKey, key)) {
      try {
        await firstValueFrom(this.http.delete(`${this.endpoint}/push/subscription`, {
          body: { endpoint: subscription.endpoint }
        }).pipe(timeout(15000)));
      } catch (error) {
        throw new PushSetupError(this.isPushNotConfigured(error)
          ? 'SETTINGS.PUSH_CONFIG_ERROR' : 'SETTINGS.PUSH_SAVE_ERROR');
      }
      if (session !== this.auth.studentSessionKey()) return;
      try {
        if (!await this.withTimeout(subscription.unsubscribe())) throw new Error('Unable to remove previous push subscription');
      } catch {
        throw new PushSetupError('SETTINGS.PUSH_SUBSCRIBE_ERROR');
      }
      subscription = null;
    }
    if (session !== this.auth.studentSessionKey()) return;
    try {
      subscription ??= await this.withTimeout(
        registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key })
      );
    } catch {
      throw new PushSetupError('SETTINGS.PUSH_SUBSCRIBE_ERROR');
    }
    if (session !== this.auth.studentSessionKey()) return;
    try {
      await firstValueFrom(
        this.http.put(`${this.endpoint}/push/subscription`, subscription.toJSON()).pipe(timeout(15000))
      );
    } catch (error) {
      throw new PushSetupError(this.isPushNotConfigured(error)
        ? 'SETTINGS.PUSH_CONFIG_ERROR' : 'SETTINGS.PUSH_SAVE_ERROR');
    }
  }

  private isPushNotConfigured(error: unknown): boolean {
    return error instanceof HttpErrorResponse
      && error.status === 503 && error.error?.error?.code === 'PUSH_NOT_CONFIGURED';
  }

  private async waitForWorker(): Promise<ServiceWorkerRegistration> {
    return this.withTimeout(navigator.serviceWorker.ready);
  }

  private async withTimeout<T>(operation: Promise<T>, delay = 10000): Promise<T> {
    let timeout: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([
        operation,
        new Promise<never>((_, reject) => {
          timeout = setTimeout(() => reject(new Error('Push operation timeout')), delay);
        })
      ]);
    } finally {
      if (timeout !== undefined) clearTimeout(timeout);
    }
  }

  private async removePush(session: string): Promise<void> {
    if (!('serviceWorker' in navigator)) return;
    const registration = await this.withTimeout(
      navigator.serviceWorker.getRegistration(new URL('push-worker.js', document.baseURI).toString())
    );
    const subscription = registration ? await this.withTimeout(registration.pushManager.getSubscription()) : null;
    if (!subscription || session !== this.auth.studentSessionKey()) return;
    await firstValueFrom(this.http.delete(`${this.endpoint}/push/subscription`, {
      body: { endpoint: subscription.endpoint }
    }).pipe(timeout(15000)));
    if (!await this.withTimeout(subscription.unsubscribe())) throw new Error('Unable to remove push subscription');
  }

  private decodeKey(value: string): Uint8Array {
    if (typeof value !== 'string') {
      throw new Error('Invalid VAPID public key');
    }
    value = value.replace(/\s/g, '');
    if (!/^[A-Za-z0-9_-]+={0,2}$/.test(value)) {
      throw new Error('Invalid VAPID public key');
    }
    const normalized = value.replace(/-/g, '+').replace(/_/g, '/');
    const binary = atob(normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '='));
    const key = Uint8Array.from(binary, char => char.charCodeAt(0));
    if (key.length !== 65 || key[0] !== 4) throw new Error('Invalid VAPID public key');
    return key;
  }

  private sameKey(existing: ArrayBuffer | null, expected: Uint8Array): boolean {
    if (!existing) return false;
    const bytes = new Uint8Array(existing);
    return bytes.length === expected.length && bytes.every((value, index) => value === expected[index]);
  }
}
