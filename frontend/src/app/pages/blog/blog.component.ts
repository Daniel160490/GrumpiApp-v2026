import { CommonModule } from '@angular/common';
import { Component, DestroyRef, effect, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterModule } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';
import { forkJoin } from 'rxjs';
import { AuthService } from '../../services/auth.service';
import { BlogService, StudentBlogPost } from '../../services/blog.service';
import { FeedbackModalComponent } from '../../shared/feedback-modal.component';

@Component({
  selector: 'app-blog',
  standalone: true,
  imports: [CommonModule, RouterModule, TranslateModule, FeedbackModalComponent],
  templateUrl: './blog.component.html',
  styleUrls: ['./blog.component.scss']
})
export class BlogComponent {
  posts: StudentBlogPost[] = [];
  loading = false;
  error: string | null = null;
  private generation = 0;
  private destroyed = false;
  private readonly destroyRef = inject(DestroyRef);

  constructor(private readonly blog: BlogService, private readonly auth: AuthService) {
    this.destroyRef.onDestroy(() => { this.destroyed = true; });
    effect(() => {
      const session = this.auth.studentSessionKey();
      this.generation++;
      this.posts = [];
      this.loading = false;
      this.error = null;
      if (session) this.loadPosts();
    }, { allowSignalWrites: true });
  }

  loadPosts(): void {
    const generation = ++this.generation;
    const token = this.auth.getAccessToken();
    this.loading = true;
    this.error = null;
    this.posts = [];
    this.blog.getStudentPosts().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: posts => {
        if (generation !== this.generation || token !== this.auth.getAccessToken()) return;
        this.posts = posts;
        this.loading = false;
        const unread = posts.filter(post => !post.leida);
        if (!unread.length) return;
        forkJoin(unread.map(post => this.blog.markRead(post.id)))
          .subscribe({
            next: () => {
              if (this.destroyed) return;
              if (generation !== this.generation || token !== this.auth.getAccessToken()) return;
              this.posts = this.posts.map(post => ({ ...post, leida: true }));
            },
            error: () => {
              if (this.destroyed) {
                console.error('No se pudieron marcar las publicaciones del blog como leídas.');
                return;
              }
              if (generation !== this.generation || token !== this.auth.getAccessToken()) return;
              this.error = 'BLOG.READ_ERROR';
            }
          });
      },
      error: () => {
        if (generation !== this.generation || token !== this.auth.getAccessToken()) return;
        this.loading = false;
        this.error = 'BLOG.LOAD_ERROR';
      }
    });
  }
}
