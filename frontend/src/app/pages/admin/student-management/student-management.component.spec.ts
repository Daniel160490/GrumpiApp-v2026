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
      'assignStudentEncargado'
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
