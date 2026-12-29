import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '../core/i18n/i18n.service';
import { Icon } from '../shared/icon';

/** Page introuvable : grand « 404 » aux couleurs du drapeau et raccourcis vers les pages les plus utiles (Bootstrap). */
@Component({
  selector: 'app-not-found',
  imports: [Icon, RouterLink, TranslatePipe],
  template: `
    <div class="page narrow d-flex flex-column align-items-center text-center py-5">
      <div class="code" aria-hidden="true">4<span class="pin"><app-icon name="compass" [size]="64" /></span>4</div>
      <h1 class="mb-2">{{ 'notFound.title' | t }}</h1>
      <p class="text-body-secondary fs-5 mb-4">{{ 'notFound.text' | t }}</p>
      <div class="actions d-flex flex-wrap justify-content-center gap-2">
        <a class="btn btn-primary btn-lg" routerLink="/"><app-icon name="map" />{{ 'notFound.back' | t }}</a>
        <a class="btn btn-outline-primary btn-lg" routerLink="/planificateur"><app-icon name="route" />{{ 'nav.planner' | t }}</a>
        <a class="btn btn-outline-secondary btn-lg" routerLink="/a-proximite"><app-icon name="pin" />{{ 'nav.nearby' | t }}</a>
      </div>
    </div>`,
  styles: `
    .code { display: flex; align-items: center; gap: 8px; font: 800 clamp(88px, 18vw, 150px)/1 var(--heading); letter-spacing: -.06em;
      background: linear-gradient(100deg, #007a5e 0%, #00a37c 45%, #ce1126 70%, #fcd116 100%); -webkit-background-clip: text; background-clip: text; color: transparent; margin-bottom: 18px; }
    .pin { display: grid; place-items: center; width: .9em; height: .9em; border-radius: 50%; color: #007a5e; -webkit-text-fill-color: initial;
      background: radial-gradient(circle, color-mix(in srgb, #3fd3a6 40%, var(--card)), var(--card) 70%); box-shadow: var(--glow); }
    .pin app-icon { animation: spin 6s cubic-bezier(.5, 0, .5, 1) infinite; }
    :host-context([data-theme='dark']) .pin { color: #3fd3a6; }
    @keyframes spin { 0%, 15% { rotate: 0deg; } 50%, 65% { rotate: 200deg; } 100% { rotate: 360deg; } }
    .btn-lg app-icon { margin-right: 2px; }
    @media (max-width: 640px) { .actions { flex-direction: column; align-self: stretch; } }`,
})
export class NotFoundPage {}
