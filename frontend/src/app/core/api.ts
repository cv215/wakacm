import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { shrinkPhoto } from './photo';

type Query = Record<string, string | number | boolean | null | undefined>;

/** Essais restants, ou attente imposée après trop d'essais ratés. */
export interface Attempt { retryAfterS: number; attemptsLeft: number; nextPauseS: number }

/** Erreur d'API portant un code stable, traduit par l'interface. */
export class ApiError extends Error {
  constructor(readonly status: number, readonly code: string, readonly fields: Record<string, string> = {}, readonly attempt: Attempt | null = null) {
    super(code);
  }

  /** Pas de réponse du serveur : appareil hors connexion ou service injoignable. */
  get offline(): boolean {
    return this.status === 0 || this.status === 504;
  }

  static from(error: unknown): ApiError {
    if (error instanceof ApiError) return error;
    if (error instanceof HttpErrorResponse) {
      if (error.status === 0 || error.status === 504) return new ApiError(error.status, 'OFFLINE');
      const body = error.error as { code?: string; fields?: Record<string, string>; attempt?: Attempt } | null;
      return new ApiError(error.status, body?.code ?? 'INTERNAL_ERROR', body?.fields ?? {}, body?.attempt ?? null);
    }
    throw error;
  }
}

/** Réponses du relais pendant que le serveur se réveille (hébergement gratuit mis en veille). */
const WAKING = [502, 503, 504];
/** Demandes sans effet si elles sont rejouées : on peut les retenter pendant le réveil du serveur. */
const RETRY_WHILE_WAKING = ['/auth/login', '/auth/refresh', '/features'];
const WAKE_LIMIT_MS = 150_000;

@Injectable({ providedIn: 'root' })
export class Api {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/v1';

  get<T>(path: string, query: Query = {}): Promise<T> {
    return this.run<T>('GET', path, undefined, query);
  }

  post<T = void>(path: string, body: unknown = {}): Promise<T> {
    return this.run<T>('POST', path, body);
  }

  put<T = void>(path: string, body: unknown): Promise<T> {
    return this.run<T>('PUT', path, body);
  }

  delete(path: string, body?: unknown): Promise<void> {
    return this.run<void>('DELETE', path, body);
  }

  /** Envoie une photo, réduite au préalable. */
  async upload<T>(path: string, photo: File): Promise<T> {
    const form = new FormData();
    form.append('file', await shrinkPhoto(photo));
    return this.run<T>('POST', path, form);
  }

  /** Formulaire déjà préparé (photo prise à l'instant et champs). */
  form<T>(path: string, form: FormData): Promise<T> {
    return this.run<T>('POST', path, form);
  }

  async blob(path: string, params: Record<string, string> = {}): Promise<Blob> {
    try {
      return await firstValueFrom(this.http.get(this.base + path, { params, responseType: 'blob' }));
    } catch (error) {
      throw ApiError.from(error);
    }
  }

  private async run<T>(method: string, path: string, body?: unknown, query: Query = {}): Promise<T> {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(query)) {
      if (value !== null && value !== undefined && value !== '') params = params.set(key, value);
    }
    const until = Date.now() + WAKE_LIMIT_MS;
    for (let wait = 2000; ; wait = Math.min(wait * 1.5, 8000)) {
      try {
        return await firstValueFrom(this.http.request<T>(method, this.base + path, { body, params }));
      } catch (error) {
        const waking = error instanceof HttpErrorResponse && WAKING.includes(error.status) && navigator.onLine;
        if (!waking || !RETRY_WHILE_WAKING.includes(path) || Date.now() + wait > until) throw ApiError.from(error);
        await new Promise((resolve) => setTimeout(resolve, wait));
      }
    }
  }
}
