import { Routes } from '@angular/router';
import { MODERATION, PLACES, SETTINGS, hubPermissions } from './administration/admin-hubs';
import { anyPermission, authenticated, featureEnabled, guestOnly, openPlanner, permission, staffOnly } from './core/guards';

export const routes: Routes = [
  { path: 'preuve/:token', title: 'MyWakaCM — Preuve de position', loadComponent: () => import('./proof/proof-view.page').then((m) => m.ProofViewPage) },
  { path: 'suivi/:token', title: 'MyWakaCM', loadComponent: () => import('./trips/shared-trip.page').then((m) => m.SharedTripPage) },
  {
    path: '',
    loadComponent: () => import('./layouts/shell').then((m) => m.Shell),
    children: [
      { path: '', pathMatch: 'full', title: 'MyWakaCM — Navigation GPS et itinéraires au Cameroun', canActivate: [openPlanner], loadComponent: () => import('./public/home.page').then((m) => m.HomePage) },
      { path: 'connexion', canActivate: [guestOnly], loadComponent: () => import('./authentication/login.page').then((m) => m.LoginPage) },
      { path: 'inscription', canActivate: [guestOnly], loadComponent: () => import('./authentication/register.page').then((m) => m.RegisterPage) },
      { path: 'mentions-legales', loadComponent: () => import('./public/legal.page').then((m) => m.LegalPage) },
      { path: 'mot-de-passe-oublie', loadComponent: () => import('./authentication/forgot-password.page').then((m) => m.ForgotPasswordPage) },
      { path: 'reinitialiser-mot-de-passe', redirectTo: 'mot-de-passe-oublie' },
      { path: 'nouveau-mot-de-passe', canActivate: [authenticated], data: { passwordChange: true }, loadComponent: () => import('./authentication/change-password.page').then((m) => m.ChangePasswordPage) },
      {
        path: '',
        canActivateChild: [authenticated],
        children: [
          { path: 'planificateur', loadComponent: () => import('./map/planner.page').then((m) => m.PlannerPage) },
          { path: 'tableau-de-bord', loadComponent: () => import('./dashboard/dashboard.page').then((m) => m.DashboardPage) },
          { path: 'historique', canActivate: [featureEnabled('HISTORY')], loadComponent: () => import('./trips/history.page').then((m) => m.HistoryPage) },
          { path: 'favoris', canActivate: [featureEnabled('FAVORITES')], loadComponent: () => import('./favorites/favorites.page').then((m) => m.FavoritesPage) },
          { path: 'a-proximite', canActivate: [featureEnabled('NEARBY')], loadComponent: () => import('./landmarks/nearby.page').then((m) => m.NearbyPage) },
          { path: 'etablissements', canActivate: [featureEnabled('BUSINESSES')], loadComponent: () => import('./businesses/businesses.page').then((m) => m.BusinessesPage) },
          { path: 'etablissements/:id', canActivate: [featureEnabled('BUSINESSES')], loadComponent: () => import('./businesses/business.page').then((m) => m.BusinessPage) },
          { path: 'tourisme', canActivate: [featureEnabled('TOURISM')], loadComponent: () => import('./tourism/tourism.page').then((m) => m.TourismPage) },
          { path: 'signalements', canActivate: [featureEnabled('REPORTS')], loadComponent: () => import('./reports/reports.page').then((m) => m.ReportsPage) },
          { path: 'contributions', canActivate: [featureEnabled('CONTRIBUTIONS')], loadComponent: () => import('./landmarks/contributions.page').then((m) => m.ContributionsPage) },
          { path: 'notifications', canActivate: [featureEnabled('NOTIFICATIONS')], loadComponent: () => import('./notifications/notifications.page').then((m) => m.NotificationsPage) },
          { path: 'hors-connexion', canActivate: [featureEnabled('OFFLINE_MAPS')], loadComponent: () => import('./map/offline.page').then((m) => m.OfflinePage) },
          { path: 'prouver-ma-position', canActivate: [featureEnabled('LOCATION_PROOF')], loadComponent: () => import('./proof/location-proof.page').then((m) => m.LocationProofPage) },
          { path: 'livraison-kifaa', title: 'MyWakaCM — Livraison KIFAA', canActivate: [featureEnabled('LOCATION_PROOF')], loadComponent: () => import('./proof/kifaa-arrival.page').then((m) => m.KifaaArrivalPage) },
          { path: 'profil', loadComponent: () => import('./profile/profile.page').then((m) => m.ProfilePage) },
          {
            path: 'administration',
            canActivate: [staffOnly],
            loadComponent: () => import('./administration/admin-layout').then((m) => m.AdminLayout),
            children: [
              { path: '', pathMatch: 'full', loadComponent: () => import('./administration/admin-dashboard.page').then((m) => m.AdminDashboardPage) },
              // Espaces de la maquette : chacun regroupe sous des onglets les pages ci-dessous, qui restent accessibles.
              { path: 'moderation', canActivate: [anyPermission(hubPermissions(MODERATION))], data: MODERATION, loadComponent: () => import('./administration/admin-hub').then((m) => m.AdminHub) },
              { path: 'lieux-geographie', canActivate: [anyPermission(hubPermissions(PLACES))], data: PLACES, loadComponent: () => import('./administration/admin-hub').then((m) => m.AdminHub) },
              { path: 'reglages', canActivate: [anyPermission(hubPermissions(SETTINGS))], data: SETTINGS, loadComponent: () => import('./administration/admin-hub').then((m) => m.AdminHub) },
              { path: 'utilisateurs', canActivate: [permission('USERS_MANAGE')], loadComponent: () => import('./administration/admin-users.page').then((m) => m.AdminUsersPage) },
              { path: 'signalements', canActivate: [permission('REPORTS_VALIDATE')], loadComponent: () => import('./administration/admin-reports.page').then((m) => m.AdminReportsPage) },
              { path: 'contributions', canActivate: [permission('CONTRIBUTIONS_VALIDATE')], loadComponent: () => import('./administration/admin-contributions.page').then((m) => m.AdminContributionsPage) },
              { path: 'geographie', canActivate: [permission('GEOGRAPHY_MANAGE')], loadComponent: () => import('./administration/admin-geography.page').then((m) => m.AdminGeographyPage) },
              { path: 'categories', canActivate: [permission('CATEGORIES_MANAGE')], loadComponent: () => import('./administration/admin-categories.page').then((m) => m.AdminCategoriesPage) },
              { path: 'lieux', canActivate: [permission('LANDMARKS_MANAGE')], loadComponent: () => import('./administration/admin-landmarks.page').then((m) => m.AdminLandmarksPage) },
              { path: 'etablissements', canActivate: [permission('BUSINESSES_MANAGE')], loadComponent: () => import('./administration/admin-businesses.page').then((m) => m.AdminBusinessesPage) },
              { path: 'fonctionnalites', canActivate: [anyPermission(['FEATURES_MANAGE', 'ANNOUNCEMENTS_MANAGE'])], loadComponent: () => import('./feature-management/admin-features.page').then((m) => m.AdminFeaturesPage) },
              { path: 'parametres', canActivate: [permission('SETTINGS_MANAGE')], loadComponent: () => import('./administration/admin-settings.page').then((m) => m.AdminSettingsPage) },
              { path: 'surveillance', canActivate: [permission('MONITORING_VIEW')], loadComponent: () => import('./administration/admin-monitoring.page').then((m) => m.AdminMonitoringPage) },
              { path: 'pannes', canActivate: [permission('MONITORING_VIEW')], loadComponent: () => import('./administration/admin-errors.page').then((m) => m.AdminErrorsPage) },
              { path: 'journal', canActivate: [permission('LOGS_VIEW')], loadComponent: () => import('./administration/admin-logs.page').then((m) => m.AdminLogsPage) },
            ],
          },
        ],
      },
      { path: '**', loadComponent: () => import('./public/not-found.page').then((m) => m.NotFoundPage) },
    ],
  },
];
