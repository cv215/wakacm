import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Api } from '../core/api';
import { AuthService } from '../core/auth.service';
import { FeatureService } from '../core/feature.service';
import { I18n, TranslatePipe } from '../core/i18n/i18n.service';
import { NotificationPreferences, SessionInfo } from '../core/models';
import { PreferencesService } from '../core/preferences.service';
import { ThemeService } from '../core/theme.service';
import { ToastService } from '../core/toast.service';
import { ChangePasswordForm } from '../authentication/change-password.form';
import { VoiceService } from '../navigation/voice.service';
import { normalizePhone } from '../shared/forms';
import { Modal } from '../shared/modal';

@Component({
  selector: 'app-profile',
  imports: [ChangePasswordForm, FormsModule, Modal, TranslatePipe],
  template: `
    <div class="page">
      <div class="page-head"><h1>{{ 'nav.profile' | t }}</h1></div>
      <div class="grid cols-2 start">
        <section class="card"><h2>{{ 'profile.identity' | t }}</h2>
          <form class="mt" (ngSubmit)="save()">
            <label class="field"><span>{{ 'auth.firstName' | t }}</span><input type="text" name="firstName" [(ngModel)]="form.firstName" required maxlength="80"></label>
            <label class="field"><span>{{ 'auth.lastName' | t }}</span><input type="text" name="lastName" [(ngModel)]="form.lastName" required maxlength="80"></label>
            <label class="field"><span>{{ 'auth.phone' | t }}</span><input type="tel" name="phone" [(ngModel)]="form.phone"></label>
            <label class="field"><span>{{ 'auth.email' | t }}</span><input type="email" [value]="auth.user()?.email" disabled></label>
            @if (features.enabled('HISTORY')) {
              <label class="field"><span>{{ 'profile.retention' | t }}</span><select name="retention" [(ngModel)]="form.retention">@for (days of retentions; track days) { <option [ngValue]="days">{{ days === null ? ('profile.forever' | t) : ('profile.days' | t: { n: days }) }}</option> }</select><small>{{ 'profile.retentionHint' | t }}</small></label>
            }
            <button class="btn">{{ 'common.save' | t }}</button>
          </form></section>
        <div class="grid">
          <section class="card"><h2>{{ 'profile.settings' | t }}</h2>
            <div class="grid cols-2 mt">
              <label class="field"><span>{{ 'common.language' | t }}</span><select [ngModel]="i18n.lang()" (ngModelChange)="preferences.setLanguage($event)"><option value="fr">Français</option><option value="en">English</option></select></label>
              <label class="field"><span>{{ 'profile.theme' | t }}</span><select [ngModel]="theme()" (ngModelChange)="preferences.toggleTheme()"><option value="light">{{ 'common.lightMode' | t }}</option><option value="dark">{{ 'common.darkMode' | t }}</option></select></label>
            </div>
            @if (features.enabled('VOICE_GUIDANCE')) {
              <label class="field"><span>{{ 'profile.voice' | t }}</span><select [ngModel]="voice.current()" (ngModelChange)="voice.choose($event)"><option value="wakacm">{{ 'profile.voiceWakacm' | t }}</option>@for (item of voice.available(); track item.voiceURI) { <option [value]="item.voiceURI">{{ voice.label(item) }}{{ voice.isNatural(item) ? ' · ' + ('profile.voiceNatural' | t) : '' }}</option> }</select>
                <small>{{ 'profile.voiceHint' | t }}</small></label>
              <button type="button" class="btn ghost small" (click)="listen()">{{ 'profile.voiceTest' | t }}</button>
              @if (voice.problem(); as problem) { <p class="notice warn small-text mt">{{ (problem === 'blocked' ? 'nav.voiceBlocked' : 'nav.voiceUnavailable') | t }}</p> }
            }</section>
          @if (notifications(); as prefs) {
            <section class="card"><h2>{{ 'nav.notifications' | t }}</h2>
              <label class="check mt"><input type="checkbox" [checked]="prefs.reports" (change)="setNotification('reports', $any($event.target).checked)">{{ 'profile.notifyReports' | t }}</label>
              <label class="check"><input type="checkbox" [checked]="prefs.contributions" (change)="setNotification('contributions', $any($event.target).checked)">{{ 'profile.notifyContributions' | t }}</label>
              <label class="check"><input type="checkbox" [checked]="prefs.trips" (change)="setNotification('trips', $any($event.target).checked)">{{ 'profile.notifyTrips' | t }}</label></section>
          }
        </div>
        <section class="card"><h2 class="gap">{{ 'auth.changePassword' | t }}</h2><app-change-password-form (done)="loadSessions()" /></section>
        <div class="grid">
          <section class="card"><h2>{{ 'profile.sessions' | t }}</h2>
            <ul class="list mt">@for (session of sessions(); track session.id) { <li><div class="grow"><strong>{{ device(session) }}</strong><p class="muted small-text">{{ 'profile.lastUsed' | t: { date: i18n.dateTime(session.lastUsedAt) } }}</p></div>@if (session.current) { <span class="badge ok">{{ 'profile.thisDevice' | t }}</span> } @else { <button type="button" class="btn ghost small" (click)="revoke(session)">{{ 'profile.revoke' | t }}</button> }</li> }</ul></section>
          @if (auth.user()?.role !== 'SUPER_ADMIN') { <section class="card"><h2>{{ 'profile.deleteTitle' | t }}</h2><p class="muted mt">{{ 'profile.deleteText' | t }}</p><button type="button" class="btn danger mt" (click)="deleting.set(true)">{{ 'profile.delete' | t }}</button></section> }
        </div>
      </div>
    </div>
    @if (deleting()) {
      <app-modal [heading]="'profile.deleteTitle' | t" (closed)="deleting.set(false)"><p class="muted">{{ 'profile.deleteConfirm' | t }}</p>
        <form class="mt" (ngSubmit)="deleteAccount()"><label class="field"><span>{{ 'auth.password' | t }}</span><input type="password" name="password" [(ngModel)]="password" autocomplete="current-password"></label><button class="btn danger block" [disabled]="!password">{{ 'profile.delete' | t }}</button></form></app-modal>
    }`,
  styles: `.start { align-items: start; } .gap { margin-bottom: 16px; } .cols-2.mt { gap: 0 14px; }`,
})
export class ProfilePage {
  protected readonly auth = inject(AuthService);
  protected readonly features = inject(FeatureService);
  protected readonly i18n = inject(I18n);
  protected readonly voice = inject(VoiceService);
  protected readonly preferences = inject(PreferencesService);
  protected readonly theme = inject(ThemeService).theme;
  private readonly api = inject(Api);
  private readonly toasts = inject(ToastService);
  private readonly router = inject(Router);
  protected readonly retentions = [null, 30, 90, 180, 365];
  protected readonly sessions = signal<SessionInfo[]>([]);
  protected readonly notifications = signal<NotificationPreferences | null>(null);
  protected readonly deleting = signal(false);
  protected password = '';
  protected readonly form = {
    firstName: this.auth.user()!.firstName, lastName: this.auth.user()!.lastName, phone: this.auth.user()!.phone ?? '',
    retention: this.auth.user()!.historyRetentionDays ?? null,
  };

  constructor() {
    void this.loadSessions();
    if (this.features.enabled('NOTIFICATIONS')) void this.run(async () => this.notifications.set(await this.api.get<NotificationPreferences>('/notifications/preferences')));
  }

  listen(): void {
    this.voice.unlock();
    this.voice.speak(this.i18n.t('profile.voiceSample'), { urgent: true });
  }

  loadSessions(): Promise<void> {
    return this.run(async () => this.sessions.set(await this.api.get<SessionInfo[]>('/users/me/sessions')));
  }

  save(): Promise<void> {
    return this.run(async () => {
      await this.preferences.save({ firstName: this.form.firstName, lastName: this.form.lastName, phone: this.form.phone ? normalizePhone(this.form.phone) : undefined, historyRetentionDays: this.form.retention ?? undefined });
      this.toasts.success(this.i18n.t('common.saved'));
    });
  }

  setNotification(key: keyof NotificationPreferences, value: boolean): Promise<void> {
    return this.run(async () => this.notifications.set(await this.api.put<NotificationPreferences>('/notifications/preferences', { ...this.notifications()!, [key]: value })));
  }

  revoke(session: SessionInfo): Promise<void> {
    return this.run(async () => {
      await this.api.delete(`/users/me/sessions/${session.id}`);
      await this.loadSessions();
    });
  }

  deleteAccount(): Promise<void> {
    return this.run(async () => {
      await this.api.delete('/users/me', { password: this.password });
      this.auth.clear();
      this.toasts.info(this.i18n.t('profile.deleted'));
      await this.router.navigateByUrl('/');
    });
  }

  device({ userAgent = '' }: SessionInfo): string {
    const system = /Android|iPhone|iPad|Windows|Mac OS|Linux/.exec(userAgent)?.[0] ?? '';
    const browser = /Edg|Firefox|Chrome|Safari/.exec(userAgent)?.[0].replace('Edg', 'Edge') ?? '';
    return [browser, system.replace('Mac OS', 'macOS')].filter(Boolean).join(' · ') || this.i18n.t('profile.unknownDevice');
  }

  private async run(action: () => Promise<void>): Promise<void> {
    try {
      await action();
    } catch (error) {
      this.toasts.error(error);
    }
  }
}
