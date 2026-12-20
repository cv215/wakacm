import { inject } from '@angular/core';
import { ActivatedRouteSnapshot, CanActivateFn, Router } from '@angular/router';
import { AuthService } from './auth.service';
import { FeatureService } from './feature.service';
import { FeatureCode } from './models';

// Ces gardes évitent d'afficher une page inutile ; la sécurité réelle est appliquée par le backend.

export const authenticated: CanActivateFn = (route: ActivatedRouteSnapshot, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const user = auth.user();
  if (!user) return router.createUrlTree(['/connexion'], { queryParams: { retour: state.url } });
  if (user.mustChangePassword && !route.data['passwordChange']) return router.createUrlTree(['/nouveau-mot-de-passe']);
  return true;
};

export const guestOnly: CanActivateFn = () =>
  inject(AuthService).user() ? inject(Router).createUrlTree(['/planificateur']) : true;

/** Une personne déjà connectée qui ouvre l'application arrive sur le planificateur ; le logo mène toujours à l'accueil. */
export const openPlanner: CanActivateFn = () => {
  const router = inject(Router);
  return router.navigated || !inject(AuthService).user() ? true : router.createUrlTree(['/planificateur']);
};

export const staffOnly: CanActivateFn = () =>
  inject(AuthService).isStaff() || inject(Router).createUrlTree(['/planificateur']);

export const permission = (code: string): CanActivateFn => () =>
  inject(AuthService).can(code) || inject(Router).createUrlTree(['/administration']);

/** Laisse passer qui a au moins une de ces permissions (espaces d'administration à onglets). */
export const anyPermission = (codes: string[]): CanActivateFn => () => {
  const auth = inject(AuthService);
  return codes.some((code) => auth.can(code)) || inject(Router).createUrlTree(['/administration']);
};

export const featureEnabled = (code: FeatureCode): CanActivateFn => () =>
  inject(FeatureService).enabled(code) || inject(Router).createUrlTree(['/planificateur']);
