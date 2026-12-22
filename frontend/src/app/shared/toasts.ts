import { Component, inject } from '@angular/core';
import { TranslatePipe } from '../core/i18n/i18n.service';
import { ToastService } from '../core/toast.service';
import { Icon } from './icon';

@Component({
  selector: 'app-toasts',
  imports: [Icon, TranslatePipe],
  template: `
    <div class="stack" aria-live="polite">
      @for (toast of service.toasts(); track toast.id) {
        <div class="toast" [class.error]="toast.kind === 'error'" [class.success]="toast.kind === 'success'"
             [attr.role]="toast.kind === 'error' ? 'alert' : 'status'">
          <app-icon [name]="toast.kind === 'error' ? 'alert' : toast.kind === 'success' ? 'check' : 'help'" [size]="18" />
          <span>{{ toast.text }}</span>
          <button type="button" class="icon-btn bare" (click)="service.dismiss(toast.id)" [attr.aria-label]="'common.close' | t">
            <app-icon name="close" [size]="16" />
          </button>
        </div>
      }
    </div>`,
  styles: `
    .stack { position: fixed; right: 20px; bottom: calc(20px + env(safe-area-inset-bottom)); z-index: 90; display: grid; gap: 10px; width: min(380px, calc(100vw - 32px)); }
    .toast { display: grid; grid-template-columns: auto 1fr auto; gap: 10px; align-items: center; padding: 12px 8px 12px 14px; background: var(--card); color: var(--text); border: 1px solid var(--border); border-radius: 12px; box-shadow: var(--shadow-lg); font-size: 14px; animation: rise .2s ease-out; }
    .toast > app-icon { color: var(--primary-ink); }
    .toast { position: relative; overflow: hidden; -webkit-backdrop-filter: blur(14px); backdrop-filter: blur(14px); background: color-mix(in srgb, var(--card) 90%, transparent); }
    .toast::before { content: ''; position: absolute; left: 0; top: 0; bottom: 0; width: 4px; background: var(--grad-brand); }
    .toast.error::before { background: linear-gradient(#ff4d5e, #ce1126); }
    .toast.success::before { background: linear-gradient(#3fd3a6, #007a5e); }
    .toast.error > app-icon { color: var(--danger); }
    .toast.success > app-icon { color: var(--ok); }
    @keyframes rise { from { opacity: 0; transform: translateY(8px); } }
    @media (max-width: 1000px) { .stack { right: 16px; bottom: calc(80px + env(safe-area-inset-bottom)); } }`,
})
export class Toasts {
  readonly service = inject(ToastService);
}
