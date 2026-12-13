import { TestBed } from '@angular/core/testing';
import { ThemeService } from './theme.service';

describe('ThemeService', () => {
  afterEach(() => {
    localStorage.removeItem('grumpis-theme');
    localStorage.removeItem('grumpis-admin-theme');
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

  it('keeps teacher and student themes independent while changing areas', () => {
    localStorage.setItem('grumpis-theme', 'dark');
    const theme = TestBed.inject(ThemeService);
    theme.setArea('admin');
    expect(document.documentElement.dataset['theme']).toBe('light');
    theme.toggleAdmin();
    expect(localStorage.getItem('grumpis-admin-theme')).toBe('dark');
    expect(localStorage.getItem('grumpis-theme')).toBe('dark');
    theme.setArea('student');
    theme.toggle();
    expect(document.documentElement.dataset['theme']).toBe('light');
    theme.setArea('admin');
    expect(document.documentElement.dataset['theme']).toBe('dark');
    expect(theme.adminDark()).toBeTrue();
    expect(theme.dark()).toBeFalse();
  });
});
