import 'dart:math' as math;

import 'models.dart';

// Calculs géographiques de `map/geo.ts` et noms de lieux de `core/place-names.ts`.

const _radius = 6371000.0;
double _rad(double degrees) => degrees * math.pi / 180;

/// Distance en mètres entre deux points (formule de haversine).
double distance(LatLon a, LatLon b) {
  final dLat = _rad(b.lat - a.lat);
  final dLon = _rad(b.lon - a.lon);
  final h =
      math.pow(math.sin(dLat / 2), 2) + math.cos(_rad(a.lat)) * math.cos(_rad(b.lat)) * math.pow(math.sin(dLon / 2), 2);
  return 2 * _radius * math.asin(math.min(1, math.sqrt(h)));
}

/// Cap de a vers b, en degrés depuis le nord.
double bearing(LatLon a, LatLon b) {
  final dLon = _rad(b.lon - a.lon);
  final y = math.sin(dLon) * math.cos(_rad(b.lat));
  final x =
      math.cos(_rad(a.lat)) * math.sin(_rad(b.lat)) - math.sin(_rad(a.lat)) * math.cos(_rad(b.lat)) * math.cos(dLon);
  return (math.atan2(y, x) * 180 / math.pi + 360) % 360;
}

/// Polyline encodée, précision 6 (Valhalla).
List<LatLon> decodeShape(String encoded) {
  final coords = <LatLon>[];
  var index = 0;
  var lat = 0;
  var lon = 0;
  int next() {
    var shift = 0;
    var result = 0;
    int byte;
    do {
      byte = encoded.codeUnitAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);
    return result & 1 == 1 ? ~(result >> 1) : result >> 1;
  }

  while (index < encoded.length) {
    lat += next();
    lon += next();
    coords.add(LatLon(lat / 1e6, lon / 1e6));
  }
  return coords;
}

class Bounds {
  const Bounds(this.south, this.west, this.north, this.east);
  final double south;
  final double west;
  final double north;
  final double east;

  Map<String, Object> toQuery() => {'south': south, 'west': west, 'north': north, 'east': east};

  @override
  bool operator ==(Object other) =>
      other is Bounds && other.south == south && other.west == west && other.north == north && other.east == east;

  @override
  int get hashCode => Object.hash(south, west, north, east);
}

/// Emprise du Cameroun.
const cameroon = Bounds(1.6, 8.3, 13.2, 16.3);

bool inCameroon(LatLon p) =>
    p.lat >= cameroon.south && p.lat <= cameroon.north && p.lon >= cameroon.west && p.lon <= cameroon.east;

/// Nom complet d'un lieu : pour un lieu OpenStreetMap, on ajoute la ville pour lever les homonymes.
String fullName(Place place) {
  final city = place.detail
      ?.split(', ')
      .where((part) => part.isNotEmpty && part != place.name && !part.startsWith('Région'))
      .firstOrNull;
  return place.source == 'OSM' && city != null ? '${place.name}, $city' : place.name;
}

String shortName(String label) => label.split(',').first.trim();

/// Morceau d'un texte, mis en évidence s'il reprend un mot tapé.
typedef TextPart = ({String text, bool hit});

String _plain(String text) {
  const from = 'àáâãäåçèéêëìíîïñòóôõöùúûüýÿ';
  const to = 'aaaaaaceeeeiiiinooooouuuuyy';
  final lower = text.toLowerCase();
  final out = StringBuffer();
  for (final c in lower.split('')) {
    final i = from.indexOf(c);
    out.write(i < 0 ? c : to[i]);
  }
  return out.toString();
}

final _letter = RegExp(r'[\p{L}\p{N}]', unicode: true);

/// Même règle que `highlight` du site : les mots tapés (au moins 2 lettres) en début de mot, sans accents ni
/// majuscules — « ngous » dans « Laverie Sawa, Ngousso ».
List<TextPart> highlight(String text, String query) {
  final words = _plain(query).split(RegExp(r'[^\p{L}\p{N}]+', unicode: true)).where((w) => w.length >= 2).toList();
  if (text.isEmpty || words.isEmpty) return [(text: text, hit: false)];
  final chars = text.split('');
  final flat = chars.map(_plain).toList();
  final marks = List<bool>.filled(chars.length, false);
  for (var i = 0; i < chars.length; i++) {
    if (i > 0 && _letter.hasMatch(flat[i - 1])) continue;
    for (final word in words) {
      if (i + word.length <= chars.length && flat.sublist(i, i + word.length).join() == word) {
        marks.fillRange(i, i + word.length, true);
      }
    }
  }
  final parts = <TextPart>[];
  for (var i = 0; i < chars.length; i++) {
    if (parts.isNotEmpty && parts.last.hit == marks[i]) {
      parts.last = (text: parts.last.text + chars[i], hit: marks[i]);
    } else {
      parts.add((text: chars[i], hit: marks[i]));
    }
  }
  return parts;
}
