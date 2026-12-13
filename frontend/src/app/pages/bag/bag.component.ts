import { CommonModule } from '@angular/common';
import { Component, OnInit, signal } from '@angular/core';
import { RouterModule } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';
import { StudentGrumpi } from '../../models/student/student.model';
import { AuthService } from '../../services/auth.service';
import { StudentService } from '../../services/student.service';
import { getGrumpiImagePath } from '../../shared/image-assets';
import { getInventoryItems, InventoryViewItem } from '../../shared/inventory-items';
import { InventoryListComponent } from '../../shared/inventory-list.component';
import { ImageFallbackDirective } from '../../shared/image-fallback.directive';
import { FeedbackModalComponent } from '../../shared/feedback-modal.component';

@Component({
  selector: 'app-bag',
  standalone: true,
  imports: [CommonModule, RouterModule, TranslateModule, ImageFallbackDirective, InventoryListComponent, FeedbackModalComponent],
  templateUrl: './bag.component.html',
  styleUrls: ['./bag.component.scss']
})
export class BagComponent implements OnInit {
  readonly isLoading = signal(false);
  readonly isLoadingGrumpis = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly grumpisError = signal<string | null>(null);
  readonly inventoryItems = signal<InventoryViewItem[]>([]);
  readonly studentGrumpis = signal<StudentGrumpi[]>([]);

  constructor(
    private readonly authService: AuthService,
    private readonly studentService: StudentService
  ) {}

  ngOnInit(): void {
    this.loadBag();
  }

  loadBag(): void {
    const studentId = this.authService.getStudentId();
    if (studentId === null) {
      this.inventoryItems.set([]);
      this.studentGrumpis.set([]);
      this.errorMessage.set('No hay un alumno seleccionado. Vuelve al inicio de sesión.');
      return;
    }

    this.isLoading.set(true);
    this.inventoryItems.set([]);
    this.studentGrumpis.set([]);
    this.grumpisError.set(null);
    this.errorMessage.set(null);
    this.studentService.getStudent(studentId).subscribe({
      next: student => {
        this.inventoryItems.set(getInventoryItems(student));
        this.isLoading.set(false);
        this.loadStudentGrumpis(studentId);
      },
      error: () => {
        this.errorMessage.set('No se pudo cargar tu mochila. Comprueba la conexión e inténtalo de nuevo.');
        this.isLoading.set(false);
      }
    });
  }

  loadStudentGrumpis(studentId = this.authService.getStudentId()): void {
    if (studentId === null) {
      return;
    }
    this.isLoadingGrumpis.set(true);
    this.studentGrumpis.set([]);
    this.grumpisError.set(null);
    this.studentService.getStudentProfileGrumpis(studentId).subscribe({
      next: grumpis => {
        this.studentGrumpis.set(grumpis);
        this.isLoadingGrumpis.set(false);
      },
      error: () => {
        this.grumpisError.set('No se pudo cargar tu colección de Grumpis.');
        this.isLoadingGrumpis.set(false);
      }
    });
  }

  getGrumpiImagePath(nGrumpidex: string): string {
    return getGrumpiImagePath(nGrumpidex, 'general');
  }
}
