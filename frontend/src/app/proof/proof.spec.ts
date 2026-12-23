import { cameraProblem } from './live-camera';
import { FRESH_MS, proofMessage } from './location-proof.page';
import { accuracyTone, mockTone } from './proof-view.page';

describe('preuve de position', () => {
  it('explique pourquoi l’appareil photo ne s’ouvre pas', () => {
    expect(cameraProblem({ name: 'NotAllowedError' })).toBe('denied');
    expect(cameraProblem({ name: 'NotFoundError' })).toBe('none');
    expect(cameraProblem({ name: 'NotReadableError' })).toBe('busy');
    expect(cameraProblem(null)).toBe('busy');
  });

  it('signale aux administrateurs une précision faible ou une position simulée', () => {
    expect(accuracyTone(12)).toBe('good');
    expect(accuracyTone(30)).toBe('good');
    expect(accuracyTone(64)).toBe('warn');
    expect(mockTone(false)).toBe('good');
    expect(mockTone(true)).toBe('warn');
    expect(mockTone(null)).toBe('unknown');
  });

  it('envoie le lien avec un message et exige une photo récente', () => {
    expect(proofMessage('Ma preuve :', 'https://www.mywakacm.com/preuve/abc')).toBe('Ma preuve :\nhttps://www.mywakacm.com/preuve/abc');
    expect(FRESH_MS).toBe(180_000);
  });
});
