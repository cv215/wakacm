import { Injectable, computed, inject, signal } from '@angular/core';
import { Api } from '../core/api';
import { I18n } from '../core/i18n/i18n.service';
import { Lang } from '../core/models';
import { NetworkService } from '../core/network.service';
import { storage } from '../core/storage';

/** Voix neuronales des navigateurs et des systèmes : les plus proches d'une voix enregistrée. */
const NATURAL = /natural|neural|premium|enhanced|améliorée|siri|wavenet/i;
/** Voix de synthèse robotiques ou fantaisistes, proposées seulement à défaut d'autre chose. */
const ARTIFICIAL = /espeak|compact|eddy|flo\b|grandma|grandpa|reed|rocko|sandy|shelley|bahh|bells|boing|bubbles|cellos|jester|organ|superstar|trinoids|whisper|wobble|zarvox|albert|fred|junior|kathy|ralph/i;
const REGIONS: Record<Lang, RegExp> = { fr: /^fr[-_]fr/i, en: /^en[-_](gb|us)/i };

/** Voix de WAKACM : un son envoyé par le serveur, que tout téléphone sait lire. */
export const WAKACM_VOICE = 'wakacm';
/** Au-delà, mieux vaut la voix de l'appareil qu'une annonce en retard (ms). */
const SOUND_TIMEOUT = 5000;
/** Certaines voix d'appareil acceptent la phrase sans jamais la prononcer (ms). */
const START_TIMEOUT = 3000;
const CACHED_SOUNDS = 60;
/** Après un échec de la voix de WAKACM, on laisse parler l'appareil pendant ce temps avant de réessayer (ms). */
const SERVER_PAUSE = 10 * 60_000;
/** Un instant de silence : joué pendant un toucher, il autorise les sons suivants. */
const SILENCE = 'data:audio/wav;base64,UklGRiwAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQgAAACAgICAgICAgA==';

interface Phrase { text: string; lang: Lang }
type Outcome = 'done' | 'failed' | 'blocked';

export function voiceQuality(voice: Pick<SpeechSynthesisVoice, 'name' | 'lang' | 'voiceURI'>, lang: Lang): number {
  const id = `${voice.name} ${voice.voiceURI}`;
  const quality = ARTIFICIAL.test(id) ? -10 : NATURAL.test(id) ? 6 : /google/i.test(id) ? 4 : 0;
  return quality + (REGIONS[lang].test(voice.lang) ? 1 : 0);
}

/**
 * Prononce les phrases l'une après l'autre, toujours dans leur langue. Deux sources se relaient : la voix de WAKACM
 * et celles de l'appareil. Sur téléphone, la première passe devant, car beaucoup de navigateurs y sont muets.
 */
@Injectable({ providedIn: 'root' })
export class VoiceService {
  private readonly api = inject(Api);
  private readonly i18n = inject(I18n);
  private readonly online = inject(NetworkService).online;
  private readonly synthesis = 'speechSynthesis' in globalThis ? speechSynthesis : null;
  private readonly voices = signal<SpeechSynthesisVoice[]>([]);
  private readonly chosen = signal<Partial<Record<Lang, string>>>(storage.get('voices') ?? {});
  private readonly phone = globalThis.matchMedia?.('(pointer: coarse)').matches ?? false;
  private readonly player = new Audio();
  private readonly sounds = new Map<string, Promise<string>>();
  private queue: Phrase[] = [];
  private last: Phrase | null = null;
  private busy = false;
  /** Jusqu'à quand la voix de WAKACM est tenue pour absente (service non déployé, réseau coupé…). */
  private serverDownUntil = 0;
  /** Change à chaque interruption : une phrase coupée ne doit plus rien déclencher. */
  private run = 0;
  private interrupt: () => void = () => undefined;

  readonly muted = signal(storage.get<boolean>('muted') ?? false);
  /** Pourquoi rien ne s'entend : son refusé par le navigateur, ou aucune voix disponible. */
  readonly problem = signal<'blocked' | 'unavailable' | null>(null);
  /** Voix de l'appareil dans la langue de l'interface, de la plus naturelle à la plus artificielle. */
  readonly available = computed(() => this.inLanguage(this.i18n.lang()));
  /** Voix retenue dans la langue de l'interface. */
  readonly current = computed(() => this.device(this.i18n.lang())?.voiceURI ?? WAKACM_VOICE);

  constructor() {
    const load = () => this.voices.set(this.synthesis?.getVoices() ?? []);
    load();
    this.synthesis?.addEventListener?.('voiceschanged', load);
  }

  /** « Microsoft Denise Online (Natural) - French (France) » devient « Denise ». */
  label(voice: SpeechSynthesisVoice): string {
    return voice.name.replace(/^(Microsoft|Google) | Online| \((Natural|Enhanced|Premium)\)| - .+$/g, '').trim() || voice.name;
  }

  isNatural(voice: SpeechSynthesisVoice): boolean {
    return voiceQuality(voice, this.i18n.lang()) >= 4;
  }

  choose(voiceUri: string): void {
    this.chosen.update((chosen) => ({ ...chosen, [this.i18n.lang()]: voiceUri }));
    storage.set('voices', this.chosen());
  }

  toggleMute(): void {
    this.muted.update((muted) => !muted);
    storage.set('muted', this.muted());
    if (this.muted()) this.silence();
  }

  /** À appeler pendant un toucher : les téléphones refusent tout son qui n'a pas été demandé ainsi. */
  unlock(): void {
    if (this.busy) return;
    this.player.src = SILENCE;
    void this.player.play().catch(() => undefined);
    // Safari (iPhone) n'accepte la synthèse vocale qu'après une première phrase prononcée pendant un toucher.
    if (this.synthesis && !this.synthesis.speaking) {
      const primer = new SpeechSynthesisUtterance(' ');
      primer.volume = 0;
      this.synthesis.speak(primer);
    }
  }

  /** Réactive la voix depuis un bouton et redit la dernière phrase. */
  retry(): void {
    this.problem.set(null);
    this.unlock();
    if (this.last) this.speak(this.last.text, { urgent: true, lang: this.last.lang });
  }

  /** @param urgent coupe l'annonce en cours : une manœuvre immédiate passe avant tout */
  speak(text: string, { urgent = false, lang = this.i18n.lang() }: { urgent?: boolean; lang?: Lang } = {}): void {
    if (this.muted()) return;
    if (urgent) this.silence();
    this.queue.push({ text, lang });
    this.prepare(text, lang);
    if (!this.busy) void this.next();
  }

  /** Charge une phrase à l'avance, pour qu'elle parte au bon moment même si le réseau est lent. */
  prepare(text: string, lang: Lang): void {
    if (!this.muted() && this.serverUsable() && !this.device(lang)) void this.sound({ text, lang }).catch(() => undefined);
  }

  silence(): void {
    this.run++;
    this.queue = [];
    this.busy = false;
    this.interrupt();
    this.player.pause();
    this.synthesis?.cancel();
  }

  private async next(): Promise<void> {
    const phrase = this.queue.shift();
    if (!phrase) return;
    const run = this.run;
    this.busy = true;
    this.last = phrase;
    const outcome = await this.pronounce(phrase, () => run === this.run);
    if (run !== this.run) return;
    this.problem.set(outcome === 'done' ? null : outcome === 'blocked' ? 'blocked' : 'unavailable');
    this.busy = false;
    void this.next();
  }

  private async pronounce(phrase: Phrase, current: () => boolean): Promise<Outcome> {
    const preferred = this.device(phrase.lang);
    if (preferred && (this.online() || preferred.localService) && (await this.utter(phrase, preferred)) === 'done') return 'done';
    if (!current()) return 'done';
    // Une phrase chargée d'avance reste jouable une fois le réseau perdu.
    const played = this.serverUsable() || this.sounds.has(`${phrase.lang}:${phrase.text}`) ? await this.play(phrase, current) : 'failed';
    if (played === 'done' || !current()) return 'done';
    // Voix de l'appareil à défaut : d'abord celles installées sur le téléphone, puis les autres de la langue. Sans
    // voix connue, on confie la langue au système : mieux vaut tenter que se taire.
    const others = this.inLanguage(phrase.lang).filter((voice) => voice !== preferred);
    const backup = others.find((voice) => voice.localService) ?? others[0] ?? null;
    if (this.synthesis && (await this.utter(phrase, backup)) === 'done') return 'done';
    return played;
  }

  private async play(phrase: Phrase, current: () => boolean): Promise<Outcome> {
    let url: string;
    try {
      const late = new Promise<never>((_, reject) => setTimeout(() => reject(new Error('late')), SOUND_TIMEOUT));
      url = await Promise.race([this.sound(phrase), late]);
    } catch {
      // Inutile d'attendre la voix de WAKACM à chaque phrase : l'appareil prend le relais quelques minutes.
      this.serverDownUntil = Date.now() + SERVER_PAUSE;
      return 'failed';
    }
    if (!current()) return 'done';
    return new Promise((resolve) => {
      this.interrupt = () => resolve('done');
      this.player.onended = () => resolve('done');
      this.player.onerror = () => resolve('failed');
      this.player.src = url;
      this.player.play().catch((error: DOMException) => resolve(error.name === 'NotAllowedError' ? 'blocked' : 'failed'));
    });
  }

  private utter({ text, lang }: Phrase, voice: SpeechSynthesisVoice | null): Promise<Outcome> {
    return new Promise((resolve) => {
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = voice?.lang.replace('_', '-') ?? (lang === 'fr' ? 'fr-FR' : 'en-GB');
      utterance.voice = voice;
      // Débit posé et hauteur d'origine : la voix n'est jamais déformée.
      utterance.rate = 0.96;
      let timer = setTimeout(() => {
        this.synthesis!.cancel();
        finish('failed');
      }, START_TIMEOUT);
      const finish = (outcome: Outcome) => {
        clearTimeout(timer);
        resolve(outcome);
      };
      this.interrupt = () => finish('done');
      utterance.onstart = () => {
        clearTimeout(timer);
        // Certains navigateurs oublient de signaler la fin d'une phrase.
        timer = setTimeout(() => finish('done'), 4000 + text.length * 150);
      };
      utterance.onend = () => finish('done');
      utterance.onerror = () => finish('failed');
      this.synthesis!.speak(utterance);
    });
  }

  private sound({ text, lang }: Phrase): Promise<string> {
    const key = `${lang}:${text}`;
    const known = this.sounds.get(key);
    if (known) {
      // Remise en fin de liste : les phrases encore attendues sont les dernières effacées.
      this.sounds.delete(key);
      this.sounds.set(key, known);
      return known;
    }
    const sound = this.api.blob('/voice', { lang, text }).then((blob) => URL.createObjectURL(blob));
    this.sounds.set(key, sound);
    sound.catch(() => this.sounds.delete(key));
    if (this.sounds.size > CACHED_SOUNDS) {
      const [oldest, url] = this.sounds.entries().next().value!;
      this.sounds.delete(oldest);
      void url.then((old) => URL.revokeObjectURL(old), () => undefined);
    }
    return sound;
  }

  private serverUsable(): boolean {
    return this.online() && Date.now() >= this.serverDownUntil;
  }

  private inLanguage(lang: Lang): SpeechSynthesisVoice[] {
    return this.voices().filter((voice) => voice.lang.toLowerCase().startsWith(lang))
      .sort((a, b) => voiceQuality(b, lang) - voiceQuality(a, lang));
  }

  /** Voix de l'appareil à employer, ou rien si la voix de WAKACM doit parler. */
  private device(lang: Lang): SpeechSynthesisVoice | null {
    const chosen = this.chosen()[lang];
    if (chosen === WAKACM_VOICE) return null;
    const voices = this.inLanguage(lang);
    return voices.find((voice) => voice.voiceURI === chosen) ?? (this.phone ? null : (voices[0] ?? null));
  }
}
