import { expect, test, Page } from '@playwright/test';

async function waitForWorker(page: Page): Promise<void> {
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller)
      await new Promise<void>(resolve => navigator.serviceWorker.addEventListener('controllerchange', () => resolve(), { once: true }));
  });
}

test('PWA: service worker activo e interfaz disponible sin conexión', async ({ page, context }) => {
  await page.goto('/');
  const manifest = await page.locator('link[rel="manifest"]').getAttribute('href');
  expect(manifest).toBeTruthy();
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) {
      await new Promise<void>(resolve => navigator.serviceWorker.addEventListener('controllerchange', () => resolve(), { once: true }));
    }
    // An active worker can still be downloading its first application version.
    // Wait for the complete application asset group before disconnecting.
    const manifest = await fetch('/ngsw.json').then(response => response.json());
    const urls: string[] = manifest.assetGroups.find((group: { name: string }) => group.name === 'app').urls;
    const started = Date.now();
    while (!(await Promise.all(urls.map(url => caches.match(url)))).every(Boolean)) {
      if (Date.now() - started > 30000) throw new Error('La caché inicial de la PWA no se completó');
      await new Promise(resolve => setTimeout(resolve, 100));
    }
  });
  await expect(page.locator('jhi-main')).toBeVisible();
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('jhi-main')).toBeVisible();
  await expect(page.locator('h1')).toBeVisible();
  await context.setOffline(false);
});

test('PWA: conserva sesión y listas previamente cargadas al recargar offline', async ({ page, context, request }) => {
  const login = await request.post('/api/authenticate', { data: { username: 'admin', password: 'admin', rememberMe: false } });
  expect(login.ok()).toBeTruthy();
  const headers = { Authorization: `Bearer ${(await login.json()).id_token}` };
  const name = `Proyecto offline ${Date.now()}`;
  const title = `Tarea offline ${Date.now()}`;
  const projectResponse = await request.post('/api/projects', { headers, data: { name } });
  expect(projectResponse.ok()).toBeTruthy();
  const project = await projectResponse.json();
  let taskId: number | undefined;
  try {
    const taskResponse = await request.post('/api/tasks', {
      headers,
      data: { title, status: 'PENDIENTE', project: { id: project.id } },
    });
    expect(taskResponse.ok()).toBeTruthy();
    taskId = (await taskResponse.json()).id;
    await page.goto('/login');
    await waitForWorker(page);
    await page.getByTestId('username').fill('admin');
    await page.getByTestId('password').fill('admin');
    await page.getByTestId('submit').click();
    await expect(page.locator('#home-logged-message')).toBeVisible();
    await page.goto('/project');
    await expect(page.getByTestId('entityTable').filter({ hasText: name })).toBeVisible();
    await page.goto('/task');
    await expect(page.getByTestId('entityTable').filter({ hasText: title })).toBeVisible();
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
      const manifest = await fetch('/ngsw.json').then(response => response.json());
      const urls: string[] = manifest.assetGroups.find((group: { name: string }) => group.name === 'app').urls;
      const started = Date.now();
      while (!(await Promise.all(urls.map(url => caches.match(url)))).every(Boolean)) {
        if (Date.now() - started > 30000) throw new Error('Caché inicial incompleta');
        await new Promise(resolve => setTimeout(resolve, 100));
      }
    });
    await context.setOffline(true);
    await page.reload();
    await expect(page.getByTestId('offline-banner')).toBeVisible();
    await expect(page.getByTestId('entityCreateButton')).toBeDisabled();
    await expect(page.getByTestId('entityTable').filter({ hasText: title })).toBeVisible();
    await page.getByTestId('offline-banner').getByRole('link', { name: 'Proyectos' }).click();
    await expect(page.getByTestId('entityTable').filter({ hasText: name })).toBeVisible();
    await expect(page.getByTestId('entityTable').filter({ hasText: name }).getByTestId('entityDeleteButton')).toBeDisabled();
    await expect(page.getByTestId('entityTable').filter({ hasText: name }).getByTestId('entityEditButton')).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    const cacheUrls = await page.evaluate(async () => {
      const names = (await caches.keys()).filter(name => name.includes(':data:private-api:'));
      const requests = await Promise.all(names.map(async name => (await (await caches.open(name)).keys()).map(request => request.url)));
      return requests.flat();
    });
    expect(cacheUrls.some(url => url.includes('/api/projects'))).toBeTruthy();
    expect(cacheUrls.some(url => url.includes('/api/tasks'))).toBeTruthy();
    await page.reload();
    await expect(page.getByTestId('entityTable').filter({ hasText: name })).toBeVisible();
    await context.setOffline(false);
    await page.reload();
    await expect(page.getByTestId('offline-banner')).toHaveCount(0);
  } finally {
    await context.setOffline(false);
    if (taskId) expect((await request.delete(`/api/tasks/${taskId}`, { headers })).ok()).toBeTruthy();
    expect((await request.delete(`/api/projects/${project.id}`, { headers })).ok()).toBeTruthy();
  }
});
