import { expect, test } from '@playwright/test';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const fixtures = [
  fileURLToPath(new URL('./fixtures/legacy-piobaireachd.bmw', import.meta.url)),
  fileURLToPath(new URL('./fixtures/gold-piobaireachd.bww', import.meta.url)),
];

const practiceScore = [
  'X:1',
  'T:Offline practice',
  'M:4/4',
  'L:1/4',
  'Q:1/2=64',
  'K:C',
  'CDEF|GABc|',
].join('\n');
const libraryFolder = fileURLToPath(new URL('../../../generated-artifacts/fieldnote-offline/library/', import.meta.url));
const libraryScorePath = fileURLToPath(new URL('../../../generated-artifacts/fieldnote-offline/library/Shared rehearsal.abc', import.meta.url));

function isLoopback(hostname: string): boolean {
  return (
    hostname === 'localhost' ||
    hostname === '::1' ||
    hostname === '[::1]' ||
    hostname.startsWith('127.')
  );
}

test('generated offline site converts BMW and BWW without external requests', async ({
  context,
  page,
}) => {
  const externalRequests: string[] = [];
  await mkdir(libraryFolder, { recursive: true });
  await writeFile(libraryScorePath, practiceScore);
  await context.route('**/*', async (route) => {
    const requestUrl = route.request().url();
    const hostname = new URL(requestUrl).hostname;
    if (isLoopback(hostname)) {
      await route.continue();
      return;
    }

    externalRequests.push(requestUrl);
    console.error(`[offline-network-check] blocked external request: ${requestUrl}`);
    test.info().annotations.push({
      type: 'blocked-external-request',
      description: requestUrl,
    });
    await route.abort('blockedbyclient');
  });

  try {
    page.on('dialog', (dialog) => dialog.accept());
    await page.goto('/');
    await expect(page.getByTestId('text-brand')).toContainText('Fieldnote');
    await expect(page.getByTestId('section-abc-score-viewer')).toBeVisible();
    const connectionInfo = await page.evaluate(async () => {
      const response = await fetch('/__fieldnote/network');
      return { status: response.status, body: await response.json() };
    });
    expect(connectionInfo.status).toBe(200);
    expect(connectionInfo.body.localUrl).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/$/);
    expect(Array.isArray(connectionInfo.body.networkUrls)).toBe(true);
    expect(connectionInfo.body.networkUrls.length).toBeGreaterThan(0);
    await expect(page.locator('.footer')).toContainText('Scores stay local');
    await expect(page.getByTestId('text-server-url')).toBeVisible();
    await expect(page.getByTestId('link-network-server')).toHaveAttribute(
      'href',
      connectionInfo.body.networkUrls[connectionInfo.body.networkUrls.length - 1],
    );
    await expect(page.getByTestId('link-local-server')).toHaveCount(0);
    await expect(page.locator('[data-testid^="link-network-server"]')).toHaveCount(1);
    await expect(page.getByTestId('text-server-url')).not.toContainText('127.0.0.1');
    await page.screenshot({
      path: test.info().outputPath('offline-server-footer.png'),
      fullPage: true,
    });

    await page.getByTestId('button-mode-library').click();
    await expect(page.getByTestId('section-abc-library')).toBeVisible();
    await expect(page.getByTestId('text-library-access')).toContainText('Read-only in Fieldnote');
    await expect(page.getByTestId('button-add-library-files')).toHaveCount(0);
    const libraryRow = page.getByTestId('row-library-Shared rehearsal.abc');
    await expect(libraryRow).toBeVisible();
    await page.screenshot({
      path: test.info().outputPath('offline-library-view.png'),
      fullPage: true,
    });
    await page.setViewportSize({ width: 402, height: 874 });
    await page.screenshot({
      path: test.info().outputPath('offline-library-mobile.png'),
      fullPage: true,
    });
    await page.setViewportSize({ width: 1280, height: 720 });
    await expect(page.getByTestId('link-download-library-Shared rehearsal.abc'))
      .toHaveAttribute('download', 'Shared rehearsal.abc');
    const mutationStatuses = await page.evaluate(async () => {
      const url = '/__fieldnote/library/file?name=Shared%20rehearsal.abc';
      const upload = await fetch(url, { method: 'POST', body: 'replacement' });
      const remove = await fetch(url, { method: 'DELETE' });
      return [upload.status, remove.status];
    });
    expect(mutationStatuses).toEqual([405, 405]);
    await expect(page.getByTestId('button-remove-library-Shared rehearsal.abc')).toHaveCount(0);
    const directFolderRequest = await page.evaluate(async () => {
      const response = await fetch('/library/Shared%20rehearsal.abc');
      return response.status;
    });
    expect(directFolderRequest).toBe(404);
    await page.getByTestId('button-open-library-Shared rehearsal.abc').click();
    await expect(page.getByTestId('input-abc-notation')).toHaveValue(practiceScore);
    await page.getByTestId('button-mode-library').click();
    await expect(libraryRow).toBeVisible();
    await page.getByTestId('button-mode-view').click();

    await page.getByTestId('button-mode-convert').click();
    await page.getByTestId('input-source-files').setInputFiles(fixtures);
    await expect(page.getByTestId('text-file-count')).toHaveText('2 FILES');
    await page.getByTestId('button-convert').click();

    const results = page.getByTestId('section-conversion-results');
    await expect(results).toBeVisible({ timeout: 150_000 });
    await expect(page.getByTestId('text-result-summary')).toContainText(
      '2 ready · 0 failed',
    );

    const resultRows = results.locator('[data-testid^="row-result-"]');
    await expect(resultRows).toHaveCount(2);
    for (const row of await resultRows.all()) {
      const previewButton = row.locator('[data-testid^="button-preview-"]');
      if ((await previewButton.getAttribute('aria-expanded')) !== 'true') {
        await previewButton.click();
      }
      const preview = row.locator('[data-testid^="preview-abc-"]');
      await expect(preview).toContainText('K:');
      await expect(preview).not.toBeEmpty();
    }

    await page.getByTestId('button-mode-view').click();
    const fileChooserPromise = page.waitForEvent('filechooser');
    await page.getByTestId('button-open-abc-file').click();
    const fileChooser = await fileChooserPromise;
    await fileChooser.setFiles({
      name: 'offline-practice.abc',
      mimeType: 'text/plain',
      buffer: Buffer.from(practiceScore),
    });
    await expect(page.getByTestId('input-abc-notation')).toHaveValue(practiceScore);
    await expect(page.getByTestId('score-container').locator('svg')).toBeVisible();
    await expect(page.getByTestId('text-tempo-value')).toContainText('64');
    await page.getByTestId('button-playback-start').click();
    await expect(page.getByTestId('score-container')).toHaveAttribute(
      'data-beat-active',
      'true',
      { timeout: 3_000 },
    );
    await page.getByTestId('button-playback-stop').click();

    const editor = page.getByTestId('input-abc-notation');
    const convertedScores = [
      { path: fixtures[0], title: 'Legacy Piobaireachd Fixture' },
      { path: fixtures[1], title: 'Gold Piobaireachd Fixture' },
    ];
    for (const score of convertedScores) {
      const fileChooserPromise = page.waitForEvent('filechooser');
      await page.getByTestId('button-open-abc-file').click();
      const fileChooser = await fileChooserPromise;
      await fileChooser.setFiles(score.path);
      await expect(editor).toHaveValue(new RegExp(`T:${score.title}`), { timeout: 30_000 });
      await expect(page.getByTestId('score-container').locator('svg')).toContainText(score.title);
      await expect(page.getByTestId('status-open-abc-error')).toHaveCount(0);
    }

    await page.getByTestId('button-mode-convert').click();
    await expect(results).toBeVisible();
  } finally {
    try {
      expect(
        externalRequests,
        `External requests were blocked:\n${externalRequests.join('\n') || '(none)'}`,
      ).toEqual([]);
    } finally {
      await rm(libraryScorePath, { force: true });
    }
  }
});
