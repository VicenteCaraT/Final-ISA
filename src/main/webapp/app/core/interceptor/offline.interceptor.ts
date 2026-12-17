import { HttpErrorResponse, HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { inject } from '@angular/core';

import { catchError, concatMap, defer, of, switchMap, throwError } from 'rxjs';

import { OfflineDataService } from '../offline/offline-data.service';

export const offlineInterceptor: HttpInterceptorFn = (request, next) => {
  const offline = inject(OfflineDataService);
  const resource = offline.resource(request.url);
  if (!resource) return next(request);
  const networkRequest = request.clone({ setHeaders: { 'ngsw-bypass': 'true' } });

  if (request.method !== 'GET') {
    if (resource.endsWith('/account')) return next(networkRequest);
    return defer(() => offline.cached(request.url).catch(() => undefined)).pipe(
      switchMap(() => {
        if (!navigator.onLine || offline.disconnected() || offline.pending() || /\/-\d+$/.test(resource)) {
          return defer(() => offline.write(request)).pipe(
            catchError((error: unknown) =>
              throwError(() =>
                error instanceof HttpErrorResponse
                  ? error
                  : new HttpErrorResponse({
                      status: 507,
                      error: {
                        detail:
                          'No se pudo guardar en IndexedDB. No se confirmó la operación local; revisá el almacenamiento del navegador.',
                      },
                    }),
              ),
            ),
          );
        }
        return next(networkRequest).pipe(
          concatMap(event =>
            event instanceof HttpResponse
              ? defer(() => offline.invalidate(request.url).catch(() => undefined)).pipe(switchMap(() => of(event)))
              : of(event),
          ),
          catchError((error: HttpErrorResponse) => {
            // An online write might have committed before losing its response. Never replay it blindly.
            if (error.status === 0)
              offline.message.set('No se pudo confirmar la operación online. Revisá los datos con conexión antes de reintentar.');
            return throwError(() => error);
          }),
        );
      }),
    );
  }

  return defer(() => offline.cached(request.url).catch(() => undefined)).pipe(
    switchMap(local => {
      if (
        local !== undefined &&
        (!navigator.onLine ||
          offline.disconnected() ||
          (!resource.endsWith('/account') && (offline.pending() > 0 || /\/-\d+$/.test(resource))))
      ) {
        return of(new HttpResponse({ status: 200, body: local, url: request.url }));
      }
      return next(networkRequest).pipe(
        concatMap(event => {
          if (!(event instanceof HttpResponse)) return of(event);
          offline.disconnected.set(false);
          return defer(() => offline.cache(request, event.body)).pipe(switchMap(() => of(event)));
        }),
        catchError((error: HttpErrorResponse) => {
          if (error.status !== 0) return throwError(() => error);
          offline.disconnected.set(true);
          return defer(() => offline.cached(request.url)).pipe(
            switchMap(body => {
              if (body !== undefined) return of(new HttpResponse({ status: 200, body, url: request.url }));
              offline.message.set('No hay datos locales disponibles. Iniciá sesión y cargá las listas con conexión primero.');
              return throwError(() => error);
            }),
          );
        }),
      );
    }),
  );
};
