import { Component, computed, input } from '@angular/core';
import { Key, TranslatePipe } from '../core/i18n/i18n.service';
import { PASSWORD_PATTERN } from './forms';

/** Solidité d'un mot de passe de 0 (vide) à 4, d'après sa longueur et la variété des caractères. */
export function passwordScore(value: string): number {
  if (!value) return 0;
  // En dessous des règles du serveur : trop faible.
  if (!PASSWORD_PATTERN.test(value)) return 1;
  let score = 2;
  if (/\p{Ll}/u.test(value) && /\p{Lu}/u.test(value)) score++;
  if (/[^\p{L}\d]/u.test(value) || value.length >= 14) score++;
  return Math.min(score, 4);
}

const LABELS: Key[] = ['auth.strength.1', 'auth.strength.1', 'auth.strength.2', 'auth.strength.3', 'auth.strength.4'];

/** Jauge en quatre barres sous le champ du nouveau mot de passe. */
@Component({
  selector: 'app-password-strength',
  imports: [TranslatePipe],
  template: `
    @if (score()) {
      <div class="meter" [attr.data-score]="score()" role="status">
        <span class="bars" aria-hidden="true">@for (i of [1, 2, 3, 4]; track i) { <i [class.on]="i <= score()"></i> }</span>
        <small>{{ label() | t }}</small>
      </div>
    }`,
  styles: `
    .meter { display: grid; grid-template-columns: 1fr auto; align-items: center; gap: 12px; margin-top: 2px; }
    .bars { display: grid; grid-template-columns: repeat(4, 1fr); gap: 5px; }
    i { height: 5px; border-radius: 3px; background: var(--border); }
    small { font-size: 12.5px; font-weight: 700; white-space: nowrap; }
    [data-score='1'] i.on { background: #ce1126; } [data-score='1'] small { color: #ce1126; }
    [data-score='2'] i.on { background: #e08a00; } [data-score='2'] small { color: #b36d00; }
    [data-score='3'] i.on { background: #1E8E3E; } [data-score='3'] small { color: #1E8E3E; }
    [data-score='4'] i.on { background: #00664f; } [data-score='4'] small { color: var(--primary-ink); }`,
})
export class PasswordStrength {
  readonly value = input('');
  protected readonly score = computed(() => passwordScore(this.value()));
  protected readonly label = computed(() => LABELS[this.score()]);
}
