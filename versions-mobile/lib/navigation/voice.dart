import 'dart:async';
import 'dart:io' show Platform;

import 'package:flutter/foundation.dart';
import 'package:flutter_tts/flutter_tts.dart';

import '../core/i18n.dart';
import '../core/storage.dart';

// Voix du guidage : synthèse vocale du téléphone (hors connexion, sans délai), phrases dites l'une après l'autre et
// toujours dans leur langue. Le silence choisi est gardé comme sur le site (« muted »).
//
// Robustesse, pour tous les téléphones :
// - la fin d'une phrase est suivie par nos propres rappels (fin, erreur, annulation) et un délai maximal : avec
//   « awaitSpeakCompletion », une erreur du moteur de voix laissait la phrase « en cours » pour toujours et le
//   guidage restait muet jusqu'à la fin du trajet ;
// - la voix passe par le canal « guidage » d'Android et baisse la musique ou la radio le temps de parler ;
// - si le moteur du téléphone n'a pas la langue, celui de Google est essayé (souvent installé à côté sur les
//   téléphones Tecno, Infinix, Itel, Samsung…).

class Voice extends ChangeNotifier {
  Voice._();

  static final Voice instance = Voice._();

  static const _google = 'com.google.android.tts';

  final FlutterTts _tts = FlutterTts();
  final List<(String, String)> _queue = [];
  bool _ready = false;
  bool _busy = false;
  int _run = 0;
  String? _language;
  Completer<void>? _spoken;

  bool muted = Storage.instance.get<bool>('muted') ?? false;

  /// Aucune voix dans cette langue sur le téléphone.
  bool unavailable = false;

  Future<void> _init() async {
    if (_ready) return;
    _ready = true;
    await _tts.awaitSpeakCompletion(false);
    void done() {
      final spoken = _spoken;
      if (spoken != null && !spoken.isCompleted) spoken.complete();
    }

    _tts.setCompletionHandler(done);
    _tts.setCancelHandler(done);
    _tts.setErrorHandler((_) => done());
    if (Platform.isAndroid) await _tts.setAudioAttributesForNavigation();
    await _tts.setSpeechRate(0.5);
    await _tts.setPitch(1);
    await _tts.setVolume(1);
  }

  void toggleMute() {
    muted = !muted;
    Storage.instance.set('muted', muted);
    if (muted) silence();
    notifyListeners();
  }

  /// [urgent] : la phrase passe avant tout ce qui attend, et coupe ce qui se dit.
  void speak(String text, {bool urgent = false, String? lang}) {
    if (muted || text.trim().isEmpty) return;
    if (urgent) silence();
    _queue.add((text, lang ?? I18n.instance.lang));
    unawaited(_next());
  }

  void silence() {
    _run++;
    _queue.clear();
    _busy = false;
    final spoken = _spoken;
    if (spoken != null && !spoken.isCompleted) spoken.complete();
    unawaited(_tts.stop());
  }

  /// Délai maximal d'une phrase : environ 14 caractères par seconde à vitesse normale, plus le démarrage du moteur.
  static Duration limitFor(String text) => Duration(milliseconds: 4000 + text.length * 90);

  Future<void> _useLanguage(String lang) async {
    if (lang == _language) return;
    final codes = lang == 'en' ? ['en-GB', 'en-US', 'en'] : ['fr-FR', 'fr-CA', 'fr'];
    Future<String?> firstAvailable() async {
      for (final code in codes) {
        if (await _tts.isLanguageAvailable(code) == true) return code;
      }
      return null;
    }

    var code = await firstAvailable();
    if (code == null && Platform.isAndroid) {
      final engines = (await _tts.getEngines as List?)?.cast<Object?>() ?? const [];
      if (engines.contains(_google)) {
        await _tts.setEngine(_google);
        code = await firstAvailable();
      }
    }
    final result = await _tts.setLanguage(code ?? codes.first);
    _language = lang;
    final missing = code == null && result != 1;
    if (missing != unavailable) {
      unavailable = missing;
      notifyListeners();
    }
  }

  Future<void> _next() async {
    if (_busy || _queue.isEmpty) return;
    _busy = true;
    final run = _run;
    final (text, lang) = _queue.removeAt(0);
    try {
      await _init();
      await _useLanguage(lang);
      if (run == _run) {
        final spoken = _spoken = Completer<void>();
        final started = await _tts.speak(text, focus: true).timeout(limitFor(text), onTimeout: () => 0);
        // Refusée par le moteur : rien ne sera dit, inutile d'attendre.
        if (started != 1 && !spoken.isCompleted) spoken.complete();
        await spoken.future.timeout(limitFor(text), onTimeout: () {});
      }
    } catch (_) {
      // Sans voix, les instructions restent à l'écran.
    } finally {
      if (run == _run) {
        _busy = false;
        unawaited(_next());
      }
    }
  }
}
