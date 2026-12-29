import { Component, signal } from '@angular/core';
import { CodePipe, TranslatePipe } from '../core/i18n/i18n.service';
import { Landmark, Page } from '../core/models';
import { LandmarkForm, LandmarkSubmission } from '../landmarks/landmark-form';
import { Icon } from '../shared/icon';
import { Modal } from '../shared/modal';
import { Pager } from '../shared/pager';
import { OpenBadge } from '../shared/open-badge';
import { AdminBase } from './admin-base';

@Component({
  selector: 'app-admin-landmarks',
  imports: [CodePipe, Icon, LandmarkForm, Modal, OpenBadge, Pager, TranslatePipe],
  template: `
    <div class="page-head"><div><h1>{{ 'admin.landmarks' | t }}</h1><p>{{ 'admin.landmarksText' | t }}</p></div><button type="button" class="btn" (click)="editing.set('new')"><app-icon name="plus" [size]="18" />{{ 'common.add' | t }}</button></div>
    @if (page(); as p) {
      <div class="card table-wrap stack"><table><thead><tr><th>{{ 'landmark.name' | t }}</th><th>{{ 'landmark.localNames' | t }}</th><th>{{ 'common.category' | t }}</th><th>{{ 'landmark.neighborhood' | t }}</th><th>{{ 'common.city' | t }}</th><th>{{ 'hours.title' | t }}</th><th></th></tr></thead><tbody>
        @for (item of p.items; track item.id) { <tr><td class="lead"><strong>{{ item.name }}</strong></td><td [attr.data-label]="'landmark.localNames' | t">{{ item.localNames.join(', ') || '—' }}</td><td [attr.data-label]="'common.category' | t">{{ item.category | code: 'category' }}</td><td [attr.data-label]="'landmark.neighborhood' | t">{{ item.neighborhood || '—' }}</td><td [attr.data-label]="'common.city' | t">{{ item.city || '—' }}</td><td [attr.data-label]="'hours.title' | t">@if (item.openingTime) { <app-open-badge [hours]="item" /> } @else { — }</td><td><div class="hrow"><button type="button" class="btn ghost small" (click)="editing.set(item)">{{ 'common.edit' | t }}</button><button type="button" class="icon-btn" (click)="remove(item)" [attr.aria-label]="('common.delete' | t) + ' ' + item.name"><app-icon name="trash" [size]="17" /></button></div></td></tr> }
        @empty { <tr><td colspan="7" class="muted">{{ 'admin.nothingHere' | t }}</td></tr> }
      </tbody></table></div><app-pager [page]="p" (go)="load($event)" />
    }
    @if (editing(); as e) { <app-modal [heading]="(e === 'new' ? 'admin.newLandmark' : 'common.edit') | t" [width]="620" (closed)="editing.set(null)"><app-landmark-form [value]="e === 'new' ? null : e" [submitLabel]="'common.save' | t" [busy]="busy()" (saved)="save($event)" /></app-modal> }`,
})
export class AdminLandmarksPage extends AdminBase {
  protected readonly page = signal<Page<Landmark> | null>(null);
  protected readonly editing = signal<Landmark | 'new' | null>(null);

  constructor() {
    super();
    void this.load(0);
  }

  load(page: number): Promise<void> {
    return this.run(async () => this.page.set(await this.api.get<Page<Landmark>>('/admin/contributions', { status: 'APPROVED', page })));
  }

  save({ place, photo }: LandmarkSubmission): Promise<void> {
    const current = this.editing();
    return this.run(async () => {
      const saved = await (current && current !== 'new' ? this.api.put<Landmark>(`/admin/landmarks/${current.id}`, place) : this.api.post<Landmark>('/admin/landmarks', place));
      this.editing.set(null);
      if (photo) await this.api.upload(`/admin/landmarks/${saved.id}/photo`, photo).catch((error: unknown) => this.toasts.error(error));
      await this.load(this.page()?.page ?? 0);
    }, this.i18n.t('common.saved'));
  }

  remove(item: Landmark): Promise<void> {
    return this.run(async () => {
      await this.api.delete(`/admin/landmarks/${item.id}`);
      await this.load(this.page()?.page ?? 0);
    }, this.i18n.t('common.saved'));
  }
}
