import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../core/auth.service';
import { TranslatePipe } from '../core/i18n/i18n.service';
import { AuthCard } from './auth-card';
import { ChangePasswordForm } from './change-password.form';

@Component({
  selector: 'app-change-password',
  imports: [AuthCard, ChangePasswordForm, TranslatePipe],
  template: `<app-auth-card [heading]="'auth.firstLoginTitle' | t" [text]="'auth.firstLoginText' | t"><app-change-password-form (done)="next()" /></app-auth-card>`,
})
export class ChangePasswordPage {
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);

  next(): void {
    void this.router.navigateByUrl(this.auth.isStaff() ? '/administration' : '/planificateur');
  }
}
