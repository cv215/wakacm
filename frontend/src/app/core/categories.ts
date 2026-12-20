import { I18n } from './i18n/i18n.service';

// Recherche par type de lieu : « pharmacie », « resto », « boutique »… On propose alors les lieux de ce type les plus
// proches de la personne, comme la page « À proximité ». Même règle que `core/categories.dart` de l'application.

/** Mots qui désignent chaque catégorie, en français et en anglais, sans accents. */
const WORDS: Record<string, string[]> = {
  PHARMACY: ['pharmacie', 'pharmacies', 'pharmacy', 'medicament', 'medicaments', 'drugstore'],
  HOSPITAL: ['hopital', 'hopitaux', 'hospital', 'clinique', 'cliniques', 'clinic', 'dispensaire', 'urgences'],
  FUEL: ['station', 'stations', 'essence', 'carburant', 'fuel', 'petrol', 'gas', 'gasoil'],
  RESTAURANT: ['restaurant', 'restaurants', 'resto', 'restau', 'maquis', 'manger', 'snack', 'fastfood', 'food'],
  HOTEL: ['hotel', 'hotels', 'auberge', 'auberges', 'motel', 'logement', 'lodge'],
  MARKET: ['marche', 'marches', 'market'],
  SUPERMARKET: ['supermarche', 'supermarches', 'supermarket', 'supermarkets', 'hypermarche', 'superette'],
  CHIEFDOM: ['chefferie', 'chefferies', 'lamidat', 'lamido', 'sultanat', 'chiefdom', 'chieftaincy'],
  CROSSROADS: ['carrefour', 'carrefours', 'crossroads', 'junction', 'intersection', 'rondpoint'],
  SHOP: ['boutique', 'boutiques', 'shop', 'shops', 'magasin', 'magasins', 'store', 'alimentation', 'epicerie',
    'quincaillerie', 'commerce', 'commerces', 'shopping'],
  GARAGE: ['garage', 'garages', 'mecanicien', 'mecanique', 'mechanic', 'vulcanisateur'],
  SCHOOL: ['ecole', 'ecoles', 'school', 'schools', 'lycee', 'college'],
  UNIVERSITY: ['universite', 'universites', 'university', 'fac', 'faculte', 'campus'],
  ADMINISTRATION: ['mairie', 'prefecture', 'commissariat', 'gendarmerie', 'administration', 'police', 'townhall'],
  MONUMENT: ['monument', 'monuments', 'memorial'],
  TOURISM: ['tourisme', 'touristique', 'musee', 'museum', 'attraction'],
};

/** Mots qui accompagnent la catégorie sans rien préciser : « une pharmacie près de moi ». */
const FILLER = new Set([
  'la', 'le', 'les', 'l', 'un', 'une', 'des', 'de', 'du', 'd', 'a', 'au', 'aux', 'en', 'pres', 'proche', 'proches', 'moi',
  'ici', 'autour', 'proximite', 'plus', 'the', 'near', 'me', 'nearby', 'nearest', 'closest', 'around', 'of', 'service',
  'garde', 'ouverte', 'ouvert', 'open',
]);

const fold = (text: string): string => text.normalize('NFD').replace(/\p{M}+/gu, '').toLowerCase().replace(/œ/g, 'oe');

/**
 * Catégorie demandée par le texte tapé, ou null s'il s'agit d'un nom de lieu.
 *
 * « pharma », « pharmacie de garde », « restaurant près de moi », « phrmacie » → une catégorie ;
 * « pharmacie bastos » ou « hôtel du marché » → null : la personne cherche un lieu précis.
 */
export function categoryOf(text: string): string | null {
  // « super marché », « rond-point » : un seul mot pour la recherche.
  const joined = fold(text).replace(/super[\s-]+march/g, 'supermarch').replace(/rond[\s-]+point/g, 'rondpoint');
  const tokens = joined.split(/[^a-z0-9]+/).filter(Boolean);
  if (!tokens.length) return null;
  let found: string | null = null;
  for (const [index, token] of tokens.entries()) {
    const category = match(token, index === tokens.length - 1);
    if (category) {
      // Deux catégories différentes : le texte est un nom propre (« Hôtel du Marché »).
      if (found && found !== category && !FILLER.has(token)) return null;
      found ??= category;
    } else if (!FILLER.has(token)) {
      return null;
    }
  }
  return found;
}

function match(token: string, typing: boolean): string | null {
  for (const [category, words] of Object.entries(WORDS)) {
    for (const word of words) {
      if (token === word) return category;
      // En cours de frappe : « pharma » annonce déjà une pharmacie.
      if (typing && token.length >= 4 && word.length > token.length && word.startsWith(token)) return category;
    }
  }
  // Une lettre oubliée, en trop ou changée (« phrmacie », « restaurent ») : on comprend quand même.
  if (token.length >= 5) {
    for (const [category, words] of Object.entries(WORDS)) {
      if (words.some((word) => word.length >= 5 && oneEdit(token, word))) return category;
    }
  }
  return null;
}

function oneEdit(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0, j = 0, edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++edits > 1) return false;
    if (a.length > b.length) i++;
    else if (a.length < b.length) j++;
    else { i++; j++; }
  }
  return edits + (a.length - i) + (b.length - j) <= 1;
}

/** Nom court d'une catégorie pour les boutons et les titres. */
export const categoryLabel = (i18n: I18n, category: string): string =>
  category === 'SHOP' ? i18n.t('nearby.shop') : i18n.code('category', category);
