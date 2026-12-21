import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api } from '../core/api';
import { FeatureService } from '../core/feature.service';
import { CodePipe, I18n, Key, TranslatePipe } from '../core/i18n/i18n.service';
import { LatLon, Landmark } from '../core/models';
import { ToastService } from '../core/toast.service';
import { LocationPicker } from '../map/location-picker';
import { Rating } from '../shared/rating';
import { Icon } from '../shared/icon';
import { OpenBadge } from '../shared/open-badge';
import { SecureImage } from '../shared/secure-image';
import { AddressForm, AddressSubmission } from './address-form';
import { AddressShare } from './address-share';

@Component({
  selector: 'app-contributions',
  imports: [AddressForm, AddressShare, CodePipe, FormsModule, Icon, LocationPicker, OpenBadge, Rating, SecureImage, TranslatePipe],
  template: `
    <div class="page">
      <div class="page-head"><div><h1>{{ 'nav.contributions' | t }}</h1><p>{{ 'contributions.text' | t }}</p></div></div>
      <div class="grid cols-2 start">
        <section class="card"><h2 class="title">{{ 'contributions.place' | t }}</h2>
          @if (created(); as place) {
            <div class="created" role="status">
              <app-icon name="pin" [size]="34" />
              <p>{{ 'address.yours' | t }}</p>
              <strong>{{ place.address }}</strong>
              <p class="muted small-text">{{ 'address.pending' | t }}</p>
              <app-address-share [address]="place.address" />
            </div>
            <button type="button" class="btn ghost block" (click)="created.set(null)">{{ 'address.another' | t }}</button>
          } @else { <app-address-form [busy]="busy()" (saved)="send($event)" /> }</section>
        <div class="grid">
          @if (features.enabled('ROAD_RATINGS')) {
            <section class="card"><h2 class="title">{{ 'contributions.road' | t }}</h2>
              <form (ngSubmit)="rate()">
                <label class="field"><span>{{ 'contributions.roadName' | t }}</span><input type="text" name="road" [(ngModel)]="roadName" maxlength="150"></label>
                <div class="field"><span>{{ 'contributions.roadState' | t }}</span><app-rating [(value)]="rating" /></div>
                <label class="field"><span>{{ 'common.comment' | t }}</span><textarea name="comment" [(ngModel)]="comment" maxlength="500"></textarea></label>
                <app-location-picker [(point)]="roadPoint" />
                <button class="btn block" [disabled]="busy() || !rating() || !roadPoint()">{{ 'contributions.send' | t }}</button>
              </form></section>
          }
          <section class="card"><h2 class="title">{{ 'contributions.mine' | t }}</h2>
            <ul class="list">@for (item of mine(); track item.id) { <li>
              @if (item.photoPath; as path) { <img class="thumb" [secureSrc]="path" [alt]="item.name"> }
              <div class="grow"><strong>{{ item.address }}</strong><p class="muted small-text">{{ item.category | code: 'category' }} · {{ i18n.dateTime(item.createdAt) }}</p>
                @if (item.openingTime) { <app-open-badge [hours]="item" [full]="true" /> }
                @if (item.status === 'APPROVED') { <app-address-share [address]="item.address" [published]="true" /> }
                @if (item.photoPath && !item.photoChecked && item.status === 'APPROVED') { <p class="small-text muted">{{ 'photo.checking' | t }}</p> }
                @if (item.status !== 'REJECTED' && !item.photoPath) { <label class="btn ghost small add-photo"><app-icon name="camera" [size]="17" />{{ 'photo.add' | t }}<input #file type="file" class="sr-only" accept="image/*" [disabled]="busy()" (change)="addPhoto(item.id, file)"></label> }</div><span class="badge" [class.ok]="item.status === 'APPROVED'" [class.bad]="item.status === 'REJECTED'">{{ item.status | code: 'status' }}</span></li> } @empty { <li class="muted">{{ 'contributions.empty' | t }}</li> }</ul></section>
        </div>
      </div>
    </div>`,
  styles: `.thumb { width: 64px; height: 64px; object-fit: cover; border-radius: 10px; background: var(--input); } .add-photo { margin-top: 8px; } 
    .created { display: grid; justify-items: center; gap: 8px; text-align: center; padding: 20px 16px; margin-bottom: 14px; border-radius: 16px; background: var(--primary-soft); }
    .created > app-icon { color: var(--danger); } .created strong { font-size: 21px; line-height: 1.3; overflow-wrap: anywhere; user-select: all; }
    .created app-address-share { justify-content: center; }
    .start { align-items: start; } .title { margin-bottom: 16px; }`,
})
export class ContributionsPage {
  protected readonly features = inject(FeatureService);
  protected readonly i18n = inject(I18n);
  private readonly api = inject(Api);
  private readonly toasts = inject(ToastService);
  protected readonly mine = signal<Landmark[]>([]);
  protected readonly busy = signal(false);
  /** Adresse qui vient d'être envoyée, affichée en entier à son auteur. */
  protected readonly created = signal<Landmark | null>(null);
  protected readonly rating = signal(0);
  protected readonly roadPoint = signal<LatLon | null>(null);
  protected roadName = '';
  protected comment = '';

  constructor() {
    void this.load();
  }

  async send({ place, photo }: AddressSubmission): Promise<void> {
    await this.run(async () => {
      const created = await this.api.post<Landmark>('/contributions', place);
      // Le lieu est déjà enregistré : une photo refusée s'ajoute ensuite depuis « Mes propositions ».
      if (photo) await this.api.upload(`/contributions/${created.id}/photo`, photo).catch((error: unknown) => this.toasts.error(error));
      this.created.set(created);
      await this.load();
    });
  }

  async addPhoto(id: number, input: HTMLInputElement): Promise<void> {
    const photo = input.files?.[0];
    if (!photo) return;
    await this.run(async () => {
      await this.api.upload(`/contributions/${id}/photo`, photo);
      await this.load();
    }, 'photo.added');
    input.value = '';
  }

  async rate(): Promise<void> {
    await this.run(async () => {
      await this.api.post('/road-conditions', { roadName: this.roadName, rating: this.rating(), comment: this.comment, ...this.roadPoint()! });
      this.rating.set(0);
      this.roadPoint.set(null);
      this.roadName = this.comment = '';
    });
  }

  private async load(): Promise<void> {
    try {
      this.mine.set(await this.api.get<Landmark[]>('/contributions'));
    } catch (error) {
      this.toasts.error(error);
    }
  }

  private async run(action: () => Promise<void>, message: Key = 'contributions.sent'): Promise<void> {
    this.busy.set(true);
    try {
      await action();
      this.toasts.success(this.i18n.t(message));
    } catch (error) {
      this.toasts.error(error);
    } finally {
      this.busy.set(false);
    }
  }
}
