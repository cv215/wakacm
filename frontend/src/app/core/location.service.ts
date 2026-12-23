import { Injectable, signal } from '@angular/core';
import { LocationError, LocationErrorCode, currentPosition, locationErrorCode } from './geolocation';
import { LatLon } from './models';

/** Certains navigateurs intégrés à une application ne répondent jamais, ni position ni refus. */
const SILENCE_MS = 30_000;
/** GPS éteint ou mal capté : on réessaie seul, sans rien demander. */
const RETRY_MS = 15_000;
/** Au-delà, la personne a pu se déplacer : une ancienne position ferait partir le trajet du mauvais endroit. */
const FRESH_MS = 60_000;

export interface LivePosition extends LatLon { accuracy: number }
/**
 * Pourquoi la position est refusée : le site est bloqué dans le navigateur, le téléphone la refuse au navigateur
 * (localisation coupée ou navigateur non autorisé), la demande a été fermée sans réponse, ou la page est ouverte
 * dans le navigateur intégré d'une application (WhatsApp, Facebook…) qui ne transmet pas la position.
 */
export type Denial = 'site' | 'device' | 'dismissed' | 'inapp';

/** Navigateur intégré à une application : la position y est souvent refusée sans rien demander. */
export const inAppBrowser = (ua = navigator.userAgent) => /FBAN|FBAV|FB_IAB|Instagram|Line\/|WhatsApp|Snapchat|TikTok|musical_ly|; wv\)/i.test(ua);

/**
 * Position de l'appareil. Elle est demandée dès l'entrée dans l'application, puis suivie en continu tant qu'une page
 * en a besoin : le premier point GPS est souvent imprécis. Après un échec, la recherche reprend d'elle-même.
 */
@Injectable({ providedIn: 'root' })
export class LocationService {
  readonly position = signal<LivePosition | null>(null);
  readonly error = signal<LocationErrorCode | null>(null);
  readonly locating = signal(false);
  readonly denial = signal<Denial | null>(null);
  private watch: number | null = null;
  private silence?: ReturnType<typeof setTimeout>;
  private retry?: ReturnType<typeof setTimeout>;
  private foundAt = 0;
  /** Une page ou l'ouverture de l'application attend une position. */
  private wanted = false;
  /** Un seul point suffit : le GPS est ensuite coupé pour ménager la batterie. */
  private once = false;

  constructor() {
    // La personne revient des réglages après avoir activé le GPS ou autorisé la position.
    document.addEventListener('visibilitychange', () => this.resume());
    navigator.permissions?.query({ name: 'geolocation' }).then(
      (permission) => (permission.onchange = () => permission.state === 'granted' && this.resume()),
      () => undefined,
    );
  }

  /** À l'entrée dans l'application : la position est prête avant d'ouvrir le planificateur. */
  warmUp(): void {
    if (this.wanted) return;
    this.forgetOld();
    if (this.position()) return;
    this.wanted = this.once = true;
    this.begin();
  }

  /** Suivi continu. Sans effet si la recherche est déjà en cours : la demande d'autorisation ne s'affiche qu'une fois. */
  start(): void {
    this.once = false;
    if (this.wanted && this.watch !== null) return;
    this.wanted = true;
    this.forgetOld();
    this.error.set(null);
    this.begin();
  }

  restart(): void {
    this.stop();
    this.position.set(null);
    this.start();
  }

  stop(): void {
    this.wanted = false;
    this.halt();
  }

  private begin(): void {
    this.halt();
    if (!('geolocation' in navigator)) {
      this.error.set('GPS_UNAVAILABLE');
      return;
    }
    this.locating.set(true);
    const id = (this.watch = navigator.geolocation.watchPosition(
      ({ coords }) => this.found({ lat: coords.latitude, lon: coords.longitude, accuracy: coords.accuracy }),
      (error) => void this.failed(id, locationErrorCode(error)),
      { enableHighAccuracy: true, timeout: 12_000, maximumAge: 10_000 },
    ));
    this.silence = setTimeout(() => this.locating() && this.give('GPS_TIMEOUT'), SILENCE_MS);
  }

  private halt(): void {
    clearTimeout(this.silence);
    clearTimeout(this.retry);
    if (this.watch !== null) navigator.geolocation.clearWatch(this.watch);
    this.watch = null;
    this.locating.set(false);
  }

  private resume(): void {
    if (this.wanted && this.error() && document.visibilityState === 'visible') this.begin();
  }

  private found(position: LivePosition): void {
    this.foundAt = Date.now();
    this.denial.set(null);
    this.position.set(position);
    this.error.set(null);
    this.locating.set(false);
    if (this.once) this.stop();
  }

  private forgetOld(): void {
    if (Date.now() - this.foundAt > FRESH_MS) this.position.set(null);
  }

  /** L'erreur reste affichée pendant les nouveaux essais, pour que le message ne clignote pas. */
  private give(code: LocationErrorCode): void {
    this.halt();
    this.error.set(code);
    if (code === 'GPS_DENIED') void this.explain();
    else this.denial.set(null);
    // Un refus se lève dans les réglages du navigateur, pas en insistant.
    if (code !== 'GPS_DENIED') this.retry = setTimeout(() => this.resume(), RETRY_MS);
  }

  /** Distingue un site bloqué d'un téléphone qui refuse la position au navigateur (le message n'est pas le même). */
  private async explain(): Promise<void> {
    if (inAppBrowser()) {
      this.denial.set('inapp');
      return;
    }
    let state: PermissionState | null = null;
    try {
      state = (await navigator.permissions?.query({ name: 'geolocation' }))?.state ?? null;
    } catch {
      state = null;
    }
    this.denial.set(state === 'granted' ? 'device' : state === 'prompt' ? 'dismissed' : 'site');
  }

  /** Sans GPS précis (ordinateur, intérieur), une position approchée vaut mieux que rien. */
  private async failed(id: number, code: LocationErrorCode): Promise<void> {
    if (this.watch !== id || !this.locating()) return;
    if (code === 'GPS_DENIED') {
      this.give(code);
      return;
    }
    try {
      const approximate = await currentPosition(false);
      if (this.watch === id && this.locating()) this.found(approximate);
    } catch (error) {
      if (this.watch !== id || !this.locating()) return;
      this.give(error instanceof LocationError ? error.code : code);
    }
  }
}
