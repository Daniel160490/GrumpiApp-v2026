import { DOCUMENT } from '@angular/common';
import { inject, Injectable, signal } from '@angular/core';
import { environment } from '../../environments/environment';

interface ReleaseNotes {
  es: string[];
  en: string[];
}

interface VersionManifest {
  version: string;
  releasedAt: string;
  changelog: string[];
  changelogEn?: string[];
}

@Injectable({ providedIn: 'root' })
export class UpdateService {
  private readonly document = inject(DOCUMENT);
  readonly checking = signal(false);
  readonly available = signal(false);
  readonly error = signal(false);
  readonly checked = signal(false);
  readonly notes = signal<ReleaseNotes | null>(null);

  async check(): Promise<void> {
    if (this.checking()) return;
    this.checking.set(true);
    this.error.set(false);
    try {
      if (!environment.buildId) throw new Error('Deployment identifier is unavailable in this build');
      const url = new URL('version.json', this.document.baseURI);
      url.searchParams.set('_check', String(Date.now()));
      const response = await fetch(url, { cache: 'no-store' });
      if (!response.ok) throw new Error('Unable to fetch deployment');
      const deployment: unknown = await response.json();
      if (!this.isVersionManifest(deployment)) throw new Error('Invalid version manifest');
      const changed = deployment.version !== environment.buildId;
      this.notes.set(changed ? {
        es: deployment.changelog,
        en: deployment.changelogEn ?? deployment.changelog
      } : null);
      this.available.set(changed);
      this.checked.set(true);
    } catch (error) {
      console.error('No se pudo comprobar la actualización.', error);
      this.error.set(true);
    } finally {
      this.checking.set(false);
    }
  }

  reload(): void {
    const url = new URL(window.location.href);
    url.searchParams.set('_update', String(Date.now()));
    window.location.assign(url.toString());
  }

  private isVersionManifest(value: unknown): value is VersionManifest {
    if (!value || typeof value !== 'object') return false;
    const deployment = value as Record<string, unknown>;
    const validNotes = (notes: unknown): notes is string[] =>
      Array.isArray(notes) && notes.length > 0 &&
      notes.every((item: unknown) => typeof item === 'string' && item.trim().length > 0);
    return typeof deployment['version'] === 'string' && deployment['version'].trim().length > 0 &&
      typeof deployment['releasedAt'] === 'string' && Number.isFinite(Date.parse(deployment['releasedAt'])) &&
      validNotes(deployment['changelog']) &&
      (deployment['changelogEn'] === undefined || validNotes(deployment['changelogEn']));
  }
}
