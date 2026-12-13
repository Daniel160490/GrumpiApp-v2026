import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { of, Subject, throwError } from 'rxjs';
import { StudentMenuComponent } from './student-menu.component';
import { StudentService } from '../../services/student.service';
import { AuthService } from '../../services/auth.service';
import { BlogService } from '../../services/blog.service';
import { NotificationService, StudentNotification } from '../../services/notification.service';
import { ConfirmationService } from '../../shared/confirmation.service';
import { expectDarkContrast } from '../../shared/theme-contrast-testing';

describe('StudentMenuComponent', () => {
  let fixture: ComponentFixture<StudentMenuComponent>;
  let blog: jasmine.SpyObj<BlogService>;
  let readChanges: Subject<void>;
  const notificationsEnabled = signal(true);
  const session = signal<string | null>('student-token');
  let notices: jasmine.SpyObj<Pick<NotificationService, 'refresh' | 'setRead' | 'deleteNotification' | 'deleteAll'>> & {
    enabled: typeof notificationsEnabled;
    unreadCount: ReturnType<typeof signal<number>>;
    listLoading: ReturnType<typeof signal<boolean>>;
    listError: ReturnType<typeof signal<boolean>>;
    actionBusy: ReturnType<typeof signal<boolean>>;
    actionError: ReturnType<typeof signal<boolean>>;
    notifications: ReturnType<typeof signal<StudentNotification[]>>;
    nextBeforeId: ReturnType<typeof signal<number | null>>;
  };
  let confirmations: jasmine.SpyObj<ConfirmationService>;

  beforeEach(async () => {
    session.set('student-token');
    notificationsEnabled.set(true);
    notices = Object.assign(jasmine.createSpyObj('NotificationService', ['refresh', 'setRead', 'deleteNotification', 'deleteAll']), {
      enabled: notificationsEnabled, unreadCount: signal(0), listLoading: signal(false), listError: signal(false),
      actionBusy: signal(false), actionError: signal(false),
      notifications: signal<StudentNotification[]>([]), nextBeforeId: signal<number | null>(null)
    });
    confirmations = jasmine.createSpyObj('ConfirmationService', ['confirm', 'current']);
    confirmations.current.and.returnValue(null);
    blog = jasmine.createSpyObj('BlogService', ['getUnread']);
    readChanges = new Subject<void>();
    Object.defineProperty(blog, 'readChanges$', { value: readChanges });
    blog.getUnread.and.returnValue(of({ unread_count: 2, has_unread: true }));
    await TestBed.configureTestingModule({
      imports: [StudentMenuComponent],
      providers: [
        { provide: StudentService, useValue: { getStudent: () => of({ nombre: 'Ada', rol_encargado: false }) } },
        { provide: AuthService, useValue: {
          getStudentId: () => 1, logout: () => '/acceso/personal-token?student_id=1',
          studentSessionKey: session, getAccessToken: () => session()
        } },
        { provide: BlogService, useValue: blog },
        { provide: NotificationService, useValue: notices },
        { provide: ConfirmationService, useValue: confirmations },
        provideRouter([]), provideTranslateService()
      ]
    }).compileComponents();
    fixture = TestBed.createComponent(StudentMenuComponent);
  });

  it('shows a badge only when the server reports unread posts', () => {
    fixture.detectChanges();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.notification-dot').length).toBe(1);
    blog.getUnread.and.returnValue(of({ unread_count: 0, has_unread: false }));
    fixture.componentInstance.checkBlog();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.notification-dot')).toBeNull();
    expect(fixture.nativeElement.querySelector('[routerLink="/settings"]')).not.toBeNull();
  });

  it('returns to the personal student access on logout', () => {
    const navigate = spyOn(TestBed.inject(Router), 'navigateByUrl').and.resolveTo(true);
    fixture.componentInstance.logOut();
    expect(navigate).toHaveBeenCalledOnceWith('/acceso/personal-token?student_id=1');
  });

  it('reports notification errors and retries without inventing a badge', () => {
    blog.getUnread.and.returnValue(throwError(() => new Error('offline')));
    fixture.detectChanges();
    expect(fixture.componentInstance.blogError()).toBeTrue();
    expect(fixture.nativeElement.querySelector('.notification-dot')).toBeNull();
    blog.getUnread.and.returnValue(of({ unread_count: 1, has_unread: true }));
    fixture.componentInstance.checkBlog();
    expect(fixture.componentInstance.blogError()).toBeFalse();
    expect(fixture.componentInstance.blogUnreadCount()).toBe(1);
  });

  it('hides the blog badge when notifications are disabled', () => {
    fixture.detectChanges();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.notification-dot')).not.toBeNull();
    notificationsEnabled.set(false);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.notification-dot')).toBeNull();
  });

  it('refreshes after a read even if a notification check is already in flight', () => {
    const pending = new Subject<{ unread_count: number; has_unread: boolean }>();
    blog.getUnread.and.returnValues(pending, of({ unread_count: 0, has_unread: false }));
    fixture.detectChanges();
    readChanges.next();
    pending.next({ unread_count: 1, has_unread: true });
    expect(blog.getUnread).toHaveBeenCalledTimes(2);
    expect(fixture.componentInstance.blogUnreadCount()).toBe(0);
    pending.complete();
  });

  it('opens the panel and offers separate read and delete actions', () => {
    const notice: StudentNotification = { id: 1, tipo: 'objeto', titulo: 'Poción', mensaje: 'Un regalo', destino: '/profile', blog_post_id: null, created_at: '2026-01-01', leida: false };
    notices.notifications.set([notice]);
    notices.unreadCount.set(1);
    fixture.detectChanges();
    fixture.nativeElement.querySelector('.notifications-toggle').click();
    fixture.detectChanges();
    expect(notices.refresh).toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('.notifications-toggle').getAttribute('aria-expanded')).toBe('true');
    expect(fixture.nativeElement.querySelector('.notice-content').textContent).toContain('Poción');
    fixture.nativeElement.querySelector('.notice-actions button').click();
    expect(notices.setRead).toHaveBeenCalledOnceWith(notice, true);
    fixture.nativeElement.querySelector('.delete-notice').click();
    expect(notices.deleteNotification).toHaveBeenCalledOnceWith(notice);
    notices.notifications.set([{ ...notice, leida: true }]);
    fixture.detectChanges();
    fixture.nativeElement.querySelector('.notice-actions button').click();
    expect(notices.setRead).toHaveBeenCalledWith({ ...notice, leida: true }, false);
    fixture.nativeElement.querySelector('.close-panel').click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.notification-list')).toBeNull();
    expect(document.activeElement).toBe(fixture.nativeElement.querySelector('.notifications-toggle'));
  });

  it('keeps notification controls readable in dark mode', () => {
    notices.notifications.set([{ id: 1, tipo: 'objeto', titulo: 'Poción', mensaje: 'Un regalo',
      destino: '/profile', blog_post_id: null, created_at: '2026-01-01', leida: false }]);
    fixture.detectChanges();
    fixture.nativeElement.querySelector('.notifications-toggle').click();
    fixture.detectChanges();
    expectDarkContrast(fixture.nativeElement, [
      '.notifications-toggle', '.notification-header h2', '.notice-status', '.notice-content strong',
      '.notice-actions button', '.delete-notice', '.delete-all'
    ]);
  });

  it('requires confirmation and does not delete after a session change', async () => {
    let resolve!: (accepted: boolean) => void;
    confirmations.confirm.and.returnValue(new Promise<boolean>(done => { resolve = done; }));
    fixture.detectChanges();
    const pending = fixture.componentInstance.deleteAllNotifications();
    session.set('another-student');
    resolve(true);
    await pending;
    expect(notices.deleteAll).not.toHaveBeenCalled();
    confirmations.confirm.and.resolveTo(false);
    await fixture.componentInstance.deleteAllNotifications();
    expect(notices.deleteAll).not.toHaveBeenCalled();
    confirmations.confirm.and.resolveTo(true);
    await fixture.componentInstance.deleteAllNotifications();
    expect(notices.deleteAll).toHaveBeenCalledTimes(1);
  });
});
