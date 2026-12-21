/** Horaires d'un lieu, à l'heure du Cameroun (« HH:mm »). Les deux vides : horaires inconnus (domicile, lieu ancien). */
export interface OpeningHours { openingTime?: string | null; closingTime?: string | null }

/** État d'un lieu à un instant donné : ouvert ou fermé, et l'heure du prochain changement. */
export interface OpenState { open: boolean; allDay: boolean; next: string }

/** Le Cameroun est à UTC+1 toute l'année : l'état ne dépend pas du fuseau de l'appareil. */
const CAMEROON_OFFSET_MIN = 60;

const minutes = (time: string): number => {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
};

/** Minutes écoulées depuis minuit, heure du Cameroun. */
export function cameroonMinutes(now: Date): number {
  return (now.getUTCHours() * 60 + now.getUTCMinutes() + CAMEROON_OFFSET_MIN) % (24 * 60);
}

/**
 * Ouvert ou fermé maintenant. Ouverture égale à la fermeture : ouvert 24 h/24. Fermeture avant l'ouverture : le lieu
 * ferme après minuit (18:00 – 02:00). Sans horaires, null : rien n'est affiché plutôt qu'un état inventé.
 */
export function openState(hours: OpeningHours, now = new Date()): OpenState | null {
  const { openingTime, closingTime } = hours;
  if (!openingTime || !closingTime) return null;
  const from = minutes(openingTime);
  const to = minutes(closingTime);
  if (from === to) return { open: true, allDay: true, next: '' };
  const at = cameroonMinutes(now);
  const open = from < to ? at >= from && at < to : at >= from || at < to;
  return { open, allDay: false, next: open ? closingTime : openingTime };
}
