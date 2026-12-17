import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';

import { throwError } from 'rxjs';

import { StateStorageService } from '../auth/state-storage.service';

/** The worker handles caching; this only scopes private GETs and rejects offline writes. */
export const offlineInterceptor: HttpInterceptorFn = (request, next) => {
  const storage = inject(StateStorageService);
  const url = new URL(request.url, location.origin);
  if (url.origin !== location.origin || !/\/api\/(account|projects|tasks)(\/\d+)?$/.test(url.pathname)) return next(request);

  if (request.method !== 'GET') {
    if (!navigator.onLine)
      return throwError(
        () => new HttpErrorResponse({ status: 0, error: { detail: 'Sin conexión: solo se pueden consultar datos previamente cargados.' } }),
      );
    return next(request.clone({ setHeaders: { 'ngsw-bypass': 'true' } }));
  }

  const token = storage.getAuthenticationToken();
  let valid = false;
  try {
    const payload = JSON.parse(atob((token ?? '').split('.')[1].replaceAll('-', '+').replaceAll('_', '/'))) as { exp?: number };
    valid = typeof payload.exp === 'number' && payload.exp * 1000 > Date.now();
  } catch {
    /* An absent or malformed token must never enable private cache access. */
  }
  if (!valid) return next(request.clone({ setHeaders: { 'ngsw-bypass': 'true' } }));

  // A fresh random scope per login prevents one session from reading another session's cached responses.
  return next(request.clone({ setParams: { offlineScope: storage.getOfflineCacheScope() } }));
};
