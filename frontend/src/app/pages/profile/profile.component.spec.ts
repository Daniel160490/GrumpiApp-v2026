import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { provideTranslateService, TranslateLoader } from '@ngx-translate/core';

import { ProfileComponent } from './profile.component';
import { StudentService } from '../../services/student.service';
import { AuthService } from '../../services/auth.service';

describe('ProfileComponent', () => {
  let component: ProfileComponent;
  let fixture: ComponentFixture<ProfileComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ProfileComponent],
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
            objetos: [{ id: 'sombrero', cantidad: 1 }],
            avatar_id: 3,
            mochila: [{ id: '1', nombre: 'Poción', cantidad: 2, descripcion: 'Recupera energía', icono: '🧪' }],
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
        useValue: { getStudentId: () => 1, logout: () => undefined }
      }, provideRouter([]), provideTranslateService({
        loader: {
          provide: TranslateLoader,
          useValue: { getTranslation: () => of({}) }
        }
      })]
    })
    .compileComponents();

    fixture = TestBed.createComponent(ProfileComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('loads the real student-owned Grumpis and inventory from the API data', () => {
    expect(component.studentGrumpis().map(grumpi => grumpi.n_grumpidex)).toEqual(['001']);
    expect(component.inventoryItems()).toEqual([{
      id: '1', nombre: 'Poción', cantidad: 2, descripcion: 'Recupera energía',
      icono: '🧪', imagePath: 'assets/objects/Pocion.1.png'
    }]);
    expect(fixture.nativeElement.textContent).toContain('Bugi');
    expect(fixture.nativeElement.textContent).toContain('Poción');
    expect(fixture.nativeElement.textContent).toContain('×2');
    expect(fixture.nativeElement.textContent).toContain('Recupera energía');
    expect(fixture.nativeElement.textContent).not.toContain('{"');
    expect(fixture.nativeElement.querySelector('.image-avatar').getAttribute('src'))
      .toBe('assets/avatars/grumpi-3.svg');
  });

});
