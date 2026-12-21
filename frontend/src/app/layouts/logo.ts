import { Component } from '@angular/core';

/** Logo MyWakaCM : l'emblème (W traversé d'une route, drapeau du Cameroun, épingle) et le nom « My » vert, « Waka » rouge, « CM » jaune. */
@Component({
  selector: 'app-logo',
  template: `<img class="mark" src="favicon.svg" alt="" width="40" height="40" /><span class="word"><i class="my">My</i><i class="waka">Waka</i><i class="cm">CM</i></span>`,
  styles: `
    :host { display: inline-flex; align-items: center; gap: 8px; color: var(--text); }
    .mark { width: 40px; height: 40px; flex: none; box-sizing: border-box; padding: 3px; border-radius: 50%; background: #fff; box-shadow: 0 2px 8px rgb(0 0 0 / .18); }
    .word { font: 800 22px/1 var(--heading); letter-spacing: -.02em; white-space: nowrap; }
    i { font-style: normal; }
    .my { color: var(--logo-green); }
    .cm { color: var(--logo-yellow); }
    .waka { color: var(--logo-red); }
    @media (max-width: 380px) { :host { gap: 6px; } .mark { width: 34px; height: 34px; } .word { font-size: 18px; } }`,
})
export class Logo {}
