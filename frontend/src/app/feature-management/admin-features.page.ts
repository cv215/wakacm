import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AdminBase } from '../administration/admin-base';
import { ApiError } from '../core/api';
import { AuthService } from '../core/auth.service';
import { FeatureService } from '../core/feature.service';
import { CodePipe, Key, TranslatePipe } from '../core/i18n/i18n.service';
import { AdminAnnouncement, AdminFeature, AdminLog, AnnouncementText, Page } from '../core/models';
import { Icon } from '../shared/icon';
import { Modal } from '../shared/modal';

interface Writing { code: AdminFeature['code']; text: AnnouncementText }

/** Taille maximale d'une vidéo d'annonce, comme `FileStorage.MAX_VIDEO_BYTES` du serveur. */
export const MAX_VIDEO_BYTES = 30 * 1024 * 1024;

/** Une fonctionnalité est « présente » quand elle est activée et dans sa période ; sinon elle est « à venir ». */
export function isPresent(item: AdminFeature, now = Date.now()): boolean {
  return item.state === 'ENABLED' && (!item.startsAt || Date.parse(item.startsAt) <= now) && (!item.endsAt || Date.parse(item.endsAt) > now);
}

@Component({
  selector: 'app-admin-features',
  imports: [CodePipe, FormsModule, Icon, Modal, TranslatePipe],
  template: `
    <div class="page-head"><div><h1>{{ 'admin.features' | t }}</h1><p>{{ 'features.text' | t }}</p></div></div>
    @for (group of groups(); track group.key) {
      <section class="block"><h2>{{ group.key | t }} <span class="muted num">({{ group.items.length }})</span></h2><p class="muted small-text">{{ group.hint | t }}</p>
      <ul class="list">@for (item of group.items; track item.id) {
      <li><div class="grow"><strong>{{ item.code | code: 'feature' }}</strong><p class="muted small-text">{{ summary(item) }}</p>
          @if (announcement(item); as a) { <p class="small-text ann"><app-icon name="bell" [size]="14" />{{ annStatus(a) }}@if (a.hasVideo) { · {{ 'announce.withVideo' | t }} }</p> }</div>
        <span class="badge" [class.ok]="item.state === 'ENABLED'" [class.warn]="item.state === 'TEST'" [class.bad]="item.state === 'DISABLED'">{{ item.state | code: 'featureState' }}</span>
        <div class="tools">
          @if (canAnnounce) { <button type="button" class="btn ghost small" (click)="openAnnouncement(item)"><app-icon name="bell" [size]="15" />{{ 'announce.button' | t }}</button> }
          @if (canToggle) { <button type="button" class="btn ghost small" (click)="showHistory(item)">{{ 'nav.history' | t }}</button><button type="button" class="btn ghost small" (click)="edit(item)">{{ 'features.configure' | t }}</button> }</div>
        @if (canToggle) { <label class="switch" [title]="'features.switch' | t: { name: (item.code | code: 'feature') }"><input type="checkbox" role="switch" [checked]="item.state !== 'DISABLED'" [disabled]="busy()" [attr.aria-label]="'features.switch' | t: { name: (item.code | code: 'feature') }" (change)="flip(item, $event)"><i></i></label> }</li>
      } @empty { <li class="muted">{{ 'admin.nothingHere' | t }}</li> }</ul></section>
    }
    @if (turningOff(); as off) {
      <app-modal [heading]="'features.offTitle' | t: { name: (off.code | code: 'feature') }" [width]="480" (closed)="turningOff.set(null)">
        <p>{{ 'features.offText' | t }}</p>
        <div class="row end mt"><button type="button" class="btn ghost" (click)="turningOff.set(null)">{{ 'common.cancel' | t }}</button><button type="button" class="btn danger" [disabled]="busy()" (click)="setState(off, 'DISABLED')">{{ 'features.off' | t }}</button></div>
      </app-modal>
    }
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
    @if (writing(); as w) {
      <app-modal [heading]="'announce.title' | t: { name: (w.code | code: 'feature') }" [width]="720" (closed)="closeAnnouncement()">
        <p class="muted small-text">{{ 'announce.text' | t }}</p>
        @if (writingStatus(); as status) { <p class="status"><span class="badge" [class.ok]="status === 'published'" [class.warn]="status === 'waiting'">{{ $any('announce.status.' + status) | t }}</span>@if (current()?.views) { <span class="muted small-text">{{ 'announce.views' | t: { count: current()!.views } }}</span> }</p> }
        <form (ngSubmit)="saveAnnouncement()">
          <div class="grid cols-2 pair">
            <label class="field"><span>{{ 'announce.titleFr' | t }}</span><input type="text" name="titleFr" maxlength="120" required [(ngModel)]="w.text.titleFr"></label>
            <label class="field"><span>{{ 'announce.titleEn' | t }}</span><input type="text" name="titleEn" maxlength="120" required [(ngModel)]="w.text.titleEn"></label>
            <label class="field"><span>{{ 'announce.benefitFr' | t }}</span><textarea name="benefitFr" rows="3" maxlength="600" required [(ngModel)]="w.text.benefitFr" [placeholder]="'announce.benefitHint' | t"></textarea></label>
            <label class="field"><span>{{ 'announce.benefitEn' | t }}</span><textarea name="benefitEn" rows="3" maxlength="600" required [(ngModel)]="w.text.benefitEn"></textarea></label>
            <label class="field"><span>{{ 'announce.howToFr' | t }}</span><textarea name="howToFr" rows="4" maxlength="1200" required [(ngModel)]="w.text.howToFr" [placeholder]="'announce.howToHint' | t"></textarea></label>
            <label class="field"><span>{{ 'announce.howToEn' | t }}</span><textarea name="howToEn" rows="4" maxlength="1200" required [(ngModel)]="w.text.howToEn"></textarea></label>
          </div>
          <fieldset class="video"><legend>{{ 'announce.video' | t }}</legend>
            <p class="muted small-text">{{ 'announce.videoHint' | t }}</p>
            @if (videoUrl(); as url) { <video [src]="url" controls playsinline preload="metadata"></video> }
            <div class="row gap">
              <label class="btn ghost small file"><app-icon name="camera" [size]="15" />{{ (current()?.hasVideo ? 'announce.replaceVideo' : 'announce.addVideo') | t }}
                <input type="file" accept="video/mp4,video/webm" [disabled]="busy() || !current()" (change)="pickVideo($event)"></label>
              @if (current()?.hasVideo) { <button type="button" class="btn ghost small" [disabled]="busy()" (click)="removeVideo()"><app-icon name="trash" [size]="15" />{{ 'announce.removeVideo' | t }}</button> }
            </div>
            @if (!current()) { <small class="muted">{{ 'announce.saveFirst' | t }}</small> }
          </fieldset>
          <div class="row end mt actions">
            @if (current()) { <button type="button" class="btn ghost danger-text" [disabled]="busy()" (click)="deleteAnnouncement()">{{ 'common.delete' | t }}</button> }
            <button class="btn ghost" [disabled]="busy() || !complete(w.text)">{{ 'common.save' | t }}</button>
            <button type="button" class="btn" [disabled]="busy() || !complete(w.text) || !!current()?.publishedAt" (click)="publish()"><app-icon name="send" [size]="15" />{{ 'announce.publish' | t }}</button>
          </div>
        </form></app-modal>
    }
    @if (history(); as h) { <app-modal [heading]="'features.history' | t" [width]="640" (closed)="history.set(null)"><ul class="log">@for (log of h; track log.id) { <li><strong>{{ i18n.dateTime(log.createdAt) }}</strong> · {{ log.actor }}<p class="muted small-text">{{ log.detail }}</p></li> } @empty { <li class="muted">{{ 'features.noHistory' | t }}</li> }</ul></app-modal> }`,
  styles: `
    .pair { gap: 0 14px; } .log { list-style: none; display: grid; gap: 12px; overflow-wrap: anywhere; }
    .list > li { gap: 14px; padding: 16px 18px; border-radius: 14px; transition: border-color .15s, box-shadow .15s; }
    .list > li:hover { border-color: var(--soft-border); box-shadow: var(--shadow); }
    .tools { display: flex; gap: 8px; flex-wrap: wrap; }
    .block { margin-bottom: 24px; } .block h2 { font-size: 1.05rem; } .block > p { margin: 2px 0 10px; }
    .ann { display: flex; align-items: center; gap: 6px; color: var(--primary-ink); margin-top: 4px; }
    .status { display: flex; align-items: center; gap: 10px; margin: 6px 0 12px; }
    .video { display: grid; gap: 10px; } .video video { width: 100%; max-height: 300px; border-radius: 12px; background: #000; }
    .file { position: relative; overflow: hidden; } .file input { position: absolute; inset: 0; opacity: 0; cursor: pointer; }
    .gap { gap: 8px; flex-wrap: wrap; } .actions { flex-wrap: wrap; } .danger-text { color: var(--danger); margin-right: auto; }
    textarea { resize: vertical; }
    .end { justify-content: flex-end; gap: 10px; }
    @media (max-width: 640px) { .list > li > .grow { flex: 1 1 0; } .tools { order: 3; width: 100%; } .tools .btn { flex: 1; } }`,
})
export class AdminFeaturesPage extends AdminBase {
  private readonly features = inject(FeatureService);
  private readonly auth = inject(AuthService);
  protected readonly canToggle = this.auth.can('FEATURES_MANAGE');
  protected readonly canAnnounce = this.auth.can('ANNOUNCEMENTS_MANAGE');
  protected readonly announcements = signal<AdminAnnouncement[]>([]);
  protected readonly writing = signal<Writing | null>(null);
  protected readonly videoUrl = signal<string | null>(null);
  protected readonly groups = computed(() => [
    { key: 'features.present' as const, hint: 'features.presentHint' as const, items: this.items().filter((f) => isPresent(f)) },
    { key: 'features.upcoming' as const, hint: 'features.upcomingHint' as const, items: this.items().filter((f) => !isPresent(f)) },
  ]);
  protected readonly current = computed(() => {
    const code = this.writing()?.code;
    return this.announcements().find((a) => a.code === code) ?? null;
  });
  protected readonly writingStatus = computed(() => {
    const a = this.current();
    return a ? status(a) : null;
  });
  protected readonly states: AdminFeature['state'][] = ['ENABLED', 'TEST', 'DISABLED'];
  protected readonly items = signal<AdminFeature[]>([]);
  protected readonly editing = signal<AdminFeature | null>(null);
  protected readonly history = signal<AdminLog[] | null>(null);
  protected readonly turningOff = signal<AdminFeature | null>(null);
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

  /** Interrupteur : activer se fait tout de suite, désactiver demande confirmation (la fonction disparaît pour tous). */
  flip(item: AdminFeature, event: Event): void {
    const box = event.target as HTMLInputElement;
    box.checked = item.state !== 'DISABLED';
    if (item.state === 'DISABLED') void this.setState(item, 'ENABLED');
    else this.turningOff.set(item);
  }

  setState(item: AdminFeature, state: AdminFeature['state']): Promise<void> {
    const { id, percentage, configuration } = item;
    return this.run(async () => {
      await this.api.put(`/admin/features/${id}`, { state, percentage, configuration: Object.fromEntries(configuration.map((c) => [c.key, c.value])) });
      this.turningOff.set(null);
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

  announcement(item: AdminFeature): AdminAnnouncement | undefined {
    return this.announcements().find((a) => a.code === item.code);
  }

  annStatus(a: AdminAnnouncement): string {
    const text = this.i18n.t(`announce.status.${status(a)}` as Key);
    return a.publishedAt ? `${text} · ${this.i18n.t('announce.views', { count: a.views })}` : text;
  }

  complete(text: AnnouncementText): boolean {
    return Object.values(text).every((value) => value.trim().length > 0);
  }

  openAnnouncement(item: AdminFeature): void {
    const a = this.announcement(item);
    const text: AnnouncementText = a
      ? { titleFr: a.titleFr, titleEn: a.titleEn, benefitFr: a.benefitFr, benefitEn: a.benefitEn, howToFr: a.howToFr, howToEn: a.howToEn }
      : { titleFr: this.i18n.t(`feature.${item.code}` as Key, {}, 'fr'), titleEn: this.i18n.t(`feature.${item.code}` as Key, {}, 'en'), benefitFr: '', benefitEn: '', howToFr: '', howToEn: '' };
    this.writing.set({ code: item.code, text });
    void this.showVideo();
  }

  closeAnnouncement(): void {
    this.writing.set(null);
    this.setVideo(null);
  }

  saveAnnouncement(): Promise<void> {
    return this.run(() => this.store(), this.i18n.t('common.saved'));
  }

  /** Publier : tout de suite si la fonctionnalité est active, sinon dès son activation. */
  publish(): Promise<void> {
    const code = this.writing()!.code;
    return this.run(async () => {
      await this.store();
      const a = await this.api.post<AdminAnnouncement>(`/admin/announcements/${code}/publish`);
      this.replace(a);
      this.toasts.success(this.i18n.t(a.publishedAt ? 'announce.sent' : 'announce.queued'));
    });
  }

  pickVideo(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (file.size > MAX_VIDEO_BYTES) {
      this.toasts.error(new ApiError(413, 'VIDEO_TOO_LARGE'));
      return;
    }
    const code = this.writing()!.code;
    const form = new FormData();
    form.append('file', file);
    void this.run(async () => {
      this.replace(await this.api.form<AdminAnnouncement>(`/admin/announcements/${code}/video`, form));
      this.setVideo(URL.createObjectURL(file));
    }, this.i18n.t('announce.videoSaved'));
  }

  removeVideo(): Promise<void> {
    const code = this.writing()!.code;
    return this.run(async () => {
      await this.api.delete(`/admin/announcements/${code}/video`);
      this.replace({ ...this.current()!, hasVideo: false, videoType: undefined });
      this.setVideo(null);
    });
  }

  deleteAnnouncement(): Promise<void> {
    const code = this.writing()!.code;
    return this.run(async () => {
      await this.api.delete(`/admin/announcements/${code}`);
      this.announcements.update((list) => list.filter((a) => a.code !== code));
      this.closeAnnouncement();
    }, this.i18n.t('announce.deleted'));
  }

  private async store(): Promise<void> {
    const { code, text } = this.writing()!;
    const trimmed = Object.fromEntries(Object.entries(text).map(([k, v]) => [k, v.trim()]));
    this.replace(await this.api.put<AdminAnnouncement>(`/admin/announcements/${code}`, trimmed));
  }

  private replace(a: AdminAnnouncement): void {
    this.announcements.update((list) => [...list.filter((x) => x.code !== a.code), a]);
  }

  /** Vidéo déjà enregistrée : lue avec la session de l'administrateur, comme les utilisateurs la verront. */
  private async showVideo(): Promise<void> {
    const a = this.current();
    this.setVideo(null);
    if (!a?.hasVideo) return;
    try {
      const blob = await this.api.blob(`/announcements/${a.id}/video`);
      if (this.current()?.id === a.id) this.setVideo(URL.createObjectURL(blob));
    } catch {
      // Aperçu indisponible : l'annonce reste modifiable.
    }
  }

  private setVideo(url: string | null): void {
    const old = this.videoUrl();
    if (old) URL.revokeObjectURL(old);
    this.videoUrl.set(url);
  }

  private async load(): Promise<void> {
    const [items, announcements] = await Promise.all([
      this.api.get<AdminFeature[]>('/admin/features'),
      this.canAnnounce ? this.api.get<AdminAnnouncement[]>('/admin/announcements') : Promise.resolve([]),
    ]);
    this.items.set(items);
    this.announcements.set(announcements);
  }
}

/** Brouillon, en attente de l'activation de la fonctionnalité, ou publiée. */
function status(a: AdminAnnouncement): 'draft' | 'waiting' | 'published' {
  return a.publishedAt ? 'published' : a.ready ? 'waiting' : 'draft';
}

/** Les champs « datetime-local » travaillent en heure locale, l'API en UTC. */
function toLocal(iso?: string): string {
  if (!iso) return '';
  const date = new Date(iso);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

const toIso = (local: string): string | null => (local ? new Date(local).toISOString() : null);
