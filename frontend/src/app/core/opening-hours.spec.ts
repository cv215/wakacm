import { describe, expect, it } from 'vitest';
import { cameroonMinutes, openState } from './opening-hours';

/** Instant donné à l'heure du Cameroun (UTC+1). */
const at = (time: string): Date => new Date(`2026-12-21T${time}:00+01:00`);

describe('openState', () => {
  it('suit l’heure du Cameroun, pas celle de l’appareil', () => {
    expect(cameroonMinutes(new Date('2026-12-21T23:30:00Z'))).toBe(30);
  });

  it('ouvert entre l’ouverture et la fermeture, fermé à l’heure de fermeture', () => {
    const pharmacy = { openingTime: '08:00', closingTime: '20:00' };
    expect(openState(pharmacy, at('07:59'))).toEqual({ open: false, allDay: false, next: '08:00' });
    expect(openState(pharmacy, at('08:00'))).toEqual({ open: true, allDay: false, next: '20:00' });
    expect(openState(pharmacy, at('19:59'))?.open).toBe(true);
    expect(openState(pharmacy, at('20:00'))).toEqual({ open: false, allDay: false, next: '08:00' });
  });

  it('gère un lieu qui ferme après minuit', () => {
    const bar = { openingTime: '18:00', closingTime: '02:00' };
    expect(openState(bar, at('23:00'))?.open).toBe(true);
    expect(openState(bar, at('01:30'))?.open).toBe(true);
    expect(openState(bar, at('02:00'))?.open).toBe(false);
    expect(openState(bar, at('12:00'))).toEqual({ open: false, allDay: false, next: '18:00' });
  });

  it('ouvert 24 h/24 quand l’ouverture égale la fermeture', () => {
    expect(openState({ openingTime: '00:00', closingTime: '00:00' }, at('03:00'))).toEqual({ open: true, allDay: true, next: '' });
  });

  it('n’invente rien sans horaires', () => {
    expect(openState({}, at('10:00'))).toBeNull();
    expect(openState({ openingTime: '08:00', closingTime: null }, at('10:00'))).toBeNull();
  });
});
