import { Injectable, inject, signal } from '@angular/core';
import { ApiError } from './api';
import { I18n } from './i18n/i18n.service';

export interface Toast { id: number; kind: 'success' | 'error' | 'info'; text: string }

@Injectable({ providedIn: 'root' })
export class ToastService {
  private readonly i18n = inject(I18n);
  private sequence = 0;
  readonly toasts = signal<Toast[]>([]);

  success(text: string): void {
    this.push('success', text);
  }

  info(text: string): void {
    this.push('info', text);
  }

  /** Affiche une erreur d'API traduite. Les erreurs de programmation sont relancées, jamais masquées. */
  error(error: unknown): void {
    this.push('error', this.i18n.error(ApiError.from(error).code));
  }

  dismiss(id: number): void {
    this.toasts.update((list) => list.filter((toast) => toast.id !== id));
  }

  private push(kind: Toast['kind'], text: string): void {
    const id = ++this.sequence;
    this.toasts.update((list) => [...list.slice(-2), { id, kind, text }]);
    setTimeout(() => this.dismiss(id), kind === 'error' ? 8000 : 5000);
  }
}
