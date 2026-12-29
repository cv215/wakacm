import { Component, ElementRef, effect, input, model, signal, viewChild } from '@angular/core';
import { TranslatePipe } from '../core/i18n/i18n.service';
import { Icon } from './icon';
import { SecureImage } from './secure-image';

/** Choix d'une photo facultative, prise sur place ou déjà dans l'appareil, avec aperçu avant l'envoi. */
@Component({
  selector: 'app-photo-field',
  imports: [Icon, SecureImage, TranslatePipe],
  template: `
    <div class="field">
      <span>{{ 'photo.label' | t }}</span>
      @if (preview(); as url) { <img [src]="url" [alt]="'photo.preview' | t"> }
      @else if (current(); as path) { <img [secureSrc]="path" [alt]="'photo.preview' | t"> }
      <div class="hrow wrap">
        <label class="btn ghost small"><app-icon name="camera" [size]="18" />{{ (preview() || current() ? 'photo.change' : 'photo.add') | t }}<input #file type="file" class="sr-only" accept="image/*" (change)="photo.set(file.files?.[0] ?? photo())"></label>
        @if (photo()) { <button type="button" class="link" (click)="photo.set(null)">{{ 'photo.remove' | t }}</button> }
      </div>
      <small>{{ 'photo.hint' | t }}</small>
    </div>`,
  styles: `img { display: block; width: 100%; max-height: 220px; object-fit: cover; border-radius: 12px; margin-bottom: 10px; background: var(--input); } label:focus-within { outline: 3px solid var(--primary-ink); outline-offset: 2px; }`,
})
export class PhotoField {
  readonly photo = model<File | null>(null);
  /** Photo déjà enregistrée, à remplacer. */
  readonly current = input<string | null | undefined>(null);
  protected readonly preview = signal<string | null>(null);
  private readonly file = viewChild.required<ElementRef<HTMLInputElement>>('file');

  constructor() {
    effect((onCleanup) => {
      const photo = this.photo();
      const url = photo ? URL.createObjectURL(photo) : null;
      this.preview.set(url);
      if (!photo) this.file().nativeElement.value = '';
      onCleanup(() => url && URL.revokeObjectURL(url));
    });
  }
}
