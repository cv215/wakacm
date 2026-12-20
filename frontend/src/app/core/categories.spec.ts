import { describe, expect, it } from 'vitest';
import { categoryOf } from './categories';

describe('categoryOf', () => {
  it('un type de lieu propose les lieux proches', () => {
    const cases: [string, string][] = [
      ['pharmacie', 'PHARMACY'], ['Pharma', 'PHARMACY'], ['pharmacie de garde', 'PHARMACY'], ['phrmacie', 'PHARMACY'],
      ['Hôpital', 'HOSPITAL'], ['restaurant près de moi', 'RESTAURANT'], ['resto', 'RESTAURANT'], ['restaurent', 'RESTAURANT'],
      ['boutique', 'SHOP'], ['station service', 'FUEL'], ['hôtel', 'HOTEL'], ['marché', 'MARKET'],
      ['supermarché', 'SUPERMARKET'], ['super marché', 'SUPERMARKET'], ['chefferie', 'CHIEFDOM'], ['Lamidat', 'CHIEFDOM'],
      ['carrefour', 'CROSSROADS'], ['rond-point', 'CROSSROADS'], ['université', 'UNIVERSITY'], ['école', 'SCHOOL'],
      ['nearest pharmacy', 'PHARMACY'],
    ];
    for (const [text, category] of cases) expect(categoryOf(text), text).toBe(category);
  });

  it('un nom précis reste une recherche de lieu', () => {
    for (const text of ['pharmacie bastos', 'Hôtel du Marché', 'Akwa Palace', 'carrefour Warda', 'chefferie Bafou', 'ph', '']) {
      expect(categoryOf(text), text).toBeNull();
    }
  });
});
