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
});
