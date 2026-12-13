import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslateLoader, provideTranslateService } from '@ngx-translate/core';
import { of, Subject, throwError } from 'rxjs';
import { signal } from '@angular/core';

import { GrumpidexComponent } from './grumpidex.component';
import { GrumpiService } from '../../services/grumpi.service';
import { AuthService } from '../../services/auth.service';
import { StudentService } from '../../services/student.service';
import { StudentGrumpi } from '../../models/student/student.model';
import { expectDarkContrast } from '../../shared/theme-contrast-testing';

describe('GrumpidexComponent', () => {
  let component: GrumpidexComponent;
  let fixture: ComponentFixture<GrumpidexComponent>;
  const grumpis = [{
    id: 1,
    trainer_id: 0,
    nombre: 'Bugi',
    PS: 100,
    n_grumpidex: '001',
    clase: 'basico',
    img_general: 'assets/grumpis/general/001.1.png',
    img_conseguir: 'assets/grumpis/howToGetGrumpis/_001._1.jpg',
    descripcion: 'Descripción completa.',
    Ciclo1: 'Completa el reto de lectura.',
    Ciclo2: null,
    Ciclo3: null,
    ataques: [{ nombre: 'Tacleada', efecto: 'Un golpe básico.', tipo: 'Vida' }],
    tipo: 'Vida'
  }, {
    id: 2,
    trainer_id: 0,
    nombre: 'Bolibugi',
    PS: 120,
    n_grumpidex: '002',
    clase: 'basico',
    img_general: 'assets/grumpis/general/002.1.png',
    img_conseguir: 'assets/grumpis/howToGetGrumpis/002.png',
    descripcion: null,
    Ciclo1: null,
    Ciclo2: null,
    Ciclo3: null,
    ataques: [],
    tipo: 'Vida'
  }];
  const getGrumpis = jasmine.createSpy().and.returnValue(of(grumpis));
  const sessionKey = signal<string | null>('student-one');
  const getStudentId = jasmine.createSpy().and.returnValue(1);
  const getStudentProfileGrumpis = jasmine.createSpy().and.returnValue(of([{
    id: 8, student_id: 1, n_grumpidex: '001', nombre: 'Bugi', tipo: 'Vida',
    PS: 100, clase: 'basico', img_general: null
  }]));

  beforeEach(async () => {
    getGrumpis.calls.reset();
    getStudentProfileGrumpis.calls.reset();
    getStudentProfileGrumpis.and.returnValue(of([{
      id: 8, student_id: 1, n_grumpidex: '001', nombre: 'Bugi', tipo: 'Vida',
      PS: 100, clase: 'basico', img_general: null
    }]));
    sessionKey.set('student-one');
    getStudentId.and.returnValue(1);
    await TestBed.configureTestingModule({
      imports: [GrumpidexComponent],
      providers: [{
        provide: GrumpiService,
        useValue: { getGrumpis }
      }, provideRouter([]), provideTranslateService({
        loader: {
          provide: TranslateLoader,
          useValue: { getTranslation: () => of({}) }
        }
      }),
      { provide: AuthService, useValue: { studentSessionKey: sessionKey, getStudentId } },
      { provide: StudentService, useValue: { getStudentProfileGrumpis } }]
    })
    .compileComponents();

    fixture = TestBed.createComponent(GrumpidexComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('shows every catalog entry and opens its acquisition and combat details', () => {
    expect(getGrumpis).toHaveBeenCalledTimes(1);
    expect(component.grumpisList()).toEqual(grumpis);
    expect(fixture.nativeElement.querySelectorAll('.grumpi-card').length).toBe(2);
    const images = fixture.nativeElement.querySelectorAll('.grumpi-card img');
    expect(images[0].getAttribute('src')).toBe(grumpis[0].img_conseguir);
    expect(images[1].getAttribute('src')).toBe(grumpis[1].img_conseguir);
    expect(component.getCatalogImagePath({
      ...grumpis[1],
      img_conseguir: null
    })).toBe('assets/grumpis/howToGetGrumpis/002.png');

    const card: HTMLButtonElement = fixture.nativeElement.querySelector('.grumpi-card');
    card.click();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[role="dialog"]')).not.toBeNull();
    expect(
      fixture.nativeElement.querySelector('.details-image img').getAttribute('src')
    ).toBe(grumpis[0].img_conseguir);
    expect(fixture.nativeElement.textContent).toContain('Completa el reto de lectura.');
    expect(fixture.nativeElement.textContent).toContain('Tacleada');
    expect(fixture.nativeElement.textContent).toContain('Un golpe básico.');
  });

  it('marks only species in the current student collection', () => {
    const cards: NodeListOf<HTMLElement> = fixture.nativeElement.querySelectorAll('.grumpi-card');
    expect(getStudentProfileGrumpis).toHaveBeenCalledWith(1);
    expect(cards[0].classList.contains('is-owned')).toBeTrue();
    expect(cards[0].textContent).toContain('Conseguido');
    expect(cards[1].classList.contains('is-owned')).toBeFalse();
    getStudentId.and.returnValue(2);
    getStudentProfileGrumpis.and.returnValue(of([]));
    sessionKey.set('student-two');
    fixture.detectChanges();
    expect(getStudentProfileGrumpis).toHaveBeenCalledWith(2);
    expect(fixture.nativeElement.querySelectorAll('.is-owned').length).toBe(0);
  });

  it('keeps owned cards, elemental labels and details readable in dark mode', () => {
    fixture.nativeElement.querySelector('.grumpi-card').click();
    fixture.detectChanges();
    expectDarkContrast(fixture.nativeElement, [
      '.is-owned .card-number', '.is-owned .grumpi-name', '.is-owned .owned-badge',
      '.is-owned .type-badge', '.requirement-card strong', '.requirement-card p',
      '.attack-name', '.attack-effect'
    ]);
  });

  it('keeps every elemental label readable in dark mode', () => {
    const badge: HTMLElement = fixture.nativeElement.querySelector('.type-badge');
    for (const type of ['vida', 'agua', 'fuego', 'rayo', 'aire', 'tierra', 'luz', 'oscuridad', 'normal']) {
      badge.className = `type-badge bg-${type}`;
      expectDarkContrast(fixture.nativeElement, ['.type-badge']);
    }
  });

  it('reports collection errors and retries without marking unknown species', () => {
    getStudentProfileGrumpis.and.returnValue(throwError(() => new Error('offline')));
    component.cargarColeccion();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('No se pudo cargar tu colección');
    expect(fixture.nativeElement.querySelectorAll('.is-owned').length).toBe(0);
    getStudentProfileGrumpis.and.returnValue(of([]));
    component.cargarColeccion();
    fixture.detectChanges();
    expect(component.collectionError()).toBeNull();
  });

  it('ignores a late collection response from another student session', () => {
    const previous = new Subject<StudentGrumpi[]>();
    const current = new Subject<StudentGrumpi[]>();
    getStudentProfileGrumpis.and.returnValues(previous, current);
    getStudentId.and.returnValue(2);
    sessionKey.set('student-two');
    fixture.detectChanges();
    getStudentId.and.returnValue(3);
    sessionKey.set('student-three');
    fixture.detectChanges();
    const owned: StudentGrumpi = {
      id: 8, student_id: 2, n_grumpidex: '001', nombre: 'Bugi', tipo: 'Vida',
      PS: 100, clase: 'basico', img_general: null
    };
    previous.next([owned]);
    expect(component.ownedSpecies().size).toBe(0);
    current.next([{ ...owned, student_id: 3, n_grumpidex: '002' }]);
    expect(component.ownedSpecies().has('002')).toBeTrue();
  });
});
