import { IconName } from '../shared/icon';

export type LogTone = 'green' | 'red' | 'amber' | 'blue' | 'teal';

/** Icône et couleur d'une action du journal, déduites de son code (objet puis verbe). */
export function logLook(action: string): { icon: IconName; tone: LogTone } {
  const icon: IconName = action.startsWith('USER_') ? 'user'
    : action.startsWith('ADMIN_') ? 'key'
    : action.startsWith('REPORT_') || action.startsWith('ALERT_') ? 'warning'
    : action.startsWith('CONTRIBUTION_') ? 'pin-plus'
    : action.startsWith('BUSINESS_') ? 'store'
    : action.startsWith('TOURISM_') ? 'camera'
    : action.startsWith('LANDMARK_') ? 'landmark'
    : action.startsWith('CITY_') || action.startsWith('NEIGHBORHOOD_') ? 'map'
    : action.startsWith('ROAD_') ? 'route'
    : action.startsWith('FEATURE_') ? 'toggle'
    : action.startsWith('SETTING_') ? 'sliders'
    : 'activity';
  const tone: LogTone = /(DELETED|REJECTED|DISABLED|REMOVED)$/.test(action) ? 'red'
    : /(APPROVED|VALIDATED|ENABLED|CREATED|ADDED)$/.test(action) ? 'green'
    : /(SCHEDULED|CLOSED)$/.test(action) ? 'amber'
    : action.startsWith('ADMIN_') || action.startsWith('USER_ROLE') ? 'blue'
    : 'teal';
  return { icon, tone };
}
