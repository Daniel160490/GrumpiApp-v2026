import { TestBed } from '@angular/core/testing';
import { ThemeService } from './theme.service';

describe('ThemeService', () => {
  afterEach(() => {
    localStorage.removeItem('grumpis-theme');
    delete document.documentElement.dataset['theme'];
  });

  it('restores and persists the theme on the whole document', () => {
    localStorage.setItem('grumpis-theme', 'dark');
    const theme = TestBed.inject(ThemeService);
    expect(theme.dark()).toBeTrue();
    expect(document.documentElement.dataset['theme']).toBe('dark');
    theme.toggle();
    expect(localStorage.getItem('grumpis-theme')).toBe('light');
    expect(document.documentElement.dataset['theme']).toBe('light');
  });
});
