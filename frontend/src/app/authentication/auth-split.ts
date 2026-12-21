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
      <div class="rings"><span><app-icon name="pin" [size]="30" /></span></div>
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
        <span class="tile"><app-icon [name]="icon()" [size]="22" /></span>
        <p class="eyebrow">{{ 'auth.space' | t }}</p>
        <h1>{{ heading() }}.</h1>
        <p class="muted">{{ text() }}</p>
        <ng-content />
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
    .city { display: flex; align-items: center; gap: 9px; padding: 6px 13px; border: 1px solid #4d5f51; border-radius: 99px; background: rgb(27 42 31 / .9); font-size: 14px; font-weight: 650; white-space: nowrap; }
    .dot { width: 8px; height: 8px; border-radius: 50%; background: var(--primary); }
    .rings { position: absolute; left: 50%; top: 40%; translate: -50% -50%; width: 224px; height: 224px; display: grid; place-items: center; border-radius: 50%; border: 1px solid rgb(211 251 98 / .35); }
    .rings::before, .rings::after { content: ''; position: absolute; border-radius: 50%; border: 1px solid rgb(211 251 98 / .5); background: rgb(211 251 98 / .08); }
    .rings::before { inset: 32px; }
    .rings::after { inset: 56px; }
    .rings span { position: relative; z-index: 1; display: grid; place-items: center; width: 64px; height: 64px; border-radius: 50%; background: var(--primary); color: var(--on-primary); box-shadow: 0 0 40px rgb(211 251 98 / .45); }
    .title { font: 800 clamp(38px, 4vw, 60px)/1.05 var(--heading); letter-spacing: -.06em; margin: 18px 0 28px; text-wrap: balance; }
    .title b { color: var(--primary-ink); }
    .coords { display: flex; align-items: center; justify-content: space-between; padding-top: 16px; border-top: 1px solid #55634f; font: 13px ui-monospace, Consolas, monospace; }
    .side { display: flex; flex-direction: column; padding: 8px 24px 24px 48px; min-width: 0; }
    .bar { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
    .back { display: inline-flex; align-items: center; gap: 9px; min-height: 44px; color: var(--muted); font-size: 14px; font-weight: 650; text-decoration: none; }
    .back:hover { color: var(--text); }
    section { width: 100%; max-width: 440px; margin: auto; padding: 28px 0; }
    .tile { width: 48px; height: 48px; margin-bottom: 20px; }
    h1 { font-size: clamp(34px, 3.6vw, 48px); letter-spacing: -.06em; margin: 8px 0 12px; }
    h1 + p { font-size: 16px; margin-bottom: 26px; }
    @media (max-width: 900px) {
      :host { grid-template-columns: minmax(0, 1fr); align-content: start; padding: 12px; }
      aside { position: relative; top: 0; height: 168px; min-height: 0; padding: 20px; border-radius: 20px; }
      .bottom { display: none; }
      .rings { top: 74%; scale: .6; }
      .side { padding: 12px 8px 24px; }
      section { padding: 20px 0; }
    }`,
})
export class AuthSplit {
  readonly heading = input.required<string>();
  readonly text = input('');
  readonly icon = input<IconName>('pin');
}
