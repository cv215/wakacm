export interface ScreenPoint { x: number; y: number }

/**
 * Regroupe les points proches à l'écran (grille de `cell` pixels) : des dizaines de marqueurs superposés
 * deviennent une seule pastille chiffrée, lisible et légère à afficher.
 * Si les groupes restent plus nombreux que `max`, la grille s'élargit jusqu'à tenir dans la limite.
 */
export function clusterByPixels<T>(items: readonly T[], project: (item: T) => ScreenPoint, cell: number, max = Infinity): T[][] {
  const screen = items.map((item) => ({ item, at: project(item) }));
  for (let size = cell; ; size *= 1.5) {
    const groups = new Map<string, T[]>();
    for (const { item, at } of screen) {
      const key = `${Math.floor(at.x / size)}:${Math.floor(at.y / size)}`;
      const group = groups.get(key);
      if (group) group.push(item);
      else groups.set(key, [item]);
    }
    if (groups.size <= max || size > 4096) return [...groups.values()];
  }
}
