import { Component, DestroyRef, effect, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { Router, RouterModule } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { StudentService } from '../../services/student.service';
import { BlogService } from '../../services/blog.service';
import { interval } from 'rxjs';
import { ImageFallbackDirective } from '../../shared/image-fallback.directive';
import { TranslateModule } from '@ngx-translate/core';

@Component({
  selector: 'app-student-menu',
  standalone: true,
  imports: [CommonModule, RouterModule, TranslateModule, ImageFallbackDirective],
  templateUrl: './student-menu.component.html',
  styleUrls: ['./student-menu.component.scss']
})
export class StudentMenuComponent implements OnInit {

  studentName = signal<string | null>(null);
  isEncargado = signal<boolean>(false);
  isLoading = signal(false);
  errorMessage = signal<string | null>(null);
  blogUnreadCount = signal(0);
  blogError = signal(false);
  private checkingBlog = false;
  private checkBlogAgain = false;
  private readonly destroyRef = inject(DestroyRef);
  
  menuOptions = [
    { title: 'Grumpi Tienda', icon: '🏪', route: '/store', bg: '#ccffdd', border: '#00cc44' },
    { title: 'Mi Perfil', icon: '🛡️', route: '/profile', bg: '#e6f2ff', border: '#0066cc' },
    { title: 'Guía / Reglas', icon: '📜', route: '/guia', bg: '#fff0e6', border: '#ff6600' },
    { title: 'Grumpidex', icon: '📱', route: '/grumpidex', bg: '#ffe6f2', border: '#ff0080' },
    { title: 'Grumpi Blog', icon: '📰', route: '/blog', bg: '#f3e6ff', border: '#9933ff' },
    // { title: 'Ajustes', icon: '⚙️', route: '/settings', bg: '#e6f9ff', border: '#33cfff' }
  ];

  constructor(
    private readonly authService: AuthService,
    private readonly studentService: StudentService,
    private readonly blogService: BlogService,
    private readonly router: Router
  ) {
    effect(() => {
      const session = this.authService.studentSessionKey();
      this.blogUnreadCount.set(0);
      this.blogError.set(false);
      this.checkingBlog = false;
      this.checkBlogAgain = false;
      if (session) this.checkBlog();
    }, { allowSignalWrites: true });
  }

  ngOnInit(): void {
    this.loadStudent();
    interval(60000).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.checkBlog());
    this.blogService.readChanges$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.checkBlog());
  }

  checkBlog(): void {
    const token = this.authService.getAccessToken();
    if (!token) return;
    if (this.checkingBlog) {
      this.checkBlogAgain = true;
      return;
    }
    this.checkingBlog = true;
    this.blogService.getUnread().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: result => {
        if (token !== this.authService.getAccessToken()) return;
        this.checkingBlog = false;
        this.blogUnreadCount.set(result.has_unread ? result.unread_count : 0);
        this.blogError.set(false);
        this.checkPendingBlog();
      },
      error: () => {
        if (token !== this.authService.getAccessToken()) return;
        this.checkingBlog = false;
        this.blogUnreadCount.set(0);
        this.blogError.set(true);
        this.checkPendingBlog();
      }
    });
  }

  private checkPendingBlog(): void {
    if (this.checkBlogAgain) {
      this.checkBlogAgain = false;
      this.checkBlog();
    }
  }

  disableRightClick(event: MouseEvent) {
    event.preventDefault();
  }

  loadStudent(): void {
    const id = this.authService.getStudentId();
    if (id === null) {
      this.errorMessage.set('Inicia sesión para cargar tus datos de alumno.');
      return;
    }

    this.isLoading.set(true);
    this.studentService.getStudent(id).subscribe({
      next: student => {
        this.studentName.set(student.nombre);
        this.isEncargado.set(student.rol_encargado);
        this.isLoading.set(false);
      },
      error: () => {
        this.errorMessage.set('No se pudieron cargar los datos de alumno.');
        this.isLoading.set(false);
      }
    });
  }

  logOut(): void {
    this.authService.logout();
    this.router.navigate(['/login']);
  }
}