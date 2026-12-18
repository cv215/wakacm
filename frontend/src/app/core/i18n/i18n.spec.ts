import { REPORT_TYPES, LANDMARK_CATEGORIES } from '../models';
import { en } from './en';
import { fr } from './fr';

const params = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort();

describe('Traductions', () => {
  it('contiennent les mêmes variables en français et en anglais', () => {
    for (const key of Object.keys(fr) as (keyof typeof fr)[]) expect(params(en[key]), key).toEqual(params(fr[key]));
  });

  it('couvrent tous les types de signalement et toutes les catégories', () => {
    for (const type of REPORT_TYPES) expect(fr).toHaveProperty([`reportType.${type}`]);
    for (const category of LANDMARK_CATEGORIES) expect(fr).toHaveProperty([`category.${category}`]);
  });
});
