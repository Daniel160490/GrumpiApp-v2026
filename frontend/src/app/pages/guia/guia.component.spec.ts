import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { BehaviorSubject } from 'rxjs';
import { expectDarkContrast } from '../../shared/theme-contrast-testing';
import { GuideComponent } from './guia.component';
import { GUIDE_SECTIONS } from './guide-content';
import { GUIDE_GRUMPI_CARDS, GUIDE_VISUALS } from './guide-visuals';

describe('GuideComponent', () => {
  let fixture: ComponentFixture<GuideComponent>;
  const params = new BehaviorSubject(convertToParamMap({}));

  beforeEach(() => {
    params.next(convertToParamMap({}));
    TestBed.configureTestingModule({
      imports: [GuideComponent],
      providers: [
        provideRouter([]),
        provideTranslateService(),
        { provide: ActivatedRoute, useValue: { paramMap: params } }
      ]
    });
    fixture = TestBed.createComponent(GuideComponent);
    fixture.detectChanges();
  });

  it('links all supplied sections, including formerly missing pages', () => {
    const links = fixture.nativeElement.querySelectorAll('.guide-grid a');
    expect(links.length).toBe(GUIDE_SECTIONS.length);
    expect(fixture.nativeElement.textContent).toContain('Combates Grumpi');
    expect(fixture.nativeElement.textContent).toContain('Mapas Grumpi');
  });

  it('uses unnumbered menu titles and distinct icons for legendary and event sections', () => {
    const titles: HTMLElement[] = Array.from(fixture.nativeElement.querySelectorAll('.menu-title'));
    expect(titles.every(title => !/^\d+(?:\.\d+)*\s*-/.test(title.textContent?.trim() ?? ''))).toBeTrue();
    const legend = GUIDE_SECTIONS.find(section => section.id === 'legendarios')!;
    const events = GUIDE_SECTIONS.find(section => section.id === 'eventos')!;
    expect(legend.icon).not.toBe(events.icon);
    expectDarkContrast(fixture.nativeElement, ['.menu-title']);
  });

  it('does not render arrows in or between index cards', () => {
    const grid: HTMLElement = fixture.nativeElement.querySelector('.guide-grid');
    expect(grid.textContent).not.toMatch(/->|→|➜|⇨/);
    expect(grid.querySelector('.arrow')).toBeNull();
  });

  it('shows contextual illustrations in every section without replacing its text', () => {
    for (const section of GUIDE_SECTIONS) {
      params.next(convertToParamMap({ section: section.id }));
      fixture.detectChanges();
      const groups = GUIDE_VISUALS[section.id];
      expect(groups?.length || fixture.nativeElement.querySelectorAll('.card-catalog').length)
        .withContext(section.id).toBeGreaterThan(0);
      expect(fixture.nativeElement.querySelectorAll('.visual-section:not(.card-catalog)').length)
        .withContext(section.id).toBe(groups.length);
      expect(groups.every(group => group.after >= 0 && group.after < section.blocks.length))
        .withContext(section.id).toBeTrue();
      expect(fixture.nativeElement.textContent).not.toMatch(/no incluye(?:n)? .*?(?:texto|fichas|descripciones|detalles|contenido)/i);
      expect(fixture.nativeElement.querySelector('.source-label')).toBeNull();
      const firstText = section.blocks.find(block => block.kind === 'text');
      if (firstText && 'text' in firstText) {
        expect(fixture.nativeElement.textContent).withContext(section.id).toContain(firstText.text);
      }
    }
  });

  it('shows all acquisition cards in both creature sections and enlarges the selected card', () => {
    document.body.appendChild(fixture.nativeElement);
    for (const section of ['grumpis', 'evolucion']) {
      params.next(convertToParamMap({ section }));
      fixture.detectChanges();
      const catalog: HTMLElement = fixture.nativeElement.querySelector('.card-catalog');
      expect(catalog.querySelectorAll('.visual-card').length).toBe(20);
      (catalog.querySelector('.visual-button') as HTMLButtonElement).click();
      fixture.detectChanges();
      const dialog: HTMLDialogElement = fixture.nativeElement.querySelector('dialog');
      expect(dialog.open).toBeTrue();
      expect(dialog.querySelector('img')?.getAttribute('src')).toContain('_001._1.jpg');
      expect(dialog.querySelector('img')?.classList.contains('full-size')).toBeTrue();
      const enlarged = dialog.querySelector('img')!.getBoundingClientRect();
      expect(enlarged.width).toBeLessThanOrEqual(440);
      expect(enlarged.height).toBeLessThanOrEqual(window.innerHeight * .65 + 1);
      expect(getComputedStyle(dialog.querySelector('img')!).objectFit).toBe('contain');
      (dialog.querySelector('.dialog-close') as HTMLButtonElement).click();
      fixture.detectChanges();
      while (catalog.querySelector('.show-more')) {
        (catalog.querySelector('.show-more') as HTMLButtonElement).click();
        fixture.detectChanges();
      }
      const images = catalog.querySelectorAll<HTMLImageElement>('.visual-card img');
      expect(images.length).toBe(GUIDE_GRUMPI_CARDS.length);
      expect(images[1].getAttribute('src')).toContain('002.png');
      expect(images[5].getAttribute('src')).toContain('006.1.png');
      expect(images[159].getAttribute('src')).toContain('160.1.png');
      expect(images[images.length - 1].getAttribute('src')).toContain('E5.2.png');
    }
    fixture.nativeElement.remove();
  });

  it('opens and closes an enlarged illustration and clears it on navigation', () => {
    document.body.appendChild(fixture.nativeElement);
    params.next(convertToParamMap({ section: 'mapas' }));
    fixture.detectChanges();
    const button: HTMLButtonElement = fixture.nativeElement.querySelector('.visual-button');
    const dialog: HTMLDialogElement = fixture.nativeElement.querySelector('dialog');
    button.click();
    fixture.detectChanges();
    expect(dialog.open).toBeTrue();
    expect(dialog.querySelector('img')?.getAttribute('src')).toContain('bosque_desierto.png');
    expect(dialog.querySelector('a')?.getAttribute('href')).toContain('bosque_desierto.png');
    (dialog.querySelector('.dialog-close') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(dialog.open).toBeFalse();
    button.click();
    fixture.detectChanges();
    dialog.dispatchEvent(new Event('close'));
    expect(fixture.componentInstance.selectedVisual).not.toBeNull();
    dialog.close();
    dialog.dispatchEvent(new Event('close'));
    expect(fixture.componentInstance.selectedVisual).toBeNull();
    button.click();
    fixture.detectChanges();
    params.next(convertToParamMap({ section: 'lectura' }));
    fixture.detectChanges();
    expect(dialog.open).toBeFalse();
    expect(fixture.componentInstance.selectedVisual).toBeNull();
    fixture.nativeElement.remove();
  });

  it('renders the complete energy table with its original values', () => {
    params.next(convertToParamMap({ section: 'obtain-energies' }));
    fixture.detectChanges();
    const rows = fixture.nativeElement.querySelectorAll('tbody tr');
    expect(rows.length).toBe(5);
    expect(rows[2].textContent).toContain('0,5 puntos más en un examen.');
    expect(rows[2].textContent).toContain('35');
    expect(rows[4].textContent).toContain('300 a juntar entre todos los compañeros');
  });

  it('shows the original card legend instead of a missing-content notice', () => {
    params.next(convertToParamMap({ section: 'grumpi-legend' }));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.source-note')).toBeNull();
    expect(fixture.nativeElement.querySelector('.visual-button img').getAttribute('src')).toContain('Instrucciones');
  });

  it('reports an unknown section and keeps navigation back to the index', () => {
    params.next(convertToParamMap({ section: 'missing' }));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role=alert]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('.section-nav a')).not.toBeNull();
  });

  it('offers navigation to the subsections of the combat guide', () => {
    params.next(convertToParamMap({ section: 'combats' }));
    fixture.detectChanges();
    const buttons = fixture.nativeElement.querySelectorAll('.section-contents button');
    expect(buttons.length).toBe(8);
    expect(buttons[0].textContent).toContain('¿Cómo se desarrollará el combate?');
    expect(fixture.nativeElement.querySelectorAll('.subheading img').length).toBe(buttons.length);
  });

  it('keeps content and table readable in dark mode', () => {
    params.next(convertToParamMap({ section: 'obtain-energies' }));
    fixture.detectChanges();
    expectDarkContrast(fixture.nativeElement, [
      '.section-heading h2', '.guide-text', '.guide-activity', '.visual-section h3',
      '.visual-card figcaption', 'th', 'td'
    ]);
  });
});
