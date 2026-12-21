import 'dart:async';

import 'package:flutter/services.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';

import '../core/api.dart';
import '../core/geo.dart';
import '../core/i18n.dart';
import '../core/location.dart';
import '../core/models.dart';
import '../core/session.dart';
import '../planner/wakacm_map.dart';
import '../ui/icons.dart';
import '../ui/parts.dart';
import '../ui/theme.dart';
import '../ui/widgets.dart';
import 'navigation_service.dart';
import 'voice.dart';

// Écran de guidage (maquettes « Navigation GPS », « Signal GPS faible / Recalcul », « Fin de trajet »), avec les
// informations du panneau de guidage du site (`navigation/guidance-panel.html`).

class NavigationScreen extends StatefulWidget {
  const NavigationScreen({super.key, this.route});

  /// Trajet à démarrer ; null pour revenir à un guidage déjà en cours.
  final RouteInfo? route;

  @override
  State<NavigationScreen> createState() => _NavigationScreenState();
}

class _NavigationScreenState extends State<NavigationScreen> {
  final _nav = NavigationService.instance;
  final _map = GlobalKey<WakacmMapState>();

  /// La carte suit la position jusqu'à ce que la personne la déplace du doigt.
  bool _following = true;
  bool _sharing = false;

  @override
  void initState() {
    super.initState();
    final route = widget.route;
    if (route != null && (_nav.route?.id != route.id || !_nav.active)) {
      unawaited(_nav.start(route));
    }
    // Plein écran clair : la barre d'état reste lisible sur le bandeau vert.
    SystemChrome.setPreferredOrientations([DeviceOrientation.portraitUp]);
  }

  @override
  void dispose() {
    SystemChrome.setPreferredOrientations(const []);
    super.dispose();
  }

  Future<void> _confirmStop() async {
    final stop = await confirmAction(
      context,
      title: t('mobile.stopTitle'),
      text: t('mobile.stopText'),
      action: t('nav.stop'),
      icon: Icons.stop_circle_outlined,
    );
    if (!stop || !mounted) return;
    await _nav.stop();
    if (mounted) context.go('/planificateur');
  }

  void _backToPlanner() {
    _nav.close();
    context.go('/planificateur');
  }

  Future<void> _share() async {
    setState(() => _sharing = true);
    try {
      final share = await _nav.startSharing();
      if (mounted) _showShare(share);
    } catch (error) {
      Toasts.error(error);
    } finally {
      if (mounted) setState(() => _sharing = false);
    }
  }

  Future<void> _revoke() async {
    try {
      await _nav.stopSharing();
      Toasts.success(t('share.revoked'));
    } catch (error) {
      Toasts.error(error);
    }
  }

  void _showShare(TripShare share) {
    final message = t('share.message', {'destination': _nav.route!.destination.label, 'url': share.url});
    showModalBottomSheet<void>(
      context: context,
      showDragHandle: true,
      builder: (context) => Padding(
        padding: EdgeInsets.fromLTRB(20, 0, 20, 20 + MediaQuery.paddingOf(context).bottom),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(t('share.title'), style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w700)),
            const SizedBox(height: 8),
            Text(t('share.explain'), style: TextStyle(color: Palette.of(context).muted)),
            const SizedBox(height: 12),
            SelectableText(share.url, style: const TextStyle(fontWeight: FontWeight.w600)),
            const SizedBox(height: 16),
            FilledButton.icon(
              onPressed: () => launchUrl(
                Uri.parse('https://wa.me/?text=${Uri.encodeComponent(message)}'),
                mode: LaunchMode.externalApplication,
              ),
              icon: const Icon(Icons.send_rounded),
              label: Text(t('share.whatsapp')),
            ),
            const SizedBox(height: 8),
            OutlinedButton(
              style: OutlinedButton.styleFrom(minimumSize: const Size(0, 50)),
              onPressed: () {
                Clipboard.setData(ClipboardData(text: share.url));
                Toasts.success(t('share.copied'));
              },
              child: Text(t('share.copy')),
            ),
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: Listenable.merge([_nav, I18n.instance, Voice.instance]),
    builder: (context, _) {
      final route = _nav.route;
      if (route == null) {
        // Guidage terminé ailleurs (déconnexion, autre écran) : retour au planificateur.
        WidgetsBinding.instance.addPostFrameCallback((_) {
          if (mounted) context.go('/planificateur');
        });
        return const Scaffold();
      }
      return PopScope(
        canPop: false,
        onPopInvokedWithResult: (didPop, _) {
          if (didPop) return;
          if (_nav.state == NavigationState.arrived) {
            _backToPlanner();
          } else {
            unawaited(_confirmStop());
          }
        },
        child: _nav.state == NavigationState.arrived ? _arrived(context, route) : _guiding(context, route),
      );
    },
  );

  Widget _guiding(BuildContext context, RouteInfo route) {
    final palette = Palette.of(context);
    final progress = _nav.progress;
    final insets = MediaQuery.paddingOf(context);
    final user = progress == null
        ? null
        : LivePosition(progress.position.lat, progress.position.lon, 5, progress.heading);
    return Scaffold(
      body: Stack(
        children: [
          Positioned.fill(
            child: WakacmMap(
              key: _map,
              routes: [route],
              selectedId: route.id,
              destination: route.destination,
              alerts: route.alerts,
              user: user,
              guidance: true,
              follow: _following,
              padding: EdgeInsets.fromLTRB(40, insets.top + 190, 40, 260),
              onDragged: () => setState(() => _following = false),
            ),
          ),
          Positioned(left: 12, right: 12, top: insets.top + 8, child: _instruction(palette, route)),
          Positioned(
            right: 14,
            bottom: 250,
            child: Column(
              children: [
                if (!_following && user != null)
                  _RoundButton(
                    icon: Icons.navigation_rounded,
                    tooltip: t('map.recenter'),
                    highlighted: true,
                    onPressed: () => setState(() => _following = true),
                  ),
                if (_following || user == null)
                  _RoundButton(
                    icon: Icons.zoom_out_map_rounded,
                    tooltip: t('map.fit'),
                    onPressed: () {
                      setState(() => _following = false);
                      _map.currentState?.frame();
                    },
                  ),
              ],
            ),
          ),
          Positioned(left: 0, right: 0, bottom: 0, child: _panel(palette, route)),
        ],
      ),
    );
  }

  /// Bandeau vert : prochaine manœuvre, ou ce qui empêche de guider.
  Widget _instruction(Palette palette, RouteInfo route) {
    final progress = _nav.progress;
    final step = progress != null && progress.stepIndex < route.steps.length ? route.steps[progress.stepIndex] : null;
    final error = _nav.gpsError;
    final String headline;
    final String text;
    IconData icon = stepIcon(step?.kind ?? 'START');
    if (error != null) {
      headline = t('nav.instruction');
      text = I18n.instance.error(error);
      icon = Icons.location_disabled_rounded;
    } else if (_nav.rerouting) {
      headline = t('nav.instruction');
      text = t('voice.rerouting');
      icon = Icons.sync_rounded;
    } else if (step != null && progress != null) {
      headline = I18n.instance.distance(progress.toStepM);
      text = step.instruction;
    } else {
      headline = t('nav.instruction');
      text = t('nav.waiting');
      icon = Icons.gps_not_fixed_rounded;
    }
    final warn = error != null || _nav.rerouting;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Material(
          color: warn ? const Color(0xFFB86E00) : Palette.greenDark,
          elevation: 4,
          shadowColor: Colors.black38,
          borderRadius: BorderRadius.circular(20),
          child: Padding(
            padding: const EdgeInsets.fromLTRB(16, 14, 8, 14),
            child: Semantics(
              liveRegion: true,
              child: Row(
                children: [
                  Container(
                    width: 58,
                    height: 58,
                    decoration: BoxDecoration(
                      color: Colors.white.withValues(alpha: 0.16),
                      borderRadius: BorderRadius.circular(16),
                    ),
                    child: _nav.rerouting
                        ? const Padding(
                            padding: EdgeInsets.all(16),
                            child: CircularProgressIndicator(strokeWidth: 3, color: Colors.white),
                          )
                        : Icon(icon, color: Colors.white, size: 36),
                  ),
                  const SizedBox(width: 14),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          headline,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          // La distance s'affiche en grand ; un titre (« Indication de trajet ») reste discret.
                          style: TextStyle(
                            color: Colors.white,
                            fontSize: step != null && progress != null && !warn ? 26 : 15,
                            fontWeight: step != null && progress != null && !warn ? FontWeight.w800 : FontWeight.w600,
                          ),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          text,
                          maxLines: 3,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(color: Colors.white, fontSize: 16, fontWeight: FontWeight.w500),
                        ),
                      ],
                    ),
                  ),
                  Column(
                    children: [
                      if (Features.instance.enabled('VOICE_GUIDANCE'))
                        IconButton(
                          tooltip: t('nav.mute'),
                          isSelected: Voice.instance.muted,
                          color: Colors.white,
                          onPressed: Voice.instance.toggleMute,
                          icon: Icon(Voice.instance.muted ? Icons.volume_off_rounded : Icons.volume_up_rounded),
                        ),
                      const LanguageSwitch(onDark: true),
                    ],
                  ),
                ],
              ),
            ),
          ),
        ),
        if (error != null) ...[
          const SizedBox(height: 8),
          Align(
            alignment: Alignment.centerLeft,
            child: FilledButton.icon(
              style: FilledButton.styleFrom(minimumSize: const Size(0, 44)),
              onPressed: _nav.retryGps,
              icon: const Icon(Icons.my_location_rounded, size: 20),
              label: Text(t('nav.retryGps')),
            ),
          ),
        ],
        if (_nav.weakSignal && error == null) ...[
          const SizedBox(height: 8),
          _onMap(Notice(text: t('nav.weakSignal'), kind: NoticeKind.warn, icon: Icons.gps_off_rounded)),
        ],
        if (Voice.instance.unavailable && !Voice.instance.muted) ...[
          const SizedBox(height: 8),
          _actionNotice(
            t('nav.voiceUnavailable'),
            Icons.volume_off_rounded,
            t('mobile.voiceInstall'),
            Icons.record_voice_over_rounded,
            Voice.instance.openSettings,
          ),
        ],
        if (Voice.instance.quiet && !Voice.instance.muted && !Voice.instance.unavailable) ...[
          const SizedBox(height: 8),
          _actionNotice(
            t('mobile.voiceQuiet'),
            Icons.volume_mute_rounded,
            t('mobile.voiceRaise'),
            Icons.volume_up_rounded,
            Voice.instance.raiseVolume,
          ),
        ],
      ],
    );
  }

  /// Avertissement sur la voix, avec le geste qui règle le problème.
  Widget _actionNotice(String text, IconData icon, String label, IconData actionIcon, VoidCallback onPressed) =>
      _onMap(_noticeWithAction(text, icon, label, actionIcon, onPressed));

  /// Fond plein sous un avertissement posé sur la carte : le texte reste lisible quelles que soient les rues dessous.
  Widget _onMap(Widget child) => DecoratedBox(
    decoration: BoxDecoration(
      color: Palette.of(context).card,
      borderRadius: BorderRadius.circular(14),
      boxShadow: const [BoxShadow(color: Colors.black26, blurRadius: 12, offset: Offset(0, 4))],
    ),
    child: child,
  );

  Widget _noticeWithAction(String text, IconData icon, String label, IconData actionIcon, VoidCallback onPressed) =>
      Notice(
        text: text,
        kind: NoticeKind.warn,
        icon: icon,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(text, style: TextStyle(color: Palette.of(context).text, fontSize: 14.5, height: 1.35)),
            const SizedBox(height: 6),
            FilledButton.tonalIcon(onPressed: onPressed, icon: Icon(actionIcon, size: 20), label: Text(label)),
          ],
        ),
      );

  /// Panneau du bas : temps et distance restants, heure d'arrivée, destination, autres itinéraires, actions.
  Widget _panel(Palette palette, RouteInfo route) {
    final progress = _nav.progress;
    final remainingS = progress?.remainingS ?? route.durationS.round();
    final remainingM = progress?.remainingM ?? route.distanceM;
    final eta = I18n.instance.time(DateTime.now().add(Duration(seconds: remainingS)));
    return Material(
      color: palette.card,
      elevation: 8,
      shadowColor: Colors.black38,
      borderRadius: const BorderRadius.vertical(top: Radius.circular(24)),
      child: Padding(
        padding: EdgeInsets.fromLTRB(18, 16, 18, 12 + MediaQuery.paddingOf(context).bottom),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(
              children: [
                _Figure(label: t('nav.timeLeft'), value: I18n.instance.duration(remainingS), strong: true),
                _Figure(label: t('nav.distanceLeft'), value: I18n.instance.distance(remainingM)),
                _Figure(label: t('nav.eta'), value: eta),
              ],
            ),
            const SizedBox(height: 10),
            Row(
              children: [
                Icon(modeIcons[route.mode], size: 18, color: palette.primary),
                const SizedBox(width: 6),
                const Icon(Icons.location_on_rounded, size: 18, color: Palette.red),
                const SizedBox(width: 4),
                Expanded(
                  child: Text(
                    route.destination.label,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(fontWeight: FontWeight.w600),
                  ),
                ),
              ],
            ),
            if (_nav.alternatives.isNotEmpty) ...[
              const SizedBox(height: 10),
              Text(t('nav.otherRoutes'), style: TextStyle(color: palette.muted, fontSize: 13)),
              const SizedBox(height: 6),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  for (final other in _nav.alternatives)
                    ActionChip(
                      avatar: Icon(Icons.alt_route_rounded, size: 18, color: palette.primary),
                      label: Text(
                        '${I18n.instance.duration(other.durationS)} · ${I18n.instance.distance(other.distanceM)}',
                      ),
                      onPressed: () => _nav.chooseAlternative(other),
                    ),
                ],
              ),
            ],
            const SizedBox(height: 12),
            Row(
              children: [
                if (Features.instance.enabled('TRIP_SHARING') && _nav.trip != null) ...[
                  IconButton.outlined(
                    tooltip: t(_nav.share != null ? 'share.newLink' : 'share.action'),
                    style: IconButton.styleFrom(minimumSize: const Size(54, 54)),
                    onPressed: _sharing ? null : _share,
                    icon: const Icon(Icons.share_rounded),
                  ),
                  const SizedBox(width: 10),
                ],
                Expanded(
                  child: FilledButton.icon(
                    style: FilledButton.styleFrom(backgroundColor: Palette.danger, minimumSize: const Size(0, 50)),
                    onPressed: _confirmStop,
                    icon: const Icon(Icons.close_rounded, size: 20),
                    label: Text(t('nav.stop'), overflow: TextOverflow.ellipsis),
                  ),
                ),
              ],
            ),
            if (_nav.share != null)
              Row(
                children: [
                  Expanded(
                    child: Text(
                      t('share.active', {'time': I18n.instance.time(_nav.share!.expiresAt)}),
                      style: TextStyle(color: palette.muted, fontSize: 13),
                    ),
                  ),
                  TextButton(onPressed: _revoke, child: Text(t('share.revoke'))),
                ],
              ),
            const SizedBox(height: 4),
            Text(
              t('nav.screenOn'),
              textAlign: TextAlign.center,
              style: TextStyle(color: palette.muted, fontSize: 12),
            ),
          ],
        ),
      ),
    );
  }

  /// Fin de trajet : arrivée confirmée, distance parcourue, photo du lieu s'il y en a une.
  Widget _arrived(BuildContext context, RouteInfo route) {
    final palette = Palette.of(context);
    final photo = _nav.destinationPhoto;
    return Scaffold(
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.fromLTRB(24, 32, 24, 24),
          children: [
            Center(
              child: Container(
                width: 112,
                height: 112,
                decoration: BoxDecoration(color: palette.primarySoft, shape: BoxShape.circle),
                child: Icon(Icons.flag_rounded, size: 60, color: palette.primary),
              ),
            ),
            const SizedBox(height: 20),
            Text(
              t('nav.arrived'),
              textAlign: TextAlign.center,
              style: const TextStyle(fontSize: 28, fontWeight: FontWeight.w800),
            ),
            const SizedBox(height: 8),
            Text(
              shortName(route.destination.label),
              textAlign: TextAlign.center,
              style: TextStyle(fontSize: 17, color: palette.muted, fontWeight: FontWeight.w600),
            ),
            const SizedBox(height: 24),
            if (photo != null) ...[
              ClipRRect(
                borderRadius: BorderRadius.circular(18),
                child: AspectRatio(
                  aspectRatio: 4 / 3,
                  child: Image.network(
                    Api.instance.url(photo.path).toString(),
                    headers: Api.instance.imageHeaders,
                    fit: BoxFit.cover,
                    errorBuilder: (_, _, _) => ColoredBox(color: palette.primarySoft),
                  ),
                ),
              ),
              const SizedBox(height: 8),
              Text(
                photo.name,
                textAlign: TextAlign.center,
                style: const TextStyle(fontWeight: FontWeight.w600),
              ),
              const SizedBox(height: 20),
            ],
            Container(
              padding: const EdgeInsets.all(16),
              decoration: BoxDecoration(
                color: palette.card,
                borderRadius: BorderRadius.circular(18),
                border: Border.all(color: palette.border),
              ),
              child: Row(
                children: [
                  Expanded(
                    child: Text(
                      t('nav.travelled', {'distance': I18n.instance.distance(_nav.travelledM)}),
                      style: const TextStyle(fontWeight: FontWeight.w600),
                    ),
                  ),
                  Icon(modeIcons[route.mode], color: palette.primary),
                ],
              ),
            ),
            const SizedBox(height: 24),
            FilledButton.icon(
              onPressed: _backToPlanner,
              icon: const Icon(Icons.map_rounded),
              label: Text(t('nav.backToPlanner')),
            ),
            if (Features.instance.enabled('HISTORY')) ...[
              const SizedBox(height: 8),
              OutlinedButton(
                style: OutlinedButton.styleFrom(minimumSize: const Size(0, 50)),
                onPressed: () {
                  _nav.close();
                  context.go('/historique');
                },
                child: Text(t('nav.history')),
              ),
            ],
          ],
        ),
      ),
    );
  }
}

class _Figure extends StatelessWidget {
  const _Figure({required this.label, required this.value, this.strong = false});

  final String label;
  final String value;
  final bool strong;

  @override
  Widget build(BuildContext context) {
    final palette = Palette.of(context);
    return Expanded(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            value,
            style: TextStyle(
              fontSize: strong ? 24 : 19,
              fontWeight: FontWeight.w800,
              color: strong ? palette.primary : palette.text,
            ),
          ),
          Text(label, style: TextStyle(color: palette.muted, fontSize: 12.5)),
        ],
      ),
    );
  }
}

class _RoundButton extends StatelessWidget {
  const _RoundButton({required this.icon, required this.tooltip, required this.onPressed, this.highlighted = false});

  final IconData icon;
  final String tooltip;
  final VoidCallback onPressed;
  final bool highlighted;

  @override
  Widget build(BuildContext context) {
    final palette = Palette.of(context);
    return Padding(
      padding: const EdgeInsets.only(top: 8),
      child: Material(
        color: highlighted ? palette.primary : palette.card,
        elevation: 3,
        shadowColor: Colors.black26,
        shape: const CircleBorder(),
        child: IconButton(
          tooltip: tooltip,
          padding: const EdgeInsets.all(12),
          onPressed: onPressed,
          icon: Icon(icon, color: highlighted ? palette.onPrimary : palette.primary),
        ),
      ),
    );
  }
}
