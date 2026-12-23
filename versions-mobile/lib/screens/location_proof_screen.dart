import 'dart:io';

import 'package:flutter/services.dart';
import 'package:image_picker/image_picker.dart';
import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';

import '../core/api.dart';
import '../core/i18n.dart';
import '../core/location.dart';
import '../core/models.dart';
import '../ui/parts.dart';
import '../ui/theme.dart';
import '../ui/widgets.dart';
import 'on_site_position.dart';

// Preuve de position, comme `proof/location-proof.page.ts` : position GPS du moment et photo prise à l'instant avec
// l'appareil photo (jamais la galerie), réunies dans un lien à envoyer à KIFAA pour que ses administrateurs certifient
// que la personne est bien à cet endroit.

/// Au-delà, la photo ou la position ne disent plus où se trouve la personne « maintenant ».
const proofFreshness = Duration(minutes: 3);

/// Photo ou position trop ancienne pour prouver où l'on est maintenant.
bool proofStale(DateTime? photoAt, DateTime? positionAt, DateTime now) =>
    (photoAt != null && now.difference(photoAt) > proofFreshness) ||
    (positionAt != null && now.difference(positionAt) > proofFreshness);

/// Message prêt à envoyer avec le lien (WhatsApp, SMS, e-mail, messagerie KIFAA).
String proofMessage(String text, String url) => '$text\n$url';

class ProofLink {
  const ProofLink(this.url, this.expiresAt);

  factory ProofLink.fromJson(Json json) =>
      ProofLink(json['url'] as String, DateTime.parse(json['expiresAt'] as String));

  final String url;
  final DateTime expiresAt;
}

class MyProof {
  const MyProof({
    required this.id,
    required this.lat,
    required this.lon,
    required this.accuracyM,
    required this.address,
    required this.takenAt,
    required this.active,
    required this.views,
  });

  factory MyProof.fromJson(Json json) => MyProof(
    id: (json['id'] as num).toInt(),
    lat: (json['lat'] as num).toDouble(),
    lon: (json['lon'] as num).toDouble(),
    accuracyM: (json['accuracyM'] as num).toDouble(),
    address: json['address'] as String?,
    takenAt: DateTime.parse(json['takenAt'] as String),
    active: json['active'] as bool? ?? false,
    views: (json['views'] as num?)?.toInt() ?? 0,
  );

  final int id;
  final double lat;
  final double lon;
  final double accuracyM;
  final String? address;
  final DateTime takenAt;
  final bool active;
  final int views;

  String get label => address ?? '${lat.toStringAsFixed(5)}, ${lon.toStringAsFixed(5)}';
}

class LocationProofScreen extends StatefulWidget {
  const LocationProofScreen({super.key});

  @override
  State<LocationProofScreen> createState() => _LocationProofScreenState();
}

class _LocationProofScreenState extends State<LocationProofScreen> {
  LivePosition? _position;
  DateTime? _positionAt;
  File? _photo;
  DateTime? _photoAt;
  bool _consent = false;
  bool _busy = false;
  ProofLink? _created;
  List<MyProof> _mine = const [];

  bool get _stale => proofStale(_photoAt, _positionAt, DateTime.now());
  bool get _mocked => _position?.mocked ?? false;
  bool get _ready => _position != null && _photo != null && _consent && !_stale && !_mocked;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final list = await Api.instance.get<List<dynamic>>('/location-proofs');
      if (mounted) setState(() => _mine = list.cast<Json>().map(MyProof.fromJson).toList());
    } catch (_) {
      // Liste indisponible hors connexion : la création reste possible dès le retour du réseau.
    }
  }

  /// Appareil photo uniquement : aucune image de la galerie ne peut servir de preuve.
  Future<void> _takePhoto() async {
    try {
      final picked = await ImagePicker().pickImage(
        source: ImageSource.camera,
        maxWidth: 1600,
        maxHeight: 1600,
        imageQuality: 85,
        preferredCameraDevice: CameraDevice.rear,
      );
      if (picked == null || !mounted) return;
      final file = File(picked.path);
      if (!await file.exists() || await file.length() == 0) {
        Toasts.problem(t('mobile.photoFailed'));
        return;
      }
      setState(() {
        _photo = file;
        _photoAt = DateTime.now();
      });
    } on PlatformException catch (error) {
      final denied = error.code.contains('access_denied') || error.code.contains('permission');
      Toasts.problem(t(denied ? 'mobile.cameraDenied' : 'mobile.photoFailed'));
    }
  }

  Future<void> _send() async {
    final position = _position;
    final photo = _photo;
    setState(() {}); // Réévalue la fraîcheur au moment de l'envoi.
    if (position == null || photo == null || !_ready) return;
    setState(() => _busy = true);
    try {
      final json = await Api.instance.form<Json>(
        '/location-proofs',
        photo,
        field: 'photo',
        fields: {
          'lat': '${position.lat}',
          'lon': '${position.lon}',
          'accuracyM': '${position.accuracy}',
          if (position.mocked != null) 'mocked': '${position.mocked}',
          'lang': I18n.instance.lang,
        },
      );
      if (!mounted) return;
      setState(() {
        _created = ProofLink.fromJson(json);
        _photo = null;
        _photoAt = null;
        _position = null;
        _positionAt = null;
        _consent = false;
      });
      _load();
    } catch (error) {
      Toasts.error(error);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _copy(String url) async {
    await Clipboard.setData(ClipboardData(text: url));
    Toasts.success(t('proof.copied'));
  }

  Future<void> _open(Uri uri) async {
    final opened = await launchUrl(uri, mode: LaunchMode.externalApplication).catchError((_) => false);
    if (!opened) Toasts.problem(t('mobile.proof.openFailed'));
  }

  Future<void> _revoke(MyProof proof) async {
    final ok = await confirmAction(
      context,
      title: t('proof.revoke'),
      text: t('proof.revokeConfirm'),
      action: t('proof.revoke'),
    );
    if (!ok) return;
    try {
      await Api.instance.delete('/location-proofs/${proof.id}');
      Toasts.success(t('proof.revoked'));
      _load();
    } catch (error) {
      Toasts.error(error);
    }
  }

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: I18n.instance,
    builder: (context, _) {
      final p = Palette.of(context);
      final created = _created;
      return Scaffold(
        appBar: AppBar(title: Text(t('proof.title'))),
        body: ListView(
          padding: const EdgeInsets.fromLTRB(16, 8, 16, 32),
          children: [
            PageIntro(t('proof.text')),
            if (created != null) _done(created, p) else ..._steps(p),
            if (_mine.isNotEmpty) ...[
              const SizedBox(height: 18),
              SectionTitle(t('proof.mine')),
              for (final proof in _mine) _mineTile(proof, p),
            ],
          ],
        ),
      );
    },
  );

  List<Widget> _steps(Palette p) => [
    _Card(
      color: p.primarySoft,
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(Icons.lock_outline_rounded, color: p.primary, size: 20),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                for (final key in ['proof.privacy.what', 'proof.privacy.camera', 'proof.privacy.expiry'])
                  Padding(
                    padding: const EdgeInsets.only(bottom: 5),
                    child: Text('•  ${t(key)}', style: const TextStyle(fontSize: 13.5, height: 1.35)),
                  ),
              ],
            ),
          ),
        ],
      ),
    ),
    _Card(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          _StepTitle(1, t('proof.step.position')),
          OnSitePosition(
            position: _position,
            titleKey: 'proof.positionTitle',
            textKey: 'proof.positionText',
            onChanged: (position) => setState(() {
              _position = position;
              _positionAt = position == null ? null : DateTime.now();
            }),
          ),
          if (_mocked) Notice(text: t('mobile.proof.mocked'), kind: NoticeKind.error),
        ],
      ),
    ),
    _Card(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          _StepTitle(2, t('proof.step.photo')),
          if (_photo case final photo?) ...[
            ClipRRect(
              borderRadius: BorderRadius.circular(14),
              child: AspectRatio(
                aspectRatio: 4 / 3,
                child: Image.file(photo, fit: BoxFit.cover),
              ),
            ),
            const SizedBox(height: 6),
            Text(t('proof.takenAt', {'time': I18n.instance.time(_photoAt!)}), style: TextStyle(color: p.muted)),
            const SizedBox(height: 10),
            OutlinedButton.icon(
              onPressed: _takePhoto,
              icon: const Icon(Icons.photo_camera_rounded),
              label: Text(t('proof.retake')),
            ),
          ] else ...[
            Text(t('proof.cameraIdle'), style: TextStyle(color: p.muted, height: 1.35)),
            const SizedBox(height: 4),
            Text(t('mobile.proof.cameraOnly'), style: TextStyle(color: p.muted, fontSize: 12.5)),
            const SizedBox(height: 12),
            FilledButton.icon(
              onPressed: _takePhoto,
              icon: const Icon(Icons.photo_camera_rounded),
              label: Text(t('proof.shoot')),
            ),
          ],
        ],
      ),
    ),
    _Card(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          _StepTitle(3, t('proof.step.send')),
          // Material transparent : la carte colorée ne masque pas l'effet d'appui de la case.
          Material(
            type: MaterialType.transparency,
            child: CheckboxListTile(
              contentPadding: EdgeInsets.zero,
              controlAffinity: ListTileControlAffinity.leading,
              value: _consent,
              onChanged: (value) => setState(() => _consent = value ?? false),
              title: Text(t('proof.consent'), style: const TextStyle(fontSize: 14)),
            ),
          ),
          if (_stale) Notice(text: t('proof.stale'), kind: NoticeKind.error),
          const SizedBox(height: 8),
          BusyButton(
            label: t('proof.send'),
            icon: Icons.verified_user_rounded,
            busy: _busy,
            onPressed: _ready ? _send : null,
          ),
          if (_position == null || _photo == null)
            Padding(
              padding: const EdgeInsets.only(top: 8),
              child: Text(t('proof.missing'), style: TextStyle(color: p.muted, fontSize: 12.5)),
            ),
        ],
      ),
    ),
  ];

  Widget _done(ProofLink link, Palette p) {
    final message = proofMessage(t('proof.message'), link.url);
    return _Card(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              CircleAvatar(
                backgroundColor: p.primarySoft,
                child: Icon(Icons.verified_user_rounded, color: p.primary),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(t('proof.ready'), style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800)),
                    Text(
                      t('proof.readyText', {'time': I18n.instance.dateTime(link.expiresAt)}),
                      style: TextStyle(color: p.muted, fontSize: 13),
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 14),
          Container(
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              border: Border.all(color: p.border),
              borderRadius: BorderRadius.circular(10),
              color: p.background,
            ),
            child: SelectableText(link.url, style: const TextStyle(fontFamily: 'monospace', fontSize: 12.5)),
          ),
          const SizedBox(height: 12),
          FilledButton.icon(
            onPressed: () => _copy(link.url),
            icon: const Icon(Icons.copy_rounded),
            label: Text(t('proof.copy')),
          ),
          const SizedBox(height: 8),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              OutlinedButton.icon(
                onPressed: () => _open(Uri.parse('https://wa.me/?text=${Uri.encodeComponent(message)}')),
                icon: const Icon(Icons.send_rounded),
                label: const Text('WhatsApp'),
              ),
              OutlinedButton.icon(
                onPressed: () => _open(Uri(scheme: 'sms', queryParameters: {'body': message})),
                icon: const Icon(Icons.sms_outlined),
                label: Text(t('mobile.proof.sms')),
              ),
              OutlinedButton.icon(
                onPressed: () => _open(
                  Uri(
                    scheme: 'mailto',
                    query: 'subject=${Uri.encodeComponent(t('proof.title'))}&body=${Uri.encodeComponent(message)}',
                  ),
                ),
                icon: const Icon(Icons.mail_outline_rounded),
                label: Text(t('mobile.proof.email')),
              ),
              OutlinedButton.icon(
                onPressed: () => _open(Uri.parse(link.url)),
                icon: const Icon(Icons.visibility_outlined),
                label: Text(t('proof.preview')),
              ),
            ],
          ),
          const SizedBox(height: 10),
          Text(t('proof.kifaaHow'), style: TextStyle(color: p.muted, fontSize: 12.5, height: 1.35)),
          const SizedBox(height: 10),
          TextButton.icon(
            onPressed: () => setState(() => _created = null),
            icon: const Icon(Icons.refresh_rounded),
            label: Text(t('proof.again')),
          ),
        ],
      ),
    );
  }

  Widget _mineTile(MyProof proof, Palette p) => _Card(
    child: Row(
      children: [
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(proof.label, style: const TextStyle(fontWeight: FontWeight.w700)),
              const SizedBox(height: 3),
              Text(
                '${I18n.instance.dateTime(proof.takenAt)} · ± ${I18n.instance.distance(proof.accuracyM)}',
                style: TextStyle(color: p.muted, fontSize: 12.5),
              ),
              const SizedBox(height: 6),
              Wrap(
                spacing: 8,
                crossAxisAlignment: WrapCrossAlignment.center,
                children: [
                  Pill(t(proof.active ? 'proof.active' : 'proof.closed'), color: proof.active ? Palette.green : null),
                  Text(
                    t(proof.views > 0 ? 'proof.views' : 'proof.noViews', {'count': '${proof.views}'}),
                    style: const TextStyle(fontSize: 12.5),
                  ),
                ],
              ),
            ],
          ),
        ),
        if (proof.active)
          IconButton(
            tooltip: t('proof.revoke'),
            onPressed: () => _revoke(proof),
            icon: const Icon(Icons.delete_outline_rounded, color: Palette.danger),
          ),
      ],
    ),
  );
}

class _Card extends StatelessWidget {
  const _Card({required this.child, this.color});

  final Widget child;
  final Color? color;

  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context);
    return Container(
      margin: const EdgeInsets.only(bottom: 12),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: color ?? p.card,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: color == null ? p.border : Colors.transparent),
      ),
      child: child,
    );
  }
}

class _StepTitle extends StatelessWidget {
  const _StepTitle(this.number, this.text);

  final int number;
  final String text;

  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context);
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: Row(
        children: [
          CircleAvatar(
            radius: 13,
            backgroundColor: p.primary,
            child: Text(
              '$number',
              style: TextStyle(color: p.onPrimary, fontWeight: FontWeight.w800, fontSize: 13),
            ),
          ),
          const SizedBox(width: 10),
          Expanded(
            child: Text(text, style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800)),
          ),
        ],
      ),
    );
  }
}
