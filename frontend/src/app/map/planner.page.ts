import { Component, DestroyRef, computed, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { Api, ApiError } from '../core/api';
import { FeatureService } from '../core/feature.service';
import { CodePipe, I18n, TranslatePipe } from '../core/i18n/i18n.service';
import { AlertInfo, LatLon, MODES, Place, RouteInfo } from '../core/models';
import { LocationService } from '../core/location.service';
import { LocationHelp } from './location-help';
import { NetworkService } from '../core/network.service';
import { fullName, shortName } from '../core/place-names';
import { storage } from '../core/storage';
import { TAXI, TAXI_SKIP, taxiLink } from '../core/taxi';
import { ToastService } from '../core/toast.service';
import { GuidancePanel, stepIcon } from '../navigation/guidance-panel';
import { NavigationService } from '../navigation/navigation.service';
import { PlannerStore, SavedRoutes } from '../routing/planner.store';
import { RoutePath } from '../routing/route-path';
import { RouteStop, placesAlong } from '../routing/route-places';
import { Icon, MODE_ICONS } from '../shared/icon';
import { Modal } from '../shared/modal';
import { AreaCache, Box, boxSpan, padBox } from './area-cache';
import { MapPoint, MapView } from './map-view';
import { OfflineMaps } from './offline-maps';
import { PlaceSearch } from './place-search';
import { distance, inCameroon, toCoord } from './geo';

/** En dessous de cet écart, un mouvement n'est que du bruit GPS. */
const MOVE_M = 25;
const NAME_REFRESH_M = 150;

interface MapBounds { getSouth(): number; getWest(): number; getNorth(): number; getEast(): number }

@Component({
  selector: 'app-planner',
  imports: [CodePipe, GuidancePanel, Icon, LocationHelp, MapView, Modal, PlaceSearch, RoutePath, TranslatePipe],
  templateUrl: './planner.page.html',
  styleUrl: './planner.page.scss',
  host: { '[class.guiding]': 'nav.active()', '[class.arrived]': "nav.state() === 'arrived'" },
})
export class PlannerPage {
  protected readonly store = inject(PlannerStore);
  protected readonly nav = inject(NavigationService);
  protected readonly i18n = inject(I18n);
  protected readonly features = inject(FeatureService);
  protected readonly network = inject(NetworkService);
  protected readonly location = inject(LocationService);
  protected readonly offline = inject(OfflineMaps);
  private readonly api = inject(Api);
  private readonly toasts = inject(ToastService);

  protected readonly modes = MODES;
  protected readonly modeIcons = MODE_ICONS;
  protected readonly stepIcon = stepIcon;
  protected readonly calculating = signal(false);
  /** Ce qui empêche le calcul, affiché jusqu'à la prochaine saisie. */
  protected readonly problem = signal('');
  /** Sur mobile, le formulaire se replie une fois le trajet trouvé. */
  protected readonly editing = signal(false);
  protected readonly center = signal<LatLon | null>(this.store.origin());
  private readonly nearby = signal<{ name: string; at: LatLon } | null>(null);
  private readonly originField = viewChild<PlaceSearch>('origin');
  private readonly destinationField = viewChild<PlaceSearch>('destination');
  private awaitingOrigin = !!this.store.destination() && !this.store.routes().length;
  private calculation = 0;
  protected readonly showSteps = signal(false);
  /** Fenêtre « en voiture ou taxi Ouimoon ? » avant un trajet en voiture. */
  protected readonly taxiOpen = signal(false);
  protected readonly taxi = TAXI;
  protected taxiDontAsk = false;
  /** Le parcours du trajet sélectionné est déplié. */
  protected readonly pathOpen = signal(false);
  /** Sans réseau, seuls les trajets déjà enregistrés peuvent être ouverts. */
  protected readonly savedRoutes = computed<SavedRoutes[]>(() => (this.network.online() || this.store.routes().length ? [] : this.store.saved()));
  protected readonly stops = signal<RouteStop[] | null>(null);
  protected readonly focus = signal<(LatLon & { name: string }) | null>(null);
  protected readonly now = signal(Date.now());
  private readonly areaAlerts = signal<AlertInfo[]>([]);
  private areaRequest = 0;
  /** Point touché sur la carte, en attente d'un choix : y aller ou en partir. */
  protected readonly picked = signal<Place | null>(null);
  protected readonly publicPlaces = signal<Place[]>([]);
  /** Zones déjà chargées : les grands lieux changent rarement, les alertes vite. */
  private readonly placesCache = new AreaCache<Place[]>(10 * 60_000);
  private readonly alertsCache = new AreaCache<AlertInfo[]>(60_000);
  private placesRequest = 0;

  protected readonly mapRoutes = computed(() => (this.nav.active() ? [this.nav.route()!] : this.store.routes()));
  protected readonly mapSelected = computed(() => this.nav.route()?.id ?? this.store.selectedId());
  protected readonly originPoint = computed(() => this.endpoint(this.store.origin()));
  protected readonly destinationPoint = computed(() => this.nav.route()?.destination ?? this.endpoint(this.store.destination()));
  protected readonly alerts = computed(() => {
    const route = this.nav.route() ?? this.store.selected();
    const all = [...(route?.alerts ?? []), ...this.areaAlerts()];
    return all.filter((alert, index) => all.findIndex((other) => other.id === alert.id) === index);
  });
  protected readonly landmarks = computed(() => (this.nav.active() ? this.nav.route()!.landmarks.filter((l) => l.category !== 'NEIGHBORHOOD') : (this.stops() ?? [])));
  protected readonly city = computed(() => {
    const label = this.destinationPoint()?.label ?? '';
    return label.includes(',') ? `${label.split(',').pop()!.trim()}, ${this.i18n.t('common.cameroon')}` : this.i18n.t('common.cameroon');
  });

  protected readonly locationError = computed(() => {
    const position = this.location.position();
    const error = this.location.error();
    if (error) return error;
    return position && !inCameroon(position) ? ('OUTSIDE_COVERAGE' as const) : null;
  });
  protected readonly locationText = computed(() => {
    const position = this.location.position();
    if (!position) return this.i18n.t('nav.waiting');
    const near = this.nearby();
    const accuracy = this.i18n.t('planner.accuracy', { distance: this.i18n.distance(Math.max(1, position.accuracy)) }).replace(/ /g, '\u00a0');
    return `${near ? this.i18n.t('planner.near', { name: near.name }) : this.i18n.t('planner.found')} · ${accuracy}`;
  });

  constructor() {
    // Un ancien départ saisi à la main ne revient pas à la visite suivante.
    if (!this.store.routes().length && !this.store.destination()) this.store.followDevice();
    // La position est suivie tant que le planificateur est ouvert ; le guidage a son propre suivi.
    effect(() => {
      const follow = this.store.followsDevice() && !this.nav.active();
      const guided = this.nav.active();
      untracked(() => {
        if (follow) this.location.start();
        else this.location.stop();
        // Le trajet a déplacé la personne : sa position d'avant ne vaut plus rien.
        if (guided) this.location.position.set(null);
      });
    });
    inject(DestroyRef).onDestroy(() => this.location.stop());
    effect(() => {
      const position = this.location.position();
      if (position && this.store.followsDevice() && !this.nav.active()) untracked(() => this.followDevice(position));
    });
    effect((onCleanup) => {
      const route = this.store.selected();
      const lang = this.i18n.lang();
      const abort = new AbortController();
      onCleanup(() => abort.abort());
      untracked(() => {
        this.focus.set(null);
        this.stops.set(null);
        if (!route) this.pathOpen.set(false);
        else {
          void placesAlong(route, lang, abort.signal).then((stops) => !abort.signal.aborted && this.stops.set(stops));
          this.offline.keepRoute(route);
        }
      });
    });
    effect(() => {
      this.store.mode();
      untracked(() => {
        if (this.nav.active()) return;
        if (this.calculating() || (this.store.routes().length && this.store.routes()[0].mode !== this.store.mode())) void this.calculate();
      });
    });
  }

  /** Bouton « ma position » : reprend le suivi automatique et recentre la carte. */
  locate(): void {
    this.store.origin.set(null);
    this.store.reset();
    this.awaitingOrigin = !!this.store.destination();
    this.location.restart();
    this.store.followsDevice.set(true);
  }

  manualOrigin(): void {
    this.problem.set('');
    this.store.followsDevice.set(false);
    this.store.reset();
  }

  originPicked(place: Place): void {
    this.store.reset();
    this.center.set(place);
    if (this.store.destination()) void this.calculate();
  }

  destinationTyped(): void {
    this.problem.set('');
    this.awaitingOrigin = false;
    this.store.reset();
    this.refreshOrigin();
  }

  /** Destination choisie : le calcul part tout de suite, ou dès que la position est connue. */
  destinationPicked(): void {
    this.store.reset();
    // Départ effacé puis laissé vide : on part de la position de l'appareil.
    if (this.originField()?.empty()) this.store.followDevice();
    this.awaitingOrigin = false;
    this.refreshOrigin();
    if (this.store.origin()) void this.calculate();
    else this.awaitingOrigin = true;
  }

  /** Après un trajet, le départ affiché est encore l'ancien : on reprend la position du moment. */
  private refreshOrigin(): void {
    if (!this.store.followsDevice()) return;
    const position = this.location.position();
    if (position) this.followDevice(position);
    else this.store.origin.set(null);
  }

  swap(): void {
    this.store.swap();
    if (this.store.origin() && this.store.destination()) void this.calculate();
  }

  private followDevice(position: LatLon): void {
    if (!inCameroon(position)) return;
    const origin = this.store.origin();
    const moved = origin ? distance(toCoord(origin), toCoord(position)) : Infinity;
    // Un itinéraire affiché garde son point de départ : il ne doit pas changer sous les yeux de l'utilisateur.
    if (origin && (this.store.routes().length || this.calculating())) return;
    if (moved >= MOVE_M) this.setOrigin(position, !origin);
    if (this.awaitingOrigin && this.store.destination()) void this.calculate();
  }

  private setOrigin(position: LatLon, first: boolean): void {
    const point = { lat: position.lat, lon: position.lon };
    this.store.origin.set({ source: 'USER', type: 'OTHER', name: this.i18n.t('planner.myPosition'), ...point });
    if (first) {
      this.center.set(point);
      // Avec un clavier physique, on peut taper la destination immédiatement ; sur mobile, le clavier masquerait la carte.
      if (!this.store.destination() && document.activeElement === document.body && matchMedia('(pointer: fine)').matches) this.destinationField()?.focus();
    }
    void this.nameArea(point);
  }

  private async nameArea(point: LatLon): Promise<void> {
    const known = this.nearby();
    if (known && distance(toCoord(known.at), toCoord(point)) < NAME_REFRESH_M) return;
    try {
      const place = await this.api.get<Place | null>('/places/reverse', { lat: point.lat.toFixed(4), lon: point.lon.toFixed(4), lang: this.i18n.lang() });
      // « Rue 1.754 » ne parle à personne : pour une rue, on préfère le quartier.
      const area = place?.type === 'STREET' ? place.detail?.split(', ').slice(0, 2).join(', ') : '';
      const name = area || (place ? fullName(place) : '');
      this.nearby.set(place ? { name, at: point } : null);
      this.offline.keepArea(point, name.split(', ').pop() || this.i18n.t('planner.myPosition'));
    } catch {
      // Le nom du quartier est un confort : la position suffit pour calculer l'itinéraire.
    }
  }

  async calculate(event?: Event): Promise<void> {
    event?.preventDefault();
    this.problem.set('');
    if (!this.store.origin() || !this.store.destination()) {
      this.calculating.set(true);
      await Promise.all([this.store.followsDevice() ? undefined : this.originField()?.resolve(), this.destinationField()?.resolve()]);
      this.calculating.set(false);
      const missing = !this.store.destination() ? 'planner.missingDestination' : !this.store.origin() ? 'planner.missingOrigin' : null;
      if (missing) {
        this.awaitingOrigin = !!this.store.destination();
        this.problem.set(this.i18n.t(this.network.online() ? missing : 'error.OFFLINE'));
        return;
      }
    }
    this.awaitingOrigin = false;
    const calculation = ++this.calculation;
    this.calculating.set(true);
    try {
      await this.store.calculate();
      this.now.set(Date.now());
      if (calculation === this.calculation) {
        this.editing.set(false);
        // Sur mobile, la page a défilé pendant la saisie : on revient à la carte et aux trajets.
        if (matchMedia('(max-width: 1000px)').matches) scrollTo({ top: 0 });
      }
    } catch (error) {
      this.store.reset();
      this.problem.set(this.i18n.error(ApiError.from(error).code));
    } finally {
      if (calculation === this.calculation) this.calculating.set(false);
    }
  }

  /** Un clic choisit le trajet et déplie son parcours ; un second clic le replie. */
  openRoute(route: RouteInfo): void {
    this.pathOpen.set(route.id !== this.store.selectedId() || !this.pathOpen());
    this.store.selectedId.set(route.id);
    this.focus.set(null);
  }

  start(): void {
    const route = this.store.selected();
    if (!route) return;
    // En voiture, on demande d'abord si la personne conduit ou si elle préfère commander un taxi.
    if (route.mode === 'CAR' && this.features.enabled('TAXI') && !storage.get<boolean>(TAXI_SKIP)) {
      this.taxiDontAsk = false;
      this.taxiOpen.set(true);
      return;
    }
    this.go();
  }

  /** « Je suis en voiture » : le guidage démarre comme d'habitude. */
  driveMyself(): void {
    if (this.taxiDontAsk) storage.set(TAXI_SKIP, true);
    this.taxiOpen.set(false);
    this.go();
  }

  /** « Commander un taxi » : Ouimoon s'ouvre dans un nouvel onglet, la destination est copiée pour la coller. */
  async orderTaxi(): Promise<void> {
    const route = this.store.selected();
    this.taxiOpen.set(false);
    const destination = route?.destination.label ?? '';
    // La copie doit commencer avant d'ouvrir l'onglet : une page passée en arrière-plan n'a plus le droit de copier.
    const copied = destination
      ? navigator.clipboard?.writeText(destination).then(() => true, () => false) ?? Promise.resolve(false)
      : Promise.resolve(false);
    window.open(route ? taxiLink(route.destination, route.origin.point) : this.taxi.url, '_blank', 'noopener');
    if (!destination) return;
    this.toasts.info(await copied
      ? this.i18n.t('taxi.copied', { place: destination, app: this.taxi.name })
      : this.i18n.t('taxi.tellDriver', { place: destination }));
  }

  private go(): void {
    const route = this.store.selected();
    if (!route) return;
    this.showSteps.set(false);
    this.pathOpen.set(false);
    this.focus.set(null);
    void this.nav.start(route);
    scrollTo({ top: 0 });
  }

  async addFavorite(): Promise<void> {
    const place = this.store.destination()!;
    try {
      await this.api.post('/favorites', { label: fullName(place), detail: place.detail?.slice(0, 255), lat: place.lat, lon: place.lon });
      this.toasts.success(this.i18n.t('favorites.added'));
    } catch (error) {
      this.toasts.error(error);
    }
  }

  arrival(route: RouteInfo): string {
    return this.i18n.time(new Date(this.now() + route.durationS * 1000));
  }

  mainLandmarks(route: RouteInfo): string {
    const named = (...categories: string[]) => (this.stops() ?? []).filter((stop) => categories.includes(stop.category)).map((stop) => stop.name);
    const cities = named('CITY');
    const areas = cities.length > 1 ? cities : named('CITY', 'NEIGHBORHOOD', 'VILLAGE');
    if (areas.length > 3) return [areas[0], areas[Math.floor(areas.length / 2)], areas[areas.length - 1]].join(', ');
    const streets = route.steps.filter((s) => s.street && !/^Rue \d/.test(s.street)).sort((a, b) => b.distanceM - a.distanceM).map((s) => s.street!);
    return [...new Set(areas.length ? areas : streets)].slice(0, 3).join(', ');
  }

  traits(route: RouteInfo): string[] {
    const traits: string[] = [];
    if (route.toll) traits.push(this.i18n.t('route.toll'));
    if (route.highway) traits.push(this.i18n.t('route.highway'));
    if (route.ferry) traits.push(this.i18n.t('route.ferry'));
    traits.push(route.roadRating ? this.i18n.t('route.state', { rating: route.roadRating.toLocaleString(this.i18n.lang()) }) : this.i18n.t('route.stateUnknown'));
    return traits;
  }

  async pickPoint({ lat, lon, name }: MapPoint): Promise<void> {
    if (this.nav.active()) return;
    if (this.picked()) {
      this.picked.set(null);
      return;
    }
    if (!inCameroon({ lat, lon })) return;
    const point: Place = { source: 'USER', type: 'OTHER', name: name ?? this.i18n.t('planner.pickedPoint'), lat, lon };
    this.picked.set(point);
    if (name) return;
    try {
      const near = await this.api.get<Place | null>('/places/reverse', { lat: lat.toFixed(5), lon: lon.toFixed(5), lang: this.i18n.lang() });
      if (near && this.picked() === point) this.picked.set({ ...point, name: this.i18n.t('planner.near', { name: near.name }) });
    } catch {
      // Le point reste utilisable sans nom.
    }
  }

  usePoint(end: 'origin' | 'destination'): void {
    const place = this.picked()!;
    this.picked.set(null);
    this.problem.set('');
    if (end === 'origin') {
      this.store.followsDevice.set(false);
      this.store.origin.set(place);
      this.originPicked(place);
    } else {
      this.store.destination.set(place);
      this.destinationPicked();
    }
  }

  moved(bounds: MapBounds): void {
    void this.loadAlerts(bounds);
    void this.loadPlaces(bounds);
  }

  private async loadPlaces(bounds: MapBounds): Promise<void> {
    if (this.nav.active() || !this.network.online()) return;
    // On charge un peu plus large que l'écran : un petit glissement reste dans la zone connue, sans rappeler le serveur.
    // Le niveau de détail suit la zone demandée (mêmes seuils que le serveur, rien au-delà de 0,25°).
    const view = toBox(bounds);
    const padded = padBox(view, 0.25);
    const area = detailLevel(padded) !== null ? padded : view;
    const level = detailLevel(area);
    if (level === null) return;
    const known = this.placesCache.find(view, level);
    if (known) {
      this.publicPlaces.set(known);
      return;
    }
    const request = ++this.placesRequest;
    await new Promise((resolve) => setTimeout(resolve, 400));
    if (request !== this.placesRequest) return;
    try {
      const places = await this.api.get<Place[]>('/places/map', { ...area });
      this.placesCache.put(area, places, level);
      if (request === this.placesRequest) this.publicPlaces.set(places);
    } catch {
      // Le fond de carte reste lisible sans ces noms.
    }
  }

  private async loadAlerts(bounds: MapBounds): Promise<void> {
    if (!this.features.enabled('REPORTS') || !this.network.online()) return;
    const view = toBox(bounds);
    const known = this.alertsCache.find(view);
    if (known) {
      this.areaAlerts.set(known);
      return;
    }
    const request = ++this.areaRequest;
    await new Promise((resolve) => setTimeout(resolve, 600));
    if (request !== this.areaRequest) return;
    const area = padBox(view, 0.3);
    try {
      const alerts = await this.api.get<AlertInfo[]>('/alerts', { ...area });
      this.alertsCache.put(area, alerts);
      if (request === this.areaRequest) this.areaAlerts.set(alerts);
    } catch {
      // Les alertes enrichissent la carte ; leur absence ne doit pas gêner la planification.
    }
  }

  short(label: string): string {
    return shortName(label);
  }

  private endpoint(place: Place | null) {
    return place ? { label: fullName(place), point: { lat: place.lat, lon: place.lon } } : null;
  }
}

function toBox(bounds: MapBounds): Box {
  return { south: bounds.getSouth(), west: bounds.getWest(), north: bounds.getNorth(), east: bounds.getEast() };
}

/** Niveau de détail des grands lieux (repris de PlaceService.onMap) ; null quand la zone est trop vaste. */
function detailLevel(box: Box): number | null {
  const span = boxSpan(box);
  return span > 0.25 ? null : span > 0.08 ? 4 : span > 0.03 ? 3 : 2;
}
