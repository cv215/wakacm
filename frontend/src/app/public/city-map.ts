import { Component, input } from '@angular/core';

/** Fleuve et pâtés de maisons : dessin illustratif inspiré de Douala, calculé une seule fois. */
const river = Array.from({ length: 48 }, (_, i) => {
  const x = -60 + i * 16;
  return [x, 300 - 0.62 * x + 28 * Math.sin(x / 85)] as const;
});
const RIVER = 'M' + river.map(([x, y]) => `${x} ${y.toFixed(1)}`).join('L');

/** Tirage pseudo-aléatoire stable : la carte est identique à chaque affichage. */
const noise = (n: number): number => {
  const value = Math.sin(n * 127.1) * 43758.5453;
  return value - Math.floor(value);
};

const BLOCKS = ['', '', ''];
for (let row = 0; row < 24; row++) {
  for (let col = 0; col < 28; col++) {
    const n = row * 28 + col;
    const x = col * 25 - 15 + noise(n) * 8;
    const y = row * 21 - 15 + noise(n + 0.3) * 7;
    if (noise(n + 0.7) < 0.12 || river.some(([rx, ry]) => Math.hypot(rx - x, ry - y) < 46)) continue;
    const angle = -0.42 + (noise(n + 0.5) - 0.5) * 0.35;
    const w = 6 + noise(n + 0.1) * 4;
    const h = 5 + noise(n + 0.2) * 3;
    const corners = [[-w, -h], [w, -h], [w, h], [-w, h]].map(([a, b]) =>
      `${(x + a * Math.cos(angle) - b * Math.sin(angle)).toFixed(1)} ${(y + a * Math.sin(angle) + b * Math.cos(angle)).toFixed(1)}`);
    BLOCKS[n % 3] += `M${corners.join('L')}z`;
  }
}

@Component({
  selector: 'app-city-map',
  template: `
    <svg viewBox="0 0 640 460" preserveAspectRatio="xMidYMid slice" fill="none" aria-hidden="true">
      <path class="park" d="M20 60l70-24 34 44-28 46-62-6zM470 262l66-22 40 48-34 52-70-20zM560 40l70-18 24 60-70 18z" />
      @for (d of blocks; track $index) { <path [attr.class]="'block b' + $index" [attr.d]="d" /> }
      <path class="road" d="M60-10l40 120 90 60M190-10l-30 130-170 60M520-10l-40 140 60 150 10 190M650 150l-170-20M650 300l-110-20-150 40-120 150M120 470l60-130 90-70M400 470l-10-150-60-90M240 470l40-130" />
      <path class="road main" d="M-10 130l110-20 90 8 104-83M366 117l34 33 80-20 170-60M400 150l-100 100-120 90-190 60M400 150l50 120 90 10 110 50M300 250l90 70 60 150" />
      <path class="bank" [attr.d]="river" /><path class="water" [attr.d]="river" /><path class="deep" [attr.d]="river" />
      <path class="bridge" d="M294 35l72 82" />
      @if (detailed()) {
        <path class="route" d="M300 250l100-100" />
        <g class="names"><text x="150" y="152">BONABÉRI</text><text x="432" y="118">DEÏDO</text><text x="328" y="270">AKWA</text><text x="490" y="214">BASSA</text><text x="92" y="262" class="wouri" transform="rotate(-25 92 262)">WOURI</text></g>
        @for (pin of pins; track $index) {
          <g [attr.transform]="'translate(' + pin + ')'"><circle class="pin" r="20" /><g transform="translate(-10 -10) scale(.83)"><path class="glyph" d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0" /><circle class="glyph" cx="12" cy="10" r="3" /></g></g>
        }
        <g class="here" transform="translate(400 150)"><circle class="halo" r="29" /><circle class="disc" r="21" /><g transform="translate(-11 -11) scale(.92)"><path class="glyph" d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0" /><circle class="glyph" cx="12" cy="10" r="3" /></g></g>
      }
    </svg>`,
  styles: `
    :host { display: block; background: #141d18; }
    svg { display: block; width: 100%; height: 100%; }
    .park { fill: #20362a; stroke: #2f4a39; }
    .block { stroke: #34423a; stroke-width: .8; }
    .b0 { fill: #1d2822; } .b1 { fill: #222f28; } .b2 { fill: #1f3027; }
    .road { stroke: #38443c; stroke-width: 2.4; }
    .road.main { stroke: #4b584c; stroke-width: 3.6; }
    .bank { stroke: #55706c; stroke-width: 66; }
    .water { stroke: #22393f; stroke-width: 63; }
    .deep { stroke: #294650; stroke-width: 34; }
    .bridge { stroke: #8d9a8b; stroke-width: 4; }
    .route { stroke: #d3fb62; stroke-width: 3; stroke-dasharray: 7 6; }
    text { fill: #a3b0a3; font: 700 9px 'DM Sans Variable', sans-serif; letter-spacing: .2em; }
    .wouri { fill: #8fb0b4; }
    .pin { fill: #1d2d23; stroke: #a9c08c; stroke-width: 1.2; }
    .glyph { stroke: #e6f7bd; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
    .halo { fill: #d3fb62; opacity: .3; }
    .disc { fill: #d3fb62; stroke: #effcc4; stroke-width: 2; }
    .here .glyph { stroke: #101814; }`,
})
export class CityMap {
  /** Quartiers, repères et trajet ; sans eux, la carte sert de simple fond. */
  readonly detailed = input(false);
  protected readonly river = RIVER;
  protected readonly blocks = BLOCKS;
  protected readonly pins = ['200 112', '300 250', '560 250'];
}
