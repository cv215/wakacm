import { Component, ElementRef, computed, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { AuthService } from '../core/auth.service';
import { FeatureService } from '../core/feature.service';
import { Key, TranslatePipe } from '../core/i18n/i18n.service';
import { LocationService } from '../core/location.service';
import { FeatureCode } from '../core/models';
import { NetworkService } from '../core/network.service';
import { NavigationService } from '../navigation/navigation.service';
import { NotificationStore } from '../notifications/notification.store';
import { Icon, IconName } from '../shared/icon';
import { Modal } from '../shared/modal';
import { DisplayTools } from './display-tools';
import { Logo } from './logo';

interface Entry { path: string; label: Key; icon: IconName; feature?: FeatureCode }

@Component({
  selector: 'app-shell',
  imports: [DisplayTools, Icon, Logo, Modal, RouterLink, RouterLinkActive, RouterOutlet, TranslatePipe],
  templateUrl: './shell.html',
  styleUrl: './shell.scss',
})
export class Shell {
  protected readonly auth = inject(AuthService);
  protected readonly features = inject(FeatureService);
  protected readonly network = inject(NetworkService);
  protected readonly navigation = inject(NavigationService);
  protected readonly notifications = inject(NotificationStore);
  protected readonly menuOpen = signal(false);
  protected readonly helpOpen = signal(false);
  private readonly path = signal('');
  /** L'accueil a un en-tête sombre ; connexion, inscription et mot de passe oublié occupent tout l'écran. */
  protected readonly landing = computed(() => this.path() === '/');
  protected readonly bare = computed(() => ['/connexion', '/inscription', '/mot-de-passe-oublie'].includes(this.path()));
  private readonly menuButton = viewChild<ElementRef<HTMLButtonElement>>('menuButton');

  private readonly all: Entry[] = [
    { path: '/planificateur', label: 'nav.planner', icon: 'route' },
    { path: '/tableau-de-bord', label: 'nav.dashboard', icon: 'dashboard' },
    { path: '/historique', label: 'nav.history', icon: 'history', feature: 'HISTORY' },
    { path: '/favoris', label: 'nav.favorites', icon: 'heart', feature: 'FAVORITES' },
    { path: '/a-proximite', label: 'nav.nearby', icon: 'compass', feature: 'NEARBY' },
    { path: '/etablissements', label: 'nav.businesses', icon: 'building', feature: 'BUSINESSES' },
    { path: '/tourisme', label: 'nav.tourism', icon: 'camera', feature: 'TOURISM' },
    { path: '/signalements', label: 'nav.reports', icon: 'warning', feature: 'REPORTS' },
    { path: '/contributions', label: 'nav.contributions', icon: 'pin-plus', feature: 'CONTRIBUTIONS' },
    { path: '/hors-connexion', label: 'nav.offline', icon: 'download', feature: 'OFFLINE_MAPS' },
    { path: '/prouver-ma-position', label: 'nav.proof', icon: 'shield-check' },
    { path: '/notifications', label: 'nav.notifications', icon: 'bell', feature: 'NOTIFICATIONS' },
    { path: '/profil', label: 'nav.profile', icon: 'user' },
  ];
  protected readonly entries = computed(() => this.all.filter((entry) => !entry.feature || this.features.enabled(entry.feature)));
  protected readonly shortcuts = computed(() => this.entries().filter((entry) => ['/planificateur', '/a-proximite', '/favoris', '/signalements'].includes(entry.path)));
  /** Onglets du bas sur mobile ; masqués pendant le guidage, où la carte occupe tout l'écran. */
  protected readonly tabs = computed(() => !!this.auth.user() && !this.auth.user()!.mustChangePassword && !this.navigation.active());
  protected readonly initials = computed(() => {
    const user = this.auth.user();
    return user ? (user.firstName[0] + user.lastName[0]).toUpperCase() : '';
  });

  constructor() {
    const location = inject(LocationService);
    // Dès l'entrée dans l'application, quelle que soit la page ouverte : il ne reste qu'à dire où l'on va.
    effect(() => {
      if (this.auth.user() && !this.auth.user()!.mustChangePassword) untracked(() => !this.navigation.active() && location.warmUp());
    });
    inject(Router).events.pipe(filter((event) => event instanceof NavigationEnd)).subscribe((event) => {
      this.menuOpen.set(false);
      this.path.set(event.urlAfterRedirects.split(/[?#]/)[0]);
    });
    effect(() => {
      if (this.auth.user() && !this.auth.user()!.mustChangePassword && this.features.enabled('NOTIFICATIONS')) void this.notifications.refresh();
    });
  }

  closeMenu(): void {
    if (!this.menuOpen()) return;
    this.menuOpen.set(false);
    this.menuButton()?.nativeElement.focus();
  }
}
