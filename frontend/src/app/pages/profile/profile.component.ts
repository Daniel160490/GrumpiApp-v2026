import { Component, computed, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterModule } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';
import { Medalla } from '../../models/medalla/medalla.model';
import {
  ENERGY_TYPES,
  EnergyType,
  Student,
  StudentGrumpi
} from '../../models/student/student.model';
import { AuthService } from '../../services/auth.service';
import { StudentService } from '../../services/student.service';
import { getGrumpiImagePath } from '../../shared/image-assets';
import { getAvatarImagePath } from '../../shared/avatar-assets';
import { getInventoryItems } from '../../shared/inventory-items';
import { InventoryListComponent } from '../../shared/inventory-list.component';
import { ImageFallbackDirective } from '../../shared/image-fallback.directive';
import { FeedbackModalComponent } from '../../shared/feedback-modal.component';

interface EnergyDisplay {
  type: EnergyType;
  imagen: string;
  nombreKey: string;
  colorClass: string;
}

@Component({
  selector: 'app-profile',
  standalone: true,
  imports: [CommonModule, RouterModule, TranslateModule, ImageFallbackDirective, InventoryListComponent, FeedbackModalComponent],
  templateUrl: './profile.component.html',
  styleUrls: ['./profile.component.scss']
})
export class ProfileComponent implements OnInit {
  showLogoutConfirmation = false;
  readonly showGameUnavailable = signal(false);
  private logoutSession: string | null = null;
  readonly student = signal<Student | null>(null);
  readonly studentGrumpis = signal<StudentGrumpi[]>([]);
  readonly isLoading = signal(false);
  readonly isLoadingGrumpis = signal(false);
  readonly canRetry = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly grumpisError = signal<string | null>(null);
  readonly inventoryItems = computed(() => {
    const student = this.student();
    return student ? getInventoryItems(student) : [];
  });
  readonly totalEnergias = computed(() => {
    const inventory = this.student()?.energias;
    return inventory
      ? ENERGY_TYPES.reduce((total, type) => total + (inventory[type] ?? 0), 0)
      : 0;
  });
  readonly energiasList = computed(() => {
    const inventory = this.student()?.energias;
    return this.energyDisplay.map(energy => ({
      ...energy,
      cantidad: inventory?.[energy.type] ?? 0
    }));
  });
  readonly medallasAlumno = computed(() => {
    const earned = this.student()?.medallas ?? [];
    return this.medallasDisponibles.filter(medalla => earned.includes(medalla.id));
  });

  readonly medallasDisponibles: Medalla[] = [
    { id: 1, nombre: 'Agua', archivo: 'Medalla1_Agua.jpg' },
    { id: 2, nombre: 'Tierra', archivo: 'Medalla2_Tierra.jpg' },
    { id: 3, nombre: 'Vida', archivo: 'Medalla3_Vida.jpg' },
    { id: 4, nombre: 'Fuego', archivo: 'Medalla4_Fuego.jpg' },
    { id: 5, nombre: 'Aire', archivo: 'Medalla5_Aire.jpg' },
    { id: 6, nombre: 'Rayo', archivo: 'Medalla6_Rayo.jpg' },
    { id: 7, nombre: 'Normal', archivo: 'Medalla7_Normal.jpg' },
    { id: 8, nombre: 'Oscuridad', archivo: 'Medalla8_Oscuridad.jpg' },
    { id: 9, nombre: 'Luz', archivo: 'Medalla9_Luz.png' }
  ];

  private readonly energyDisplay: EnergyDisplay[] = [
    { type: 'Agua', imagen: 'assets/iconEnergies/Agua2.0.PNG', nombreKey: 'PROFILE_COMPONENT.ENERGIES.WATER', colorClass: 'bg-blue' },
    { type: 'Fuego', imagen: 'assets/iconEnergies/Fuego2.0.PNG', nombreKey: 'PROFILE_COMPONENT.ENERGIES.FIRE', colorClass: 'bg-red' },
    { type: 'Tierra', imagen: 'assets/iconEnergies/Tierra2.0.PNG', nombreKey: 'PROFILE_COMPONENT.ENERGIES.EARTH', colorClass: 'bg-orange' },
    { type: 'Aire', imagen: 'assets/iconEnergies/Aire2.0.PNG', nombreKey: 'PROFILE_COMPONENT.ENERGIES.WIND', colorClass: 'bg-gray' },
    { type: 'Rayo', imagen: 'assets/iconEnergies/Rayo2.0.PNG', nombreKey: 'PROFILE_COMPONENT.ENERGIES.LIGHTNING', colorClass: 'bg-orange' },
    { type: 'Luz', imagen: 'assets/iconEnergies/Luz2.0.PNG', nombreKey: 'PROFILE_COMPONENT.ENERGIES.LIGHT', colorClass: 'bg-yellow' },
    { type: 'Oscuridad', imagen: 'assets/iconEnergies/Oscuridad2.0.PNG', nombreKey: 'PROFILE_COMPONENT.ENERGIES.DARKNESS', colorClass: 'bg-purple' },
    { type: 'Vida', imagen: 'assets/iconEnergies/Vida2.0.PNG', nombreKey: 'PROFILE_COMPONENT.ENERGIES.LIFE', colorClass: 'bg-green' },
    { type: 'Normal', imagen: 'assets/iconEnergies/Normal2.0.PNG', nombreKey: 'PROFILE_COMPONENT.ENERGIES.NORMAL', colorClass: 'bg-gray' }
  ];

  constructor(
    private readonly authService: AuthService,
    private readonly studentService: StudentService,
    private readonly router: Router
  ) {}

  ngOnInit(): void {
    this.loadStudent();
  }

  loadStudent(): void {
    const id = this.authService.getStudentId();
    if (id === null) {
      this.student.set(null);
      this.studentGrumpis.set([]);
      this.canRetry.set(false);
      this.errorMessage.set('No hay un alumno seleccionado. Vuelve al inicio de sesión para elegir tu perfil.');
      return;
    }

    this.canRetry.set(true);
    this.isLoading.set(true);
    this.student.set(null);
    this.studentGrumpis.set([]);
    this.grumpisError.set(null);
    this.errorMessage.set(null);
    this.studentService.getStudent(id).subscribe({
      next: student => {
        this.student.set(student);
        this.isLoading.set(false);
        this.loadStudentGrumpis(student.id);
      },
      error: () => {
        this.errorMessage.set('No se pudo cargar tu perfil. Comprueba la conexión e inténtalo de nuevo.');
        this.isLoading.set(false);
      }
    });
  }

  loadStudentGrumpis(studentId = this.student()?.id): void {
    if (studentId === undefined) {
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
        this.grumpisError.set('No se pudo cargar tu colección de Grumpis. Inténtalo de nuevo.');
        this.isLoadingGrumpis.set(false);
      }
    });
  }

  readonly getAvatarImagePath = getAvatarImagePath;
  getGrumpiImagePath(nGrumpidex: string): string {
    return getGrumpiImagePath(nGrumpidex, 'general');
  }

  logOut(): void {
    this.router.navigateByUrl(this.authService.logout());
  }

  confirmLogout(): void {
    this.logoutSession = this.authService.studentSessionKey();
    this.showLogoutConfirmation = true;
  }

  finishLogout(accepted: boolean): void {
    this.showLogoutConfirmation = false;
    if (accepted && this.logoutSession && this.logoutSession === this.authService.studentSessionKey()) {
      this.logOut();
    }
    this.logoutSession = null;
  }

  disableRightClick(event: MouseEvent): void {
    event.preventDefault();
  }
}
