import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideTranslateService } from '@ngx-translate/core';
import { of, Subject, throwError } from 'rxjs';
import { AuthService } from '../../../services/auth.service';
import { BlogPost, BlogService } from '../../../services/blog.service';
import { BlogEditorComponent } from './blog-editor.component';
import { ConfirmationService } from '../../../shared/confirmation.service';
import { expectDarkContrast } from '../../../shared/theme-contrast-testing';

describe('BlogEditorComponent', () => {
  let fixture: ComponentFixture<BlogEditorComponent>;
  let component: BlogEditorComponent;
  let blog: jasmine.SpyObj<BlogService>;
  const session = signal<string | null>('teacher-1');
  const post: BlogPost = {
    id: 1, teacher_id: 1, center_id: 1, curso: 3, titulo: 'Título', descripcion: 'Texto',
    imagenes: ['https://example.test/a.png'], created_at: '2026-01-01T10:00:00Z'
  };

  beforeEach(async () => {
    session.set('teacher-1');
    blog = jasmine.createSpyObj('BlogService', ['getPosts', 'createPost', 'updatePost', 'deletePost']);
    blog.getPosts.and.returnValue(of([]));
    blog.createPost.and.returnValue(of(post));
    blog.updatePost.and.returnValue(of(post));
    blog.deletePost.and.returnValue(of(undefined));
    await TestBed.configureTestingModule({
      imports: [BlogEditorComponent],
      providers: [
        { provide: BlogService, useValue: blog },
        { provide: AuthService, useValue: { staffSessionKey: session } },
        provideTranslateService()
      ]
    }).compileComponents();
    fixture = TestBed.createComponent(BlogEditorComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('limits previews to two image links and saves the chosen course', () => {
    component.draft = { curso: 3, titulo: ' Título ', descripcion: ' Texto ', imagenes: [] };
    component.addImage();
    component.addImage();
    component.addImage();
    expect(component.draft.imagenes.length).toBe(2);
    component.draft.imagenes = ['https://example.test/a.png', 'https://example.test/b.png'];
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.image-input img').length).toBe(2);
    component.save();
    expect(blog.createPost).toHaveBeenCalledOnceWith({
      curso: 3, titulo: 'Título', descripcion: 'Texto',
      imagenes: ['https://example.test/a.png', 'https://example.test/b.png']
    }, []);
    expect(blog.getPosts).toHaveBeenCalledWith(3);
  });

  it('keeps form labels, fields and actions readable in dark mode', () => {
    component.addImage();
    fixture.detectChanges();
    expectDarkContrast(fixture.nativeElement, [
      '.editor-container h1', '.form-group label', '.form-group input', '.form-group select',
      'fieldset legend', 'fieldset p', 'fieldset .secondary'
    ]);
  });

  it('rejects invalid images and preserves the draft on a save error', () => {
    component.draft = { curso: 3, titulo: 'Título', descripcion: 'Texto', imagenes: ['javascript:alert(1)'] };
    component.save();
    expect(blog.createPost).not.toHaveBeenCalled();
    component.draft.imagenes = ['https://a.test/1', 'https://a.test/2', 'https://a.test/3'];
    component.save();
    expect(blog.createPost).not.toHaveBeenCalled();
    component.draft.imagenes = [];
    blog.createPost.and.returnValue(throwError(() => new Error('offline')));
    component.save();
    expect(component.error).toBe('ADMIN_BLOG.SAVE_ERROR');
    expect(component.draft.titulo).toBe('Título');
  });

  it('edits and deletes only after the teacher confirms', async () => {
    component.edit(post);
    component.draft.titulo = 'Actualizado';
    component.save();
    expect(blog.updatePost).toHaveBeenCalledWith(1, jasmine.objectContaining({ titulo: 'Actualizado' }), []);
    const confirmations = TestBed.inject(ConfirmationService);
    const cancelled = component.delete(post);
    confirmations.answer(false);
    await cancelled;
    expect(blog.deletePost).not.toHaveBeenCalled();
    const confirmed = component.delete(post);
    confirmations.answer(true);
    await confirmed;
    expect(blog.deletePost).toHaveBeenCalledOnceWith(1);
  });

  it('does not delete if the teacher changes while confirmation is open', async () => {
    const pending = component.delete(post);
    session.set('teacher-2');
    TestBed.inject(ConfirmationService).answer(true);
    await pending;
    expect(blog.deletePost).not.toHaveBeenCalled();
  });

  it('discards a previous teacher response when the session changes', () => {
    const previous = new Subject<BlogPost[]>();
    blog.getPosts.and.returnValues(previous, of([]));
    component.loadPosts();
    session.set('teacher-2');
    fixture.detectChanges();
    previous.next([post]);
    expect(component.posts).toEqual([]);
    expect(component.draft.titulo).toBe('');
  });

  it('accepts selected and pasted images, enforces two total and revokes previews', () => {
    spyOn(URL, 'createObjectURL').and.returnValues('blob:first', 'blob:second');
    const revoke = spyOn(URL, 'revokeObjectURL');
    const first = new File(['image'], 'first.png', { type: 'image/png' });
    const second = new File(['image'], 'second.jpg', { type: 'image/jpeg' });
    const input: HTMLInputElement = fixture.nativeElement.querySelector('#post-files');
    Object.defineProperty(input, 'files', { value: [first] });
    input.dispatchEvent(new Event('change'));
    const transfer = new DataTransfer();
    transfer.items.add(second);
    component.pasteImages(new ClipboardEvent('paste', { clipboardData: transfer }));
    expect(component.files.length).toBe(2);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.image-input img').length).toBe(2);
    expect(fixture.nativeElement.querySelector('.image-input img').getAttribute('src')).toBe('blob:first');
    component.addImage();
    expect(component.draft.imagenes.length).toBe(0);
    component.draft.titulo = 'Título';
    component.draft.descripcion = 'Texto';
    component.save();
    expect(blog.createPost).toHaveBeenCalledWith(jasmine.objectContaining({ imagenes: [] }), [first, second]);
    expect(revoke).toHaveBeenCalledWith('blob:first');
    expect(revoke).toHaveBeenCalledWith('blob:second');
  });

  it('retains uploaded data images while editing and rejects oversized or excess files', () => {
    component.edit({ ...post, imagenes: ['data:image/png;base64,YQ=='] });
    component.save();
    expect(blog.updatePost).toHaveBeenCalledWith(1, jasmine.objectContaining({
      imagenes: ['data:image/png;base64,YQ==']
    }), []);
    fixture.detectChanges();
    const input: HTMLInputElement = fixture.nativeElement.querySelector('#post-files');
    Object.defineProperty(input, 'files', {
      value: [new File([new Uint8Array(2 * 1024 * 1024 + 1)], 'big.png', { type: 'image/png' })]
    });
    input.dispatchEvent(new Event('change'));
    expect(component.error).toBe('ADMIN_BLOG.FILE_ERROR');
    expect(component.files).toEqual([]);
  });
});
