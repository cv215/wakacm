/**
 * Service de taxi proposé quand l'itinéraire est en voiture (personne sans véhicule).
 * Ouimoon n'a pas encore d'application publiée sur les stores ni de lien profond : on ouvre son site.
 * Quand un lien Play Store ou un lien qui accepte la destination existera, il suffira de le changer ici.
 */
export const TAXI = { name: 'Ouimoon', url: 'https://ouimoon.com' } as const;

/**
 * Lien vers Ouimoon avec le trajet : nom et position de la destination, et position de départ.
 * Ouimoon doit lire ces paramètres pour remplir sa destination (voir docs/OUIMOON.md) ; tant qu'il ne le fait pas,
 * ils sont simplement ignorés et la destination copiée reste à coller.
 */
export function taxiLink(destination: { label: string; point: { lat: number; lon: number } }, origin?: { lat: number; lon: number } | null): string {
  const url = new URL(TAXI.url);
  url.searchParams.set('source', 'mywakacm');
  url.searchParams.set('dest_name', destination.label);
  url.searchParams.set('dest_lat', destination.point.lat.toFixed(6));
  url.searchParams.set('dest_lon', destination.point.lon.toFixed(6));
  if (origin) {
    url.searchParams.set('from_lat', origin.lat.toFixed(6));
    url.searchParams.set('from_lon', origin.lon.toFixed(6));
  }
  return url.toString();
}

/** Clé du stockage local : la personne a demandé de ne plus lui proposer le taxi. */
export const TAXI_SKIP = 'taxi.skip';
