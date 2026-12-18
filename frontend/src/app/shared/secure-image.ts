import { Directive, ElementRef, effect, inject, input } from '@angular/core';
import { Api } from '../core/api';

/** Photo protégée : téléchargée avec le jeton d'accès, puis affichée depuis la mémoire. */
@Directive({ selector: 'img[secureSrc]' })
export class SecureImage {
  readonly secureSrc = input.required<string>();

  constructor() {
    const image = inject<ElementRef<HTMLImageElement>>(ElementRef).nativeElement;
    const api = inject(Api);
    effect((onCleanup) => {
      let url: string | null = null;
      let cancelled = false;
      api.blob(this.secureSrc()).then(
        (blob) => {
          if (!cancelled) image.src = url = URL.createObjectURL(blob);
        },
        () => (image.hidden = true),
      );
      onCleanup(() => {
        cancelled = true;
        if (url) URL.revokeObjectURL(url);
      });
    });
  }
}
