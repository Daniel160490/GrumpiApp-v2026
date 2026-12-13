import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideTranslateService } from '@ngx-translate/core';
import { of, Subject, throwError } from 'rxjs';
import { AuthService } from '../../../services/auth.service';
import { BlogPost, BlogService } from '../../../services/blog.service';
import { BlogEditorComponent } from './blog-editor.component';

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
    });
    expect(blog.getPosts).toHaveBeenCalledWith(3);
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

  it('edits and deletes only through the teacher endpoints', () => {
    component.edit(post);
    component.draft.titulo = 'Actualizado';
    component.save();
    expect(blog.updatePost).toHaveBeenCalledWith(1, jasmine.objectContaining({ titulo: 'Actualizado' }));
    spyOn(window, 'confirm').and.returnValue(true);
    component.delete(post);
    expect(blog.deletePost).toHaveBeenCalledOnceWith(1);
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
});
