import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Key, TranslatePipe } from '../core/i18n/i18n.service';
import { PlaceCategory } from '../core/models';
import { PlaceCategories } from '../core/place-categories';
import { Icon, IconName, categoryIcon } from '../shared/icon';
import { Modal } from '../shared/modal';
import { AdminBase } from './admin-base';

/** Icônes proposées ; même liste que `CategoryDtos.ICONS` du serveur et que l'application mobile. */
export const CATEGORY_ICONS: IconName[] = [
  'pin', 'store', 'utensils', 'bed', 'fuel', 'hospital', 'pill', 'school', 'graduation', 'landmark', 'building', 'cart',
  'bag', 'wrench', 'camera', 'castle', 'signpost', 'heart', 'star', 'users', 'car', 'bike', 'phone', 'activity',
];

interface Edit { id: number | null; custom: boolean; labelFr: string; labelEn: string; icon: string; active: boolean }

@Component({
  selector: 'app-admin-categories',
  imports: [FormsModule, Icon, Modal, TranslatePipe],
  template: `
    <div class="page-head"><div><h1>{{ 'categories.title' | t }}</h1><p>{{ 'categories.text' | t }}</p></div>
      <button type="button" class="btn" (click)="add()"><app-icon name="plus" [size]="17" />{{ 'categories.add' | t }}</button></div>
    @for (group of groups(); track group.key) {
      <section class="block"><h2>{{ group.key | t }} <span class="muted num">({{ group.items.length }})</span></h2>
        <ul class="list">@for (item of group.items; track item.id) {
          <li [class.off]="!item.active"><span class="tile"><app-icon [name]="icon(item)" /></span>
            <div class="grow"><strong>{{ label(item) }}</strong>
              <p class="muted small-text">{{ 'categories.places' | t: { count: item.places } }}@if (!item.active) { · {{ 'categories.retired' | t }} }</p></div>
            @if (item.custom) { <button type="button" class="btn ghost small" (click)="edit(item)">{{ 'common.edit' | t }}</button> }
            @if (item.code !== 'OTHER') {
              <button type="button" class="btn ghost small" [disabled]="busy()" (click)="toggle(item)">{{ (item.active ? 'categories.retire' : 'categories.restore') | t }}</button>
            }</li>
        } @empty { <li class="muted">{{ 'admin.nothingHere' | t }}</li> }</ul></section>
    }
    @if (editing(); as e) {
      <app-modal [heading]="(e.id ? 'categories.edit' : 'categories.add') | t" [width]="560" (closed)="editing.set(null)">
        <form (ngSubmit)="save()">
          <div class="grid cols-2 pair">
            <label class="field"><span>{{ 'categories.labelFr' | t }}</span><input type="text" name="labelFr" [(ngModel)]="e.labelFr" maxlength="60" required [placeholder]="'categories.labelFrHint' | t"></label>
            <label class="field"><span>{{ 'categories.labelEn' | t }}</span><input type="text" name="labelEn" [(ngModel)]="e.labelEn" maxlength="60" required [placeholder]="'categories.labelEnHint' | t"></label>
          </div>
          <fieldset><legend>{{ 'categories.icon' | t }}</legend>
            <div class="icons" role="radiogroup">@for (name of icons; track name) {
              <button type="button" class="icon-choice" role="radio" [attr.aria-checked]="e.icon === name" [attr.aria-label]="name" (click)="editing.set({ ...e, icon: name })"><app-icon [name]="name" /></button>
            }</div></fieldset>
          <p class="muted small-text">{{ 'categories.preview' | t }} <span class="preview"><app-icon [name]="$any(e.icon)" [size]="16" />{{ (i18n.lang() === 'en' ? e.labelEn : e.labelFr) || '…' }}</span></p>
          <button class="btn block" [disabled]="busy() || !e.labelFr.trim() || !e.labelEn.trim()">{{ 'common.save' | t }}</button>
        </form></app-modal>
    }`,
  styles: `
    .block { margin-bottom: 22px; } .block h2 { font-size: 1.05rem; margin-bottom: 10px; }
    .list > li { gap: 14px; } .off { opacity: .62; } .pair { gap: 0 14px; }
    .icons { display: grid; grid-template-columns: repeat(auto-fill, minmax(46px, 1fr)); gap: 8px; }
    .icon-choice { height: 46px; border-radius: 12px; border: 1px solid var(--border); background: var(--card); color: var(--text); display: grid; place-items: center; cursor: pointer; }
    .icon-choice[aria-checked='true'] { border-color: var(--primary); background: var(--primary-soft); color: var(--primary-ink); box-shadow: 0 0 0 2px var(--primary-soft); }
    .preview { display: inline-flex; align-items: center; gap: 6px; padding: 3px 10px; border-radius: 999px; background: var(--primary-soft); color: var(--primary-ink); font-weight: 600; }
    @media (max-width: 640px) { .page-head { flex-wrap: wrap; } .list > li .btn { flex: 1; } }`,
})
export class AdminCategoriesPage extends AdminBase {
  private readonly store = inject(PlaceCategories);
  protected readonly icons = CATEGORY_ICONS;
  protected readonly items = signal<PlaceCategory[]>([]);
  protected readonly editing = signal<Edit | null>(null);
  /** Celles ajoutées par l'administration d'abord, puis les catégories intégrées. */
  protected readonly groups = computed(() => [
    { key: 'categories.custom' as const, items: this.items().filter((c) => c.custom) },
    { key: 'categories.builtIn' as const, items: this.items().filter((c) => !c.custom) },
  ]);

  constructor() {
    super();
    void this.run(() => this.load());
  }

  label(item: PlaceCategory): string {
    return item.custom ? (this.i18n.lang() === 'en' ? item.labelEn : item.labelFr) : this.i18n.code('category', item.code);
  }

  icon(item: PlaceCategory): IconName {
    return item.custom ? (CATEGORY_ICONS.includes(item.icon as IconName) ? (item.icon as IconName) : 'pin') : categoryIcon(item.code);
  }

  add(): void {
    this.editing.set({ id: null, custom: true, labelFr: '', labelEn: '', icon: 'pin', active: true });
  }

  edit(item: PlaceCategory): void {
    this.editing.set({ id: item.id, custom: item.custom, labelFr: item.labelFr, labelEn: item.labelEn, icon: item.icon, active: item.active });
  }

  save(): Promise<void> {
    const { id, labelFr, labelEn, icon, active } = this.editing()!;
    const body = { labelFr: labelFr.trim(), labelEn: labelEn.trim(), icon, active };
    return this.run(async () => {
      if (id) await this.api.put(`/admin/landmark-categories/${id}`, body);
      else await this.api.post('/admin/landmark-categories', body);
      this.editing.set(null);
      await this.load();
    }, this.i18n.t('common.saved'));
  }

  /** Retirer une catégorie la masque des formulaires ; les lieux qui la portent la gardent. */
  toggle(item: PlaceCategory): Promise<void> {
    // Les catégories intégrées n'ont pas de libellé enregistré : le serveur ne garde que le changement d'état.
    const key = `category.${item.code}` as Key;
    const body = item.custom
      ? { labelFr: item.labelFr, labelEn: item.labelEn, icon: item.icon, active: !item.active }
      : { labelFr: this.i18n.t(key, {}, 'fr'), labelEn: this.i18n.t(key, {}, 'en'), icon: categoryIcon(item.code), active: !item.active };
    return this.run(async () => {
      await this.api.put(`/admin/landmark-categories/${item.id}`, body);
      await this.load();
    }, this.i18n.t(item.active ? 'categories.retiredDone' : 'categories.restoredDone'));
  }

  private async load(): Promise<void> {
    const list = await this.api.get<PlaceCategory[]>('/admin/landmark-categories');
    this.items.set(list);
    this.store.remember(list);
    void this.store.load(true);
  }
}
