import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { map, Observable, Subject, tap } from 'rxjs';
import { API_BASE_URL } from './api-config';

export interface BlogPost {
  id: number;
  teacher_id: number;
  center_id: number | null;
  curso: number;
  titulo: string;
  descripcion: string;
  imagenes: string[];
  created_at: string;
}

export interface StudentBlogPost extends BlogPost {
  leida: boolean;
}

export interface BlogPostWrite {
  curso: number;
  titulo: string;
  descripcion: string;
  imagenes: string[];
}

@Injectable({ providedIn: 'root' })
export class BlogService {
  private readonly endpoint = `${API_BASE_URL}/blog`;
  private readonly readChanges = new Subject<void>();
  readonly readChanges$ = this.readChanges.asObservable();

  constructor(private readonly http: HttpClient) {}

  getPosts(curso: number): Observable<BlogPost[]> {
    return this.http.get<{ posts: BlogPost[] }>(`${this.endpoint}/posts`, {
      params: new HttpParams().set('curso', curso)
    }).pipe(map(response => response.posts));
  }

  createPost(post: BlogPostWrite, files: File[] = []): Observable<BlogPost> {
    return this.http.post<{ post: BlogPost }>(`${this.endpoint}/posts`, this.postBody(post, files))
      .pipe(map(response => response.post));
  }

  updatePost(id: number, post: BlogPostWrite, files: File[] = []): Observable<BlogPost> {
    return this.http.put<{ post: BlogPost }>(`${this.endpoint}/posts/${id}`, this.postBody(post, files))
      .pipe(map(response => response.post));
  }

  deletePost(id: number): Observable<void> {
    return this.http.delete<void>(`${this.endpoint}/posts/${id}`);
  }

  getStudentPosts(): Observable<StudentBlogPost[]> {
    return this.http.get<{ posts: StudentBlogPost[] }>(`${this.endpoint}/student/posts`)
      .pipe(map(response => response.posts));
  }

  getUnread(): Observable<{ unread_count: number; has_unread: boolean }> {
    return this.http.get<{ unread_count: number; has_unread: boolean }>(
      `${this.endpoint}/student/unread`
    );
  }

  markRead(id: number): Observable<{ post_id: number; leida: boolean }> {
    return this.http.post<{ post_id: number; leida: boolean }>(
      `${this.endpoint}/student/posts/${id}/read`, {}
    ).pipe(tap(() => this.readChanges.next()));
  }

  private postBody(post: BlogPostWrite, files: File[]): BlogPostWrite | FormData {
    if (!files.length) return post;
    const body = new FormData();
    body.append('curso', String(post.curso));
    body.append('titulo', post.titulo);
    body.append('descripcion', post.descripcion);
    body.append('imagenes', JSON.stringify(post.imagenes));
    files.forEach(file => body.append('archivos', file, file.name));
    return body;
  }
}
