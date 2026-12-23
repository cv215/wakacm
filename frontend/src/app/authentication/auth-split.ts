import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '../core/i18n/i18n.service';
import { DisplayTools } from '../layouts/display-tools';
import { Logo } from '../layouts/logo';
import { CityMap } from '../public/city-map';
import { Icon, IconName } from '../shared/icon';

/** Mise en page de la connexion et de l'inscription : carte illustrée d'un côté, formulaire de l'autre. */
@Component({
  selector: 'app-auth-split',
  imports: [CityMap, DisplayTools, Icon, Logo, RouterLink, TranslatePipe],
  template: `
    <aside class="public-night">
      <app-city-map />
      <div class="top"><a routerLink="/" aria-label="MyWakaCM"><app-logo /></a><p class="city"><span class="dot"></span>{{ 'home.mapCity' | t }}</p></div>
      <div class="bottom">
        <p class="eyebrow line">{{ 'hero.kicker' | t }}</p>
        <p class="title">{{ 'hero.title' | t }}<b>.</b></p>
        <p class="coords"><span>4.05° N · 9.70° E</span><app-icon name="compass" /></p>
      </div>
    </aside>
    <div class="side">
      <div class="bar"><a class="back" routerLink="/"><app-icon name="arrow-left" [size]="17" />{{ 'notFound.back' | t }}</a><app-display-tools /></div>
      <section>
        <div class="panel">
          <div class="head">
            <span class="tile"><app-icon [name]="icon()" [size]="22" /></span>
            <div><p class="eyebrow">{{ 'auth.space' | t }}</p><h1>{{ heading() }}.</h1></div>
          </div>
          @if (text()) { <p class="muted lead">{{ text() }}</p> }
          <ng-content />
        </div>
        <p class="secure"><app-icon name="shield-check" [size]="16" />{{ 'auth.secure' | t }}</p>
      </section>
    </div>`,
  styles: `
    :host { display: grid; grid-template-columns: minmax(0, 11fr) minmax(0, 14fr); min-height: 100dvh; padding: 24px; }
    aside { position: sticky; top: 24px; height: calc(100dvh - 48px); min-height: 520px; overflow: hidden; border-radius: 24px; display: flex; flex-direction: column; justify-content: space-between; padding: 40px; }
    app-city-map { position: absolute; inset: 0; }
    app-city-map::after { content: ''; position: absolute; inset: 0; background: linear-gradient(rgb(16 24 20 / .6), rgb(16 24 20 / .35) 40%, rgb(16 24 20 / .95) 85%); }
    .top, .bottom { position: relative; }
    .top { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
    .top a { text-decoration: none; border-radius: 10px; }
    .city { display: flex; align-items: center; gap: 9px; padding: 6px 13px; border: 1px solid #34564a; border-radius: 99px; background: rgb(15 34 28 / .9); font-size: 14px; font-weight: 650; white-space: nowrap; }
    .dot { width: 8px; height: 8px; border-radius: 50%; background: var(--primary); }
    .title { font: 800 clamp(38px, 4vw, 60px)/1.05 var(--heading); letter-spacing: -.06em; margin: 18px 0 28px; text-wrap: balance; }
    .title b { color: var(--primary-ink); }
    .coords { display: flex; align-items: center; justify-content: space-between; padding-top: 16px; border-top: 1px solid #3e5a50; font: 13px ui-monospace, Consolas, monospace; }
    .side { display: flex; flex-direction: column; padding: 8px 24px 24px 48px; min-width: 0; }
    .bar { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
    .back { display: inline-flex; align-items: center; gap: 9px; min-height: 44px; color: var(--muted); font-size: 14px; font-weight: 650; text-decoration: none; }
    .back:hover { color: var(--text); }
    .side { position: relative; isolation: isolate; }
    /* Halo vert et trame de points discrets derrière la carte du formulaire. */
    .side::before { content: ''; position: absolute; inset: 0; z-index: -1; pointer-events: none;
      background: radial-gradient(circle at 50% 45%, color-mix(in srgb, var(--primary) 18%, transparent), transparent 55%),
        radial-gradient(color-mix(in srgb, var(--primary-ink) 14%, transparent) 1px, transparent 1.5px) 0 0 / 22px 22px;
      mask-image: radial-gradient(circle at 50% 50%, #000 30%, transparent 75%); }
    section { width: 100%; max-width: 480px; margin: auto; padding: 28px 0; }
    .panel { position: relative; padding: 40px 40px 30px; border: 1px solid color-mix(in srgb, var(--primary-ink) 18%, var(--border)); border-radius: 26px;
      background: linear-gradient(180deg, color-mix(in srgb, var(--primary-soft) 38%, var(--card)) 0, var(--card) 150px);
      box-shadow: 0 0 0 6px color-mix(in srgb, var(--card) 55%, transparent), 0 0 0 7px color-mix(in srgb, var(--primary-ink) 8%, transparent),
        inset 0 1px 0 rgb(255 255 255 / .9), 0 2px 4px rgb(16 24 20 / .05), 0 14px 30px -12px rgb(0 102 79 / .18), 0 44px 90px -30px rgb(0 102 79 / .38); }
    /* Liseré aux couleurs du drapeau en haut de la carte. */
    .panel::before { content: ''; position: absolute; top: -1px; left: 40px; right: 40px; height: 4px; border-radius: 0 0 6px 6px;
      background: linear-gradient(90deg, #007a5e 0 33.3%, #ce1126 33.3% 66.6%, #fcd116 66.6%); }
    :host-context([data-theme='dark']) .panel { border-color: #34463b; background: linear-gradient(180deg, #1d2a23 0, var(--card) 150px);
      box-shadow: 0 0 0 6px rgb(24 33 28 / .6), 0 0 0 7px rgb(63 211 166 / .1), inset 0 1px 0 rgb(255 255 255 / .05), 0 24px 60px -18px rgb(0 0 0 / .75); }
    .head { display: flex; align-items: center; gap: 14px; }
    .tile { width: 52px; height: 52px; border-radius: 15px; background: linear-gradient(140deg, var(--primary-soft), color-mix(in srgb, var(--primary) 30%, var(--primary-soft))); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--primary-ink) 15%, transparent); }
    .eyebrow { font-size: 12.5px; }
    h1 { font-size: clamp(28px, 3vw, 36px); letter-spacing: -.05em; margin: 2px 0 0; }
    .lead { font-size: 15.5px; margin: 14px 0 24px; }
    .secure { display: flex; align-items: center; justify-content: center; gap: 8px; margin: 18px 0 0; color: var(--muted); font-size: 13.5px; }
    .secure app-icon { color: var(--primary-ink); }
    /* Champs de la carte : plus hauts, icône à gauche, survol et focus nets. */
    :host ::ng-deep .panel .field { margin-bottom: 16px; }
    :host ::ng-deep .panel .field > span, :host ::ng-deep .panel .field > label { font-size: 13.5px; font-weight: 700; color: var(--text); }
    :host ::ng-deep .panel input:not([type='checkbox']) { min-height: 52px; border-radius: 12px; background: color-mix(in srgb, var(--input) 92%, var(--primary-soft)); box-shadow: inset 0 1px 2px rgb(16 24 20 / .04); }
    :host ::ng-deep .panel input.ng-invalid.ng-touched { border-color: var(--danger); }
    :host ::ng-deep .panel input:not([type='checkbox']):hover { border-color: var(--soft-border); }
    :host ::ng-deep .panel input:not([type='checkbox']):focus { outline: 0; background: var(--input); border-color: var(--primary-ink); box-shadow: 0 0 0 4px color-mix(in srgb, var(--primary-ink) 16%, transparent), 0 1px 2px rgb(16 24 20 / .06); }
    :host ::ng-deep .panel .ctl { position: relative; display: block; }
    :host ::ng-deep .panel .ctl > app-icon { position: absolute; left: 15px; top: 16px; z-index: 1; color: var(--muted); pointer-events: none; }
    :host ::ng-deep .panel .ctl:focus-within > app-icon { color: var(--primary-ink); }
    :host ::ng-deep .panel .ctl input { padding-left: 46px; }
    :host ::ng-deep .panel app-password-reveal button { top: 4px; }
    :host ::ng-deep .panel .btn.block { min-height: 52px; margin-top: 10px; border-radius: 12px; font-size: 16px; font-weight: 750;
      background: linear-gradient(180deg, color-mix(in srgb, var(--primary) 88%, #fff), var(--primary)); box-shadow: 0 10px 24px -10px rgb(0 122 94 / .75), inset 0 1px 0 rgb(255 255 255 / .35);
      transition: none; }
    :host ::ng-deep .panel .btn.block:hover:not(:disabled) { background: var(--primary-hover); color: #fff; box-shadow: 0 12px 26px -10px rgb(0 102 79 / .8); }
    :host ::ng-deep .panel .other { margin: 24px -40px -30px; padding: 18px 40px; border-top: 1px dashed var(--border); border-radius: 0 0 26px 26px; background: color-mix(in srgb, var(--primary-soft) 45%, transparent); text-align: center; }
    @media (max-width: 900px) {
      :host { grid-template-columns: minmax(0, 1fr); align-content: start; padding: 12px; }
      aside { position: relative; top: 0; height: 168px; min-height: 0; padding: 20px; border-radius: 20px; }
      .bottom { display: none; }
      .side { padding: 12px 8px 24px; }
      section { padding: 16px 0; }
      .panel { padding: 26px 20px 22px; border-radius: 20px; box-shadow: inset 0 1px 0 rgb(255 255 255 / .9), 0 14px 30px -12px rgb(0 102 79 / .2), 0 30px 60px -30px rgb(0 102 79 / .35); } .panel::before { left: 22px; right: 22px; }
      :host ::ng-deep .panel .other { margin: 20px -20px -22px; padding: 14px 20px; border-radius: 0 0 20px 20px; }
      :host-context([data-theme='dark']) .panel { box-shadow: 0 20px 50px -18px rgb(0 0 0 / .75); }
    }`,
})
export class AuthSplit {
  readonly heading = input.required<string>();
  readonly text = input('');
  readonly icon = input<IconName>('pin');
}
