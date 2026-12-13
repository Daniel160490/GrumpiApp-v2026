import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideTranslateService } from '@ngx-translate/core';
import { FeedbackModalComponent } from './feedback-modal.component';
import { ConfirmationService } from './confirmation.service';
import { AppComponent } from '../app.component';
import { InstallService } from '../services/install.service';
import { ThemeService } from '../services/theme.service';
import { provideRouter } from '@angular/router';
import { expectDarkContrast } from './theme-contrast-testing';

describe('FeedbackModalComponent', () => {
  let fixture: ComponentFixture<FeedbackModalComponent>;
  let component: FeedbackModalComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [FeedbackModalComponent],
      providers: [provideTranslateService()]
    }).compileComponents();
    fixture = TestBed.createComponent(FeedbackModalComponent);
    component = fixture.componentInstance;
    component.message = 'No se pudo cargar.';
    component.retryable = true;
    fixture.detectChanges();
  });

  it('opens an accessible modal and keeps retry available after closing', () => {
    const dialog: HTMLDialogElement = fixture.nativeElement.querySelector('dialog');
    expect(dialog.open).toBeTrue();
    expect(dialog.getAttribute('role')).toBe('alertdialog');
    expect(dialog.textContent).toContain('No se pudo cargar.');
    const retry = spyOn(component.retry, 'emit');
    fixture.nativeElement.querySelector('.primary').click();
    expect(retry).toHaveBeenCalled();
    component.accept();
    component.onClose();
    fixture.detectChanges();
    const reopen: HTMLButtonElement = fixture.nativeElement.querySelector('.reopen');
    expect(reopen).not.toBeNull();
    reopen.click();
    expect(dialog.open).toBeTrue();
  });

  it('cancels a confirmation when Escape is pressed', () => {
    component.confirmation = true;
    const decision = spyOn(component.decision, 'emit');
    component.onCancel(new Event('cancel', { cancelable: true }));
    expect(decision).toHaveBeenCalledOnceWith(false);
    expect(fixture.nativeElement.querySelector('dialog').open).toBeFalse();
  });

  it('keeps feedback and confirmation actions readable in dark mode', () => {
    component.confirmation = true;
    fixture.detectChanges();
    expectDarkContrast(fixture.nativeElement, ['dialog h2', 'dialog p', '.primary', '.secondary', '.danger']);
  });
});

describe('ConfirmationService', () => {
  it('queues confirmations and cancels pending requests on navigation', async () => {
    const service = new ConfirmationService();
    const first = service.confirm('Primero');
    const second = service.confirm('Segundo');
    expect(service.current()?.message).toBe('Primero');
    service.answer(true);
    expect(await first).toBeTrue();
    expect(service.current()?.message).toBe('Segundo');
    service.cancelAll();
    expect(await second).toBeFalse();
    expect(service.current()).toBeNull();
  });

  it('opens consecutive identical confirmations and handles the delayed close event', async () => {
    await TestBed.configureTestingModule({
      imports: [AppComponent],
      providers: [
        provideRouter([]), provideTranslateService(),
        { provide: InstallService, useValue: {} },
        { provide: ThemeService, useValue: {} }
      ]
    }).compileComponents();
    const fixture = TestBed.createComponent(AppComponent);
    const service = TestBed.inject(ConfirmationService);
    const first = service.confirm('Confirmar');
    const second = service.confirm('Confirmar');
    fixture.detectChanges();
    const firstDialog: HTMLDialogElement = fixture.nativeElement.querySelector('dialog');
    expect(firstDialog.open).toBeTrue();
    fixture.nativeElement.querySelector('.danger').click();
    fixture.detectChanges();
    expect(await first).toBeTrue();
    const secondDialog: HTMLDialogElement = fixture.nativeElement.querySelector('dialog');
    expect(secondDialog).not.toBe(firstDialog);
    expect(secondDialog.open).toBeTrue();
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(secondDialog.open).toBeTrue();
    secondDialog.dispatchEvent(new Event('cancel', { cancelable: true }));
    expect(await second).toBeFalse();
  });
});
