import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { provideTranslateService, TranslateLoader } from '@ngx-translate/core';
import { AuthService } from '../../services/auth.service';
import { StudentService } from '../../services/student.service';
import { BagComponent } from './bag.component';

describe('BagComponent', () => {
  let fixture: ComponentFixture<BagComponent>;
  let component: BagComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [BagComponent],
      providers: [{
        provide: StudentService,
        useValue: {
          getStudent: () => of({
            id: 1,
            nombre: 'Ada',
            name: 'Ada',
            curso: 1,
            grade: 1,
            grumpidolares: 0,
            energias: {},
            medallas: [],
            objetos: [{ id: 'sombrero', cantidad: 1 }],
            rol_encargado: false
          }),
          getStudentProfileGrumpis: () => of([{
            id: 7,
            student_id: 1,
            n_grumpidex: '001',
            nombre: 'Bugi',
            tipo: 'Vida',
            PS: 100,
            clase: 'basico',
            img_general: null
          }])
        }
      }, {
        provide: AuthService,
        useValue: { getStudentId: () => 1 }
      }, provideRouter([]), provideTranslateService({
        loader: {
          provide: TranslateLoader,
          useValue: { getTranslation: () => of({}) }
        }
      })]
    }).compileComponents();

    fixture = TestBed.createComponent(BagComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('renders only the API inventory and owned Grumpis', () => {
    expect(component.inventoryItems()).toEqual([{
      id: 'sombrero', nombre: 'sombrero', cantidad: 1,
      descripcion: null, icono: null, imagePath: null
    }]);
    expect(component.studentGrumpis().map(grumpi => grumpi.nombre)).toEqual(['Bugi']);
    expect(fixture.nativeElement.textContent).toContain('sombrero');
    expect(fixture.nativeElement.textContent).not.toContain('{"');
    expect(fixture.nativeElement.textContent).toContain('Bugi');
  });

  it('opens detailed Grumpis and object delivery history, including unknown dates', () => {
    component.acquisitions.set([
      { clave_objeto: 'sombrero', cantidad: 2, fecha_obtencion: '2026-01-02T10:30:00Z' },
      { clave_objeto: 'other', cantidad: 9, fecha_obtencion: '2026-01-03T10:30:00Z' }
    ]);
    component.openItem(component.inventoryItems()[0]);
    fixture.detectChanges();
    const dialog: HTMLDialogElement = fixture.nativeElement.querySelector('dialog');
    expect(dialog.open).toBeTrue();
    expect(dialog.textContent).toContain('×2');
    expect(dialog.textContent).not.toContain('×9');
    expect(dialog.textContent).toContain('02/01/2026');
    component.closeDetail();
    component.openGrumpi({
      ...component.studentGrumpis()[0], descripcion: 'Un gran amigo.',
      ataques: [{ nombre: 'Salto', efecto: 'Avanza' }], fecha_obtencion: null
    });
    fixture.detectChanges();
    expect(dialog.textContent).toContain('Un gran amigo.');
    expect(dialog.textContent).toContain('Salto');
    expect(dialog.textContent).toContain('COLLECTION.UNKNOWN_DATE');
    component.closeDetail();
  });
});
