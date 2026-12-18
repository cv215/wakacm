import { LatLon, RouteInfo, TransportMode } from '../core/models';
import { Coord, bearing, decodeShape, distance } from '../map/geo';

export interface Fix extends LatLon { accuracy: number; heading: number | null; speed: number | null }

export interface Progress {
  position: LatLon;
  heading: number;
  alongM: number;
  offsetM: number;
  remainingM: number;
  remainingS: number;
  /** Prochaine manœuvre (index dans route.steps). */
  stepIndex: number;
  toStepM: number;
  offRoute: boolean;
  arrived: boolean;
}

const OFF_ROUTE_M: Record<TransportMode, number> = { WALK: 35, BICYCLE: 40, MOTORCYCLE: 45, CAR: 50 };
const OFF_ROUTE_FIXES = 3;
const ARRIVAL_M: Record<TransportMode, number> = { WALK: 20, BICYCLE: 25, MOTORCYCLE: 30, CAR: 35 };
const MAX_USABLE_ACCURACY_M = 100;

/** Situe les positions GPS réelles sur l'itinéraire. Aucune position n'est inventée ni extrapolée. */
export class RouteTracker {
  readonly coords: Coord[];
  readonly totalM: number;
  private readonly cumulative: number[] = [0];
  private readonly stepAt: number[];
  private along = 0;
  private offCount = 0;

  constructor(private readonly route: RouteInfo) {
    this.coords = decodeShape(route.shape);
    for (let i = 1; i < this.coords.length; i++) {
      this.cumulative.push(this.cumulative[i - 1] + distance(this.coords[i - 1], this.coords[i]));
    }
    this.totalM = this.cumulative[this.cumulative.length - 1];
    this.stepAt = route.steps.map((step) => this.cumulative[Math.min(step.shapeIndex, this.cumulative.length - 1)]);
  }

  /** Renvoie null quand la position est trop imprécise pour guider sans risque d'erreur. */
  update(fix: Fix): Progress | null {
    if (fix.accuracy > MAX_USABLE_ACCURACY_M) return null;
    const point: Coord = [fix.lon, fix.lat];
    // On cherche d'abord près de la progression connue : utile quand la route repasse au même endroit.
    let best = this.project(point, this.along - 80, this.along + 1500);
    if (best.offset > OFF_ROUTE_M[this.route.mode]) {
      const anywhere = this.project(point, 0, this.totalM);
      if (anywhere.offset < best.offset) best = anywhere;
    }
    const limit = OFF_ROUTE_M[this.route.mode] + Math.min(fix.accuracy, 40);
    const away = best.offset > limit;
    this.offCount = away ? this.offCount + 1 : 0;
    if (!away) this.along = best.along;

    const onRouteM = Math.max(0, this.totalM - this.along);
    const stepIndex = this.nextStep(this.along);
    const direct = distance(point, this.coords[this.coords.length - 1]);
    const arrival = ARRIVAL_M[this.route.mode];
    // Hors du tracé, il faut d'abord le rejoindre : la distance et le temps augmentent quand on s'en éloigne.
    const detourM = away ? best.offset : 0;
    const from = away ? best.along : this.along;
    const remainingM = away ? Math.max(direct, this.totalM - from + detourM) : onRouteM;
    const moving = fix.heading !== null && !Number.isNaN(fix.heading) && (fix.speed ?? 0) > 1;
    return {
      position: away ? { lat: fix.lat, lon: fix.lon } : { lat: best.point[1], lon: best.point[0] },
      heading: moving && away ? fix.heading! : best.bearing,
      alongM: this.along,
      offsetM: best.offset,
      remainingM,
      remainingS: this.remainingSeconds(from) + Math.round((detourM * this.route.durationS) / Math.max(1, this.totalM)),
      stepIndex,
      toStepM: Math.max(0, this.stepAt[stepIndex] - this.along),
      offRoute: this.offCount >= OFF_ROUTE_FIXES,
      arrived: !away && (onRouteM <= arrival || (onRouteM < 120 && direct <= arrival)),
    };
  }

  /** Situe un lieu par rapport au trajet : écart, distance et durée depuis le départ, rue empruntée à cet endroit. */
  locate(place: LatLon): { offsetM: number; alongM: number; afterS: number; at: LatLon; street?: string } {
    const { offset, along, point } = this.project([place.lon, place.lat], 0, this.totalM);
    return {
      offsetM: offset, alongM: along, at: { lat: point[1], lon: point[0] },
      afterS: Math.max(0, this.route.durationS - this.remainingSeconds(along)),
      street: this.route.steps[Math.max(0, this.nextStep(along) - 1)]?.street,
    };
  }

  private nextStep(along: number): number {
    const next = this.stepAt.findIndex((at, i) => i > 0 && at > along + 5);
    return next === -1 ? this.route.steps.length - 1 : next;
  }

  private remainingSeconds(along: number): number {
    const nextStep = this.nextStep(along);
    const steps = this.route.steps;
    let seconds = 0;
    for (let i = nextStep; i < steps.length; i++) seconds += steps[i].durationS;
    const current = nextStep - 1;
    if (current >= 0) {
      const length = this.stepAt[nextStep] - this.stepAt[current];
      const left = length > 0 ? Math.min(1, Math.max(0, (this.stepAt[nextStep] - along) / length)) : 0;
      seconds += steps[current].durationS * left;
    }
    return Math.round(seconds);
  }

  private project(point: Coord, from: number, to: number) {
    const cos = Math.cos((point[1] * Math.PI) / 180);
    const scale = (Math.PI / 180) * 6_371_000;
    let best = { offset: Infinity, along: this.along, point: this.coords[0], bearing: 0 };
    for (let i = 0; i < this.coords.length - 1; i++) {
      if (this.cumulative[i + 1] < from || this.cumulative[i] > to) continue;
      const [a, b] = [this.coords[i], this.coords[i + 1]];
      const ax = (a[0] - point[0]) * cos * scale;
      const ay = (a[1] - point[1]) * scale;
      const dx = (b[0] - a[0]) * cos * scale;
      const dy = (b[1] - a[1]) * scale;
      const squared = dx * dx + dy * dy;
      if (squared === 0) continue;
      const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / squared));
      const offset = Math.hypot(ax + t * dx, ay + t * dy);
      if (offset < best.offset) {
        best = {
          offset, along: this.cumulative[i] + t * (this.cumulative[i + 1] - this.cumulative[i]),
          point: [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])], bearing: bearing(a, b),
        };
      }
    }
    return best;
  }
}
