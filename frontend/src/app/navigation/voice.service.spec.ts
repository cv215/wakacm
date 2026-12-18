import { voiceQuality } from './voice.service';

describe('voiceQuality', () => {
  const voice = (name: string, lang = 'fr-FR') => ({ name, lang, voiceURI: name });

  it('préfère les voix naturelles, quel que soit leur genre, et écarte les voix robotiques', () => {
    const ranked = ['Grandpa (Français)', 'Microsoft Hortense - French (France)', 'Google français', 'Microsoft Denise Online (Natural) - French (France)', 'Microsoft Henri Online (Natural) - French (France)']
      .map((name) => voice(name)).sort((a, b) => voiceQuality(b, 'fr') - voiceQuality(a, 'fr')).map(({ name }) => name.split(' ')[1]);
    expect(ranked).toEqual(['Denise', 'Henri', 'français', 'Hortense', '(Français)']);
  });

  it('préfère l’accent de référence à qualité égale', () => {
    expect(voiceQuality(voice('Google français'), 'fr')).toBeGreaterThan(voiceQuality(voice('Google français du Canada', 'fr-CA'), 'fr'));
  });
});
