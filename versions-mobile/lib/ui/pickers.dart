import 'dart:io';

import 'package:flutter/services.dart';
import 'package:image_picker/image_picker.dart';
import 'package:material_ui/material_ui.dart';

import '../core/i18n.dart';
import '../core/location.dart';
import '../core/models.dart';
import '../planner/place_search_screen.dart';
import '../planner/wakacm_map.dart';
import 'popup.dart';
import 'theme.dart';
import 'widgets.dart';

/// Choix d'une position, comme `map/location-picker.ts` : recherche, GPS ou toucher la carte.
class LocationPicker extends StatefulWidget {
  const LocationPicker({super.key, required this.point, required this.onChanged, this.label});

  final LatLon? point;
  final ValueChanged<LatLon?> onChanged;
  final String? label;

  @override
  State<LocationPicker> createState() => _LocationPickerState();
}

class _LocationPickerState extends State<LocationPicker> {
  String _name = '';
  String _error = '';
  bool _locating = false;

  @override
  void didUpdateWidget(LocationPicker oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.point == null) _name = '';
  }

  void _set(LatLon point, String name) {
    setState(() {
      _name = name;
      _error = '';
    });
    widget.onChanged(point);
  }

  Future<void> _search() async {
    final result = await PlaceSearchScreen.open(
      context,
      label: widget.label ?? t('picker.label'),
      hint: t('picker.placeholder'),
      near: widget.point ?? LocationService.instance.position,
      origin: true,
    );
    switch (result) {
      case PlaceChosen(:final place):
        _set(place, place.name);
      case UseMyPosition():
        await _locate();
      case null:
        break;
    }
  }

  Future<void> _locate() async {
    setState(() {
      _locating = true;
      _error = '';
    });
    try {
      final position = await currentPosition();
      if (mounted) _set(LatLon(position.lat, position.lon), t('planner.myPosition'));
    } on LocationError catch (error) {
      if (mounted) setState(() => _error = I18n.instance.error(error.code));
    } finally {
      if (mounted) setState(() => _locating = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context);
    final point = widget.point;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(widget.label ?? t('picker.label'), style: const TextStyle(fontWeight: FontWeight.w700)),
        const SizedBox(height: 8),
        Row(
          children: [
            Expanded(
              child: InkWell(
                borderRadius: BorderRadius.circular(14),
                onTap: _search,
                child: Ink(
                  padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
                  decoration: BoxDecoration(
                    color: p.card,
                    borderRadius: BorderRadius.circular(14),
                    border: Border.all(color: p.inputBorder),
                  ),
                  child: Row(
                    children: [
                      Icon(Icons.search_rounded, color: p.primary, size: 20),
                      const SizedBox(width: 10),
                      Expanded(
                        child: Text(
                          point == null ? t('picker.placeholder') : (_name.isNotEmpty ? _name : t('picker.selected')),
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(color: point == null ? p.muted : p.text, fontWeight: FontWeight.w600),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
            const SizedBox(width: 8),
            IconButton.filledTonal(
              tooltip: t('planner.locate'),
              onPressed: _locating ? null : _locate,
              icon: _locating
                  ? const SizedBox.square(dimension: 20, child: CircularProgressIndicator(strokeWidth: 2.4))
                  : const Icon(Icons.my_location_rounded),
            ),
          ],
        ),
        if (_error.isNotEmpty)
          Padding(
            padding: const EdgeInsets.only(top: 6),
            child: Text(_error, style: const TextStyle(color: Palette.danger, fontSize: 13)),
          ),
        const SizedBox(height: 10),
        ClipRRect(
          borderRadius: BorderRadius.circular(14),
          child: SizedBox(
            height: 210,
            child: WakacmMap(
              destination: point == null ? null : Endpoint(t('picker.selected'), point),
              center: point ?? LocationService.instance.position,
              padding: const EdgeInsets.all(30),
              onTap: (tapped) => _set(LatLon(tapped.lat, tapped.lon), tapped.name ?? t('picker.selected')),
            ),
          ),
        ),
        const SizedBox(height: 6),
        Text(t('picker.hint'), style: TextStyle(color: p.muted, fontSize: 12.5)),
      ],
    );
  }
}

/// Même réduction que `core/photo.ts` : 1600 px au plus, JPEG qualité 85 (et sans la position GPS de la photo).
Future<File?> pickPhoto(BuildContext context) async {
  final source = await showPopup<ImageSource>(
    context,
    builder: (context) => PopupCard(
      icon: Icons.add_a_photo_rounded,
      title: t('mobile.photoTitle'),
      text: t('mobile.photoText'),
      content: [
        _SourceTile(
          icon: Icons.photo_camera_rounded,
          label: t('mobile.camera'),
          onTap: () => Navigator.pop(context, ImageSource.camera),
        ),
        const SizedBox(height: 10),
        _SourceTile(
          icon: Icons.photo_library_rounded,
          label: t('mobile.gallery'),
          onTap: () => Navigator.pop(context, ImageSource.gallery),
        ),
        const SizedBox(height: 8),
      ],
      secondary: t('common.cancel'),
      onSecondary: () => Navigator.pop(context),
    ),
  );
  if (source == null) return null;
  try {
    final picked = await ImagePicker().pickImage(
      source: source,
      maxWidth: 1600,
      maxHeight: 1600,
      imageQuality: 85,
      preferredCameraDevice: CameraDevice.rear,
    );
    if (picked == null) return null;
    final file = File(picked.path);
    if (!await file.exists() || await file.length() == 0) {
      Toasts.problem(t('mobile.photoFailed'));
      return null;
    }
    return file;
  } on PlatformException catch (error) {
    // Accès à l'appareil photo ou aux photos refusé, ou aucune application d'appareil photo.
    final denied = error.code.contains('access_denied') || error.code.contains('permission');
    Toasts.problem(
      t(
        denied ? (source == ImageSource.camera ? 'mobile.cameraDenied' : 'mobile.galleryDenied') : 'mobile.photoFailed',
      ),
    );
    return null;
  }
}

/// Grand bouton « appareil photo » ou « galerie » de la fenêtre de choix.
class _SourceTile extends StatelessWidget {
  const _SourceTile({required this.icon, required this.label, required this.onTap});

  final IconData icon;
  final String label;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context);
    return Material(
      color: p.primarySoft,
      borderRadius: BorderRadius.circular(16),
      child: InkWell(
        borderRadius: BorderRadius.circular(16),
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
          child: Row(
            children: [
              Icon(icon, color: p.primary, size: 26),
              const SizedBox(width: 14),
              Expanded(
                child: Text(label, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700)),
              ),
              Icon(Icons.chevron_right_rounded, color: p.muted),
            ],
          ),
        ),
      ),
    );
  }
}

/// Vignette d'une photo choisie, avec un bouton pour la retirer.
class PhotoThumb extends StatelessWidget {
  const PhotoThumb({super.key, required this.file, required this.onRemove, this.size = 92});

  final File file;
  final VoidCallback onRemove;
  final double size;

  @override
  Widget build(BuildContext context) => Stack(
    children: [
      ClipRRect(
        borderRadius: BorderRadius.circular(12),
        child: Image.file(file, width: size, height: size, fit: BoxFit.cover),
      ),
      Positioned(
        top: 2,
        right: 2,
        child: IconButton.filled(
          tooltip: t('photo.remove'),
          visualDensity: VisualDensity.compact,
          iconSize: 16,
          style: IconButton.styleFrom(backgroundColor: Colors.black54, foregroundColor: Colors.white),
          onPressed: onRemove,
          icon: const Icon(Icons.close_rounded),
        ),
      ),
    ],
  );
}
