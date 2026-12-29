import 'dart:convert';

import 'package:http/http.dart' as http;

import '../config.dart';
import '../core/storage.dart';

// Style du fond de carte, adapté comme `map/map-style.ts` : palette claire ou sombre, noms dans la langue de
// l'interface, calques inutiles au Cameroun retirés. Le dernier style reçu est gardé pour fonctionner sans réseau.

/// Couleurs par famille de calques ; la première règle qui correspond s'applique.
final _colors = <(RegExp, String, String)>[
  (RegExp(r'^background$'), '#f4f3ec', '#111a16'),
  (RegExp(r'^water$'), '#9ccfe6', '#0e2f3d'),
  (RegExp(r'^waterway_(tunnel|river|other)$'), '#9ccfe6', '#16404f'),
  (RegExp(r'^park$|^landuse_cemetery$'), '#c6e6bb', '#18301f'),
  (RegExp(r'^park_outline$'), '#bfdcb4', '#1b3225'),
  (RegExp(r'^landcover_(wood|grass)$'), '#bcdfad', '#1a3523'),
  (RegExp(r'^landcover_wetland$'), '#d3e6d3', '#19302a'),
  (RegExp(r'^landcover_sand$'), '#f3ecd0', '#2a2b1f'),
  (RegExp(r'^landuse_(pitch|track)$'), '#d9ebc9', '#20372a'),
  (RegExp(r'^landuse_residential$'), '#edece6', '#19221d'),
  (RegExp(r'^landuse_hospital$'), '#fbe6e6', '#2d2226'),
  (RegExp(r'^landuse_school$'), '#f1eedc', '#262a1f'),
  (RegExp(r'^aeroway_fill$'), '#e3e5ea', '#222a2b'),
  (RegExp(r'^aeroway_'), '#ffffff', '#36413f'),
  (RegExp(r'^building$'), '#e2dfd5', '#1f2a25'),
  (RegExp(r'motorway(_link)?_casing$'), '#dd9a3c', '#0f1512'),
  (RegExp(r'(trunk_primary|_link)_casing$'), '#e0b656', '#0f1512'),
  (RegExp(r'secondary_tertiary_casing$'), '#dccf9f', '#0f1512'),
  (RegExp(r'_casing$'), '#d5d3cb', '#0f1512'),
  (RegExp(r'motorway(_link)?$'), '#ffc069', '#8c6a35'),
  (RegExp(r'(trunk_primary|_link)$'), '#ffdf8c', '#6f5f36'),
  (RegExp(r'secondary_tertiary$'), '#fff3c4', '#4c5247'),
  (RegExp(r'(minor|street|service_track)$'), '#ffffff', '#35413b'),
  (RegExp(r'path_pedestrian$'), '#ffffff', '#2c3731'),
  (RegExp(r'_rail(_hatching)?$'), '#b9bdc2', '#3d4743'),
];

final _removed = RegExp(
  r'^(natural_earth|landcover_ice|road_area_pattern|highway-shield-us-interstate|road_shield_us)$',
);

String? _original;

/// Style prêt pour MapLibre (texte JSON), ou null si aucun style n'a jamais pu être chargé.
Future<String?> loadMapStyle({required bool dark, required String lang}) async {
  _original ??= Storage.instance.get<String>('mapStyle');
  try {
    final response = await http.get(Uri.parse(mapStyleUrl)).timeout(const Duration(seconds: 15));
    if (response.statusCode == 200) {
      _original = response.body;
      await Storage.instance.set('mapStyle', response.body);
    }
  } catch (_) {
    // Hors connexion : le style gardé suffit, les tuiles déjà vues restent dans le cache de MapLibre.
  }
  final original = _original;
  return original == null ? null : refineStyle(original, dark: dark, lang: lang);
}

/// Fond uni, quand le style n'a jamais pu être téléchargé : l'itinéraire reste visible.
String blankStyle(bool dark) => jsonEncode({
  'version': 8,
  'sources': <String, Object>{},
  'layers': [
    {
      'id': 'background',
      'type': 'background',
      'paint': {'background-color': dark ? '#111a16' : '#f4f3ec'},
    },
  ],
});

String refineStyle(String original, {required bool dark, required String lang}) {
  final style = jsonDecode(original.replaceAll('["get","name_en"]', '["get","name:$lang"]')) as Map<String, dynamic>;
  (style['sources'] as Map).remove('ne2_shaded');
  final layers = (style['layers'] as List).cast<Map<String, dynamic>>().where(
    (l) => !_removed.hasMatch(l['id'] as String),
  );
  style['layers'] = [for (final layer in layers) _recolor(layer, dark)];
  // Lumière douce venue du sud-ouest : les bâtiments en relief (vue 3D) gagnent des faces claires et ombrées.
  style['light'] = {
    'anchor': 'viewport',
    'color': '#ffffff',
    'intensity': dark ? 0.25 : 0.4,
    'position': [1.15, 210, 30],
  };
  return jsonEncode(style);
}

Map<String, dynamic> _recolor(Map<String, dynamic> layer, bool dark) {
  final id = layer['id'] as String;
  final type = layer['type'] as String;
  final paint = (layer['paint'] as Map?)?.cast<String, dynamic>() ?? <String, dynamic>{};
  layer['paint'] = paint;
  if (type == 'symbol') {
    if (id.startsWith('highway-shield')) return layer;
    final water = id.startsWith('water');
    final place = RegExp(r'^(label_|airport)').hasMatch(id);
    paint['text-color'] = dark
        ? (water
              ? '#7fb4c9'
              : place
              ? '#e6ece5'
              : '#aab6ac')
        : (water
              ? '#3f7f9c'
              : place
              ? '#23302a'
              : '#55605a');
    paint['text-halo-color'] = dark ? '#151d19' : '#ffffff';
    paint['text-halo-width'] = 1.4;
    if (dark && id.startsWith('poi')) paint['icon-opacity'] = 0.75;
    return layer;
  }
  paint.remove('fill-pattern'); // Motifs dessinés pour un fond clair seulement.
  final color = _colors.where((c) => c.$1.hasMatch(id)).firstOrNull;
  if (color != null && type != 'raster') paint['$type-color'] = dark ? color.$3 : color.$2;
  // Bâtiments en relief : cachés tant que la vue 3D n'est pas demandée (bouton « 3D » de la carte).
  if (id == 'building-3d') {
    layer['layout'] = {...?(layer['layout'] as Map?)?.cast<String, dynamic>(), 'visibility': 'none'};
    // Plus hauts, un peu plus soutenus, pour lire les volumes (comme le site).
    paint['fill-extrusion-color'] = [
      'interpolate',
      ['linear'],
      [
        'coalesce',
        ['get', 'render_height'],
        5,
      ],
      0,
      dark ? '#26322c' : '#e8e4d8',
      40,
      dark ? '#34463d' : '#d5cfbe',
    ];
    paint['fill-extrusion-opacity'] = 0.88;
    return layer;
  }
  if (id == 'building') {
    layer.remove('maxzoom');
    paint['fill-outline-color'] = dark ? '#2d3933' : '#d3d0c6';
  }
  return layer;
}
