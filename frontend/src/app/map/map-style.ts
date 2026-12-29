import type { LayerSpecification, StyleSpecification } from 'maplibre-gl';
import { Lang } from '../core/models';

type Theme = 'light' | 'dark';

/** Couleurs du fond de carte, par famille de calques. La première règle qui correspond s'applique. */
const COLORS: [layers: RegExp, light: string, dark: string][] = [
  [/^background$/, '#f4f3ec', '#111a16'],
  [/^water$/, '#9ccfe6', '#0e2f3d'],
  [/^waterway_(tunnel|river|other)$/, '#9ccfe6', '#16404f'],
  [/^park$|^landuse_cemetery$/, '#c6e6bb', '#18301f'],
  [/^park_outline$/, '#bfdcb4', '#1b3225'],
  [/^landcover_(wood|grass)$/, '#bcdfad', '#1a3523'],
  [/^landcover_wetland$/, '#d3e6d3', '#19302a'],
  [/^landcover_sand$/, '#f3ecd0', '#2a2b1f'],
  [/^landuse_(pitch|track)$/, '#d9ebc9', '#20372a'],
  [/^landuse_residential$/, '#edece6', '#19221d'],
  [/^landuse_hospital$/, '#fbe6e6', '#2d2226'],
  [/^landuse_school$/, '#f1eedc', '#262a1f'],
  [/^aeroway_fill$/, '#e3e5ea', '#222a2b'],
  [/^aeroway_/, '#ffffff', '#36413f'],
  [/^building$/, '#e2dfd5', '#1f2a25'],
  [/motorway(_link)?_casing$/, '#dd9a3c', '#0f1512'],
  [/(trunk_primary|_link)_casing$/, '#e0b656', '#0f1512'],
  [/secondary_tertiary_casing$/, '#dccf9f', '#0f1512'],
  [/_casing$/, '#d5d3cb', '#0f1512'],
  [/motorway(_link)?$/, '#ffc069', '#8c6a35'],
  [/(trunk_primary|_link)$/, '#ffdf8c', '#6f5f36'],
  [/secondary_tertiary$/, '#fff3c4', '#4c5247'],
  [/(minor|street|service_track)$/, '#ffffff', '#35413b'],
  [/path_pedestrian$/, '#ffffff', '#2c3731'],
  [/_rail(_hatching)?$/, '#b9bdc2', '#3d4743'],
];

/** Calques sans utilité au Cameroun, ou remplacés : relief en image, blasons américains, bâtiments en relief. */
const REMOVED = /^(natural_earth|landcover_ice|road_area_pattern|building-3d|highway-shield-us-interstate|road_shield_us)$/;

/** Adapte le style d'origine : palette claire ou sombre, noms dans la langue de l'interface, calques utiles seulement. */
export function refineStyle(style: StyleSpecification, theme: Theme, lang: Lang): StyleSpecification {
  const localized = JSON.parse(JSON.stringify(style).replaceAll('["get","name_en"]', `["get","name:${lang}"]`)) as StyleSpecification;
  delete localized.sources['ne2_shaded'];
  localized.layers = localized.layers.filter((layer) => !REMOVED.test(layer.id));
  for (const layer of localized.layers) recolor(layer, theme);
  // Lumière douce venue du sud-ouest : les bâtiments en relief (vue 3D) gagnent des faces claires et ombrées.
  localized.light = { anchor: 'viewport', color: '#ffffff', intensity: theme === 'dark' ? 0.25 : 0.4, position: [1.15, 210, 30] };
  return localized;
}

function recolor(layer: LayerSpecification, theme: Theme): void {
  const paint = (layer.paint ??= {}) as Record<string, unknown>;
  if (layer.type === 'symbol') {
    if (layer.id.startsWith('highway-shield')) return;
    const water = /^water/.test(layer.id);
    const place = /^(label_|airport)/.test(layer.id);
    if (theme === 'dark') paint['text-color'] = water ? '#7fb4c9' : place ? '#e6ece5' : '#aab6ac';
    else paint['text-color'] = water ? '#3f7f9c' : place ? '#23302a' : '#55605a';
    paint['text-halo-color'] = theme === 'dark' ? '#151d19' : '#ffffff';
    paint['text-halo-width'] = 1.4;
    if (theme === 'dark' && layer.id.startsWith('poi')) paint['icon-opacity'] = 0.75;
    return;
  }
  delete paint['fill-pattern']; // Motifs dessinés pour un fond clair seulement.
  const color = COLORS.find(([layers]) => layers.test(layer.id));
  if (color && layer.type !== 'raster') paint[`${layer.type}-color`] = color[theme === 'dark' ? 2 : 1];
  if (layer.id === 'building') {
    // L'original passe aux volumes 3D dès le zoom 14 ; ici la vue à plat garde ses bâtiments.
    delete (layer as { maxzoom?: number }).maxzoom;
    paint['fill-outline-color'] = theme === 'dark' ? '#2d3933' : '#d3d0c6';
  }
}
