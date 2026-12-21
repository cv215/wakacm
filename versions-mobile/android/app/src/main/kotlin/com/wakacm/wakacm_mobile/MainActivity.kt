package com.wakacm.wakacm_mobile

import android.app.LocaleManager
import android.content.Context
import android.content.Intent
import android.media.AudioManager
import android.os.Build
import android.os.LocaleList
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel

/**
 * Transmet à Android la langue choisie dans l'application (« wakacm/locale », méthode « set », valeur fr ou en).
 * Depuis Android 13, chaque application peut avoir sa langue : les textes natifs la suivent et les réglages du
 * téléphone l'affichent. Les fenêtres d'autorisation du système, elles, gardent la langue du téléphone.
 *
 * « wakacm/audio » sert à la voix du guidage : lire le volume média (« volume »), le remonter à la demande de la
 * personne (« raise ») et ouvrir les réglages de synthèse vocale pour installer une voix (« ttsSettings »).
 */
class MainActivity : FlutterActivity() {
    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, "wakacm/locale").setMethodCallHandler { call, result ->
            if (call.method != "set") return@setMethodCallHandler result.notImplemented()
            val code = if (call.arguments == "en") "en" else "fr"
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                val manager = getSystemService(LocaleManager::class.java)
                // Changer la langue recrée l'écran Android : on ne le fait que si elle diffère vraiment.
                if (manager.applicationLocales.toLanguageTags() != code) {
                    manager.applicationLocales = LocaleList.forLanguageTags(code)
                }
            }
            result.success(null)
        }
        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, "wakacm/audio").setMethodCallHandler { call, result ->
            val audio = getSystemService(Context.AUDIO_SERVICE) as AudioManager
            val max = audio.getStreamMaxVolume(AudioManager.STREAM_MUSIC)
            when (call.method) {
                "volume" -> result.success(listOf(audio.getStreamVolume(AudioManager.STREAM_MUSIC), max))
                "raise" -> {
                    val target = maxOf(audio.getStreamVolume(AudioManager.STREAM_MUSIC), (max * 0.7).toInt())
                    audio.setStreamVolume(AudioManager.STREAM_MUSIC, target, AudioManager.FLAG_SHOW_UI)
                    result.success(null)
                }
                "ttsSettings" -> {
                    try {
                        startActivity(Intent("com.android.settings.TTS_SETTINGS").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
                        result.success(true)
                    } catch (error: Exception) {
                        result.success(false)
                    }
                }
                else -> result.notImplemented()
            }
        }
    }
}
