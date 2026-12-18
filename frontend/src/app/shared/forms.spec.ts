import { PASSWORD_PATTERN, normalizePhone } from './forms';

describe('Formulaires', () => {
  it('normalise les numéros camerounais', () => {
    expect(normalizePhone('6 99 00 11 22')).toBe('+237699001122');
    expect(normalizePhone('+33 6 12 34 56 78')).toBe('+33612345678');
  });

  it('applique la même règle de mot de passe que le backend', () => {
    expect(PASSWORD_PATTERN.test('Motdepasse1')).toBe(true);
    expect(PASSWORD_PATTERN.test('motdepasse')).toBe(false);
    expect(PASSWORD_PATTERN.test('court1')).toBe(false);
  });
});
