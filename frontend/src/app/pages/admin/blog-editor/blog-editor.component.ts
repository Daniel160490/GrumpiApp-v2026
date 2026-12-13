import { CommonModule } from '@angular/common';
import { Component, DestroyRef, effect, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { AuthService } from '../../../services/auth.service';
import { BlogPost, BlogPostWrite, BlogService } from '../../../services/blog.service';

@Component({
  standalone: true,
  imports: [CommonModule, FormsModule, TranslateModule],
  templateUrl: './blog-editor.component.html',
  styleUrls: ['./blog-editor.component.scss']
})
export class BlogEditorComponent {
  readonly courses = [1, 2, 3, 4, 5, 6];
  selectedCourse = 1;
  posts: BlogPost[] = [];
  draft: BlogPostWrite = this.emptyDraft();
  editingId: number | null = null;
  loading = false;
  saving = false;
  error: string | null = null;
  success: string | null = null;
  private generation = 0;
  private readonly destroyRef = inject(DestroyRef);

  constructor(
    private readonly blog: BlogService,
    private readonly auth: AuthService,
    private readonly translate: TranslateService
  ) {
    effect(() => {
      const sessionKey = this.auth.staffSessionKey();
      this.generation++;
      this.posts = [];
      this.selectedCourse = 1;
      this.draft = this.emptyDraft();
      this.editingId = null;
      this.loading = false;
      this.saving = false;
      this.error = null;
      this.success = null;
      if (sessionKey) {
        this.loadPosts();
      }
    }, { allowSignalWrites: true });
  }

  loadPosts(): void {
    const generation = ++this.generation;
    const session = this.auth.staffSessionKey();
    this.loading = true;
    this.posts = [];
    this.error = null;
    this.blog.getPosts(this.selectedCourse).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: posts => {
        if (generation !== this.generation || session !== this.auth.staffSessionKey()) return;
        this.posts = posts;
        this.loading = false;
      },
      error: () => {
        if (generation !== this.generation || session !== this.auth.staffSessionKey()) return;
        this.posts = [];
        this.loading = false;
        this.error = 'ADMIN_BLOG.LOAD_ERROR';
      }
    });
  }

  edit(post: BlogPost): void {
    this.editingId = post.id;
    this.draft = {
      curso: post.curso, titulo: post.titulo, descripcion: post.descripcion,
      imagenes: [...post.imagenes]
    };
    this.error = null;
    this.success = null;
  }

  cancelEdit(): void {
    this.editingId = null;
    this.draft = this.emptyDraft();
    this.error = null;
  }

  addImage(): void {
    if (this.draft.imagenes.length < 2) this.draft.imagenes.push('');
  }

  removeImage(index: number): void {
    this.draft.imagenes.splice(index, 1);
  }

  trackIndex(index: number): number {
    return index;
  }

  validImage(value: string): boolean {
    try {
      const url = new URL(value.trim());
      return (url.protocol === 'https:' || url.protocol === 'http:') && value.trim().length <= 2048;
    } catch {
      return false;
    }
  }

  save(): void {
    if (this.saving) return;
    const imagenes = this.draft.imagenes.map(image => image.trim()).filter(Boolean);
    if (
      !Number.isInteger(this.draft.curso) || this.draft.curso < 1 || this.draft.curso > 6
      || !this.draft.titulo.trim() || this.draft.titulo.trim().length > 200
      || !this.draft.descripcion.trim() || imagenes.length > 2
      || imagenes.some(image => !this.validImage(image))
    ) {
      this.error = 'ADMIN_BLOG.INVALID';
      return;
    }
    const payload: BlogPostWrite = {
      curso: this.draft.curso, titulo: this.draft.titulo.trim(),
      descripcion: this.draft.descripcion.trim(), imagenes
    };
    const session = this.auth.staffSessionKey();
    const operation = this.editingId === null
      ? this.blog.createPost(payload)
      : this.blog.updatePost(this.editingId, payload);
    this.saving = true;
    this.error = null;
    this.success = null;
    operation.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        if (session !== this.auth.staffSessionKey()) return;
        this.saving = false;
        this.editingId = null;
        this.selectedCourse = payload.curso;
        this.draft = this.emptyDraft();
        this.success = 'ADMIN_BLOG.SAVED';
        this.loadPosts();
      },
      error: () => {
        if (session !== this.auth.staffSessionKey()) return;
        this.saving = false;
        this.error = 'ADMIN_BLOG.SAVE_ERROR';
      }
    });
  }

  delete(post: BlogPost): void {
    if (this.saving || !window.confirm(this.translate.instant('ADMIN_BLOG.CONFIRM_DELETE'))) return;
    const session = this.auth.staffSessionKey();
    this.saving = true;
    this.error = null;
    this.success = null;
    this.blog.deletePost(post.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        if (session !== this.auth.staffSessionKey()) return;
        this.saving = false;
        if (this.editingId === post.id) this.cancelEdit();
        this.success = 'ADMIN_BLOG.DELETED';
        this.loadPosts();
      },
      error: () => {
        if (session !== this.auth.staffSessionKey()) return;
        this.saving = false;
        this.error = 'ADMIN_BLOG.DELETE_ERROR';
      }
    });
  }

  private emptyDraft(): BlogPostWrite {
    return { curso: this.selectedCourse, titulo: '', descripcion: '', imagenes: [] };
  }
}
