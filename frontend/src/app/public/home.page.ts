import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../core/auth.service';
import { FeatureService } from '../core/feature.service';
import { I18n, Key, TranslatePipe } from '../core/i18n/i18n.service';
import { FeatureCode } from '../core/models';
import { Logo } from '../layouts/logo';
import { Icon, IconName } from '../shared/icon';
import { CityMap } from './city-map';

@Component({
  selector: 'app-home',
  imports: [CityMap, Icon, Logo, RouterLink, TranslatePipe],
  template: `
    <section class="hero public-night">
      <div class="wrap">
        <div>
          <p class="kicker"><span class="dot"></span>{{ 'hero.kicker' | t }}</p>
          <h1>{{ title()[0] }} <span>{{ title()[1] }}.</span></h1>
          <p class="sub">{{ 'hero.subtitle' | t }}</p>
          <div class="hrow cta">
            @if (auth.user()) {
              <a class="btn" routerLink="/planificateur"><app-icon name="route" />{{ 'home.open' | t }}</a>
            } @else {
              <a class="btn" routerLink="/inscription"><app-icon name="route" />{{ 'home.register' | t }}</a>
              <a class="btn ghost" routerLink="/connexion"><app-icon name="user" />{{ 'auth.login' | t }}</a>
            }
          </div>
          <p class="free"><app-icon name="shield-check" [size]="17" />{{ 'home.free' | t }}</p>
        </div>
        <figure>
          <div class="map">
            <app-city-map />
            <p class="city"><span class="dot"></span>{{ 'home.mapCity' | t }}</p>
            <span class="compass"><app-icon name="compass" /></span>
            <a class="place" routerLink="/planificateur">
              <span class="tile"><app-icon name="pin" /></span>
              <span class="grow"><strong>{{ 'home.mapPlace' | t }}</strong><span class="muted">{{ 'home.mapKind' | t }}</span></span>
              <span class="go"><app-icon name="arrow-up-right" /><span class="sr-only">{{ 'home.open' | t }}</span></span>
            </a>
          </div>
        </figure>
      </div>
    </section>

    <section class="wrap block">
      <p class="eyebrow line">{{ 'home.essentials' | t }}</p>
      <h2>{{ 'home.aboutTitle' | t }}</h2>
      <p class="lead">{{ 'home.aboutText' | t }}</p>
      <div class="cards">
        @for (mode of modes; track mode.title) {
          <article class="card"><span class="tile"><app-icon [name]="mode.icon" /></span><h3>{{ mode.title | t }}</h3><p class="muted">{{ mode.text | t }}</p></article>
        }
      </div>
    </section>

    <section class="wrap block features">
      <h2>{{ 'home.features' | t }}</h2>
      <ul>
        @for (item of items; track item.title) {
          @if (!item.feature || features.enabled(item.feature)) {
            <li><span class="tile"><app-icon [name]="item.icon" /></span><div><h3>{{ item.title | t }}</h3><p class="muted">{{ item.text | t }}</p></div></li>
          }
        }
      </ul>
    </section>

    <footer><div class="wrap"><app-logo /><p class="muted">{{ 'hero.kicker' | t }}</p><a class="link" routerLink="/mentions-legales">{{ 'legal.title' | t }}</a></div></footer>`,
  styles: `
    :host { display: block; }
    .wrap { max-width: 1440px; margin: 0 auto; padding: 0 48px; }
    .hero { overflow: hidden; position: relative; isolation: isolate; }
    /* Aurore derrière le titre : citron, vert et une touche de rouge et de jaune du drapeau. */
    .hero::before { content: ''; position: absolute; inset: -20% -10% auto -10%; height: 140%; z-index: -1; pointer-events: none;
      background: radial-gradient(40% 50% at 15% 30%, rgb(63 211 166 / .20), transparent 70%), radial-gradient(35% 45% at 85% 20%, rgb(0 122 94 / .32), transparent 70%),
        radial-gradient(30% 40% at 70% 85%, rgb(206 17 38 / .14), transparent 70%), radial-gradient(25% 35% at 35% 90%, rgb(252 209 22 / .10), transparent 70%); }
    .hero .wrap { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.2fr); gap: 64px; align-items: center; padding-top: 68px; padding-bottom: 72px; }
    .dot { width: 8px; height: 8px; border-radius: 50%; background: var(--primary); box-shadow: 0 0 10px var(--primary); flex: none; }
    .kicker { display: inline-flex; align-items: center; gap: 10px; padding: 6px 15px; border: 1px solid #2c5246; border-radius: 99px; background: #12261f; color: #d6f5ea; font-size: 14px; font-weight: 650; }
    h1 { font-size: clamp(42px, 5vw, 74px); letter-spacing: -.065em; line-height: 1; margin: 26px 0 24px; }
    h1 span { display: block; color: var(--primary-ink); background: linear-gradient(100deg, #5fe0b8 0%, #2fc496 45%, #fcd116 100%); -webkit-background-clip: text; background-clip: text; -webkit-text-fill-color: transparent; filter: drop-shadow(0 6px 24px rgb(63 211 166 / .25)); }
    .sub { color: var(--muted); font-size: 18px; line-height: 1.7; max-width: 40ch; }
    .cta { flex-wrap: wrap; gap: 12px; margin-top: 28px; }
    .hero .ghost { background: none; }
    .hero .ghost:hover { background: var(--card); }
    .free { display: flex; align-items: center; gap: 8px; margin-top: 22px; color: var(--muted); font-size: 14px; }
    figure { overflow: hidden; border: 1px solid #2c4a40; border-radius: 24px; background: #13201c; box-shadow: 0 30px 80px rgb(0 0 0 / .4), 0 0 0 1px rgb(63 211 166 / .08), 0 0 80px -20px rgb(63 211 166 / .25); }
    .map { position: relative; height: 426px; }
    app-city-map { height: 100%; }
    .city, .compass, .place { position: absolute; border: 1px solid #34564a; background: rgb(17 32 27 / .94); }
    .city { top: 20px; left: 20px; display: flex; align-items: center; gap: 9px; padding: 7px 12px; border-radius: 9px; font-size: 14px; font-weight: 650; }
    .compass { top: 20px; right: 20px; display: grid; place-items: center; width: 40px; height: 40px; border-radius: 50%; }
    .place { left: 20px; right: 20px; bottom: 20px; display: flex; align-items: center; gap: 13px; padding: 12px; border-radius: 13px; color: var(--text); text-decoration: none; font-size: 14.5px; }
    .place strong, .place .muted { display: block; }
    .place:hover { border-color: var(--primary); }
    .go { display: grid; place-items: center; width: 44px; height: 44px; border: 1px solid #34564a; border-radius: 10px; }
    figcaption { display: flex; justify-content: space-between; gap: 12px; padding: 10px 20px; border-top: 1px solid #2c4a40; color: var(--muted); font-size: 14px; }
    .coords { font: 13px/1.6 ui-monospace, Consolas, monospace; }
    .block { padding-top: 60px; padding-bottom: 64px; }
    h2 { font-size: clamp(28px, 3.1vw, 42px); letter-spacing: -.05em; }
    .eyebrow + h2 { margin-top: 14px; }
    .lead { color: var(--muted); font-size: 17px; line-height: 1.65; max-width: 72ch; margin-top: 14px; }
    .cards { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px; margin-top: 30px; }
    .cards .card { padding: 24px; position: relative; overflow: hidden; }
    .cards .card::before { content: ''; position: absolute; inset: 0 0 auto; height: 3px; background: var(--grad-flag); opacity: 0; transition: opacity .2s; }
    .cards .card:hover { transform: translateY(-3px); }
    .cards .card:hover::before { opacity: 1; }
    .tile { width: 44px; height: 44px; }
    h3 { font-size: 18px; letter-spacing: -.03em; }
    .cards h3 { margin: 20px 0 6px; }
    .features { padding-top: 0; }
    ul { list-style: none; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 32px 40px; margin-top: 30px; }
    li { display: flex; gap: 16px; }
    li p { margin-top: 4px; }
    footer { border-top: 1px solid var(--border); }
    footer .wrap { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 12px; padding-top: 24px; padding-bottom: 24px; }
    @media (max-width: 1000px) {
      .wrap { padding: 0 32px; }
      .hero .wrap { grid-template-columns: minmax(0, 1fr); gap: 48px; padding-top: 52px; }
      ul { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    }
    @media (max-width: 760px) { .cards, ul { grid-template-columns: minmax(0, 1fr); } }
    @media (max-width: 640px) {
      .wrap { padding: 0 16px; }
      .hero .wrap { padding-top: 36px; padding-bottom: 44px; }
      .hero .btn { width: 100%; }
      .map { height: 360px; }
      .block { padding-top: 44px; padding-bottom: 44px; }
      .features { padding-top: 0; }
    }`,
})
export class HomePage {
  protected readonly auth = inject(AuthService);
  protected readonly features = inject(FeatureService);
  private readonly i18n = inject(I18n);
  /** Premier mot en blanc, suite du titre en citron. */
  protected readonly title = computed(() => {
    const [first, ...rest] = this.i18n.t('hero.title').split(' ');
    return [first, rest.join(' ')];
  });
  protected readonly modes: { icon: IconName; title: Key; text: Key }[] = [
    { icon: 'walk', title: 'mode.WALK', text: 'home.walk' },
    { icon: 'bike', title: 'mode.BICYCLE', text: 'home.bike' },
    { icon: 'moto', title: 'mode.MOTORCYCLE', text: 'home.moto' },
    { icon: 'car', title: 'mode.CAR', text: 'home.car' },
  ];
  protected readonly items: { icon: IconName; title: Key; text: Key; feature?: FeatureCode }[] = [
    { icon: 'volume', title: 'home.voiceTitle', text: 'home.voiceText', feature: 'VOICE_GUIDANCE' },
    { icon: 'landmark', title: 'home.namesTitle', text: 'home.namesText' },
    { icon: 'warning', title: 'home.reportsTitle', text: 'home.reportsText', feature: 'REPORTS' },
    { icon: 'offline', title: 'home.offlineTitle', text: 'home.offlineText', feature: 'OFFLINE_MAPS' },
    { icon: 'share', title: 'home.shareTitle', text: 'home.shareText', feature: 'TRIP_SHARING' },
    { icon: 'building', title: 'home.nearbyTitle', text: 'home.nearbyText', feature: 'NEARBY' },
  ];
}
