import { I18n } from '../core/i18n/i18n.service';
import { Lang, RouteInfo, TransportMode } from '../core/models';
import { Progress } from './route-tracker';

/** Distances d'annonce avant une manœuvre, de la plus lointaine à la plus proche (m). */
const THRESHOLDS: Record<TransportMode, [far: number, near: number, now: number]> = {
  WALK: [0, 60, 15], BICYCLE: [200, 80, 25], MOTORCYCLE: [300, 120, 35], CAR: [400, 150, 45],
};
const LANDMARK_M = 60;
/** Longueur de route à partir de laquelle on rassure le conducteur sur la suite (m). */
const LONG_STRETCH_M = 1500;

/** Mesure en toutes lettres : les voix lisent mal « 12 min » ou « 2.5 km ». */
const measure = (lang: Lang, value: number, unit: 'kilometer' | 'hour' | 'minute') =>
  new Intl.NumberFormat(lang, { style: 'unit', unit, unitDisplay: 'long' }).format(value);

export function spokenDuration(lang: Lang, seconds: number): string {
  const total = Math.max(1, Math.round(seconds / 60));
  const [hours, minutes] = [Math.floor(total / 60), total % 60];
  return [hours && measure(lang, hours, 'hour'), minutes && measure(lang, minutes, 'minute')].filter(Boolean).join(' ');
}

/** Choisit quoi dire et quand, sans jamais répéter une annonce. */
export class Announcer {
  private readonly said = new Set<string>();

  constructor(private route: RouteInfo, private readonly i18n: I18n) {}

  /** Même trajet, autres mots : ce qui a été dit n'est pas répété. */
  translate(route: RouteInfo): void {
    this.route = route;
  }

  /** Les phrases de liaison suivent la langue des instructions, jamais l'inverse. */
  private get lang(): Lang {
    return this.route.language ?? this.i18n.lang();
  }

  next(progress: Progress): string[] {
    const phrases: string[] = [];
    const step = this.route.steps[progress.stepIndex];
    const [far, near, now] = THRESHOLDS[this.route.mode];
    const key = (level: string) => `${progress.stepIndex}:${level}`;
    if (step && step.kind !== 'ARRIVE') {
      if (progress.toStepM <= now) {
        if (this.once(key('now'))) phrases.push(step.voice);
        this.said.add(key('near')).add(key('far'));
      } else if (step.kind === 'EXIT_ROUNDABOUT') {
        // La sortie vient d'être annoncée à l'entrée du rond-point : on ne la rappelle qu'au bon moment.
      } else if (progress.toStepM <= near) {
        if (this.once(key('near'))) phrases.push(this.ahead(progress.toStepM, step.voiceAlert ?? step.voice));
        this.said.add(key('far'));
      } else if (progress.toStepM <= far && this.once(key('far'))) {
        phrases.push(this.ahead(progress.toStepM, step.voiceAlert ?? step.voice));
      }
    }
    if (!phrases.length && progress.toStepM >= LONG_STRETCH_M && this.once(key('continue'))) {
      const km = progress.toStepM / 1000;
      phrases.push(this.i18n.t('voice.continue', { distance: measure(this.lang, km < 10 ? Math.round(km * 2) / 2 : Math.round(km), 'kilometer') }, this.lang));
    }
    // Les repères passent après la manœuvre, et jamais juste avant un changement de direction.
    if (!phrases.length && progress.toStepM > near) {
      this.route.landmarks.forEach((landmark, index) => {
        if (Math.abs(landmark.alongM - progress.alongM) <= LANDMARK_M && this.once(`landmark:${index}`)) {
          phrases.push(this.i18n.t(landmark.category === 'NEIGHBORHOOD' ? 'voice.neighborhood' : 'voice.landmark', { name: landmark.name }, this.lang));
        }
      });
    }
    return phrases;
  }

  private ahead(meters: number, text: string): string {
    const rounded = meters >= 100 ? Math.round(meters / 50) * 50 : Math.max(10, Math.round(meters / 10) * 10);
    return this.i18n.t('voice.ahead', { meters: rounded, action: text.charAt(0).toLowerCase() + text.slice(1) }, this.lang);
  }

  private once(key: string): boolean {
    if (this.said.has(key)) return false;
    this.said.add(key);
    return true;
  }
}
