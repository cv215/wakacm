import { AreaCache, padBox } from './area-cache';
import { clusterByPixels } from './cluster';

describe('AreaCache', () => {
  const box = { south: 4, west: 9.6, north: 4.1, east: 9.7 };

  it('réutilise une zone chargée quand la carte reste à l’intérieur, au même niveau de détail', () => {
    let now = 0;
    const cache = new AreaCache<string>(60_000, 12, () => now);
    cache.put(padBox(box, 0.25), 'lieux', 3);
    expect(cache.find({ south: 4.01, west: 9.61, north: 4.11, east: 9.71 }, 3)).toBe('lieux');
    expect(cache.find(box, 2)).toBeUndefined();
    expect(cache.find({ south: 4.2, west: 9.6, north: 4.3, east: 9.7 }, 3)).toBeUndefined();
    now = 61_000;
    expect(cache.find(box, 3)).toBeUndefined();
  });
});

describe('clusterByPixels', () => {
  const at = (x: number, y: number) => ({ x, y });

  it('regroupe les points voisins et garde seuls les points isolés', () => {
    const groups = clusterByPixels([at(1, 1), at(10, 12), at(200, 200)], (p) => p, 50);
    expect(groups.map((g) => g.length).sort()).toEqual([1, 2]);
  });

  it('élargit la grille pour ne jamais dépasser le nombre de marqueurs autorisé', () => {
    const points = Array.from({ length: 400 }, (_, i) => at((i % 20) * 60, Math.floor(i / 20) * 60));
    expect(clusterByPixels(points, (p) => p, 50, 30).length).toBeLessThanOrEqual(30);
  });
});
