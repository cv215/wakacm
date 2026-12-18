import { Component, input } from '@angular/core';

@Component({
  selector: 'app-auth-card',
  template: `<div class="page"><section class="card"><h1>{{ heading() }}</h1><p class="muted">{{ text() }}</p><ng-content /></section></div>`,
  styles: `
    section { max-width: 480px; margin: 24px auto; padding: 34px; }
    h1 { font-size: 28px; }
    p { margin: 8px 0 24px; }
    @media (max-width: 640px) { section { padding: 22px; margin: 0 auto; } }`,
})
export class AuthCard {
  readonly heading = input.required<string>();
  readonly text = input('');
}
