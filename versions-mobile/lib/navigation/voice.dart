import 'dart:async';
import 'dart:io' show Platform;

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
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
//   téléphones Tecno, Infinix, Itel, Samsung…) ;
// - une voix d'homme installée sur le téléphone est préférée : elle parle sans réseau et sans délai ;
// - un volume média à zéro est signalé à l'écran, avec un bouton pour le remonter.

class Voice extends ChangeNotifier {
  Voice._();

  static final Voice instance = Voice._();

  static const _google = 'com.google.android.tts';
  static const _audio = MethodChannel('wakacm/audio');

  /// Voix d'homme connues : Google (fr-FR, fr-CA, en-US, en-GB) et Samsung (« SMTm »).
  static final _maleNames = RegExp(r'-x-(frb|frd|cab|cad|iol|iom|tpd|gbb|gbd|rjs)(-|$)|smtm\d');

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

  /// Volume média à zéro : la voix parlerait sans être entendue.
  bool quiet = false;

  /// Lit le volume média du téléphone (Android).
  Future<void> checkVolume() async {
    if (!Platform.isAndroid) return;
    try {
      final values = ((await _audio.invokeMethod<List<Object?>>('volume')) ?? const []).cast<int>();
      final next = values.isNotEmpty && values.first == 0;
      if (next != quiet) {
        quiet = next;
        notifyListeners();
      }
    } catch (_) {}
  }

  /// Remonte le volume média à la demande de la personne, puis le redit pour qu'elle l'entende.
  Future<void> raiseVolume() async {
    try {
      await _audio.invokeMethod<void>('raise');
    } catch (_) {}
    await checkVolume();
  }

  /// Ouvre les réglages de synthèse vocale du téléphone, pour installer une voix.
  Future<bool> openSettings() async {
    try {
      return await _audio.invokeMethod<bool>('ttsSettings') ?? false;
    } catch (_) {
      return false;
    }
  }

  static bool _isMale(Map<Object?, Object?> voice) {
    final name = '${voice['name']}'.toLowerCase();
    final features = '${voice['features'] ?? ''}'.toLowerCase();
    if (name.contains('female') || features.contains('female')) return false;
    return name.contains('male') || features.contains('male') || _maleNames.hasMatch(name);
  }

  /// Choisit la voix : d'homme d'abord, installée sur le téléphone ensuite, dans la langue voulue.
  Future<void> _pickVoice(String lang, String code) async {
    final all = ((await _tts.getVoices) as List?)?.whereType<Map<Object?, Object?>>().toList() ?? const [];
    final candidates = all.where((v) {
      final locale = '${v['locale']}'.toLowerCase();
      final installed = !'${v['features'] ?? ''}'.contains('notInstalled');
      return installed && (locale == lang || locale.startsWith('$lang-'));
    }).toList();
    int score(Map<Object?, Object?> v) =>
        (_isMale(v) ? 8 : 0) +
        (v['network_required'] == '1' ? 0 : 4) +
        ('${v['locale']}'.toLowerCase() == code.toLowerCase() ? 2 : 0);
    candidates.sort((a, b) => score(b) - score(a));
    final best = candidates.isEmpty ? null : candidates.first;
    final male = best != null && _isMale(best);
    if (best != null) {
      await _tts.setVoice({'name': '${best['name']}', 'locale': '${best['locale']}'});
    }
    // Sans voix d'homme sur le téléphone, la voix disponible est rendue un peu plus grave.
    await _tts.setPitch(male ? 1.0 : 0.8);
    debugPrint('MyWakaCM voix $lang : ${best?['name'] ?? 'par défaut'} (homme : $male, ${candidates.length} voix)');
  }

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
    unawaited(checkVolume());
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
    try {
      await _pickVoice(lang, code ?? codes.first);
    } catch (_) {
      // La voix par défaut du téléphone reste utilisée.
    }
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
