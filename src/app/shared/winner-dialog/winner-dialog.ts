import { Component, ElementRef, effect, input, output, viewChild } from '@angular/core';

@Component({
  selector: 'app-winner-dialog',
  template: `
    <dialog #dialog (close)="closed.emit()" aria-labelledby="winner-title">
      <p id="winner-title">Kết quả</p>
      <h2>{{ winner() }}</h2>
      <div>
        @if (canRemove()) {
          <button type="button" class="btn" (click)="remove.emit()">Loại khỏi vòng quay</button>
        }
        <button type="button" class="btn primary" (click)="dialog.close()">Đóng</button>
      </div>
    </dialog>
  `,
  styles: `
    dialog { width: min(420px, 92vw); padding: 32px 24px 24px; border: 0; border-top: 6px solid var(--accent); border-radius: 14px; color: var(--text); text-align: center; box-shadow: 0 24px 60px rgb(24 32 43 / .3); }
    dialog::backdrop { background: rgb(24 32 43 / .5); }
    p { color: var(--muted); }
    h2 { margin: 8px 0 28px; font-size: 34px; line-height: 1.25; overflow-wrap: anywhere; }
    div { display: flex; flex-wrap: wrap; justify-content: center; gap: 10px; }
  `,
})
export class WinnerDialog {
  readonly winner = input<string | null>(null);
  readonly canRemove = input(false);
  readonly remove = output<void>();
  readonly closed = output<void>();

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  constructor() {
    effect(() => {
      const dialog = this.dialog().nativeElement;
      if (this.winner() === null) dialog.close();
      else if (!dialog.open) dialog.showModal();
    });
  }
}
