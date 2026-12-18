import { RouteInfo, TransportMode } from '../core/models';
import { Coord, decodeShape, distance } from '../map/geo';
import { Announcer, spokenDuration } from './announcer';
import { Fix, RouteTracker } from './route-tracker';

// Début réel d'un itinéraire moto calculé par Valhalla à Yaoundé (Rue 1.790 puis Rue Joseph Mballa Eloumdem).
const SHAPE = 'qmslFkjn}T|GnDfSca@fHsOrLuYrCuJjEqPxAeJtAcKx@qF`AkI^cDtByPr@iFxGca@dEmVzBsI|AuEdCuFxF_GvLeHl[iNhRyGrEiBbGyC';
const LINE = decodeShape(SHAPE);

const route = (mode: TransportMode = 'MOTORCYCLE'): RouteInfo => ({
  id: 1, recommended: true, mode, origin: { label: 'Bastos', point: { lat: 3.8935, lon: 11.5094 } },
  destination: { label: 'Fin', point: { lat: LINE.at(-1)![1], lon: LINE.at(-1)![0] } }, distanceM: 900, durationS: 180,
  shape: SHAPE, toll: false, highway: false, ferry: false, alerts: [],
  landmarks: [{ name: 'Marché test', category: 'MARKET', lat: 0, lon: 0, alongM: 420 }],
  steps: [
    { kind: 'START', instruction: 'Conduisez', distanceM: 18, durationS: 6, shapeIndex: 0, voice: 'Conduisez.' },
    { kind: 'LEFT', instruction: 'Tournez à gauche', distanceM: 700, durationS: 140, shapeIndex: 1, voice: 'Tournez à gauche maintenant.', voiceAlert: 'Tournez à gauche.' },
    { kind: 'RIGHT', instruction: 'Tournez à droite', distanceM: 100, durationS: 34, shapeIndex: LINE.length - 3, voice: 'Tournez à droite maintenant.', voiceAlert: 'Tournez à droite.' },
    { kind: 'ARRIVE', instruction: 'Arrivée', distanceM: 0, durationS: 0, shapeIndex: LINE.length - 1, voice: 'Arrivée.' },
  ],
});
const fix = ([lon, lat]: Coord, extra: Partial<Fix> = {}): Fix => ({ lat, lon, accuracy: 8, heading: null, speed: 8, ...extra });

describe('RouteTracker', () => {
  it('décode la ligne et mesure sa longueur', () => {
    expect(LINE[0][1]).toBeCloseTo(3.893481, 6);
    const tracker = new RouteTracker(route());
    expect(tracker.totalM).toBeGreaterThan(500);
  });

  it('fait décroître la distance et la durée restantes jusqu’à l’arrivée', () => {
    const tracker = new RouteTracker(route());
    let previous = Infinity;
    for (const coord of LINE) {
      const progress = tracker.update(fix(coord))!;
      expect(progress.remainingM).toBeLessThanOrEqual(previous + 1);
      previous = progress.remainingM;
    }
    const last = tracker.update(fix(LINE.at(-1)!))!;
    expect(last.arrived).toBe(true);
    expect(last.remainingS).toBe(0);
  });

  it('augmente la distance et le temps quand on fait demi-tour ou qu’on s’écarte, puis les réduit au retour', () => {
    const tracker = new RouteTracker(route());
    const at = (coord: Coord) => tracker.update(fix(coord))!;
    for (const coord of LINE.slice(0, 9)) at(coord);
    const ahead = at(LINE[9]);
    const back = at(LINE[8]);
    expect(back.remainingM).toBeGreaterThan(ahead.remainingM);
    expect(back.remainingS).toBeGreaterThanOrEqual(ahead.remainingS);
    const beside = (gap: number): Coord => [LINE[8][0] + gap, LINE[8][1] + gap];
    const near = at(beside(0.004));
    const far = at(beside(0.008));
    expect(near.remainingM).toBeGreaterThan(back.remainingM);
    expect(far.remainingM).toBeGreaterThan(near.remainingM);
    expect(far.remainingS).toBeGreaterThan(near.remainingS);
    expect(at(beside(0.004)).remainingM).toBeLessThan(far.remainingM);
    expect(at(LINE[8]).remainingM).toBeCloseTo(back.remainingM, 0);
  });

  it('signale une déviation seulement après trois positions éloignées', () => {
    const tracker = new RouteTracker(route());
    tracker.update(fix(LINE[3]));
    const away: Coord = [LINE[3][0] + 0.004, LINE[3][1] + 0.004];
    expect(tracker.update(fix(away))!.offRoute).toBe(false);
    expect(tracker.update(fix(away))!.offRoute).toBe(false);
    expect(tracker.update(fix(away))!.offRoute).toBe(true);
    expect(tracker.update(fix(LINE[4]))!.offRoute).toBe(false);
  });

  it('refuse de guider avec une position trop imprécise', () => {
    expect(new RouteTracker(route()).update(fix(LINE[0], { accuracy: 500 }))).toBeNull();
  });

  it('affiche la position réelle, pas le tracé, quand on quitte la route', () => {
    const tracker = new RouteTracker(route());
    const away: Coord = [LINE[3][0] + 0.004, LINE[3][1]];
    const progress = tracker.update(fix(away))!;
    expect(distance([progress.position.lon, progress.position.lat], away)).toBeLessThan(1);
  });
});

/** Intl place des espaces insécables entre le nombre et l'unité. */
const plain = (text: string) => text.replace(/\s/g, ' ');

describe('Announcer', () => {
  const i18n = { lang: () => 'fr', t: (key: string, params: Record<string, unknown> = {}) => `${key}${JSON.stringify(params)}` };

  it('dit les durées en toutes lettres', () => {
    expect(plain(spokenDuration('fr', 720))).toBe('12 minutes');
    expect(plain(spokenDuration('fr', 3900))).toBe('1 heure 5 minutes');
    expect(plain(spokenDuration('en', 20))).toBe('1 minute');
  });

  it('indique la longueur d’une longue ligne droite, une seule fois', () => {
    const announcer = new Announcer(route('CAR'), i18n as never);
    const progress = { stepIndex: 2, toStepM: 2450, alongM: 5000 } as never;
    expect(announcer.next(progress).map(plain)).toEqual(['voice.continue{"distance":"2,5 kilomètres"}']);
    expect(announcer.next(progress)).toEqual([]);
  });

  it('annonce la manœuvre de loin, de près, puis sur place, une seule fois chacune, et le repère', () => {
    const info = route();
    const tracker = new RouteTracker(info);
    const announcer = new Announcer(info, i18n as never);
    const said: string[] = [];
    for (let i = 1; i < LINE.length; i++) {
      for (let t = 0; t < 1; t += 0.1) {
        const at: Coord = [LINE[i - 1][0] + t * (LINE[i][0] - LINE[i - 1][0]), LINE[i - 1][1] + t * (LINE[i][1] - LINE[i - 1][1])];
        said.push(...announcer.next(tracker.update(fix(at))!));
      }
    }
    expect(new Set(said).size).toBe(said.length);
    const right = said.filter((phrase) => phrase.includes('droite'));
    expect(right).toHaveLength(3);
    expect(right[0]).toContain('"meters":300');
    expect(right[0]).toContain('tournez à droite');
    expect(right[2]).toBe('Tournez à droite maintenant.');
    expect(said.some((phrase) => phrase.startsWith('voice.landmark'))).toBe(true);
  });
});
