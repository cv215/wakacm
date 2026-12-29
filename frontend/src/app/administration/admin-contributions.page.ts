import { Component, signal } from '@angular/core';
import { CodePipe, TranslatePipe } from '../core/i18n/i18n.service';
import { ContributionStatus, Landmark, Page, RoadCondition } from '../core/models';
import { Pager } from '../shared/pager';
import { Rating } from '../shared/rating';
import { SecureImage } from '../shared/secure-image';
import { OpenBadge } from '../shared/open-badge';
import { AdminBase } from './admin-base';
import { Decision, DecisionBar } from './decision-bar';
import { FixDemand, FixRequest } from './fix-request';

@Component({
  selector: 'app-admin-contributions',
  imports: [CodePipe, DecisionBar, FixRequest, OpenBadge, Pager, Rating, SecureImage, TranslatePipe],
  template: `
    <div class="page-head"><h1>{{ 'nav.contributions' | t }}</h1></div>
    <h2>{{ 'photos.title' | t }}@if (photos()?.total; as total) { <span class="badge">{{ total }}</span> }</h2>
    <p class="muted">{{ 'photos.text' | t }}</p>
    @if (photos(); as p) {
      <ul class="list">@for (item of p.items; track item.id) {
        <li><div class="grow"><img class="photo big" [secureSrc]="item.photoPath!" [alt]="item.name">
          <div class="hrow between wrap"><strong>{{ item.address }}</strong><span class="badge" [class.ok]="item.status === 'APPROVED'">{{ item.status | code: 'status' }}</span></div>
          <p class="muted small-text">{{ item.category | code: 'category' }} · {{ i18n.dateTime(item.createdAt) }} · <a [href]="osm(item)" target="_blank" rel="noopener">OpenStreetMap</a></p>
          <app-decision-bar [busy]="busy()" [approveLabel]="item.status === 'PENDING' ? 'photo.approvePlace' : 'photo.approve'" rejectLabel="photo.reject" placeholder="photo.rejectReason" (decided)="decidePhoto(item.id, $event)" />
          @if (item.status === 'PENDING') { <app-fix-request [busy]="busy()" (requested)="askFix(item.id, $event)" /> }</div></li>
      } @empty { <li class="muted">{{ 'photos.empty' | t }}</li> }</ul><app-pager [page]="p" (go)="loadPhotos($event)" />
    }
    <div class="hrow between wrap places"><h2>{{ 'contributions.places' | t }}</h2><div class="chips">@for (item of statuses; track item) { <button type="button" class="chip" [attr.aria-pressed]="status() === item" (click)="choose(item)">{{ item | code: 'status' }}</button> }</div></div>
    @if (landmarks(); as p) {
      <ul class="list">@for (item of p.items; track item.id) {
        <li><div class="grow"><div class="hrow between wrap"><strong>{{ item.name }}</strong><span class="badge">{{ item.category | code: 'category' }}</span></div>
          <p>{{ item.address }}</p>
          @if (item.openingTime) { <app-open-badge [hours]="item" [full]="true" /> }
          <p class="muted small-text">{{ item.localNames.length ? item.localNames.join(', ') + ' · ' : '' }}{{ item.lat.toFixed(5) }}, {{ item.lon.toFixed(5) }} · <a [href]="osm(item)" target="_blank" rel="noopener">OpenStreetMap</a></p>
          @if (item.accuracyM; as metres) { <p class="small-text">{{ 'onSite.admin' | t: { metres: ceil(metres) } }}</p> }
          @if (item.description) { <p>{{ item.description }}</p> }
          @if (item.photoPath; as path) { <img class="photo" [secureSrc]="path" [alt]="item.name"><button type="button" class="link" [disabled]="busy()" (click)="removePhoto(item.id)">{{ 'photo.remove' | t }}</button> }
          @if (item.status === 'TO_FIX') {
            <div class="asked"><strong>{{ 'fix.asked' | t }}</strong> {{ issueList(item.fixIssues) }}@if (item.fixComment) { <span class="muted"> · « {{ item.fixComment }} »</span> }</div>
          }
          @if (item.status === 'PENDING') {
            <app-decision-bar [busy]="busy()" (decided)="decide('contributions', item.id, $event)" />
            <app-fix-request [busy]="busy()" (requested)="askFix(item.id, $event)" />
          }</div></li>
      } @empty { <li class="muted">{{ 'admin.nothingHere' | t }}</li> }</ul><app-pager [page]="p" (go)="loadLandmarks($event)" />
    }
    <h2>{{ 'contributions.roads' | t }}</h2>
    @if (roads(); as p) {
      <ul class="list">@for (item of p.items; track item.id) {
        <li><div class="grow"><div class="hrow between wrap"><strong>{{ item.roadName || ('contributions.unnamedRoad' | t) }}</strong><app-rating [value]="item.rating" [readonly]="true" /></div>
          <p class="muted small-text">{{ i18n.dateTime(item.createdAt) }} · {{ item.lat.toFixed(5) }}, {{ item.lon.toFixed(5) }} · <a [href]="osm(item)" target="_blank" rel="noopener">OpenStreetMap</a></p>@if (item.comment) { <p>{{ item.comment }}</p> }
          @if (item.status === 'PENDING') { <app-decision-bar [busy]="busy()" (decided)="decide('road-conditions', item.id, $event)" /> }</div></li>
      } @empty { <li class="muted">{{ 'admin.nothingHere' | t }}</li> }</ul><app-pager [page]="p" (go)="loadRoads($event)" />
    }`,
  styles: `.photo { display: block; width: min(100%, 320px); max-height: 220px; object-fit: cover; border-radius: 12px; margin: 10px 0 6px; background: var(--input); }
    .photo.big { width: min(100%, 520px); max-height: 380px; object-fit: contain; margin-top: 0; }
    .asked { margin-top: 10px; padding: 10px 12px; border-radius: 10px; background: color-mix(in srgb, #fcd116 12%, var(--card)); border: 1px solid color-mix(in srgb, #d39a2a 40%, var(--border)); font-size: 14px; }
    h2 { margin: 22px 0 12px; display: flex; align-items: center; gap: 10px; } .places { margin-top: 10px; } .places h2 { margin-bottom: 0; }`,
})
export class AdminContributionsPage extends AdminBase {
  protected readonly ceil = Math.ceil;
  protected readonly statuses: ContributionStatus[] = ['PENDING', 'TO_FIX', 'APPROVED', 'REJECTED'];
  protected readonly status = signal<ContributionStatus>('PENDING');
  protected readonly landmarks = signal<Page<Landmark> | null>(null);
  protected readonly roads = signal<Page<RoadCondition> | null>(null);
  protected readonly photos = signal<Page<Landmark> | null>(null);

  constructor() {
    super();
    void this.loadPhotos(0);
    this.choose('PENDING');
  }

  loadPhotos(page: number): Promise<void> {
    return this.run(async () => this.photos.set(await this.api.get<Page<Landmark>>('/admin/photos', { page })));
  }

  /** Refus : la photo est supprimée et l'auteur reçoit une notification avec le motif. */
  decidePhoto(id: number, decision: Decision): Promise<void> {
    return this.run(async () => {
      await this.api.put(`/admin/photos/${id}`, decision);
      await Promise.all([this.loadPhotos(this.photos()?.page ?? 0), this.loadLandmarks(this.landmarks()?.page ?? 0)]);
    }, this.i18n.t('common.saved'));
  }

  choose(status: ContributionStatus): void {
    this.status.set(status);
    void this.loadLandmarks(0);
    void this.loadRoads(0);
  }

  loadLandmarks(page: number): Promise<void> {
    return this.run(async () => this.landmarks.set(await this.api.get<Page<Landmark>>('/admin/contributions', { status: this.status(), page })));
  }

  loadRoads(page: number): Promise<void> {
    return this.run(async () => this.roads.set(await this.api.get<Page<RoadCondition>>('/admin/road-conditions', { status: this.status(), page })));
  }

  decide(kind: 'contributions' | 'road-conditions', id: number, decision: Decision): Promise<void> {
    return this.run(async () => {
      await this.api.put(`/admin/${kind}/${id}`, decision);
      await (kind === 'contributions' ? Promise.all([this.loadLandmarks(0), this.loadPhotos(0)]) : this.loadRoads(0));
    }, this.i18n.t('common.saved'));
  }

  /** L'adresse passe « à corriger » et son auteur est prévenu (notification et e-mail). */
  askFix(id: number, demand: FixDemand): Promise<void> {
    return this.run(async () => {
      await this.api.post(`/admin/contributions/${id}/fix`, demand);
      await Promise.all([this.loadLandmarks(this.landmarks()?.page ?? 0), this.loadPhotos(this.photos()?.page ?? 0)]);
    }, this.i18n.t('fix.sent'));
  }

  issueList(issues: string[] | undefined): string {
    return (issues ?? []).map((issue) => this.i18n.code('fixIssue', issue)).join(', ');
  }

  removePhoto(id: number): Promise<void> {
    return this.decidePhoto(id, { approved: false, comment: null });
  }

  osm({ lat, lon }: { lat: number; lon: number }): string {
    return `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=18/${lat}/${lon}`;
  }
}
