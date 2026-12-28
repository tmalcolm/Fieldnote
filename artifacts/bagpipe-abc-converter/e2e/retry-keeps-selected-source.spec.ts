import { expect, test } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const fixturePath = fileURLToPath(
  new URL('./fixtures/gold-piobaireachd.bww', import.meta.url),
);

test('retry converts the selected score without reopening the file picker', async ({
  page,
}) => {
  let engineLoadAttempts = 0;
  let fileChooserEvents = 0;
  page.on('filechooser', () => {
    fileChooserEvents += 1;
  });
  await page.route('https://cdn.jsdelivr.net/pyodide/**', async (route) => {
    const requestUrl = route.request().url();
    if (requestUrl.endsWith('/pyodide.asm.mjs')) {
      engineLoadAttempts += 1;
      if (engineLoadAttempts === 1) {
        await route.abort('failed');
        return;
      }
    }

    await route.continue();
  });

  await page.goto('/');
  await page.getByTestId('button-mode-convert').click();
  await page.getByTestId('input-source-files').setInputFiles(fixturePath);
  const sourceRow = page.getByTestId('row-source-gold-piobaireachd.bww');
  await expect(sourceRow).toBeVisible();

  await page.getByTestId('button-convert').click();
  const status = page.getByTestId('status-operation');
  await expect(status).toContainText(
    'The conversion engine could not load. Check your internet connection and retry',
  );
  await expect(page.getByTestId('button-retry-conversion')).toBeVisible();
  await expect(sourceRow).toBeVisible();
  await expect(page.getByTestId('text-file-count')).toHaveText('1 FILE');

  await page.getByTestId('button-retry-conversion').click();
  await expect(page.getByTestId('button-convert')).toContainText('Converting tunes…');
  await expect(sourceRow).toBeVisible();
  await expect(page.getByTestId('text-file-count')).toHaveText('1 FILE');

  await expect(page.getByTestId('section-conversion-results')).toBeVisible({
    timeout: 120_000,
  });
  await expect(page.getByTestId('text-result-summary')).toContainText('1 ready · 0 failed');
  await expect(page.getByTestId('section-conversion-results')).toContainText(
    'Gold Piobaireachd Fixture',
  );
  await expect(sourceRow).toBeVisible();
  expect(engineLoadAttempts).toBe(2);
  expect(fileChooserEvents).toBe(0);
});
