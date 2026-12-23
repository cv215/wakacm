import { Api } from '../core/api';
import { Page } from '../core/models';
import { HubData } from './admin-hub';

/** Nombre d'éléments en attente d'une liste d'administration paginée. */
const pending = (path: string) => async (api: Api) => (await api.get<Page<unknown>>(path, { status: 'PENDING', page: 0 })).total;

/** Modération : signalements et contributions dans un même espace, avec le nombre en attente sur chaque onglet. */
export const MODERATION: HubData = {
  title: 'admin.moderation',
  text: 'admin.moderationText',
  tabs: [
    { key: 'signalements', label: 'nav.reports', permissions: ['REPORTS_VALIDATE'], count: pending('/admin/reports'), load: () => import('./admin-reports.page').then((m) => m.AdminReportsPage) },
    { key: 'contributions', label: 'nav.contributions', permissions: ['CONTRIBUTIONS_VALIDATE'], count: pending('/admin/contributions'), load: () => import('./admin-contributions.page').then((m) => m.AdminContributionsPage) },
  ],
};

/** Lieux & Géographie : lieux utiles, établissements, villes et quartiers. */
export const PLACES: HubData = {
  title: 'admin.placesGeography',
  text: 'admin.placesGeographyText',
  tabs: [
    { key: 'lieux', label: 'admin.usefulPlaces', permissions: ['LANDMARKS_MANAGE'], load: () => import('./admin-landmarks.page').then((m) => m.AdminLandmarksPage) },
    { key: 'categories', label: 'categories.title', permissions: ['CATEGORIES_MANAGE'], load: () => import('./admin-categories.page').then((m) => m.AdminCategoriesPage) },
    { key: 'etablissements', label: 'nav.businesses', permissions: ['BUSINESSES_MANAGE'], load: () => import('./admin-businesses.page').then((m) => m.AdminBusinessesPage) },
    { key: 'geographie', label: 'admin.citiesAndDistricts', permissions: ['GEOGRAPHY_MANAGE'], load: () => import('./admin-geography.page').then((m) => m.AdminGeographyPage) },
  ],
};

/** Paramètres (Super Admin) : fonctionnalités, système, surveillance et journal d'audit. */
export const SETTINGS: HubData = {
  title: 'admin.settingsHub',
  text: 'admin.settingsHubText',
  tabs: [
    { key: 'fonctionnalites', label: 'admin.features', permissions: ['FEATURES_MANAGE', 'ANNOUNCEMENTS_MANAGE'], load: () => import('../feature-management/admin-features.page').then((m) => m.AdminFeaturesPage) },
    { key: 'systeme', label: 'admin.system', permissions: ['SETTINGS_MANAGE'], load: () => import('./admin-settings.page').then((m) => m.AdminSettingsPage) },
    { key: 'surveillance', label: 'admin.monitoring', permissions: ['MONITORING_VIEW'], load: () => import('./admin-monitoring.page').then((m) => m.AdminMonitoringPage) },
    { key: 'journal', label: 'admin.auditLog', permissions: ['LOGS_VIEW'], load: () => import('./admin-logs.page').then((m) => m.AdminLogsPage) },
  ],
};

/** Permissions qui ouvrent chaque espace (au moins une). */
export const hubPermissions = (hub: HubData): string[] => hub.tabs.flatMap((tab) => tab.permissions);
