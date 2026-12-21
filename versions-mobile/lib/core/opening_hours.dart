/// Horaires d'un lieu, à l'heure du Cameroun, comme `core/opening-hours.ts` du site.
library;

/// État d'un lieu à un instant donné : ouvert ou fermé, et l'heure du prochain changement.
class OpenState {
  const OpenState({required this.open, required this.allDay, required this.next});
  final bool open;
  final bool allDay;

  /// « HH:mm » : fermeture si ouvert, ouverture si fermé ; vide pour un lieu ouvert 24 h/24.
  final String next;

  @override
  bool operator ==(Object other) =>
      other is OpenState && other.open == open && other.allDay == allDay && other.next == next;

  @override
  int get hashCode => Object.hash(open, allDay, next);

  @override
  String toString() => 'OpenState(open: $open, allDay: $allDay, next: $next)';
}

/// Le Cameroun est à UTC+1 toute l'année : l'état ne dépend pas du fuseau du téléphone.
const _cameroonOffsetMin = 60;

int _minutes(String time) {
  final parts = time.split(':');
  return int.parse(parts[0]) * 60 + int.parse(parts[1]);
}

/// Minutes écoulées depuis minuit, heure du Cameroun.
int cameroonMinutes(DateTime now) {
  final utc = now.toUtc();
  return (utc.hour * 60 + utc.minute + _cameroonOffsetMin) % (24 * 60);
}

/// Ouvert ou fermé maintenant. Ouverture égale à la fermeture : ouvert 24 h/24. Fermeture avant l'ouverture : le
/// lieu ferme après minuit (18:00 – 02:00). Sans horaires, null : rien n'est affiché plutôt qu'un état inventé.
OpenState? openState(String? openingTime, String? closingTime, [DateTime? now]) {
  if (openingTime == null || openingTime.isEmpty || closingTime == null || closingTime.isEmpty) return null;
  final from = _minutes(openingTime);
  final to = _minutes(closingTime);
  if (from == to) return const OpenState(open: true, allDay: true, next: '');
  final at = cameroonMinutes(now ?? DateTime.now());
  final open = from < to ? at >= from && at < to : at >= from || at < to;
  return OpenState(open: open, allDay: false, next: open ? closingTime : openingTime);
}
