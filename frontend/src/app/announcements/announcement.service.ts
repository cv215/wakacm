import { Injectable, inject, signal } from '@angular/core';
import { Api } from '../core/api';
import { Announcement } from '../core/models';

/**
 * Annonces de nouvelles fonctionnalités : montrées à l'ouverture tant que la personne ne les a pas fermées.
 * Même règle que `announcements.dart` de l'application mobile.
 */
@Injectable({ providedIn: 'root' })
export class AnnouncementService {
  private readonly api = inject(Api);
  private queue: Announcement[] = [];
  private checkedAt = 0;
  /** Annonce affichée, ou null. */
  readonly showing = signal<Announcement | null>(null);

  /** Au plus une vérification toutes les 5 minutes (retour sur l'onglet, fonctionnalité activée entre-temps). */
  async check(force = false): Promise<void> {
    if (this.showing() || (!force && Date.now() - this.checkedAt < 300_000)) return;
    this.checkedAt = Date.now();
    try {
      this.queue = await this.api.get<Announcement[]>('/announcements/pending');
      this.next();
    } catch {
      // Hors connexion : on réessaiera à la prochaine ouverture.
    }
  }

  /** Depuis une notification : rouvre l'annonce correspondante, même déjà vue. */
  async open(title?: string): Promise<boolean> {
    try {
      const list = await this.api.get<Announcement[]>('/announcements');
      const found = list.find((a) => a.titleFr === title || a.titleEn === title) ?? list[0];
      if (found) this.showing.set(found);
      return !!found;
    } catch {
      return false;
    }
  }

  /** Fermée (vidéo regardée ou non) : on ne la remontre plus et on passe à la suivante. */
  close(): void {
    const current = this.showing();
    this.showing.set(null);
    if (current) void this.api.post(`/announcements/${current.id}/seen`).catch(() => undefined);
    this.queue = this.queue.filter((a) => a.id !== current?.id);
    this.next();
  }

  video(id: number): Promise<Blob> {
    return this.api.blob(`/announcements/${id}/video`);
  }

  private next(): void {
    const [first] = this.queue;
    if (first && !this.showing()) this.showing.set(first);
  }
}
