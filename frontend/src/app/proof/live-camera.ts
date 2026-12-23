import { Component, DestroyRef, ElementRef, inject, output, signal, viewChild } from '@angular/core';
import { TranslatePipe } from '../core/i18n/i18n.service';
import { Icon } from '../shared/icon';

/** Photo prise à l'instant, avec son heure de prise. */
export interface LiveShot {
  blob: Blob;
  url: string;
  takenAt: number;
}

export type CameraProblem = 'denied' | 'none' | 'insecure' | 'busy';

/** Plus grand côté de la photo envoyée : assez pour reconnaître un lieu, léger sur un réseau mobile. */
const MAX_SIDE = 1600;

export const cameraProblem = (error: unknown): CameraProblem => {
  const name = (error as { name?: string } | null)?.name;
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'denied';
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'none';
  return 'busy';
};

/**
 * Appareil photo en direct (getUserMedia) : la photo est prise dans la page, au moment présent. Aucun champ « fichier »,
 * donc aucune image de la galerie ne peut être envoyée à la place.
 */
@Component({
  selector: 'app-live-camera',
  imports: [Icon, TranslatePipe],
  template: `
    <div class="frame" [class.on]="streaming()">
      <video #video playsinline muted [hidden]="!streaming()" [attr.aria-label]="'proof.cameraView' | t"></video>
      @if (!streaming()) {
        <div class="idle">
          <app-icon name="camera" [size]="34" />
          @if (problem(); as p) { <p class="error-text" role="alert">{{ $any('proof.camera.' + p) | t }}</p> }
          @else { <p class="muted">{{ 'proof.cameraIdle' | t }}</p> }
          <button type="button" class="btn" [disabled]="starting()" (click)="start()"><app-icon name="camera" [size]="18" />{{ (starting() ? 'proof.cameraStarting' : 'proof.cameraStart') | t }}</button>
        </div>
      }
    </div>
    @if (streaming()) {
      <div class="actions">
        <button type="button" class="btn ghost" (click)="flip()" [attr.aria-label]="'proof.cameraFlip' | t"><app-icon name="switch-camera" [size]="18" /><span class="hide-sm">{{ 'proof.cameraFlip' | t }}</span></button>
        <button type="button" class="btn shoot" (click)="shoot()"><app-icon name="aperture" [size]="20" />{{ 'proof.shoot' | t }}</button>
      </div>
    }`,
  styles: `
    :host { display: grid; gap: 10px; }
    .frame { position: relative; aspect-ratio: 4 / 3; border-radius: 14px; overflow: hidden; border: 1px solid var(--border); background: var(--input); }
    .frame.on { background: #000; }
    video { width: 100%; height: 100%; object-fit: cover; display: block; }
    .idle { position: absolute; inset: 0; display: grid; place-content: center; justify-items: center; gap: 12px; padding: 18px; text-align: center; }
    .idle app-icon { color: var(--primary-ink); }
    .error-text { color: var(--danger); font-size: 14px; max-width: 40ch; }
    .actions { display: flex; gap: 10px; }
    .shoot { flex: 1; justify-content: center; }
    @media (max-width: 420px) { .hide-sm { display: none; } }`,
})
export class LiveCamera {
  readonly taken = output<LiveShot>();
  protected readonly streaming = signal(false);
  protected readonly starting = signal(false);
  protected readonly problem = signal<CameraProblem | null>(null);
  private readonly video = viewChild.required<ElementRef<HTMLVideoElement>>('video');
  private stream: MediaStream | null = null;
  private facing: 'environment' | 'user' = 'environment';

  constructor() {
    inject(DestroyRef).onDestroy(() => this.stop());
  }

  async start(): Promise<void> {
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      this.problem.set(window.isSecureContext ? 'none' : 'insecure');
      return;
    }
    this.starting.set(true);
    this.problem.set(null);
    this.stop();
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: this.facing }, width: { ideal: 1920 }, height: { ideal: 1440 } },
        audio: false,
      });
      const video = this.video().nativeElement;
      video.srcObject = this.stream;
      await video.play();
      this.streaming.set(true);
    } catch (error) {
      this.stop();
      this.problem.set(cameraProblem(error));
    } finally {
      this.starting.set(false);
    }
  }

  async flip(): Promise<void> {
    this.facing = this.facing === 'environment' ? 'user' : 'environment';
    await this.start();
  }

  async shoot(): Promise<void> {
    const video = this.video().nativeElement;
    const scale = Math.min(1, MAX_SIDE / Math.max(video.videoWidth, video.videoHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    canvas.getContext('2d')!.drawImage(video, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
    if (!blob) return;
    this.stop();
    this.taken.emit({ blob, url: URL.createObjectURL(blob), takenAt: Date.now() });
  }

  private stop(): void {
    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = null;
    this.streaming.set(false);
  }
}
