import { Injectable, signal } from '@angular/core';

export type DialogTone = 'default' | 'danger';

export interface ConfirmDialogOptions {
  title: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: DialogTone;
}

export interface ReasonDialogOptions extends ConfirmDialogOptions {
  reasonLabel?: string;
  reasonPlaceholder?: string;
  reasonMinLength?: number;
  reasonOptions?: string[];
}

export interface ConfirmDialogState {
  kind: 'confirm' | 'reason';
  options: ConfirmDialogOptions | ReasonDialogOptions;
  resolve: (value: boolean | string | null) => void;
}

@Injectable({ providedIn: 'root' })
export class ConfirmDialogService {
  private readonly state = signal<ConfirmDialogState | null>(null);

  readonly current = this.state.asReadonly();

  confirm(options: ConfirmDialogOptions): Promise<boolean> {
    this.dismissCurrent();
    return new Promise<boolean>((resolve) => {
      this.state.set({ kind: 'confirm', options, resolve: (value) => resolve(value === true) });
    });
  }

  requestReason(options: ReasonDialogOptions): Promise<string | null> {
    this.dismissCurrent();
    return new Promise<string | null>((resolve) => {
      this.state.set({
        kind: 'reason',
        options,
        resolve: (value) => resolve(typeof value === 'string' && value.trim() ? value.trim() : null),
      });
    });
  }

  resolve(value: boolean | string | null): void {
    const current = this.state();
    if (!current) {
      return;
    }
    this.state.set(null);
    current.resolve(value);
  }

  private dismissCurrent(): void {
    const current = this.state();
    if (!current) {
      return;
    }
    this.state.set(null);
    current.resolve(current.kind === 'confirm' ? false : null);
  }
}
