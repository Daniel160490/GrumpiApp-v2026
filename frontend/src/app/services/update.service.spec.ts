import { TestBed } from '@angular/core/testing';
import { environment } from '../../environments/environment';
import { UpdateService } from './update.service';

describe('UpdateService', () => {
  const originalBuildId = environment.buildId;

  afterEach(() => {
    environment.buildId = originalBuildId;
  });

  it('detects a new build and displays its release notes', async () => {
    environment.buildId = 'old-build';
    const notes = { es: ['Mejora'], en: ['Improvement'] };
    const fetch = spyOn(window, 'fetch').and.resolveTo(new Response(JSON.stringify({
      version: 'new-build', releasedAt: '2026-01-01T10:00:00.000Z',
      changelog: notes.es, changelogEn: notes.en
    }), { status: 200 }));
    const service = TestBed.inject(UpdateService);
    await service.check();
    expect(service.available()).toBeTrue();
    expect(service.notes()).toEqual(notes);
    expect(fetch.calls.mostRecent().args[0].toString()).toContain('/version.json?_check=');
    expect(fetch.calls.mostRecent().args[1]).toEqual({ cache: 'no-store' });
  });

  it('does not offer an update when the deployed version matches', async () => {
    environment.buildId = 'same-build';
    spyOn(window, 'fetch').and.resolveTo(new Response(JSON.stringify({
      version: 'same-build', releasedAt: '2026-01-01T10:00:00.000Z', changelog: ['Mejora']
    }), { status: 200 }));
    const service = TestBed.inject(UpdateService);
    await service.check();
    expect(service.available()).toBeFalse();
    expect(service.checked()).toBeTrue();
    expect(service.notes()).toBeNull();
  });

  it('accepts the required manifest without an English translation', async () => {
    environment.buildId = 'old-build';
    spyOn(window, 'fetch').and.resolveTo(new Response(JSON.stringify({
      version: 'new-build', releasedAt: '2026-01-01T10:00:00.000Z', changelog: ['Mejora']
    }), { status: 200 }));
    const service = TestBed.inject(UpdateService);
    await service.check();
    expect(service.notes()).toEqual({ es: ['Mejora'], en: ['Mejora'] });
  });

  it('reports an invalid manifest instead of claiming the app is current', async () => {
    environment.buildId = 'old-build';
    spyOn(window, 'fetch').and.resolveTo(new Response('{}', { status: 200 }));
    const service = TestBed.inject(UpdateService);
    await service.check();
    expect(service.error()).toBeTrue();
    expect(service.checked()).toBeFalse();
  });
});
