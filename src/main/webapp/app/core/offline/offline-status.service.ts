import { DestroyRef, Injectable, inject, signal } from '@angular/core';

/** UI connectivity state only. API responses are cached by Angular's service worker. */
@Injectable({ providedIn: 'root' })
export class OfflineStatusService {
  readonly disconnected = signal(!navigator.onLine);

  constructor() {
    const offline = (): void => this.disconnected.set(true);
    const online = (): void => this.disconnected.set(false);
    window.addEventListener('offline', offline);
    window.addEventListener('online', online);
    inject(DestroyRef).onDestroy(() => {
      window.removeEventListener('offline', offline);
      window.removeEventListener('online', online);
    });
  }
}
