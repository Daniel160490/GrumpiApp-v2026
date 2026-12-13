import { Component, DestroyRef, effect, ElementRef, HostListener, inject, OnInit, signal, ViewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { Router, RouterModule } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { StudentService } from '../../services/student.service';
import { BlogService } from '../../services/blog.service';
import { NotificationService, StudentNotification } from '../../services/notification.service';
import { interval } from 'rxjs';
import { ImageFallbackDirective } from '../../shared/image-fallback.directive';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { FeedbackModalComponent } from '../../shared/feedback-modal.component';
import { ConfirmationService } from '../../shared/confirmation.service';

@Component({
  selector: 'app-student-menu',
  standalone: true,
  imports: [CommonModule, RouterModule, TranslateModule, ImageFallbackDirective, FeedbackModalComponent],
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
  showNotifications = signal(false);
  @ViewChild('notificationsToggle') private notificationsToggle?: ElementRef<HTMLButtonElement>;
  private confirmingDeleteAll = false;
  private checkingBlog = false;
  private checkBlogAgain = false;
  private destroyed = false;
  private readonly destroyRef = inject(DestroyRef);
  
  menuOptions = [
    { title: 'Grumpi Tienda', icon: 'assets/menu/store.svg', route: '/store', bg: '#ccffdd', border: '#00cc44' },
    { title: 'Mi Perfil', icon: 'assets/menu/profile.svg', route: '/profile', bg: '#e6f2ff', border: '#0066cc' },
    { title: 'Guía / Reglas', icon: 'assets/menu/guide.svg', route: '/guia', bg: '#fff0e6', border: '#ff6600' },
    { title: 'Grumpidex', icon: 'assets/menu/grumpidex.svg', route: '/grumpidex', bg: '#ffe6f2', border: '#ff0080' },
    { title: 'Grumpi Blog', icon: 'assets/menu/blog.svg', route: '/blog', bg: '#f3e6ff', border: '#9933ff' }
  ];

  constructor(
    private readonly authService: AuthService,
    private readonly studentService: StudentService,
    private readonly blogService: BlogService,
    readonly notifications: NotificationService,
    private readonly router: Router,
    private readonly confirmations: ConfirmationService,
    private readonly translate: TranslateService
  ) {
    this.destroyRef.onDestroy(() => { this.destroyed = true; });
    effect(() => {
      const session = this.authService.studentSessionKey();
      this.blogUnreadCount.set(0);
      this.blogError.set(false);
      this.checkingBlog = false;
      this.checkBlogAgain = false;
      this.showNotifications.set(false);
      if (session) this.checkBlog();
    }, { allowSignalWrites: true });
  }

  toggleNotifications(): void {
    const open = !this.showNotifications();
    this.showNotifications.set(open);
    if (open) this.notifications.refresh();
  }

  closeNotifications(): void {
    this.showNotifications.set(false);
    this.notificationsToggle?.nativeElement.focus();
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.showNotifications() && !document.querySelector('dialog[open]')) this.closeNotifications();
  }

  async deleteAllNotifications(): Promise<void> {
    const session = this.authService.studentSessionKey();
    if (!session || this.confirmingDeleteAll || this.notifications.actionBusy() || this.notifications.listLoading()) return;
    this.confirmingDeleteAll = true;
    try {
      const accepted = await this.confirmations.confirm(this.translate.instant('NOTICES.CONFIRM_DELETE_ALL'));
      if (accepted && !this.destroyed && session === this.authService.studentSessionKey()) {
        this.notifications.deleteAll();
      }
    } finally {
      this.confirmingDeleteAll = false;
    }
  }

  openNotification(notification: StudentNotification): void {
    this.notifications.markRead(notification);
    const destinations = ['/blog', '/grumpidex', '/profile', '/profile/bag', '/store', '/menu'];
    if (destinations.includes(notification.destino)) {
      void this.router.navigateByUrl(notification.destino);
    }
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