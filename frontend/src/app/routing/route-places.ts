import { VectorTile } from '@mapbox/vector-tile';
import Pbf from 'pbf';
import { Lang, LatLon, RouteInfo } from '../core/models';
import { decodeShape } from '../map/geo';
import { TILE_HOST, corridorTiles, fetchResource } from '../map/offline-tiles';
import { RouteTracker } from '../navigation/route-tracker';

/** Lieu traversé ou longé, situé sur le trajet. `category` suit les codes « category.* » des traductions. */
export interface RouteStop extends LatLon { name: string; category: string; alongM: number; afterS: number; street?: string }

interface Candidate extends LatLon { name: string; category: string; corridorM: number; weight: number }

/** Écart toléré avec la route et importance, selon la taille du lieu. */
const PLACES: Record<string, [category: string, corridorM: number, weight: number]> = {
  city: ['CITY', 2500, 5], town: ['CITY', 1200, 4], suburb: ['NEIGHBORHOOD', 500, 3], quarter: ['NEIGHBORHOOD', 500, 3],
  neighbourhood: ['NEIGHBORHOOD', 250, 2], village: ['VILLAGE', 600, 2], hamlet: ['VILLAGE', 400, 1],
};
/** Repères qui servent vraiment à s'orienter. */
const POINTS: Record<string, string> = {
  marketplace: 'MARKET', hospital: 'HOSPITAL', station: 'TRANSPORT', bus_station: 'TRANSPORT', university: 'UNIVERSITY',
  fuel: 'FUEL', townhall: 'ADMINISTRATION',
};
const POINT_CORRIDOR_M = 60;
const MAX_STOPS = 16;
const MAX_TILES = 48;

/** Quartiers, villages et repères le long du trajet, du départ à l'arrivée, lus dans les tuiles de la carte. */
export async function placesAlong(route: RouteInfo, lang: Lang, signal?: AbortSignal): Promise<RouteStop[]> {
  const zoom = route.distanceM <= 15_000 ? 14 : route.distanceM <= 60_000 ? 13 : route.distanceM <= 150_000 ? 12 : 11;
  let found: Candidate[] = [];
  try {
    const planet = JSON.parse(new TextDecoder().decode(await fetchResource(`${TILE_HOST}planet`, signal))) as { tiles: string[] };
    const tiles = await Promise.all(corridorTiles(decodeShape(route.shape), [zoom]).slice(0, MAX_TILES).map(([z, x, y]) =>
      // Une tuile absente (hors connexion) prive seulement de ses lieux.
      fetchResource(planet.tiles[0].replace('{z}', `${z}`).replace('{x}', `${x}`).replace('{y}', `${y}`), signal)
        .then((buffer) => readTile(buffer, z, x, y, lang)).catch(() => [])));
    found = tiles.flat();
  } catch {
    // Sans carte, il reste les repères WAKACM et les rues principales.
  }
  return chooseStops(route, found);
}

/** Retient les lieux réellement sur le trajet, espacés et dans l'ordre ; à défaut, les rues principales. */
export function chooseStops(route: RouteInfo, found: Candidate[]): RouteStop[] {
  const line = new RouteTracker(route);
  const known = route.landmarks.map((l): Candidate => ({ ...l, corridorM: 500, weight: 4 }));
  const margin = Math.min(150, line.totalM * 0.05);
  const candidates = [...known, ...found].map((place) => ({ place, spot: line.locate(place) }))
    .filter(({ place, spot }) => spot.offsetM <= place.corridorM && spot.alongM > margin && spot.alongM < line.totalM - margin)
    .sort((a, b) => b.place.weight - a.place.weight || a.spot.offsetM - b.spot.offsetM);
  const gap = line.totalM / (MAX_STOPS * 1.5);
  const ends = [route.origin.label, route.destination.label].map((label) => normal(label.split(',')[0]));
  const kept: RouteStop[] = [];
  for (const { place, spot } of candidates) {
    if (kept.length === MAX_STOPS) break;
    const name = normal(place.name);
    if (ends.includes(name) || kept.some((stop) => normal(stop.name) === name || Math.abs(stop.alongM - spot.alongM) < gap)) continue;
    kept.push({ name: place.name, category: place.category, ...spot.at, alongM: spot.alongM, afterS: spot.afterS, street: spot.street });
  }
  return (kept.length ? kept : mainStreets(route, line)).sort((a, b) => a.alongM - b.alongM);
}

function mainStreets(route: RouteInfo, line: RouteTracker): RouteStop[] {
  const seen = new Set<string>();
  return route.steps.filter((step) => step.street && !seen.has(step.street) && seen.add(step.street))
    .sort((a, b) => b.distanceM - a.distanceM).slice(0, MAX_STOPS).map((step) => {
      const [lon, lat] = line.coords[Math.min(step.shapeIndex, line.coords.length - 1)];
      const spot = line.locate({ lat, lon });
      return { name: step.street!, category: 'STREET', lat, lon, alongM: spot.alongM, afterS: spot.afterS };
    });
}

function readTile(buffer: ArrayBuffer, z: number, x: number, y: number, lang: Lang): Candidate[] {
  const { layers } = new VectorTile(new Pbf(buffer));
  const found: Candidate[] = [];
  const read = (layer: string, describe: (properties: Record<string, unknown>) => [string, number, number] | undefined) => {
    for (let i = 0; i < (layers[layer]?.length ?? 0); i++) {
      const feature = layers[layer].feature(i);
      const name = feature.properties[`name:${lang}`] ?? feature.properties['name'];
      const kind = describe(feature.properties);
      if (!kind || typeof name !== 'string') continue;
      const geometry = feature.toGeoJSON(x, y, z).geometry;
      if (geometry.type !== 'Point') continue;
      const [category, corridorM, weight] = kind;
      found.push({ name, category, corridorM, weight, lon: geometry.coordinates[0], lat: geometry.coordinates[1] });
    }
  };
  // Sur un trajet urbain, « vous traversez Douala » n'apprend rien, et les « towns » sont de grands quartiers (Deido).
  read('place', ({ class: kind }) => (z < 14 ? PLACES[kind as string] : kind === 'city' ? undefined : PLACES[kind === 'town' ? 'suburb' : (kind as string)]));
  read('poi', ({ subclass }) => (POINTS[subclass as string] ? [POINTS[subclass as string], POINT_CORRIDOR_M, subclass === 'fuel' ? 0 : 1] : undefined));
  return found;
}

const normal = (name: string) => name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
