import { Component, computed, inject, input, output } from '@angular/core';
import { CodePipe, I18n, TranslatePipe } from '../core/i18n/i18n.service';
import { RouteInfo } from '../core/models';
import { shortName } from '../core/place-names';
import { Icon, IconName } from '../shared/icon';
import { RouteStop } from './route-places';

const ICONS: Record<string, IconName> = {
  NEIGHBORHOOD: 'building', CITY: 'building', VILLAGE: 'building', STREET: 'route', MARKET: 'landmark', FUEL: 'pin', TRANSPORT: 'pin',
};

/** Parcours d'un trajet : départ, lieux traversés dans l'ordre, arrivée. Toucher un lieu le montre sur la carte. */
@Component({
  selector: 'app-route-path',
  imports: [CodePipe, Icon, TranslatePipe],
  template: `
    <ol>
      <li><button type="button" (click)="picked.emit(ends().from)">
        <i class="end from"></i>
        <span class="grow"><strong>{{ ends().from.name }}</strong><small>{{ 'planner.origin' | t }}</small></span><span class="when num">{{ at(0) }}</span></button></li>
      @for (stop of stops() ?? []; track $index) {
        <li><button type="button" [class.on]="stop === active()" (click)="picked.emit(stop)" [attr.aria-label]="'planner.showOnMap' | t: { name: stop.name }">
          <i><app-icon [name]="icon(stop)" [size]="14" /></i>
          <span class="grow"><strong>{{ stop.name }}</strong><small>{{ stop.category | code: 'category' }}@if (road($index); as street) { · {{ street }} }</small></span>
          <span class="when num">{{ i18n.distance(stop.alongM) }}<small>{{ at(stop.afterS) }}</small></span></button></li>
      }
      @if (!stops()) { <li class="wait muted" role="status"><span>{{ 'planner.pathLoading' | t }}</span></li> }
      <li><button type="button" (click)="picked.emit(ends().to)">
        <i class="end to"></i>
        <span class="grow"><strong>{{ ends().to.name }}</strong><small>{{ 'planner.destination' | t }}</small></span><span class="when num">{{ i18n.distance(route().distanceM) }}<small>{{ at(route().durationS) }}</small></span></button></li>
    </ol>`,
  styles: `
    ol { list-style: none; padding: 6px 4px 2px; }
    li { position: relative; }
    /* Le fil du trajet relie chaque lieu au suivant. */
    li:not(:last-child)::after { content: ''; position: absolute; left: 20px; top: 50%; height: 100%; border-left: 3px solid var(--map-route); }
    button { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 54px; padding: 6px 8px; border: 0; border-radius: 10px; background: none; color: var(--text); text-align: left; cursor: pointer; }
    button:hover, button.on { background: var(--input); }
    i { position: relative; z-index: 1; display: grid; place-items: center; flex: none; width: 27px; height: 27px; border-radius: 50%; background: var(--card); color: var(--primary-ink); border: 2px solid var(--map-route); }
    .on i { background: var(--map-route); color: var(--card); }
    .end { background: var(--card); border: 7px solid var(--map-route); }
    .to { border-color: #d92f45; }
    strong, small { display: block; }
    strong { font-size: 15px; line-height: 1.3; overflow-wrap: anywhere; }
    small { color: var(--muted); font-size: 13px; line-height: 1.35; }
    .when { text-align: right; white-space: nowrap; font-size: 14px; font-weight: 650; }
    .when small { font-weight: 500; }
    .wait { min-height: 48px; display: flex; align-items: center; padding-left: 47px; font-size: 14px; }`,
})
export class RoutePath {
  protected readonly i18n = inject(I18n);
  readonly route = input.required<RouteInfo>();
  /** null pendant la recherche. */
  readonly stops = input.required<RouteStop[] | null>();
  readonly departure = input.required<number>();
  readonly active = input<{ name: string } | null>(null);
  readonly picked = output<{ name: string; lat: number; lon: number }>();

  protected readonly ends = computed(() => {
    const { origin, destination } = this.route();
    return { from: { name: shortName(origin.label), ...origin.point }, to: { name: shortName(destination.label), ...destination.point } };
  });

  protected icon(stop: RouteStop): IconName {
    return ICONS[stop.category] ?? 'landmark';
  }

  protected at(seconds: number): string {
    return this.i18n.time(new Date(this.departure() + seconds * 1000));
  }

  /** La rue n'est citée que lorsqu'elle change : la répéter à chaque lieu alourdirait la lecture. */
  protected road(index: number): string | undefined {
    const street = this.stops()?.[index].street;
    return street !== this.stops()?.[index - 1]?.street ? street : undefined;
  }
}
