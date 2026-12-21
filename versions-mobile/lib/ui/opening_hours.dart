import 'dart:async';

import 'package:material_ui/material_ui.dart';

import '../core/i18n.dart';
import '../core/opening_hours.dart';
import 'theme.dart';

/// « Ouvert · ferme à 20:00 » en vert ou « Déjà fermé · ouvre à 08:00 » en rouge, recalculé chaque minute à l'heure
/// du Cameroun, comme le badge du site. Rien pour un lieu sans horaires (domicile, lieu enregistré avant).
class OpenBadge extends StatefulWidget {
  const OpenBadge({super.key, required this.openingTime, required this.closingTime, this.full = false});

  final String? openingTime;
  final String? closingTime;

  /// Ajoute la plage « Horaires : 08:00 – 20:00 ».
  final bool full;

  @override
  State<OpenBadge> createState() => _OpenBadgeState();
}

class _OpenBadgeState extends State<OpenBadge> {
  Timer? _timer;

  @override
  void initState() {
    super.initState();
    _timer = Timer.periodic(const Duration(minutes: 1), (_) => setState(() {}));
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final state = openState(widget.openingTime, widget.closingTime);
    if (state == null) return const SizedBox.shrink();
    final p = Palette.of(context);
    final color = state.open ? Palette.green : Palette.danger;
    final label = state.allDay
        ? t('hours.allDay')
        : t(state.open ? 'hours.openUntil' : 'hours.closedUntil', {'time': state.next});
    return Wrap(
      spacing: 10,
      runSpacing: 4,
      crossAxisAlignment: WrapCrossAlignment.center,
      children: [
        Container(
          padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 4),
          decoration: BoxDecoration(
            color: color.withValues(alpha: 0.12),
            borderRadius: BorderRadius.circular(20),
            border: Border.all(color: color.withValues(alpha: 0.35)),
          ),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              Container(
                width: 7,
                height: 7,
                decoration: BoxDecoration(color: color, shape: BoxShape.circle),
              ),
              const SizedBox(width: 6),
              Text(
                label,
                style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: color),
              ),
            ],
          ),
        ),
        if (widget.full && !state.allDay)
          Text(
            t('hours.range', {'from': widget.openingTime, 'to': widget.closingTime}),
            style: TextStyle(fontSize: 12.5, color: p.muted),
          ),
      ],
    );
  }
}

/// Heures d'ouverture et de fermeture d'un lieu, ou « Ouvert 24 h/24 » (les deux à 00:00), comme le champ du site.
class HoursField extends StatelessWidget {
  const HoursField({
    super.key,
    required this.opening,
    required this.closing,
    required this.onChanged,
    this.invalid = false,
  });

  final String opening;
  final String closing;
  final void Function(String opening, String closing) onChanged;
  final bool invalid;

  bool get _allDay => opening.isNotEmpty && opening == closing;

  Future<void> _pick(BuildContext context, bool isOpening) async {
    final current = isOpening ? opening : closing;
    final parts = current.split(':');
    final initial = current.isEmpty
        ? TimeOfDay(hour: isOpening ? 8 : 20, minute: 0)
        : TimeOfDay(hour: int.parse(parts[0]), minute: int.parse(parts[1]));
    final picked = await showTimePicker(
      context: context,
      initialTime: initial,
      helpText: t(isOpening ? 'hours.opening' : 'hours.closing'),
      builder: (context, child) =>
          MediaQuery(data: MediaQuery.of(context).copyWith(alwaysUse24HourFormat: true), child: child!),
    );
    if (picked == null) return;
    final value = '${picked.hour.toString().padLeft(2, '0')}:${picked.minute.toString().padLeft(2, '0')}';
    isOpening ? onChanged(value, closing) : onChanged(opening, value);
  }

  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context);
    Widget time(bool isOpening) {
      final value = isOpening ? opening : closing;
      final missing = invalid && value.isEmpty;
      return Expanded(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              t(isOpening ? 'hours.opening' : 'hours.closing'),
              style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: p.muted),
            ),
            const SizedBox(height: 6),
            OutlinedButton.icon(
              style: OutlinedButton.styleFrom(
                minimumSize: const Size.fromHeight(48),
                side: BorderSide(color: missing ? Palette.danger : p.border, width: missing ? 1.5 : 1),
              ),
              onPressed: () => _pick(context, isOpening),
              icon: const Icon(Icons.schedule_rounded, size: 18),
              label: Text(
                value.isEmpty ? '--:--' : value,
                style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800),
              ),
            ),
          ],
        ),
      );
    }

    return Container(
      margin: const EdgeInsets.only(bottom: 14),
      padding: const EdgeInsets.fromLTRB(14, 10, 14, 14),
      decoration: BoxDecoration(
        color: p.primarySoft.withValues(alpha: 0.5),
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: invalid ? Palette.danger : p.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Icon(Icons.storefront_rounded, size: 20, color: p.primary),
              const SizedBox(width: 8),
              Expanded(
                child: Text(t('hours.title'), style: const TextStyle(fontWeight: FontWeight.w800)),
              ),
            ],
          ),
          SwitchListTile(
            contentPadding: EdgeInsets.zero,
            dense: true,
            value: _allDay,
            title: Text(t('hours.allDayCheck'), style: const TextStyle(fontWeight: FontWeight.w600)),
            onChanged: (on) => on ? onChanged('00:00', '00:00') : onChanged('', ''),
          ),
          if (!_allDay) ...[
            Row(children: [time(true), const SizedBox(width: 12), time(false)]),
            const SizedBox(height: 8),
            Text(t('hours.hint'), style: TextStyle(fontSize: 12.5, color: p.muted)),
          ],
          if (invalid) ...[
            const SizedBox(height: 8),
            Text(t('hours.missing'), style: const TextStyle(color: Palette.danger, fontSize: 12.5)),
          ],
        ],
      ),
    );
  }
}
