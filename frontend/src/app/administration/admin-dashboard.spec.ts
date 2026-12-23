import { describe, expect, it } from 'vitest';
import { trend } from './admin-dashboard.page';
import { logLook } from './log-icon';

describe('tableau de bord', () => {
  it('compare la période à la précédente en pour cent', () => {
    expect(trend(15, 10)).toBe(50);
    expect(trend(5, 10)).toBe(-50);
    expect(trend(3, 0)).toBeNull();
  });

  it('donne une icône et une couleur à chaque action du journal', () => {
    expect(logLook('USER_DISABLED')).toEqual({ icon: 'user', tone: 'red' });
    expect(logLook('CONTRIBUTION_APPROVED')).toEqual({ icon: 'pin-plus', tone: 'green' });
    expect(logLook('ADMIN_PERMISSIONS_UPDATED')).toEqual({ icon: 'key', tone: 'blue' });
    expect(logLook('INCONNU')).toEqual({ icon: 'activity', tone: 'teal' });
  });
});
