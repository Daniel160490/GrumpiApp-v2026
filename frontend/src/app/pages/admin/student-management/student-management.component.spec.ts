import { ComponentFixture, fakeAsync, TestBed, tick } from '@angular/core/testing';
import { of, Subject, throwError } from 'rxjs';
import { signal } from '@angular/core';
import { provideTranslateService, TranslateLoader, TranslateService } from '@ngx-translate/core';
import { GrumpiService } from '../../../services/grumpi.service';
import { StudentService } from '../../../services/student.service';
import { AuthService } from '../../../services/auth.service';
import { Student } from '../../../models/student/student.model';
import { StudentManagementComponent } from './student-management.component';
import { ConfirmationService } from '../../../shared/confirmation.service';
import { expectDarkContrast } from '../../../shared/theme-contrast-testing';

describe('StudentManagementComponent', () => {
  let component: StudentManagementComponent;
  let fixture: ComponentFixture<StudentManagementComponent>;
  let studentService: jasmine.SpyObj<StudentService>;
  let authService: jasmine.SpyObj<AuthService>;
  let staffSessionKey: ReturnType<typeof signal<string | null>>;

  const savedStudent: Student = {
    id: 15,
    nombre: 'Noa',
    name: 'Noa',
    curso: 3,
    grade: 3,
    grumpidolares: 0,
    energias: {
      Agua: 0,
      Fuego: 0,
      Tierra: 0,
      Aire: 0,
      Rayo: 0,
      Luz: 0,
      Oscuridad: 0,
      Vida: 0,
      Normal: 0
    },
    medallas: [],
    objetos: [],
    rol_encargado: false,
    center_id: 7,
    access_token: 'personal-token',
    access_code: 'student-code'
  };

  beforeEach(() => {
    studentService = jasmine.createSpyObj<StudentService>('StudentService', [
      'getAdminStudents',
      'createAdminStudent',
      'updateAdminStudent',
      'deleteAdminStudent',
      'setStudentPin',
      'getStudentGrumpis',
      'adjustAdminStudent',
      'patchAdminStudent',
      'removeStudentGrumpi',
      'assignStudentGrumpi',
      'evolveStudentGrumpi',
      'getObjects',
      'assignStudentObjects',
      'getEncargados',
      'assignStudentEncargado',
      'getDutyHistory',
      'getRotationStatus',
      'rotateDuties'
    ]);
    authService = jasmine.createSpyObj<AuthService>('AuthService', [
      'getStaffCenterId'
    ]);
    staffSessionKey = signal<string | null>('profesor:7:7:1');
    Object.defineProperty(authService, 'staffSessionKey', {
      value: staffSessionKey
    });

    authService.getStaffCenterId.and.returnValue(7);
    studentService.getAdminStudents.and.returnValue(of([]));
    studentService.createAdminStudent.and.returnValue(of({ student: savedStudent }));
    studentService.updateAdminStudent.and.returnValue(of({ student: savedStudent }));
    studentService.deleteAdminStudent.and.returnValue(of(undefined));
    studentService.setStudentPin.and.returnValue(of({ student: savedStudent }));
    studentService.getStudentGrumpis.and.returnValue(of([]));
    studentService.adjustAdminStudent.and.returnValue(of({ student: savedStudent }));
    studentService.patchAdminStudent.and.returnValue(of({ student: savedStudent }));
    studentService.removeStudentGrumpi.and.returnValue(of(undefined));
    studentService.assignStudentGrumpi.and.returnValue(of({
      id: 1,
      student_id: 15,
      n_grumpidex: '001',
      nombre: 'Bugi',
      tipo: 'Vida',
      PS: 100,
      clase: 'basico',
      img_general: null
    }));
    studentService.evolveStudentGrumpi.and.returnValue(of({
      id: 1,
      student_id: 15,
      n_grumpidex: 'E1',
      nombre: 'Bugi Evolucionado',
      tipo: 'Vida',
      PS: 150,
      clase: 'evolucion',
      img_general: null
    }));
    studentService.getObjects.and.returnValue(of([{
      id: '1',
      name: 'Poción',
      description: 'Restaura vitalidad.',
      cost: 7,
      icon: '🧪',
      category: 'objetos',
      color: '#e6f2ff'
    }]));
    studentService.assignStudentObjects.and.returnValue(of({ student: savedStudent }));
    studentService.getEncargados.and.returnValue(of([{
      tipo: 'erudito', nombre: 'Erudito/a', descripcion: 'Cuida la biblioteca.',
      imagen: 'assets/encargados/_Encargado2_EruditoGrumpi._1.jpg'
    }]));
    studentService.assignStudentEncargado.and.returnValue(of({ student: savedStudent }));
    studentService.getDutyHistory.and.returnValue(of([]));
    studentService.getRotationStatus.and.callFake(course => of({
      teacher_id: 7, center_id: 7, curso: course, semana: '2026-01-05',
      estado: 'pendiente', ultima_rotacion: null
    }));
    studentService.rotateDuties.and.callFake(course => of({
      teacher_id: 7, center_id: 7, curso: course, semana: '2026-01-05',
      estado: 'realizada', ultima_rotacion: { origen: 'manual', fecha: '2026-01-05T00:00:00Z' }
    }));

    TestBed.configureTestingModule({
      imports: [StudentManagementComponent],
      providers: [
        { provide: StudentService, useValue: studentService },
        { provide: AuthService, useValue: authService },
        { provide: GrumpiService, useValue: { getGrumpis: () => of([]) } },
        provideTranslateService({
          loader: {
            provide: TranslateLoader,
            useValue: { getTranslation: () => of({}) }
          }
        })
      ]
    });
    fixture = TestBed.createComponent(StudentManagementComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('shows the next empty cycle after all five roles have been assigned', () => {
    const roles = ['uno', 'dos', 'tres', 'cuatro', 'cinco'];
    component.encargados.set(roles.map(tipo => ({
      tipo, nombre: tipo, descripcion: '', imagen: '', categoria: 'clase'
    })));
    component.histories.set({ 15: roles.map(tipo => ({
      categoria: 'clase', tipo, ciclo: 1, fecha_asignacion: '2026-01-05T00:00:00Z'
    })) });
    expect(component.dutyCycle(15, 'clase')).toEqual({ cycle: 2, used: [], completed: true });
    expect(component.dutyCycle(15, 'equipo')).toEqual({ cycle: 1, used: [], completed: false });
  });

  it('rotates after confirmation without discarding unrelated edits', async () => {
    const current = { ...savedStudent, teacher_id: 7, curso: 3, encargado: null };
    studentService.getAdminStudents.and.returnValue(of([current]));
    component.loadStudents();
    component.selectedCycle.set(3);
    fixture.detectChanges();
    component.students()[0].nombre = 'Sin guardar';
    const role = { tipo: 'erudito', nombre: 'Erudito', descripcion: '', imagen: '' };
    studentService.getAdminStudents.and.returnValue(of([{ ...current, rol_encargado: true, encargado: role }]));
    spyOn(TestBed.inject(ConfirmationService), 'confirm').and.resolveTo(true);
    await component.rotateNow();
    expect(studentService.rotateDuties).toHaveBeenCalledWith(3, { teacher_id: 7, center_id: 7 });
    expect(component.students()[0].nombre).toBe('Sin guardar');
    expect(component.students()[0].encargado?.tipo).toBe('erudito');
  });

  it('ignores a confirmation after the selected course changes', async () => {
    studentService.getAdminStudents.and.returnValue(of([{ ...savedStudent, teacher_id: 7, curso: 1 }]));
    component.loadStudents();
    let resolve!: (value: boolean) => void;
    spyOn(TestBed.inject(ConfirmationService), 'confirm').and.returnValue(
      new Promise<boolean>(done => resolve = done)
    );
    const pending = component.rotateNow();
    component.selectedCycle.set(2);
    resolve(true);
    await pending;
    expect(studentService.rotateDuties).not.toHaveBeenCalled();
  });

  it('requires an explicit classroom when a course spans teachers', () => {
    studentService.getAdminStudents.and.returnValue(of([
      { ...savedStudent, id: 1, teacher_id: 7, curso: 3 },
      { ...savedStudent, id: 2, teacher_id: 8, curso: 3 }
    ]));
    component.loadStudents();
    component.selectedCycle.set(3);
    fixture.detectChanges();
    expect(component.currentRotationScope()).toBeNull();
    component.selectedRotationScope.set('8:7');
    fixture.detectChanges();
    expect(component.currentRotationScope()?.teacher_id).toBe(8);
    expect(studentService.getRotationStatus).toHaveBeenCalledWith(3, jasmine.objectContaining({
      teacher_id: 8, center_id: 7
    }));
  });

  it('refreshes duties after an automatic rotation without replacing edits', () => {
    const current = { ...savedStudent, teacher_id: 7, curso: 3, encargado: null };
    studentService.getAdminStudents.and.returnValue(of([current]));
    component.loadStudents();
    component.selectedCycle.set(3);
    fixture.detectChanges();
    component.students()[0].nombre = 'Sin guardar';
    const role = { tipo: 'erudito', nombre: 'Erudito', descripcion: '', imagen: '' };
    studentService.getAdminStudents.and.returnValue(of([{ ...current, rol_encargado: true, encargado: role }]));
    studentService.getRotationStatus.and.returnValue(of({
      teacher_id: 7, center_id: 7, curso: 3, semana: '2026-01-12',
      estado: 'realizada', ultima_rotacion: { origen: 'automatica', fecha: '2026-01-12T00:00:00Z' }
    }));
    component.loadRotationStatus();
    expect(component.students()[0].nombre).toBe('Sin guardar');
    expect(component.students()[0].encargado?.tipo).toBe('erudito');
  });

  it('does not present a stale rotation status after a connection error', () => {
    studentService.getAdminStudents.and.returnValue(of([{ ...savedStudent, teacher_id: 7, curso: 3 }]));
    component.loadStudents();
    component.selectedCycle.set(3);
    fixture.detectChanges();
    expect(component.rotationStatus()).not.toBeNull();
    studentService.getRotationStatus.and.returnValue(throwError(() => new Error('offline')));
    component.loadRotationStatus();
    expect(component.rotationStatus()).toBeNull();
    expect(component.rotationError()).toBe('ADMIN_STUDENTS.ROTATION.STATUS_ERROR');
  });

  it('copies a personal link with the student id for the dedicated access route', () => {
    studentService.getAdminStudents.and.returnValue(of([savedStudent]));
    component.loadStudents();
    const write = spyOn(navigator.clipboard, 'writeText').and.resolveTo();
    component.copyPersonalLink(component.students()[0]);
    const url = new URL(write.calls.mostRecent().args[0]);
    expect(url.pathname).toBe('/acceso/personal-token');
    expect(url.searchParams.get('student_id')).toBe('15');
    expect(url.searchParams.get('center_id')).toBe('7');
    expect(url.searchParams.has('access_token')).toBeFalse();
  });

  it('shows the access code beside the PIN and copies it', fakeAsync(() => {
    studentService.getAdminStudents.and.returnValue(of([{ ...savedStudent, pin: '1234' }]));
    component.loadStudents();
    component.selectedCycle.set(3);
    fixture.detectChanges();

    const credentials: HTMLElement = fixture.nativeElement.querySelector('.access-credentials');
    expect(credentials.textContent).toContain('1234');
    expect(credentials.textContent).toContain('student-code');
    expectDarkContrast(fixture.nativeElement, ['.access-code', '.access-code strong', '.access-code button']);
    const write = spyOn(navigator.clipboard, 'writeText').and.resolveTo();
    credentials.querySelector<HTMLButtonElement>('.access-code button')!.click();
    expect(write).toHaveBeenCalledOnceWith('student-code');
    tick();
    expect(component.copyMessage()).toBe('ADMIN_STUDENTS.SUCCESS.ACCESS_CODE');
    expect(component.successStudentName()).toBe('Noa');
    tick(3500);
  }));

  it('shows an unavailable code without a copy button', () => {
    studentService.getAdminStudents.and.returnValue(of([{ ...savedStudent, access_code: null }]));
    component.loadStudents();
    component.selectedCycle.set(3);
    fixture.detectChanges();
    const code: HTMLElement = fixture.nativeElement.querySelector('.access-code');
    expect(code.textContent).toContain('ADMIN_STUDENTS.ACCESS_CODE_UNAVAILABLE');
    expect(code.querySelector('button')).toBeNull();
  });

  it('reports clipboard rejection and does not report success', fakeAsync(() => {
    studentService.getAdminStudents.and.returnValue(of([savedStudent]));
    component.loadStudents();
    spyOn(navigator.clipboard, 'writeText').and.rejectWith(new Error('denied'));
    component.copyAccessCode(component.students()[0]);
    tick();
    expect(component.errorMessage()).toBe('ADMIN_STUDENTS.ERROR.ACCESS_CODE_COPY');
    expect(component.copyMessage()).toBeNull();
  }));

  it('reports a synchronous clipboard failure', () => {
    studentService.getAdminStudents.and.returnValue(of([savedStudent]));
    component.loadStudents();
    spyOn(navigator.clipboard, 'writeText').and.throwError('clipboard unavailable');
    component.copyAccessCode(component.students()[0]);
    expect(component.errorMessage()).toBe('ADMIN_STUDENTS.ERROR.ACCESS_CODE_COPY');
    expect(component.copyMessage()).toBeNull();
  });

  it('reports when the clipboard is unavailable', () => {
    studentService.getAdminStudents.and.returnValue(of([savedStudent]));
    component.loadStudents();
    const original = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined });
    try {
      component.copyAccessCode(component.students()[0]);
      expect(component.errorMessage()).toBe('ADMIN_STUDENTS.ERROR.ACCESS_CODE_COPY');
      expect(component.copyMessage()).toBeNull();
    } finally {
      if (original) Object.defineProperty(navigator, 'clipboard', original);
      else Reflect.deleteProperty(navigator, 'clipboard');
    }
  });

  it('ignores a copy result after the staff session changes', fakeAsync(() => {
    studentService.getAdminStudents.and.returnValue(of([savedStudent]));
    component.loadStudents();
    let finish!: () => void;
    spyOn(navigator.clipboard, 'writeText').and.returnValue(new Promise<void>(resolve => finish = resolve));
    component.copyAccessCode(component.students()[0]);
    staffSessionKey.set('profesor:8:8:1');
    finish();
    tick();
    expect(component.copyMessage()).toBeNull();
    expect(component.errorMessage()).toBeNull();
  }));

  it('assigns, previews and clears a caretaker without discarding other edits', () => {
    studentService.getAdminStudents.and.returnValue(of([savedStudent]));
    component.loadStudents();
    component.selectedCycle.set(3);
    const draft = component.students()[0];
    draft.nombre = 'Nombre editado';
    draft.encargadoTipoDraft = 'erudito';
    const encargado = component.encargados()[0];
    studentService.assignStudentEncargado.and.returnValue(of({
      student: { ...savedStudent, rol_encargado: true, encargado }
    }));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.encargado-preview img').getAttribute('src'))
      .toBe(encargado.imagen);
    component.saveEncargado(draft);
    expect(studentService.assignStudentEncargado).toHaveBeenCalledWith(15, 'erudito');
    expect(component.students()[0].nombre).toBe('Nombre editado');
    expect(component.students()[0].encargado).toEqual(encargado);

    const updated = component.students()[0];
    updated.encargadoTipoDraft = '';
    studentService.assignStudentEncargado.and.returnValue(of({
      student: { ...savedStudent, rol_encargado: false, encargado: null }
    }));
    component.saveEncargado(updated);
    expect(studentService.assignStudentEncargado).toHaveBeenCalledWith(15, null);
    expect(component.students()[0].encargado).toBeNull();
  });

  it('submits one validated energy batch and keeps failed drafts for retry', () => {
    studentService.getAdminStudents.and.returnValue(of([savedStudent]));
    component.loadStudents();
    component.selectedCycle.set(3);
    const student = component.students()[0];
    component.setEnergyDraft(student.id, 'Agua', 3);
    component.setEnergyDraft(student.id, 'Fuego', 2);
    studentService.adjustAdminStudent.and.returnValue(throwError(() => new Error('offline')));
    component.saveEnergyBatch(student);
    expect(studentService.adjustAdminStudent).toHaveBeenCalledOnceWith(15, {
      energias_delta: { Agua: 3, Fuego: 2 }
    });
    expect(component.energyDraft(15, 'Agua')).toBe(3);
    expect(component.errorMessage()).toBeTruthy();

    studentService.adjustAdminStudent.and.returnValue(of({
      student: { ...savedStudent, energias: { ...savedStudent.energias, Agua: 3, Fuego: 2 } }
    }));
    component.saveEnergyBatch(student);
    expect(component.students()[0].energias.Agua).toBe(3);
    expect(component.energyDraft(15, 'Agua')).toBe(0);
    expect(component.energyDraft(15, 'Fuego')).toBe(0);
  });

  it('rejects empty, negative, fractional and blank energy batches without sending them', () => {
    studentService.getAdminStudents.and.returnValue(of([savedStudent]));
    component.loadStudents();
    const student = component.students()[0];
    component.saveEnergyBatch(student);
    for (const invalid of [-1, 1.5, null, Number.MAX_SAFE_INTEGER + 1]) {
      component.setEnergyDraft(student.id, 'Agua', invalid);
      component.saveEnergyBatch(student);
    }
    expect(studentService.adjustAdminStudent).not.toHaveBeenCalled();
    expect(component.errorMessage()).toBe('COLLECTION.INVALID_ENERGY_BATCH');
  });

  it('keeps student management controls and summaries readable in dark mode', () => {
    studentService.getAdminStudents.and.returnValue(of([savedStudent]));
    component.loadStudents();
    component.selectedCycle.set(3);
    fixture.detectChanges();
    expectDarkContrast(fixture.nativeElement, [
      '.student-card-header h2', '.student-summary span', '.student-editor summary',
      '.student-actions .btn-save', '.student-actions .btn-secondary', '.student-actions .btn-delete'
    ]);
  });

  it('reports caretaker assignment errors without changing the saved role', () => {
    studentService.getAdminStudents.and.returnValue(of([savedStudent]));
    component.loadStudents();
    const draft = component.students()[0];
    draft.encargadoTipoDraft = 'erudito';
    studentService.assignStudentEncargado.and.returnValue(throwError(() => new Error('offline')));
    component.saveEncargado(draft);
    expect(component.encargadoSaveError()?.studentId).toBe(15);
    expect(component.students()[0].rol_encargado).toBeFalse();
    expect(component.students()[0].encargadoTipoDraft).toBe('erudito');
  });

  it('prevents conflicting edits during a role save and discards a late response after logout', () => {
    studentService.getAdminStudents.and.returnValue(of([savedStudent]));
    component.loadStudents();
    component.selectedCycle.set(3);
    const draft = component.students()[0];
    draft.encargadoTipoDraft = 'erudito';
    const pending = new Subject<{ student: Student }>();
    studentService.assignStudentEncargado.and.returnValue(pending);
    component.saveEncargado(draft);
    fixture.detectChanges();
    expect(component.isEncargadoBlocked(draft.id)).toBeTrue();
    expect(fixture.nativeElement.querySelector('.student-actions .btn-save').disabled).toBeTrue();

    staffSessionKey.set(null);
    TestBed.flushEffects();
    expect(component.encargados()).toEqual([]);
    expect(component.students()).toEqual([]);
    pending.next({ student: { ...savedStudent, rol_encargado: true } });
    expect(component.students()).toEqual([]);
    expect(component.savingEncargadoId()).toBeNull();
  });

  it('creates students with the API contract defaults', () => {
    component.newStudentName.set(' Noa ');
    component.newStudentCourse.set(3);
    component.createStudent();

    expect(studentService.createAdminStudent).toHaveBeenCalledWith({
      nombre: 'Noa',
      curso: 3,
      grumpidolares: 0,
      energias: {
        Agua: 0,
        Fuego: 0,
        Tierra: 0,
        Aire: 0,
        Rayo: 0,
        Luz: 0,
        Oscuridad: 0,
        Vida: 0,
        Normal: 0
      },
      medallas: [],
      rol_encargado: false,
      center_id: 7
    });
    expect(component.selectedCycle()).toBe(3);
  });

  it('rejects invalid medals and sends the full validated student update', () => {
    component.students.set([{
      ...savedStudent,
      originalCurso: 3,
      medallasTexto: '2, 2',
      pinDraft: '',
      currencyAdjustmentDraft: 1,
      inventoryJsonDraft: '[]',
      encargadoTipoDraft: ''
    }]);

    component.save(component.students()[0]);
    expect(studentService.updateAdminStudent).not.toHaveBeenCalled();

    const draft = component.students()[0];
    draft.medallasTexto = '2, 4';
    component.save(draft);
    expect(studentService.updateAdminStudent).toHaveBeenCalledWith(15, {
      nombre: 'Noa',
      curso: 3,
      grumpidolares: 0,
      energias: savedStudent.energias,
      medallas: [2, 4],
      rol_encargado: false,
      center_id: 7
    });
  });

  it('sends balance deltas and patches only the object inventory', () => {
    const draft = {
      ...savedStudent,
      originalCurso: 3,
      medallasTexto: '',
      pinDraft: '',
      currencyAdjustmentDraft: 4,
      inventoryJsonDraft: '[{"id":"sombrero","cantidad":1}]',
      encargadoTipoDraft: ''
    };
    component.students.set([draft]);

    component.adjustBalance(draft, -1);
    expect(studentService.adjustAdminStudent).toHaveBeenCalledWith(15, {
      grumpidolares_delta: -4
    });

    component.saveInventory(draft);
    expect(studentService.patchAdminStudent).toHaveBeenCalledWith(15, {
      objetos: [{ id: 'sombrero', cantidad: 1 }]
    });
  });

  it('rejects malformed inventory JSON without calling the API', () => {
    const draft = {
      ...savedStudent,
      originalCurso: 3,
      medallasTexto: '',
      pinDraft: '',
      currencyAdjustmentDraft: 1,
      inventoryJsonDraft: '{invalid',
      encargadoTipoDraft: ''
    };
    component.saveInventory(draft);

    expect(studentService.patchAdminStudent).not.toHaveBeenCalled();
    expect(component.errorMessage()).toBe('ADMIN_STUDENTS.ERROR.INVALID_OBJECTS');
  });

  it('assigns selected objects from the catalog', () => {
    const draft = {
      ...savedStudent,
      originalCurso: 3,
      medallasTexto: '',
      pinDraft: '',
      currencyAdjustmentDraft: 1,
      inventoryJsonDraft: '[]',
      encargadoTipoDraft: ''
    };
    component.students.set([draft]);
    component.toggleObjectSelection(draft.id, '1');
    component.assignObjects(draft);

    expect(studentService.assignStudentObjects).toHaveBeenCalledWith(15, ['1']);
    expect(component.encargados().length).toBe(1);
  });

  it('shows and updates the assigned PIN', () => {
    const draft = {
      ...savedStudent,
      pin: '0421',
      pin_configured: true,
      originalCurso: 3,
      medallasTexto: '',
      pinDraft: '1234',
      currencyAdjustmentDraft: 1,
      inventoryJsonDraft: '[]',
      encargadoTipoDraft: ''
    };
    const updated = { ...savedStudent, pin: '1234', pin_configured: true };
    studentService.setStudentPin.and.returnValue(of({ student: updated }));
    component.students.set([draft]);

    component.savePin(draft);

    expect(studentService.setStudentPin).toHaveBeenCalledWith(15, '1234');
    expect(component.students()[0].pin).toBe('1234');
  });

  it('clears cached students and reloads when the staff session changes', () => {
    component.students.set([{
      ...savedStudent,
      originalCurso: 3,
      medallasTexto: '',
      pinDraft: '',
      currencyAdjustmentDraft: 1,
      inventoryJsonDraft: '[]',
      encargadoTipoDraft: ''
    }]);
    studentService.getAdminStudents.calls.reset();
    studentService.getAdminStudents.and.returnValue(of([]));

    staffSessionKey.set('profesor:9:7:2');
    TestBed.flushEffects();

    expect(component.students()).toEqual([]);
    expect(studentService.getAdminStudents).toHaveBeenCalledTimes(1);
  });

  it('hides success confirmations after 3.5 seconds', fakeAsync(() => {
    component.students.set([{
      ...savedStudent,
      originalCurso: 3,
      medallasTexto: '',
      pinDraft: '1234',
      currencyAdjustmentDraft: 1,
      inventoryJsonDraft: '[]',
      encargadoTipoDraft: ''
    }]);
    studentService.setStudentPin.and.returnValue(of({
      student: { ...savedStudent, pin: '1234', pin_configured: true }
    }));

    component.savePin(component.students()[0]);
    expect(component.successMessage()).toBe('ADMIN_STUDENTS.SUCCESS.PIN');

    tick(3499);
    expect(component.successMessage()).not.toBeNull();
    tick(1);
    expect(component.successMessage()).toBeNull();
  }));

  it('removes a Grumpi only after confirming and updates the owned collection', async () => {
    const draft = {
      ...savedStudent,
      originalCurso: 3,
      medallasTexto: '',
      pinDraft: '',
      currencyAdjustmentDraft: 1,
      inventoryJsonDraft: '[]',
      encargadoTipoDraft: ''
    };
    const grumpi = {
      id: 8,
      student_id: draft.id,
      n_grumpidex: '001',
      nombre: 'Bugi',
      tipo: 'Vida',
      PS: 100,
      clase: 'basico',
      img_general: null
    };
    component.studentGrumpis.set([grumpi]);

    const confirmations = TestBed.inject(ConfirmationService);
    const cancelled = component.removeGrumpi(draft, grumpi);
    confirmations.answer(false);
    await cancelled;
    expect(studentService.removeStudentGrumpi).not.toHaveBeenCalled();
    const confirmed = component.removeGrumpi(draft, grumpi);
    confirmations.answer(true);
    await confirmed;

    expect(studentService.removeStudentGrumpi).toHaveBeenCalledWith(draft.id, grumpi.id);
    expect(component.studentGrumpis()).toEqual([]);
  });
});
