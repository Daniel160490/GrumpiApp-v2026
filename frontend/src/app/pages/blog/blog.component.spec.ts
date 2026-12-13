import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { Observable, of, Subject, throwError } from 'rxjs';
import { AuthService } from '../../services/auth.service';
import { BlogService, StudentBlogPost } from '../../services/blog.service';
import { BlogComponent } from './blog.component';
import { expectDarkContrast } from '../../shared/theme-contrast-testing';

describe('BlogComponent', () => {
  let fixture: ComponentFixture<BlogComponent>;
  let blog: jasmine.SpyObj<BlogService>;
  const session = signal<string | null>('student-token');
  const posts: StudentBlogPost[] = [
    { id: 1, teacher_id: 1, center_id: 1, curso: 3, titulo: 'Hola', descripcion: 'Texto',
      imagenes: [], created_at: '2026-01-01T10:00:00Z', leida: false },
    { id: 2, teacher_id: 1, center_id: 1, curso: 3, titulo: 'Leída', descripcion: 'Otro',
      imagenes: [], created_at: '2026-01-01T10:00:00Z', leida: true }
  ];

  beforeEach(async () => {
    session.set('student-token');
    blog = jasmine.createSpyObj('BlogService', ['getStudentPosts', 'markRead']);
    blog.getStudentPosts.and.returnValue(of(posts));
    blog.markRead.and.callFake(id => of({ post_id: id, leida: true }));
    await TestBed.configureTestingModule({
      imports: [BlogComponent],
      providers: [
        { provide: BlogService, useValue: blog },
        { provide: AuthService, useValue: { studentSessionKey: session, getAccessToken: () => session() } },
        provideRouter([]), provideTranslateService()
      ]
    }).compileComponents();
    fixture = TestBed.createComponent(BlogComponent);
  });

  it('shows the server feed and marks only unread posts when opened', () => {
    fixture.detectChanges();
    fixture.detectChanges();
    expect(blog.getStudentPosts).toHaveBeenCalledTimes(1);
    expect(blog.markRead).toHaveBeenCalledOnceWith(1);
    expect(fixture.componentInstance.posts.every(post => post.leida)).toBeTrue();
    expect(fixture.nativeElement.textContent).toContain('Hola');
  });

  it('keeps blog posts readable in dark mode', () => {
    fixture.detectChanges();
    fixture.detectChanges();
    expectDarkContrast(fixture.nativeElement, ['.post-title', '.post-content', '.post-meta']);
  });

  it('shows a retryable error if acknowledging posts fails', () => {
    blog.markRead.and.returnValue(throwError(() => new Error('offline')));
    fixture.detectChanges();
    expect(fixture.componentInstance.error).toBe('BLOG.READ_ERROR');
    expect(fixture.componentInstance.posts.length).toBe(2);
    blog.markRead.and.returnValue(of({ post_id: 1, leida: true }));
    fixture.componentInstance.loadPosts();
    expect(fixture.componentInstance.error).toBeNull();
  });

  it('lets an in-flight acknowledgement finish after leaving the blog', () => {
    const acknowledgement = new Subject<{ post_id: number; leida: boolean }>();
    let cancelled = false;
    blog.markRead.and.returnValue(new Observable(observer => {
      const subscription = acknowledgement.subscribe(observer);
      return () => { cancelled = true; subscription.unsubscribe(); };
    }));
    fixture.detectChanges();
    fixture.destroy();
    expect(cancelled).toBeFalse();
    acknowledgement.next({ post_id: 1, leida: true });
    acknowledgement.complete();
  });

  it('discards an old student response after a session change', () => {
    const previous = new Subject<StudentBlogPost[]>();
    blog.getStudentPosts.and.returnValues(previous, of([]));
    fixture.detectChanges();
    session.set('another-token');
    fixture.detectChanges();
    previous.next(posts);
    expect(fixture.componentInstance.posts).toEqual([]);
    expect(blog.markRead).not.toHaveBeenCalled();
  });
});
