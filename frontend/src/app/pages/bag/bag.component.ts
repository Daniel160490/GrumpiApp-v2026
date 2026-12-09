import { CommonModule } from '@angular/common';
import { Component, OnInit, signal } from '@angular/core';
import { RouterModule } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';
import { StudentGrumpi } from '../../models/student/student.model';
import { AuthService } from '../../services/auth.service';
import { StudentService } from '../../services/student.service';
import { getGrumpiImagePath, getObjectImagePath } from '../../shared/image-assets';
import { ImageFallbackDirective } from '../../shared/image-fallback.directive';

interface InventoryItem {
  label: string;
  value: string;
  imagePath: string | null;
}

@Component({
  selector: 'app-bag',
  standalone: true,
  imports: [CommonModule, RouterModule, TranslateModule, ImageFallbackDirective],
  templateUrl: './bag.component.html',
  styleUrls: ['./bag.component.scss']
})
export class BagComponent implements OnInit {
  readonly isLoading = signal(false);
  readonly isLoadingGrumpis = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly grumpisError = signal<string | null>(null);
  readonly inventoryItems = signal<InventoryItem[]>([]);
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
        const inventory = student.objetos;
        if (Array.isArray(inventory)) {
          this.inventoryItems.set(inventory.map((value, index) => ({
            label: String(index + 1),
            value: this.formatInventoryValue(value),
            imagePath: getObjectImagePath(value)
          })));
        } else {
          this.inventoryItems.set(Object.entries(inventory).map(([label, value]) => ({
            label,
            value: this.formatInventoryValue(value),
            imagePath: getObjectImagePath(label)
          })));
        }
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

  private formatInventoryValue(value: unknown): string {
    if (typeof value === 'string') {
      return value;
    }
    if (value === null || typeof value !== 'object') {
      return String(value);
    }
    return JSON.stringify(value);
  }

  getGrumpiImagePath(nGrumpidex: string): string {
    return getGrumpiImagePath(nGrumpidex, 'general');
  }
}
