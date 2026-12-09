import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterModule } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { StudentService } from '../../services/student.service';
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
    private readonly router: Router
  ) {}

  ngOnInit(): void {
    this.loadStudent();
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