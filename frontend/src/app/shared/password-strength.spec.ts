import { passwordScore } from './password-strength';

describe('passwordScore', () => {
  it('note la solidité du mot de passe', () => {
    expect(passwordScore('')).toBe(0);
    expect(passwordScore('abc123')).toBe(1);
    expect(passwordScore('abcdefgh12')).toBe(2);
    expect(passwordScore('Abcdefgh12')).toBe(3);
    expect(passwordScore('Abcdefgh12!')).toBe(4);
  });
});
