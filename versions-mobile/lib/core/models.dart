// Les modes gardent les codes du serveur (WALK, CAR…) pour être envoyés tels quels.
// ignore_for_file: constant_identifier_names, use_super_parameters

// Données échangées avec le serveur, mêmes noms et mêmes champs que frontend/src/app/core/models.ts.

typedef Json = Map<String, dynamic>;

enum TransportMode { WALK, BICYCLE, MOTORCYCLE, CAR }

TransportMode modeOf(String value) =>
    TransportMode.values.firstWhere((m) => m.name == value, orElse: () => TransportMode.CAR);

const reportTypes = [
  'TRAFFIC_JAM',
  'ACCIDENT',
  'ROAD_BLOCKED',
  'ROADWORKS',
  'ROAD_DEGRADED',
  'ROAD_IMPASSABLE',
  'DANGEROUS_INTERSECTION',
  'ACCIDENT_PRONE_AREA',
  'MAP_ERROR',
  'WRONG_LOCATION',
];
const businessCategories = [
  'MARKET',
  'HOSPITAL',
  'PHARMACY',
  'UNIVERSITY',
  'SCHOOL',
  'RESTAURANT',
  'HOTEL',
  'FUEL',
  'GARAGE',
  'ADMINISTRATION',
  'OTHER',
];
const nearbyCategories = [
  'PHARMACY',
  'HOSPITAL',
  'FUEL',
  'RESTAURANT',
  'HOTEL',
  'MARKET',
  'SUPERMARKET',
  'SHOP',
  'GARAGE',
  'SCHOOL',
  'UNIVERSITY',
  'ADMINISTRATION',
  'CHIEFDOM',
  'CROSSROADS',
  'MONUMENT',
  'TOURISM',
];
const landmarkCategories = [
  'CROSSROADS',
  'MARKET',
  'HOSPITAL',
  'PHARMACY',
  'UNIVERSITY',
  'SCHOOL',
  'RESTAURANT',
  'HOTEL',
  'FUEL',
  'GARAGE',
  'ADMINISTRATION',
  'MONUMENT',
  'TOURISM',
  'TRANSPORT',
  'WORSHIP',
  'SHOP',
  'HOME',
  'OTHER',
];

double _d(Object? v) => (v as num?)?.toDouble() ?? 0;
int _i(Object? v) => (v as num?)?.toInt() ?? 0;
int? _ni(Object? v) => (v as num?)?.toInt();
String? _s(Object? v) => v as String?;
List<T> _list<T>(Object? v, T Function(Json) read) => ((v as List?) ?? const []).cast<Json>().map(read).toList();

class LatLon {
  const LatLon(this.lat, this.lon);
  LatLon.fromJson(Json j) : lat = _d(j['lat']), lon = _d(j['lon']);
  final double lat;
  final double lon;
  Json toJson() => {'lat': lat, 'lon': lon};
  @override
  bool operator ==(Object other) => other is LatLon && other.lat == lat && other.lon == lon;
  @override
  int get hashCode => Object.hash(lat, lon);
}

class PageOf<T> {
  PageOf.fromJson(Json j, T Function(Json) read)
    : items = _list(j['items'], read),
      page = _i(j['page']),
      size = _i(j['size']),
      total = _i(j['total']),
      totalPages = _i(j['totalPages']);
  final List<T> items;
  final int page;
  final int size;
  final int total;
  final int totalPages;
}

class Profile {
  Profile.fromJson(this.raw)
    : id = _i(raw['id']),
      firstName = raw['firstName'] as String? ?? '',
      lastName = raw['lastName'] as String? ?? '',
      phone = _s(raw['phone']),
      email = raw['email'] as String? ?? '',
      role = raw['role'] as String? ?? 'USER',
      permissions = ((raw['permissions'] as List?) ?? const []).cast<String>(),
      mustChangePassword = raw['mustChangePassword'] == true,
      language = raw['language'] == 'en' ? 'en' : 'fr',
      theme = raw['theme'] == 'dark' ? 'dark' : 'light',
      historyRetentionDays = _ni(raw['historyRetentionDays']),
      createdAt = raw['createdAt'] as String? ?? '';
  final Json raw;
  final int id;
  final String firstName;
  final String lastName;
  final String? phone;
  final String email;
  final String role;
  final List<String> permissions;
  final bool mustChangePassword;
  final String language;
  final String theme;
  final int? historyRetentionDays;
  final String createdAt;

  Profile copyWith(Json changes) => Profile.fromJson({...raw, ...changes});
}

class TokenResponse {
  TokenResponse.fromJson(Json j)
    : accessToken = j['accessToken'] as String,
      expiresIn = _i(j['expiresIn']),
      user = Profile.fromJson(j['user'] as Json);
  final String accessToken;
  final int expiresIn;
  final Profile user;
}

class SessionInfo {
  SessionInfo.fromJson(Json j)
    : id = _i(j['id']),
      userAgent = _s(j['userAgent']),
      createdAt = j['createdAt'] as String,
      lastUsedAt = j['lastUsedAt'] as String,
      current = j['current'] == true;
  final int id;
  final String? userAgent;
  final String createdAt;
  final String lastUsedAt;
  final bool current;
}

class Place extends LatLon {
  Place.fromJson(this.raw)
    : source = raw['source'] as String? ?? 'OSM',
      type = raw['type'] as String? ?? '',
      name = raw['name'] as String? ?? '',
      detail = _s(raw['detail']),
      distanceM = (raw['distanceM'] as num?)?.toDouble(),
      businessId = _ni(raw['businessId']),
      openingTime = _s(raw['openingTime']),
      closingTime = _s(raw['closingTime']),
      super.fromJson(raw);

  /// Lieu qui ne vient pas d'une recherche : position de l'appareil, point touché sur la carte.
  Place.user(String name, LatLon point)
    : this.fromJson({'source': 'USER', 'type': 'OTHER', 'name': name, ...point.toJson()});

  Place named(String name) => Place.fromJson({...raw, 'name': name});

  /// Pour les lieux récents : la distance n'a de sens qu'au moment de la recherche.
  @override
  Json toJson() => {...raw}..remove('distanceM');

  final Json raw;
  final String source;
  final String type;
  final String name;
  final String? detail;
  final double? distanceM;
  final int? businessId;

  /// Horaires « HH:mm » d'un lieu WAKACM qui en a (heure du Cameroun).
  final String? openingTime;
  final String? closingTime;
}

class Endpoint {
  const Endpoint(this.label, this.point);
  Endpoint.fromJson(Json j) : label = j['label'] as String? ?? '', point = LatLon.fromJson(j['point'] as Json);
  final String label;
  final LatLon point;
  Json toJson() => {'label': label, 'point': point.toJson()};
}

class RouteStep {
  RouteStep.fromJson(Json j)
    : kind = j['kind'] as String? ?? '',
      instruction = j['instruction'] as String? ?? '',
      distanceM = _d(j['distanceM']),
      durationS = _d(j['durationS']),
      shapeIndex = _i(j['shapeIndex']),
      street = _s(j['street']),
      voice = j['voice'] as String? ?? '',
      voiceAlert = _s(j['voiceAlert']);
  final String kind;
  final String instruction;
  final double distanceM;
  final double durationS;
  final int shapeIndex;
  final String? street;
  final String voice;
  final String? voiceAlert;
}

class RouteLandmark extends LatLon {
  RouteLandmark.fromJson(Json j)
    : name = j['name'] as String? ?? '',
      category = j['category'] as String? ?? '',
      alongM = _d(j['alongM']),
      super.fromJson(j);
  final String name;
  final String category;
  final double alongM;
}

class AlertInfo extends LatLon {
  AlertInfo.fromJson(Json j)
    : id = _i(j['id']),
      type = j['type'] as String? ?? '',
      validatedAt = j['validatedAt'] as String? ?? '',
      super.fromJson(j);
  final int id;
  final String type;
  final String validatedAt;
}

class RouteInfo {
  RouteInfo.fromJson(this.raw)
    : id = _i(raw['id']),
      recommended = raw['recommended'] == true,
      mode = modeOf(raw['mode'] as String? ?? 'CAR'),
      origin = Endpoint.fromJson(raw['origin'] as Json),
      destination = Endpoint.fromJson(raw['destination'] as Json),
      distanceM = _d(raw['distanceM']),
      durationS = _d(raw['durationS']),
      shape = raw['shape'] as String? ?? '',
      steps = _list(raw['steps'], RouteStep.fromJson),
      landmarks = _list(raw['landmarks'], RouteLandmark.fromJson),
      alerts = _list(raw['alerts'], AlertInfo.fromJson),
      roadRating = (raw['roadRating'] as num?)?.toDouble(),
      toll = raw['toll'] == true,
      highway = raw['highway'] == true,
      ferry = raw['ferry'] == true,
      language = _s(raw['language']);
  final Json raw;
  final int id;
  final bool recommended;
  final TransportMode mode;
  final Endpoint origin;
  final Endpoint destination;
  final double distanceM;
  final double durationS;
  final String shape;
  final List<RouteStep> steps;
  final List<RouteLandmark> landmarks;
  final List<AlertInfo> alerts;
  final double? roadRating;
  final bool toll;
  final bool highway;
  final bool ferry;
  final String? language;

  RouteInfo withSteps(List<Json> steps, String language) =>
      RouteInfo.fromJson({...raw, 'steps': steps, 'language': language});
}

class RouteResponse {
  RouteResponse.fromJson(Json j)
    : routes = _list(j['routes'], RouteInfo.fromJson),
      trafficAware = j['trafficAware'] == true,
      avoided = _i(j['avoided']);
  final List<RouteInfo> routes;
  final bool trafficAware;
  final int avoided;
}

class Trip {
  Trip.fromJson(Json j)
    : id = _i(j['id']),
      mode = modeOf(j['mode'] as String? ?? 'CAR'),
      status = j['status'] as String? ?? 'FINISHED',
      origin = j['origin'] as String? ?? '',
      destination = j['destination'] as String? ?? '',
      startedAt = j['startedAt'] as String? ?? '',
      endedAt = _s(j['endedAt']),
      distanceM = _d(j['distanceM']),
      durationS = (j['durationS'] as num?)?.toDouble(),
      rerouteCount = _i(j['rerouteCount']);
  final int id;
  final TransportMode mode;
  final String status;
  final String origin;
  final String destination;
  final String startedAt;
  final String? endedAt;
  final double distanceM;
  final double? durationS;
  final int rerouteCount;
}

class TripDetail {
  TripDetail.fromJson(Json j)
    : trip = Trip.fromJson(j['trip'] as Json),
      events = ((j['events'] as List?) ?? const []).cast<Json>(),
      route = j['route'] == null ? null : RouteInfo.fromJson(j['route'] as Json);
  final Trip trip;
  final List<Json> events;
  final RouteInfo? route;
}

class Favorite extends LatLon {
  Favorite.fromJson(Json j)
    : id = _i(j['id']),
      label = j['label'] as String? ?? '',
      detail = _s(j['detail']),
      super.fromJson(j);
  final int id;
  final String label;
  final String? detail;
}

class Report extends LatLon {
  Report.fromJson(Json j)
    : id = _i(j['id']),
      type = j['type'] as String? ?? '',
      status = j['status'] as String? ?? 'PENDING',
      description = _s(j['description']),
      createdAt = j['createdAt'] as String? ?? '',
      expiresAt = _s(j['expiresAt']),
      photoIds = ((j['photoIds'] as List?) ?? const []).map((e) => _i(e)).toList(),
      super.fromJson(j);
  final int id;
  final String type;
  final String status;
  final String? description;
  final String createdAt;
  final String? expiresAt;
  final List<int> photoIds;
}

class Landmark extends LatLon {
  Landmark.fromJson(Json j)
    : id = _i(j['id']),
      name = j['name'] as String? ?? '',
      address = j['address'] as String? ?? '',
      localNames = ((j['localNames'] as List?) ?? const []).cast<String>(),
      category = j['category'] as String? ?? 'OTHER',
      description = _s(j['description']),
      city = _s(j['city']),
      neighborhood = _s(j['neighborhood']),
      sector = _s(j['sector']),
      photoPath = _s(j['photoPath']),
      photoChecked = j['photoChecked'] == true,
      status = j['status'] as String? ?? 'PENDING',
      createdAt = j['createdAt'] as String? ?? '',
      openingTime = _s(j['openingTime']),
      closingTime = _s(j['closingTime']),
      accuracyM = (j['accuracyM'] as num?)?.toDouble(),
      fixIssues = ((j['fixIssues'] as List?) ?? const []).cast<String>(),
      fixComment = _s(j['fixComment']),
      super.fromJson(j);
  final int id;
  final String name;
  final String address;

  /// Précision du GPS au moment où le point a été pris sur place.
  final double? accuracyM;

  /// Adresse « à corriger » (statut TO_FIX) : problèmes relevés (PHOTO, POSITION…) et message de l'examinateur.
  final List<String> fixIssues;
  final String? fixComment;
  final String? openingTime;
  final String? closingTime;
  final String? sector;
  final String? photoPath;
  final bool photoChecked;
  final List<String> localNames;
  final String category;
  final String? description;
  final String? city;
  final String? neighborhood;
  final String status;
  final String createdAt;
}

class RoadCondition extends LatLon {
  RoadCondition.fromJson(Json j)
    : id = _i(j['id']),
      roadName = _s(j['roadName']),
      rating = _i(j['rating']),
      comment = _s(j['comment']),
      status = j['status'] as String? ?? 'PENDING',
      createdAt = j['createdAt'] as String? ?? '',
      super.fromJson(j);
  final int id;
  final String? roadName;
  final int rating;
  final String? comment;
  final String status;
  final String createdAt;
}

class Business extends LatLon {
  Business.fromJson(Json j)
    : id = _i(j['id']),
      category = j['category'] as String? ?? 'OTHER',
      name = j['name'] as String? ?? '',
      description = _s(j['description']),
      address = _s(j['address']),
      city = _s(j['city']),
      phone = _s(j['phone']),
      openingHours = _s(j['openingHours']),
      services = _s(j['services']),
      rating = (j['rating'] as num?)?.toDouble(),
      reviewCount = _i(j['reviewCount']),
      photoIds = ((j['photoIds'] as List?) ?? const []).map((e) => _i(e)).toList(),
      super.fromJson(j);
  final int id;
  final String category;
  final String name;
  final String? description;
  final String? address;
  final String? city;
  final String? phone;
  final String? openingHours;
  final String? services;
  final double? rating;
  final int reviewCount;
  final List<int> photoIds;
}

class AppNotification {
  AppNotification.fromJson(Json j)
    : id = _i(j['id']),
      type = j['type'] as String? ?? '',
      subject = _s(j['subject']),
      comment = _s(j['comment']),
      read = j['read'] == true,
      createdAt = j['createdAt'] as String? ?? '';
  final int id;
  final String type;
  final String? subject;
  final String? comment;
  final bool read;
  final String createdAt;
}
