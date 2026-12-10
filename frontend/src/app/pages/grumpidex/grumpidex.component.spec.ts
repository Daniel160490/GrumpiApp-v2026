import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslateLoader, provideTranslateService } from '@ngx-translate/core';
import { of } from 'rxjs';

import { GrumpidexComponent } from './grumpidex.component';
import { GrumpiService } from '../../services/grumpi.service';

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

  beforeEach(async () => {
    getGrumpis.calls.reset();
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
      })]
    })
    .compileComponents();

    fixture = TestBed.createComponent(GrumpidexComponent);
    component = fixture.componentInstance;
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
});
