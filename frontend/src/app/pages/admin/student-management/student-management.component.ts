import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, effect, OnDestroy, signal, untracked } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import {
  AdminStudentWrite,
  Encargado,
  DutyHistoryEntry,
  ENERGY_TYPES,
  EnergyInventory,
  EnergyType,
  RotationStatus,
  Student,
  StudentGrumpi
} from '../../../models/student/student.model';
import { Grumpi } from '../../../models/grumpi/grumpi.model';
import { ItemTienda } from '../../../models/itemTienda/itemTienda.model';
import { GrumpiService } from '../../../services/grumpi.service';
import { AuthService } from '../../../services/auth.service';
import { StudentService } from '../../../services/student.service';
import { getGrumpiImagePath } from '../../../shared/image-assets';
import { ImageFallbackDirective } from '../../../shared/image-fallback.directive';
import { FeedbackModalComponent } from '../../../shared/feedback-modal.component';
import { ConfirmationService } from '../../../shared/confirmation.service';

interface StudentDraft extends Student {
  originalCurso: number;
  medallasTexto: string;
  pinDraft: string;
  currencyAdjustmentDraft: number;
  inventoryJsonDraft: string;
  encargadoTipoDraft: string;
}

interface RotationScope {
  key: string;
  teacher_id: number;
  center_id: number;
  names: string;
}

@Component({
  standalone: true,
  imports: [CommonModule, FormsModule, TranslateModule, ImageFallbackDirective, FeedbackModalComponent],
  templateUrl: './student-management.component.html',
  styleUrls: ['./student-management.component.scss']
})
export class StudentManagementComponent implements OnDestroy {
  readonly selectedCycle = signal(1);
  readonly cycles = [1, 2, 3, 4, 5, 6];
  readonly energyTypes: EnergyType[] = [...ENERGY_TYPES];
  readonly students = signal<StudentDraft[]>([]);
  readonly filteredStudents = computed(() =>
    this.students().filter(student => student.originalCurso === this.selectedCycle())
  );
  readonly selectedRotationScope = signal('');
  readonly rotationScopes = computed<RotationScope[]>(() => {
    const groups = new Map<string, RotationScope>();
    for (const student of this.filteredStudents()) {
      if (!student.teacher_id || !student.center_id) continue;
      const key = `${student.teacher_id}:${student.center_id}`;
      const existing = groups.get(key);
      if (existing) {
        existing.names += `, ${student.name}`;
      } else {
        groups.set(key, { key, teacher_id: student.teacher_id, center_id: student.center_id, names: student.name });
      }
    }
    return [...groups.values()];
  });
  readonly currentRotationScope = computed(() => {
    const scopes = this.rotationScopes();
    return scopes.length === 1 ? scopes[0] : scopes.find(scope => scope.key === this.selectedRotationScope()) ?? null;
  });
  readonly rotationScopeKey = computed(() => this.currentRotationScope()?.key ?? null);
  readonly isLoading = signal(false);
  readonly canRetry = signal(false);
  readonly savingId = signal<number | null>(null);
  readonly adjustingId = signal<number | null>(null);
  readonly energyDrafts = signal<Record<number, Partial<Record<EnergyType, number | null>>>>({});
  readonly savingInventoryId = signal<number | null>(null);
  readonly selectedInventoryStudentId = signal<number | null>(null);
  readonly deletingId = signal<number | null>(null);
  readonly removingGrumpiId = signal<number | null>(null);
  readonly isCreating = signal(false);
  readonly isCreateFormOpen = signal(false);
  readonly newStudentName = signal('');
  readonly newStudentCourse = signal(1);
  readonly errorMessage = signal<string | null>(null);
  readonly successMessage = signal<string | null>(null);
  readonly successStudentName = signal('');
  readonly copyMessage = signal<string | null>(null);
  readonly objectCatalog = signal<ItemTienda[]>([]);
  readonly objectCatalogLoading = signal(false);
  readonly objectCatalogError = signal<string | null>(null);
  readonly selectedObjectIds = signal<Record<number, string[]>>({});
  readonly assigningObjectsId = signal<number | null>(null);
  readonly encargados = signal<Encargado[]>([]);
  readonly encargadosLoading = signal(false);
  readonly encargadosError = signal<string | null>(null);
  readonly savingEncargadoId = signal<number | null>(null);
  readonly encargadoSaveError = signal<{ studentId: number; message: string } | null>(null);
  readonly rotationStatus = signal<RotationStatus | null>(null);
  readonly rotationLoading = signal(false);
  readonly rotationError = signal<string | null>(null);
  readonly rotating = signal(false);
  readonly histories = signal<Record<number, DutyHistoryEntry[]>>({});
  readonly historyLoading = signal<Record<number, boolean>>({});
  readonly historyErrors = signal<Record<number, boolean>>({});
  readonly dutyCategories = ['clase', 'equipo'] as const;

  readonly catalogGrumpis = signal<Grumpi[]>([]);
  readonly catalogLoading = signal(false);
  readonly catalogError = signal<string | null>(null);
  readonly selectedGrumpisStudentId = signal<number | null>(null);
  readonly studentGrumpis = signal<StudentGrumpi[]>([]);
  readonly loadingGrumpis = signal(false);
  readonly grumpisError = signal<string | null>(null);
  readonly selectedSpecies = signal('');
  readonly evolutionTargets = signal<Record<number, string>>({});
  readonly isAssigningGrumpi = signal(false);
  readonly evolvingGrumpiId = signal<number | null>(null);
  private lastStaffSessionKey: string | null = null;
  private studentLoadGeneration = 0;
  private successTimer?: ReturnType<typeof setTimeout>;
  private copyTimer?: ReturnType<typeof setTimeout>;
  private copyGeneration = 0;
  private destroyed = false;
  private confirmingDelete = false;
  private confirmingRemoval = false;
  private confirmingRotation = false;
  private rotationGeneration = 0;
  private rotationViewGeneration = 0;
  private historyGeneration: Record<number, number> = {};
  private needsRotationRefresh = false;
  private readonly rotationTimer: ReturnType<typeof setInterval>;

  constructor(
    private readonly studentService: StudentService,
    private readonly grumpiService: GrumpiService,
    private readonly authService: AuthService,
    private readonly translate: TranslateService,
    private readonly confirmations: ConfirmationService
  ) {
    effect(() => {
      const sessionKey = this.authService.staffSessionKey();
      if (sessionKey === this.lastStaffSessionKey) {
        return;
      }

      this.lastStaffSessionKey = sessionKey;
      this.resetForSession();
      if (sessionKey !== null) {
        this.loadStudents();
        this.loadGrumpiCatalog();
        this.loadObjectCatalog();
        this.loadEncargados();
      }
    }, { allowSignalWrites: true });
    effect(() => {
      const sessionKey = this.authService.staffSessionKey();
      const course = this.selectedCycle();
      const scopeKey = this.rotationScopeKey();
      untracked(() => {
        this.rotationGeneration++;
        this.rotationViewGeneration++;
        this.rotationStatus.set(null);
        this.rotationError.set(null);
        this.rotationLoading.set(false);
        this.rotating.set(false);
        this.needsRotationRefresh = false;
        if (sessionKey && scopeKey) this.loadRotationStatus(course);
      });
    }, { allowSignalWrites: true });
    this.rotationTimer = setInterval(() => {
      if (this.authService.staffSessionKey() && !this.rotating()) {
        this.loadRotationStatus(this.selectedCycle());
      }
    }, 60_000);
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    clearInterval(this.rotationTimer);
    this.rotationGeneration++;
    this.clearConfirmationTimers();
  }

  loadRotationStatus(course = this.selectedCycle(), forceRefresh = false): void {
    const session = this.authService.staffSessionKey();
    const scope = this.currentRotationScope();
    if (!session || !scope) return;
    const generation = ++this.rotationGeneration;
    this.rotationLoading.set(true);
    this.studentService.getRotationStatus(course, scope).subscribe({
      next: status => {
        if (!this.isCurrentRotation(session, course, generation, scope.key)) return;
        const previous = this.rotationStatus();
        this.rotationStatus.set(status);
        this.rotationError.set(null);
        this.rotationLoading.set(false);
        if (status.estado === 'realizada' && (forceRefresh || this.needsRotationRefresh
          || (previous && JSON.stringify(previous) !== JSON.stringify(status)))) {
          this.needsRotationRefresh = true;
          this.refreshRotatedStudents(status, session);
        }
      },
      error: () => {
        if (!this.isCurrentRotation(session, course, generation, scope.key)) return;
        this.rotationLoading.set(false);
        this.rotationStatus.set(null);
        this.needsRotationRefresh = true;
        this.rotationError.set('ADMIN_STUDENTS.ROTATION.STATUS_ERROR');
      }
    });
  }

  async rotateNow(): Promise<void> {
    if (this.rotationBlocked() || this.confirmingRotation) return;
    const session = this.authService.staffSessionKey();
    const course = this.selectedCycle();
    const scope = this.currentRotationScope();
    if (!session || !scope) return;
    const viewGeneration = this.rotationViewGeneration;
    this.confirmingRotation = true;
    const accepted = await this.confirmations.confirm(
      this.translate.instant('ADMIN_STUDENTS.ROTATION.CONFIRM', {
        course, teacher: scope.teacher_id, center: scope.center_id
      })
    );
    this.confirmingRotation = false;
    if (!accepted || this.destroyed || session !== this.authService.staffSessionKey()
      || viewGeneration !== this.rotationViewGeneration || course !== this.selectedCycle()
      || scope.key !== this.currentRotationScope()?.key || this.rotationBlocked()) return;
    const generation = ++this.rotationGeneration;
    this.rotating.set(true);
    this.rotationLoading.set(false);
    this.rotationError.set(null);
    this.studentService.rotateDuties(course, {
      teacher_id: scope.teacher_id, center_id: scope.center_id
    }).subscribe({
      next: status => {
        if (!this.isCurrentRotation(session, course, generation, scope.key)) return;
        this.rotating.set(false);
        this.rotationStatus.set(status);
        this.needsRotationRefresh = true;
        this.refreshRotatedStudents(status, session);
      },
      error: error => {
        if (!this.isCurrentRotation(session, course, generation, scope.key)) return;
        this.rotating.set(false);
        this.rotationStatus.set(null);
        this.needsRotationRefresh = true;
        this.rotationError.set(this.getErrorMessage(error, 'ADMIN_STUDENTS.ROTATION.ROTATE_ERROR'));
      }
    });
  }

  rotationBlocked(): boolean {
    return this.rotating() || this.savingEncargadoId() !== null || this.savingId() !== null
      || this.adjustingId() !== null || this.deletingId() !== null
      || this.savingInventoryId() !== null || this.assigningObjectsId() !== null;
  }

  private isCurrentRotation(session: string, course: number, generation: number, scopeKey: string): boolean {
    return !this.destroyed && session === this.authService.staffSessionKey()
      && course === this.selectedCycle() && scopeKey === this.rotationScopeKey()
      && generation === this.rotationGeneration;
  }

  private refreshRotatedStudents(status: RotationStatus, session: string): void {
    const viewGeneration = this.rotationViewGeneration;
    this.studentService.getAdminStudents(status.curso).subscribe({
      next: fresh => {
        if (!this.isCurrentRotationView(session, status, viewGeneration)) return;
        this.needsRotationRefresh = false;
        const byId = new Map(fresh.filter(student => student.teacher_id === status.teacher_id
          && student.center_id === status.center_id).map(student => [student.id, student]));
        this.students.update(students => students.map(current => {
          const updated = byId.get(current.id);
          if (!updated) return current;
          const hadUnchangedSelection = current.encargadoTipoDraft === (current.encargado?.tipo ?? '');
          return {
            ...current, rol_encargado: updated.rol_encargado, encargado: updated.encargado,
            encargados: updated.encargados,
            encargadoTipoDraft: hadUnchangedSelection ? (updated.encargado?.tipo ?? '') : current.encargadoTipoDraft
          };
        }));
        for (const id of byId.keys()) {
          if (this.histories()[id] || this.historyLoading()[id]) this.loadDutyHistory(id);
        }
      },
      error: () => {
        if (this.isCurrentRotationView(session, status, viewGeneration)) {
          this.rotationError.set('ADMIN_STUDENTS.ROTATION.REFRESH_ERROR');
        }
      }
    });
  }

  private isCurrentRotationView(session: string, status: RotationStatus, viewGeneration: number): boolean {
    return !this.destroyed && session === this.authService.staffSessionKey()
      && viewGeneration === this.rotationViewGeneration
      && status.curso === this.selectedCycle()
      && this.currentRotationScope()?.key === `${status.teacher_id}:${status.center_id}`
      && JSON.stringify(status) === JSON.stringify(this.rotationStatus());
  }

  loadDutyHistory(id: number): void {
    const session = this.authService.staffSessionKey();
    if (!session) return;
    const generation = (this.historyGeneration[id] ?? 0) + 1;
    this.historyGeneration[id] = generation;
    this.historyLoading.update(states => ({ ...states, [id]: true }));
    this.historyErrors.update(states => ({ ...states, [id]: false }));
    this.studentService.getDutyHistory(id).subscribe({
      next: history => {
        if (this.destroyed || session !== this.authService.staffSessionKey() || this.historyGeneration[id] !== generation) return;
        this.histories.update(histories => ({ ...histories, [id]: history }));
        this.historyLoading.update(states => ({ ...states, [id]: false }));
      },
      error: () => {
        if (this.destroyed || session !== this.authService.staffSessionKey() || this.historyGeneration[id] !== generation) return;
        this.historyLoading.update(states => ({ ...states, [id]: false }));
        this.historyErrors.update(states => ({ ...states, [id]: true }));
      }
    });
  }

  dutyCycle(id: number, category: 'clase' | 'equipo'): { cycle: number; used: string[]; completed: boolean } {
    const entries = (this.histories()[id] ?? []).filter(entry => entry.categoria === category);
    let cycle = Math.max(1, ...entries.map(entry => entry.ciclo));
    let used = entries.filter(entry => entry.ciclo === cycle).map(entry => entry.tipo);
    const roles = this.encargados().filter(role => role.categoria === category);
    const completed = roles.length > 0 && roles.every(role => used.includes(role.tipo));
    if (completed) {
      cycle++;
      used = [];
    }
    return { cycle, used, completed };
  }

  dutyName(type: string): string {
    return this.encargados().find(role => role.tipo === type)?.nombre ?? type;
  }

  loadStudents(): void {
    const sessionKey = this.authService.staffSessionKey();
    const generation = ++this.studentLoadGeneration;
    this.isLoading.set(true);
    this.canRetry.set(false);
    this.errorMessage.set(null);
    this.successMessage.set(null);
    this.studentService.getAdminStudents().subscribe({
      next: students => {
        if (
          generation !== this.studentLoadGeneration
          || sessionKey !== this.authService.staffSessionKey()
        ) {
          return;
        }
        this.students.set(students.map(student => this.toDraft(student)));
        this.isLoading.set(false);
      },
      error: error => {
        if (
          generation !== this.studentLoadGeneration
          || sessionKey !== this.authService.staffSessionKey()
        ) {
          return;
        }
        this.errorMessage.set(this.getErrorMessage(error, 'ADMIN_STUDENTS.ERROR.LOAD'));
        this.canRetry.set(true);
        this.isLoading.set(false);
      }
    });
  }

  energyTotal(student: StudentDraft): number {
    return this.energyTypes.reduce((total, type) => total + (student.energias[type] ?? 0), 0);
  }

  getGrumpiImagePath(nGrumpidex: string): string {
    return getGrumpiImagePath(nGrumpidex, 'general');
  }

  getEnergyIconPath(energy: EnergyType): string {
    return `assets/iconEnergies/${energy}2.0.PNG`;
  }

  loadEncargados(): void {
    const sessionKey = this.authService.staffSessionKey();
    this.encargadosLoading.set(true);
    this.encargadosError.set(null);
    this.studentService.getEncargados().subscribe({
      next: roles => {
        if (sessionKey !== this.authService.staffSessionKey()) return;
        this.encargados.set(roles);
        this.encargadosLoading.set(false);
      },
      error: () => {
        if (sessionKey !== this.authService.staffSessionKey()) return;
        this.encargadosError.set('No se pudieron cargar los encargos. Inténtalo de nuevo.');
        this.encargadosLoading.set(false);
      }
    });
  }

  selectedEncargado(student: StudentDraft): Encargado | undefined {
    return this.encargados().find(role => role.tipo === student.encargadoTipoDraft);
  }

  isEncargadoBlocked(studentId: number): boolean {
    return this.rotating()
      || this.savingEncargadoId() !== null
      || this.savingId() === studentId
      || this.adjustingId() === studentId
      || this.savingInventoryId() === studentId
      || this.assigningObjectsId() === studentId
      || this.deletingId() === studentId;
  }

  saveEncargado(student: StudentDraft): void {
    if (this.isEncargadoBlocked(student.id)) return;
    const sessionKey = this.authService.staffSessionKey();
    const tipo = student.encargadoTipoDraft || null;
    if (tipo !== null && !this.encargados().some(role => role.tipo === tipo)) {
      this.encargadoSaveError.set({ studentId: student.id, message: 'Selecciona un encargo válido.' });
      return;
    }
    this.savingEncargadoId.set(student.id);
    this.encargadoSaveError.set(null);
    this.studentService.assignStudentEncargado(student.id, tipo).subscribe({
      next: response => {
        if (sessionKey !== this.authService.staffSessionKey()) return;
        this.students.update(students => students.map(current => current.id === student.id
          ? {
              ...current,
              rol_encargado: response.student.rol_encargado,
              encargado: response.student.encargado,
              encargados: response.student.encargados,
              encargadoTipoDraft: response.student.encargado?.tipo ?? ''
            }
          : current));
        this.savingEncargadoId.set(null);
        if (this.histories()[student.id]) this.loadDutyHistory(student.id);
        this.showSuccess('Encargo guardado.');
        this.successStudentName.set(student.nombre);
      },
      error: error => {
        if (sessionKey !== this.authService.staffSessionKey()) return;
        this.encargadoSaveError.set({
          studentId: student.id,
          message: this.getErrorMessage(error, 'No se pudo guardar el encargo. Inténtalo de nuevo.')
        });
        this.savingEncargadoId.set(null);
      }
    });
  }

  toggleCreateForm(): void {
    this.isCreateFormOpen.update(open => !open);
    this.errorMessage.set(null);
  }

  createStudent(): void {
    const nombre = this.newStudentName().trim();
    const curso = this.newStudentCourse();
    if (!nombre || nombre.length > 100) {
      this.errorMessage.set('ADMIN_STUDENTS.ERROR.NAME');
      return;
    }
    if (!Number.isInteger(curso) || curso < 1 || curso > 6) {
      this.errorMessage.set('ADMIN_STUDENTS.ERROR.COURSE');
      return;
    }
    const centerId = this.authService.getStaffCenterId();
    if (!Number.isInteger(centerId) || centerId === null) {
      this.errorMessage.set('ADMIN_STUDENTS.ERROR.CENTER');
      return;
    }

    const energias: EnergyInventory = {
      Agua: 0,
      Fuego: 0,
      Tierra: 0,
      Aire: 0,
      Rayo: 0,
      Luz: 0,
      Oscuridad: 0,
      Vida: 0,
      Normal: 0
    };
    const student: AdminStudentWrite = {
      nombre,
      curso,
      grumpidolares: 0,
      energias,
      medallas: [],
      rol_encargado: false,
      center_id: centerId
    };

    this.isCreating.set(true);
    this.errorMessage.set(null);
    this.canRetry.set(false);
    this.successMessage.set(null);
    this.studentService.createAdminStudent(student).subscribe({
      next: response => {
        this.students.update(students => [...students, this.toDraft(response.student)]);
        this.selectedCycle.set(curso);
        this.newStudentName.set('');
        this.newStudentCourse.set(curso);
        this.isCreateFormOpen.set(false);
        this.showSuccess('ADMIN_STUDENTS.SUCCESS.CREATED');
        this.successStudentName.set(response.student.nombre);
        this.isCreating.set(false);
      },
      error: error => {
        this.errorMessage.set(this.getErrorMessage(error, 'ADMIN_STUDENTS.ERROR.CREATE'));
        this.isCreating.set(false);
      }
    });
  }

  save(student: StudentDraft): void {
    if (this.rotating() || this.adjustingId() === student.id) return;
    const changes = this.createUpdate(student);
    if (!changes) {
      return;
    }

    this.savingId.set(student.id);
    this.errorMessage.set(null);
    this.canRetry.set(false);
    this.successMessage.set(null);
    this.studentService.updateAdminStudent(student.id, changes).subscribe({
      next: response => {
        const updated = this.toDraft(response.student);
        this.students.update(students =>
          students.map(current => current.id === updated.id ? updated : current)
        );
        this.showSuccess('ADMIN_STUDENTS.SUCCESS.SAVED');
        this.successStudentName.set(updated.nombre);
        this.savingId.set(null);
      },
      error: error => {
        this.errorMessage.set(this.getErrorMessage(error, 'ADMIN_STUDENTS.ERROR.SAVE'));
        this.savingId.set(null);
      }
    });
  }

  async deleteStudent(student: StudentDraft): Promise<void> {
    if (this.deletingId() !== null || this.confirmingDelete || this.adjustingId() === student.id) return;
    const session = this.authService.staffSessionKey();
    const confirmation = this.translate.instant('ADMIN_STUDENTS.CONFIRM_DELETE', {
      name: student.nombre
    });
    this.confirmingDelete = true;
    const accepted = await this.confirmations.confirm(confirmation);
    this.confirmingDelete = false;
    if (!accepted || this.destroyed || !session || session !== this.authService.staffSessionKey() ||
        this.deletingId() !== null || this.adjustingId() === student.id) return;

    this.deletingId.set(student.id);
    this.errorMessage.set(null);
    this.canRetry.set(false);
    this.successMessage.set(null);
    this.studentService.deleteAdminStudent(student.id).subscribe({
      next: () => {
        this.students.update(students => students.filter(current => current.id !== student.id));
        if (this.selectedGrumpisStudentId() === student.id) {
          this.selectedGrumpisStudentId.set(null);
          this.studentGrumpis.set([]);
        }
        if (this.selectedInventoryStudentId() === student.id) {
          this.selectedInventoryStudentId.set(null);
        }
        this.showSuccess('ADMIN_STUDENTS.SUCCESS.DELETED');
        this.successStudentName.set(student.nombre);
        this.deletingId.set(null);
      },
      error: error => {
        this.errorMessage.set(this.getErrorMessage(error, 'ADMIN_STUDENTS.ERROR.DELETE'));
        this.deletingId.set(null);
      }
    });
  }

  savePin(student: StudentDraft): void {
    if (this.adjustingId() === student.id) return;
    if (!/^[0-9]{4}$/.test(student.pinDraft)) {
      this.errorMessage.set('ADMIN_STUDENTS.ERROR.PIN');
      return;
    }

    this.savingId.set(student.id);
    this.errorMessage.set(null);
    this.canRetry.set(false);
    this.successMessage.set(null);
    this.studentService.setStudentPin(student.id, student.pinDraft).subscribe({
      next: response => {
        const updated = this.toDraft(response.student);
        this.students.update(students =>
          students.map(current => current.id === updated.id ? updated : current)
        );
        this.showSuccess('ADMIN_STUDENTS.SUCCESS.PIN');
        this.successStudentName.set(student.nombre);
        this.savingId.set(null);
      },
      error: error => {
        this.errorMessage.set(this.getErrorMessage(error, 'ADMIN_STUDENTS.ERROR.PIN_SAVE'));
        this.savingId.set(null);
      }
    });
  }

  adjustBalance(student: StudentDraft, direction: 1 | -1): void {
    const amount = student.currencyAdjustmentDraft;
    if (this.adjustingId() !== null || this.isEncargadoBlocked(student.id)) return;
    if (!Number.isSafeInteger(amount) || amount <= 0) {
      this.errorMessage.set('ADMIN_STUDENTS.ERROR.ADJUSTMENT_AMOUNT');
      return;
    }

    const adjustment = { grumpidolares_delta: amount * direction };
    this.adjustingId.set(student.id);
    this.errorMessage.set(null);
    this.canRetry.set(false);
    this.successMessage.set(null);
    this.studentService.adjustAdminStudent(student.id, adjustment).subscribe({
      next: response => {
        const updated = this.toDraft(response.student);
        this.students.update(students =>
          students.map(current => current.id === updated.id ? updated : current)
        );
        this.showSuccess('ADMIN_STUDENTS.SUCCESS.ADJUSTED');
        this.successStudentName.set(updated.nombre);
        this.adjustingId.set(null);
      },
      error: error => {
        this.errorMessage.set(this.getErrorMessage(error, 'ADMIN_STUDENTS.ERROR.ADJUST'));
        this.adjustingId.set(null);
      }
    });
  }

  setEnergyDraft(studentId: number, type: EnergyType, value: number | null): void {
    this.energyDrafts.update(drafts => ({
      ...drafts, [studentId]: { ...drafts[studentId], [type]: value }
    }));
  }

  energyDraft(studentId: number, type: EnergyType): number | null {
    const value = this.energyDrafts()[studentId]?.[type];
    return value === undefined ? 0 : value;
  }

  saveEnergyBatch(student: StudentDraft): void {
    if (this.adjustingId() !== null || this.isEncargadoBlocked(student.id)) return;
    const draft = this.energyDrafts()[student.id] ?? {};
    const deltas: Partial<EnergyInventory> = {};
    for (const type of this.energyTypes) {
      const amount = draft[type] === undefined ? 0 : draft[type];
      if (amount === null || !Number.isSafeInteger(amount) || amount < 0) {
        this.errorMessage.set('COLLECTION.INVALID_ENERGY_BATCH');
        return;
      }
      if (amount > 0) deltas[type] = amount;
    }
    if (!Object.keys(deltas).length) {
      this.errorMessage.set('COLLECTION.EMPTY_ENERGY_BATCH');
      return;
    }
    const session = this.authService.staffSessionKey();
    this.adjustingId.set(student.id);
    this.errorMessage.set(null);
    this.canRetry.set(false);
    this.successMessage.set(null);
    this.studentService.adjustAdminStudent(student.id, { energias_delta: deltas }).subscribe({
      next: response => {
        if (session !== this.authService.staffSessionKey()) return;
        this.students.update(students => students.map(current => current.id === student.id
          ? { ...current, energias: { ...response.student.energias } } : current));
        this.energyDrafts.update(drafts => {
          const next = { ...drafts };
          delete next[student.id];
          return next;
        });
        this.adjustingId.set(null);
        this.showSuccess('ADMIN_STUDENTS.SUCCESS.ADJUSTED');
        this.successStudentName.set(student.nombre);
      },
      error: error => {
        if (session !== this.authService.staffSessionKey()) return;
        this.errorMessage.set(this.getErrorMessage(error, 'ADMIN_STUDENTS.ERROR.ADJUST'));
        this.adjustingId.set(null);
      }
    });
  }

  toggleInventory(student: StudentDraft): void {
    if (this.selectedInventoryStudentId() === student.id) {
      this.selectedInventoryStudentId.set(null);
      return;
    }
    student.inventoryJsonDraft = JSON.stringify(student.objetos, null, 2);
    this.selectedInventoryStudentId.set(student.id);
    this.errorMessage.set(null);
  }

  toggleObjectSelection(studentId: number, itemId: string): void {
    this.selectedObjectIds.update(selection => {
      const current = selection[studentId] ?? [];
      const next = current.includes(itemId)
        ? current.filter(id => id !== itemId)
        : [...current, itemId];
      return { ...selection, [studentId]: next };
    });
  }

  isObjectSelected(studentId: number, itemId: string): boolean {
    return (this.selectedObjectIds()[studentId] ?? []).includes(itemId);
  }

  hasSelectedObjects(studentId: number): boolean {
    return (this.selectedObjectIds()[studentId] ?? []).length > 0;
  }

  assignObjects(student: StudentDraft): void {
    const itemIds = this.selectedObjectIds()[student.id] ?? [];
    if (itemIds.length === 0 || this.assigningObjectsId() !== null || this.adjustingId() === student.id) {
      return;
    }

    this.assigningObjectsId.set(student.id);
    this.errorMessage.set(null);
    this.studentService.assignStudentObjects(student.id, itemIds).subscribe({
      next: response => {
        const updated = this.toDraft(response.student);
        this.students.update(students =>
          students.map(current => current.id === updated.id ? updated : current)
        );
        this.selectedObjectIds.update(selection => ({
          ...selection,
          [student.id]: []
        }));
        this.showSuccess('ADMIN_STUDENTS.SUCCESS.OBJECTS');
        this.successStudentName.set(updated.nombre);
        this.assigningObjectsId.set(null);
      },
      error: error => {
        this.errorMessage.set(this.getErrorMessage(
          error,
          'ADMIN_STUDENTS.ERROR.ASSIGN_OBJECTS'
        ));
        this.assigningObjectsId.set(null);
      }
    });
  }

  saveInventory(student: StudentDraft): void {
    if (this.adjustingId() === student.id) return;
    let parsed: unknown;
    try {
      parsed = JSON.parse(student.inventoryJsonDraft);
    } catch {
      this.errorMessage.set('ADMIN_STUDENTS.ERROR.INVALID_OBJECTS');
      return;
    }
    if (!Array.isArray(parsed) && (parsed === null || typeof parsed !== 'object')) {
      this.errorMessage.set('ADMIN_STUDENTS.ERROR.INVALID_OBJECTS');
      return;
    }

    const objetos = Array.isArray(parsed)
      ? parsed
      : Object.fromEntries(Object.entries(parsed));
    this.savingInventoryId.set(student.id);
    this.errorMessage.set(null);
    this.canRetry.set(false);
    this.successMessage.set(null);
    this.studentService.patchAdminStudent(student.id, { objetos }).subscribe({
      next: response => {
        const updated = this.toDraft(response.student);
        this.students.update(students =>
          students.map(current => current.id === updated.id ? updated : current)
        );
        this.showSuccess('ADMIN_STUDENTS.SUCCESS.OBJECTS');
        this.successStudentName.set(updated.nombre);
        this.savingInventoryId.set(null);
      },
      error: error => {
        this.errorMessage.set(this.getErrorMessage(error, 'ADMIN_STUDENTS.ERROR.SAVE_OBJECTS'));
        this.savingInventoryId.set(null);
      }
    });
  }

  toggleStudentGrumpis(studentId: number): void {
    if (this.selectedGrumpisStudentId() === studentId) {
      this.selectedGrumpisStudentId.set(null);
      this.studentGrumpis.set([]);
      return;
    }

    this.selectedGrumpisStudentId.set(studentId);
    this.selectedSpecies.set('');
    this.studentGrumpis.set([]);
    this.loadStudentGrumpis(studentId);
  }

  loadStudentGrumpis(studentId: number): void {
    this.loadingGrumpis.set(true);
    this.grumpisError.set(null);
    this.studentService.getStudentGrumpis(studentId).subscribe({
      next: grumpis => {
        if (this.selectedGrumpisStudentId() === studentId) {
          this.studentGrumpis.set(grumpis);
        }
        this.loadingGrumpis.set(false);
      },
      error: error => {
        if (this.selectedGrumpisStudentId() === studentId) {
          this.grumpisError.set(this.getErrorMessage(
            error,
            'ADMIN_STUDENTS.ERROR.LOAD_GRUMPIS'
          ));
        }
        this.loadingGrumpis.set(false);
      }
    });
  }

  assignGrumpi(studentId: number): void {
    const species = this.selectedSpecies();
    if (!species || this.isAssigningGrumpi()) {
      return;
    }

    this.isAssigningGrumpi.set(true);
    this.grumpisError.set(null);
    this.studentService.assignStudentGrumpi(studentId, species).subscribe({
      next: () => {
        this.selectedSpecies.set('');
        this.loadStudentGrumpis(studentId);
        this.isAssigningGrumpi.set(false);
      },
      error: error => {
        this.grumpisError.set(this.getErrorMessage(
          error,
          'ADMIN_STUDENTS.ERROR.ASSIGN_GRUMPI'
        ));
        this.isAssigningGrumpi.set(false);
      }
    });
  }

  setEvolutionTarget(grumpiId: number, target: string): void {
    this.evolutionTargets.update(targets => ({ ...targets, [grumpiId]: target }));
  }

  hasOwnedSpecies(nGrumpidex: string): boolean {
    return this.studentGrumpis().some(grumpi => grumpi.n_grumpidex === nGrumpidex);
  }

  evolveGrumpi(studentId: number, grumpi: StudentGrumpi): void {
    const target = this.evolutionTargets()[grumpi.id];
    if (!target || this.evolvingGrumpiId() !== null) {
      return;
    }

    this.evolvingGrumpiId.set(grumpi.id);
    this.grumpisError.set(null);
    this.studentService.evolveStudentGrumpi(studentId, grumpi.id, target).subscribe({
      next: () => {
        this.evolutionTargets.update(targets => {
          const updated = { ...targets };
          delete updated[grumpi.id];
          return updated;
        });
        this.loadStudentGrumpis(studentId);
        this.evolvingGrumpiId.set(null);
      },
      error: error => {
        this.grumpisError.set(this.getErrorMessage(
          error,
          'ADMIN_STUDENTS.ERROR.EVOLVE_GRUMPI'
        ));
        this.evolvingGrumpiId.set(null);
      }
    });
  }

  async removeGrumpi(student: StudentDraft, grumpi: StudentGrumpi): Promise<void> {
    if (this.removingGrumpiId() !== null || this.confirmingRemoval) return;
    const session = this.authService.staffSessionKey();
    const confirmation = this.translate.instant('ADMIN_STUDENTS.CONFIRM_REMOVE_GRUMPI', {
      name: grumpi.nombre,
      student: student.nombre
    });
    this.confirmingRemoval = true;
    const accepted = await this.confirmations.confirm(confirmation);
    this.confirmingRemoval = false;
    if (!accepted || this.destroyed || !session || session !== this.authService.staffSessionKey() ||
        this.removingGrumpiId() !== null) return;

    this.removingGrumpiId.set(grumpi.id);
    this.grumpisError.set(null);
    this.studentService.removeStudentGrumpi(student.id, grumpi.id).subscribe({
      next: () => {
        this.studentGrumpis.update(grumpis =>
          grumpis.filter(current => current.id !== grumpi.id)
        );
        this.removingGrumpiId.set(null);
      },
      error: error => {
        this.grumpisError.set(this.getErrorMessage(
          error,
          'ADMIN_STUDENTS.ERROR.REMOVE_GRUMPI'
        ));
        this.removingGrumpiId.set(null);
      }
    });
  }

  copyPersonalLink(student: StudentDraft): void {
    const centerId = student.center_id ?? this.authService.getStaffCenterId();
    if (
      !Number.isInteger(centerId)
      || centerId === null
      || !student.access_token
    ) {
      this.errorMessage.set('ADMIN_STUDENTS.ERROR.CENTER');
      return;
    }

    const url = new URL(`/acceso/${encodeURIComponent(student.access_token)}`, window.location.origin);
    url.searchParams.set('center_id', String(centerId));
    url.searchParams.set('student_id', String(student.id));
    void this.copyText(url.toString(), student, 'ADMIN_STUDENTS.SUCCESS.PERSONAL_LINK', 'ADMIN_STUDENTS.ERROR.PERSONAL_LINK');
  }

  copyAccessCode(student: StudentDraft): void {
    if (!student.access_code) {
      this.copyGeneration++;
      this.copyMessage.set(null);
      this.errorMessage.set('ADMIN_STUDENTS.ERROR.ACCESS_CODE_UNAVAILABLE');
      this.canRetry.set(false);
      return;
    }
    void this.copyText(student.access_code, student, 'ADMIN_STUDENTS.SUCCESS.ACCESS_CODE', 'ADMIN_STUDENTS.ERROR.ACCESS_CODE_COPY');
  }

  private async copyText(text: string, student: StudentDraft, success: string, error: string): Promise<void> {
    const session = this.authService.staffSessionKey();
    const generation = ++this.copyGeneration;
    this.errorMessage.set(null);
    this.canRetry.set(false);
    this.copyMessage.set(null);
    if (!session) {
      this.errorMessage.set('ADMIN_STUDENTS.ERROR.PERMISSION');
      return;
    }
    if (!navigator.clipboard?.writeText) {
      this.errorMessage.set(error);
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      if (!this.destroyed && session === this.authService.staffSessionKey() && generation === this.copyGeneration) {
        this.errorMessage.set(error);
      }
      return;
    }
    if (this.destroyed || session !== this.authService.staffSessionKey() || generation !== this.copyGeneration) return;
    this.successStudentName.set(student.nombre);
    this.showCopySuccess(success);
  }

  private loadGrumpiCatalog(): void {
    this.catalogLoading.set(true);
    this.catalogError.set(null);
    this.grumpiService.getGrumpis().subscribe({
      next: grumpis => {
        this.catalogGrumpis.set(grumpis);
        this.catalogLoading.set(false);
      },
      error: () => {
        this.catalogError.set('ADMIN_STUDENTS.ERROR.LOAD_CATALOG');
        this.catalogLoading.set(false);
      }
    });
  }

  private loadObjectCatalog(): void {
    this.objectCatalogLoading.set(true);
    this.objectCatalogError.set(null);
    this.studentService.getObjects().subscribe({
      next: objects => {
        this.objectCatalog.set(objects);
        this.objectCatalogLoading.set(false);
      },
      error: () => {
        this.objectCatalogError.set('ADMIN_STUDENTS.ERROR.LOAD_OBJECTS');
        this.objectCatalogLoading.set(false);
      }
    });
  }

  private resetForSession(): void {
    this.clearConfirmationTimers();
    this.studentLoadGeneration++;
    this.historyGeneration = {};
    this.selectedRotationScope.set('');
    this.histories.set({});
    this.historyLoading.set({});
    this.historyErrors.set({});
    this.students.set([]);
    this.selectedCycle.set(1);
    this.isLoading.set(false);
    this.canRetry.set(false);
    this.savingId.set(null);
    this.adjustingId.set(null);
    this.energyDrafts.set({});
    this.savingInventoryId.set(null);
    this.selectedInventoryStudentId.set(null);
    this.deletingId.set(null);
    this.removingGrumpiId.set(null);
    this.isCreating.set(false);
    this.isCreateFormOpen.set(false);
    this.newStudentName.set('');
    this.newStudentCourse.set(1);
    this.errorMessage.set(null);
    this.successMessage.set(null);
    this.successStudentName.set('');
    this.copyGeneration++;
    this.copyMessage.set(null);
    this.catalogGrumpis.set([]);
    this.catalogLoading.set(false);
    this.catalogError.set(null);
    this.selectedGrumpisStudentId.set(null);
    this.studentGrumpis.set([]);
    this.loadingGrumpis.set(false);
    this.grumpisError.set(null);
    this.selectedSpecies.set('');
    this.evolutionTargets.set({});
    this.isAssigningGrumpi.set(false);
    this.evolvingGrumpiId.set(null);
    this.objectCatalog.set([]);
    this.objectCatalogLoading.set(false);
    this.objectCatalogError.set(null);
    this.selectedObjectIds.set({});
    this.assigningObjectsId.set(null);
    this.encargados.set([]);
    this.encargadosLoading.set(false);
    this.encargadosError.set(null);
    this.savingEncargadoId.set(null);
    this.encargadoSaveError.set(null);
  }

  private showSuccess(message: string): void {
    if (this.successTimer) {
      clearTimeout(this.successTimer);
    }
    this.successMessage.set(message);
    this.successTimer = setTimeout(() => {
      this.successMessage.set(null);
      this.successTimer = undefined;
    }, 3500);
  }

  private showCopySuccess(message: string): void {
    if (this.copyTimer) {
      clearTimeout(this.copyTimer);
    }
    this.copyMessage.set(message);
    this.copyTimer = setTimeout(() => {
      this.copyMessage.set(null);
      this.copyTimer = undefined;
    }, 3500);
  }

  private clearConfirmationTimers(): void {
    if (this.successTimer) {
      clearTimeout(this.successTimer);
      this.successTimer = undefined;
    }
    if (this.copyTimer) {
      clearTimeout(this.copyTimer);
      this.copyTimer = undefined;
    }
  }

  private createUpdate(student: StudentDraft): AdminStudentWrite | null {
    const nombre = student.nombre.trim();
    if (!nombre || nombre.length > 100) {
      this.errorMessage.set('ADMIN_STUDENTS.ERROR.NAME');
      return null;
    }
    if (!Number.isInteger(student.curso) || student.curso < 1 || student.curso > 6) {
      this.errorMessage.set('ADMIN_STUDENTS.ERROR.COURSE');
      return null;
    }
    if (!Number.isInteger(student.grumpidolares) || student.grumpidolares < 0) {
      this.errorMessage.set('ADMIN_STUDENTS.ERROR.CURRENCY');
      return null;
    }

    const energias: EnergyInventory = { ...student.energias };
    if (this.energyTypes.some(type =>
      !Number.isInteger(energias[type]) || energias[type] < 0
    )) {
      this.errorMessage.set('ADMIN_STUDENTS.ERROR.ENERGY');
      return null;
    }

    const medallas = student.medallasTexto.trim()
      ? student.medallasTexto.split(',').map(value => Number(value.trim()))
      : [];
    if (
      medallas.some(medalla => !Number.isInteger(medalla) || medalla < 1 || medalla > 9) ||
      new Set(medallas).size !== medallas.length
    ) {
      this.errorMessage.set('ADMIN_STUDENTS.ERROR.MEDALS');
      return null;
    }

    const centerId = student.center_id ?? this.authService.getStaffCenterId();
    if (!Number.isInteger(centerId) || centerId === null) {
      this.errorMessage.set('ADMIN_STUDENTS.ERROR.CENTER');
      return null;
    }

    return {
      nombre,
      curso: student.curso,
      grumpidolares: student.grumpidolares,
      energias,
      medallas,
      rol_encargado: student.rol_encargado,
      center_id: centerId
    };
  }

  private toDraft(student: Student): StudentDraft {
    return {
      ...student,
      energias: { ...student.energias },
      medallas: [...student.medallas],
      originalCurso: student.curso,
      medallasTexto: student.medallas.join(', '),
      pinDraft: '',
      currencyAdjustmentDraft: 1,
      inventoryJsonDraft: JSON.stringify(student.objetos, null, 2),
      encargadoTipoDraft: student.encargado?.tipo ?? ''
    };
  }

  private getErrorMessage(error: unknown, fallback: string): string {
    if (error instanceof HttpErrorResponse) {
      if (error.status === 401) {
        return 'ADMIN_STUDENTS.ERROR.SESSION';
      }
      if (error.status === 403) {
        return 'ADMIN_STUDENTS.ERROR.PERMISSION';
      }
      if (error.status === 409) {
        return 'ADMIN_STUDENTS.ERROR.CONFLICT';
      }
      if (error.status === 0) {
        return 'ADMIN_STUDENTS.ERROR.CONNECTION';
      }
    }
    return fallback;
  }
}
