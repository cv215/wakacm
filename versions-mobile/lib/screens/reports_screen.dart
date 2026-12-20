import 'dart:io';

import 'package:material_ui/material_ui.dart';

import '../core/api.dart';
import '../core/i18n.dart';
import '../core/models.dart';
import '../ui/icons.dart';
import '../ui/parts.dart';
import '../ui/pickers.dart';
import '../ui/theme.dart';
import '../ui/widgets.dart';

const _maxPhotos = 3;

/// Signalements, comme `reports/reports.page.ts` : un onglet pour signaler, un onglet pour suivre ses envois.
class ReportsScreen extends StatefulWidget {
  const ReportsScreen({super.key});

  @override
  State<ReportsScreen> createState() => _ReportsScreenState();
}

class _ReportsScreenState extends State<ReportsScreen> {
  String? _type;
  LatLon? _point;
  final _description = TextEditingController();
  final List<File> _photos = [];
  bool _busy = false;
  PageOf<Report>? _page;

  @override
  void initState() {
    super.initState();
    _load(0);
  }

  @override
  void dispose() {
    _description.dispose();
    super.dispose();
  }

  Future<void> _load(int page) async {
    try {
      final json = await Api.instance.get<Json>('/reports', {'page': page, 'size': 10});
      if (mounted) setState(() => _page = PageOf.fromJson(json, Report.fromJson));
    } catch (error) {
      Toasts.error(error);
    }
  }

  Future<void> _addPhoto() async {
    final file = await pickPhoto(context);
    if (file != null && mounted) setState(() => _photos.add(file));
  }

  Future<void> _send(TabController tabs) async {
    FocusScope.of(context).unfocus();
    setState(() => _busy = true);
    try {
      final description = _description.text.trim();
      final report = Report.fromJson(
        await Api.instance.post<Json>('/reports', {
          'type': _type,
          'description': description.isEmpty ? null : description,
          ..._point!.toJson(),
        }),
      );
      // Le signalement est déjà enregistré : une photo refusée ne doit pas le faire renvoyer.
      for (final photo in _photos) {
        try {
          await Api.instance.upload<void>('/reports/${report.id}/photos', photo);
        } catch (error) {
          Toasts.error(error);
        }
      }
      Toasts.success(t('reports.sent'));
      setState(() {
        _type = null;
        _point = null;
        _description.clear();
        _photos.clear();
      });
      await _load(0);
      tabs.animateTo(1);
    } catch (error) {
      Toasts.error(error);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: I18n.instance,
    builder: (context, _) => DefaultTabController(
      length: 2,
      child: Builder(
        builder: (context) => Scaffold(
          appBar: AppBar(
            title: Text(t('nav.reports')),
            bottom: TabBar(
              tabs: [
                Tab(text: t('reports.new')),
                Tab(text: t('reports.mine')),
              ],
            ),
          ),
          body: TabBarView(children: [_form(context), _mine(context)]),
        ),
      ),
    ),
  );

  Widget _form(BuildContext context) {
    final p = Palette.of(context);
    final tabs = DefaultTabController.of(context);
    return ListView(
      padding: const EdgeInsets.fromLTRB(16, 14, 16, 32),
      children: [
        PageIntro(t('reports.text')),
        Text(t('reports.type'), style: const TextStyle(fontWeight: FontWeight.w700)),
        const SizedBox(height: 10),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            for (final type in reportTypes)
              ChoiceChip(
                avatar: Icon(alertIcon(type), size: 18),
                label: Text(I18n.instance.code('reportType', type)),
                selected: _type == type,
                showCheckmark: false,
                onSelected: (_) => setState(() => _type = type),
              ),
          ],
        ),
        const SizedBox(height: 20),
        LocationPicker(point: _point, onChanged: (point) => setState(() => _point = point)),
        const SizedBox(height: 20),
        TextField(
          controller: _description,
          maxLength: 1000,
          minLines: 3,
          maxLines: 6,
          decoration: InputDecoration(labelText: t('common.description'), alignLabelWithHint: true),
        ),
        const SizedBox(height: 8),
        Text(t('reports.photos'), style: const TextStyle(fontWeight: FontWeight.w700)),
        const SizedBox(height: 8),
        Wrap(
          spacing: 10,
          runSpacing: 10,
          children: [
            for (final photo in _photos) PhotoThumb(file: photo, onRemove: () => setState(() => _photos.remove(photo))),
            if (_photos.length < _maxPhotos)
              InkWell(
                borderRadius: BorderRadius.circular(12),
                onTap: _addPhoto,
                child: Ink(
                  width: 92,
                  height: 92,
                  decoration: BoxDecoration(
                    borderRadius: BorderRadius.circular(12),
                    border: Border.all(color: p.inputBorder),
                    color: p.card,
                  ),
                  child: Icon(Icons.add_a_photo_rounded, color: p.primary),
                ),
              ),
          ],
        ),
        const SizedBox(height: 6),
        Text(t('reports.photosHint'), style: TextStyle(color: p.muted, fontSize: 12.5)),
        const SizedBox(height: 20),
        BusyButton(
          label: t('reports.send'),
          icon: Icons.send_rounded,
          busy: _busy,
          onPressed: _type == null || _point == null ? null : () => _send(tabs),
        ),
        const SizedBox(height: 16),
        Notice(text: t('reports.notice'), icon: Icons.shield_outlined),
      ],
    );
  }

  Widget _mine(BuildContext context) {
    final page = _page;
    if (page == null) return const Center(child: CircularProgressIndicator());
    return RefreshIndicator(
      onRefresh: () => _load(page.page),
      child: page.items.isEmpty
          ? ListView(
              children: [
                const SizedBox(height: 80),
                EmptyState(icon: Icons.campaign_outlined, text: t('reports.empty')),
              ],
            )
          : ListView(
              padding: const EdgeInsets.fromLTRB(16, 14, 16, 24),
              children: [
                for (final report in page.items)
                  ListCard(
                    icon: alertIcon(report.type),
                    title: I18n.instance.code('reportType', report.type),
                    subtitle: [
                      if (report.description != null && report.description!.isNotEmpty) report.description!,
                      I18n.instance.dateTime(report.createdAt),
                    ].join('\n'),
                    below: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Pill(I18n.instance.code('status', report.status), color: statusColor(report.status)),
                        if (report.photoIds.isNotEmpty) ...[
                          const SizedBox(height: 8),
                          Wrap(
                            spacing: 8,
                            runSpacing: 8,
                            children: [
                              for (final id in report.photoIds)
                                SecurePhoto(path: '/reports/${report.id}/photos/$id', label: t('reports.photo')),
                            ],
                          ),
                        ],
                      ],
                    ),
                  ),
                Pager(page: page, onPage: _load),
              ],
            ),
    );
  }
}

/// Photo protégée par la connexion (`secureSrc` du site), agrandie au toucher.
class SecurePhoto extends StatelessWidget {
  const SecurePhoto({super.key, required this.path, required this.label, this.size = 84});

  final String path;
  final String label;
  final double size;

  @override
  Widget build(BuildContext context) {
    final image = Image.network(
      Api.instance.url(path).toString(),
      headers: Api.instance.imageHeaders,
      fit: BoxFit.cover,
      semanticLabel: label,
      errorBuilder: (_, _, _) =>
          Container(color: Palette.of(context).border, child: const Icon(Icons.broken_image_outlined)),
    );
    return InkWell(
      borderRadius: BorderRadius.circular(10),
      onTap: () => showDialog<void>(
        context: context,
        builder: (context) => Dialog(
          clipBehavior: Clip.antiAlias,
          child: InteractiveViewer(child: image),
        ),
      ),
      child: ClipRRect(
        borderRadius: BorderRadius.circular(10),
        child: SizedBox(width: size, height: size, child: image),
      ),
    );
  }
}
