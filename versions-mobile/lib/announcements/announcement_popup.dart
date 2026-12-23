import 'package:material_ui/material_ui.dart';
import 'package:video_player/video_player.dart';

import '../core/api.dart';
import '../core/i18n.dart';
import '../ui/popup.dart';
import '../ui/theme.dart';
import 'announcements.dart';

/// Montre les annonces en attente l'une après l'autre ; chacune est marquée vue à sa fermeture.
Future<void> showPendingAnnouncements(BuildContext context, {bool force = false}) async {
  final service = Announcements.instance;
  final list = await service.pending(force: force);
  for (final a in list) {
    if (!context.mounted) return;
    await showAnnouncement(context, a);
    await service.seen(a);
  }
}

/// Fenêtre « Nouveau » : avantage, mode d'emploi et vidéo que la personne lance si elle le souhaite.
Future<void> showAnnouncement(BuildContext context, Announcement a) async {
  final service = Announcements.instance;
  service.showing = true;
  try {
    await showPopup<void>(context, builder: (_) => AnnouncementCard(announcement: a));
  } finally {
    service.showing = false;
  }
}

class AnnouncementCard extends StatefulWidget {
  const AnnouncementCard({super.key, required this.announcement});

  final Announcement announcement;

  @override
  State<AnnouncementCard> createState() => _AnnouncementCardState();
}

class _AnnouncementCardState extends State<AnnouncementCard> {
  VideoPlayerController? _video;
  bool _videoFailed = false;
  bool _loading = false;

  /// La vidéo n'est téléchargée que si la personne choisit de la regarder.
  Future<void> _watch() async {
    setState(() => _loading = true);
    final controller = VideoPlayerController.networkUrl(
      Announcements.instance.videoUrl(widget.announcement),
      httpHeaders: Api.instance.imageHeaders,
    );
    try {
      await controller.initialize();
      if (!mounted) {
        await controller.dispose();
        return;
      }
      setState(() => _video = controller);
      await controller.play();
    } catch (_) {
      await controller.dispose();
      if (mounted) setState(() => _videoFailed = true);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  void dispose() {
    _video?.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final a = widget.announcement;
    final lang = I18n.instance.lang;
    final p = Palette.of(context);
    final video = _video;
    Widget heading(String text) => Padding(
      padding: const EdgeInsets.only(top: 10, bottom: 4),
      child: Text(text, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 15.5)),
    );
    return PopupCard(
      icon: Icons.auto_awesome_rounded,
      pulse: true,
      title: a.title(lang),
      content: [
        Center(
          child: Container(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 5),
            decoration: BoxDecoration(color: p.primarySoft, borderRadius: BorderRadius.circular(99)),
            child: Text(
              '${t('announce.new')} · ${I18n.instance.code('feature', a.code)}',
              style: TextStyle(color: p.primary, fontWeight: FontWeight.w700, fontSize: 13),
            ),
          ),
        ),
        const SizedBox(height: 12),
        if (a.hasVideo)
          if (video != null)
            ClipRRect(
              borderRadius: BorderRadius.circular(16),
              child: AspectRatio(
                aspectRatio: video.value.aspectRatio == 0 ? 16 / 9 : video.value.aspectRatio,
                child: Stack(
                  alignment: Alignment.bottomCenter,
                  children: [
                    VideoPlayer(video),
                    _Controls(controller: video),
                  ],
                ),
              ),
            )
          else if (_videoFailed)
            Text(t('announce.videoUnavailable'), style: TextStyle(color: p.muted))
          else
            OutlinedButton.icon(
              style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(50)),
              onPressed: _loading ? null : _watch,
              icon: _loading
                  ? const SizedBox.square(dimension: 18, child: CircularProgressIndicator(strokeWidth: 2))
                  : const Icon(Icons.play_circle_outline_rounded),
              label: Text(t('announce.watch')),
            ),
        heading(t('announce.benefit')),
        Text(a.benefit(lang), style: const TextStyle(height: 1.4)),
        heading(t('announce.howTo')),
        Text(a.howTo(lang), style: const TextStyle(height: 1.45)),
        const SizedBox(height: 18),
      ],
      action: t('announce.understood'),
      onAction: () => Navigator.of(context).pop(),
    );
  }
}

/// Lecture / pause et barre d'avancement par-dessus la vidéo.
class _Controls extends StatelessWidget {
  const _Controls({required this.controller});

  final VideoPlayerController controller;

  @override
  Widget build(BuildContext context) => ValueListenableBuilder(
    valueListenable: controller,
    builder: (context, value, _) => Container(
      color: Colors.black.withValues(alpha: .35),
      child: Row(
        children: [
          IconButton(
            color: Colors.white,
            tooltip: t(value.isPlaying ? 'mobile.video.pause' : 'mobile.video.play'),
            onPressed: () => value.isPlaying ? controller.pause() : controller.play(),
            icon: Icon(value.isPlaying ? Icons.pause_rounded : Icons.play_arrow_rounded),
          ),
          Expanded(
            child: VideoProgressIndicator(
              controller,
              allowScrubbing: true,
              colors: const VideoProgressColors(playedColor: Palette.green),
            ),
          ),
          const SizedBox(width: 12),
        ],
      ),
    ),
  );
}
