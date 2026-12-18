"""Petit serveur HTTP : GET /speak?lang=fr&text=... renvoie la phrase en MP3."""
import threading
from functools import lru_cache
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlsplit

import lameenc
from piper import PiperVoice, SynthesisConfig

MAX_TEXT = 400
PACE = SynthesisConfig(length_scale=1.08)  # Débit posé, facile à suivre en conduisant.
VOICES = {lang: PiperVoice.load(f"/voices/{name}.onnx")
          for lang, name in {"fr": "fr_FR-siwis-medium", "en": "en_GB-cori-medium"}.items()}
LOCKS = {lang: threading.Lock() for lang in VOICES}


@lru_cache(maxsize=1000)
def speak(lang: str, text: str) -> bytes:
    voice = VOICES[lang]
    with LOCKS[lang]:
        sound = b"".join(chunk.audio_int16_bytes for chunk in voice.synthesize(text, PACE))
    encoder = lameenc.Encoder()
    encoder.set_bit_rate(48)
    encoder.set_in_sample_rate(voice.config.sample_rate)
    encoder.set_channels(1)
    encoder.set_quality(5)
    return bytes(encoder.encode(sound) + encoder.flush())


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        url = urlsplit(self.path)
        if url.path == "/health":
            return self.reply(200, "text/plain", b"ok")
        query = parse_qs(url.query)
        lang, text = query.get("lang", [""])[0], query.get("text", [""])[0].strip()
        if url.path != "/speak" or lang not in VOICES or not 0 < len(text) <= MAX_TEXT:
            return self.reply(400, "text/plain", b"bad request")
        self.reply(200, "audio/mpeg", speak(lang, text))

    def reply(self, status: int, kind: str, body: bytes):
        self.send_response(status)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *_):
        """Les phrases contiennent la destination des utilisateurs : rien n'est journalisé."""


if __name__ == "__main__":
    # Première synthèse à l'avance : la première annonce d'un utilisateur ne doit pas attendre.
    for code, hello in {"fr": "Bonjour.", "en": "Hello."}.items():
        speak(code, hello)
    ThreadingHTTPServer(("0.0.0.0", 5050), Handler).serve_forever()
