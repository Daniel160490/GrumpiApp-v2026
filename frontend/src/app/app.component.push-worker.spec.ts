import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AppComponent } from './app.component';
import { InstallService } from './services/install.service';
import { ThemeService } from './services/theme.service';
import { AccessibilityService } from './services/accessibility.service';

describe('AppComponent push worker updates', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [AppComponent],
      providers: [
        provideRouter([]),
        { provide: InstallService, useValue: {} },
        { provide: ThemeService, useValue: {} },
        { provide: AccessibilityService, useValue: {} }
      ]
    });
  });

  it('updates the existing push worker without registering or resubscribing', async () => {
    const scriptURL = new URL('push-worker.js', document.baseURI).href;
    const worker = jasmine.createSpyObj<ServiceWorker>('worker', [], { scriptURL });
    const registration = jasmine.createSpyObj<ServiceWorkerRegistration>('registration', ['update'], {
      active: worker, waiting: null, installing: null
    });
    registration.update.and.resolveTo();
    const getRegistration = spyOn(navigator.serviceWorker, 'getRegistration').and.resolveTo(registration);
    const register = spyOn(navigator.serviceWorker, 'register');
    TestBed.createComponent(AppComponent);
    await Promise.resolve();
    expect(getRegistration).toHaveBeenCalledOnceWith(scriptURL);
    expect(registration.update).toHaveBeenCalledTimes(1);
    expect(register).not.toHaveBeenCalled();
  });

  it('does not update an unrelated service worker', async () => {
    const worker = jasmine.createSpyObj<ServiceWorker>('worker', [], {
      scriptURL: new URL('other-worker.js', document.baseURI).href
    });
    const registration = jasmine.createSpyObj<ServiceWorkerRegistration>('registration', ['update'], {
      active: worker, waiting: null, installing: null
    });
    spyOn(navigator.serviceWorker, 'getRegistration').and.resolveTo(registration);
    TestBed.createComponent(AppComponent);
    await Promise.resolve();
    expect(registration.update).not.toHaveBeenCalled();
  });

  it('does not register a worker when none exists', async () => {
    spyOn(navigator.serviceWorker, 'getRegistration').and.resolveTo(undefined);
    const register = spyOn(navigator.serviceWorker, 'register');
    TestBed.createComponent(AppComponent);
    await Promise.resolve();
    expect(register).not.toHaveBeenCalled();
  });

  it('reports a worker update failure without blocking the app', async () => {
    spyOn(navigator.serviceWorker, 'getRegistration').and.rejectWith(new Error('offline'));
    const log = spyOn(console, 'error');
    expect(TestBed.createComponent(AppComponent).componentInstance).toBeTruthy();
    await Promise.resolve();
    await Promise.resolve();
    expect(log).toHaveBeenCalled();
  });
});
