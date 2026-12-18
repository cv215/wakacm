import { Component } from '@angular/core';
import { Icon } from '../shared/icon';

@Component({
  selector: 'app-logo',
  imports: [Icon],
  template: `<span class="mark"><app-icon name="send" [size]="21" /></span><span class="word"><i class="wa">WA</i><i class="ka">KA</i><b>CM</b></span>`,
  styles: `
    :host { display: inline-flex; align-items: center; gap: 10px; color: var(--text); }
    .mark { display: grid; place-items: center; width: 40px; height: 40px; border-radius: 10px; background: var(--primary); color: var(--on-primary); }
    .word { font: 800 22px/1 var(--heading); letter-spacing: -.03em; }
    i { font-style: normal; }
    .wa { color: var(--logo-red); }
    .ka { color: var(--logo-yellow); }
    b { color: var(--primary-ink); font-weight: 800; }
    @media (max-width: 380px) { .word { display: none; } }`,
})
export class Logo {}
