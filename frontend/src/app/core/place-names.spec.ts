import { highlight } from './place-names';

const hits = (text: string, query: string): string[] => highlight(text, query).filter((p) => p.hit).map((p) => p.text);

describe('highlight', () => {
  it('met en évidence le mot tapé, sans accents ni majuscules', () => {
    expect(hits('Chez Gaetan, Ngousso, Ébang, Yaoundé', 'ebang')).toEqual(['Ébang']);
    expect(hits('Laverie Sawa, Ngousso, Yaoundé', 'NGOUS')).toEqual(['Ngous']);
    expect(hits('Laverie Sawa, Ngousso, Yaoundé', 'yaounde')).toEqual(['Yaoundé']);
  });

  it('ne retient que les débuts de mot et garde le texte entier', () => {
    expect(hits('Chez Talla', 'alla')).toEqual([]);
    expect(highlight('Chez Talla', 'talla').map((p) => p.text).join('')).toBe('Chez Talla');
    expect(hits('Chez Talla', 'x')).toEqual([]);
  });
});
