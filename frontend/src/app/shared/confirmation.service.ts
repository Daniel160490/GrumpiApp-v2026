import { Injectable, signal } from '@angular/core';

interface Confirmation {
  message: string;
  resolve: (accepted: boolean) => void;
}

@Injectable({ providedIn: 'root' })
export class ConfirmationService {
  readonly current = signal<Confirmation | null>(null);
  private readonly queue: Confirmation[] = [];

  confirm(message: string): Promise<boolean> {
    return new Promise(resolve => {
      this.queue.push({ message, resolve });
      this.showNext();
    });
  }

  answer(accepted: boolean): void {
    const current = this.current();
    if (!current) return;
    this.current.set(null);
    current.resolve(accepted);
    this.showNext();
  }

  cancelAll(): void {
    const pending = this.queue.splice(0);
    const current = this.current();
    this.current.set(null);
    current?.resolve(false);
    pending.forEach(item => item.resolve(false));
  }

  private showNext(): void {
    if (!this.current()) this.current.set(this.queue.shift() ?? null);
  }
}
