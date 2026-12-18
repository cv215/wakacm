import type { RequestParameters } from 'maplibre-gl';
import { Bounds, Coord, distance } from './geo';

/**
 * Cartes hors connexion. Les tuiles téléchargées sont rangées dans le stockage Cache du navigateur et servies en
 * priorité ; sinon la carte interroge le réseau. OpenFreeMap diffuse des données OpenStreetMap sans clé d'API.
 */
export const TILE_HOST = 'https://tiles.openfreemap.org/';
export const PROTOCOL = 'wakacm';
const CACHE_PREFIX = 'wakacm-map-';
const SHARED_CACHE = CACHE_PREFIX + 'shared';
const MIN_ZOOM = 5;
export const MAX_ZOOM = 14;

/** Plan routier détaillé ; les thèmes clair et sombre en sont tirés (voir map-style.ts). */
export const STYLE_URL = `${TILE_HOST}styles/liberty`;

/** Les adresses de tuiles changent à chaque mise à jour des données : on les indexe seulement par z/x/y. */
export function cacheKey(url: string): string {
  const tile = /\/planet\/[^/]+\/(\d+)\/(\d+)\/(\d+)\.pbf/.exec(url);
  return tile ? `${TILE_HOST}offline/${tile[1]}/${tile[2]}/${tile[3]}` : url;
}

export async function fetchResource(url: string, signal?: AbortSignal): Promise<ArrayBuffer> {
  const isTile = cacheKey(url) !== url;
  const cached = () => ('caches' in globalThis ? caches.match(cacheKey(url)) : Promise.resolve(undefined));
  if (isTile) {
    const hit = await cached();
    if (hit) return hit.arrayBuffer();
  }
  try {
    const response = await fetch(url, { signal });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.arrayBuffer();
  } catch (error) {
    const hit = signal?.aborted ? undefined : await cached();
    if (hit) return hit.arrayBuffer();
    throw error;
  }
}

/** Gestionnaire du protocole « wakacm:// » enregistré auprès de MapLibre. */
export async function mapProtocol(params: RequestParameters, abort: AbortController): Promise<{ data: unknown }> {
  const buffer = await fetchResource(params.url.replace(`${PROTOCOL}://`, TILE_HOST), abort.signal);
  return { data: params.type === 'json' ? JSON.parse(new TextDecoder().decode(buffer)) : buffer };
}

export type Tile = [z: number, x: number, y: number];

export function tilesFor(bounds: Bounds, zoom: number): Tile[] {
  const n = 2 ** zoom;
  const x = (lon: number) => Math.min(n - 1, Math.max(0, Math.floor(((lon + 180) / 360) * n)));
  const y = (lat: number) => {
    const r = (lat * Math.PI) / 180;
    return Math.min(n - 1, Math.max(0, Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n)));
  };
  const tiles: [number, number, number][] = [];
  for (let i = x(bounds.west); i <= x(bounds.east); i++) {
    for (let j = y(bounds.north); j <= y(bounds.south); j++) tiles.push([zoom, i, j]);
  }
  return tiles;
}

/** Bande de carte de part et d'autre d'une route, à chaque niveau de détail. */
const CORRIDOR_DEG = 0.004;

export function corridorTiles(line: Coord[], zooms: number[]): Tile[] {
  const tiles = new Map<string, Tile>();
  const add = ([lon, lat]: Coord, margin: number) => {
    const around = { south: lat - margin, north: lat + margin, west: lon - margin, east: lon + margin };
    for (const zoom of zooms) for (const tile of tilesFor(around, zoom)) tiles.set(tile.join(), tile);
  };
  line.forEach((point, i) => {
    const from = line[i - 1] ?? point;
    const parts = Math.ceil(distance(from, point) / 400) || 1;
    for (let j = 1; j <= parts; j++) add([from[0] + ((point[0] - from[0]) * j) / parts, from[1] + ((point[1] - from[1]) * j) / parts], CORRIDOR_DEG);
  });
  return [...tiles.values()];
}

export const routeZooms = Array.from({ length: MAX_ZOOM - MIN_ZOOM + 1 }, (_, i) => MIN_ZOOM + i);

/** Ajoute les niveaux de détail un par un, sans dépasser la limite de tuiles. */
export function planDownload(bounds: Bounds, maxTiles: number): { tiles: [number, number, number][]; maxZoom: number } {
  let tiles: [number, number, number][] = [];
  let maxZoom = MIN_ZOOM - 1;
  for (let zoom = MIN_ZOOM; zoom <= MAX_ZOOM; zoom++) {
    const level = tilesFor(bounds, zoom);
    if (tiles.length + level.length > maxTiles) break;
    tiles = tiles.concat(level);
    maxZoom = zoom;
  }
  return { tiles, maxZoom };
}

async function put(cache: Cache, url: string, signal: AbortSignal): Promise<number> {
  const response = await fetch(url, { signal });
  // 204 et 404 : tuile vide (mer, zone sans donnée). Ce n'est pas un échec.
  if (response.status === 204 || response.status === 404) return 0;
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const buffer = await response.arrayBuffer();
  await cache.put(cacheKey(url), new Response(buffer));
  return buffer.byteLength;
}

/** Styles, polices et icônes communs à toutes les zones. */
async function storeSharedAssets(signal: AbortSignal): Promise<string> {
  const cache = await caches.open(SHARED_CACHE);
  await put(cache, STYLE_URL, signal);
  const { sprite, layers } = JSON.parse(new TextDecoder().decode(await fetchResource(STYLE_URL, signal))) as {
    sprite: string; layers: { layout?: { 'text-font'?: string[] } }[];
  };
  const fonts = new Set(layers.flatMap(({ layout }) => layout?.['text-font']?.join(',') ?? []));
  // Pictogrammes et polices ne changent pas : on ne les reprend que s'ils manquent.
  const keep = async (url: string) => {
    if (!(await cache.match(url))) await put(cache, url, signal);
  };
  for (const suffix of ['.json', '.png', '@2x.json', '@2x.png']) await keep(sprite + suffix);
  for (const font of fonts) {
    // Latin, latin étendu (langues camerounaises) et ponctuation : une seule plage absente effacerait des noms.
    for (const range of ['0-255', '256-511', '512-767', '768-1023', '7680-7935', '8192-8447']) {
      await keep(`${TILE_HOST}fonts/${encodeURIComponent(font)}/${range}.pbf`);
    }
  }
  await put(cache, `${TILE_HOST}planet`, signal);
  const planet = JSON.parse(new TextDecoder().decode(await fetchResource(`${TILE_HOST}planet`, signal))) as { tiles: string[] };
  return planet.tiles[0];
}

export async function downloadZone(
  id: string, bounds: Bounds, maxTiles: number, signal: AbortSignal, onProgress: (done: number, total: number) => void, parallel = 6,
): Promise<{ bytes: number; tiles: number; maxZoom: number }> {
  const plan = planDownload(bounds, maxTiles);
  return { bytes: await downloadTiles(id, plan.tiles, signal, onProgress, parallel), tiles: plan.tiles.length, maxZoom: plan.maxZoom };
}

/** Range les tuiles dans la zone et renvoie le poids ajouté. Ce qui est déjà sur l'appareil n'est pas retéléchargé. */
export async function downloadTiles(
  id: string, tiles: Tile[], signal: AbortSignal, onProgress: (done: number, total: number) => void = () => undefined, parallel = 6,
): Promise<number> {
  const template = await storeSharedAssets(signal);
  const cache = await caches.open(CACHE_PREFIX + id);
  const queue = [...tiles];
  let done = 0;
  let bytes = 0;
  const store = async ([z, x, y]: Tile): Promise<number> => {
    const url = template.replace('{z}', `${z}`).replace('{x}', `${x}`).replace('{y}', `${y}`);
    if (await cache.match(cacheKey(url))) return 0;
    // Chaque zone garde sa copie : supprimer l'une n'abîme pas l'autre.
    const elsewhere = await caches.match(cacheKey(url));
    if (!elsewhere) return put(cache, url, signal);
    const buffer = await elsewhere.arrayBuffer();
    await cache.put(cacheKey(url), new Response(buffer));
    return buffer.byteLength;
  };
  const worker = async () => {
    for (let tile = queue.pop(); tile; tile = queue.pop()) {
      signal.throwIfAborted();
      const added = await store(tile); // Pas de « bytes += await » : les tâches parallèles s'écraseraient.
      bytes += added;
      onProgress(++done, tiles.length);
    }
  };
  await Promise.all(Array.from({ length: parallel }, worker));
  return bytes;
}

export const deleteZone = (id: string): Promise<boolean> => caches.delete(CACHE_PREFIX + id);
