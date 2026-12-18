import { Directive, inject, signal } from '@angular/core';
import { Api } from '../core/api';
import { I18n } from '../core/i18n/i18n.service';
import { ToastService } from '../core/toast.service';

/** Outils communs aux pages d'administration : appels d'API, indicateur d'activité, messages. */
@Directive()
export abstract class AdminBase {
  protected readonly api = inject(Api);
  protected readonly i18n = inject(I18n);
  protected readonly toasts = inject(ToastService);
  protected readonly busy = signal(false);

  /** @param done message affiché en cas de succès */
  protected async run(action: () => Promise<unknown>, done?: string): Promise<void> {
    this.busy.set(true);
    try {
      await action();
      if (done) this.toasts.success(done);
    } catch (error) {
      this.toasts.error(error);
    } finally {
      this.busy.set(false);
    }
  }
}
