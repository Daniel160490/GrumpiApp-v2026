import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of } from 'rxjs';
import { provideTranslateService, TranslateLoader, TranslateService } from '@ngx-translate/core';

import { ProfileComponent } from './profile.component';
import { StudentService } from '../../services/student.service';
import { AuthService } from '../../services/auth.service';
import { signal } from '@angular/core';
import { expectDarkContrast } from '../../shared/theme-contrast-testing';

describe('ProfileComponent', () => {
  let component: ProfileComponent;
  let fixture: ComponentFixture<ProfileComponent>;
  const session = signal<string | null>('student-1');
  let logout: jasmine.Spy;

  beforeEach(async () => {
    session.set('student-1');
    logout = jasmine.createSpy('logout').and.returnValue('/acceso/personal-token?student_id=1');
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
        useValue: { getStudentId: () => 1, studentSessionKey: session, logout }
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

  it('opens and reopens the game availability notice without navigating', () => {
    const translate = TestBed.inject(TranslateService);
    translate.setTranslation('es', {
      PROFILE_COMPONENT: { GAME_UNAVAILABLE: 'GrumpiGame aún no está disponible en Vercel por el momento.' }
    });
    translate.use('es');
    const navigate = spyOn(TestBed.inject(Router), 'navigateByUrl').and.resolveTo(true);
    const button: HTMLButtonElement = fixture.nativeElement.querySelector('.btn-game');
    expect(button.hasAttribute('routerLink')).toBeFalse();
    button.click();
    fixture.detectChanges();
    const dialog: HTMLDialogElement = fixture.nativeElement.querySelector('dialog[open]');
    expect(dialog.getAttribute('role')).toBe('dialog');
    expect(dialog.textContent).toContain('GrumpiGame aún no está disponible en Vercel');
    expectDarkContrast(fixture.nativeElement, ['dialog h2', 'dialog p', 'dialog .primary']);
    dialog.close();
    dialog.dispatchEvent(new Event('close'));
    fixture.detectChanges();
    expect(component.showGameUnavailable()).toBeFalse();
    button.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('dialog[open]')).not.toBeNull();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('only logs out the student who confirmed the dialog', () => {
    const navigate = spyOn(TestBed.inject(Router), 'navigateByUrl').and.resolveTo(true);
    component.confirmLogout();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('dialog[open]')).not.toBeNull();
    session.set('student-2');
    component.finishLogout(true);
    expect(logout).not.toHaveBeenCalled();
    component.confirmLogout();
    component.finishLogout(false);
    expect(logout).not.toHaveBeenCalled();
    component.confirmLogout();
    component.finishLogout(true);
    expect(logout).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledOnceWith('/acceso/personal-token?student_id=1');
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

  it('limits each profile preview to two and links to the full collections', () => {
    const base = component.studentGrumpis()[0];
    component.studentGrumpis.set([base, { ...base, id: 8 }, { ...base, id: 9 }]);
    component.student.set({
      ...component.student()!,
      mochila: ['1', '2', '3'].map(id => ({
        id, nombre: `Objeto ${id}`, cantidad: 1, descripcion: null, icono: null
      }))
    });
    fixture.detectChanges();
    const cards: NodeListOf<HTMLElement> = fixture.nativeElement.querySelectorAll('.collection-card');
    expect(cards[0].querySelectorAll('.owned-grumpis li').length).toBe(2);
    expect(cards[1].querySelectorAll('.inventory li').length).toBe(2);
    expect(cards[0].querySelector('a')?.getAttribute('href')).toBe('/profile/grumpis');
    expect(cards[1].querySelector('a')?.getAttribute('href')).toBe('/profile/objects');
  });

  it('shows the assigned caretaker image and task, and handles legacy roles', () => {
    const student = component.student()!;
    component.student.set({
      ...student,
      rol_encargado: true,
      encargado: {
        tipo: 'erudito', nombre: 'Erudito/a', descripcion: 'Cuida la biblioteca.',
        imagen: 'assets/encargados/_Encargado2_EruditoGrumpi._1.jpg'
      }
    });

    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Erudito/a');
    expect(fixture.nativeElement.textContent).toContain('Cuida la biblioteca.');
    expect(fixture.nativeElement.querySelector('.role-image').getAttribute('src'))
      .toBe('assets/encargados/_Encargado2_EruditoGrumpi._1.jpg');
    component.student.set({ ...student, rol_encargado: true, encargado: null });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('aún no ha elegido');
  });

  it('keeps caretaker, inventory and energy text readable in dark mode', () => {
    component.student.set({
      ...component.student()!,
      rol_encargado: true,
      encargado: { tipo: 'erudito', nombre: 'Erudito/a', descripcion: 'Cuida la biblioteca.',
        imagen: 'assets/encargados/_Encargado2_EruditoGrumpi._1.jpg' }
    });
    fixture.detectChanges();
    expectDarkContrast(fixture.nativeElement, [
      '.role-label', '.role-info h3', '.role-description', '.inventory strong', '.inventory .details span',
      '.inventory .quantity', '.energy-count.bg-blue', '.energy-count.bg-red', '.energy-count.bg-orange',
      '.energy-count.bg-gray', '.energy-count.bg-yellow', '.energy-count.bg-purple', '.energy-count.bg-green',
      '.collection-title'
    ]);
  });

});
