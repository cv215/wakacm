import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { Api, ApiError } from '../core/api';
import { I18n } from '../core/i18n/i18n.service';
import { LatLon, Place, RouteInfo, RouteResponse, RouteTranslation, TransportMode } from '../core/models';
import { NetworkService } from '../core/network.service';
import { fullName } from '../core/place-names';
import { account, storage } from '../core/storage';

const SAVED_LIMIT = 6;

export interface SavedRoutes { savedAt: string; routes: RouteInfo[] }

/** État du planificateur, conservé quand l'utilisateur passe d'une page à l'autre. */
@Injectable({ providedIn: 'root' })
export class PlannerStore {
  private readonly api = inject(Api);
  private readonly i18n = inject(I18n);
  private readonly online = inject(NetworkService).online;
  private run = 0;

  readonly origin = signal<Place | null>(null);
  readonly destination = signal<Place | null>(null);
  /** Vrai tant que le départ suit la position de l'appareil ; une saisie manuelle l'interrompt. */
  readonly followsDevice = signal(true);
  readonly mode = signal<TransportMode>('CAR');
  readonly routes = signal<RouteInfo[]>([]);
  readonly selectedId = signal<number | null>(null);
  readonly avoided = signal(0);
  readonly fromStorage = signal(false);
  readonly selected = computed(() => this.routes().find((route) => route.id === this.selectedId()) ?? null);

  constructor() {
    // Changer de langue traduit aussi les trajets affichés, sans les recalculer ni les remplacer.
    effect(() => {
      const routes = this.routes();
      if (!this.online() || routes.every((route) => route.language === this.i18n.lang())) return;
      untracked(() => void this.translate(routes).then((translated) => {
        if (!translated || this.routes() !== routes) return;
        this.routes.set(translated);
        this.save(translated);
      }));
    });
  }

  /** Mêmes trajets dans la langue de l'interface ; rien si le serveur ne peut pas les traduire. */
  async translate(routes: RouteInfo[]): Promise<RouteInfo[] | null> {
    const language = this.i18n.lang();
    try {
      const found = await this.api.get<RouteTranslation[]>('/routes/instructions', { ids: routes.map(({ id }) => id).join(','), language });
      if (!found.length || language !== this.i18n.lang()) return null;
      return routes.map((route) => ({ ...route, ...found.find(({ id }) => id === route.id) }));
    } catch {
      return null; // Le trajet reste guidé dans sa langue d'origine.
    }
  }

  async calculate(): Promise<void> {
    const origin = this.origin();
    const destination = this.destination();
    if (!origin || !destination) return;
    // Un changement de trajet pendant le calcul rend la réponse en cours caduque.
    const run = ++this.run;
    try {
      const response = await this.request(origin, destination, this.mode());
      if (run !== this.run) return;
      this.show(response.routes, false);
      this.avoided.set(response.avoided);
      this.save(response.routes);
    } catch (error) {
      if (run !== this.run) return;
      const saved = error instanceof ApiError && error.offline ? this.findSaved(destination) : null;
      if (!saved) throw error;
      this.show(saved.routes, true);
    }
  }

  request(origin: Place, destination: Place, mode: TransportMode): Promise<RouteResponse> {
    const end = (place: Place) => ({ label: fullName(place).slice(0, 200), point: { lat: place.lat, lon: place.lon } });
    return this.api.post<RouteResponse>('/routes/calculate', { origin: end(origin), destination: end(destination), mode, language: this.i18n.lang() });
  }

  saved(): SavedRoutes[] {
    return storage.get<SavedRoutes[]>(account.key('routes')) ?? [];
  }

  openSaved({ routes }: SavedRoutes): void {
    this.run++;
    this.followsDevice.set(false);
    const asPlace = (end: RouteInfo['origin']): Place => ({ source: 'USER', type: 'OTHER', name: end.label, ...end.point });
    this.origin.set(asPlace(routes[0].origin));
    this.destination.set(asPlace(routes[0].destination));
    this.mode.set(routes[0].mode);
    this.show(routes, true);
  }

  /** Aller quelque part depuis une autre page : on part de là où l'on est. */
  goTo(destination: Place): void {
    this.followDevice();
    this.destination.set(destination);
    this.reset();
  }

  /** Le départ redevient la position de l'appareil. */
  followDevice(): void {
    if (this.followsDevice()) return;
    this.origin.set(null);
    this.followsDevice.set(true);
  }

  swap(): void {
    const origin = this.origin();
    this.followsDevice.set(false);
    this.origin.set(this.destination());
    this.destination.set(origin);
    this.reset();
  }

  reset(): void {
    this.run++;
    this.routes.set([]);
    this.selectedId.set(null);
    this.avoided.set(0);
    this.fromStorage.set(false);
  }

  private show(routes: RouteInfo[], fromStorage: boolean): void {
    this.routes.set(routes);
    this.selectedId.set(routes[0].id);
    this.avoided.set(0);
    this.fromStorage.set(fromStorage);
  }

  /** Les derniers itinéraires restent sur l'appareil : le guidage fonctionne ensuite sans réseau. */
  private save(routes: RouteInfo[]): void {
    const same = (saved: SavedRoutes) =>
      saved.routes[0].mode === routes[0].mode && this.close(saved.routes[0].destination.point, routes[0].destination.point)
      && this.close(saved.routes[0].origin.point, routes[0].origin.point);
    const list = [{ savedAt: new Date().toISOString(), routes }, ...this.saved().filter((item) => !same(item))].slice(0, SAVED_LIMIT);
    while (list.length && !storage.set(account.key('routes'), list)) list.pop();
  }

  private findSaved(destination: LatLon): SavedRoutes | undefined {
    return this.saved().find((item) => item.routes[0].mode === this.mode() && this.close(item.routes[0].destination.point, destination));
  }

  private close(a: LatLon, b: LatLon): boolean {
    return Math.abs(a.lat - b.lat) < 0.002 && Math.abs(a.lon - b.lon) < 0.002;
  }
}
