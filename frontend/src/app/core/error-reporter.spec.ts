import { screenOf } from './error-reporter';

describe('screenOf', () => {
  it('masque les identifiants et liens de partage dans l’adresse signalée', () => {
    expect(screenOf('/suivi/8f3ac2d1e9b04f7aa1c2d3e4f5a6b7c8')).toBe('/suivi/:id');
    expect(screenOf('/etablissements/42')).toBe('/etablissements/:id');
    expect(screenOf('/planificateur')).toBe('/planificateur');
  });
});
