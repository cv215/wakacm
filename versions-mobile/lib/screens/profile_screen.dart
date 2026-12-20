import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../core/api.dart';
import '../core/i18n.dart';
import '../core/models.dart';
import '../core/session.dart';
import '../navigation/voice.dart';
import '../ui/forms.dart' as rules;
import '../ui/parts.dart';
import '../ui/theme.dart';
import '../ui/widgets.dart';
import 'auth/change_password_screen.dart';
import 'notifications_screen.dart';

/// Profil de la maquette : identité en tête, accès aux services, paramètres. Mêmes réglages que
/// `profile/profile.page.ts` (identité, conservation, langue, thème, voix, notifications, mot de passe, appareils,
/// suppression du compte).
class ProfileScreen extends StatefulWidget {
  const ProfileScreen({super.key});

  @override
  State<ProfileScreen> createState() => _ProfileScreenState();
}

class _ProfileScreenState extends State<ProfileScreen> {
  Json? _notifications;

  /// Vrai quand l'en-tête vert a quitté l'écran : un bandeau protège alors la barre d'état.
  final ValueNotifier<bool> _scrolled = ValueNotifier(false);

  @override
  void dispose() {
    _scrolled.dispose();
    super.dispose();
  }

  @override
  void initState() {
    super.initState();
    NotificationStore.instance.refresh();
    if (Features.instance.enabled('NOTIFICATIONS')) _loadNotificationPreferences();
  }

  Future<void> _loadNotificationPreferences() async {
    try {
      final prefs = await Api.instance.get<Json>('/notifications/preferences');
      if (mounted) setState(() => _notifications = prefs);
    } catch (error) {
      Toasts.error(error);
    }
  }

  Future<void> _setNotification(String key, bool value) async {
    try {
      final prefs = await Api.instance.put<Json>('/notifications/preferences', {..._notifications!, key: value});
      if (mounted) setState(() => _notifications = prefs);
    } catch (error) {
      Toasts.error(error);
    }
  }

  Future<void> _deleteAccount() async {
    final password = await showDialog<String>(context: context, builder: (_) => const _DeleteDialog());
    if (password == null || password.isEmpty) return;
    try {
      await Api.instance.delete('/users/me', {'password': password});
      await Session.instance.clear();
      Toasts.info(t('profile.deleted'));
    } catch (error) {
      Toasts.error(error);
    }
  }

  void _open(Widget page) => Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => page));

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: Listenable.merge([
      I18n.instance,
      Features.instance,
      Session.instance,
      ThemeController.instance,
      NotificationStore.instance,
      Voice.instance,
    ]),
    builder: (context, _) {
      final user = Session.instance.user;
      if (user == null) return const SizedBox.shrink();
      final features = Features.instance;
      final unread = NotificationStore.instance.unread;
      final prefs = _notifications;
      final top = MediaQuery.paddingOf(context).top;
      return Scaffold(
        body: Stack(
          children: [
            NotificationListener<ScrollNotification>(
              onNotification: (n) {
                if (n.depth == 0) _scrolled.value = n.metrics.pixels > 150;
                return false;
              },
              child: ListView(
                padding: EdgeInsets.zero,
                children: [
                  _Header(user: user),
                  Padding(
                    padding: const EdgeInsets.fromLTRB(16, 16, 16, 32),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        _Group(
                          children: [
                            if (features.enabled('HISTORY'))
                              _Entry(
                                icon: Icons.history_rounded,
                                label: t('nav.history'),
                                onTap: () => context.push('/historique'),
                              ),
                            if (features.enabled('NOTIFICATIONS'))
                              _Entry(
                                icon: Icons.notifications_outlined,
                                label: t('nav.notifications'),
                                badge: unread,
                                onTap: () => context.push('/notifications'),
                              ),
                            if (features.enabled('REPORTS'))
                              _Entry(
                                icon: Icons.campaign_outlined,
                                label: t('nav.reports'),
                                onTap: () => context.push('/signalements'),
                              ),
                            if (features.enabled('CONTRIBUTIONS'))
                              _Entry(
                                icon: Icons.add_location_alt_outlined,
                                label: t('nav.contributions'),
                                onTap: () => context.push('/contributions'),
                              ),
                            if (features.enabled('OFFLINE_MAPS'))
                              _Entry(
                                icon: Icons.download_for_offline_outlined,
                                label: t('nav.offline'),
                                onTap: () => context.push('/hors-connexion'),
                              ),
                          ],
                        ),
                        SectionTitle(t('profile.settings')),
                        _Group(
                          children: [
                            _Entry(
                              icon: Icons.person_outline_rounded,
                              label: t('profile.identity'),
                              onTap: () => _open(const _IdentityPage()),
                            ),
                            _Entry(
                              icon: Icons.translate_rounded,
                              label: t('common.language'),
                              trailing: SegmentedButton<String>(
                                showSelectedIcon: false,
                                style: const ButtonStyle(visualDensity: VisualDensity.compact),
                                segments: const [
                                  ButtonSegment(value: 'fr', label: Text('FR')),
                                  ButtonSegment(value: 'en', label: Text('EN')),
                                ],
                                selected: {I18n.instance.lang},
                                onSelectionChanged: (value) => Preferences.setLanguage(value.first),
                              ),
                            ),
                            _Entry(
                              icon: Icons.dark_mode_outlined,
                              label: t('common.darkMode'),
                              trailing: Switch(
                                value: ThemeController.instance.dark,
                                onChanged: (_) => Preferences.toggleTheme(),
                              ),
                            ),
                            if (features.enabled('VOICE_GUIDANCE'))
                              _Entry(
                                icon: Icons.record_voice_over_outlined,
                                label: t('profile.voice'),
                                detail: t('profile.voiceHint'),
                                trailing: TextButton(
                                  onPressed: () => Voice.instance.speak(t('profile.voiceSample'), urgent: true),
                                  child: Text(t('profile.voiceTest')),
                                ),
                              ),
                            _Entry(
                              icon: Icons.lock_outline_rounded,
                              label: t('auth.changePassword'),
                              onTap: () => _open(const _PasswordPage()),
                            ),
                            _Entry(
                              icon: Icons.devices_rounded,
                              label: t('profile.sessions'),
                              onTap: () => _open(const _SessionsPage()),
                            ),
                          ],
                        ),
                        if (Voice.instance.unavailable) ...[
                          const SizedBox(height: 10),
                          Notice(text: t('nav.voiceUnavailable'), kind: NoticeKind.warn),
                        ],
                        if (prefs != null) ...[
                          SectionTitle(t('nav.notifications')),
                          _Group(
                            children: [
                              for (final (key, label) in [
                                ('reports', 'profile.notifyReports'),
                                ('contributions', 'profile.notifyContributions'),
                                ('trips', 'profile.notifyTrips'),
                              ])
                                SwitchListTile(
                                  value: prefs[key] == true,
                                  title: Text(t(label)),
                                  onChanged: (value) => _setNotification(key, value),
                                ),
                            ],
                          ),
                        ],
                        const SizedBox(height: 22),
                        OutlinedButton.icon(
                          onPressed: Session.instance.logout,
                          icon: const Icon(Icons.logout_rounded),
                          label: Text(t('auth.logout')),
                        ),
                        if (user.role != 'SUPER_ADMIN') ...[
                          const SizedBox(height: 10),
                          TextButton.icon(
                            style: TextButton.styleFrom(foregroundColor: Palette.danger),
                            onPressed: _deleteAccount,
                            icon: const Icon(Icons.delete_forever_outlined),
                            label: Text(t('profile.delete')),
                          ),
                        ],
                      ],
                    ),
                  ),
                ],
              ),
            ),
            Positioned(
              top: 0,
              left: 0,
              right: 0,
              height: top,
              child: ValueListenableBuilder<bool>(
                valueListenable: _scrolled,
                builder: (context, scrolled, _) => IgnorePointer(
                  child: AnimatedOpacity(
                    opacity: scrolled ? 1 : 0,
                    duration: const Duration(milliseconds: 180),
                    child: ColoredBox(color: Theme.of(context).scaffoldBackgroundColor),
                  ),
                ),
              ),
            ),
          ],
        ),
      );
    },
  );
}

class _Header extends StatelessWidget {
  const _Header({required this.user});

  final Profile user;

  @override
  Widget build(BuildContext context) {
    final initials = [user.firstName, user.lastName].where((s) => s.isNotEmpty).map((s) => s[0].toUpperCase()).join();
    return Container(
      decoration: const BoxDecoration(
        gradient: LinearGradient(
          colors: [Palette.green, Palette.greenDark],
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
        ),
        borderRadius: BorderRadius.vertical(bottom: Radius.circular(28)),
      ),
      padding: EdgeInsets.fromLTRB(20, MediaQuery.paddingOf(context).top + 20, 20, 26),
      child: Row(
        children: [
          CircleAvatar(
            radius: 34,
            backgroundColor: Colors.white,
            child: Text(
              initials,
              style: const TextStyle(fontSize: 24, fontWeight: FontWeight.w800, color: Palette.greenDark),
            ),
          ),
          const SizedBox(width: 16),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  '${user.firstName} ${user.lastName}',
                  style: const TextStyle(color: Colors.white, fontSize: 20, fontWeight: FontWeight.w800),
                ),
                const SizedBox(height: 4),
                Text(user.email, style: const TextStyle(color: Colors.white70)),
                if (user.phone != null && user.phone!.isNotEmpty)
                  Text(user.phone!, style: const TextStyle(color: Colors.white70)),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

/// Groupe d'entrées dans une carte blanche.
class _Group extends StatelessWidget {
  const _Group({required this.children});

  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    if (children.isEmpty) return const SizedBox.shrink();
    final p = Palette.of(context);
    return Material(
      color: p.card,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(18),
        side: BorderSide(color: p.border),
      ),
      clipBehavior: Clip.antiAlias,
      child: Column(
        children: [
          for (var i = 0; i < children.length; i++) ...[
            if (i > 0) Divider(height: 1, indent: 64, color: p.border),
            children[i],
          ],
        ],
      ),
    );
  }
}

class _Entry extends StatelessWidget {
  const _Entry({required this.icon, required this.label, this.detail, this.onTap, this.trailing, this.badge = 0});

  final IconData icon;
  final String label;
  final String? detail;
  final VoidCallback? onTap;
  final Widget? trailing;
  final int badge;

  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context);
    return ListTile(
      onTap: onTap,
      contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 2),
      leading: IconTile(icon, size: 38),
      title: Text(label, style: const TextStyle(fontWeight: FontWeight.w600)),
      subtitle: detail == null ? null : Text(detail!, style: TextStyle(color: p.muted, fontSize: 12.5)),
      trailing:
          trailing ??
          Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              if (badge > 0) Badge(label: Text('$badge'), backgroundColor: Palette.red),
              const SizedBox(width: 6),
              Icon(Icons.chevron_right_rounded, color: p.muted),
            ],
          ),
    );
  }
}

class _DeleteDialog extends StatefulWidget {
  const _DeleteDialog();

  @override
  State<_DeleteDialog> createState() => _DeleteDialogState();
}

class _DeleteDialogState extends State<_DeleteDialog> {
  final _password = TextEditingController();

  @override
  void dispose() {
    _password.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AlertDialog(
    title: Text(t('profile.deleteTitle')),
    content: Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(t('profile.deleteText')),
        const SizedBox(height: 10),
        Text(t('profile.deleteConfirm')),
        const SizedBox(height: 14),
        TextField(
          controller: _password,
          obscureText: true,
          autofillHints: const [AutofillHints.password],
          decoration: InputDecoration(labelText: t('auth.password')),
          onChanged: (_) => setState(() {}),
        ),
      ],
    ),
    actions: [
      TextButton(onPressed: () => Navigator.pop(context), child: Text(t('common.cancel'))),
      FilledButton(
        style: FilledButton.styleFrom(
          minimumSize: const Size(0, 44),
          backgroundColor: Palette.danger,
          foregroundColor: Colors.white,
        ),
        onPressed: _password.text.isEmpty ? null : () => Navigator.pop(context, _password.text),
        child: Text(t('profile.delete')),
      ),
    ],
  );
}

/// Informations personnelles et durée de conservation de l'historique.
class _IdentityPage extends StatefulWidget {
  const _IdentityPage();

  @override
  State<_IdentityPage> createState() => _IdentityPageState();
}

class _IdentityPageState extends State<_IdentityPage> {
  static const _retentions = <int?>[null, 30, 90, 180, 365];
  final _form = GlobalKey<FormState>();
  final Profile _user = Session.instance.user!;
  late final _firstName = TextEditingController(text: _user.firstName);
  late final _lastName = TextEditingController(text: _user.lastName);
  late final _phone = TextEditingController(text: _user.phone ?? '');
  late int? _retention = _user.historyRetentionDays;
  bool _busy = false;

  @override
  void dispose() {
    for (final controller in [_firstName, _lastName, _phone]) {
      controller.dispose();
    }
    super.dispose();
  }

  Future<void> _save() async {
    if (!_form.currentState!.validate()) return;
    setState(() => _busy = true);
    try {
      final phone = _phone.text.trim();
      await Preferences.save({
        'firstName': _firstName.text.trim(),
        'lastName': _lastName.text.trim(),
        'phone': phone.isEmpty ? null : rules.normalizePhone(phone),
        'historyRetentionDays': _retention,
      });
      Toasts.success(t('common.saved'));
      if (mounted) Navigator.pop(context);
    } catch (error) {
      Toasts.error(error);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: Text(t('profile.identity'))),
    body: Form(
      key: _form,
      child: ListView(
        padding: const EdgeInsets.all(20),
        children: [
          Field(
            label: t('auth.firstName'),
            child: TextFormField(
              controller: _firstName,
              textCapitalization: TextCapitalization.words,
              validator: (v) => rules.requiredMax(v, 80),
            ),
          ),
          Field(
            label: t('auth.lastName'),
            child: TextFormField(
              controller: _lastName,
              textCapitalization: TextCapitalization.words,
              validator: (v) => rules.requiredMax(v, 80),
            ),
          ),
          Field(
            label: t('auth.phone'),
            child: TextFormField(
              controller: _phone,
              keyboardType: TextInputType.phone,
              validator: (v) => (v ?? '').trim().isEmpty ? null : rules.phone(v!.trim()),
            ),
          ),
          Field(
            label: t('auth.email'),
            child: TextFormField(initialValue: _user.email, enabled: false),
          ),
          if (Features.instance.enabled('HISTORY'))
            Field(
              label: t('profile.retention'),
              child: DropdownButtonFormField<int?>(
                initialValue: _retention,
                items: [
                  for (final days in _retentions)
                    DropdownMenuItem(
                      value: days,
                      child: Text(days == null ? t('profile.forever') : t('profile.days', {'n': days})),
                    ),
                ],
                onChanged: (value) => setState(() => _retention = value),
                decoration: InputDecoration(helperText: t('profile.retentionHint')),
              ),
            ),
          const SizedBox(height: 8),
          BusyButton(label: t('common.save'), busy: _busy, onPressed: _save),
        ],
      ),
    ),
  );
}

class _PasswordPage extends StatelessWidget {
  const _PasswordPage();

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: Text(t('auth.changePassword'))),
    body: ListView(
      padding: const EdgeInsets.all(20),
      children: [ChangePasswordForm(onDone: () => Navigator.pop(context))],
    ),
  );
}

/// Appareils connectés au compte, comme la liste des sessions du site.
class _SessionsPage extends StatefulWidget {
  const _SessionsPage();

  @override
  State<_SessionsPage> createState() => _SessionsPageState();
}

class _SessionsPageState extends State<_SessionsPage> {
  List<SessionInfo>? _sessions;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final list = await Api.instance.get<List<dynamic>>('/users/me/sessions');
      if (mounted) setState(() => _sessions = list.cast<Json>().map(SessionInfo.fromJson).toList());
    } catch (error) {
      Toasts.error(error);
    }
  }

  Future<void> _revoke(SessionInfo session) async {
    try {
      await Api.instance.delete('/users/me/sessions/${session.id}');
      await _load();
    } catch (error) {
      Toasts.error(error);
    }
  }

  String _device(SessionInfo session) {
    final agent = session.userAgent ?? '';
    if (agent.startsWith('WAKACM')) return 'WAKACM Android';
    final system = RegExp(r'Android|iPhone|iPad|Windows|Mac OS|Linux').firstMatch(agent)?[0] ?? '';
    final browser = (RegExp(r'Edg|Firefox|Chrome|Safari').firstMatch(agent)?[0] ?? '').replaceAll('Edg', 'Edge');
    final name = [browser, system.replaceAll('Mac OS', 'macOS')].where((s) => s.isNotEmpty).join(' · ');
    return name.isEmpty ? t('profile.unknownDevice') : name;
  }

  @override
  Widget build(BuildContext context) {
    final sessions = _sessions;
    return Scaffold(
      appBar: AppBar(title: Text(t('profile.sessions'))),
      body: sessions == null
          ? const Center(child: CircularProgressIndicator())
          : ListView(
              padding: const EdgeInsets.all(16),
              children: [
                for (final session in sessions)
                  ListCard(
                    icon: _device(session).contains('Android') || _device(session).contains('iPhone')
                        ? Icons.smartphone_rounded
                        : Icons.computer_rounded,
                    title: _device(session),
                    subtitle: t('profile.lastUsed', {'date': I18n.instance.dateTime(session.lastUsedAt)}),
                    trailing: session.current
                        ? Padding(
                            padding: const EdgeInsets.only(right: 6),
                            child: Pill(t('profile.thisDevice'), color: Palette.green),
                          )
                        : TextButton(onPressed: () => _revoke(session), child: Text(t('profile.revoke'))),
                  ),
              ],
            ),
    );
  }
}
