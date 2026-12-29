import { Component, OnDestroy, computed, effect, inject, signal, untracked } from '@angular/core';
import { CodePipe, I18n, TranslatePipe } from '../core/i18n/i18n.service';
import { Announcement } from '../core/models';
import { Icon } from '../shared/icon';
import { Modal } from '../shared/modal';
import { AnnouncementService } from './announcement.service';

/** Fenêtre « Nouvelle fonctionnalité » : avantage, mode d'emploi et vidéo que la personne lance si elle le souhaite. */
@Component({
  selector: 'app-announcement-dialog',
  imports: [CodePipe, Icon, Modal, TranslatePipe],
  template: `
    @if (service.showing(); as a) {
      <app-modal [heading]="title(a)" [width]="620" (closed)="service.close()">
        <p class="tag"><app-icon name="star" [size]="15" />{{ 'announce.new' | t }} · {{ a.code | code: 'feature' }}</p>
        @if (a.hasVideo) {
          @if (videoUrl(); as url) { <video [src]="url" controls playsinline preload="metadata" [attr.aria-label]="'announce.video' | t"></video> }
          @else if (videoFailed()) { <p class="muted small-text">{{ 'announce.videoUnavailable' | t }}</p> }
          @else { <button type="button" class="btn ghost block watch" (click)="loadVideo(a)"><app-icon name="camera" [size]="18" />{{ 'announce.watch' | t }}</button> }
        }
        <h3>{{ 'announce.benefit' | t }}</h3><p>{{ text(a).benefit }}</p>
        <h3>{{ 'announce.howTo' | t }}</h3><p class="how">{{ text(a).howTo }}</p>
        <div class="hrow end mt"><button type="button" class="btn" (click)="service.close()">{{ 'announce.understood' | t }}</button></div>
      </app-modal>
    }`,
  styles: `
    .tag { display: inline-flex; align-items: center; gap: 6px; padding: 4px 12px; border-radius: 999px; background: var(--primary-soft); color: var(--primary-ink); font-weight: 600; font-size: .85rem; margin-bottom: 12px; }
    video { width: 100%; max-height: 340px; border-radius: 14px; background: #000; margin-bottom: 12px; }
    .watch { gap: 8px; margin-bottom: 12px; }
    h3 { font-size: .95rem; margin: 10px 0 4px; } .how { white-space: pre-line; }
    .end { justify-content: flex-end; }`,
})
export class AnnouncementDialog implements OnDestroy {
  protected readonly service = inject(AnnouncementService);
  private readonly i18n = inject(I18n);
  protected readonly videoUrl = signal<string | null>(null);
  protected readonly videoFailed = signal(false);
  private readonly en = computed(() => this.i18n.lang() === 'en');

  constructor() {
    // Nouvelle annonce : on oublie la vidéo de la précédente.
    effect(() => {
      this.service.showing();
      untracked(() => this.reset());
    });
  }

  title(a: Announcement): string {
    return this.en() ? a.titleEn : a.titleFr;
  }

  text(a: Announcement): { benefit: string; howTo: string } {
    return this.en() ? { benefit: a.benefitEn, howTo: a.howToEn } : { benefit: a.benefitFr, howTo: a.howToFr };
  }

  /** La vidéo n'est téléchargée que si la personne choisit de la regarder. */
  async loadVideo(a: Announcement): Promise<void> {
    try {
      const blob = await this.service.video(a.id);
      if (this.service.showing()?.id === a.id) this.videoUrl.set(URL.createObjectURL(blob));
    } catch {
      this.videoFailed.set(true);
    }
  }

  ngOnDestroy(): void {
    this.reset();
  }

  private reset(): void {
    const url = this.videoUrl();
    if (url) URL.revokeObjectURL(url);
    this.videoUrl.set(null);
    this.videoFailed.set(false);
  }
}
