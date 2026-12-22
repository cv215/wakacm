import { Component, ElementRef, afterNextRender, inject, input, output, viewChild } from '@angular/core';
import { TranslatePipe } from '../core/i18n/i18n.service';
import { Icon } from './icon';

/** Fenêtre modale native : Échap, piège du focus et arrière-plan inerte sont gérés par le navigateur. */
@Component({
  selector: 'app-modal',
  imports: [Icon, TranslatePipe],
  template: `
    <dialog #dialog [style.--w]="width() + 'px'" [attr.aria-label]="heading()" (close)="closed.emit()" (click)="backdrop($event)">
      <div class="panel">
        <header>
          <h2>{{ heading() }}</h2>
          <button type="button" class="icon-btn bare" (click)="dialog.close()" [attr.aria-label]="'common.close' | t">
            <app-icon name="close" />
          </button>
        </header>
        <ng-content />
      </div>
    </dialog>`,
  styles: `
    dialog { width: min(var(--w), calc(100vw - 32px)); max-height: min(780px, calc(100dvh - 32px)); padding: 0; border: 0; border-radius: 16px; background: var(--card); color: var(--text); box-shadow: var(--shadow-lg); overflow: auto; overscroll-behavior: contain; }
    dialog::backdrop { background: rgb(8 16 12 / .55); -webkit-backdrop-filter: blur(6px); backdrop-filter: blur(6px); }
    dialog[open] { animation: pop .22s cubic-bezier(.2, .9, .3, 1.15); border-radius: 20px; }
    dialog[open]::backdrop { animation: fade .2s ease-out; }
    @keyframes pop { from { opacity: 0; transform: translateY(10px) scale(.97); } to { opacity: 1; transform: none; } }
    @keyframes fade { from { opacity: 0; } }
    .panel { padding: 26px; position: relative; }
    .panel::before { content: ''; position: absolute; left: 0; right: 0; top: 0; height: 4px; background: var(--grad-flag); }
    header { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 14px; }
    h2 { font-size: 22px; }
    @media (max-width: 640px) { .panel { padding: 20px; } }`,
})
export class Modal {
  readonly heading = input.required<string>();
  readonly width = input(480);
  readonly closed = output<void>();
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly opener = document.activeElement as HTMLElement | null;

  constructor() {
    afterNextRender(() => this.dialog().nativeElement.showModal());
    this.closed.subscribe(() => this.opener?.focus());
  }

  backdrop(event: MouseEvent): void {
    if (event.target === this.dialog().nativeElement) this.dialog().nativeElement.close();
  }
}
