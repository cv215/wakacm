import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '../core/i18n/i18n.service';
import { Icon } from '../shared/icon';

@Component({
  selector: 'app-not-found',
  imports: [Icon, RouterLink, TranslatePipe],
  template: `<div class="page narrow empty"><app-icon name="compass" [size]="40" /><h2>{{ 'notFound.title' | t }}</h2><p>{{ 'notFound.text' | t }}</p><a class="btn" routerLink="/">{{ 'notFound.back' | t }}</a></div>`,
})
export class NotFoundPage {}
