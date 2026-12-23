import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { customCategories } from '../core/category-registry';
import { I18n } from '../core/i18n/i18n.service';
import { AdminFeature } from '../core/models';
import { categoryIcon } from '../shared/icon';
import { isPresent } from './admin-features.page';

const feature = (state: AdminFeature['state'], startsAt?: string, endsAt?: string): AdminFeature =>
  ({ id: 1, code: 'TAXI', state, percentage: 100, startsAt, endsAt, configuration: [] });

describe('fonctionnalités présentes et à venir', () => {
  const now = Date.parse('2026-12-23T10:00:00Z');

  it('activée et dans sa période : présente', () => {
    expect(isPresent(feature('ENABLED'), now)).toBe(true);
    expect(isPresent(feature('ENABLED', '2026-12-01T00:00:00Z', '2027-01-01T00:00:00Z'), now)).toBe(true);
  });

  it('désactivée, en test, programmée ou terminée : à venir', () => {
    expect(isPresent(feature('DISABLED'), now)).toBe(false);
    expect(isPresent(feature('TEST'), now)).toBe(false);
    expect(isPresent(feature('ENABLED', '2027-01-01T00:00:00Z'), now)).toBe(false);
    expect(isPresent(feature('ENABLED', undefined, '2026-12-22T00:00:00Z'), now)).toBe(false);
  });
});

describe('catégories ajoutées par l’administration', () => {
  it('portent leur nom dans la langue choisie et leur icône', () => {
    customCategories.set({ SALLE_DE_FETE: { labelFr: 'Salle de fête', labelEn: 'Party hall', icon: 'star' } });
    const i18n = TestBed.inject(I18n);
    i18n.use('fr');
    expect(i18n.code('category', 'SALLE_DE_FETE')).toBe('Salle de fête');
    i18n.use('en');
    expect(i18n.code('category', 'SALLE_DE_FETE')).toBe('Party hall');
    expect(categoryIcon('SALLE_DE_FETE')).toBe('star');
    expect(i18n.code('category', 'PHARMACY')).not.toBe('PHARMACY');
    expect(categoryIcon('INCONNUE')).toBe('pin');
    i18n.use('fr');
  });
});
