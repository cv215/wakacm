import 'dart:io';

import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';

import '../config.dart';
import '../core/api.dart';
import '../core/i18n.dart';
import '../core/location.dart';
import '../core/models.dart';
import '../core/place_categories.dart';
import '../core/session.dart';
import '../ui/icons.dart';
import '../ui/opening_hours.dart';
import '../ui/parts.dart';
import '../ui/pickers.dart';
import '../ui/theme.dart';
import '../ui/widgets.dart';
import 'on_site_position.dart';
import 'reports_screen.dart' show SecurePhoto;

/// Contributions, comme `landmarks/contributions.page.ts` : ajouter son adresse sur place, noter une route,
/// suivre ses propositions.
class ContributionsScreen extends StatefulWidget {
  const ContributionsScreen({super.key});

  @override
  State<ContributionsScreen> createState() => _ContributionsScreenState();
}

class _ContributionsScreenState extends State<ContributionsScreen> {
  List<Landmark>? _mine;
  bool _busy = false;

  /// Adresse qui vient d'être envoyée, affichée en entier à son auteur.
  Landmark? _created;

  /// Adresse « à corriger » ouverte dans le formulaire du premier onglet.
  Landmark? _fixing;

  // Note d'une route.
  final _roadName = TextEditingController();
  final _comment = TextEditingController();
  int _rating = 0;
  LatLon? _roadPoint;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _roadName.dispose();
    _comment.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    try {
      final list = await Api.instance.get<List<dynamic>>('/contributions');
      if (mounted) setState(() => _mine = list.cast<Json>().map(Landmark.fromJson).toList());
    } catch (error) {
      Toasts.error(error);
    }
  }

  Future<bool> _run(Future<void> Function() action, [String message = 'contributions.sent']) async {
    setState(() => _busy = true);
    try {
      await action();
      Toasts.success(t(message));
      return true;
    } catch (error) {
      Toasts.error(error);
      return false;
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _send(Json place, File? photo) => _run(() async {
    final created = Landmark.fromJson(await Api.instance.post<Json>('/contributions', place));
    // Le lieu est déjà enregistré : une photo refusée s'ajoute ensuite depuis « Mes propositions ».
    if (photo != null) {
      try {
        await Api.instance.upload<void>('/contributions/${created.id}/photo', photo);
      } catch (error) {
        Toasts.error(error);
      }
    }
    if (mounted) setState(() => _created = created);
    await _load();
  });

  /// Correction : la nouvelle photo d'abord (elle est demandée), puis l'adresse, qui repart en vérification.
  Future<void> _correct(Landmark place, Json values, File? photo) => _run(() async {
    if (photo != null) await Api.instance.upload<void>('/contributions/${place.id}/photo', photo);
    await Api.instance.put<void>('/contributions/${place.id}', values);
    if (mounted) setState(() => _fixing = null);
    await _load();
  }, 'fix.corrected');

  String _issues(Landmark place) => place.fixIssues.map((issue) => I18n.instance.code('fixIssue', issue)).join(', ');

  Future<void> _addPhoto(Landmark item) async {
    final photo = await pickPhoto(context);
    if (photo == null) return;
    await _run(() async {
      await Api.instance.upload<void>('/contributions/${item.id}/photo', photo);
      await _load();
    }, 'photo.added');
  }

  Future<void> _rate() async {
    FocusScope.of(context).unfocus();
    final ok = await _run(
      () => Api.instance.post<void>('/road-conditions', {
        'roadName': _roadName.text.trim(),
        'rating': _rating,
        'comment': _comment.text.trim(),
        ..._roadPoint!.toJson(),
      }),
    );
    if (ok && mounted) {
      setState(() {
        _rating = 0;
        _roadPoint = null;
        _roadName.clear();
        _comment.clear();
      });
    }
  }

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: Listenable.merge([I18n.instance, Features.instance]),
    builder: (context, _) {
      final roads = Features.instance.enabled('ROAD_RATINGS');
      return DefaultTabController(
        length: roads ? 3 : 2,
        child: Scaffold(
          appBar: AppBar(
            title: Text(t('nav.contributions')),
            bottom: TabBar(
              isScrollable: true,
              tabAlignment: TabAlignment.start,
              tabs: [
                Tab(text: t('contributions.place')),
                if (roads) Tab(text: t('contributions.road')),
                Tab(text: t('contributions.mine')),
              ],
            ),
          ),
          body: TabBarView(
            children: [
              ListView(
                padding: const EdgeInsets.fromLTRB(16, 14, 16, 32),
                children: [
                  PageIntro(t('contributions.text')),
                  if (_fixing case final place?) ...[
                    _FixBox(
                      issues: _issues(place),
                      comment: place.fixComment,
                      position: place.fixIssues.contains('POSITION'),
                    ),
                    const SizedBox(height: 14),
                    _AddressForm(
                      key: ValueKey('fix-${place.id}'),
                      busy: _busy,
                      initial: place,
                      needPosition: place.fixIssues.contains('POSITION'),
                      photoRequired: place.fixIssues.contains('PHOTO'),
                      onSaved: (values, photo) => _correct(place, values, photo),
                    ),
                    TextButton(onPressed: () => setState(() => _fixing = null), child: Text(t('common.cancel'))),
                  ] else if (_created case final place?)
                    _Created(place: place, onAnother: () => setState(() => _created = null))
                  else
                    _AddressForm(busy: _busy, onSaved: _send),
                ],
              ),
              if (roads) _roadForm(context),
              _mineList(context),
            ],
          ),
        ),
      );
    },
  );

  Widget _roadForm(BuildContext context) => ListView(
    padding: const EdgeInsets.fromLTRB(16, 14, 16, 32),
    children: [
      Field(
        label: t('contributions.roadName'),
        child: TextField(controller: _roadName, maxLength: 150),
      ),
      Field(
        label: t('contributions.roadState'),
        child: Row(
          children: [
            for (var n = 1; n <= 5; n++)
              IconButton(
                tooltip: t('rating.value', {'n': n}),
                onPressed: () => setState(() => _rating = n),
                icon: Icon(
                  n <= _rating ? Icons.star_rounded : Icons.star_outline_rounded,
                  size: 32,
                  color: n <= _rating ? Palette.yellow : Palette.of(context).inputBorder,
                ),
              ),
          ],
        ),
      ),
      Field(
        label: t('common.comment'),
        child: TextField(controller: _comment, maxLength: 500, minLines: 2, maxLines: 5),
      ),
      LocationPicker(point: _roadPoint, onChanged: (point) => setState(() => _roadPoint = point)),
      const SizedBox(height: 20),
      BusyButton(
        label: t('contributions.send'),
        icon: Icons.send_rounded,
        busy: _busy,
        onPressed: _rating == 0 || _roadPoint == null ? null : _rate,
      ),
    ],
  );

  Widget _mineList(BuildContext context) {
    final mine = _mine;
    if (mine == null) return const Center(child: CircularProgressIndicator());
    final p = Palette.of(context);
    return RefreshIndicator(
      onRefresh: _load,
      child: mine.isEmpty
          ? ListView(
              children: [
                const SizedBox(height: 80),
                EmptyState(icon: Icons.add_location_alt_outlined, text: t('contributions.empty')),
              ],
            )
          : ListView(
              padding: const EdgeInsets.fromLTRB(16, 14, 16, 24),
              children: [
                for (final item in mine)
                  ListCard(
                    icon: categoryIcon(item.category),
                    title: item.address.isNotEmpty ? item.address : item.name,
                    subtitle:
                        '${I18n.instance.code('category', item.category)} · ${I18n.instance.dateTime(item.createdAt)}',
                    below: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Pill(
                          I18n.instance.code('status', item.status),
                          color: item.status == 'APPROVED' ? Palette.green : statusColor(item.status),
                        ),
                        if (item.openingTime != null) ...[
                          const SizedBox(height: 8),
                          OpenBadge(openingTime: item.openingTime, closingTime: item.closingTime, full: true),
                        ],
                        if (item.photoPath case final path?) ...[
                          const SizedBox(height: 8),
                          SecurePhoto(path: path, label: item.name, size: 72),
                          if (!item.photoChecked && item.status == 'APPROVED')
                            Text(t('photo.checking'), style: TextStyle(color: p.muted, fontSize: 12.5)),
                        ],
                        if (item.status == 'APPROVED') _AddressShare(address: item.address, published: true),
                        if (item.status == 'TO_FIX') ...[
                          const SizedBox(height: 10),
                          _FixBox(
                            issues: _issues(item),
                            comment: item.fixComment,
                            action: Builder(
                              builder: (context) => FilledButton.icon(
                                style: FilledButton.styleFrom(minimumSize: const Size(0, 42)),
                                onPressed: () {
                                  setState(() {
                                    _created = null;
                                    _fixing = item;
                                  });
                                  // Le formulaire est dans le premier onglet : on y va directement.
                                  DefaultTabController.of(context).index = 0;
                                },
                                icon: const Icon(Icons.build_rounded, size: 18),
                                label: Text(t('fix.correct')),
                              ),
                            ),
                          ),
                        ],
                        if (item.status != 'REJECTED' && item.status != 'TO_FIX' && item.photoPath == null)
                          TextButton.icon(
                            onPressed: _busy ? null : () => _addPhoto(item),
                            icon: const Icon(Icons.add_a_photo_rounded, size: 18),
                            label: Text(t('photo.add')),
                          ),
                      ],
                    ),
                  ),
              ],
            ),
    );
  }
}

/// Ce que l'examen demande de corriger : liste des problèmes, message de l'équipe et, au besoin, un bouton.
class _FixBox extends StatelessWidget {
  const _FixBox({required this.issues, this.comment, this.position = false, this.action});

  final String issues;
  final String? comment;
  final bool position;
  final Widget? action;

  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context);
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: Color.alphaBlend(Palette.yellow.withValues(alpha: .10), p.card),
        border: Border.all(color: Color.alphaBlend(Palette.warning.withValues(alpha: .35), p.border)),
        borderRadius: BorderRadius.circular(12),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Icon(Icons.build_rounded, size: 18, color: Palette.warning),
              const SizedBox(width: 8),
              Expanded(
                child: Text.rich(
                  TextSpan(
                    children: [
                      TextSpan(
                        text: '${t('fix.toCorrect')} ',
                        style: const TextStyle(fontWeight: FontWeight.w800),
                      ),
                      TextSpan(text: issues),
                    ],
                  ),
                ),
              ),
            ],
          ),
          if (comment != null && comment!.isNotEmpty) ...[
            const SizedBox(height: 6),
            Text(
              '« $comment »',
              style: TextStyle(color: p.muted, fontStyle: FontStyle.italic),
            ),
          ],
          if (position) ...[
            const SizedBox(height: 6),
            Text(t('fix.positionHint'), style: TextStyle(color: p.muted, fontSize: 13)),
          ],
          if (action != null) ...[const SizedBox(height: 10), action!],
        ],
      ),
    );
  }
}

/// Adresse tout juste créée : elle est réservée, et publiée après validation.
class _Created extends StatelessWidget {
  const _Created({required this.place, required this.onAnother});

  final Landmark place;
  final VoidCallback onAnother;

  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Container(
          padding: const EdgeInsets.fromLTRB(16, 20, 16, 16),
          decoration: BoxDecoration(color: p.primarySoft, borderRadius: BorderRadius.circular(16)),
          child: Column(
            children: [
              const Icon(Icons.location_on_rounded, size: 38, color: Palette.red),
              const SizedBox(height: 6),
              Text(t('address.yours')),
              const SizedBox(height: 6),
              SelectableText(
                place.address,
                textAlign: TextAlign.center,
                style: const TextStyle(fontSize: 21, fontWeight: FontWeight.w800, height: 1.3),
              ),
              const SizedBox(height: 8),
              Text(
                t('address.pending'),
                textAlign: TextAlign.center,
                style: TextStyle(color: p.muted, fontSize: 13),
              ),
              _AddressShare(address: place.address, centered: true),
            ],
          ),
        ),
        const SizedBox(height: 14),
        OutlinedButton(onPressed: onAnother, child: Text(t('address.another'))),
      ],
    );
  }
}

/// Copier une adresse ou l'envoyer sur WhatsApp, comme `address-share.ts`.
class _AddressShare extends StatelessWidget {
  const _AddressShare({required this.address, this.published = false, this.centered = false});

  final String address;

  /// Avant validation, un visiteur ne trouverait pas encore l'adresse.
  final bool published;
  final bool centered;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(top: 10),
    child: Wrap(
      alignment: centered ? WrapAlignment.center : WrapAlignment.start,
      spacing: 8,
      runSpacing: 8,
      children: [
        OutlinedButton.icon(
          style: OutlinedButton.styleFrom(minimumSize: const Size(0, 44)),
          onPressed: () async {
            await Clipboard.setData(ClipboardData(text: address));
            Toasts.success(t('address.copied'));
          },
          icon: const Icon(Icons.copy_rounded, size: 17),
          label: Text(t('address.copy')),
        ),
        if (published)
          FilledButton.icon(
            style: FilledButton.styleFrom(minimumSize: const Size(0, 44)),
            onPressed: () => launchUrl(
              Uri.parse(
                'https://wa.me/?text=${Uri.encodeComponent(t('address.message', {'address': address, 'url': appUrl}))}',
              ),
              mode: LaunchMode.externalApplication,
            ),
            icon: const Icon(Icons.send_rounded, size: 17),
            label: Text(t('share.whatsapp')),
          ),
      ],
    ),
  );
}

class _Area {
  _Area.fromJson(Json j)
    : city = j['city'] as String? ?? '',
      neighborhood = j['neighborhood'] as String? ?? '',
      nearby = ((j['nearby'] as List?) ?? const []).cast<String>();
  final String city;
  final String neighborhood;
  final List<String> nearby;
}

/// Ajout d'une adresse, comme `address-form.ts` : le GPS donne le point, le quartier et la ville ; il ne reste
/// que le nom.
class _AddressForm extends StatefulWidget {
  const _AddressForm({
    super.key,
    required this.busy,
    required this.onSaved,
    this.initial,
    this.needPosition = true,
    this.photoRequired = false,
  });

  final bool busy;
  final Future<void> Function(Json place, File? photo) onSaved;

  /// Correction d'une adresse « à corriger » : le formulaire part de ses valeurs.
  final Landmark? initial;

  /// La position est en cause : un nouveau point doit être pris sur place ; sinon l'ancien est gardé.
  final bool needPosition;

  /// La photo est en cause : une nouvelle est demandée.
  final bool photoRequired;

  @override
  State<_AddressForm> createState() => _AddressFormState();
}

class _AddressFormState extends State<_AddressForm> {
  /// Domicile et commerce d'abord, puis les catégories du serveur (dont celles ajoutées par l'administration) ;
  /// la catégorie d'une adresse à corriger reste proposée même si elle a été retirée.
  List<String> get _categories {
    final codes = PlaceCategories.instance.codes.where((c) => c != 'HOME' && c != 'SHOP').toList();
    final current = widget.initial?.category;
    return [
      'HOME',
      'SHOP',
      ...codes,
      if (current != null && current != 'HOME' && current != 'SHOP' && !codes.contains(current)) current,
    ];
  }

  LivePosition? _position;
  _Area? _area;
  bool _failed = false;
  String _neighborhood = '';
  bool _choosing = false;
  bool _tried = false;

  /// Déclaration de présence obligatoire (cahier des charges, 6.2).
  bool _present = false;
  String _category = 'HOME';

  /// Horaires « HH:mm » : obligatoires pour tout lieu sauf un domicile.
  String _opening = '';
  String _closing = '';
  bool get _needsHours => _category != 'HOME';
  bool get _hoursGiven => _opening.isNotEmpty && _closing.isNotEmpty;
  File? _photo;
  final _name = TextEditingController();
  final _sector = TextEditingController();
  final _localNames = TextEditingController();
  final _description = TextEditingController();

  @override
  void initState() {
    super.initState();
    _name.addListener(_refresh);
    _sector.addListener(_refresh);
    PlaceCategories.instance.load().then((_) {
      if (mounted) setState(() {});
    });
    final place = widget.initial;
    if (place != null) {
      _name.text = place.name;
      _sector.text = place.sector ?? '';
      _localNames.text = place.localNames.join(', ');
      _description.text = place.description ?? '';
      _category = place.category.isEmpty ? _category : place.category;
      _opening = place.openingTime ?? '';
      _closing = place.closingTime ?? '';
      if (!widget.needPosition) {
        _position = LivePosition(place.lat, place.lon, place.accuracyM ?? 0);
        _locate(_position!);
      }
    }
  }

  @override
  void dispose() {
    for (final controller in [_name, _sector, _localNames, _description]) {
      controller.dispose();
    }
    super.dispose();
  }

  void _refresh() => setState(() {});

  void _setPosition(LivePosition? position) {
    setState(() {
      _position = position;
      _area = null;
      _failed = false;
      _choosing = false;
      _neighborhood = '';
    });
    if (position != null) _locate(position);
  }

  /// En cas d'échec, l'envoi reste possible : le serveur retrouve lui-même le quartier et la ville.
  Future<void> _locate(LivePosition position) async {
    _Area? area;
    try {
      area = _Area.fromJson(await Api.instance.get<Json>('/places/area', {'lat': position.lat, 'lon': position.lon}));
    } catch (_) {
      area = null;
    }
    if (!mounted || _position != position) return;
    setState(() {
      _area = area;
      _failed = area == null;
      final previous = widget.initial?.neighborhood;
      _neighborhood = previous != null && (area?.nearby.contains(previous) ?? false)
          ? previous
          : area?.neighborhood ?? '';
    });
  }

  String get _preview {
    final area = _area;
    final name = _name.text.trim();
    if (area == null || name.isEmpty) return '';
    final parts = <String>[];
    for (final part in [name, _neighborhood, _sector.text.trim(), area.city]) {
      if (part.isNotEmpty && !parts.contains(part)) parts.add(part);
    }
    return parts.join(', ');
  }

  void _submit() {
    FocusScope.of(context).unfocus();
    setState(() => _tried = true);
    final position = _position;
    final name = _name.text.trim();
    if (name.isEmpty || position == null || !_present || (_needsHours && !_hoursGiven)) return;
    if (widget.photoRequired && _photo == null) return;
    final sector = _sector.text.trim();
    widget.onSaved({
      if (_needsHours) 'openingTime': _opening,
      if (_needsHours) 'closingTime': _closing,
      'name': name,
      'category': _category,
      'description': _description.text,
      'neighborhood': _neighborhood.isEmpty ? null : _neighborhood,
      'sector': sector.isEmpty ? null : sector,
      'localNames': _localNames.text.split(',').map((other) => other.trim()).where((s) => s.isNotEmpty).toList(),
      'lat': position.lat,
      'lon': position.lon,
      'accuracyM': position.accuracy,
    }, _photo);
  }

  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context);
    final area = _area;
    final preview = _preview;
    final missing = _tried && _name.text.trim().isEmpty;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (widget.initial == null || widget.needPosition) OnSitePosition(position: _position, onChanged: _setPosition),
        if (_position != null) ...[
          const SizedBox(height: 18),
          if (area != null) ...[
            Row(
              children: [
                Expanded(
                  child: _AreaBox(label: t('landmark.neighborhood'), value: _neighborhood),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: _AreaBox(label: t('common.city'), value: area.city),
                ),
              ],
            ),
            const SizedBox(height: 8),
            if (_choosing)
              Field(
                label: t('address.chooseNeighborhood'),
                child: DropdownButtonFormField<String>(
                  initialValue: area.nearby.contains(_neighborhood) ? _neighborhood : null,
                  items: [for (final name in area.nearby) DropdownMenuItem(value: name, child: Text(name))],
                  onChanged: (value) => setState(() => _neighborhood = value ?? _neighborhood),
                ),
              )
            else if (area.nearby.length > 1)
              Align(
                alignment: Alignment.centerLeft,
                child: TextButton(
                  onPressed: () => setState(() => _choosing = true),
                  child: Text(t('address.otherNeighborhood')),
                ),
              ),
          ] else
            Padding(
              padding: const EdgeInsets.only(bottom: 14),
              child: Text(
                t(_failed ? 'address.areaLater' : 'address.areaLoading'),
                style: TextStyle(color: p.muted, fontSize: 13),
              ),
            ),
          const SizedBox(height: 6),
          Field(
            label: t('address.sector'),
            child: TextField(
              controller: _sector,
              maxLength: 100,
              decoration: InputDecoration(
                hintText: t('address.sectorPlaceholder'),
                helperText: t('address.sectorHint'),
                helperMaxLines: 4,
              ),
            ),
          ),
          Field(
            label: t('address.name'),
            child: TextField(
              controller: _name,
              maxLength: 150,
              textCapitalization: TextCapitalization.words,
              decoration: InputDecoration(
                hintText: t('address.namePlaceholder'),
                errorText: missing ? t('address.nameMissing') : null,
              ),
            ),
          ),
          if (preview.isNotEmpty)
            Container(
              margin: const EdgeInsets.only(bottom: 14),
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(
                color: p.primarySoft,
                borderRadius: BorderRadius.circular(12),
                border: Border.all(color: p.primary),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(t('address.preview'), style: TextStyle(fontSize: 12.5, color: p.muted)),
                  const SizedBox(height: 4),
                  Text(preview, style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800)),
                ],
              ),
            ),
          Field(
            label: t('address.kind'),
            child: DropdownButtonFormField<String>(
              initialValue: _category,
              isExpanded: true,
              items: [
                for (final c in _categories)
                  DropdownMenuItem(
                    value: c,
                    child: Row(
                      children: [
                        Icon(categoryIcon(c), size: 20, color: p.primary),
                        const SizedBox(width: 10),
                        Text(I18n.instance.code('category', c)),
                      ],
                    ),
                  ),
              ],
              onChanged: (value) {
                // La liste ne garde pas la main : sinon la page remonte vers elle à chaque changement en dessous.
                FocusScope.of(context).unfocus();
                setState(() => _category = value ?? _category);
              },
            ),
          ),
          if (_needsHours)
            HoursField(
              opening: _opening,
              closing: _closing,
              invalid: _tried && !_hoursGiven,
              onChanged: (opening, closing) => setState(() {
                _opening = opening;
                _closing = closing;
              }),
            ),
          Field(
            label: t('photo.label'),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                if (_photo case final photo?)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 8),
                    child: PhotoThumb(file: photo, size: 140, onRemove: () => setState(() => _photo = null)),
                  ),
                OutlinedButton.icon(
                  style: OutlinedButton.styleFrom(minimumSize: const Size(0, 44)),
                  onPressed: () async {
                    final photo = await pickPhoto(context);
                    if (photo != null && mounted) setState(() => _photo = photo);
                  },
                  icon: const Icon(Icons.photo_camera_rounded, size: 18),
                  label: Text(t(_photo != null ? 'photo.change' : 'photo.add')),
                ),
                const SizedBox(height: 4),
                Text(t('photo.hint'), style: TextStyle(color: p.muted, fontSize: 12.5)),
                if (_tried && widget.photoRequired && _photo == null)
                  Padding(
                    padding: const EdgeInsets.only(top: 4),
                    child: Text(t('fix.photoMissing'), style: const TextStyle(color: Palette.danger, fontSize: 12.5)),
                  ),
              ],
            ),
          ),
          Theme(
            data: Theme.of(context).copyWith(dividerColor: Colors.transparent),
            child: ExpansionTile(
              tilePadding: EdgeInsets.zero,
              title: Text(t('address.more'), style: const TextStyle(fontWeight: FontWeight.w700)),
              children: [
                Field(
                  label: t('landmark.localNames'),
                  child: TextField(
                    controller: _localNames,
                    decoration: InputDecoration(helperText: t('landmark.localNamesHint')),
                  ),
                ),
                Field(
                  label: t('common.description'),
                  child: TextField(controller: _description, maxLength: 1000, minLines: 2, maxLines: 5),
                ),
              ],
            ),
          ),
          const SizedBox(height: 6),
          Container(
            decoration: BoxDecoration(
              color: Palette.warning.withValues(alpha: 0.08),
              borderRadius: BorderRadius.circular(12),
              border: Border.all(
                color: (_tried && !_present ? Palette.danger : Palette.warning).withValues(alpha: 0.5),
              ),
            ),
            child: CheckboxListTile(
              value: _present,
              onChanged: (value) => setState(() => _present = value ?? false),
              controlAffinity: ListTileControlAffinity.leading,
              title: Text(t('mobile.presence'), style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600)),
              subtitle: _tried && !_present
                  ? Text(t('mobile.presenceMissing'), style: const TextStyle(color: Palette.danger, fontSize: 12.5))
                  : null,
            ),
          ),
          const SizedBox(height: 12),
          BusyButton(
            label: t(widget.initial != null ? 'fix.send' : 'address.send'),
            icon: Icons.check_rounded,
            busy: widget.busy,
            onPressed: _submit,
          ),
        ],
      ],
    );
  }
}

class _AreaBox extends StatelessWidget {
  const _AreaBox({required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context);
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
      decoration: BoxDecoration(
        color: p.card,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: p.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(label, style: TextStyle(fontSize: 12.5, color: p.muted)),
          const SizedBox(height: 2),
          Text(value.isEmpty ? '—' : value, style: const TextStyle(fontWeight: FontWeight.w700)),
        ],
      ),
    );
  }
}
