import { UpperCasePipe } from '@angular/common';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { FeatureService } from '../core/feature.service';
import { I18n, TranslatePipe } from '../core/i18n/i18n.service';
import { Lang, RouteInfo } from '../core/models';
import { PreferencesService } from '../core/preferences.service';
import { ToastService } from '../core/toast.service';
import { Icon, IconName, MODE_ICONS } from '../shared/icon';
import { Modal } from '../shared/modal';
import { NavigationService } from './navigation.service';
import { VoiceService } from './voice.service';

const STEP_ICONS: Record<string, IconName> = {
  START: 'send', LEFT: 'left', SHARP_LEFT: 'left', SLIGHT_LEFT: 'left', RIGHT: 'right', SHARP_RIGHT: 'right',
  SLIGHT_RIGHT: 'right', UTURN: 'uturn', ROUNDABOUT: 'roundabout', EXIT_ROUNDABOUT: 'roundabout', FERRY: 'ferry',
  ARRIVE: 'flag', STRAIGHT: 'arrow-up',
};
export const stepIcon = (kind: string): IconName => STEP_ICONS[kind] ?? 'arrow-up';

@Component({
  selector: 'app-guidance-panel',
  imports: [Icon, Modal, TranslatePipe, UpperCasePipe],
  templateUrl: './guidance-panel.html',
  styleUrl: './guidance-panel.scss',
})
export class GuidancePanel {
  protected readonly nav = inject(NavigationService);
  protected readonly voice = inject(VoiceService);
  protected readonly features = inject(FeatureService);
  protected readonly i18n = inject(I18n);
  private readonly toasts = inject(ToastService);
  protected readonly preferences = inject(PreferencesService);
  protected readonly otherLang = computed<Lang>(() => (this.i18n.lang() === 'fr' ? 'en' : 'fr'));
  protected readonly modeIcons = MODE_ICONS;
  protected readonly shareUrl = signal<string | null>(null);
  protected readonly sharing = signal(false);

  protected readonly step = computed(() => {
    const route = this.nav.route();
    const progress = this.nav.progress();
    return route && progress ? route.steps[progress.stepIndex] : null;
  });
  protected readonly icon = computed(() => stepIcon(this.step()?.kind ?? 'START'));
  protected readonly remainingM = computed(() => this.nav.progress()?.remainingM ?? this.nav.route()?.distanceM ?? 0);
  protected readonly remainingS = computed(() => this.nav.progress()?.remainingS ?? this.nav.route()?.durationS ?? 0);
  protected readonly eta = computed(() => this.i18n.time(new Date(this.now() + this.remainingS() * 1000)));
  /** À l'arrêt, le temps restant ne change pas mais l'heure d'arrivée recule. */
  private readonly now = signal(Date.now());

  constructor() {
    const timer = setInterval(() => this.now.set(Date.now()), 5000);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  async share(): Promise<void> {
    this.sharing.set(true);
    try {
      this.shareUrl.set(await this.nav.startSharing());
    } catch (error) {
      this.toasts.error(error);
    } finally {
      this.sharing.set(false);
    }
  }

  async revoke(): Promise<void> {
    try {
      await this.nav.stopSharing();
      this.shareUrl.set(null);
      this.toasts.success(this.i18n.t('share.revoked'));
    } catch (error) {
      this.toasts.error(error);
    }
  }

  whatsapp(url: string): string {
    const text = this.i18n.t('share.message', { destination: this.nav.route()!.destination.label, url });
    return `https://wa.me/?text=${encodeURIComponent(text)}`;
  }

  async copy(url: string): Promise<void> {
    await navigator.clipboard.writeText(url);
    this.toasts.success(this.i18n.t('share.copied'));
  }

  async choose(route: RouteInfo): Promise<void> {
    try {
      await this.nav.chooseAlternative(route);
    } catch (error) {
      this.toasts.error(error);
    }
  }
}
