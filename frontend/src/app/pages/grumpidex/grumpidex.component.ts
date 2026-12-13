import { Component, computed, effect, HostListener, OnDestroy, OnInit, signal, untracked } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';
import { Grumpi } from '../../models/grumpi/grumpi.model';
import { GrumpiService } from '../../services/grumpi.service';
import { getGrumpiImagePath } from '../../shared/image-assets';
import { ImageFallbackDirective } from '../../shared/image-fallback.directive';
import { AuthService } from '../../services/auth.service';
import { StudentService } from '../../services/student.service';
import { FeedbackModalComponent } from '../../shared/feedback-modal.component';

@Component({
  selector: 'app-grumpidex',
  standalone: true,
  imports: [CommonModule, RouterModule, TranslateModule, ImageFallbackDirective, FeedbackModalComponent],
  templateUrl: './grumpidex.component.html',
  styleUrls: ['./grumpidex.component.scss']
})
export class GrumpidexComponent implements OnInit, OnDestroy {
  readonly grumpisList = signal<Grumpi[]>([]);
  readonly searchTerm = signal('');
  readonly filteredGrumpis = computed(() => {
    const term = this.searchTerm().trim().toLowerCase();
    return this.grumpisList().filter(grumpi =>
      grumpi.nombre.toLowerCase().includes(term) ||
      grumpi.n_grumpidex.toLowerCase().includes(term)
    );
  });
  readonly selectedGrumpi = signal<Grumpi | null>(null);
  readonly isLoading = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly ownedSpecies = signal<Set<string>>(new Set());
  readonly collectionLoading = signal(false);
  readonly collectionError = signal<string | null>(null);
  private collectionGeneration = 0;

  constructor(
    private readonly grumpiService: GrumpiService,
    private readonly authService: AuthService,
    private readonly studentService: StudentService
  ) {
    effect(() => {
      const sessionKey = this.authService.studentSessionKey();
      this.collectionGeneration++;
      this.ownedSpecies.set(new Set());
      this.collectionLoading.set(false);
      this.collectionError.set(null);
      if (sessionKey) {
        untracked(() => this.cargarColeccion());
      }
    }, { allowSignalWrites: true });
  }

  ngOnInit(): void {
    this.cargarGrumpis();
  }

  ngOnDestroy(): void {
    this.collectionGeneration++;
  }

  cargarColeccion(): void {
    const studentId = this.authService.getStudentId();
    const sessionKey = this.authService.studentSessionKey();
    const generation = ++this.collectionGeneration;
    this.ownedSpecies.set(new Set());
    this.collectionError.set(null);
    if (studentId === null || !sessionKey) {
      this.collectionLoading.set(false);
      this.collectionError.set('No se pudo identificar tu sesión de alumno. Vuelve a iniciar sesión.');
      return;
    }
    this.collectionLoading.set(true);
    this.studentService.getStudentProfileGrumpis(studentId).subscribe({
      next: grumpis => {
        if (generation !== this.collectionGeneration || sessionKey !== this.authService.studentSessionKey()) return;
        this.ownedSpecies.set(new Set(grumpis.map(grumpi => grumpi.n_grumpidex)));
        this.collectionLoading.set(false);
      },
      error: () => {
        if (generation !== this.collectionGeneration || sessionKey !== this.authService.studentSessionKey()) return;
        this.collectionError.set('No se pudo cargar tu colección de Grumpis.');
        this.collectionLoading.set(false);
      }
    });
  }

  cargarGrumpis(): void {
    this.isLoading.set(true);
    this.errorMessage.set(null);
    this.grumpiService.getGrumpis().subscribe({
      next: grumpis => {
        this.grumpisList.set(grumpis);
        this.isLoading.set(false);
      },
      error: () => {
        this.errorMessage.set('No se pudo cargar la Grumpidex. Comprueba la conexión e inténtalo de nuevo.');
        this.isLoading.set(false);
      }
    });
  }

  buscarGrumpi(event: Event): void {
    this.searchTerm.set((event.target as HTMLInputElement).value);
  }

  abrirFicha(grumpi: Grumpi): void {
    this.selectedGrumpi.set(grumpi);
  }

  cerrarFicha(): void {
    this.selectedGrumpi.set(null);
  }

  @HostListener('document:keydown.escape')
  cerrarFichaConEscape(): void {
    this.cerrarFicha();
  }

  getAcquisitionRequirements(grumpi: Grumpi): { cycle: number; text: string }[] {
    return [
      { cycle: 1, text: grumpi.Ciclo1 ?? '' },
      { cycle: 2, text: grumpi.Ciclo2 ?? '' },
      { cycle: 3, text: grumpi.Ciclo3 ?? '' }
    ].filter(requirement => requirement.text.trim().length > 0);
  }

  getCatalogImagePath(grumpi: Grumpi): string {
    return grumpi.img_conseguir || getGrumpiImagePath(grumpi.n_grumpidex, 'how-to');
  }

  getColorClass(tipo: string): string {
    const mapaColores: Record<string, string> = {
      vida: 'bg-vida',
      agua: 'bg-agua',
      fuego: 'bg-fuego',
      rayo: 'bg-rayo',
      aire: 'bg-aire',
      tierra: 'bg-tierra',
      luz: 'bg-luz',
      oscuridad: 'bg-oscuridad',
      normal: 'bg-normal'
    };
    return mapaColores[tipo.toLowerCase()] || 'bg-normal';
  }

  disableRightClick(event: MouseEvent): void {
    event.preventDefault();
  }
}
