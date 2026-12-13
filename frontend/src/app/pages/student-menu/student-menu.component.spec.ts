import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { of, Subject, throwError } from 'rxjs';
import { StudentMenuComponent } from './student-menu.component';
import { StudentService } from '../../services/student.service';
import { AuthService } from '../../services/auth.service';
import { BlogService } from '../../services/blog.service';
import { NotificationService } from '../../services/notification.service';

describe('StudentMenuComponent', () => {
  let fixture: ComponentFixture<StudentMenuComponent>;
  let blog: jasmine.SpyObj<BlogService>;
  let readChanges: Subject<void>;
  const notificationsEnabled = signal(true);
  const session = signal<string | null>('student-token');

  beforeEach(async () => {
    session.set('student-token');
    notificationsEnabled.set(true);
    blog = jasmine.createSpyObj('BlogService', ['getUnread']);
    readChanges = new Subject<void>();
    Object.defineProperty(blog, 'readChanges$', { value: readChanges });
    blog.getUnread.and.returnValue(of({ unread_count: 2, has_unread: true }));
    await TestBed.configureTestingModule({
      imports: [StudentMenuComponent],
      providers: [
        { provide: StudentService, useValue: { getStudent: () => of({ nombre: 'Ada', rol_encargado: false }) } },
        { provide: AuthService, useValue: {
          getStudentId: () => 1, logout: () => undefined,
          studentSessionKey: session, getAccessToken: () => session()
        } },
        { provide: BlogService, useValue: blog },
        { provide: NotificationService, useValue: {
          enabled: notificationsEnabled, unreadCount: signal(0), listLoading: signal(false), listError: signal(false),
          notifications: signal([]), nextBeforeId: signal(null), refresh: () => undefined
        } },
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
});
