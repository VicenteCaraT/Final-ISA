import { expect, test } from '@playwright/test';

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
