import { Component } from '@angular/core';
import { Key, TranslatePipe } from '../core/i18n/i18n.service';
import { Icon, IconName } from '../shared/icon';

interface Source { name: string; url: string; text: Key }
interface PrivacyItem { icon: IconName; title: Key; text: Key }

/** Sources et licences. Les cartes et la voix française sont gratuites à condition de citer leurs auteurs : ne pas vider cette page. */
@Component({
  selector: 'app-legal',
  imports: [TranslatePipe, Icon],
  template: `
    <div class="page narrow">
      <div class="page-head"><div><h1>{{ 'legal.title' | t }}</h1><p>{{ 'legal.text' | t }}</p></div></div>
      <section class="card" id="confidentialite">
        <h2>{{ 'privacy.title' | t }}</h2>
        <p class="muted mt">{{ 'privacy.intro' | t }}</p>
        <ul class="list mt">
          @for (item of privacy; track item.title) {
            <li><app-icon [name]="item.icon" [size]="20" /><div class="grow"><strong>{{ item.title | t }}</strong><p class="muted small-text">{{ item.text | t }}</p></div></li>
          }
        </ul>
      </section>
      <section class="card mt">
        <h2>{{ 'legal.sources' | t }}</h2>
        <ul class="list mt">
          @for (source of sources; track source.name) {
            <li><div class="grow"><a [href]="source.url" target="_blank" rel="noopener"><strong>{{ source.name }}</strong></a><p class="muted small-text">{{ source.text | t }}</p></div></li>
          }
        </ul>
      </section>
      <section class="card mt"><h2>{{ 'legal.use' | t }}</h2><p class="muted mt">{{ 'help.notice' | t }}</p></section>
    </div>`,
  styles: `a { color: var(--primary-ink); text-underline-offset: 3px; } li p { margin-top: 4px; } li app-icon { color: var(--primary-ink); flex: none; margin-top: 2px; }`,
})
export class LegalPage {
  /** Engagements de confidentialité : chacun correspond à une mesure réelle du serveur (BCrypt, empreintes SHA-256, HTTPS…). */
  protected readonly privacy: PrivacyItem[] = [
    { icon: 'lock', title: 'privacy.transitTitle', text: 'privacy.transit' },
    { icon: 'key', title: 'privacy.passwordTitle', text: 'privacy.password' },
    { icon: 'shield-check', title: 'privacy.sessionsTitle', text: 'privacy.sessions' },
    { icon: 'shield', title: 'privacy.attacksTitle', text: 'privacy.attacks' },
    { icon: 'pin', title: 'privacy.locationTitle', text: 'privacy.location' },
    { icon: 'trash', title: 'privacy.controlTitle', text: 'privacy.control' },
    { icon: 'users', title: 'privacy.accessTitle', text: 'privacy.access' },
  ];

  protected readonly sources: Source[] = [
    { name: '© OpenStreetMap', url: 'https://www.openstreetmap.org/copyright', text: 'legal.osm' },
    { name: '© OpenMapTiles', url: 'https://openmaptiles.org/', text: 'legal.tiles' },
    { name: 'OpenFreeMap', url: 'https://openfreemap.org/', text: 'legal.hosting' },
    { name: 'Overture Maps Foundation', url: 'https://docs.overturemaps.org/attribution/', text: 'legal.overture' },
    { name: 'Valhalla', url: 'https://github.com/valhalla/valhalla', text: 'legal.routing' },
    { name: 'SIWIS', url: 'https://creativecommons.org/licenses/by/4.0/', text: 'legal.voice' },
  ];
}
