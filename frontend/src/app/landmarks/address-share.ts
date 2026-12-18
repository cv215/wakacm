import { Component, computed, inject, input } from '@angular/core';
import { I18n, TranslatePipe } from '../core/i18n/i18n.service';
import { ToastService } from '../core/toast.service';
import { Icon } from '../shared/icon';

/** Copier une adresse ou l'envoyer à un visiteur. */
@Component({
  selector: 'app-address-share',
  imports: [Icon, TranslatePipe],
  template: `
    <button type="button" class="btn ghost small" (click)="copy()"><app-icon name="check" [size]="17" />{{ 'address.copy' | t }}</button>
    @if (published()) { <a class="btn small" [href]="whatsapp()" target="_blank" rel="noopener noreferrer"><app-icon name="send" [size]="17" />{{ 'share.whatsapp' | t }}</a> }`,
  styles: `:host { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }`,
})
export class AddressShare {
  readonly address = input.required<string>();
  /** Avant validation, un visiteur ne trouverait pas encore l'adresse. */
  readonly published = input(false);
  private readonly i18n = inject(I18n);
  private readonly toasts = inject(ToastService);
  protected readonly whatsapp = computed(() => `https://wa.me/?text=${encodeURIComponent(this.i18n.t('address.message', { address: this.address(), url: location.origin }))}`);

  protected async copy(): Promise<void> {
    await navigator.clipboard.writeText(this.address());
    this.toasts.success(this.i18n.t('address.copied'));
  }
}
