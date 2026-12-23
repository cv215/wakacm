import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../announcements/announcement_popup.dart';
import '../announcements/announcements.dart';
import '../core/api.dart';
import '../core/i18n.dart';
import '../core/models.dart';
import '../core/session.dart';
import '../ui/parts.dart';
import '../ui/theme.dart';
import '../ui/widgets.dart';

/// Compteur des notifications non lues, comme `notification.store.ts`.
class NotificationStore extends ChangeNotifier {
  NotificationStore._() {
    Session.instance.onClear.add(() {
      unread = 0;
      notifyListeners();
    });
  }

  static final NotificationStore instance = NotificationStore._();

  int unread = 0;

  Future<void> refresh() async {
    final user = Session.instance.user;
    if (user == null || user.mustChangePassword || !Features.instance.enabled('NOTIFICATIONS')) return;
    try {
      await load(0, 1);
    } catch (_) {
      // Le compteur se mettra à jour au prochain chargement.
    }
  }

  Future<PageOf<AppNotification>> load(int page, [int size = 20]) async {
    final json = await Api.instance.get<Json>('/notifications', {'page': page, 'size': size});
    unread = (json['unread'] as num?)?.toInt() ?? 0;
    notifyListeners();
    return PageOf.fromJson(json['page'] as Json, AppNotification.fromJson);
  }
}

class NotificationsScreen extends StatefulWidget {
  const NotificationsScreen({super.key});

  @override
  State<NotificationsScreen> createState() => _NotificationsScreenState();
}

class _NotificationsScreenState extends State<NotificationsScreen> {
  PageOf<AppNotification>? _page;
  final Set<String> _busy = {};

  @override
  void initState() {
    super.initState();
    _load(0);
  }

  Future<void> _load(int page) async {
    try {
      final result = await NotificationStore.instance.load(page);
      if (mounted) setState(() => _page = result);
    } catch (error) {
      Toasts.error(error);
    }
  }

  Future<void> _mark(String path, String key) async {
    if (_busy.contains(key)) return;
    setState(() => _busy.add(key));
    try {
      await Api.instance.post<void>(path);
      await _load(_page?.page ?? 0);
    } catch (error) {
      Toasts.error(error);
    } finally {
      if (mounted) setState(() => _busy.remove(key));
    }
  }

  Widget _spinner() => const Padding(
    padding: EdgeInsets.all(14),
    child: SizedBox.square(dimension: 20, child: CircularProgressIndicator(strokeWidth: 2.4)),
  );

  String _title(AppNotification item) {
    final i18n = I18n.instance;
    final subject = item.type.startsWith('REPORT')
        ? i18n.code('reportType', item.subject ?? '')
        : item.type == 'ACCOUNT_ROLE_CHANGED'
        ? i18n.code('role', item.subject ?? '')
        : item.subject ?? '';
    return i18n.code('notification', item.type).replaceAll('{subject}', subject);
  }

  /// « Voir l'annonce » : rouvre la fenêtre de la nouvelle fonctionnalité, même déjà fermée.
  Future<void> _openAnnouncement(BuildContext context, AppNotification item) async {
    final found = await Announcements.instance.find(item.subject);
    if (!context.mounted) return;
    if (found == null) return Toasts.info(t('announce.gone'));
    await showAnnouncement(context, found);
  }

  IconData _icon(AppNotification item) => item.type == 'FEATURE_ANNOUNCED'
      ? Icons.auto_awesome_rounded
      : item.type == 'CONTRIBUTION_TO_FIX'
      ? Icons.build_rounded
      : item.type.startsWith('TRIP')
      ? Icons.route_rounded
      : item.type.startsWith('REPORT')
      ? Icons.warning_amber_rounded
      : item.type.startsWith('ACCOUNT')
      ? Icons.shield_outlined
      : Icons.add_location_alt_rounded;

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: Listenable.merge([I18n.instance, NotificationStore.instance]),
    builder: (context, _) {
      final page = _page;
      final p = Palette.of(context);
      return Scaffold(
        appBar: AppBar(
          title: Text(t('nav.notifications')),
          actions: [
            if (NotificationStore.instance.unread > 0)
              _busy.contains('all')
                  ? _spinner()
                  : TextButton(
                      onPressed: () => _mark('/notifications/read-all', 'all'),
                      child: Text(t('notifications.readAll')),
                    ),
            const SizedBox(width: 8),
          ],
        ),
        body: page == null
            ? const Center(child: CircularProgressIndicator())
            : RefreshIndicator(
                onRefresh: () => _load(page.page),
                child: page.items.isEmpty
                    ? ListView(
                        children: [
                          const SizedBox(height: 80),
                          EmptyState(icon: Icons.notifications_none_rounded, text: t('notifications.empty')),
                        ],
                      )
                    : ListView(
                        padding: const EdgeInsets.fromLTRB(16, 12, 16, 24),
                        children: [
                          for (final item in page.items)
                            ListCard(
                              icon: _icon(item),
                              highlighted: !item.read,
                              title: _title(item),
                              subtitle: [
                                if (item.comment != null && item.comment!.isNotEmpty) item.comment!,
                                I18n.instance.dateTime(item.createdAt),
                              ].join('\n'),
                              // Adresse à corriger : un bouton mène directement à « Mes contributions ».
                              below: item.type == 'FEATURE_ANNOUNCED'
                                  ? Align(
                                      alignment: Alignment.centerLeft,
                                      child: FilledButton.icon(
                                        style: FilledButton.styleFrom(minimumSize: const Size(0, 40)),
                                        onPressed: () => _openAnnouncement(context, item),
                                        icon: const Icon(Icons.auto_awesome_rounded, size: 18),
                                        label: Text(t('announce.see')),
                                      ),
                                    )
                                  : item.type == 'CONTRIBUTION_TO_FIX'
                                  ? Align(
                                      alignment: Alignment.centerLeft,
                                      child: FilledButton.icon(
                                        style: FilledButton.styleFrom(minimumSize: const Size(0, 40)),
                                        onPressed: () => context.push('/contributions'),
                                        icon: const Icon(Icons.build_rounded, size: 18),
                                        label: Text(t('fix.correct')),
                                      ),
                                    )
                                  : null,
                              trailing: item.read
                                  ? null
                                  : _busy.contains('${item.id}') || _busy.contains('all')
                                  ? _spinner()
                                  : IconButton(
                                      tooltip: t('notifications.read'),
                                      onPressed: () => _mark('/notifications/${item.id}/read', '${item.id}'),
                                      icon: Icon(Icons.mark_email_read_outlined, color: p.primary),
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
