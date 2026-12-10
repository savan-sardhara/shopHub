import { Component, ElementRef, computed, effect, inject, signal, viewChild } from '@angular/core';
import {
  ConfirmDialogOptions,
  ConfirmDialogService,
  ReasonDialogOptions,
} from './confirm-dialog.service';

@Component({
  selector: 'app-confirm-dialog',
  templateUrl: './confirm-dialog.html',
})
export class ConfirmDialog {
  private readonly service = inject(ConfirmDialogService);
  private readonly panel = viewChild<ElementRef<HTMLElement>>('panel');

  protected readonly dialog = this.service.current;
  protected readonly reason = signal('');
  protected readonly errorMessage = signal('');

  protected readonly confirmDialog = computed(() => {
    const state = this.dialog();
    return state?.kind === 'confirm' ? (state.options as ConfirmDialogOptions) : null;
  });

  protected readonly reasonDialog = computed(() => {
    const state = this.dialog();
    return state?.kind === 'reason' ? (state.options as ReasonDialogOptions) : null;
  });

  protected readonly options = computed(
    () => this.dialog()?.options ?? null,
  );

  constructor() {
    effect(() => {
      const state = this.dialog();
      if (!state) {
        return;
      }

      this.reason.set('');
      this.errorMessage.set('');

      void Promise.resolve().then(() => {
        const panel = this.panel()?.nativeElement;
        if (!panel) {
          return;
        }
        const target =
          state.kind === 'reason'
            ? panel.querySelector<HTMLElement>('textarea')
            : panel.querySelector<HTMLElement>('[data-primary]');
        target?.focus();
      });
    });
  }

  protected selectReason(value: string): void {
    this.reason.set(value);
    this.errorMessage.set('');
  }

  protected submit(): void {
    const state = this.dialog();
    if (!state) {
      return;
    }

    if (state.kind === 'confirm') {
      this.service.resolve(true);
      return;
    }

    const config = state.options as ReasonDialogOptions;
    const minimum = config.reasonMinLength ?? 5;
    const value = this.reason().trim();
    if (value.length < minimum) {
      this.errorMessage.set(`Please add at least ${minimum} characters.`);
      return;
    }

    this.service.resolve(value);
  }

  protected cancel(): void {
    this.service.resolve(null);
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      this.cancel();
      return;
    }

    if (event.key !== 'Tab') {
      return;
    }

    const panel = this.panel()?.nativeElement;
    const focusables = panel?.querySelectorAll<HTMLElement>(
      'button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), a[href]',
    );
    if (!focusables?.length) {
      return;
    }

    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }
}
