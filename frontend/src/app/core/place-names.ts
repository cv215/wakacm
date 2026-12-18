import { Place } from './models';

export const fullName = (place: Place): string => {
  const city = place.detail?.split(', ').find((part) => part && part !== place.name && !part.startsWith('Région'));
  return place.source === 'OSM' && city ? `${place.name}, ${city}` : place.name;
};

export const shortName = (label: string): string => label.split(',')[0].trim();
