import { HttpClient } from '@angular/common/http';
import { TranslateService } from '@ngx-translate/core';
import { of } from 'rxjs';
import { CustomTranslateLoader, initializeTranslations } from './app.config';

describe('translation configuration', () => {
  it('resolves language assets from the application base URL', () => {
    const http = jasmine.createSpyObj<HttpClient>('HttpClient', ['get']);
    http.get.and.returnValue(of({}));
    const loader = new CustomTranslateLoader(http);
    const base = document.querySelector('base');
    const originalHref = base?.getAttribute('href');
    base?.setAttribute('href', '/nested/classroom/');

    try {
      loader.getTranslation('en').subscribe();
      expect(http.get).toHaveBeenCalledOnceWith(
        `${window.location.origin}/nested/classroom/assets/i18n/en.json`
      );
    } finally {
      if (base && originalHref !== null && originalHref !== undefined) {
        base.setAttribute('href', originalHref);
      }
    }
  });

  it('loads the fallback and saved language before completing initialization', async () => {
    spyOn(localStorage, 'getItem').and.returnValue('en');
    const translate = jasmine.createSpyObj<TranslateService>('TranslateService', [
      'addLangs',
      'setFallbackLang',
      'use'
    ]);
    translate.setFallbackLang.and.returnValue(of({}));
    translate.use.and.returnValue(of({}));

    await initializeTranslations(translate)();

    expect(translate.addLangs).toHaveBeenCalledOnceWith(['es', 'en']);
    expect(translate.setFallbackLang).toHaveBeenCalledOnceWith('es');
    expect(translate.use).toHaveBeenCalledOnceWith('en');
  });
});
