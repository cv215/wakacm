import { LatLon } from '../core/models';

export type Coord = [lon: number, lat: number];

const RADIUS = 6_371_000;
const rad = (degrees: number) => (degrees * Math.PI) / 180;

export function distance(a: Coord, b: Coord): number {
  const dLat = rad(b[1] - a[1]);
  const dLon = rad(b[0] - a[0]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLon / 2) ** 2;
  return 2 * RADIUS * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function bearing(a: Coord, b: Coord): number {
  const dLon = rad(b[0] - a[0]);
  const y = Math.sin(dLon) * Math.cos(rad(b[1]));
  const x = Math.cos(rad(a[1])) * Math.sin(rad(b[1])) - Math.sin(rad(a[1])) * Math.cos(rad(b[1])) * Math.cos(dLon);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

/** Polyline encodée, précision 6 (Valhalla). */
export function decodeShape(encoded: string): Coord[] {
  const coords: Coord[] = [];
  let index = 0;
  let lat = 0;
  let lon = 0;
  const next = () => {
    let shift = 0;
    let result = 0;
    let byte: number;
    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);
    return result & 1 ? ~(result >> 1) : result >> 1;
  };
  while (index < encoded.length) {
    lat += next();
    lon += next();
    coords.push([lon / 1e6, lat / 1e6]);
  }
  return coords;
}

export interface Bounds { south: number; west: number; north: number; east: number }

/** Emprise du Cameroun. */
export const CAMEROON: Bounds = { south: 1.6, west: 8.3, north: 13.2, east: 16.3 };

export const inCameroon = ({ lat, lon }: LatLon) =>
  lat >= CAMEROON.south && lat <= CAMEROON.north && lon >= CAMEROON.west && lon <= CAMEROON.east;

export const toCoord = ({ lat, lon }: LatLon): Coord => [lon, lat];
