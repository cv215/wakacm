import 'package:material_ui/material_ui.dart';

import '../core/api.dart';
import '../core/i18n.dart';
import '../core/models.dart';
import '../planner/wakacm_map.dart';
import '../ui/icons.dart';
import '../ui/parts.dart';
import '../ui/theme.dart';
import '../ui/widgets.dart';

/// Historique des trajets, comme `trips/history.page.ts` : liste paginée, détail avec la carte, suppression.
class HistoryScreen extends StatefulWidget {
  const HistoryScreen({super.key});

  @override
  State<HistoryScreen> createState() => _HistoryScreenState();
}

class _HistoryScreenState extends State<HistoryScreen> {
  PageOf<Trip>? _page;
  bool _failed = false;

  @override
  void initState() {
    super.initState();
    _load(0);
  }

  Future<void> _load(int page) async {
    try {
      final json = await Api.instance.get<Json>('/trips/history', {'page': page});
      if (!mounted) return;
      setState(() {
        _page = PageOf.fromJson(json, Trip.fromJson);
        _failed = false;
      });
    } catch (error) {
      if (mounted) setState(() => _failed = _page == null);
      Toasts.error(error);
    }
  }

  Future<void> _open(Trip trip) async {
    try {
      final detail = TripDetail.fromJson(await Api.instance.get<Json>('/trips/${trip.id}'));
      if (mounted) await _showDetail(detail);
    } catch (error) {
      Toasts.error(error);
    }
  }

  Future<void> _remove(Trip trip) async {
    try {
      await Api.instance.delete('/trips/${trip.id}');
      await _load(_page!.page);
    } catch (error) {
      Toasts.error(error);
    }
  }

  Future<void> _clear() async {
    final sure = await confirmAction(
      context,
      title: t('history.clearTitle'),
      text: t('history.clearText'),
      action: t('history.clear'),
    );
    if (!sure) return;
    try {
      await Api.instance.delete('/trips/history');
      await _load(0);
    } catch (error) {
      Toasts.error(error);
    }
  }

  Future<void> _showDetail(TripDetail detail) => showSheet<void>(
    context,
    title: detail.trip.destination,
    body: (context) {
      final p = Palette.of(context);
      final route = detail.route;
      return Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          if (route != null)
            ClipRRect(
              borderRadius: BorderRadius.circular(14),
              child: SizedBox(
                height: 260,
                child: WakacmMap(
                  routes: [route],
                  selectedId: route.id,
                  origin: route.origin,
                  destination: route.destination,
                  padding: const EdgeInsets.all(36),
                ),
              ),
            ),
          const SizedBox(height: 14),
          Text(t('history.reroutes', {'n': detail.trip.rerouteCount}), style: TextStyle(color: p.muted)),
          const SizedBox(height: 10),
          for (final event in detail.events)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 4),
              child: Row(
                children: [
                  SizedBox(
                    width: 56,
                    child: Text(
                      event['at'] == null ? '' : I18n.instance.time(event['at'] as Object),
                      style: TextStyle(color: p.muted, fontFeatures: const [FontFeature.tabularFigures()]),
                    ),
                  ),
                  Expanded(child: Text(I18n.instance.code('tripEvent', '${event['type']}'))),
                ],
              ),
            ),
          if (route != null && route.alerts.isNotEmpty) ...[
            const SizedBox(height: 14),
            Text(t('history.incidents'), style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16)),
            const SizedBox(height: 8),
            for (final alert in route.alerts)
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 4),
                child: Row(
                  children: [
                    Icon(alertIcon(alert.type), size: 20, color: Palette.warning),
                    const SizedBox(width: 10),
                    Expanded(child: Text(I18n.instance.code('reportType', alert.type))),
                  ],
                ),
              ),
          ],
        ],
      );
    },
  );

  String _summary(Trip trip) {
    final i18n = I18n.instance;
    return [
      '${i18n.dateTime(trip.startedAt)}${trip.endedAt != null ? ' – ${i18n.time(trip.endedAt!)}' : ''}',
      i18n.distance(trip.distanceM),
      if (trip.durationS != null && trip.durationS! > 0) i18n.duration(trip.durationS!),
    ].join(' · ');
  }

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: I18n.instance,
    builder: (context, _) {
      final page = _page;
      return Scaffold(
        appBar: AppBar(
          title: Text(t('nav.history')),
          actions: [
            if (page != null && page.total > 0)
              TextButton.icon(
                style: TextButton.styleFrom(foregroundColor: Palette.danger),
                onPressed: _clear,
                icon: const Icon(Icons.delete_sweep_rounded),
                label: Text(t('history.clear')),
              ),
            const SizedBox(width: 8),
          ],
        ),
        body: page == null
            ? (_failed
                  ? EmptyState(
                      icon: Icons.cloud_off_rounded,
                      text: t('error.OFFLINE'),
                      action: OutlinedButton(onPressed: () => _load(0), child: Text(t('mobile.retry'))),
                    )
                  : const Center(child: CircularProgressIndicator()))
            : RefreshIndicator(
                onRefresh: () => _load(page.page),
                child: page.total == 0
                    ? ListView(
                        children: [
                          const SizedBox(height: 80),
                          EmptyState(
                            icon: Icons.history_rounded,
                            text: '${t('history.emptyTitle')}\n${t('history.empty')}',
                          ),
                        ],
                      )
                    : ListView(
                        padding: const EdgeInsets.fromLTRB(16, 4, 16, 24),
                        children: [
                          PageIntro(t('history.text')),
                          for (final trip in page.items)
                            ListCard(
                              icon: modeIcons[trip.mode]!,
                              title: '${trip.origin} → ${trip.destination}',
                              subtitle: _summary(trip),
                              onTap: () => _open(trip),
                              below: Align(
                                alignment: Alignment.centerLeft,
                                child: Pill(
                                  I18n.instance.code('tripStatus', trip.status),
                                  color: statusColor(trip.status),
                                ),
                              ),
                              trailing: IconButton(
                                tooltip: t('history.delete'),
                                onPressed: () => _remove(trip),
                                icon: const Icon(Icons.delete_outline_rounded),
                              ),
                            ),
                          Pager(page: page, onPage: _load),
                        ],
                      ),
              ),
      );
    },
  );
}
