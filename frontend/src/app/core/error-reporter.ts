import { HttpErrorResponse } from '@angular/common/http';
import { ErrorHandler, Injectable } from '@angular/core';
import { ApiError } from './api';

/** Au plus ce nombre de pannes envoyées par visite : une boucle d'erreurs ne doit pas inonder le serveur. */
const MAX_REPORTS = 10;

/**
 * Pannes du site : chaque erreur JavaScript non gérée est envoyée au serveur, qui prévient le superadmin (e-mail et
 * page « Pannes »). Les erreurs d'API ne sont pas renvoyées : le serveur connaît déjà les siennes.
 * Rien de ce que la personne a saisi n'est transmis : seulement le type d'erreur, son message, la pile d'appels et
 * l'écran (adresse sans paramètres, identifiants masqués).
 */
@Injectable()
export class ReportingErrorHandler extends ErrorHandler {
  private readonly sent = new Set<string>();

  override handleError(error: unknown): void {
    super.handleError(error);
    try {
      this.report(error);
    } catch {
      // Le signalement d'une panne ne doit jamais en provoquer une autre.
    }
  }

  private report(raw: unknown): void {
    const error = unwrap(raw);
    if (error instanceof ApiError || error instanceof HttpErrorResponse) return;
    const kind = error instanceof Error ? error.name || 'Error' : typeof error;
    const message = error instanceof Error ? error.message : String(error);
    // Nouvelle version mise en ligne pendant la visite : l'ancien fichier n'existe plus, ce n'est pas une panne.
    if (/dynamically imported module|Loading chunk|ChunkLoadError/i.test(message)) return;
    const key = `${kind}:${message}`;
    if (this.sent.has(key) || this.sent.size >= MAX_REPORTS) return;
    this.sent.add(key);
    void fetch('/api/v1/errors', {
      method: 'POST',
      keepalive: true,
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        source: 'WEB',
        kind: kind.slice(0, 200),
        message: message.slice(0, 2000),
        detail: (error instanceof Error ? error.stack ?? '' : '').slice(0, 20000),
        path: screenOf(location.pathname),
        platform: navigator.userAgent.slice(0, 160),
      }),
    }).catch(() => undefined);
  }
}

/** Les promesses rejetées arrivent enveloppées ; on remonte à l'erreur d'origine. */
function unwrap(error: unknown): unknown {
  let current = error;
  for (let i = 0; i < 3 && current && typeof current === 'object' && 'rejection' in current; i++) current = (current as { rejection: unknown }).rejection;
  return current;
}

/** « /suivi/8f3a…c2 » devient « /suivi/:id » : un lien de partage ou un numéro n'a rien à faire dans un rapport. */
export function screenOf(path: string): string {
  return path.split('/').map((part) => (/\d/.test(part) || part.length > 24 ? ':id' : part)).join('/').slice(0, 300);
}
