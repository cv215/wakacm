import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AdminBase } from '../administration/admin-base';
import { FeatureService } from '../core/feature.service';
import { CodePipe, TranslatePipe } from '../core/i18n/i18n.service';
import { AdminFeature, AdminLog, Page } from '../core/models';
import { Modal } from '../shared/modal';

@Component({
  selector: 'app-admin-features',
  imports: [CodePipe, FormsModule, Modal, TranslatePipe],
  template: `
    <div class="page-head"><div><h1>{{ 'admin.features' | t }}</h1><p>{{ 'features.text' | t }}</p></div></div>
    <ul class="list">@for (item of items(); track item.id) {
      <li><div class="grow"><strong>{{ item.code | code: 'feature' }}</strong><p class="muted small-text">{{ summary(item) }}</p></div>
        <span class="badge" [class.ok]="item.state === 'ENABLED'" [class.warn]="item.state === 'TEST'" [class.bad]="item.state === 'DISABLED'">{{ item.state | code: 'featureState' }}</span>
        <button type="button" class="btn ghost small" (click)="showHistory(item)">{{ 'nav.history' | t }}</button><button type="button" class="btn small" (click)="edit(item)">{{ 'features.configure' | t }}</button></li>
    }</ul>
    @if (editing(); as e) {
      <app-modal [heading]="e.code | code: 'feature'" [width]="560" (closed)="editing.set(null)">
        <form (ngSubmit)="save()">
          <fieldset><legend>{{ 'admin.state' | t }}</legend><div class="chips">@for (state of states; track state) { <button type="button" class="chip" [attr.aria-pressed]="e.state === state" (click)="editing.set({ ...e, state })">{{ state | code: 'featureState' }}</button> }</div></fieldset>
          <label class="field"><span>{{ 'features.percentage' | t }}</span><input type="number" name="percentage" min="0" max="100" [(ngModel)]="e.percentage"><small>{{ 'features.percentageHint' | t }}</small></label>
          <div class="grid cols-2 pair"><label class="field"><span>{{ 'features.startsAt' | t }}</span><input type="datetime-local" name="startsAt" [(ngModel)]="startsAt"></label><label class="field"><span>{{ 'features.endsAt' | t }}</span><input type="datetime-local" name="endsAt" [(ngModel)]="endsAt"></label></div>
          @for (config of e.configuration; track config.key) { <label class="field"><span>{{ config.key | code: 'featureConfig' }}</span><input type="number" [name]="config.key" [min]="config.min" [max]="config.max" [(ngModel)]="config.value"><small class="num">{{ config.min }} – {{ config.max }}</small></label> }
          <button class="btn block" [disabled]="busy()">{{ 'common.save' | t }}</button>
        </form></app-modal>
    }
    @if (history(); as h) { <app-modal [heading]="'features.history' | t" [width]="640" (closed)="history.set(null)"><ul class="log">@for (log of h; track log.id) { <li><strong>{{ i18n.dateTime(log.createdAt) }}</strong> · {{ log.actor }}<p class="muted small-text">{{ log.detail }}</p></li> } @empty { <li class="muted">{{ 'features.noHistory' | t }}</li> }</ul></app-modal> }`,
  styles: `.pair { gap: 0 14px; } .log { list-style: none; display: grid; gap: 12px; overflow-wrap: anywhere; }`,
})
export class AdminFeaturesPage extends AdminBase {
  private readonly features = inject(FeatureService);
  protected readonly states: AdminFeature['state'][] = ['ENABLED', 'TEST', 'DISABLED'];
  protected readonly items = signal<AdminFeature[]>([]);
  protected readonly editing = signal<AdminFeature | null>(null);
  protected readonly history = signal<AdminLog[] | null>(null);
  protected startsAt = '';
  protected endsAt = '';

  constructor() {
    super();
    void this.run(() => this.load());
  }

  edit(item: AdminFeature): void {
    this.startsAt = toLocal(item.startsAt);
    this.endsAt = toLocal(item.endsAt);
    this.editing.set(structuredClone(item));
  }

  save(): Promise<void> {
    const { id, state, percentage, configuration } = this.editing()!;
    return this.run(async () => {
      await this.api.post(`/admin/features/${id}/schedule`, { startsAt: toIso(this.startsAt), endsAt: toIso(this.endsAt) });
      await this.api.put(`/admin/features/${id}`, { state, percentage, configuration: Object.fromEntries(configuration.map((c) => [c.key, c.value])) });
      this.editing.set(null);
      await Promise.all([this.load(), this.features.load()]);
    }, this.i18n.t('common.saved'));
  }

  showHistory(item: AdminFeature): Promise<void> {
    return this.run(async () => this.history.set((await this.api.get<Page<AdminLog>>('/admin/logs', { target: item.code, size: 50 })).items));
  }

  summary(item: AdminFeature): string {
    const parts = [`${item.percentage} %`];
    if (item.startsAt) parts.push(this.i18n.t('features.from', { date: this.i18n.dateTime(item.startsAt) }));
    if (item.endsAt) parts.push(this.i18n.t('features.until', { date: this.i18n.dateTime(item.endsAt) }));
    for (const config of item.configuration) parts.push(`${this.i18n.code('featureConfig', config.key)} : ${config.value}`);
    return parts.join(' · ');
  }

  private async load(): Promise<void> {
    this.items.set(await this.api.get<AdminFeature[]>('/admin/features'));
  }
}

/** Les champs « datetime-local » travaillent en heure locale, l'API en UTC. */
function toLocal(iso?: string): string {
  if (!iso) return '';
  const date = new Date(iso);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

const toIso = (local: string): string | null => (local ? new Date(local).toISOString() : null);
