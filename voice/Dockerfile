# Voix du guidage : synthèse vocale libre (Piper), sans clé ni service extérieur une fois l'image construite.
FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
# Voix : fr_FR-siwis (corpus SIWIS, CC BY 4.0) et en_GB-cori (LibriVox, domaine public).
RUN python -m piper.download_voices --download-dir /voices fr_FR-siwis-medium en_GB-cori-medium
COPY server.py .
USER nobody
EXPOSE 5050
HEALTHCHECK --interval=15s --timeout=5s --start-period=30s CMD ["python", "-c", "import urllib.request; urllib.request.urlopen('http://127.0.0.1:5050/health')"]
CMD ["python", "server.py"]
