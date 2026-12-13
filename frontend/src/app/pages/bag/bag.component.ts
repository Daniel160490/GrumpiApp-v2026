import { CommonModule } from '@angular/common';
import { Component, ElementRef, OnInit, ViewChild, signal } from '@angular/core';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';
import { ObjectAcquisition, StudentGrumpi } from '../../models/student/student.model';
import { AuthService } from '../../services/auth.service';
import { StudentService } from '../../services/student.service';
import { getGrumpiImagePath } from '../../shared/image-assets';
import { getInventoryItems, InventoryViewItem } from '../../shared/inventory-items';
import { ImageFallbackDirective } from '../../shared/image-fallback.directive';
import { FeedbackModalComponent } from '../../shared/feedback-modal.component';

@Component({
  selector: 'app-bag',
  standalone: true,
  imports: [CommonModule, RouterModule, TranslateModule, ImageFallbackDirective, FeedbackModalComponent],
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
  readonly acquisitions = signal<ObjectAcquisition[]>([]);
  readonly selectedItem = signal<InventoryViewItem | null>(null);
  readonly selectedGrumpi = signal<StudentGrumpi | null>(null);
  readonly section: 'objects' | 'grumpis' | 'all';
  @ViewChild('detailDialog') private detailDialog?: ElementRef<HTMLDialogElement>;

  constructor(
    private readonly authService: AuthService,
    private readonly studentService: StudentService,
    route: ActivatedRoute
  ) {
    const section: unknown = route.snapshot.data['section'];
    this.section = section === 'objects' || section === 'grumpis' ? section : 'all';
  }

  ngOnInit(): void {
    this.loadBag();
  }

  loadBag(): void {
    const studentId = this.authService.getStudentId();
    if (studentId === null) {
      this.inventoryItems.set([]);
      this.studentGrumpis.set([]);
      this.acquisitions.set([]);
      this.errorMessage.set('No hay un alumno seleccionado. Vuelve al inicio de sesión.');
      return;
    }

    this.isLoading.set(true);
    this.inventoryItems.set([]);
    this.studentGrumpis.set([]);
    this.acquisitions.set([]);
    this.grumpisError.set(null);
    this.errorMessage.set(null);
    this.studentService.getStudent(studentId).subscribe({
      next: student => {
        this.inventoryItems.set(getInventoryItems(student));
        this.acquisitions.set(student.obtenciones_objetos ?? []);
        this.isLoading.set(false);
        if (this.section !== 'objects') this.loadStudentGrumpis(studentId);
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

  getGrumpiImagePath(grumpi: StudentGrumpi): string {
    return grumpi.img_general || getGrumpiImagePath(grumpi.n_grumpidex, 'general');
  }

  openItem(item: InventoryViewItem): void {
    this.selectedGrumpi.set(null);
    this.selectedItem.set(item);
    this.detailDialog?.nativeElement.showModal();
  }

  openGrumpi(grumpi: StudentGrumpi): void {
    this.selectedItem.set(null);
    this.selectedGrumpi.set(grumpi);
    this.detailDialog?.nativeElement.showModal();
  }

  closeDetail(): void {
    this.detailDialog?.nativeElement.close();
  }

  clearDetail(): void {
    if (this.detailDialog?.nativeElement.open) return;
    this.selectedItem.set(null);
    this.selectedGrumpi.set(null);
  }

  itemAcquisitions(item: InventoryViewItem): ObjectAcquisition[] {
    const key = item.id || item.nombre;
    return key ? this.acquisitions().filter(entry => entry.clave_objeto === key) : [];
  }

  validDate(value: string | null | undefined): string | null {
    return value && !Number.isNaN(Date.parse(value)) ? value : null;
  }
}
