import { signal } from '@angular/core';

/** Libellés et icône d'une catégorie ajoutée par l'administration. */
export interface CustomCategory { labelFr: string; labelEn: string; icon: string }

/**
 * Catégories créées par l'administration, connues après le chargement de `/landmark-categories`.
 * Fichier sans dépendance : la traduction et les icônes s'en servent sans importer le service d'API.
 */
export const customCategories = signal<Record<string, CustomCategory>>({});
