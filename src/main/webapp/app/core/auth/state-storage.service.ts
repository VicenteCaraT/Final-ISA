import { Service } from '@angular/core';

import { AUTHENTICATION_TOKEN_KEY } from 'app/shared/jhipster/constants';

@Service()
export class StateStorageService {
  private readonly previousUrlKey = 'previousUrl';
  private readonly authenticationKey = AUTHENTICATION_TOKEN_KEY;
  private readonly localeKey = 'locale';
  private readonly offlineScopeKey = 'offline-cache-scope';

  storeUrl(url: string): void {
    sessionStorage.setItem(this.previousUrlKey, JSON.stringify(url));
  }

  getUrl(): string | null {
    const previousUrl = sessionStorage.getItem(this.previousUrlKey);
    return previousUrl ? (JSON.parse(previousUrl) as string | null) : previousUrl;
  }

  clearUrl(): void {
    sessionStorage.removeItem(this.previousUrlKey);
  }

  storeAuthenticationToken(authenticationToken: string, rememberMe: boolean): void {
    authenticationToken = JSON.stringify(authenticationToken);
    this.clearAuthenticationToken();
    if (rememberMe) {
      localStorage.setItem(this.authenticationKey, authenticationToken);
    } else {
      sessionStorage.setItem(this.authenticationKey, authenticationToken);
    }
  }

  getAuthenticationToken(): string | null {
    const authenticationToken = localStorage.getItem(this.authenticationKey) ?? sessionStorage.getItem(this.authenticationKey);
    return authenticationToken ? (JSON.parse(authenticationToken) as string | null) : authenticationToken;
  }

  clearAuthenticationToken(): void {
    const oldScopes = [localStorage.getItem(this.offlineScopeKey), sessionStorage.getItem(this.offlineScopeKey)];
    // Rotate the cache namespace on logout/login; old responses are not reused by the next session.
    sessionStorage.removeItem(this.offlineScopeKey);
    localStorage.removeItem(this.offlineScopeKey);
    // Best-effort cleanup of private worker-cache entries; keep versioned application assets.
    if (typeof caches !== 'undefined') {
      void caches
        .keys()
        .then(async names => {
          for (const cacheName of names.filter(candidate => candidate.includes(':data:private-api:'))) {
            const cache = await caches.open(cacheName);
            await Promise.all(
              (await cache.keys())
                .filter(
                  request =>
                    oldScopes.includes(new URL(request.url).searchParams.get('offlineScope')) &&
                    new URL(request.url).searchParams.has('offlineScope'),
                )
                .map(request => cache.delete(request)),
            );
          }
        })
        .catch(() => undefined);
    }
    sessionStorage.removeItem(this.authenticationKey);
    localStorage.removeItem(this.authenticationKey);
  }

  getOfflineCacheScope(): string {
    const target = localStorage.getItem(this.authenticationKey) ? localStorage : sessionStorage;
    let scope = target.getItem(this.offlineScopeKey);
    if (!scope) {
      scope = crypto.randomUUID();
      target.setItem(this.offlineScopeKey, scope);
    }
    return scope;
  }

  storeLocale(locale: string): void {
    sessionStorage.setItem(this.localeKey, locale);
  }

  getLocale(): string | null {
    return sessionStorage.getItem(this.localeKey);
  }

  clearLocale(): void {
    sessionStorage.removeItem(this.localeKey);
  }
}
