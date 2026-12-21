import { Component, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Key, TranslatePipe } from '../core/i18n/i18n.service';

export interface Decision { approved: boolean; comment: string | null }

@Component({
  selector: 'app-decision-bar',
  imports: [FormsModule, TranslatePipe],
  template: `
    <input type="text" [ngModel]="comment()" (ngModelChange)="comment.set($event)" maxlength="500" [placeholder]="placeholder() | t" [attr.aria-label]="placeholder() | t">
    <button type="button" class="btn small" [disabled]="busy()" (click)="decide(true)">{{ approveLabel() | t }}</button>
    <button type="button" class="btn danger small" [disabled]="busy()" (click)="decide(false)">{{ rejectLabel() | t }}</button>`,
  styles: `:host { display: flex; gap: 8px; margin-top: 10px; } input { min-height: 40px !important; } @media (max-width: 640px) { :host { flex-wrap: wrap; } input { flex-basis: 100%; } .btn { flex: 1; } }`,
})
export class DecisionBar {
  readonly busy = input(false);
  readonly approveLabel = input<Key>('admin.approve');
  readonly rejectLabel = input<Key>('admin.reject');
  readonly placeholder = input<Key>('admin.commentOptional');
  readonly decided = output<Decision>();
  protected readonly comment = signal('');

  decide(approved: boolean): void {
    this.decided.emit({ approved, comment: this.comment().trim() || null });
  }
}
