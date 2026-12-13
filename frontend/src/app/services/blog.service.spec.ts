import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { BlogService } from './blog.service';

describe('BlogService', () => {
  let service: BlogService;
  let http: HttpTestingController;
  const base = 'http://localhost:5000/api/blog';
  const payload = { curso: 3, titulo: 'Título', descripcion: 'Texto', imagenes: ['https://example.test/a.png'] };

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(BlogService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('uses the teacher endpoints and grade filter', () => {
    service.getPosts(3).subscribe(posts => expect(posts).toEqual([]));
    const list = http.expectOne(`${base}/posts?curso=3`);
    expect(list.request.method).toBe('GET');
    list.flush({ posts: [] });
    service.createPost(payload).subscribe();
    const create = http.expectOne(`${base}/posts`);
    expect(create.request.method).toBe('POST');
    expect(create.request.body).toEqual(payload);
    create.flush({ post: { id: 1, ...payload } });
    service.updatePost(1, payload).subscribe();
    const update = http.expectOne(`${base}/posts/1`);
    expect(update.request.method).toBe('PUT');
    expect(update.request.body).toEqual(payload);
    update.flush({ post: { id: 1, ...payload } });
    service.deletePost(1).subscribe();
    const remove = http.expectOne(`${base}/posts/1`);
    expect(remove.request.method).toBe('DELETE');
    remove.flush(null, { status: 204, statusText: 'No Content' });
  });

  it('uses the authenticated student endpoints to read and acknowledge posts', () => {
    service.getStudentPosts().subscribe(posts => expect(posts).toEqual([]));
    http.expectOne(`${base}/student/posts`).flush({ posts: [] });
    service.getUnread().subscribe(result => expect(result.has_unread).toBeTrue());
    http.expectOne(`${base}/student/unread`).flush({ unread_count: 1, has_unread: true });
    service.markRead(4).subscribe();
    const mark = http.expectOne(`${base}/student/posts/4/read`);
    expect(mark.request.method).toBe('POST');
    mark.flush({ post_id: 4, leida: true });
  });

  it('uploads files and retained images together as multipart data', () => {
    const file = new File(['image'], 'image.png', { type: 'image/png' });
    service.updatePost(1, payload, [file]).subscribe();
    const request = http.expectOne(`${base}/posts/1`);
    expect(request.request.method).toBe('PUT');
    expect(request.request.body instanceof FormData).toBeTrue();
    const body: FormData = request.request.body;
    expect(body.get('curso')).toBe('3');
    expect(body.get('imagenes')).toBe(JSON.stringify(payload.imagenes));
    expect(body.getAll('archivos')[0]).toEqual(file);
    request.flush({ post: { id: 1, ...payload } });
  });
});
