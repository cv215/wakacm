import { cacheKey, corridorTiles, planDownload, tilesFor } from './offline-tiles';

const YAOUNDE = { south: 3.7567, west: 11.4067, north: 3.9767, east: 11.6267 };

describe('Cartes hors connexion', () => {
  it('calcule la tuile de Yaoundé', () => {
    expect(tilesFor({ south: 3.866, west: 11.516, north: 3.866, east: 11.516 }, 10)).toEqual([[10, 544, 500]]);
  });

  it('couvre une ville avec tout le détail, dans la limite', () => {
    const plan = planDownload(YAOUNDE, 3000);
    expect(plan.maxZoom).toBe(14);
    expect(plan.tiles.length).toBeLessThan(250);
  });

  it('réduit le détail d’une grande zone au lieu de dépasser la limite', () => {
    const plan = planDownload({ south: 2, west: 9, north: 12, east: 16 }, 3000);
    expect(plan.tiles.length).toBeLessThanOrEqual(3000);
    expect(plan.maxZoom).toBeLessThan(14);
  });

  it('suit la route sans trou, même entre deux points éloignés', () => {
    const tiles = corridorTiles([[11.4, 3.866], [11.6, 3.866]], [14]);
    const columns = new Set(tiles.map(([, x]) => x));
    expect(columns.size).toBe(Math.max(...columns) - Math.min(...columns) + 1);
    expect(tiles.length).toBeLessThan(40);
  });

  it('retrouve une tuile après une mise à jour des données', () => {
    const url = (version: string) => `https://tiles.openfreemap.org/planet/${version}/14/8715/8015.pbf`;
    expect(cacheKey(url('20261214_190122_pt'))).toBe(cacheKey(url('20270101_000000_pt')));
  });
});
