import { Component, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CodePipe, TranslatePipe } from '../core/i18n/i18n.service';
import { FIX_ISSUES, FixIssue } from '../core/models';
import { Icon } from '../shared/icon';

export interface FixDemand { issues: FixIssue[]; comment: string | null }

/**
 * « Demander une correction » : au lieu de refuser une adresse réparable, l'examinateur coche ce qui pose problème
 * (photo, position, nom…) et ajoute un message ; l'auteur reçoit une notification et un e-mail.
 */
@Component({
  selector: 'app-fix-request',
  imports: [CodePipe, FormsModule, Icon, TranslatePipe],
  template: `
    @if (!open()) {
      <button type="button" class="btn ghost small ask" [disabled]="busy()" (click)="open.set(true)"><app-icon name="wrench" [size]="16" />{{ 'fix.ask' | t }}</button>
    } @else {
      <fieldset class="panel">
        <legend>{{ 'fix.what' | t }}</legend>
        <div class="chips">
          @for (issue of issues; track issue) {
            <button type="button" class="chip" [attr.aria-pressed]="chosen().has(issue)" (click)="toggle(issue)">{{ issue | code: 'fixIssue' }}</button>
          }
        </div>
        <label class="field"><span>{{ 'fix.message' | t }}</span>
          <textarea [ngModel]="comment()" (ngModelChange)="comment.set($event)" maxlength="500" rows="2" [placeholder]="'fix.messagePlaceholder' | t"></textarea></label>
        @if (tried() && !chosen().size) { <p class="error-text small-text" role="alert">{{ 'fix.chooseOne' | t }}</p> }
        <div class="hrow">
          <button type="button" class="btn small" [disabled]="busy()" (click)="send()"><app-icon name="send" [size]="16" />{{ 'fix.notify' | t }}</button>
          <button type="button" class="link" (click)="open.set(false)">{{ 'common.cancel' | t }}</button>
        </div>
      </fieldset>
    }`,
  styles: `
    :host { display: block; margin-top: 10px; }
    .ask { gap: 8px; }
    .panel { margin: 0; padding: 14px; border: 1px solid color-mix(in srgb, #d39a2a 45%, var(--border)); border-radius: 12px; background: color-mix(in srgb, #fcd116 8%, var(--card)); }
    legend { padding: 0 6px; font-weight: 700; font-size: 14px; }
    .chips { display: flex; flex-wrap: wrap; gap: 8px; margin: 4px 0 12px; }
    .hrow { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; } .btn { gap: 8px; }
    .error-text { color: var(--danger); margin: 0 0 8px; }`,
})
export class FixRequest {
  readonly busy = input(false);
  readonly requested = output<FixDemand>();
  protected readonly issues = FIX_ISSUES;
  protected readonly open = signal(false);
  protected readonly chosen = signal<ReadonlySet<FixIssue>>(new Set());
  protected readonly comment = signal('');
  protected readonly tried = signal(false);

  toggle(issue: FixIssue): void {
    this.chosen.update((set) => {
      const next = new Set(set);
      if (!next.delete(issue)) next.add(issue);
      return next;
    });
  }

  send(): void {
    this.tried.set(true);
    if (!this.chosen().size) return;
    this.requested.emit({ issues: FIX_ISSUES.filter((issue) => this.chosen().has(issue)), comment: this.comment().trim() || null });
  }
}
