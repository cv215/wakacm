import { RouteInfo } from '../core/models';
import { chooseStops } from './route-places';

/** Ligne droite d'environ 11 km vers l'est, encodée en précision 6. */
const encode = (value: number) => {
  let rest = value < 0 ? ~(value << 1) : value << 1;
  let text = '';
  for (; rest >= 0x20; rest >>= 5) text += String.fromCharCode((0x20 | (rest & 0x1f)) + 63);
  return text + String.fromCharCode(rest + 63);
};
const route = {
  id: 1, mode: 'CAR', distanceM: 11_100, durationS: 1200, landmarks: [], alerts: [],
  shape: encode(4_000_000) + encode(9_700_000) + encode(0) + encode(50_000) + encode(0) + encode(50_000),
  origin: { label: 'Ma position', point: { lat: 4, lon: 9.7 } }, destination: { label: 'Bonapriso, Douala I', point: { lat: 4, lon: 9.8 } },
  steps: [
    { kind: 'START', street: 'Rue A', distanceM: 5550, durationS: 600, shapeIndex: 0, instruction: '', voice: '' },
    { kind: 'LEFT', street: 'Boulevard B', distanceM: 5550, durationS: 600, shapeIndex: 1, instruction: '', voice: '' },
    { kind: 'ARRIVE', distanceM: 0, durationS: 0, shapeIndex: 2, instruction: '', voice: '' },
  ],
} as unknown as RouteInfo;
const place = (name: string, lon: number, lat = 4, weight = 3) => ({ name, lon, lat, weight, category: 'NEIGHBORHOOD', corridorM: 350 });

describe('chooseStops', () => {
  it('garde les lieux du trajet, dans l’ordre, avec leur distance, leur heure et leur rue', () => {
    const stops = chooseStops(route, [place('Akwa', 9.775), place('Loin', 9.75, 4.02), place('Deido', 9.725)]);
    expect(stops.map(({ name, street }) => [name, street])).toEqual([['Deido', 'Rue A'], ['Akwa', 'Boulevard B']]);
    expect(stops[1].alongM / 1000).toBeCloseTo(8.3, 1);
    expect(stops[1].afterS).toBe(900);
  });

  it('écarte les doublons, la destination et les lieux trop rapprochés', () => {
    const stops = chooseStops(route, [place('Deido', 9.725), place('Déido', 9.75), place('Bonapriso', 9.78), place('Station', 9.7255, 4, 0)]);
    expect(stops.map(({ name }) => name)).toEqual(['Deido']);
  });

  it('se rabat sur les rues principales sans données de carte', () => {
    expect(chooseStops(route, []).map(({ name }) => name)).toEqual(['Rue A', 'Boulevard B']);
  });
});
