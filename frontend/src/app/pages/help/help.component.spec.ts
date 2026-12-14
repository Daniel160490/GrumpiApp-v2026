import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { expectDarkContrast } from '../../shared/theme-contrast-testing';
import { HelpComponent } from './help.component';

describe('HelpComponent', () => {
  let fixture: ComponentFixture<HelpComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [HelpComponent],
      providers: [provideRouter([]), provideTranslateService()]
    });
    fixture = TestBed.createComponent(HelpComponent);
    fixture.detectChanges();
  });

  it('uses the menu-style image assets for every help card', () => {
    const icons: HTMLImageElement[] = Array.from(fixture.nativeElement.querySelectorAll('.guide-card .icon img'));
    expect(icons.length).toBe(4);
    expect(icons.every(icon => icon.getAttribute('src')?.startsWith('assets/menu/'))).toBeTrue();
    expectDarkContrast(fixture.nativeElement, ['.guide-card h3', '.guide-card p']);
  });
});
