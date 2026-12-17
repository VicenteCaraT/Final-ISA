import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { HttpClient, HttpRequest, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { firstValueFrom } from 'rxjs';

import { StateStorageService } from '../auth/state-storage.service';
import { OfflineDataService } from '../offline/offline-data.service';
import { OfflineStore } from '../offline/offline-store';
import { offlineInterceptor } from './offline.interceptor';

const token = (sub: string, exp = Date.now() / 1000 + 3600): string => `header.${btoa(JSON.stringify({ sub, exp }))}.signature`;

describe('IndexedDB offline outbox', () => {
  let restoreFakeTimers = false;
  let offline: OfflineDataService;
  let storage: StateStorageService;
  let connectivity: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    restoreFakeTimers = vi.isFakeTimers();
    vi.useRealTimers();
    localStorage.clear();
    sessionStorage.clear();
    vi.stubGlobal('indexedDB', new IDBFactory());
    connectivity = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    TestBed.configureTestingModule({ providers: [provideHttpClient(withInterceptors([offlineInterceptor])), provideHttpClientTesting()] });
    storage = TestBed.inject(StateStorageService);
    storage.storeAuthenticationToken(token('admin'), false);
    offline = TestBed.inject(OfflineDataService);
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    if (restoreFakeTimers) vi.useFakeTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    localStorage.clear();
    sessionStorage.clear();
  });

  async function seed(): Promise<void> {
    await offline.cache(new HttpRequest('GET', '/api/projects'), [{ id: 1, name: 'Proyecto guardado', description: null }]);
  }

  it('stores and resolves loaded records and details from IndexedDB', async () => {
    await seed();
    expect(await offline.cached('/api/projects/1')).toEqual({ id: 1, name: 'Proyecto guardado', description: null });
    expect((await new OfflineStore().read('admin')).collections.projects).toHaveLength(1);
  });

  it('never returns cached data to another user or an expired token', async () => {
    await seed();
    vi.spyOn(storage, 'getAuthenticationToken').mockReturnValue(token('user'));
    expect(await offline.cached('/api/projects')).toBeUndefined();
    vi.mocked(storage.getAuthenticationToken).mockReturnValue(token('admin', 1));
    expect(await offline.cached('/api/projects')).toBeUndefined();
  });

  it('persists create, update and delete in order across store instances', async () => {
    const response = await offline.write(new HttpRequest('POST', '/api/projects', { name: 'Local' }));
    const project = response.body as { id: number };
    expect(project.id).toBeLessThan(0);
    await offline.write(new HttpRequest('PUT', `/api/projects/${project.id}`, { id: project.id, name: 'Editado' }));
    await offline.write(new HttpRequest('DELETE', `/api/projects/${project.id}`));
    const state = await new OfflineStore().read('admin');
    expect(state.queue.map(operation => operation.action)).toEqual(['CREATE', 'UPDATE', 'DELETE']);
    expect(state.collections.projects).toEqual([]);
  });

  it('remaps a local project before syncing its task and acknowledges each operation', async () => {
    const response = await offline.write(new HttpRequest('POST', '/api/projects', { name: 'Local' }));
    const id = (response.body as { id: number }).id;
    await offline.write(new HttpRequest('POST', '/api/tasks', { title: 'Tarea', status: 'PENDIENTE', project: { id } }));
    const fetchMock = vi.fn().mockImplementation((_url: string, options: RequestInit) => {
      const command = JSON.parse(options.body as string) as { entity: string; data: { projectId: number | null } };
      return Promise.resolve(
        new Response(JSON.stringify({ entityId: command.entity === 'PROJECT' ? 101 : 202, data: command.data }), { status: 200 }),
      );
    });
    vi.stubGlobal('fetch', fetchMock);
    connectivity.mockReturnValue(true);
    await offline.sync();
    const commands = fetchMock.mock.calls.map(
      call => JSON.parse((call[1] as RequestInit).body as string) as { data: { projectId: number } },
    );
    expect(commands[1].data.projectId).toBe(101);
    const state = await new OfflineStore().read('admin');
    expect(state.queue).toHaveLength(0);
    expect(state.collections.tasks?.[0].project?.id).toBe(101);
  });

  it('keeps the same operation ID after a lost response and retries safely', async () => {
    await offline.write(new HttpRequest('POST', '/api/projects', { name: 'Local' }));
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new TypeError('Disconnected'))
      .mockImplementation((_url: string, options: RequestInit) => {
        const command = JSON.parse(options.body as string) as { data: unknown };
        return Promise.resolve(new Response(JSON.stringify({ entityId: 101, data: command.data }), { status: 200 }));
      });
    vi.stubGlobal('fetch', fetchMock);
    connectivity.mockReturnValue(true);
    await offline.sync();
    expect((await new OfflineStore().read('admin')).queue).toHaveLength(1);
    await offline.sync();
    const bodies = fetchMock.mock.calls.map(call => JSON.parse((call[1] as RequestInit).body as string) as { operationId: string });
    expect(bodies[0].operationId).toBe(bodies[1].operationId);
    expect((await new OfflineStore().read('admin')).queue).toHaveLength(0);
  });

  it('stops at a conflict without removing pending operations', async () => {
    await seed();
    await offline.write(new HttpRequest('PUT', '/api/projects/1', { id: 1, name: 'Local' }));
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ detail: 'Cambió en el servidor' }), { status: 409 })));
    connectivity.mockReturnValue(true);
    await offline.sync();
    expect(offline.blocked()).toBe(true);
    expect(offline.message()).toContain('Cambió en el servidor');
    expect((await new OfflineStore().read('admin')).queue).toHaveLength(1);
  });

  it('retains pending operations across logout and login of the same user', async () => {
    await offline.write(new HttpRequest('POST', '/api/projects', { name: 'Local' }));
    storage.clearAuthenticationToken();
    expect(await offline.cached('/api/projects')).toBeUndefined();
    storage.storeAuthenticationToken(token('admin'), false);
    expect((await new OfflineStore().read('admin')).queue).toHaveLength(1);
    expect(await offline.cached('/api/projects')).toHaveLength(1);
  });

  it('reports storage failure instead of acknowledging an offline write', async () => {
    vi.spyOn(OfflineStore.prototype, 'change').mockRejectedValue(new Error('Storage full'));
    const http = TestBed.inject(HttpClient);
    await expect(firstValueFrom(http.post('/api/projects', { name: 'No guardado' }))).rejects.toMatchObject({ status: 507 });
    TestBed.inject(HttpTestingController).verify();
  });

  it('resumes the new user queue if the session changes during an in-flight synchronization', async () => {
    await offline.write(new HttpRequest('POST', '/api/projects', { name: 'Admin' }));
    storage.storeAuthenticationToken(token('user'), false);
    await offline.write(new HttpRequest('POST', '/api/projects', { name: 'Usuario' }));
    storage.storeAuthenticationToken(token('admin'), false);
    await offline.refresh();
    let completeFirst: (response: Response) => void = () => undefined;
    const firstResponse = new Promise<Response>(resolve => {
      completeFirst = resolve;
    });
    const fetchMock = vi
      .fn()
      .mockReturnValueOnce(firstResponse)
      .mockImplementation((_url: string, options: RequestInit) => {
        const command = JSON.parse(options.body as string) as { data: unknown };
        return Promise.resolve(new Response(JSON.stringify({ entityId: 202, data: command.data }), { status: 200 }));
      });
    vi.stubGlobal('fetch', fetchMock);
    connectivity.mockReturnValue(true);
    const running = offline.sync();
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    storage.storeAuthenticationToken(token('user'), false);
    const command = JSON.parse((fetchMock.mock.calls[0][1] as RequestInit).body as string) as { data: unknown };
    completeFirst(new Response(JSON.stringify({ entityId: 101, data: command.data }), { status: 200 }));
    await running;
    await vi.waitFor(async () => expect((await new OfflineStore().read('user')).queue).toHaveLength(0));
    expect((await new OfflineStore().read('admin')).queue).toHaveLength(0);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('does not hide an actual 401 response when online', async () => {
    await seed();
    connectivity.mockReturnValue(true);
    offline.disconnected.set(false);
    const http = TestBed.inject(HttpClient);
    const mock = TestBed.inject(HttpTestingController);
    const result = expect(firstValueFrom(http.get('/api/projects'))).rejects.toMatchObject({ status: 401 });
    await vi.waitFor(() => mock.expectOne('/api/projects').flush({}, { status: 401, statusText: 'Unauthorized' }));
    await result;
    mock.verify();
  });
});
