import 'i18n.dart';

// Recherche par type de lieu : « pharmacie », « resto », « boutique »… L'application propose alors les lieux de ce
// type les plus proches, comme l'onglet Explorer.

/// Mots qui désignent chaque catégorie, en français et en anglais, sans accents.
const Map<String, List<String>> _words = {
  'PHARMACY': ['pharmacie', 'pharmacies', 'pharmacy', 'pharmacies', 'medicament', 'medicaments', 'drugstore'],
  'HOSPITAL': ['hopital', 'hopitaux', 'hospital', 'clinique', 'cliniques', 'clinic', 'dispensaire', 'urgences'],
  'FUEL': ['station', 'stations', 'essence', 'carburant', 'fuel', 'petrol', 'gas', 'gasoil'],
  'RESTAURANT': ['restaurant', 'restaurants', 'resto', 'restau', 'maquis', 'manger', 'snack', 'fastfood', 'food'],
  'HOTEL': ['hotel', 'hotels', 'auberge', 'auberges', 'motel', 'logement', 'lodge'],
  'MARKET': ['marche', 'marches', 'market'],
  'SUPERMARKET': ['supermarche', 'supermarches', 'supermarket', 'supermarkets', 'hypermarche', 'superette'],
  'CHIEFDOM': ['chefferie', 'chefferies', 'lamidat', 'lamido', 'sultanat', 'chiefdom', 'chieftaincy'],
  'CROSSROADS': ['carrefour', 'carrefours', 'crossroads', 'junction', 'intersection', 'rondpoint'],
  'SHOP': [
    'boutique',
    'boutiques',
    'shop',
    'shops',
    'magasin',
    'magasins',
    'store',
    'alimentation',
    'epicerie',
    'quincaillerie',
    'commerce',
    'commerces',
    'shopping',
  ],
  'GARAGE': ['garage', 'garages', 'mecanicien', 'mecanique', 'mechanic', 'vulcanisateur'],
  'SCHOOL': ['ecole', 'ecoles', 'school', 'schools', 'lycee', 'college'],
  'UNIVERSITY': ['universite', 'universites', 'university', 'fac', 'faculte', 'campus'],
  'ADMINISTRATION': ['mairie', 'prefecture', 'commissariat', 'gendarmerie', 'administration', 'police', 'townhall'],
  'MONUMENT': ['monument', 'monuments', 'memorial'],
  'TOURISM': ['tourisme', 'touristique', 'musee', 'museum', 'attraction'],
};

/// Mots qui accompagnent la catégorie sans rien préciser : « une pharmacie près de moi ».
const _filler = {
  'la',
  'le',
  'les',
  'l',
  'un',
  'une',
  'des',
  'de',
  'du',
  'd',
  'a',
  'au',
  'aux',
  'en',
  'pres',
  'proche',
  'proches',
  'moi',
  'ici',
  'autour',
  'proximite',
  'plus',
  'the',
  'near',
  'me',
  'nearby',
  'nearest',
  'closest',
  'around',
  'of',
  'service',
  'garde',
  'ouverte',
  'ouvert',
  'open',
};

String _fold(String text) {
  const from = 'àâäáãåçéèêëíìîïñóòôöõúùûüýÿœæ';
  const to = 'aaaaaaceeeeiiiinooooouuuuyyoa';
  final lower = text.toLowerCase();
  final out = StringBuffer();
  for (final char in lower.split('')) {
    final i = from.indexOf(char);
    out.write(i < 0 ? char : to[i]);
  }
  return out.toString();
}

/// Catégorie demandée par le texte tapé, ou null s'il s'agit d'un nom de lieu.
///
/// « pharma », « pharmacie », « pharmacie de garde », « restaurant près de moi » → une catégorie ;
/// « pharmacie bastos » ou « hôtel hilton » → null : la personne cherche un lieu précis.
String? categoryOf(String text) {
  // « super marché », « rond-point » : un seul mot pour la recherche.
  final joined = _fold(text)
      .replaceAll(RegExp(r'super[\s-]+march'), 'supermarch')
      .replaceAll(RegExp(r'rond[\s-]+point'), 'rondpoint');
  final tokens = joined.split(RegExp(r'[^a-z0-9]+')).where((w) => w.isNotEmpty).toList();
  if (tokens.isEmpty) return null;
  String? found;
  for (final token in tokens) {
    final category = _match(token, typing: identical(token, tokens.last));
    if (category != null) {
      // Deux catégories différentes : le texte est un nom propre (« Hôtel du Marché »).
      if (found != null && found != category && !_filler.contains(token)) return null;
      found ??= category;
    } else if (!_filler.contains(token)) {
      return null;
    }
  }
  return found;
}

String? _match(String token, {required bool typing}) {
  for (final entry in _words.entries) {
    for (final word in entry.value) {
      if (token == word) return entry.key;
      // En cours de frappe : « pharma » annonce déjà une pharmacie.
      if (typing && token.length >= 4 && word.length > token.length && word.startsWith(token)) return entry.key;
    }
  }
  // Une lettre oubliée, en trop ou changée (« phrmacie », « restaurent ») : on comprend quand même.
  if (token.length >= 5) {
    for (final entry in _words.entries) {
      for (final word in entry.value) {
        if (word.length >= 5 && _oneEdit(token, word)) return entry.key;
      }
    }
  }
  return null;
}

bool _oneEdit(String a, String b) {
  if ((a.length - b.length).abs() > 1) return false;
  var i = 0, j = 0, edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] == b[j]) {
      i++;
      j++;
      continue;
    }
    if (++edits > 1) return false;
    if (a.length > b.length) {
      i++;
    } else if (a.length < b.length) {
      j++;
    } else {
      i++;
      j++;
    }
  }
  return edits + (a.length - i) + (b.length - j) <= 1;
}

/// Nom court d'une catégorie pour les boutons et les titres.
String categoryLabel(String category) =>
    category == 'SHOP' ? t('mobile.shops') : I18n.instance.code('category', category);
