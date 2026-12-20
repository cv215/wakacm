import 'package:material_ui/material_ui.dart';

/// Couleurs de la maquette WAKACM : vert du Cameroun, cartes blanches, accents rouge et jaune du drapeau.
class Palette {
  const Palette({
    required this.background,
    required this.card,
    required this.text,
    required this.muted,
    required this.border,
    required this.inputBorder,
    required this.primary,
    required this.primarySoft,
    required this.onPrimary,
  });

  final Color background;
  final Color card;
  final Color text;
  final Color muted;
  final Color border;
  final Color inputBorder;
  final Color primary;
  final Color primarySoft;
  final Color onPrimary;

  static const red = Color(0xFFCE1126);
  static const yellow = Color(0xFFFCD116);
  static const green = Color(0xFF1E8E3E);
  static const greenDark = Color(0xFF14662C);
  static const danger = Color(0xFFD93636);
  static const warning = Color(0xFFB86E00);
  static const info = Color(0xFF1F5FA8);

  static const light = Palette(
    background: Color(0xFFF4F6F3),
    card: Colors.white,
    text: Color(0xFF14221A),
    muted: Color(0xFF5E6B63),
    border: Color(0xFFE2E7E1),
    inputBorder: Color(0xFFD3DAD2),
    primary: green,
    primarySoft: Color(0xFFE5F3E8),
    onPrimary: Colors.white,
  );

  static const dark = Palette(
    background: Color(0xFF0F1612),
    card: Color(0xFF18211C),
    text: Color(0xFFE8EEE9),
    muted: Color(0xFF9DAAA1),
    border: Color(0xFF2A352E),
    inputBorder: Color(0xFF3A473F),
    primary: Color(0xFF35B45B),
    primarySoft: Color(0xFF1F3325),
    onPrimary: Color(0xFF07130B),
  );

  static Palette of(BuildContext context) => Theme.of(context).brightness == Brightness.dark ? dark : light;
}

ThemeData buildTheme(Brightness brightness) {
  final p = brightness == Brightness.dark ? Palette.dark : Palette.light;
  final scheme = ColorScheme.fromSeed(seedColor: Palette.green, brightness: brightness).copyWith(
    primary: p.primary,
    onPrimary: p.onPrimary,
    surface: p.card,
    onSurface: p.text,
    error: Palette.danger,
    outline: p.inputBorder,
    outlineVariant: p.border,
  );
  final radius = BorderRadius.circular(14);
  OutlineInputBorder border(Color color, [double width = 1]) => OutlineInputBorder(
    borderRadius: radius,
    borderSide: BorderSide(color: color, width: width),
  );

  return ThemeData(
    useMaterial3: true,
    brightness: brightness,
    colorScheme: scheme,
    scaffoldBackgroundColor: p.background,
    canvasColor: p.background,
    dividerColor: p.border,
    textTheme: Typography.material2021(platform: TargetPlatform.android).englishLike
        .apply(bodyColor: p.text, displayColor: p.text),
    appBarTheme: AppBarTheme(
      backgroundColor: p.background,
      foregroundColor: p.text,
      elevation: 0,
      scrolledUnderElevation: 0,
      centerTitle: true,
      titleTextStyle: TextStyle(color: p.text, fontSize: 18, fontWeight: FontWeight.w700),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: p.card,
      contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 16),
      hintStyle: TextStyle(color: p.muted.withValues(alpha: .8)),
      prefixIconColor: p.muted,
      suffixIconColor: p.muted,
      border: border(p.inputBorder),
      enabledBorder: border(p.inputBorder),
      focusedBorder: border(p.primary, 2),
      errorBorder: border(Palette.danger),
      focusedErrorBorder: border(Palette.danger, 2),
      errorMaxLines: 3,
      helperMaxLines: 3,
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        backgroundColor: p.primary,
        foregroundColor: p.onPrimary,
        disabledBackgroundColor: p.primary.withValues(alpha: .45),
        disabledForegroundColor: p.onPrimary.withValues(alpha: .8),
        minimumSize: const Size.fromHeight(54),
        shape: RoundedRectangleBorder(borderRadius: radius),
        textStyle: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700),
      ),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        foregroundColor: p.text,
        backgroundColor: p.card,
        minimumSize: const Size.fromHeight(54),
        side: BorderSide(color: p.inputBorder),
        shape: RoundedRectangleBorder(borderRadius: radius),
        textStyle: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700),
      ),
    ),
    textButtonTheme: TextButtonThemeData(
      style: TextButton.styleFrom(
        foregroundColor: p.primary,
        textStyle: const TextStyle(fontSize: 15, fontWeight: FontWeight.w700),
      ),
    ),
    cardTheme: CardThemeData(
      color: p.card,
      elevation: 0,
      margin: EdgeInsets.zero,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(16),
        side: BorderSide(color: p.border),
      ),
    ),
    chipTheme: ChipThemeData(
      backgroundColor: p.card,
      selectedColor: p.primary,
      side: BorderSide(color: p.inputBorder),
      shape: const StadiumBorder(),
      labelStyle: TextStyle(color: p.text, fontWeight: FontWeight.w600),
      secondaryLabelStyle: TextStyle(color: p.onPrimary, fontWeight: FontWeight.w700),
      checkmarkColor: p.onPrimary,
    ),
    navigationBarTheme: NavigationBarThemeData(
      backgroundColor: p.card,
      indicatorColor: p.primarySoft,
      height: 68,
      labelTextStyle: WidgetStateProperty.resolveWith(
        (states) => TextStyle(
          fontSize: 12,
          fontWeight: states.contains(WidgetState.selected) ? FontWeight.w700 : FontWeight.w500,
          color: states.contains(WidgetState.selected) ? p.primary : p.muted,
        ),
      ),
      iconTheme: WidgetStateProperty.resolveWith(
        (states) => IconThemeData(color: states.contains(WidgetState.selected) ? p.primary : p.muted),
      ),
    ),
    snackBarTheme: const SnackBarThemeData(behavior: SnackBarBehavior.floating),
    progressIndicatorTheme: ProgressIndicatorThemeData(color: p.primary),
    switchTheme: SwitchThemeData(
      thumbColor: WidgetStateProperty.resolveWith((s) => s.contains(WidgetState.selected) ? p.onPrimary : null),
      trackColor: WidgetStateProperty.resolveWith((s) => s.contains(WidgetState.selected) ? p.primary : null),
    ),
  );
}
