import { Place } from './models';

export const fullName = (place: Place): string => {
  const city = place.detail?.split(', ').find((part) => part && part !== place.name && !part.startsWith('Région'));
  return place.source === 'OSM' && city ? `${place.name}, ${city}` : place.name;
};

export const shortName = (label: string): string => label.split(',')[0].trim();

export interface Part {
  text: string;
  hit: boolean;
}

const plain = (text: string): string => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/**
 * Découpe un texte pour montrer en gras les mots tapés (« ngous » dans « Laverie Sawa, Ngousso »), sans tenir compte
 * des accents ni des majuscules. Seuls les débuts de mot comptent, comme côté serveur.
 */
export const highlight = (text: string, query: string): Part[] => {
  const words = plain(query).split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 2);
  if (!text || !words.length) return [{ text, hit: false }];
  // La normalisation garde une lettre par lettre (les accents retirés étaient des signes à part) : on la refait par
  // caractère pour que les positions restent celles du texte affiché.
  const chars = [...text];
  const flat = chars.map((c) => plain(c));
  const marks = new Array<boolean>(chars.length).fill(false);
  for (let i = 0; i < chars.length; i++) {
    if (i > 0 && /[\p{L}\p{N}]/u.test(flat[i - 1])) continue;
    for (const word of words) {
      if (flat.slice(i, i + word.length).join('') === word) marks.fill(true, i, i + word.length);
    }
  }
  const parts: Part[] = [];
  chars.forEach((c, i) => {
    const last = parts[parts.length - 1];
    if (last && last.hit === marks[i]) last.text += c;
    else parts.push({ text: c, hit: marks[i] });
  });
  return parts;
};
