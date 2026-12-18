import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { Api } from '../core/api';
import { I18n } from '../core/i18n/i18n.service';
import { NetworkService } from '../core/network.service';
import { VoiceService } from './voice.service';

describe('VoiceService sur un appareil sans synthèse vocale', () => {
  const asked: Record<string, string>[] = [];
  let refuse: string | null;
  let voice: VoiceService;

  beforeEach(() => {
    localStorage.clear();
    asked.length = 0;
    refuse = null;
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined);
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(function (this: HTMLMediaElement) {
      if (refuse) return Promise.reject(new DOMException('', refuse));
      setTimeout(() => this.onended?.(new Event('ended')));
      return Promise.resolve();
    });
    URL.createObjectURL = () => 'blob:son';
    TestBed.configureTestingModule({
      providers: [
        { provide: Api, useValue: { blob: (_: string, query: Record<string, string>) => { asked.push(query); return Promise.resolve(new Blob()); } } },
        { provide: NetworkService, useValue: { online: signal(true) } },
      ],
    });
    voice = TestBed.inject(VoiceService);
  });
  const settle = () => new Promise((resolve) => setTimeout(resolve, 30));

  it('demande chaque phrase dans la langue choisie', async () => {
    voice.speak('Tournez à droite.');
    TestBed.inject(I18n).use('en');
    voice.speak('Turn right.');
    await settle();
    expect(asked).toEqual([{ lang: 'fr', text: 'Tournez à droite.' }, { lang: 'en', text: 'Turn right.' }]);
    expect(voice.problem()).toBeNull();
  });

  it('signale un son bloqué, puis le rejoue à la demande', async () => {
    refuse = 'NotAllowedError';
    voice.speak('Bonjour');
    await settle();
    expect(voice.problem()).toBe('blocked');
    refuse = null;
    voice.retry();
    await settle();
    expect(voice.problem()).toBeNull();
  });
});
