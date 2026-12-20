import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter_tts/flutter_tts.dart';

import '../core/i18n.dart';
import '../core/storage.dart';

// Voix du guidage : synthèse vocale du téléphone (hors connexion, sans délai), phrases dites l'une après l'autre et
// toujours dans leur langue. Le silence choisi est gardé comme sur le site (« muted »).

class Voice extends ChangeNotifier {
  Voice._();

  static final Voice instance = Voice._();

  final FlutterTts _tts = FlutterTts();
  final List<(String, String)> _queue = [];
  bool _ready = false;
  bool _busy = false;
  int _run = 0;
  String? _language;

  bool muted = Storage.instance.get<bool>('muted') ?? false;

  /// Aucune voix dans cette langue sur le téléphone.
  bool unavailable = false;

  Future<void> _init() async {
    if (_ready) return;
    _ready = true;
    await _tts.awaitSpeakCompletion(true);
    await _tts.setSpeechRate(0.5);
    await _tts.setPitch(1);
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
    unawaited(_tts.stop());
  }

  Future<void> _next() async {
    if (_busy || _queue.isEmpty) return;
    _busy = true;
    final run = _run;
    final (text, lang) = _queue.removeAt(0);
    try {
      await _init();
      if (lang != _language) {
        final code = lang == 'en' ? 'en-GB' : 'fr-FR';
        final available = await _tts.isLanguageAvailable(code) == true;
        final result = await _tts.setLanguage(available ? code : (lang == 'en' ? 'en-US' : 'fr-CA'));
        _language = lang;
        final missing = !available && result != 1;
        if (missing != unavailable) {
          unavailable = missing;
          notifyListeners();
        }
      }
      if (run == _run) await _tts.speak(text);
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
