import 'package:material_ui/material_ui.dart';

import '../core/models.dart';

// Icônes partagées, équivalents de `shared/icon.ts` (MODE_ICONS, stepIcon, icônes des catégories).

const modeIcons = {
  TransportMode.WALK: Icons.directions_walk_rounded,
  TransportMode.BICYCLE: Icons.directions_bike_rounded,
  TransportMode.MOTORCYCLE: Icons.two_wheeler_rounded,
  TransportMode.CAR: Icons.directions_car_rounded,
};

IconData stepIcon(String kind) => switch (kind) {
  'START' => Icons.near_me_rounded,
  'LEFT' => Icons.turn_left_rounded,
  'SHARP_LEFT' => Icons.turn_sharp_left_rounded,
  'SLIGHT_LEFT' => Icons.turn_slight_left_rounded,
  'RIGHT' => Icons.turn_right_rounded,
  'SHARP_RIGHT' => Icons.turn_sharp_right_rounded,
  'SLIGHT_RIGHT' => Icons.turn_slight_right_rounded,
  'UTURN' => Icons.u_turn_left_rounded,
  'ROUNDABOUT' || 'EXIT_ROUNDABOUT' => Icons.roundabout_right_rounded,
  'FERRY' => Icons.directions_boat_rounded,
  'ARRIVE' => Icons.flag_rounded,
  _ => Icons.straight_rounded,
};

IconData categoryIcon(String category) => switch (category) {
  'PHARMACY' => Icons.local_pharmacy_rounded,
  'HOSPITAL' => Icons.local_hospital_rounded,
  'FUEL' => Icons.local_gas_station_rounded,
  'RESTAURANT' => Icons.restaurant_rounded,
  'HOTEL' => Icons.hotel_rounded,
  'MARKET' => Icons.storefront_rounded,
  'SUPERMARKET' => Icons.local_grocery_store_rounded,
  'CHIEFDOM' => Icons.fort_rounded,
  'GARAGE' => Icons.car_repair_rounded,
  'SCHOOL' => Icons.school_rounded,
  'UNIVERSITY' => Icons.account_balance_rounded,
  'ADMINISTRATION' => Icons.account_balance_outlined,
  'MONUMENT' => Icons.museum_rounded,
  'TOURISM' => Icons.photo_camera_rounded,
  'CROSSROADS' => Icons.alt_route_rounded,
  'TRANSPORT' => Icons.directions_bus_rounded,
  'WORSHIP' => Icons.church_rounded,
  'SHOP' => Icons.shopping_bag_rounded,
  'HOME' => Icons.home_rounded,
  'STREET' => Icons.route_rounded,
  'CITY' => Icons.location_city_rounded,
  'NEIGHBORHOOD' || 'VILLAGE' => Icons.holiday_village_rounded,
  _ => Icons.place_rounded,
};

/// Icône d'un résultat de recherche, comme `iconFor` de `place-search.ts`.
IconData placeIcon(Place place) => place.source == 'WAKACM' ? Icons.where_to_vote_rounded : categoryIcon(place.type);

IconData alertIcon(String type) => switch (type) {
  'TRAFFIC_JAM' => Icons.traffic_rounded,
  'ACCIDENT' || 'ACCIDENT_PRONE_AREA' => Icons.car_crash_rounded,
  'ROAD_BLOCKED' || 'ROAD_IMPASSABLE' => Icons.block_rounded,
  'ROADWORKS' => Icons.construction_rounded,
  'ROAD_DEGRADED' => Icons.add_road_rounded,
  'DANGEROUS_INTERSECTION' => Icons.warning_amber_rounded,
  _ => Icons.report_rounded,
};
