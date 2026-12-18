import { Component, inject, signal } from '@angular/core';
import { Api } from '../core/api';
import { CodePipe, I18n, TranslatePipe } from '../core/i18n/i18n.service';
import { Page, Trip, TripDetail } from '../core/models';
import { ToastService } from '../core/toast.service';
import { MapView } from '../map/map-view';
import { Icon, MODE_ICONS } from '../shared/icon';
import { Modal } from '../shared/modal';
import { Pager } from '../shared/pager';

@Component({
  selector: 'app-history',
  imports: [CodePipe, Icon, MapView, Modal, Pager, TranslatePipe],
  template: `
    <div class="page narrow">
      <div class="page-head"><div><h1>{{ 'nav.history' | t }}</h1><p>{{ 'history.text' | t }}</p></div>
        @if (page()?.total) { <button type="button" class="btn danger small" (click)="confirm.set(true)"><app-icon name="trash" [size]="17" />{{ 'history.clear' | t }}</button> }</div>
      @if (page(); as p) {
        <ul class="list">
          @for (trip of p.items; track trip.id) {
            <li><span class="tile"><app-icon [name]="icons[trip.mode]" /></span>
              <div class="grow"><strong>{{ trip.origin }} → {{ trip.destination }}</strong>
                <p class="muted small-text num">{{ i18n.dateTime(trip.startedAt) }}@if (trip.endedAt) { – {{ i18n.time(trip.endedAt) }} } · {{ i18n.distance(trip.distanceM) }}@if (trip.durationS) { · {{ i18n.duration(trip.durationS) }} }</p></div>
              <span class="badge" [class.ok]="trip.status === 'FINISHED'">{{ trip.status | code: 'tripStatus' }}</span>
              <button type="button" class="btn ghost small" (click)="open(trip)">{{ 'common.details' | t }}</button>
              <button type="button" class="icon-btn" (click)="remove(trip)" [attr.aria-label]="'history.delete' | t"><app-icon name="trash" [size]="18" /></button></li>
          }
        </ul>
        @if (!p.total) { <div class="empty"><app-icon name="history" [size]="36" /><h2>{{ 'history.emptyTitle' | t }}</h2><p>{{ 'history.empty' | t }}</p></div> }
        <app-pager [page]="p" (go)="load($event)" />
      }
    </div>
    @if (detail(); as d) {
      <app-modal [heading]="d.trip.destination" [width]="640" (closed)="detail.set(null)">
        @if (d.route) { <app-map [routes]="[d.route]" [selectedId]="d.route.id" [origin]="d.route.origin" [destination]="d.route.destination" /> }
        <p class="mt muted">{{ 'history.reroutes' | t: { n: d.trip.rerouteCount } }}</p>
        <ul class="events">@for (event of d.events; track $index) { <li><span class="num muted">{{ i18n.time(event.at) }}</span> {{ event.type | code: 'tripEvent' }}</li> }</ul>
        @if (d.route?.alerts?.length) { <h3 class="mt">{{ 'history.incidents' | t }}</h3><ul class="events">@for (alert of d.route!.alerts; track alert.id) { <li>{{ alert.type | code: 'reportType' }}</li> }</ul> }
      </app-modal>
    }
    @if (confirm()) {
      <app-modal [heading]="'history.clearTitle' | t" (closed)="confirm.set(false)"><p class="muted">{{ 'history.clearText' | t }}</p><button type="button" class="btn danger block mt" (click)="clear()">{{ 'history.clear' | t }}</button></app-modal>
    }`,
  styles: `app-map { height: 300px; border-radius: 12px; overflow: hidden; } .events { list-style: none; display: grid; gap: 6px; margin-top: 8px; }`,
})
export class HistoryPage {
  protected readonly i18n = inject(I18n);
  private readonly api = inject(Api);
  private readonly toasts = inject(ToastService);
  protected readonly icons = MODE_ICONS;
  protected readonly page = signal<Page<Trip> | null>(null);
  protected readonly detail = signal<TripDetail | null>(null);
  protected readonly confirm = signal(false);

  constructor() {
    void this.load(0);
  }

  load(page: number): Promise<void> {
    return this.run(async () => this.page.set(await this.api.get<Page<Trip>>('/trips/history', { page })));
  }

  open(trip: Trip): Promise<void> {
    return this.run(async () => this.detail.set(await this.api.get<TripDetail>(`/trips/${trip.id}`)));
  }

  remove(trip: Trip): Promise<void> {
    return this.run(async () => {
      await this.api.delete(`/trips/${trip.id}`);
      await this.load(this.page()!.page);
    });
  }

  clear(): Promise<void> {
    return this.run(async () => {
      await this.api.delete('/trips/history');
      this.confirm.set(false);
      await this.load(0);
    });
  }

  private async run(action: () => Promise<void>): Promise<void> {
    try {
      await action();
    } catch (error) {
      this.toasts.error(error);
    }
  }
}
