import { CommonModule } from '@angular/common';
import { Component, DestroyRef, effect, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { AuthService } from '../../../services/auth.service';
import { BlogPost, BlogPostWrite, BlogService } from '../../../services/blog.service';
import { FeedbackModalComponent } from '../../../shared/feedback-modal.component';
import { ConfirmationService } from '../../../shared/confirmation.service';

@Component({
  standalone: true,
  imports: [CommonModule, FormsModule, TranslateModule, FeedbackModalComponent],
  templateUrl: './blog-editor.component.html',
  styleUrls: ['./blog-editor.component.scss']
})
export class BlogEditorComponent {
  readonly courses = [1, 2, 3, 4, 5, 6];
  selectedCourse = 1;
  posts: BlogPost[] = [];
  draft: BlogPostWrite = this.emptyDraft();
  files: { file: File; preview: string }[] = [];
  editingId: number | null = null;
  loading = false;
  saving = false;
  error: string | null = null;
  success: string | null = null;
  private generation = 0;
  private destroyed = false;
  private confirmingDelete = false;
  private readonly destroyRef = inject(DestroyRef);

  constructor(
    private readonly blog: BlogService,
    private readonly auth: AuthService,
    private readonly translate: TranslateService,
    private readonly confirmations: ConfirmationService
  ) {
    this.destroyRef.onDestroy(() => { this.destroyed = true; this.clearFiles(); });
    effect(() => {
      const sessionKey = this.auth.staffSessionKey();
      this.clearFiles();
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
    this.clearFiles();
    this.editingId = post.id;
    this.draft = {
      curso: post.curso, titulo: post.titulo, descripcion: post.descripcion,
      imagenes: [...post.imagenes]
    };
    this.error = null;
    this.success = null;
  }

  cancelEdit(): void {
    this.clearFiles();
    this.editingId = null;
    this.draft = this.emptyDraft();
    this.error = null;
  }

  addImage(): void {
    if (this.draft.imagenes.length + this.files.length < 2) this.draft.imagenes.push('');
  }

  removeImage(index: number): void {
    this.draft.imagenes.splice(index, 1);
  }

  trackIndex(index: number): number {
    return index;
  }

  validImage(value: string): boolean {
    if (/^data:image\/(png|jpeg|gif|webp);base64,[A-Za-z0-9+/]+=*$/.test(value)) {
      return value.length <= 2800000;
    }
    try {
      const url = new URL(value.trim());
      return (url.protocol === 'https:' || url.protocol === 'http:') && value.trim().length <= 2048;
    } catch {
      return false;
    }
  }

  selectFiles(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.addFiles(Array.from(input.files ?? []));
    input.value = '';
  }

  pasteImages(event: ClipboardEvent): void {
    const items = Array.from(event.clipboardData?.items ?? [])
      .filter(item => item.kind === 'file');
    if (!items.length) return;
    event.preventDefault();
    const files = items.map(item => item.getAsFile()).filter((file): file is File => file !== null);
    if (files.length !== items.length) {
      this.error = 'ADMIN_BLOG.FILE_ERROR';
      return;
    }
    this.addFiles(files);
  }

  removeFile(index: number): void {
    URL.revokeObjectURL(this.files[index].preview);
    this.files.splice(index, 1);
  }

  private addFiles(files: File[]): void {
    if (this.saving || !files.length) return;
    if (this.draft.imagenes.length + this.files.length + files.length > 2) {
      this.error = 'ADMIN_BLOG.IMAGE_LIMIT';
      return;
    }
    if (files.some(file => !['image/png', 'image/jpeg', 'image/gif', 'image/webp'].includes(file.type)
      || file.size === 0 || file.size > 2 * 1024 * 1024)) {
      this.error = 'ADMIN_BLOG.FILE_ERROR';
      return;
    }
    this.files.push(...files.map(file => ({ file, preview: URL.createObjectURL(file) })));
    this.error = null;
  }

  private clearFiles(): void {
    this.files.forEach(image => URL.revokeObjectURL(image.preview));
    this.files = [];
  }

  save(): void {
    if (this.saving) return;
    const imagenes = this.draft.imagenes.map(image => image.trim()).filter(Boolean);
    if (
      !Number.isInteger(this.draft.curso) || this.draft.curso < 1 || this.draft.curso > 6
      || !this.draft.titulo.trim() || this.draft.titulo.trim().length > 200
      || !this.draft.descripcion.trim() || imagenes.length + this.files.length > 2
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
      ? this.blog.createPost(payload, this.files.map(image => image.file))
      : this.blog.updatePost(this.editingId, payload, this.files.map(image => image.file));
    this.saving = true;
    this.error = null;
    this.success = null;
    operation.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        if (session !== this.auth.staffSessionKey()) return;
        this.saving = false;
        this.clearFiles();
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

  async delete(post: BlogPost): Promise<void> {
    if (this.saving || this.confirmingDelete) return;
    const session = this.auth.staffSessionKey();
    this.confirmingDelete = true;
    const accepted = await this.confirmations.confirm(this.translate.instant('ADMIN_BLOG.CONFIRM_DELETE'));
    this.confirmingDelete = false;
    if (!accepted || this.destroyed || !session || session !== this.auth.staffSessionKey() || this.saving) return;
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
