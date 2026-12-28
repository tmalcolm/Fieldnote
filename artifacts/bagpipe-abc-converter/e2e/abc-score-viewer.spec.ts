import { expect, test } from '@playwright/test';

declare global {
  interface Window {
    __fieldnoteTickCount: number;
  }
}

const practiceScore = [
  'X:1',
  'T:Fieldnote practice',
  'M:4/4',
  'L:1/4',
  'Q:1/4=120',
  'K:C',
  'CDEF|GABc|',
].join('\n');

test('ABC notation renders live and metronome controls work from 20 to 280 BPM', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const originalCreateOscillator = AudioContext.prototype.createOscillator;
    window.__fieldnoteTickCount = 0;
    AudioContext.prototype.createOscillator = function createOscillator() {
      window.__fieldnoteTickCount += 1;
      return originalCreateOscillator.call(this);
    };
  });
  await page.goto('/');
  await page.getByTestId('button-mode-view').click();

  const editor = page.getByTestId('input-abc-notation');
  await expect(page.getByTestId('empty-score')).toBeVisible();
  const fileContents = practiceScore.replace('Fieldnote practice', 'Loaded from ABC file');
  const fileChooserPromise = page.waitForEvent('filechooser');
  await page.getByTestId('button-open-abc-file').click();
  const fileChooser = await fileChooserPromise;
  await fileChooser.setFiles({
    name: 'loaded-score.abc',
    mimeType: 'text/plain',
    buffer: Buffer.from(fileContents),
  });
  await expect(editor).toHaveValue(fileContents);
  await expect(page.getByTestId('score-container').locator('svg')).toBeVisible();
  await expect(page.getByTestId('empty-score')).toHaveCount(0);
  await expect(page.getByTestId('score-container').locator('svg')).toContainText(
    'Loaded from ABC file',
  );

  const tempo = page.getByTestId('input-tempo');
  const tempoValue = page.getByTestId('text-tempo-value');
  await tempo.focus();
  await tempo.press('Home');
  await expect(tempoValue).toContainText('20');
  await tempo.press('End');
  await expect(tempoValue).toContainText('280');

  await page.getByTestId('button-playback-start').click();
  await expect(page.getByTestId('status-playback')).toHaveText('Playing');
  await expect(page.getByTestId('score-container')).toHaveAttribute(
    'data-beat-active',
    'true',
    { timeout: 3_000 },
  );
  await expect
    .poll(() => page.evaluate(() => window.__fieldnoteTickCount))
    .toBeGreaterThan(0);
  const markerPosition = await page.getByTestId('score-container').evaluate((container) => ({
    left: container.style.getPropertyValue('--beat-left'),
    top: container.style.getPropertyValue('--beat-top'),
  }));
  expect(markerPosition.left).not.toBe('');
  expect(markerPosition.top).not.toBe('');
  await page.screenshot({ path: test.info().outputPath('viewer-playback.png') });

  await tempo.press('Home');
  await expect(tempoValue).toContainText('20');
  await tempo.press('End');
  await expect(tempoValue).toContainText('280');
  await expect(page.getByTestId('status-playback')).toHaveText('Playing');

  await page.getByTestId('button-playback-pause').click();
  await expect(page.getByTestId('status-playback')).toHaveText('Paused');
  await page.getByTestId('button-playback-start').click();
  await expect(page.getByTestId('status-playback')).toHaveText('Playing');
  await page.getByTestId('button-playback-stop').click();
  await expect(page.getByTestId('status-playback')).toHaveText('Ready');
  await expect(page.getByTestId('score-container')).toHaveAttribute(
    'data-beat-active',
    'false',
  );

  await editor.fill(practiceScore.replace('Fieldnote practice', 'Edited live'));
  await expect(page.getByTestId('score-container').locator('svg')).toBeVisible();
  await expect(page.getByTestId('score-container').locator('svg')).toContainText(
    'Edited live',
  );

  await page.setViewportSize({ width: 402, height: 874 });
  await expect(page.getByTestId('score-viewport')).toBeVisible();
  await expect(editor).toBeVisible();
  const pageWidths = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    content: document.documentElement.scrollWidth,
  }));
  expect(pageWidths.content).toBeLessThanOrEqual(pageWidths.viewport);
});
