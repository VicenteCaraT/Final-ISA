import { HttpErrorResponse, HttpRequest, HttpResponse } from '@angular/common/http';
import { DestroyRef, Injectable, inject, signal } from '@angular/core';

import { StateStorageService } from '../auth/state-storage.service';
import { Collection, Data, OfflineState, OfflineStore, PendingOperation, Row } from './offline-store';

@Injectable({ providedIn: 'root' })
export class OfflineDataService {
  readonly disconnected = signal(!navigator.onLine);
  readonly message = signal('');
  readonly pending = signal(0);
  readonly syncing = signal(false);
  readonly blocked = signal(false);

  private readonly storage = inject(StateStorageService);
  private readonly store = new OfflineStore();
  private readonly destroyRef = inject(DestroyRef);

  constructor() {
    const offline = (): void => this.disconnected.set(true);
    const online = (): void => {
      this.disconnected.set(false);
      void this.refresh();
    };
    const session = (): void => {
      this.blocked.set(false);
      this.message.set('');
      void this.refresh();
    };
    window.addEventListener('offline', offline);
    window.addEventListener('online', online);
    window.addEventListener('offline-session-changed', session);
    const retry = window.setInterval(() => {
      if (this.pending() && !this.blocked() && navigator.onLine) void this.sync();
    }, 30000);
    this.destroyRef.onDestroy(() => {
      window.removeEventListener('offline', offline);
      window.removeEventListener('online', online);
      window.removeEventListener('offline-session-changed', session);
      window.clearInterval(retry);
    });
    void this.refresh();
  }

  resource(url: string): string | null {
    const parsed = new URL(url, window.location.origin);
    if (parsed.origin !== window.location.origin) return null;
    return /\/api\/(account|projects|tasks)(\/-?\d+)?$/.test(parsed.pathname) ? parsed.pathname : null;
  }

  async cache(request: HttpRequest<unknown>, body: unknown): Promise<void> {
    const user = this.user();
    const resource = this.resource(request.url);
    if (!user || !resource) return;
    try {
      await this.store.change(user, state => {
        if (resource.endsWith('/account')) {
          state.account = body;
          return;
        }
        const collection = this.collection(resource);
        if (state.queue.some(operation => operation.collection === collection)) return;
        if (Array.isArray(body)) state.collections[collection] = body as Row[];
        else if (body && typeof body === 'object') this.upsert(state, collection, body as Row);
      });
    } catch {
      this.message.set('No se pudo guardar la copia local en IndexedDB.');
    }
  }

  async cached(url: string): Promise<unknown> {
    const user = this.user();
    const resource = this.resource(url);
    if (!user || !resource) return undefined;
    const state = await this.store.read(user);
    this.pending.set(state.queue.length);
    if (resource.endsWith('/account')) return state.account;
    const collection = this.collection(resource);
    const rows = state.collections[collection];
    const match = /\/(-?\d+)$/.exec(resource);
    const id = match ? this.resolveId(state, collection, Number(match[1])) : null;
    const result = id === null ? rows : rows?.find(row => row.id === id);
    // Project names may have been edited locally after tasks were loaded.
    const hydrate = (row: Row): Row =>
      row.project
        ? {
            ...row,
            project: state.collections.projects?.find(project => project.id === row.project?.id) ?? row.project,
          }
        : row;
    return Array.isArray(result) ? result.map(hydrate) : result ? hydrate(result) : undefined;
  }

  async invalidate(url: string): Promise<void> {
    const user = this.user();
    if (!user) return;
    await this.store.change(user, state => {
      if (!state.queue.length) Reflect.deleteProperty(state.collections, this.collection(url));
    });
  }

  async write(request: HttpRequest<unknown>): Promise<HttpResponse<unknown>> {
    const user = this.user();
    if (!user)
      // eslint-disable-next-line @typescript-eslint/only-throw-error -- Angular HTTP errors implement Error without extending it.
      throw new HttpErrorResponse({ status: 401, error: { detail: 'Iniciá sesión con conexión para continuar.' } });
    const collection = this.collection(request.url);
    const response = await this.store.change(user, state => {
      const body = (request.body ?? {}) as Partial<Row>;
      const rawId = Number(/\/(-?\d+)$/.exec(new URL(request.url, location.origin).pathname)?.[1] ?? body.id);
      const id = request.method === 'POST' ? state.nextId-- : this.resolveId(state, collection, rawId);
      const previous = state.collections[collection]?.find(row => row.id === id);
      if (request.method !== 'POST' && !previous)
        // eslint-disable-next-line @typescript-eslint/only-throw-error -- Angular HTTP errors implement Error without extending it.
        throw new HttpErrorResponse({ status: 409, error: { detail: 'Cargá el registro con conexión antes de modificarlo offline.' } });
      if (request.method === 'DELETE' && collection === 'projects' && state.collections.tasks?.some(task => task.project?.id === id)) {
        // eslint-disable-next-line @typescript-eslint/only-throw-error -- Angular HTTP errors implement Error without extending it.
        throw new HttpErrorResponse({
          status: 400,
          error: { message: 'error.projecthastasks', detail: 'El proyecto tiene tareas asociadas.' },
        });
      }
      const row: Row = { ...previous, ...body, id };
      const operation: PendingOperation = {
        operationId: crypto.randomUUID(),
        collection,
        action: request.method === 'POST' ? 'CREATE' : request.method === 'DELETE' ? 'DELETE' : 'UPDATE',
        entityId: id,
        body: row,
        base: previous ? this.data(collection, previous) : null,
      };
      state.queue.push(operation);
      this.applyLocal(state, operation);
      return new HttpResponse({
        status: request.method === 'POST' ? 201 : request.method === 'DELETE' ? 204 : 200,
        body: request.method === 'DELETE' ? null : row,
        url: request.url,
      });
    });
    await this.refresh();
    return response;
  }

  async refresh(): Promise<void> {
    const user = this.user();
    if (!user) {
      this.pending.set(0);
      return;
    }
    try {
      this.pending.set((await this.store.read(user)).queue.length);
      if (this.pending() && navigator.onLine && !this.blocked()) void this.sync();
    } catch {
      this.message.set('IndexedDB no está disponible; no es posible trabajar offline.');
    }
  }

  async sync(): Promise<void> {
    const user = this.user();
    if (!user) {
      this.message.set('Volvé a iniciar sesión con el mismo usuario para sincronizar los pendientes.');
      return;
    }
    if (this.syncing() || !navigator.onLine) return;
    const sessionToken = this.storage.getAuthenticationToken();
    this.syncing.set(true);
    this.blocked.set(false);
    this.message.set('');
    try {
      while (this.user() === user) {
        const state = await this.store.read(user);
        this.pending.set(state.queue.length);
        if (!state.queue.length) break;
        const operation = state.queue[0];
        const entityId = this.resolveId(state, operation.collection, operation.entityId);
        const data = this.data(operation.collection, operation.body);
        if (data.projectId !== null) data.projectId = this.resolveId(state, 'projects', data.projectId);
        const base = operation.base ? { ...operation.base } : null;
        if (base?.projectId !== undefined && base.projectId !== null) base.projectId = this.resolveId(state, 'projects', base.projectId);
        const response = await fetch('/api/offline-sync', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${this.storage.getAuthenticationToken()}`,
            'ngsw-bypass': 'true',
          },
          body: JSON.stringify({
            operationId: operation.operationId,
            entity: operation.collection === 'projects' ? 'PROJECT' : 'TASK',
            action: operation.action,
            entityId: operation.action === 'CREATE' ? null : entityId,
            data: operation.action === 'DELETE' ? null : data,
            base,
          }),
        });
        if (!response.ok) {
          const error = (await response.json().catch(() => ({}))) as { detail?: string; title?: string };
          this.blocked.set(true);
          this.message.set(
            response.status === 401
              ? 'La sesión expiró. Iniciá sesión con el mismo usuario; los pendientes se conservan.'
              : `Sincronización detenida: ${error.detail ?? error.title ?? `HTTP ${response.status}`}`,
          );
          break;
        }
        const result = (await response.json()) as { entityId: number; data: Data | null };
        await this.store.change(user, current => {
          if (operation.action === 'CREATE') this.remap(current, operation.collection, operation.entityId, result.entityId);
          current.queue = current.queue.filter(item => item.operationId !== operation.operationId);
          if (result.data) this.upsert(current, operation.collection, this.row(result.entityId, result.data));
          for (const pending of current.queue) this.applyLocal(current, pending);
          this.pending.set(current.queue.length);
        });
      }
      if (!this.pending() && this.user() === user) {
        this.disconnected.set(false);
        this.message.set('Cambios sincronizados. Actualizá las listas para ver los identificadores del servidor.');
      }
    } catch {
      this.disconnected.set(true);
      this.message.set('No se pudo contactar al servidor. Los cambios permanecen guardados en IndexedDB.');
    } finally {
      this.syncing.set(false);
      if (this.storage.getAuthenticationToken() !== sessionToken) {
        this.blocked.set(false);
        void this.refresh();
      }
    }
  }

  async discard(): Promise<void> {
    const user = this.user();
    if (!user || !window.confirm('¿Descartar todos los cambios pendientes de este usuario en este dispositivo?')) return;
    await this.store.change(user, state => {
      state.queue = [];
      state.collections = {};
    });
    this.pending.set(0);
    this.blocked.set(false);
    location.reload();
  }

  private user(): string | null {
    const token = this.storage.getAuthenticationToken();
    if (!token) return null;
    try {
      const payload = JSON.parse(atob(token.split('.')[1].replaceAll('-', '+').replaceAll('_', '/'))) as { sub?: string; exp?: number };
      return payload.sub && payload.exp && payload.exp * 1000 > Date.now() ? payload.sub : null;
    } catch {
      return null;
    }
  }

  private collection(url: string): Collection {
    return url.includes('/projects') ? 'projects' : 'tasks';
  }

  private data(collection: Collection, row: Row): Data {
    return {
      name: collection === 'projects' ? (row.name ?? null) : null,
      title: collection === 'tasks' ? (row.title ?? null) : null,
      description: row.description ?? null,
      status: collection === 'tasks' ? (row.status ?? null) : null,
      projectId: collection === 'tasks' ? (row.project?.id ?? null) : null,
    };
  }

  private row(id: number, data: Data): Row {
    return data.projectId !== null
      ? { id, title: data.title, description: data.description, status: data.status, project: { id: data.projectId } }
      : { id, name: data.name, description: data.description };
  }

  private upsert(state: OfflineState, collection: Collection, row: Row): void {
    const rows = state.collections[collection] ?? [];
    state.collections[collection] = [...rows.filter(item => item.id !== row.id), row];
  }

  private applyLocal(state: OfflineState, operation: PendingOperation): void {
    if (operation.action === 'DELETE')
      state.collections[operation.collection] = (state.collections[operation.collection] ?? []).filter(
        row => row.id !== operation.entityId,
      );
    else this.upsert(state, operation.collection, operation.body);
  }

  private resolveId(state: OfflineState, collection: Collection, id: number): number {
    return state.ids[`${collection}:${id}`] ?? id;
  }

  private remap(state: OfflineState, collection: Collection, localId: number, serverId: number): void {
    state.ids[`${collection}:${localId}`] = serverId;
    for (const row of state.collections[collection] ?? []) if (row.id === localId) row.id = serverId;
    for (const operation of state.queue) {
      if (operation.collection === collection && operation.entityId === localId) {
        operation.entityId = serverId;
        operation.body.id = serverId;
      }
      if (collection === 'projects') {
        if (operation.body.project?.id === localId) operation.body.project.id = serverId;
        if (operation.base?.projectId === localId) operation.base.projectId = serverId;
      }
    }
    if (collection === 'projects')
      for (const task of state.collections.tasks ?? []) if (task.project?.id === localId) task.project.id = serverId;
  }
}
