import { Injectable, computed, inject, signal } from '@angular/core';
import { Api } from '../core/api';
import { AuthService } from '../core/auth.service';
import { Key } from '../core/i18n/i18n.service';
import { SystemStatus } from '../core/models';
import { IconName } from '../shared/icon';

export type QueueKey = 'REPORTS' | 'CONTRIBUTIONS' | 'PHOTOS' | 'ERRORS';
export interface QueueItem { key: QueueKey; count: number }
export interface QueueEntry extends QueueItem { label: Key; hint: Key; icon: IconName; tone: 'red' | 'amber' | 'blue'; link: string; tab?: string }

/** Présentation de chaque élément de la file : libellé, icône, couleur et page où le traiter. */
const META: Record<QueueKey, Omit<QueueEntry, 'key' | 'count'>> = {
  REPORTS: { label: 'nav.reports', hint: 'admin.queue.REPORTS', icon: 'warning', tone: 'red', link: '/administration/moderation', tab: 'signalements' },
  CONTRIBUTIONS: { label: 'nav.contributions', hint: 'admin.queue.CONTRIBUTIONS', icon: 'pin-plus', tone: 'amber', link: '/administration/moderation', tab: 'contributions' },
  PHOTOS: { label: 'admin.queue.photos', hint: 'admin.queue.PHOTOS', icon: 'camera', tone: 'blue', link: '/administration/moderation', tab: 'contributions' },
  ERRORS: { label: 'admin.errors', hint: 'admin.queue.ERRORS', icon: 'alert', tone: 'red', link: '/administration/pannes' },
};
/** L'état du système interroge les services de cartes : pas plus d'une fois par minute. */
const HEALTH_EVERY_MS = 60_000;

/**
 * File « À traiter » de l'administration, partagée par le menu (pastilles), la cloche et le tableau de bord.
 * Le serveur ne renvoie que ce que la personne a le droit de traiter ; il reste seul juge des droits.
 */
@Injectable({ providedIn: 'root' })
export class AdminQueue {
  private readonly api = inject(Api);
  private readonly auth = inject(AuthService);
  private readonly items = signal<QueueItem[]>([]);
  readonly health = signal<SystemStatus | null>(null);
  readonly updatedAt = signal<Date | null>(null);
  readonly loading = signal(false);
  private healthAt = 0;

  readonly entries = computed<QueueEntry[]>(() => this.items().map((item) => ({ ...item, ...META[item.key] })));
  readonly total = computed(() => this.items().reduce((sum, item) => sum + item.count, 0));
  /** Tous les services répondent (null tant que l'état n'est pas connu ou pas autorisé). */
  readonly healthy = computed(() => {
    const health = this.health();
    return health ? health.components.every((component) => component.up) : null;
  });

  count(...keys: QueueKey[]): number {
    return this.items().filter((item) => keys.includes(item.key)).reduce((sum, item) => sum + item.count, 0);
  }

  async refresh(force = false): Promise<void> {
    if (!this.auth.user() || this.loading()) return;
    this.loading.set(true);
    try {
      const [items] = await Promise.all([this.api.get<QueueItem[]>('/admin/queue'), this.refreshHealth(force)]);
      this.items.set(items);
      this.updatedAt.set(new Date());
    } catch {
      // Les pastilles sont un confort : leur absence ne bloque pas l'administration.
    } finally {
      this.loading.set(false);
    }
  }

  private async refreshHealth(force: boolean): Promise<void> {
    if (!this.auth.can('MONITORING_VIEW') || (!force && Date.now() - this.healthAt < HEALTH_EVERY_MS)) return;
    this.healthAt = Date.now();
    try {
      this.health.set(await this.api.get<SystemStatus>('/admin/monitoring'));
    } catch {
      this.health.set(null);
    }
  }
}
