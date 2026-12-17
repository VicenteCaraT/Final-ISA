import { expect, test, Page } from '@playwright/test';

test.setTimeout(90000);

async function prepare(page: Page): Promise<void> {
  await page.goto('/login');
  await page.getByTestId('username').fill('admin');
  await page.getByTestId('password').fill('admin');
  await page.getByTestId('submit').click();
  await expect(page.locator('#home-logged-message')).toBeVisible();
  await page.goto('/project');
  await expect(page.getByTestId('ProjectHeading')).toBeVisible();
  await expect(page.getByTestId('entityTable').first()).toBeVisible();
  await page.goto('/task');
  await expect(page.getByTestId('TaskHeading')).toBeVisible();
  await page.waitForFunction(
    () =>
      new Promise<boolean>(resolve => {
        const request = indexedDB.open('final-isa-offline', 1);
        request.onerror = () => resolve(false);
        request.onsuccess = () => {
          const db = request.result;
          const read = db.transaction('users', 'readonly').objectStore('users').get('admin');
          read.onsuccess = () => {
            resolve(Boolean(read.result?.collections.projects && read.result?.collections.tasks));
            db.close();
          };
          read.onerror = () => {
            resolve(false);
            db.close();
          };
        };
      }),
  );
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    const manifest = await fetch('/ngsw.json').then(response => response.json());
    const urls: string[] = manifest.assetGroups.find((group: { name: string }) => group.name === 'app').urls;
    const start = Date.now();
    while (!(await Promise.all(urls.map(url => caches.match(url)))).every(Boolean)) {
      if (Date.now() - start > 30000) throw new Error('Caché inicial incompleta');
      await new Promise(resolve => setTimeout(resolve, 100));
    }
  });
}

test('IndexedDB: crear, editar y eliminar offline; recargar y sincronizar relaciones sin duplicados', async ({
  page,
  context,
  request,
}) => {
  const suffix = `sync-${Date.now()}`;
  const projectName = `Proyecto ${suffix}`;
  const taskTitle = `Tarea ${suffix}`;
  const login = await request.post('/api/authenticate', { data: { username: 'admin', password: 'admin' } });
  const headers = { Authorization: `Bearer ${(await login.json()).id_token}` };
  const oldProjectResponse = await request.post('/api/projects', { headers, data: { name: `Borrar ${suffix}` } });
  const oldProject = await oldProjectResponse.json();
  const oldTaskResponse = await request.post('/api/tasks', {
    headers,
    data: { title: `Borrar tarea ${suffix}`, status: 'PENDIENTE', project: { id: oldProject.id } },
  });
  const oldTask = await oldTaskResponse.json();
  try {
    await prepare(page);
    await expect(page.getByTestId('entityTable').filter({ hasText: `Borrar tarea ${suffix}` })).toBeVisible();
    await context.setOffline(true);
    await page.getByTestId('offline-banner').getByRole('link', { name: 'Proyectos' }).click();
    await page.getByTestId('entityCreateButton').click();
    await page.getByTestId('name').fill(projectName);
    await page.getByTestId('entityCreateSaveButton').click();
    await expect(page.getByTestId('entityTable').filter({ hasText: projectName })).toBeVisible();
    await page.getByTestId('offline-banner').getByRole('link', { name: 'Tareas' }).click();
    await page.getByTestId('entityCreateButton').click();
    await page.getByTestId('title').fill(taskTitle);
    await page.getByTestId('status').selectOption('PENDIENTE');
    await page.getByTestId('project').selectOption({ label: projectName });
    await page.getByTestId('entityCreateSaveButton').click();
    const row = page.getByTestId('entityTable').filter({ has: page.getByRole('cell', { name: taskTitle, exact: true }) });
    await row.getByTestId('entityEditButton').click();
    await page.getByTestId('status').selectOption('HECHA');
    await page.getByTestId('entityCreateSaveButton').click();
    await expect(row).toContainText('HECHA');
    await page
      .getByTestId('entityTable')
      .filter({ hasText: `Borrar tarea ${suffix}` })
      .getByTestId('entityDeleteButton')
      .click();
    await page.getByTestId('entityConfirmDeleteButton').click();
    await expect(page.getByTestId('entityTable').filter({ hasText: `Borrar tarea ${suffix}` })).toHaveCount(0);
    await page.getByTestId('offline-banner').getByRole('link', { name: 'Proyectos' }).click();
    await page
      .getByTestId('entityTable')
      .filter({ hasText: `Borrar ${suffix}` })
      .getByTestId('entityDeleteButton')
      .click();
    await page.getByTestId('entityConfirmDeleteButton').click();
    await expect(page.getByTestId('sync-status')).toContainText('5 operación');
    await page.reload();
    await expect(page.getByTestId('entityTable').filter({ hasText: projectName })).toBeVisible();
    await expect(page.getByTestId('sync-status')).toContainText('5 operación');
    await context.setOffline(false);
    await expect(page.getByTestId('sync-status')).toHaveCount(0, { timeout: 30000 });
    const projects = (await (await request.get('/api/projects', { headers })).json()) as { id: number; name: string }[];
    const created = projects.filter(project => project.name === projectName);
    expect(created).toHaveLength(1);
    const tasks = (await (await request.get('/api/tasks?eagerload=true', { headers })).json()) as {
      title: string;
      status: string;
      project: { id: number };
    }[];
    expect(tasks.filter(task => task.title === taskTitle)).toEqual([
      expect.objectContaining({ status: 'HECHA', project: expect.objectContaining({ id: created[0].id }) }),
    ]);
    expect((await request.get(`/api/projects/${oldProject.id}`, { headers })).status()).toBe(404);
    expect((await request.get(`/api/tasks/${oldTask.id}`, { headers })).status()).toBe(404);
    await page
      .getByTestId('sync-button')
      .count()
      .then(count => expect(count).toBe(0));
  } finally {
    await context.setOffline(false);
    await expect(page.getByTestId('sync-status'))
      .toHaveCount(0, { timeout: 10000 })
      .catch(() => undefined);
    const tasks = (await (await request.get('/api/tasks', { headers })).json()) as { id: number; title: string }[];
    for (const task of tasks.filter(task => task.title.includes(suffix))) await request.delete(`/api/tasks/${task.id}`, { headers });
    const projects = (await (await request.get('/api/projects', { headers })).json()) as { id: number; name: string }[];
    for (const project of projects.filter(project => project.name.includes(suffix)))
      await request.delete(`/api/projects/${project.id}`, { headers });
  }
});

test('un cambio del servidor bloquea la cola y no se sobrescribe automáticamente', async ({ page, context, request }) => {
  const suffix = `conflict-${Date.now()}`;
  const login = await request.post('/api/authenticate', { data: { username: 'admin', password: 'admin' } });
  const headers = { Authorization: `Bearer ${(await login.json()).id_token}` };
  const response = await request.post('/api/projects', { headers, data: { name: suffix } });
  const project = await response.json();
  try {
    await prepare(page);
    await context.setOffline(true);
    await page.getByTestId('offline-banner').getByRole('link', { name: 'Proyectos' }).click();
    await page.getByTestId('entityTable').filter({ hasText: suffix }).getByTestId('entityEditButton').click({ timeout: 5000 });
    await page.getByTestId('name').fill(`Local ${suffix}`);
    await page.getByTestId('entityCreateSaveButton').click();
    await expect(page.getByTestId('sync-status')).toContainText('1 operación');
    expect(
      (await request.put(`/api/projects/${project.id}`, { headers, data: { id: project.id, name: `Servidor ${suffix}` } })).ok(),
    ).toBeTruthy();
    await context.setOffline(false);
    await expect(page.getByTestId('sync-message')).toContainText('El registro cambió', { timeout: 30000 });
    await expect(page.getByTestId('sync-status')).toContainText('1 operación');
    expect((await (await request.get(`/api/projects/${project.id}`, { headers })).json()).name).toBe(`Servidor ${suffix}`);
    page.once('dialog', dialog => dialog.accept());
    await page.getByTestId('discard-button').click();
    await expect(page.getByTestId('entityTable').filter({ hasText: `Servidor ${suffix}` })).toBeVisible();
    await expect(page.getByTestId('sync-status')).toHaveCount(0);
  } finally {
    await context.setOffline(false);
    await request.delete(`/api/projects/${project.id}`, { headers });
  }
});
