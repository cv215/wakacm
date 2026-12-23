import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { Api, ApiError } from '../core/api';
import { FeatureService } from '../core/feature.service';
import { LocationErrorCode, locationErrorCode } from '../core/geolocation';
import { I18n } from '../core/i18n/i18n.service';
import { Lang, LatLon, Place, RouteInfo, Trip } from '../core/models';
import { NetworkService } from '../core/network.service';
import { SyncService } from '../core/sync.service';
import { shortName } from '../core/place-names';
import { ToastService } from '../core/toast.service';
import { Coord, distance } from '../map/geo';
import { UserPosition } from '../map/map-view';
import { PlannerStore } from '../routing/planner.store';
import { Announcer, spokenDuration } from './announcer';
import { Progress, RouteTracker } from './route-tracker';
import { VoiceService } from './voice.service';

export type NavigationState = 'idle' | 'waiting' | 'active' | 'arrived';

const SHARE_INTERVAL_MS = 10_000;
const REROUTE_INTERVAL_MS = 15_000;
/** Positions GPS trop rapprochées (dans le temps et l'espace) ignorées : moins de calculs, batterie ménagée. */
const MIN_FIX_INTERVAL_MS = 900;
const MIN_FIX_MOVE_M = 2;

/** Guidage en temps réel à partir du GPS de l'appareil, et de lui seul. */
@Injectable({ providedIn: 'root' })
export class NavigationService {
  private readonly api = inject(Api);
  private readonly i18n = inject(I18n);
  private readonly voice = inject(VoiceService);
  private readonly features = inject(FeatureService);
  private readonly toasts = inject(ToastService);
  private readonly sync = inject(SyncService);
  private readonly planner = inject(PlannerStore);
  private readonly online = inject(NetworkService).online;

  readonly state = signal<NavigationState>('idle');
  readonly route = signal<RouteInfo | null>(null);
  readonly alternatives = signal<RouteInfo[]>([]);
  readonly progress = signal<Progress | null>(null);
  readonly gpsError = signal<LocationErrorCode | null>(null);
  readonly weakSignal = signal(false);
  readonly rerouting = signal(false);
  readonly trip = signal<Trip | null>(null);
  readonly share = signal<{ token: string; expiresAt: string } | null>(null);
  readonly travelledM = signal(0);
  readonly screenLockPrevented = signal(false);
  /** Photo du lieu d'arrivée, chargée dès le départ : le réseau peut manquer à l'arrivée. */
  readonly destinationPhoto = signal<{ name: string; url: string } | null>(null);
  readonly active = computed(() => this.state() !== 'idle');
  readonly user = computed<UserPosition | null>(() => {
    const progress = this.progress();
    return progress ? { ...progress.position, heading: progress.heading } : null;
  });

  private tracker!: RouteTracker;
  private announcer!: Announcer;
  private watch: number | null = null;
  private wakeLock: WakeLockSentinel | null = null;
  private lastPoint: Coord | null = null;
  private lastShared = 0;
  private lastReroute = 0;
  private lastFix?: { point: Coord; at: number };
  /** Trajet dont la photo est chargée ou en cours de chargement. */
  private photoFor: object | null = null;

  constructor() {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && this.watch !== null) void this.keepScreenOn();
    });
    effect(() => {
      const route = this.route();
      if (!route || route.language === this.i18n.lang()) return;
      // Le planificateur traduit déjà les trajets qu'il affiche : on reprend son travail.
      const planned = this.planner.routes().find(({ id }) => id === route.id);
      if (planned?.language === this.i18n.lang()) untracked(() => this.adopt(planned));
      else if (!planned && this.online()) untracked(() => void this.translate(route));
    });
  }

  async start(route: RouteInfo): Promise<void> {
    this.voice.unlock();
    this.follow(route);
    this.alternatives.set([]);
    this.trip.set(null);
    this.share.set(null);
    this.travelledM.set(0);
    this.lastPoint = null;
    this.lastFix = undefined;
    this.state.set('waiting');
    this.say(this.i18n.t('voice.start', { destination: shortName(route.destination.label), duration: spokenDuration(this.lang, route.durationS) }, this.lang));
    this.watchPosition();
    void this.keepScreenOn();
    this.clearPhoto();
    void this.loadPhoto(route);
    try {
      this.trip.set(await this.api.post<Trip>('/trips', { routeId: route.id }));
    } catch (error) {
      // Sans réseau, le guidage continue ; seul l'enregistrement du trajet est impossible.
      this.toasts.info(this.i18n.t(ApiError.from(error).offline ? 'nav.offlineTrip' : 'nav.unsavedTrip'));
    }
  }

  retryGps(): void {
    this.watchPosition();
  }

  async stop(arrived = false): Promise<void> {
    const trip = this.trip();
    const distanceM = Math.round(this.travelledM());
    if (this.watch !== null) navigator.geolocation.clearWatch(this.watch);
    this.watch = null;
    await this.wakeLock?.release().catch(() => undefined);
    this.wakeLock = null;
    this.screenLockPrevented.set(false);
    this.trip.set(null);
    this.share.set(null);
    if (arrived) {
      this.state.set('arrived');
      void this.loadPhoto(this.route()!);
    } else {
      this.voice.silence();
      this.close();
    }
    if (trip) {
      try {
        await this.sync.finishTrip({ tripId: trip.id, distanceM, arrived });
      } catch (error) {
        this.toasts.error(error);
      }
    }
  }

  close(): void {
    this.state.set('idle');
    this.progress.set(null);
    this.route.set(null);
    this.gpsError.set(null);
    this.clearPhoto();
  }

  async chooseAlternative(route: RouteInfo): Promise<void> {
    const previous = this.route();
    this.follow(route);
    this.alternatives.update((list) => [...list.filter((item) => item.id !== route.id), ...(previous ? [previous] : [])]);
    await this.attach(route);
  }

  async startSharing(): Promise<string> {
    const share = await this.api.post<{ token: string; expiresAt: string }>(`/trips/${this.trip()!.id}/share`);
    this.share.set(share);
    this.lastShared = 0;
    return `${location.origin}/suivi/${share.token}`;
  }

  async stopSharing(): Promise<void> {
    await this.api.delete(`/trips/${this.trip()!.id}/share`);
    this.share.set(null);
  }

  clearPhoto(): void {
    const photo = this.destinationPhoto();
    if (photo) URL.revokeObjectURL(photo.url);
    this.destinationPhoto.set(null);
    this.photoFor = null;
  }

  /** Sans photo enregistrée, ou sans réseau, l'arrivée est seulement annoncée. Un échec est retenté à l'arrivée. */
  private async loadPhoto({ destination }: RouteInfo): Promise<void> {
    if (this.photoFor) return;
    const load = (this.photoFor = {});
    try {
      const photo = await this.api.get<{ name: string; path: string } | null>('/places/photo', { label: destination.label, ...destination.point });
      if (!photo) return;
      const image = await this.api.blob(photo.path);
      if (this.photoFor === load) this.destinationPhoto.set({ name: photo.name, url: URL.createObjectURL(image) });
    } catch {
      if (this.photoFor === load) this.photoFor = null;
    }
  }

  private follow(route: RouteInfo): void {
    this.route.set(route);
    this.tracker = new RouteTracker(route);
    this.announcer = new Announcer(route, this.i18n);
  }

  private watchPosition(): void {
    if (this.watch !== null) navigator.geolocation.clearWatch(this.watch);
    this.gpsError.set(null);
    if (!('geolocation' in navigator)) {
      this.gpsError.set('GPS_UNAVAILABLE');
      return;
    }
    this.watch = navigator.geolocation.watchPosition(
      (position) => this.onPosition(position),
      (error) => this.gpsError.set(locationErrorCode(error)),
      { enableHighAccuracy: true, maximumAge: 1000, timeout: 20_000 },
    );
  }

  private onPosition({ coords }: GeolocationPosition): void {
    if (this.state() === 'arrived' || this.state() === 'idle') return;
    // Position quasi identique reçue dans la même seconde : rien à recalculer ni à annoncer.
    const fix: Coord = [coords.longitude, coords.latitude];
    if (this.lastFix && Date.now() - this.lastFix.at < MIN_FIX_INTERVAL_MS && distance(this.lastFix.point, fix) < MIN_FIX_MOVE_M) return;
    this.lastFix = { point: fix, at: Date.now() };
    this.gpsError.set(null);
    const progress = this.tracker.update({ lat: coords.latitude, lon: coords.longitude, accuracy: coords.accuracy, heading: coords.heading, speed: coords.speed });
    this.weakSignal.set(progress === null);
    if (!progress) return;
    this.state.set('active');
    this.progress.set(progress);
    this.measure([coords.longitude, coords.latitude], coords.accuracy);
    this.sharePosition(progress);
    if (progress.arrived) {
      this.say(this.i18n.t('voice.arrived', {}, this.lang), true);
      void this.stop(true);
      return;
    }
    if (progress.offRoute) {
      void this.reroute({ lat: coords.latitude, lon: coords.longitude });
      return;
    }
    this.prepareNext(progress.stepIndex);
    this.announcer.next(progress).forEach((phrase, index) => this.say(phrase, index === 0 && progress.toStepM < 60));
  }

  /** Cumule les déplacements réels, en ignorant les tremblements du GPS à l'arrêt. */
  private measure(point: Coord, accuracy: number): void {
    const moved = this.lastPoint ? distance(this.lastPoint, point) : 0;
    if (this.lastPoint && moved < Math.max(5, accuracy / 2)) return;
    this.travelledM.update((total) => total + moved);
    this.lastPoint = point;
  }

  private sharePosition(progress: Progress): void {
    const trip = this.trip();
    if (!this.share() || !trip || Date.now() - this.lastShared < SHARE_INTERVAL_MS) return;
    this.lastShared = Date.now();
    void this.api.put(`/trips/${trip.id}/position`, {
      position: progress.position, remainingM: Math.round(progress.remainingM), remainingS: progress.remainingS,
    }).catch(() => undefined); // La position suivante remplacera celle-ci.
  }

  private async reroute(from: LatLon): Promise<void> {
    if (this.rerouting() || Date.now() - this.lastReroute < REROUTE_INTERVAL_MS) return;
    this.lastReroute = Date.now();
    this.rerouting.set(true);
    this.say(this.i18n.t('voice.rerouting', {}, this.lang), true);
    const current = this.route()!;
    const origin: Place = { source: 'USER', type: 'OTHER', name: this.i18n.t('planner.myPosition'), ...from };
    const destination: Place = { source: 'USER', type: 'OTHER', name: current.destination.label, ...current.destination.point };
    try {
      const { routes } = await this.planner.request(origin, destination, current.mode);
      if (!this.active()) return;
      this.follow(routes[0]);
      this.alternatives.set(routes.slice(1));
      this.say(this.i18n.t('voice.rerouted', { duration: spokenDuration(this.lang, routes[0].durationS) }, this.lang));
      await this.attach(routes[0], from);
    } catch (error) {
      const offline = ApiError.from(error).offline;
      this.toasts.info(offline ? this.i18n.t('nav.offlineReroute') : this.i18n.error(ApiError.from(error).code));
    } finally {
      this.rerouting.set(false);
    }
  }

  private async attach(route: RouteInfo, position: LatLon = route.origin.point): Promise<void> {
    const trip = this.trip();
    if (trip) await this.api.post(`/trips/${trip.id}/reroute`, { routeId: route.id, position });
  }

  private say(text: string, urgent = false): void {
    if (this.features.enabled('VOICE_GUIDANCE')) this.voice.speak(text, { urgent, lang: this.lang });
  }

  /** Langue des instructions en cours : textes et voix ne doivent jamais se contredire. */
  private get lang(): Lang {
    return this.route()?.language ?? this.i18n.lang();
  }

  /** Les deux prochaines manœuvres et l'arrivée sont chargées avant d'en avoir besoin. */
  private prepareNext(index: number): void {
    if (!this.features.enabled('VOICE_GUIDANCE')) return;
    for (const step of this.route()!.steps.slice(index, index + 2).filter(({ kind }) => kind !== 'ARRIVE')) this.voice.prepare(step.voice, this.lang);
    this.voice.prepare(this.i18n.t('voice.arrived', {}, this.lang), this.lang);
  }

  /** La langue a changé en route : mêmes manœuvres, nouveaux mots, et la voix le confirme aussitôt. */
  private async translate(route: RouteInfo): Promise<void> {
    const translated = await this.planner.translate([route, ...this.alternatives()]);
    if (!translated || translated[0].language === route.language || this.route() !== route) return;
    this.alternatives.set(translated.slice(1));
    this.adopt(translated[0]);
  }

  private adopt(translated: RouteInfo): void {
    this.route.set(translated);
    this.announcer.translate(translated);
    if (this.state() !== 'arrived') this.say(this.i18n.t('voice.language'), true);
  }

  /** Évite la mise en veille, qui interromprait le GPS d'une page web. */
  private async keepScreenOn(): Promise<void> {
    try {
      this.wakeLock = await navigator.wakeLock.request('screen');
      this.screenLockPrevented.set(true);
    } catch {
      this.screenLockPrevented.set(false);
    }
  }
}
