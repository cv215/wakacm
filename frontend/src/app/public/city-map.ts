import { Component, input } from '@angular/core';
@Component({
  selector: 'app-city-map',
  template: `
  <div class="map">
  </div>`,
  styles: `
    .map{background-image: url('/icons/Sourire et navigation à Douala.png');
      background-size:cover;
      background-position:center;
      width:100%;
      height:100%;
      border-radius:24px;
      overflow:hidden;
      position:relative
    }
    :host { display: block; background: #141d18; }
    svg { display: block; width: 100%; height: 100%; }
    .block { stroke: #34423a; stroke-width: .8; }
    .b0 { fill: #1d2822; } .b1 { fill: #222f28; } .b2 { fill: #1f3027; }
    .road { stroke: #38443c; stroke-width: 2.4; }
    .road.main { stroke: #4b584c; stroke-width: 3.6; }
    .bank { stroke: #55706c; stroke-width: 66; }
    .deep { stroke: #294650; stroke-width: 34; }
    .bridge { stroke: #8d9a8b; stroke-width: 4; }
    .route { stroke: #3fd3a6; stroke-width: 3; stroke-dasharray: 7 6; }
    text { fill: #a3b0a3; font: 700 9px 'DM Sans Variable', sans-serif; letter-spacing: .2em; }
    .pin { fill: #1d2d23; stroke: #a9c08c; stroke-width: 1.2; }
    .glyph { stroke: #d6f5ea; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
    .halo { fill: #3fd3a6; opacity: .3; }
    .disc { fill: #3fd3a6; stroke: #dff7ef; stroke-width: 2; }
    .here .glyph { stroke: #101814; }`,
})
export class CityMap {
}
