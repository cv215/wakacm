import { Component, DestroyRef, ElementRef, afterNextRender, computed, effect, inject, input, output, signal, untracked, viewChild } from '@angular/core';
import * as maplibregl from 'maplibre-gl';
import { I18n, TranslatePipe } from '../core/i18n/i18n.service';
import { AlertInfo, Endpoint, LatLon, Place, RouteInfo, RouteLandmark } from '../core/models';
import { shortName } from '../core/place-names';
import { ThemeService } from '../core/theme.service';
import { Icon, MODE_ICONS, iconElement } from '../shared/icon';
import { clusterByPixels } from './cluster';
import { CAMEROON, Coord, decodeShape, distance, toCoord } from './geo';
import { refineStyle } from './map-style';
import { PROTOCOL, STYLE_URL, TILE_HOST, fetchResource, mapProtocol } from './offline-tiles';

maplibregl.addProtocol(PROTOCOL, mapProtocol);

export interface MapPoint extends LatLon { name?: string }
export interface UserPosition extends LatLon { heading: number }

/** Couleur des grands lieux selon leur famille, en thème clair puis sombre. */
const PLACE_COLORS: Record<string, [string, string]> = {
  CROSSROADS: ['#00664f', '#8fd6a3'], HOSPITAL: ['#c0293f', '#f0909d'], PHARMACY: ['#c0293f', '#f0909d'], FUEL: ['#b0590a', '#f0b27a'],
  MARKET: ['#8a3fa0', '#d3a3e2'], SUPERMARKET: ['#8a3fa0', '#d3a3e2'], SHOP: ['#8a3fa0', '#d3a3e2'],
  CHIEFDOM: ['#7a5a12', '#e0c27a'], TRANSPORT: ['#1f5fa8', '#93bdeb'], ADMINISTRATION: ['#46566b', '#b4c2d4'],
};
const OTHER_PLACE: [string, string] = ['#55605a', '#b5c0b8'];
/** Au-delà de ce zoom, le fond de carte écrit lui-même les commerces et services ; les carrefours, jamais. */
const TILE_NAMES_ZOOM = 16;
/** Durée du suivi de la position, pour la carte comme pour la flèche (ms). */
const FOLLOW_MS = 900;

/** Les points sont regroupés tant que la carte n'est pas assez rapprochée pour les distinguer. */
const CLUSTER_UNTIL_ZOOM = 16;
const CLUSTER_CELL_PX = 56;
/** Plafond de marqueurs affichés en même temps, quel que soit le nombre de lieux reçus. */
const MAX_POINT_MARKERS = 120;

const SEVERE = new Set(['ACCIDENT', 'ROAD_BLOCKED', 'ROAD_IMPASSABLE']);

@Component({
  selector: 'app-map',
  imports: [Icon, TranslatePipe],
  template: `
    <div #container class="map" role="application" [attr.aria-label]="'map.title' | t"></div>
    @if (failed()) {
      <p class="unavailable notice warn"><app-icon name="offline" />{{ 'map.unavailable' | t }}</p>
    }
    <div class="controls">
      @if (allow3d()) {
        <button type="button" class="ctl single" [class.on]="view3d()" [attr.aria-pressed]="view3d()" (click)="toggle3d()"
                [attr.aria-label]="'map.view3d' | t" [title]="'map.view3d' | t">3D</button>
      }
      <div class="pair">
        <button type="button" class="ctl" (click)="map?.zoomIn()" [attr.aria-label]="'map.zoomIn' | t"><app-icon name="plus" [size]="18" /></button>
        <button type="button" class="ctl" (click)="map?.zoomOut()" [attr.aria-label]="'map.zoomOut' | t"><app-icon name="minus" [size]="18" /></button>
      </div>
      @if (user() && !following()) {
        <button type="button" class="ctl single on" (click)="following.set(true)" [attr.aria-label]="'map.recenter' | t"><app-icon name="locate" [size]="18" /></button>
      } @else if (!user()) {
        <button type="button" class="ctl single" (click)="frame()" [attr.aria-label]="'map.fit' | t"><app-icon name="expand" [size]="18" /></button>
      }
    </div>`,
  styles: `
    :host { display: block; position: relative; min-height: 260px; background: var(--input); }
    .map { position: absolute; inset: 0; }
    .controls { position: absolute; right: 16px; bottom: 40px; display: grid; gap: 8px; }
    .map { transition: filter .3s; }
    /* Boutons de la carte : verre dépoli, coins arrondis, léger soulèvement au survol et rebond à l'appui. */
    .pair { display: grid; border-radius: 14px; overflow: hidden; border: 1px solid color-mix(in srgb, var(--border) 80%, transparent); box-shadow: 0 8px 24px -10px rgb(0 40 30 / .35); backdrop-filter: blur(10px); }
    .ctl { display: grid; place-items: center; width: 44px; height: 44px; border: 0; background: color-mix(in srgb, var(--card) 86%, transparent); color: var(--text); cursor: pointer; font-weight: 750; font-size: 14px; transition: background-color .15s, color .15s, transform .12s, box-shadow .15s; }
    .ctl + .ctl { border-top: 1px solid var(--border); }
    .ctl:hover { background: var(--primary-soft); color: var(--primary-ink); }
    .ctl:active { transform: scale(.92); }
    .single { border: 1px solid color-mix(in srgb, var(--border) 80%, transparent); border-radius: 14px; box-shadow: 0 8px 24px -10px rgb(0 40 30 / .35); backdrop-filter: blur(10px); }
    .single:hover { transform: translateY(-1px); }
    .single.on { background: linear-gradient(135deg, #00a37c, #007a5e); color: #fff; box-shadow: 0 8px 22px -8px rgb(0 122 94 / .6); }
    .unavailable { position: absolute; left: 16px; right: 76px; top: 64px; }
    /* Au doigt, on zoome en pinçant : la place revient à la carte. */
    @media (max-width: 640px) and (pointer: coarse) { .pair { display: none; } .controls { right: 12px; bottom: 34px; } }`,
})
export class MapView {
  readonly routes = input<RouteInfo[]>([]);
  readonly selectedId = input<number | null>(null);
  readonly origin = input<Endpoint | null>(null);
  readonly destination = input<Endpoint | null>(null);
  readonly alerts = input<AlertInfo[]>([]);
  readonly landmarks = input<RouteLandmark[]>([]);
  readonly places = input<Place[]>([]);
  readonly user = input<UserPosition | null>(null);
  readonly center = input<LatLon | null>(null);
  /** Zoom quand un seul point est affiché. */
  readonly pointZoom = input(14.5);
  /** Lieu à montrer de près ; null rend la vue d'ensemble. */
  readonly focus = input<(LatLon & { name: string }) | null>(null);
  /** Point touché, marqué sans déplacer la carte. */
  readonly pin = input<LatLon | null>(null);
  readonly allow3d = input(false);
  readonly guidance = input(false);
  /** Grands lieux publics écrits sur la carte, du plus important au moins important. */
  readonly publicPlaces = input<Place[]>([]);
  /** Point touché, avec le nom du lieu s'il y en a un sous le doigt. */
  readonly mapClick = output<MapPoint>();
  readonly placeClick = output<Place>();
  readonly moved = output<maplibregl.LngLatBounds>();
  /** Déplacement fait par l'utilisateur (glisser, pincer, molette), pas par un cadrage automatique. */
  readonly explored = output<maplibregl.LngLatBounds>();
  /** Faux : la carte ne se recadre pas quand les lieux changent (recherche lancée depuis la zone que l'on regarde). */
  readonly autoFrame = input(true);

  protected map?: maplibregl.Map;
  protected readonly failed = signal(false);
  protected readonly view3d = signal(false);
  protected readonly following = signal(true);

  private readonly container = viewChild.required<ElementRef<HTMLElement>>('container');
  private readonly i18n = inject(I18n);
  private readonly theme = inject(ThemeService).theme;
  private readonly ready = signal(0);
  private readonly lines = computed(() => this.routes().map((route) => ({ route, coords: decodeShape(route.shape) })));
  private markers: maplibregl.Marker[] = [];
  /** Repères, alertes et lieux, redessinés à chaque déplacement de la carte. */
  private pointMarkers: maplibregl.Marker[] = [];
  private pointLayout = '';
  private focused = false;
  private lastOrigin = '';
  private lastDestination = '';
  private userMarker?: maplibregl.Marker;
  /** Position et cap affichés par la flèche, qui glisse d'une position GPS à la suivante. */
  private shownUser?: { lon: number; lat: number; heading: number };
  private userAnimation = 0;
  /** Thème et langue du fond affiché. */
  private loadedStyle?: string;
  private readonly resizer = new ResizeObserver(() => this.map?.resize());

  constructor() {
    afterNextRender(() => this.create());
    inject(DestroyRef).onDestroy(() => {
      cancelAnimationFrame(this.userAnimation);
      this.resizer.disconnect();
      this.map?.remove();
    });

    effect(() => {
      const [theme, lang] = [this.theme(), this.i18n.lang()];
      if (this.map && this.loadedStyle !== theme + lang) untracked(() => void this.applyStyle());
    });
    effect(() => {
      if (!this.ready()) return;
      this.drawRoutes();
      this.drawMarkers();
    });
    effect(() => {
      if (this.ready()) this.drawPublicPlaces();
    });
    effect(() => {
      this.routes();
      this.places();
      this.center();
      if (this.ready()) untracked(() => !this.user() && this.autoFrame() && this.frame());
    });
    effect(() => {
      const focus = this.focus();
      if (!this.ready()) return;
      untracked(() => {
        if (focus) this.map!.easeTo({ center: toCoord(focus), zoom: Math.max(this.map!.getZoom(), 15), duration: 800 });
        else if (this.focused && !this.user()) this.frame();
        this.focused = !!focus;
      });
    });
    effect(() => {
      const user = this.user();
      if (!this.ready()) return;
      this.drawUser(user);
      if (user && this.following()) this.follow(user);
    });
  }

  toggle3d(): void {
    this.view3d.update((on) => !on);
    this.setBuildings();
    this.map?.easeTo({ pitch: this.view3d() ? 55 : 0, duration: 900, easing: easeInOut });
  }

  /** Cadre la carte sur l'itinéraire, les lieux trouvés, ou le point central demandé. */
  frame(): void {
    const points: Coord[] = [...this.lines().flatMap((line) => line.coords), ...this.places().map(toCoord)];
    for (const end of [this.origin(), this.destination()]) if (end) points.push(toCoord(end.point));
    const center = this.center();
    if (points.length > 1) {
      const bounds = points.reduce((b, p) => b.extend(p), new maplibregl.LngLatBounds(points[0], points[0]));
      this.map?.fitBounds(bounds, { padding: { top: 76, bottom: 64, left: 56, right: 90 }, maxZoom: 16, duration: 900, easing: easeInOut });
    } else if (points.length === 1 || center) {
      this.map?.easeTo({ center: points[0] ?? toCoord(center!), zoom: this.pointZoom(), duration: 800, easing: easeInOut });
    }
  }

  private create(): void {
    const { west, south, east, north } = CAMEROON;
    const start = this.center();
    try {
      this.map = new maplibregl.Map({
        container: this.container().nativeElement,
        style: { version: 8, sources: {}, layers: [] },
        center: start ? toCoord(start) : [11.5167, 3.8667],
        zoom: 11.5,
        maxBounds: [[west - 3, south - 2], [east + 3, north + 2]],
        // La licence des données (ODbL) impose un crédit : il est affiché dans les mentions légales (legal.page.ts).
        attributionControl: false,
        // Fluidité : rendu plafonné à 2 pixels par point (les écrans 3x calculent 2,25 fois moins), fondu court des
        // nouvelles tuiles, pas de copies du monde ni de rechargement de tuiles déjà vues.
        pixelRatio: Math.min(window.devicePixelRatio || 1, 2),
        fadeDuration: 180,
        renderWorldCopies: false,
        refreshExpiredTiles: false,
        maxTileCacheZoomLevels: 6,
        transformRequest: (url) => ({ url: url.startsWith(TILE_HOST) ? url.replace(TILE_HOST, `${PROTOCOL}://`) : url }),
      });
    } catch (error) {
      console.error('WebGL indisponible', error);
      this.failed.set(true);
      return;
    }
    const map = this.map;
    this.resizer.observe(this.container().nativeElement);
    // Quelques lieux n'ont pas de pictogramme dans la planche du fournisseur : seul leur nom s'affiche.
    // Glisser avec une inertie douce, molette plus progressive.
    map.dragPan.enable({ linearity: 0.22, easing: easeOut, deceleration: 2600, maxSpeed: 1600 });
    map.scrollZoom.setWheelZoomRate(1 / 380);
    map.on('styleimagemissing', ({ id }) => map.addImage(id, { width: 1, height: 1, data: new Uint8Array(4) }));
    map.on('click', (event) => this.click(event));
    let byUser = false;
    map.on('movestart', (event) => (byUser = !!event.originalEvent));
    map.on('moveend', () => {
      this.drawPoints();
      this.moved.emit(map.getBounds());
      if (byUser) this.explored.emit(map.getBounds());
      byUser = false;
    });
    map.on('dragstart', () => this.following.set(false));
    void this.applyStyle();
  }

  private async applyStyle(): Promise<void> {
    const [theme, lang] = [this.theme(), this.i18n.lang()];
    this.loadedStyle = theme + lang;
    let style: maplibregl.StyleSpecification = { version: 8, sources: {}, layers: [{ id: 'background', type: 'background', paint: { 'background-color': theme === 'dark' ? '#111a16' : '#f4f3ec' } }] };
    try {
      style = refineStyle(JSON.parse(new TextDecoder().decode(await fetchResource(STYLE_URL))) as maplibregl.StyleSpecification, theme, lang);
      this.failed.set(false);
    } catch {
      this.failed.set(true);
    }
    if (this.loadedStyle !== theme + lang || !this.map) return;
    this.map.once('styledata', () => {
      // Ciel et brume à l'horizon, visibles quand la carte est inclinée (vue 3D).
      this.map?.setSky(theme === 'dark'
        ? { 'sky-color': '#0d1d2a', 'horizon-color': '#1b3a3a', 'fog-color': '#111a16', 'sky-horizon-blend': 0.6, 'horizon-fog-blend': 0.7, 'fog-ground-blend': 0.5 }
        : { 'sky-color': '#9fd6f0', 'horizon-color': '#e6f2ea', 'fog-color': '#f4f3ec', 'sky-horizon-blend': 0.6, 'horizon-fog-blend': 0.7, 'fog-ground-blend': 0.5 });
      this.setBuildings();
      this.ready.update((n) => n + 1);
    });
    this.map.setStyle(style, { diff: false });
  }

  private drawRoutes(): void {
    const map = this.map!;
    const css = getComputedStyle(document.documentElement);
    this.theme();
    const features = this.lines().map(({ route, coords }) => ({
      type: 'Feature' as const, properties: { id: route.id, selected: route.id === this.selectedId() },
      geometry: { type: 'LineString' as const, coordinates: coords },
    }));
    const data = { type: 'FeatureCollection' as const, features };
    const source = map.getSource('routes') as maplibregl.GeoJSONSource | undefined;
    if (source) {
      source.setData(data);
      return;
    }
    map.addSource('routes', { type: 'geojson', data, lineMetrics: true });
    // Le tracé passe sous les numéros de route et les quartiers ; son liseré le détache de toutes les voies.
    const color = (name: string) => css.getPropertyValue(name).trim();
    const width = (low: number, high: number) => ['interpolate', ['linear'], ['zoom'], 10, low, 17, high] as maplibregl.ExpressionSpecification;
    const below = map.getLayer('highway-shield-non-us') ? 'highway-shield-non-us' : undefined;
    const line = (id: string, selected: boolean, lineWidth: maplibregl.ExpressionSpecification, paint: maplibregl.LineLayerSpecification['paint']) => map.addLayer({
      id, type: 'line', source: 'routes', filter: selected ? ['get', 'selected'] : ['!', ['get', 'selected']],
      layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-width': lineWidth, ...paint },
    }, below);
    // Tracé choisi : halo lumineux, liseré, puis un dégradé du départ (vert vif) à l'arrivée (vert profond).
    const [start, end] = ROUTE_GRADIENT[this.theme() === 'dark' ? 1 : 0];
    line('route-alt-casing', false, width(5, 11), { 'line-color': color('--map-casing') });
    line('route-alt', false, width(3, 7), { 'line-color': color('--map-alt'), 'line-opacity': 0.9 });
    line('route-glow', true, width(14, 30), { 'line-color': start, 'line-blur': 8, 'line-opacity': 0.35 });
    line('route-casing', true, width(8, 16), { 'line-color': color('--map-casing') });
    line('route-main', true, width(5, 11), { 'line-gradient': ['interpolate', ['linear'], ['line-progress'], 0, start, 1, end] });
  }

  private drawPublicPlaces(): void {
    const map = this.map!;
    const dark = this.theme() === 'dark' ? 1 : 0;
    const features = this.publicPlaces().map((place, rank) => ({
      type: 'Feature' as const, geometry: { type: 'Point' as const, coordinates: toCoord(place) },
      properties: { name: place.name, type: place.type, rank, color: (PLACE_COLORS[place.type] ?? OTHER_PLACE)[dark] },
    }));
    const data = { type: 'FeatureCollection' as const, features };
    const source = map.getSource('public-places') as maplibregl.GeoJSONSource | undefined;
    if (source) {
      source.setData(data);
      return;
    }
    map.addSource('public-places', { type: 'geojson', data });
    const layer = (id: string, filter: maplibregl.FilterSpecification, maxzoom: number) => map.addLayer({
      id, type: 'symbol', source: 'public-places', filter, maxzoom,
      layout: {
        'text-field': ['concat', '●\n', ['get', 'name']], 'text-font': ['Noto Sans Bold'], 'text-size': 11.5, 'text-max-width': 9,
        'text-line-height': 1.1, 'symbol-sort-key': ['get', 'rank'], 'text-padding': 6,
      },
      paint: { 'text-color': ['get', 'color'], 'text-halo-color': dark ? '#151d19' : '#ffffff', 'text-halo-width': 1.5 },
    });
    layer('public-crossroads', ['==', ['get', 'type'], 'CROSSROADS'], 24);
    layer('public-others', ['!=', ['get', 'type'], 'CROSSROADS'], TILE_NAMES_ZOOM);
  }

  private click({ point, lngLat, originalEvent }: maplibregl.MapMouseEvent): void {
    if ((originalEvent.target as Element).closest?.('.maplibregl-marker')) return;
    const map = this.map!;
    const layers = map.getStyle().layers.filter(({ id }) => /^(public-|poi)/.test(id)).map(({ id }) => id);
    const reach = 14; // Un doigt couvre bien plus qu'un pixel.
    const found = map.queryRenderedFeatures([[point.x - reach, point.y - reach], [point.x + reach, point.y + reach]], { layers })
      .find(({ geometry, properties }) => geometry.type === 'Point' && properties['name']);
    const [lon, lat] = found ? (found.geometry as GeoJSON.Point).coordinates : [lngLat.lng, lngLat.lat];
    this.mapClick.emit({ lat, lon, name: found?.properties['name'] as string | undefined });
  }

  private drawMarkers(): void {
    this.i18n.lang();
    this.markers.forEach((marker) => marker.remove());
    this.markers = [];
    const origin = this.origin();
    const destination = this.destination();
    // Un repère qui vient d'être choisi apparaît en douceur ; redessiné au même endroit, il reste immobile.
    const fresh = (end: Endpoint | null, last: string) => !!end && `${end.point.lat},${end.point.lon}` !== last;
    if (origin && !this.guidance()) this.add(labelled('wk-origin', shortName(origin.label), fresh(origin, this.lastOrigin)), toCoord(origin.point));
    if (destination) this.add(labelled('wk-dest', shortName(destination.label), fresh(destination, this.lastDestination)), toCoord(destination.point), 'bottom');
    this.lastOrigin = origin ? `${origin.point.lat},${origin.point.lon}` : '';
    this.lastDestination = destination ? `${destination.point.lat},${destination.point.lon}` : '';
    const selected = this.lines().find((line) => line.route.id === this.selectedId());
    if (selected && !this.guidance()) {
      const badge = element('div', 'wk-time');
      badge.append(iconElement(MODE_ICONS[selected.route.mode], 16), this.i18n.duration(selected.route.durationS));
      this.add(badge, selected.coords[Math.floor(selected.coords.length * 0.55)], 'left');
    }
    const focus = this.focus();
    if (focus && focus.name !== shortName(destination?.label ?? '') && focus.name !== shortName(origin?.label ?? '')) this.add(labelled('wk-stop', focus.name), toCoord(focus));
    const pin = this.pin();
    if (pin) this.add(element('div', 'wk-stop'), toCoord(pin));
    this.drawPoints(true);
  }

  /**
   * Repères, alertes et lieux trouvés : seuls ceux de la zone visible sont dessinés, et les points serrés
   * sont regroupés en une pastille chiffrée qu'un appui agrandit. La carte reste fluide même avec des centaines de lieux.
   */
  private drawPoints(changed = false): void {
    const map = this.map;
    if (!map) return;
    const points: { at: Coord; show: (at: Coord) => void }[] = [];
    for (const landmark of this.landmarks()) points.push({ at: toCoord(landmark), show: (at) => this.popup(element('div', 'wk-landmark'), landmark.name, at, this.pointMarkers) });
    for (const alert of this.alerts()) {
      points.push({ at: toCoord(alert), show: (at) => {
        const node = element('button', `wk-alert${SEVERE.has(alert.type) ? ' severe' : ''}`);
        const text = this.i18n.code('reportType', alert.type);
        node.append(iconElement('warning', 17));
        node.setAttribute('aria-label', text);
        this.popup(node, `${text} · ${this.i18n.t('alert.verified')} ${this.i18n.dateTime(alert.validatedAt)}`, at, this.pointMarkers);
      } });
    }
    for (const place of this.places()) {
      points.push({ at: toCoord(place), show: (at) => {
        const node = element('button', 'wk-place');
        node.setAttribute('aria-label', place.name);
        node.addEventListener('click', (event) => {
          event.stopPropagation();
          this.placeClick.emit(place);
        });
        this.add(node, at, 'center', this.pointMarkers);
      } });
    }
    const bounds = map.getBounds();
    const [dLon, dLat] = [(bounds.getEast() - bounds.getWest()) * 0.15, (bounds.getNorth() - bounds.getSouth()) * 0.15];
    const visible = points.filter(({ at: [lon, lat] }) => lon >= bounds.getWest() - dLon && lon <= bounds.getEast() + dLon && lat >= bounds.getSouth() - dLat && lat <= bounds.getNorth() + dLat);
    const groups = map.getZoom() >= CLUSTER_UNTIL_ZOOM && visible.length <= MAX_POINT_MARKERS
      ? visible.map((point) => [point])
      : clusterByPixels(visible, ({ at }) => map.project(at), CLUSTER_CELL_PX, MAX_POINT_MARKERS);
    // Même regroupement qu'avant le déplacement : on garde les marqueurs (et une bulle ouverte) tels quels.
    const layout = groups.map((group) => group.map((point) => points.indexOf(point)).join(',')).join('|');
    if (!changed && layout === this.pointLayout) return;
    this.pointLayout = layout;
    this.pointMarkers.forEach((marker) => marker.remove());
    this.pointMarkers = [];
    for (const group of groups) {
      if (group.length === 1) {
        group[0].show(group[0].at);
        continue;
      }
      const center: Coord = [group.reduce((sum, { at }) => sum + at[0], 0) / group.length, group.reduce((sum, { at }) => sum + at[1], 0) / group.length];
      const node = element('button', `wk-cluster${group.length >= 10 ? ' big' : ''}`);
      node.textContent = group.length > 99 ? '99+' : String(group.length);
      node.setAttribute('aria-label', this.i18n.t('map.cluster', { count: group.length }));
      node.addEventListener('click', (event) => {
        event.stopPropagation();
        map.easeTo({ center, zoom: Math.min(map.getZoom() + 2, 18), duration: 500 });
      });
      this.add(node, center, 'center', this.pointMarkers);
    }
  }

  private drawUser(user: UserPosition | null): void {
    cancelAnimationFrame(this.userAnimation);
    if (!user) {
      this.userMarker?.remove();
      this.userMarker = undefined;
      this.shownUser = undefined;
      return;
    }
    const to = { lon: user.lon, lat: user.lat, heading: user.heading };
    if (!this.userMarker) {
      const node = element('div', 'wk-user');
      node.innerHTML = '<svg width="42" height="42" viewBox="0 0 42 42" aria-hidden="true"><path d="M21 4 34 36l-13-7-13 7z" fill="#00664f" stroke="#fff" stroke-width="3" stroke-linejoin="round"/></svg>';
      this.userMarker = new maplibregl.Marker({ element: node, rotationAlignment: 'map', pitchAlignment: 'map' }).setLngLat([to.lon, to.lat]).addTo(this.map!);
    }
    const from = this.shownUser ?? to;
    // Un saut de plus de 300 m (GPS retrouvé, onglet rouvert) s'affiche directement : le glissement serait faux.
    if (from === to || document.hidden || distance([from.lon, from.lat], [to.lon, to.lat]) > 300) {
      this.place(to);
      return;
    }
    // La flèche glisse au même rythme que la carte (follow) : pas de saut entre deux positions GPS.
    const turn = ((to.heading - from.heading + 540) % 360) - 180;
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / FOLLOW_MS);
      this.place({ lon: from.lon + (to.lon - from.lon) * t, lat: from.lat + (to.lat - from.lat) * t, heading: from.heading + turn * t });
      if (t < 1) this.userAnimation = requestAnimationFrame(step);
    };
    this.userAnimation = requestAnimationFrame(step);
  }

  private place(at: { lon: number; lat: number; heading: number }): void {
    this.shownUser = at;
    this.userMarker?.setLngLat([at.lon, at.lat]).setRotation(at.heading);
  }

  private follow(user: UserPosition): void {
    const height = this.container().nativeElement.clientHeight;
    this.map!.easeTo({ center: toCoord(user), bearing: user.heading, zoom: Math.max(this.map!.getZoom(), 16.5), pitch: this.view3d() ? 55 : 0, offset: [0, height * 0.18], duration: FOLLOW_MS, easing: (t) => t });
  }

  private setBuildings(): void {
    const map = this.map;
    if (!map?.getSource('openmaptiles')) return;
    if (!this.view3d()) {
      if (map.getLayer('buildings-3d')) map.removeLayer('buildings-3d');
    } else if (!map.getLayer('buildings-3d')) {
      map.addLayer({ id: 'buildings-3d', type: 'fill-extrusion', source: 'openmaptiles', 'source-layer': 'building', minzoom: 14, paint: { 'fill-extrusion-color': buildingColor(this.theme() === 'dark'), 'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 5], 'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0], 'fill-extrusion-opacity': 0.88 } }, map.getStyle().layers.find((layer) => layer.type === 'symbol')?.id);
    }
  }

  private add(node: HTMLElement, at: Coord, anchor: maplibregl.PositionAnchor = 'center', into = this.markers): maplibregl.Marker {
    const marker = new maplibregl.Marker({ element: node, anchor }).setLngLat(at).addTo(this.map!);
    into.push(marker);
    return marker;
  }

  private popup(node: HTMLElement, text: string, at: Coord, into = this.markers): void {
    this.add(node, at, 'center', into).setPopup(new maplibregl.Popup({ offset: 16 }).setText(text));
  }
}

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (node instanceof HTMLButtonElement) node.type = 'button';
  return node;
}

function labelled(shape: string, text: string, appear = false): HTMLElement {
  const wrapper = document.createElement('div');
  if (appear) wrapper.className = 'wk-appear';
  const label = element('span', 'wk-label');
  label.textContent = text;
  wrapper.append(element('div', shape), label);
  return wrapper;
}

/** Couleurs de début et de fin du tracé choisi : [clair, sombre]. */
const ROUTE_GRADIENT: [string, string][] = [['#00b386', '#00664f'], ['#6ff0c6', '#2fc496']];

/** Bâtiments en relief : plus hauts, un peu plus soutenus, pour lire les volumes. */
const buildingColor = (dark: boolean): maplibregl.ExpressionSpecification =>
  ['interpolate', ['linear'], ['coalesce', ['get', 'render_height'], 5], 0, dark ? '#26322c' : '#e8e4d8', 40, dark ? '#34463d' : '#d5cfbe'];

/** Départ franc, arrivée douce. */
const easeOut = (t: number): number => 1 - Math.pow(1 - t, 3);
const easeInOut = (t: number): number => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
