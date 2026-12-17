import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';

import { StateStorageService } from '../auth/state-storage.service';
import { offlineInterceptor } from './offline.interceptor';

const token = (exp = Date.now() / 1000 + 3600): string => `header.${btoa(JSON.stringify({ sub: 'admin', exp }))}.signature`;

describe('Service worker private read cache', () => {
  let http: HttpClient;
  let mock: HttpTestingController;
  let storage: StateStorageService;

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    TestBed.configureTestingModule({ providers: [provideHttpClient(withInterceptors([offlineInterceptor])), provideHttpClientTesting()] });
    http = TestBed.inject(HttpClient);
    mock = TestBed.inject(HttpTestingController);
    storage = TestBed.inject(StateStorageService);
    storage.storeAuthenticationToken(token(), false);
  });

  afterEach(() => {
    mock.verify();
    vi.restoreAllMocks();
    localStorage.clear();
    sessionStorage.clear();
  });

  it('scopes private GETs without bypassing the service worker', () => {
    http.get('/api/projects', { params: { sort: 'id,asc' } }).subscribe();
    const request = mock.expectOne(candidate => candidate.url === '/api/projects');
    expect(request.request.params.get('offlineScope')).toBe(storage.getOfflineCacheScope());
    expect(request.request.params.get('sort')).toBe('id,asc');
    expect(request.request.headers.has('ngsw-bypass')).toBe(false);
    request.flush([]);
  });

  it('preserves the same scope on reload and rotates it for a new login', () => {
    const scope = storage.getOfflineCacheScope();
    expect(TestBed.inject(StateStorageService).getOfflineCacheScope()).toBe(scope);
    storage.storeAuthenticationToken(token(), false);
    expect(storage.getOfflineCacheScope()).not.toBe(scope);
  });

  it('does not allow an expired session to read private cached account responses', () => {
    storage.storeAuthenticationToken(token(1), false);
    http.get('/api/account').subscribe();
    const request = mock.expectOne('/api/account');
    expect(request.request.headers.get('ngsw-bypass')).toBe('true');
    request.flush({});
  });

  it('never acknowledges or queues writes while offline', () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    for (const method of ['POST', 'PUT', 'DELETE']) {
      let status: number | undefined;
      http.request(method, '/api/projects', { body: { name: 'No guardar' } }).subscribe({
        error(error: { status: number }) {
          status = error.status;
        },
      });
      expect(status).toBe(0);
    }
    mock.expectNone(request => request.url === '/api/projects');
  });

  it('keeps online writes as real server requests', () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
    http.post('/api/projects', { name: 'Online' }).subscribe();
    const request = mock.expectOne('/api/projects');
    expect(request.request.headers.get('ngsw-bypass')).toBe('true');
    request.flush({ id: 1, name: 'Online' });
  });

  it('does not scope requests to another origin', () => {
    http.get('https://example.org/api/projects').subscribe();
    const request = mock.expectOne('https://example.org/api/projects');
    expect(request.request.params.has('offlineScope')).toBe(false);
    request.flush([]);
  });
});
