import 'package:material_ui/material_ui.dart';

import '../core/i18n.dart';
import '../core/models.dart';
import 'theme.dart';

// Morceaux communs aux écrans de liste (historique, favoris, signalements…), dans le style de la maquette :
// cartes blanches arrondies, pastille verte à gauche, actions à droite.

/// Une ligne de liste en carte : pastille d'icône, titre, sous-titre, contenu libre et actions.
class ListCard extends StatelessWidget {
  const ListCard({
    super.key,
    required this.icon,
    required this.title,
    this.subtitle,
    this.trailing,
    this.below,
    this.onTap,
    this.iconColor,
    this.highlighted = false,
  });

  final IconData icon;
  final String title;
  final String? subtitle;
  final Widget? trailing;
  final Widget? below;
  final VoidCallback? onTap;
  final Color? iconColor;
  final bool highlighted;

  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context);
    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: Material(
        color: p.card,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(16),
          side: BorderSide(color: highlighted ? p.primary : p.border, width: highlighted ? 1.6 : 1),
        ),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.fromLTRB(12, 12, 8, 12),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    IconTile(icon, color: iconColor),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            title,
                            maxLines: 2,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 15),
                          ),
                          if (subtitle != null && subtitle!.isNotEmpty) ...[
                            const SizedBox(height: 3),
                            Text(
                              subtitle!,
                              maxLines: 3,
                              overflow: TextOverflow.ellipsis,
                              style: TextStyle(color: p.muted, fontSize: 13),
                            ),
                          ],
                        ],
                      ),
                    ),
                    ?trailing,
                  ],
                ),
                if (below != null) Padding(padding: const EdgeInsets.fromLTRB(56, 8, 4, 0), child: below),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// Pastille carrée arrondie avec une icône verte.
class IconTile extends StatelessWidget {
  const IconTile(this.icon, {super.key, this.color, this.size = 44});

  final IconData icon;
  final Color? color;
  final double size;

  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context);
    final tint = color ?? p.primary;
    return Container(
      width: size,
      height: size,
      decoration: BoxDecoration(
        color: color == null ? p.primarySoft : tint.withValues(alpha: 0.13),
        borderRadius: BorderRadius.circular(12),
      ),
      child: Icon(icon, color: tint, size: size * 0.52),
    );
  }
}

/// Petite étiquette arrondie (état d'un trajet, d'un signalement…).
class Pill extends StatelessWidget {
  const Pill(this.text, {super.key, this.color});

  final String text;

  /// Sans couleur : étiquette neutre.
  final Color? color;

  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context);
    final tint = color ?? p.muted;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 4),
      decoration: BoxDecoration(
        color: color == null ? p.background : tint.withValues(alpha: 0.13),
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: color == null ? p.border : tint.withValues(alpha: 0.35)),
      ),
      child: Text(
        text,
        style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: tint),
      ),
    );
  }
}

/// Couleur d'un état de modération (PENDING, VALIDATED, REJECTED…), comme les badges du site.
Color? statusColor(String status) => switch (status) {
  'VALIDATED' || 'FINISHED' || 'ACTIVE' => Palette.green,
  'REJECTED' || 'CANCELLED' => Palette.danger,
  'PENDING' || 'IN_PROGRESS' => Palette.warning,
  _ => null,
};

/// Texte d'introduction sous le titre d'une page.
class PageIntro extends StatelessWidget {
  const PageIntro(this.text, {super.key});

  final String text;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(bottom: 14),
    child: Text(text, style: TextStyle(color: Palette.of(context).muted, fontSize: 14, height: 1.4)),
  );
}

/// Titre de section dans une page.
class SectionTitle extends StatelessWidget {
  const SectionTitle(this.text, {super.key, this.action});

  final String text;
  final Widget? action;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(top: 8, bottom: 10),
    child: Row(
      children: [
        Expanded(
          child: Text(text, style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800)),
        ),
        ?action,
      ],
    ),
  );
}

/// Boutons Précédent / Suivant d'une liste paginée (`app-pager` du site).
class Pager extends StatelessWidget {
  const Pager({super.key, required this.page, required this.onPage});

  final PageOf<Object?> page;
  final ValueChanged<int> onPage;

  @override
  Widget build(BuildContext context) {
    if (page.totalPages <= 1) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 8),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          IconButton.outlined(
            tooltip: t('common.previous'),
            onPressed: page.page > 0 ? () => onPage(page.page - 1) : null,
            icon: const Icon(Icons.chevron_left_rounded),
          ),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16),
            child: Text('${page.page + 1} / ${page.totalPages}', style: const TextStyle(fontWeight: FontWeight.w700)),
          ),
          IconButton.outlined(
            tooltip: t('common.next'),
            onPressed: page.page + 1 < page.totalPages ? () => onPage(page.page + 1) : null,
            icon: const Icon(Icons.chevron_right_rounded),
          ),
        ],
      ),
    );
  }
}

/// Demande de confirmation avant une action définitive (fenêtre `app-modal` du site).
Future<bool> confirmAction(
  BuildContext context, {
  required String title,
  required String text,
  required String action,
  bool danger = true,
}) async {
  final answer = await showDialog<bool>(
    context: context,
    builder: (context) => AlertDialog(
      title: Text(title),
      content: Text(text),
      actions: [
        TextButton(onPressed: () => Navigator.pop(context, false), child: Text(t('common.cancel'))),
        FilledButton(
          style: FilledButton.styleFrom(
            minimumSize: const Size(0, 44),
            backgroundColor: danger ? Palette.danger : null,
            foregroundColor: danger ? Colors.white : null,
          ),
          onPressed: () => Navigator.pop(context, true),
          child: Text(action),
        ),
      ],
    ),
  );
  return answer ?? false;
}

/// Fenêtre du bas avec poignée, pour les détails.
Future<T?> showSheet<T>(BuildContext context, {required String title, required Widget Function(BuildContext) body}) =>
    showModalBottomSheet<T>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      useSafeArea: true,
      builder: (context) => DraggableScrollableSheet(
        expand: false,
        initialChildSize: 0.75,
        minChildSize: 0.4,
        maxChildSize: 0.95,
        builder: (context, controller) => ListView(
          controller: controller,
          padding: const EdgeInsets.fromLTRB(20, 0, 20, 28),
          children: [
            Text(title, style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w800)),
            const SizedBox(height: 14),
            body(context),
          ],
        ),
      ),
    );
