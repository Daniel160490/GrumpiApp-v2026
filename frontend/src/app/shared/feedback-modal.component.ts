import { CommonModule } from '@angular/common';
import { AfterViewInit, Component, ElementRef, EventEmitter, Input, OnChanges, Output, ViewChild } from '@angular/core';
import { TranslateModule } from '@ngx-translate/core';

export type FeedbackType = 'error' | 'warning' | 'success' | 'info';

@Component({
  selector: 'app-feedback-modal',
  standalone: true,
  imports: [CommonModule, TranslateModule],
  template: `
    <button *ngIf="dismissed && !confirmation && type !== 'success'" type="button" class="reopen" (click)="open()">
      {{ 'FEEDBACK.SHOW' | translate }}
    </button>
    <dialog #dialog [attr.role]="type === 'success' || type === 'info' ? 'dialog' : 'alertdialog'"
            [attr.aria-labelledby]="titleId" [attr.aria-describedby]="messageId"
            (close)="onClose()" (cancel)="onCancel($event)">
      <div class="feedback" [class]="type">
        <h2 [id]="titleId">{{ ('FEEDBACK.' + type.toUpperCase()) | translate }}</h2>
        <p [id]="messageId">{{ message }}</p>
        <div class="actions">
          <button *ngIf="confirmation" type="button" class="secondary" (click)="decline()">
            {{ 'CANCEL' | translate }}
          </button>
          <button *ngIf="retryable" type="button" class="primary" (click)="retry.emit()">
            {{ (retryLabel || 'BLOG.RETRY') | translate }}
          </button>
          <button type="button" [class]="confirmation ? 'danger' : 'primary'"
                  (click)="accept()">
            {{ (confirmation ? 'ACCEPT' : 'CLOSE') | translate }}
          </button>
        </div>
      </div>
    </dialog>
  `,
  styles: [`
    dialog { width: min(440px, calc(100vw - 32px)); max-height: calc(100dvh - 32px); padding: 0;
      border: 0; border-radius: 28px; background: var(--surface-card, #fff); color: var(--text-main);
      box-shadow: 0 24px 70px rgba(0,0,0,.3); font-family: var(--font-main); }
    dialog::backdrop { background: rgba(15,23,42,.65); }
    .feedback { padding: 28px; border-top: 6px solid #ef4444; }
    .feedback.warning { border-color: #f59e0b; }
    .feedback.success { border-color: #22c55e; }
    .feedback.info { border-color: #3b82f6; }
    h2 { margin: 0 0 14px; color: var(--text-main); font-size: 1.3rem; font-weight: 700; }
    p { margin: 0; color: var(--text-main); line-height: 1.65; overflow-wrap: anywhere; white-space: pre-wrap; }
    .actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 10px; margin-top: 24px; }
    button { border: 0; border-radius: 24px; padding: 11px 18px; font: inherit; font-weight: 700; cursor: pointer; }
    button:focus-visible { outline: 3px solid #a855f7; outline-offset: 3px; }
    .primary { background: var(--primary-button, #3b82f6); color: white; }
    .danger { background: #dc2626; color: white; }
    .secondary, .reopen { background: var(--surface-muted, #e6f2ff); color: var(--text-main); }
  `]
})
export class FeedbackModalComponent implements AfterViewInit, OnChanges {
  private static nextId = 0;
  readonly titleId = `feedback-title-${++FeedbackModalComponent.nextId}`;
  readonly messageId = `feedback-message-${FeedbackModalComponent.nextId}`;
  @Input({ required: true }) message = '';
  @Input() type: FeedbackType = 'error';
  @Input() retryable = false;
  @Input() retryLabel = '';
  @Input() confirmation = false;
  @Output() readonly retry = new EventEmitter<void>();
  @Output() readonly decision = new EventEmitter<boolean>();
  @Output() readonly closed = new EventEmitter<void>();
  @ViewChild('dialog') private dialog?: ElementRef<HTMLDialogElement>;
  dismissed = false;

  ngAfterViewInit(): void {
    this.open();
  }

  ngOnChanges(): void {
    if (this.dialog && !this.dialog.nativeElement.open) this.open();
  }

  open(): void {
    this.dismissed = false;
    if (!this.dialog?.nativeElement.open) this.dialog?.nativeElement.showModal();
  }

  accept(): void {
    this.dialog?.nativeElement.close();
    if (this.confirmation) this.decision.emit(true);
  }

  decline(): void {
    this.dialog?.nativeElement.close();
    this.decision.emit(false);
  }

  onCancel(event: Event): void {
    event.preventDefault();
    this.dialog?.nativeElement.close();
    if (this.confirmation) this.decision.emit(false);
  }

  onClose(): void {
    if (!this.dialog?.nativeElement.open) {
      this.dismissed = true;
      this.closed.emit();
    }
  }
}
