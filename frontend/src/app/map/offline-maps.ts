import { Injectable, inject, signal } from '@angular/core';
import { FeatureService } from '../core/feature.service';
import { LatLon, RouteInfo } from '../core/models';
import { NetworkService } from '../core/network.service';
import { storage } from '../core/storage';
import { Bounds, decodeShape } from './geo';
import { MAX_ZOOM, corridorTiles, deleteZone, downloadTiles, downloadZone, routeZooms } from './offline-tiles';

export interface Zone { id: string; name: string; bounds?: Bounds; tiles: number; bytes: number; maxZoom: number; savedAt: string; auto?: boolean }

/** Les cartes de tous les trajets partagent un même rangement, sans nom de destination : l'appareil peut être partagé. */
export const ROUTES_ZONE = 'routes';
const ROUTES_MAX_BYTES = 200e6;
const AREA_HALF_SIDE_DEG = 0.11;
/** Marge au-delà de laquelle on considère être sorti de la zone enregistrée. */
const AREA_MARGIN_DEG = 0.03;
const MAX_AREAS = 3;

/** Enregistre sans intervention la carte des environs et celle des trajets calculés, pour s'en servir sans réseau. */
@Injectable({ providedIn: 'root' })
export class OfflineMaps {
  private readonly features = inject(FeatureService);
  private readonly online = inject(NetworkService).online;
  private queue: Promise<void> = Promise.resolve();
  private readonly pending = new Set<string>();

  readonly zones = signal<Zone[]>(storage.get<Zone[]>('zones') ?? []);
  readonly automatic = signal(storage.get<boolean>('offlineAuto') ?? true);
  /** Téléchargement automatique en cours, en pourcentage. */
  readonly progress = signal<number | null>(null);
  /** Trajets dont la carte est entièrement sur l'appareil. */
  readonly ready = signal<ReadonlySet<number>>(new Set());

  setAutomatic(on: boolean): void {
    this.automatic.set(on);
    storage.set('offlineAuto', on);
  }

  /** Carte détaillée autour d'une position, une seule fois par secteur. */
  keepArea(point: LatLon, name: string): void {
    if (this.covered(point)) return;
    this.enqueue('area', async (signal) => {
      if (this.covered(point)) return;
      const id = `area-${point.lat.toFixed(2)}-${point.lon.toFixed(2)}`;
      const side = AREA_HALF_SIDE_DEG;
      const bounds = { south: point.lat - side, north: point.lat + side, west: point.lon - side, east: point.lon + side };
      const result = await downloadZone(id, bounds, this.features.config('OFFLINE_MAPS', 'maxTiles', 3000), signal, this.report, 4);
      this.add({ id, name, bounds, ...result, savedAt: new Date().toISOString(), auto: true });
      for (const old of this.zones().filter((zone) => zone.auto && zone.id !== ROUTES_ZONE).slice(0, -MAX_AREAS)) await this.remove(old.id);
    });
  }

  /** Carte le long d'un trajet, du départ à l'arrivée. */
  keepRoute(route: RouteInfo): void {
    if (this.ready().has(route.id)) return;
    this.enqueue(`route-${route.id}`, async (signal) => {
      if ((this.zone(ROUTES_ZONE)?.bytes ?? 0) > ROUTES_MAX_BYTES) await this.remove(ROUTES_ZONE);
      const limit = this.features.config('OFFLINE_MAPS', 'maxTiles', 3000);
      const tiles = corridorTiles(decodeShape(route.shape), routeZooms).sort((a, b) => a[0] - b[0]).slice(0, limit);
      const bytes = await downloadTiles(ROUTES_ZONE, tiles.reverse(), signal, this.report, 4);
      const known = this.zone(ROUTES_ZONE);
      this.add({ id: ROUTES_ZONE, name: '', tiles: tiles.length, bytes: (known?.bytes ?? 0) + bytes, maxZoom: MAX_ZOOM, savedAt: new Date().toISOString(), auto: true });
      this.ready.update((ids) => new Set(ids).add(route.id));
    });
  }

  add(zone: Zone): void {
    this.save([...this.zones().filter((other) => other.id !== zone.id), zone]);
  }

  async remove(id: string): Promise<void> {
    await deleteZone(id);
    if (id === ROUTES_ZONE) this.ready.set(new Set());
    this.save(this.zones().filter((zone) => zone.id !== id));
  }

  private readonly report = (done: number, total: number) => this.progress.set(Math.round((done / total) * 100));

  private zone(id: string): Zone | undefined {
    return this.zones().find((zone) => zone.id === id);
  }

  private covered({ lat, lon }: LatLon): boolean {
    const margin = AREA_MARGIN_DEG;
    return this.zones().some(({ bounds, maxZoom }) => bounds && maxZoom >= MAX_ZOOM
      && lat > bounds.south + margin && lat < bounds.north - margin && lon > bounds.west + margin && lon < bounds.east - margin);
  }

  private save(zones: Zone[]): void {
    this.zones.set(zones);
    storage.set('zones', zones);
  }

  /** Un seul téléchargement à la fois, interrompu dès que le réseau ou l'accord de l'utilisateur disparaît. */
  private enqueue(key: string, task: (signal: AbortSignal) => Promise<void>): void {
    if (this.pending.has(key) || !this.allowed()) return;
    this.pending.add(key);
    this.queue = this.queue.then(async () => {
      const abort = new AbortController();
      const stop = () => abort.abort();
      addEventListener('offline', stop);
      try {
        if (this.allowed()) await task(abort.signal);
      } catch {
        // Réseau coupé ou espace plein : les tuiles reçues restent utiles et la suite sera reprise au prochain trajet.
      } finally {
        removeEventListener('offline', stop);
        this.progress.set(null);
        this.pending.delete(key);
      }
    });
  }

  private allowed(): boolean {
    // L'économiseur de données du téléphone est un refus explicite.
    const saving = (navigator as { connection?: { saveData?: boolean } }).connection?.saveData;
    return this.automatic() && !saving && this.online() && 'caches' in globalThis && this.features.enabled('OFFLINE_MAPS');
  }
}
