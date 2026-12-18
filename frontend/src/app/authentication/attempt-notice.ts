import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { ApiError, Attempt } from '../core/api';
import { I18n, TranslatePipe } from '../core/i18n/i18n.service';
import { Icon } from '../shared/icon';

/** Échec de connexion ou d'inscription : raison, essais restants, ou compte à rebours pendant une attente. */
@Component({
  selector: 'app-attempt-notice',
  imports: [Icon, TranslatePipe],
  template: `
    @if (locked()) {
      <div class="notice warn wait">
        <app-icon name="clock" />
        <div>
          <p role="alert"><strong>{{ 'attempts.locked' | t }}</strong></p>
          <p>{{ 'attempts.retryIn' | t }} <span class="count num" role="timer">{{ countdown() }}</span></p>
          <p class="small-text">{{ after() }}</p>
        </div>
      </div>
    } @else if (message()) {
      <div class="notice bad" role="alert">
        <app-icon name="alert" />
        <div><p>{{ message() }}</p>@if (warning()) { <p class="small-text left">{{ warning() }}</p> }</div>
      </div>
    }`,
  styles: `.notice { margin: 0 0 16px; } p { margin: 0; } .wait p + p, .left { margin-top: 4px; } .count { font-weight: 750; font-variant-numeric: tabular-nums; white-space: nowrap; }`,
})
export class AttemptNotice {
  private readonly i18n = inject(I18n);
  private readonly code = signal('');
  private readonly attempt = signal<Attempt | null>(null);
  private readonly until = signal(0);
  private readonly now = signal(Date.now());
  private readonly seconds = computed(() => Math.ceil((this.until() - this.now()) / 1000));
  readonly locked = computed(() => this.seconds() > 0);

  /** L'attente terminée, le message disparaît : on peut réessayer. */
  protected readonly message = computed(() => (!this.code() || this.until() ? '' : this.i18n.error(this.code())));
  protected readonly warning = computed(() => {
    const attempt = this.attempt();
    if (!attempt) return '';
    const pause = this.pause(attempt.nextPauseS);
    return attempt.attemptsLeft === 1 ? this.i18n.t('attempts.lastBefore', { pause }) : this.i18n.t('attempts.left', { n: attempt.attemptsLeft, pause });
  });
  protected readonly after = computed(() => {
    const attempt = this.attempt()!;
    return attempt.attemptsLeft === 1
      ? this.i18n.t('attempts.thenLast', { pause: this.pause(attempt.nextPauseS) })
      : this.i18n.t('attempts.then', { n: attempt.attemptsLeft });
  });
  protected readonly countdown = computed(() => {
    const total = this.seconds();
    const [hours, minutes, rest] = [Math.floor(total / 3600), Math.floor((total % 3600) / 60), total % 60];
    const two = (value: number) => String(value).padStart(2, '0');
    return hours ? `${hours} h ${two(minutes)} min ${two(rest)} s` : minutes ? `${minutes} min ${two(rest)} s` : `${rest} s`;
  });

  constructor() {
    const timer = setInterval(() => this.now.set(Date.now()), 1000);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  show(error: unknown): void {
    const { code, attempt } = ApiError.from(error);
    this.now.set(Date.now());
    this.code.set(code);
    this.attempt.set(attempt);
    this.until.set(attempt?.retryAfterS ? Date.now() + attempt.retryAfterS * 1000 : 0);
  }

  clear(): void {
    this.code.set('');
    this.attempt.set(null);
    this.until.set(0);
  }

  private pause(seconds: number): string {
    return seconds >= 3600 ? this.i18n.t('attempts.hours', { n: seconds / 3600 }) : this.i18n.t('attempts.minutes', { n: seconds / 60 });
  }
}
