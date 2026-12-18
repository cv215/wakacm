import { Injectable, inject } from '@angular/core';
import { Api, ApiError } from './api';
import { AuthService } from './auth.service';
import { account, storage } from './storage';

interface PendingFinish { tripId: number; distanceM: number; arrived: boolean }

/** Conserve la fin d'un trajet terminé hors connexion et l'envoie au retour du réseau. */
@Injectable({ providedIn: 'root' })
export class SyncService {
  private readonly api = inject(Api);
  private readonly auth = inject(AuthService);

  start(): void {
    addEventListener('online', () => void this.flush());
  }

  async finishTrip(finish: PendingFinish): Promise<void> {
    try {
      await this.send(finish);
    } catch (error) {
      if (!(error instanceof ApiError) || !error.offline) throw error;
      storage.set(account.key('pendingFinish'), [...(storage.get<PendingFinish[]>(account.key('pendingFinish')) ?? []), finish]);
    }
  }

  private async flush(): Promise<void> {
    if (!this.auth.user()) return;
    const pending = storage.get<PendingFinish[]>(account.key('pendingFinish')) ?? [];
    storage.remove(account.key('pendingFinish'));
    for (const finish of pending) {
      try {
        await this.finishTrip(finish);
      } catch {
        // Trajet déjà clos côté serveur : rien à rattraper.
      }
    }
  }

  private send({ tripId, distanceM, arrived }: PendingFinish): Promise<unknown> {
    return this.api.post(`/trips/${tripId}/finish`, { distanceM, arrived });
  }
}
