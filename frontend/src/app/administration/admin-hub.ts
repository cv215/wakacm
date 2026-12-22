import { NgComponentOutlet } from '@angular/common';
import { Component, Type, computed, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { map } from 'rxjs';
import { Api } from '../core/api';
import { AuthService } from '../core/auth.service';
import { Key, TranslatePipe } from '../core/i18n/i18n.service';

/** Onglet d'un espace d'administration : une page existante, montrée seulement à qui a l'une des permissions. */
export interface HubTab {
  key: string;
  label: Key;
  permissions: string[];
  load: () => Promise<Type<unknown>>;
  /** Nombre affiché à côté du titre (éléments en attente), lu sur le serveur. */
  count?: (api: Api) => Promise<number>;
}

export interface HubData { title: Key; text?: Key; tabs: HubTab[] }

/**
 * Espace d'administration de la maquette (Modération, Lieux & Géographie, Paramètres) : un titre, des onglets, et
 * sous chaque onglet la page d'administration qui existait déjà, avec ses règles et ses permissions. L'onglet ouvert
 * est gardé dans l'adresse (?onglet=…) pour pouvoir partager le lien ou revenir en arrière.
 */
@Component({
  selector: 'app-admin-hub',
  imports: [NgComponentOutlet, TranslatePipe],
  template: `
    <header class="hub-head"><h1>{{ data().title | t }}</h1>@if (data().text; as text) { <p class="muted">{{ text | t }}</p> }</header>
    @if (tabs().length > 1) {
      <div class="tabs" role="tablist" [attr.aria-label]="data().title | t">
        @for (tab of tabs(); track tab.key) {
          <button type="button" role="tab" [id]="'tab-' + tab.key" [attr.aria-selected]="tab.key === current()?.key" [attr.aria-controls]="'panel-' + tab.key" (click)="open(tab.key)">
            {{ tab.label | t }}@if (counts()[tab.key]; as n) { <span class="count num">{{ n }}</span> }
          </button>
        }
      </div>
    }
    @if (current(); as tab) {
      <section class="panel" role="tabpanel" [id]="'panel-' + tab.key" [attr.aria-labelledby]="'tab-' + tab.key">
        @if (component(); as page) { <ng-container *ngComponentOutlet="page" /> }
      </section>
    }`,
  styles: `
    :host { display: grid; grid-template-columns: minmax(0, 1fr); gap: 18px; }
    .hub-head h1 { margin: 0; } .hub-head p { margin-top: 4px; }
    .tabs { display: flex; gap: 6px; padding: 5px; border-radius: 12px; background: var(--card); border: 1px solid var(--border); width: max-content; max-width: 100%; overflow-x: auto; }
    .tabs button { display: inline-flex; align-items: center; gap: 8px; min-height: 40px; padding: 0 16px; border: 0; border-radius: 9px; background: none; color: var(--muted); font: inherit; font-weight: 700; white-space: nowrap; cursor: pointer; }
    .tabs button:hover { color: var(--text); }
    .tabs button[aria-selected='true'] { background: #007a5e; color: #fff; box-shadow: 0 2px 8px rgb(0 0 0 / .14); }
    .count { min-width: 22px; padding: 1px 7px; border-radius: 99px; font-size: 12.5px; background: var(--primary-soft); color: var(--primary-ink); text-align: center; }
    button[aria-selected='true'] .count { background: rgb(255 255 255 / .22); color: inherit; }
    /* La page placée dans l'onglet garde ses actions et son texte, mais pas son grand titre : il est déjà en haut. */
    .panel ::ng-deep .page-head h1 { display: none; }
    .panel ::ng-deep .page-head { margin-bottom: 14px; }
    .panel { min-width: 0; }
    /* Téléphone : onglets répartis sur la largeur, à la ligne si besoin, tous visibles sans défilement caché. */
    @media (max-width: 640px) {
      .tabs { flex-wrap: wrap; width: auto; overflow: visible; }
      .tabs button { flex: 1 1 128px; justify-content: center; padding: 0 10px; white-space: normal; text-align: center; line-height: 1.2; }
    }`,
})
export class AdminHub {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  private readonly api = inject(Api);

  protected readonly data = toSignal(this.route.data.pipe(map((d) => d as HubData)), { requireSync: true });
  private readonly asked = toSignal(this.route.queryParamMap.pipe(map((q) => q.get('onglet'))), { initialValue: null });
  protected readonly tabs = computed(() => {
    this.auth.user();
    return this.data().tabs.filter((tab) => tab.permissions.some((p) => this.auth.can(p)));
  });
  protected readonly current = computed(() => this.tabs().find((t) => t.key === this.asked()) ?? this.tabs().at(0) ?? null);
  protected readonly component = signal<Type<unknown> | null>(null);
  protected readonly counts = signal<Record<string, number>>({});

  constructor() {
    effect(() => {
      const tab = this.current();
      this.component.set(null);
      if (tab) void tab.load().then((page) => { if (this.current() === tab) this.component.set(page); });
    });
    effect(() => {
      for (const tab of this.tabs()) {
        if (!tab.count) continue;
        tab.count(this.api).then((n) => this.counts.update((all) => ({ ...all, [tab.key]: n })), () => undefined);
      }
    });
  }

  open(key: string): void {
    void this.router.navigate([], { relativeTo: this.route, queryParams: { onglet: key }, replaceUrl: true });
  }
}
