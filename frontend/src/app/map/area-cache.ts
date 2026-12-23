/** Zone géographique rectangulaire, en degrés. */
export interface Box { south: number; west: number; north: number; east: number }

/** Agrandit une zone de `ratio` de chaque côté : un petit déplacement de la carte reste alors dans la zone déjà chargée. */
export function padBox(box: Box, ratio: number): Box {
  const dLat = (box.north - box.south) * ratio;
  const dLon = (box.east - box.west) * ratio;
  return { south: box.south - dLat, west: box.west - dLon, north: box.north + dLat, east: box.east + dLon };
}

export function boxSpan(box: Box): number {
  return Math.max(box.north - box.south, box.east - box.west);
}

function contains(outer: Box, inner: Box): boolean {
  return outer.south <= inner.south && outer.west <= inner.west && outer.north >= inner.north && outer.east >= inner.east;
}

/**
 * Mémoire courte des zones déjà chargées : déplacer la carte dans une zone connue ne relance aucun appel au serveur.
 * `level` distingue les niveaux de détail (le serveur ne renvoie pas les mêmes lieux à toutes les échelles).
 */
export class AreaCache<T> {
  private entries: { box: Box; level: number; at: number; value: T }[] = [];

  constructor(private readonly ttlMs: number, private readonly max = 12, private readonly now: () => number = Date.now) {}

  find(box: Box, level = 0): T | undefined {
    const limit = this.now() - this.ttlMs;
    this.entries = this.entries.filter((entry) => entry.at >= limit);
    return this.entries.find((entry) => entry.level === level && contains(entry.box, box))?.value;
  }

  put(box: Box, value: T, level = 0): void {
    this.entries.unshift({ box, level, at: this.now(), value });
    this.entries.length = Math.min(this.entries.length, this.max);
  }

  clear(): void {
    this.entries = [];
  }
}
