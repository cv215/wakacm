import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api } from '../core/api';
import { CodePipe, I18n, TranslatePipe } from '../core/i18n/i18n.service';
import { LatLon, Page, REPORT_TYPES, Report, ReportType } from '../core/models';
import { ToastService } from '../core/toast.service';
import { LocationPicker } from '../map/location-picker';
import { Icon } from '../shared/icon';
import { Pager } from '../shared/pager';
import { SecureImage } from '../shared/secure-image';

const MAX_PHOTOS = 3;

@Component({
  selector: 'app-reports',
  imports: [CodePipe, FormsModule, Icon, LocationPicker, Pager, SecureImage, TranslatePipe],
  template: `
    <div class="page">
      <div class="page-head"><div><h1>{{ 'nav.reports' | t }}</h1><p>{{ 'reports.text' | t }}</p></div></div>
      <div class="grid cols-2 start">
        <section class="card"><h2 class="title">{{ 'reports.new' | t }}</h2>
          <form (ngSubmit)="send()">
            <fieldset><legend>{{ 'reports.type' | t }}</legend><div class="chips">@for (item of types; track item) { <button type="button" class="chip" [attr.aria-pressed]="type() === item" (click)="type.set(item)">{{ item | code: 'reportType' }}</button> }</div></fieldset>
            <app-location-picker [(point)]="point" />
            <label class="field"><span>{{ 'common.description' | t }}</span><textarea name="description" [(ngModel)]="description" maxlength="1000"></textarea></label>
            <label class="field"><span>{{ 'reports.photos' | t }}</span><input #file type="file" accept="image/jpeg,image/png" multiple (change)="choose(file)"><small>{{ 'reports.photosHint' | t }}</small></label>
            <button class="btn block" [disabled]="busy() || !type() || !point()">{{ 'reports.send' | t }}</button>
          </form></section>
        <section class="card"><h2 class="title">{{ 'reports.mine' | t }}</h2>
          @if (page(); as p) {
            <ul class="list">
              @for (item of p.items; track item.id) {
                <li><div class="grow"><div class="row wrap"><strong>{{ item.type | code: 'reportType' }}</strong><span class="badge" [class.ok]="item.status === 'VALIDATED'" [class.bad]="item.status === 'REJECTED'" [class.warn]="item.status === 'PENDING'">{{ item.status | code: 'status' }}</span></div>
                  @if (item.description) { <p>{{ item.description }}</p> }<p class="muted small-text">{{ i18n.dateTime(item.createdAt) }}</p>
                  @if (item.photoIds.length) { <div class="photos">@for (id of item.photoIds; track id) { <img [secureSrc]="'/reports/' + item.id + '/photos/' + id" [alt]="'reports.photo' | t"> }</div> }</div></li>
              } @empty { <li class="muted">{{ 'reports.empty' | t }}</li> }
            </ul><app-pager [page]="p" (go)="load($event)" />
          }</section>
      </div>
      <p class="notice mt"><app-icon name="shield" />{{ 'reports.notice' | t }}</p>
    </div>`,
  styles: `.start { align-items: start; } .title { margin-bottom: 16px; } input[type='file'] { padding: 10px; border: 1px dashed var(--input-border); border-radius: 10px; width: 100%; } .photos { margin-top: 8px; }`,
})
export class ReportsPage {
  protected readonly i18n = inject(I18n);
  private readonly api = inject(Api);
  private readonly toasts = inject(ToastService);
  protected readonly types = REPORT_TYPES;
  protected readonly type = signal<ReportType | null>(null);
  protected readonly point = signal<LatLon | null>(null);
  protected readonly busy = signal(false);
  protected readonly page = signal<Page<Report> | null>(null);
  protected description = '';
  private files: File[] = [];
  private fileInput?: HTMLInputElement;

  constructor() {
    void this.load(0);
  }

  choose(input: HTMLInputElement): void {
    this.fileInput = input;
    this.files = [...(input.files ?? [])].slice(0, MAX_PHOTOS);
  }

  async load(page: number): Promise<void> {
    try {
      this.page.set(await this.api.get<Page<Report>>('/reports', { page, size: 10 }));
    } catch (error) {
      this.toasts.error(error);
    }
  }

  async send(): Promise<void> {
    this.busy.set(true);
    try {
      const report = await this.api.post<Report>('/reports', { type: this.type(), description: this.description || null, ...this.point()! });
      // Le signalement est déjà enregistré : une photo refusée ne doit pas le faire renvoyer.
      for (const file of this.files) await this.api.upload(`/reports/${report.id}/photos`, file).catch((error: unknown) => this.toasts.error(error));
      this.toasts.success(this.i18n.t('reports.sent'));
      this.type.set(null);
      this.point.set(null);
      this.description = '';
      this.files = [];
      if (this.fileInput) this.fileInput.value = '';
      await this.load(0);
    } catch (error) {
      this.toasts.error(error);
    } finally {
      this.busy.set(false);
    }
  }
}
