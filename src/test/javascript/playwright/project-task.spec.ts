import { expect, test } from '@playwright/test';

test('iniciar sesión, crear proyecto y completar tarea; proteger proyecto con tareas', async ({ page, request }) => {
  const suffix = `playwright-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  const projectName = `Proyecto ${suffix}`;
  const taskTitle = `Tarea ${suffix}`;
  let projectId: number | undefined;
  let taskId: number | undefined;
  let authorization = '';

  try {
    await page.goto('/login');
    await page.getByTestId('username').fill(process.env.E2E_USERNAME ?? 'admin');
    await page.getByTestId('password').fill(process.env.E2E_PASSWORD ?? 'admin');
    const login = page.waitForResponse(response => response.url().endsWith('/api/authenticate') && response.request().method() === 'POST');
    await page.getByTestId('submit').click();
    const loginResponse = await login;
    expect(loginResponse.ok()).toBeTruthy();
    authorization = `Bearer ${(await loginResponse.json()).id_token}`;
    await expect(page.locator('#home-logged-message')).toBeVisible();

    await page.goto('/project');
    await page.getByTestId('entityCreateButton').click();
    await page.getByTestId('name').fill(projectName);
    await page.getByTestId('description').fill('Proyecto de prueba E2E');
    const projectCreated = page.waitForResponse(response => response.url().endsWith('/api/projects') && response.status() === 201);
    await page.getByTestId('entityCreateSaveButton').click();
    projectId = (await (await projectCreated).json()).id;
    await expect(page.getByTestId('entityTable').filter({ hasText: projectName })).toBeVisible();

    await page.goto('/task');
    await page.getByTestId('entityCreateButton').click();
    await page.getByTestId('title').fill(taskTitle);
    await page.getByTestId('status').selectOption('PENDIENTE');
    await page.getByTestId('project').selectOption({ label: projectName });
    const taskCreated = page.waitForResponse(response => response.url().endsWith('/api/tasks') && response.status() === 201);
    await page.getByTestId('entityCreateSaveButton').click();
    taskId = (await (await taskCreated).json()).id;
    const row = page.getByTestId('entityTable').filter({ hasText: taskTitle });
    await row.getByTestId('entityEditButton').click();
    await page.getByTestId('status').selectOption('HECHA');
    await page.getByTestId('entityCreateSaveButton').click();
    await expect(row).toContainText('HECHA');
    const persisted = await request.get(`/api/tasks/${taskId}`, { headers: { Authorization: authorization } });
    expect((await persisted.json()).status).toBe('HECHA');

    await page.goto('/project');
    await page.getByTestId('entityTable').filter({ hasText: projectName }).getByTestId('entityDeleteButton').click();
    await page.getByTestId('entityConfirmDeleteButton').click();
    await expect(page.locator('ngb-modal-window')).toContainText('No se puede eliminar un proyecto');
  } finally {
    if (authorization) {
      const headers = { Authorization: authorization };
      if (taskId) expect((await request.delete(`/api/tasks/${taskId}`, { headers })).ok()).toBeTruthy();
      if (projectId) expect((await request.delete(`/api/projects/${projectId}`, { headers })).ok()).toBeTruthy();
    }
  }
});
