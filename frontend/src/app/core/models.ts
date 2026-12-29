export type Lang = 'fr' | 'en';
export type TransportMode = 'WALK' | 'BICYCLE' | 'MOTORCYCLE' | 'CAR';
export type Role = 'USER' | 'ADMIN' | 'SUPER_ADMIN';
export type FeatureCode =
  | 'VOICE_GUIDANCE' | 'MAP_3D' | 'OFFLINE_MAPS' | 'REPORTS' | 'ROAD_RATINGS' | 'CONTRIBUTIONS' | 'TRIP_SHARING'
  | 'FAVORITES' | 'HISTORY' | 'NEARBY' | 'BUSINESSES' | 'TOURISM' | 'NOTIFICATIONS' | 'LOCATION_PROOF' | 'TAXI'
  // Modules du cahier des charges : livrés plus tard, activables seulement après approbation du Super Admin.
  | 'BUSINESS_PORTAL' | 'SUBSCRIPTIONS' | 'PAYMENTS_ORANGE_MONEY' | 'PAYMENTS_MTN_MOMO' | 'PAYMENTS_CARD' | 'BUSINESS_BOOST'
  | 'BUSINESS_ANALYTICS' | 'MULTI_LOCATION' | 'BUSINESS_NOTIFICATIONS' | 'ROAD_INCIDENTS' | 'MOBILITY_YANGO' | 'SOCIAL_SHARING';
export type FeatureDelivery = 'NOT_STARTED' | 'IN_DEVELOPMENT' | 'READY_FOR_REVIEW' | 'APPROVED' | 'CHANGES_REQUIRED' | 'REJECTED';

export const MODES: TransportMode[] = ['WALK', 'BICYCLE', 'MOTORCYCLE', 'CAR'];
export const REPORT_TYPES = [
  'TRAFFIC_JAM', 'ACCIDENT', 'ROAD_BLOCKED', 'ROADWORKS', 'ROAD_DEGRADED', 'ROAD_IMPASSABLE',
  'DANGEROUS_INTERSECTION', 'ACCIDENT_PRONE_AREA', 'MAP_ERROR', 'WRONG_LOCATION'] as const;
export type ReportType = (typeof REPORT_TYPES)[number];
export const BUSINESS_CATEGORIES = [
  'MARKET', 'HOSPITAL', 'PHARMACY', 'UNIVERSITY', 'SCHOOL', 'RESTAURANT', 'HOTEL', 'FUEL', 'GARAGE',
  'ADMINISTRATION', 'OTHER'] as const;
export const NEARBY_CATEGORIES = [
  'PHARMACY', 'HOSPITAL', 'FUEL', 'RESTAURANT', 'HOTEL', 'HOME', 'MARKET', 'SUPERMARKET', 'SHOP', 'GARAGE', 'SCHOOL',
  'UNIVERSITY', 'ADMINISTRATION', 'CHIEFDOM', 'CROSSROADS', 'MONUMENT', 'TOURISM'] as const;
export const LANDMARK_CATEGORIES = [
  'CROSSROADS', 'MARKET', 'HOSPITAL', 'PHARMACY', 'UNIVERSITY', 'SCHOOL', 'RESTAURANT', 'HOTEL', 'FUEL', 'GARAGE',
  'ADMINISTRATION', 'MONUMENT', 'TOURISM', 'TRANSPORT', 'WORSHIP', 'SHOP', 'HOME', 'OTHER'] as const;

export interface LatLon { lat: number; lon: number }
export interface Page<T> { items: T[]; page: number; size: number; total: number; totalPages: number }

export interface Profile {
  id: number; firstName: string; lastName: string; phone?: string; email: string; role: Role; permissions: string[];
  mustChangePassword: boolean; language: Lang; theme: 'light' | 'dark'; historyRetentionDays?: number; createdAt: string;
}
export interface TokenResponse { accessToken: string; expiresIn: number; user: Profile }
export interface SessionInfo { id: number; userAgent?: string; createdAt: string; lastUsedAt: string; current: boolean }

export interface Place extends LatLon {
  source: 'WAKACM' | 'OSM' | 'USER'; type: string; name: string; detail?: string; distanceM?: number; businessId?: number;
  /** Horaires « HH:mm » d'un lieu WAKACM qui en a (heure du Cameroun). */
  openingTime?: string | null; closingTime?: string | null;
}
export interface Endpoint { label: string; point: LatLon }
export interface RouteStep {
  kind: string; instruction: string; distanceM: number; durationS: number; shapeIndex: number; street?: string;
  voice: string; voiceAlert?: string;
}
export interface RouteLandmark extends LatLon { name: string; category: string; alongM: number }
export interface AlertInfo extends LatLon { id: number; type: ReportType; validatedAt: string }
export interface RouteInfo {
  id: number; recommended: boolean; mode: TransportMode; origin: Endpoint; destination: Endpoint; distanceM: number;
  durationS: number; shape: string; steps: RouteStep[]; landmarks: RouteLandmark[]; alerts: AlertInfo[];
  roadRating?: number; toll: boolean; highway: boolean; ferry: boolean;
  /** Langue des instructions ; absente des trajets gardés par les anciennes versions. */
  language?: Lang;
}
export interface RouteTranslation { id: number; language: Lang; steps: RouteStep[] }
export interface RouteResponse { routes: RouteInfo[]; trafficAware: boolean; avoided: number }

export interface Trip {
  id: number; mode: TransportMode; status: 'IN_PROGRESS' | 'FINISHED' | 'CANCELLED'; origin: string; destination: string;
  startedAt: string; endedAt?: string; distanceM: number; durationS?: number; rerouteCount: number;
}
export interface TripDetail { trip: Trip; events: { type: string; at: string }[]; route?: RouteInfo }
export interface SharedTrip {
  destination: string; destinationPoint: LatLon; mode: TransportMode; status: Trip['status']; shape: string;
  position?: LatLon; positionAt?: string; remainingM?: number; remainingS?: number; totalM: number; expiresAt: string;
}
export interface Favorite extends LatLon { id: number; label: string; detail?: string }
export interface Report extends LatLon {
  id: number; type: ReportType; status: 'PENDING' | 'VALIDATED' | 'REJECTED'; description?: string; createdAt: string;
  expiresAt?: string; photoIds: number[];
}
export type ContributionStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'TO_FIX';
/** Ce qu'un examinateur peut demander de corriger sur une adresse. */
export const FIX_ISSUES = ['PHOTO', 'POSITION', 'NAME', 'CATEGORY', 'HOURS', 'DESCRIPTION', 'OTHER'] as const;
export type FixIssue = (typeof FIX_ISSUES)[number];
export interface Landmark extends LatLon {
  id: number; name: string; address: string; localNames: string[]; category: string; description?: string; city?: string;
  neighborhood?: string; sector?: string | null; photoPath?: string | null; photoChecked?: boolean; accuracyM?: number | null; status: ContributionStatus; createdAt: string;
  openingTime?: string | null; closingTime?: string | null;
  /** Adresse « à corriger » : problèmes relevés et message de l'examinateur. */
  fixIssues?: FixIssue[]; fixComment?: string | null;
}
export interface RoadCondition extends LatLon {
  id: number; roadName?: string; rating: number; comment?: string; status: ContributionStatus; createdAt: string;
}
export interface Business extends LatLon {
  id: number; category: string; name: string; description?: string; address?: string; city?: string; phone?: string;
  openingHours?: string; services?: string; rating?: number; reviewCount: number; photoIds: number[];
}
export interface Review { author: string; rating: number; comment?: string; createdAt: string; mine: boolean }
export interface BusinessDetail { business: Business; reviews: Review[] }
export interface TouristPlace extends LatLon { id: number; name: string; description: string; city?: string; hasPhoto: boolean }
export interface AppNotification { id: number; type: string; subject?: string; comment?: string; read: boolean; createdAt: string }
export interface NotificationList { unread: number; page: Page<AppNotification> }
export interface NotificationPreferences { reports: boolean; contributions: boolean; trips: boolean }
export interface Region { id: number; name: string; capital: string; departments: string[] }
export interface City extends LatLon { id: number; regionId: number; name: string }
export interface Neighborhood extends LatLon { id: number; cityId: number; name: string }

export interface Count { name: string; total: number }
export interface AdminLog { id: number; actor: string; action: string; target?: string; detail?: string; createdAt: string }
export interface Dashboard {
  days: number; users: number; newUsers: number; trips: number; periodTrips: number; activeTrips: number; reports: number;
  pendingReports: number; contributions: number; pendingContributions: number; businesses: number; tripsPerDay: Count[];
  tripsPerMode: Count[]; tripsPerCity: Count[]; recentActivity: AdminLog[];
  signupsPerDay: Count[]; reportsPerDay: Count[]; previousNewUsers: number; previousTrips: number;
}
export interface UserRow {
  id: number; firstName: string; lastName: string; email: string; phone?: string; role: Role; enabled: boolean;
  createdAt: string; lastLoginAt?: string;
}
export interface AdminFeature {
  id: number; code: FeatureCode; state: 'DISABLED' | 'TEST' | 'ENABLED'; percentage: number; startsAt?: string;
  endsAt?: string; configuration: { key: string; value: number; min: number; max: number }[];
  /** Avancement du module, distinct de son activation (cahier des charges 11.0). */
  delivery: FeatureDelivery; paid: boolean; requires: FeatureCode[]; blockedBy: FeatureCode[];
  reviewNote?: string; reviewedBy?: string; reviewedAt?: string;
}
/** Annonce d'une fonctionnalité : textes dans les deux langues et vidéo facultative. */
export interface AnnouncementText { titleFr: string; titleEn: string; benefitFr: string; benefitEn: string; howToFr: string; howToEn: string }
export interface AdminAnnouncement extends AnnouncementText {
  id: number; code: FeatureCode; hasVideo: boolean; videoType?: string; ready: boolean; publishedAt?: string; updatedAt?: string; views: number;
}
export interface Announcement extends AnnouncementText { id: number; code: FeatureCode; hasVideo: boolean; publishedAt: string }
/** Catégorie de lieu ; celles ajoutées par l'administration portent leurs propres libellés et icône. */
export interface PlaceCategory { id: number; code: string; labelFr: string; labelEn: string; icon: string; custom: boolean; active: boolean; places: number }
export interface PermissionInfo { code: string; superAdminOnly: boolean; granted: boolean }
export interface Setting { key: string; value: number; description: string }
export interface SystemStatus {
  components: { name: string; up: boolean; latencyMs: number }[]; mailConfigured: boolean; usedMemoryMb: number;
  maxMemoryMb: number; uptimeSeconds: number;
}

/** Preuve de position : lien créé, rendu une seule fois. */
export interface LocationProofCreated { id: number; token: string; url: string; expiresAt: string }

/** Ce que voit la personne qui ouvre le lien (ex. administrateur KIFAA). */
export interface LocationProofView {
  reference: string;
  person: string;
  lat: number;
  lon: number;
  accuracyM: number;
  mocked: boolean | null;
  address: string | null;
  takenAt: string;
  expiresAt: string;
  views: number;
}

export interface MyLocationProof {
  id: number;
  lat: number;
  lon: number;
  accuracyM: number;
  address: string | null;
  takenAt: string;
  expiresAt: string;
  active: boolean;
  views: number;
  lastViewedAt: string | null;
}
