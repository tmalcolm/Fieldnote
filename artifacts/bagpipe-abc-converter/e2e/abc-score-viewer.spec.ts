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

test('licenses link opens notices without the removed heading', async ({ page }) => {
  await page.goto('/');
  const link = page.getByTestId('link-converter-notices');
  await expect(link).toHaveText('Licenses & notices');
  const popupPromise = page.waitForEvent('popup');
  await link.click();
  const notices = await popupPromise;
  await expect(notices.locator('body')).toContainText('The bww_abc Python modules');
  await expect(notices.locator('body')).not.toContainText('Conversion engine attribution');
});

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
  await expect(page.getByTestId('section-abc-score-viewer')).toBeVisible();
  await expect(page.locator('header.topbar').getByTestId('button-mode-view')).toBeVisible();
  await expect(page.locator('main').getByTestId('button-mode-view')).toHaveCount(0);
  await expect(page.getByTestId('status-local-processing')).toHaveCount(0);
  await expect(page.getByTestId('button-mode-view')).toHaveAttribute(
    'aria-pressed',
    'true',
  );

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

  await page.getByTestId('button-score-zoom-in').click();
  await page.getByTestId('button-score-zoom-in').click();
  await expect(page.getByTestId('text-score-zoom')).toHaveText('120%');
  const scoreViewport = page.getByTestId('score-viewport');
  const scoreWidths = await scoreViewport.evaluate((viewport) => ({
    content: viewport.scrollWidth,
    visible: viewport.clientWidth,
  }));
  expect(scoreWidths.content).toBeGreaterThan(scoreWidths.visible);
  await scoreViewport.evaluate((viewport) => {
    viewport.scrollLeft = viewport.scrollWidth;
  });
  await expect
    .poll(() => scoreViewport.evaluate((viewport) => viewport.scrollLeft))
    .toBeGreaterThan(0);
  await page.getByTestId('button-score-zoom-out').click();
  await page.getByTestId('button-score-zoom-out').click();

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

test('beat dots align with stems on a consistent staff line', async ({ page }) => {
  await page.goto('/');
  const score = [
    'X:1',
    'T:Tempo and grace notes',
    'M:4/4',
    'L:1/8',
    'Q:1/4=280',
    'K:C',
    '{g}C2 D E2 F2|',
  ].join('\n');
  await page.getByTestId('input-abc-notation').fill(score);
  await expect(page.getByTestId('score-container').locator('svg')).toBeVisible();
  await expect(page.getByTestId('text-tempo-value')).toContainText('280');

  const container = page.getByTestId('score-container');
  await page.getByTestId('button-playback-start').click();
  await expect(container).toHaveAttribute('data-beat-active', 'true');

  const readAlignment = (noteIndex: number) => container.evaluate((element, index) => {
    const note = Array.from(element.querySelectorAll('svg [data-name="note"]'))[index];
    if (!note) throw new Error(`No rendered note at index ${index}`);
    const noteheads = Array.from(note.querySelectorAll('.abcjs-notehead'))
      .map((head) => head.getBoundingClientRect())
      .filter((rect) => rect.width > 0 && rect.height > 0);
    const rightmost = noteheads.reduce<DOMRect | null>(
      (current, rect) => !current || rect.left + rect.width / 2 > current.left + current.width / 2 ? rect : current,
      null,
    );
    if (!rightmost) throw new Error(`No notehead found at index ${index}`);
    const principalStem = Array.from(note.querySelectorAll('.abcjs-stem'))
      .map((stem) => stem.getBoundingClientRect())
      .filter((rect) => rect.width > 0 && rect.height > 0)
      .reduce<DOMRect | null>(
        (closest, rect) => !closest
          || Math.abs(rect.left + rect.width / 2 - (rightmost.left + rightmost.width / 2))
            < Math.abs(closest.left + closest.width / 2 - (rightmost.left + rightmost.width / 2))
          ? rect
          : closest,
        null,
      );
    if (!principalStem) throw new Error(`No note stem found at index ${index}`);
    return {
      beatDotX: Number.parseFloat(element.style.getPropertyValue('--beat-left')),
      stemX: principalStem.left + principalStem.width / 2 - element.getBoundingClientRect().left,
      beatDotY: Number.parseFloat(element.style.getPropertyValue('--beat-top')),
      noteheadCount: noteheads.length,
    };
  }, noteIndex);

  const firstNote = await readAlignment(0);
  expect(firstNote.noteheadCount).toBeGreaterThan(1);
  expect(firstNote.beatDotX).toBeCloseTo(firstNote.stemX, 0);

  const thirdNote = await readAlignment(2);
  await expect.poll(async () => (await readAlignment(2)).beatDotX, { timeout: 3_000 })
    .toBeCloseTo(thirdNote.stemX, 0);
  const thirdAlignment = await readAlignment(2);
  expect(thirdAlignment.beatDotY).toBeCloseTo(firstNote.beatDotY, 0);
});

test('a non-quarter-note ABC tempo keeps its written BPM and beat spacing', async ({ page }) => {
  await page.addInitScript(() => {
    const originalCreateOscillator = AudioContext.prototype.createOscillator;
    window.__fieldnoteTickCount = 0;
    AudioContext.prototype.createOscillator = function createOscillator() {
      window.__fieldnoteTickCount += 1;
      return originalCreateOscillator.call(this);
    };
  });
  await page.goto('/');
  const score = [
    'X:1',
    'T:Half-note tempo',
    'M:4/4',
    'L:1/8',
    'Q:1/2=64',
    'K:C',
    'C8|C8|C8|',
  ].join('\n');
  await page.getByTestId('input-abc-notation').fill(score);
  await expect(page.getByTestId('text-tempo-value')).toContainText('64');
  await page.getByTestId('button-playback-start').click();
  await expect(page.getByTestId('status-playback')).toHaveText('Playing');
  await expect.poll(() => page.evaluate(() => window.__fieldnoteTickCount)).toBe(1);
  await page.waitForTimeout(600);
  expect(await page.evaluate(() => window.__fieldnoteTickCount)).toBe(1);
  await expect
    .poll(() => page.evaluate(() => window.__fieldnoteTickCount), { timeout: 1_000 })
    .toBeGreaterThan(1);
});

test('long scores auto-scroll smoothly to keep the beat marker visible', async ({ page }) => {
  await page.goto('/');
  const longScore = [
    'X:1',
    'T:Long practice score',
    'M:4/4',
    'L:1/4',
    'K:C',
    Array.from({ length: 40 }, () => 'CDEF|GABc|').join(''),
  ].join('\n');
  await page.getByTestId('input-abc-notation').fill(longScore);
  await expect(page.getByTestId('score-container').locator('svg')).toBeVisible();

  const viewport = page.getByTestId('score-viewport');
  const dimensions = await viewport.evaluate((element) => ({
    content: element.scrollHeight,
    visible: element.clientHeight,
    behavior: getComputedStyle(element).scrollBehavior,
  }));
  expect(dimensions.content).toBeGreaterThan(dimensions.visible);
  expect(dimensions.behavior).toBe('smooth');
  const maxScrollTop = dimensions.content - dimensions.visible;
  await viewport.evaluate((element) => {
    element.scrollTop = element.scrollHeight;
  });
  await expect
    .poll(() => viewport.evaluate((element) => element.scrollTop))
    .toBeGreaterThan(0);
  await page.getByTestId('button-playback-start').click();
  await expect(page.getByTestId('status-playback')).toHaveText('Playing');
  await expect
    .poll(() => viewport.evaluate((element) => element.scrollTop), { timeout: 3_000 })
    .toBeLessThan(maxScrollTop);
});

test('the next score line scrolls fully left to reveal its clef', async ({ page }) => {
  await page.goto('/');
  const wrappedScore = [
    'X:1',
    'T:Wrapped practice score',
    'M:4/4',
    'L:1/4',
    'Q:1/4=280',
    'K:C',
    Array.from({ length: 8 }, () => 'CDEF|').join(''),
  ].join('\n');
  await page.getByTestId('input-abc-notation').fill(wrappedScore);
  await expect(page.getByTestId('score-container').locator('svg')).toBeVisible();
  for (let zoomStep = 0; zoomStep < 10; zoomStep += 1) {
    await page.getByTestId('button-score-zoom-in').click();
  }

  const viewport = page.getByTestId('score-viewport');
  const score = page.getByTestId('score-container');
  await expect.poll(() => viewport.evaluate((element) => element.scrollWidth - element.clientWidth))
    .toBeGreaterThan(0);
  await page.getByTestId('button-playback-start').click();
  await expect(page.getByTestId('status-playback')).toHaveText('Playing');
  await expect.poll(() => score.getAttribute('data-beat-line'), { timeout: 8_000 })
    .toBe('0');
  await expect.poll(() => viewport.evaluate((element) => element.scrollLeft), { timeout: 4_000 })
    .toBeGreaterThan(0);
  await expect.poll(
    async () => Number(await score.getAttribute('data-beat-line')),
    { timeout: 8_000 },
  ).toBeGreaterThan(0);
  const currentLineClefIsVisible = () => viewport.evaluate((element) => {
    const scoreElement = element.querySelector<HTMLElement>('[data-testid="score-container"]');
    const svg = scoreElement?.querySelector('svg');
    const line = scoreElement?.dataset.beatLine;
    if (!scoreElement || !svg || line === undefined) return false;
    const clef = svg.querySelector(`.abcjs-clef.abcjs-l${line}`);
    const clefRect = clef?.getBoundingClientRect();
    const viewportRect = element.getBoundingClientRect();
    return Boolean(clefRect)
      && clefRect!.left >= viewportRect.left
      && clefRect!.right <= viewportRect.right;
  });
  await expect.poll(currentLineClefIsVisible, { timeout: 2_500 }).toBe(true);
});

test('horizontal tracking keeps the active bar-end marker inside the viewer', async ({ page }) => {
  await page.goto('/');
  const scoreText = [
    'X:1',
    'T:Bar-end visibility',
    'M:4/4',
    'L:1/4',
    'Q:1/4=280',
    'K:C',
    Array.from({ length: 12 }, () => 'CDEF|').join(''),
  ].join('\n');
  await page.getByTestId('input-abc-notation').fill(scoreText);
  for (let zoomStep = 0; zoomStep < 10; zoomStep += 1) {
    await page.getByTestId('button-score-zoom-in').click();
  }

  const viewport = page.getByTestId('score-viewport');
  const score = page.getByTestId('score-container');
  await expect.poll(() => viewport.evaluate((element) => element.scrollWidth - element.clientWidth))
    .toBeGreaterThan(0);
  await page.getByTestId('button-playback-start').click();
  await expect.poll(() => viewport.evaluate((element) => element.scrollLeft), { timeout: 5_000 })
    .toBeGreaterThan(0);

  const currentBarIsVisible = () => page.evaluate(() => {
    const scoreElement = document.querySelector<HTMLElement>('[data-testid="score-container"]');
    const viewportElement = document.querySelector<HTMLElement>('[data-testid="score-viewport"]');
    const svg = scoreElement?.querySelector('svg');
    const line = Number(scoreElement?.dataset.beatLine);
    if (!scoreElement || !viewportElement || !svg || !Number.isFinite(line)) return false;
    const markerX = scoreElement.getBoundingClientRect().left
      + Number.parseFloat(scoreElement.style.getPropertyValue('--beat-left'));
    const viewportRect = viewportElement.getBoundingClientRect();
    const nextBar = Array.from(svg.querySelectorAll<SVGElement>(`.abcjs-bar.abcjs-l${line}`))
      .map((bar) => bar.getBoundingClientRect())
      .filter((rect) => rect.width > 0 && rect.right > markerX + 4)
      .sort((left, right) => left.left - right.left)[0];
    return Boolean(nextBar)
      && nextBar!.left >= viewportRect.left + 8
      && nextBar!.right <= viewportRect.right - 8;
  });
  await expect.poll(currentBarIsVisible, { timeout: 4_000 }).toBe(true);
});

test('vertical tracking scrolls down before the active bar leaves the viewer', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/');
  const scoreText = [
    'X:1',
    'T:Vertical tracking',
    'M:4/4',
    'L:1/4',
    'Q:1/4=280',
    'K:C',
    Array.from({ length: 12 }, () => 'CDEF|').join(''),
  ].join('\n');
  await page.getByTestId('input-abc-notation').fill(scoreText);
  await expect(page.getByTestId('score-container').locator('svg')).toBeVisible();
  const originalHeight = await page.getByTestId('score-container').evaluate(el => el.clientHeight);
  for (let zoomStep = 0; zoomStep < 10; zoomStep += 1) {
    await page.getByTestId('button-score-zoom-in').click();
  }

  const viewport = page.getByTestId('score-viewport');
  const score = page.getByTestId('score-container');
  const dimensions = await viewport.evaluate((element) => ({
    content: element.scrollHeight,
    visible: element.clientHeight,
    renderedHeight: element.querySelector('svg')!.getBoundingClientRect().height,
    unclippedHeight: element.querySelector('[data-testid="score-container"]')!.clientHeight,
    overflowY: getComputedStyle(element).overflowY,
  }));
  expect(dimensions.content).toBeGreaterThan(dimensions.visible);
  expect(dimensions.renderedHeight).toBeGreaterThan(originalHeight * 1.9);
  expect(dimensions.unclippedHeight).toBeGreaterThanOrEqual(dimensions.renderedHeight - 1);
  expect(dimensions.overflowY).toBe('scroll');
  await expect(page.getByTestId('score-vertical-thumb')).toBeVisible();
  await page.getByTestId('button-playback-start').click();
  await expect.poll(async () => Number(await score.getAttribute('data-beat-line')), { timeout: 20_000 })
    .toBe(2);
  await expect.poll(() => viewport.evaluate((element) => element.scrollTop), { timeout: 3_000 })
    .toBeGreaterThan(0);
  await expect.poll(
    () => viewport.evaluate((element) => {
      const scoreElement = element.querySelector<HTMLElement>('[data-testid="score-container"]');
      if (!scoreElement) return false;
      const dotY = scoreElement.getBoundingClientRect().top
        + Number.parseFloat(scoreElement.style.getPropertyValue('--beat-top'));
      const viewportRect = element.getBoundingClientRect();
      return scoreElement.dataset.beatLine === '2'
        && dotY >= viewportRect.top + 8 && dotY <= viewportRect.top + element.clientHeight - 8
        && dotY < scoreElement.getBoundingClientRect().bottom;
    }),
    { timeout: 3_000 },
  ).toBe(true);
});

test('beat tracking visits the opening notes after a dotted note and meter change', async ({ page }) => {
  await page.goto('/');
  const notation = [
    'R: march',
    'M: 4/4',
    'L: 1/8',
    'Q: 1/4=280',
    'K: Gmaj',
    'dd/-d/ed/- d/dB/-B/AG/-| G>GABB- B/AE/-E<D-|D>D-D/GG/- G/GA/Bd |d>B A3/4A/4-A/A/- A/BA/-A2 |',
    'z/d/d/e/-e/dd/- d/BA/-A<G |A/B/B/B/-B/AE/- E<D-Dz/B/ |[M:2/4]E/GG/- G/4G3/4A |[M:4/4]B/dd/-d/B/A GGAG |',
  ].join('\n');
  await page.getByTestId('input-abc-notation').fill(notation);
  const score = page.getByTestId('score-container');
  await expect(score.locator('svg')).toBeVisible();

  await page.evaluate(() => {
    const container = document.querySelector<HTMLElement>('[data-testid="score-container"]')!;
    (window as typeof window & { __beatNotes?: Array<Record<string, unknown>> }).__beatNotes = [];
    let lastLeft = '';
    const observer = new MutationObserver(() => {
      const left = container.style.getPropertyValue('--beat-left');
      if (!left || left === lastLeft) return;
      lastLeft = left;
      const marker = container.getBoundingClientRect().left + Number.parseFloat(left);
      const notes = Array.from(container.querySelectorAll<SVGGElement>('svg [data-name="note"]'))
        .map((note, index) => {
          const rect = note.getBoundingClientRect();
          return { index, center: rect.left + rect.width / 2 };
        });
      const nearest = notes.reduce((best, note) =>
        Math.abs(note.center - marker) < Math.abs(best.center - marker) ? note : best,
      );
      (window as typeof window & { __beatNotes?: Array<Record<string, unknown>> }).__beatNotes?.push({
        ...nearest,
        marker: Math.round(marker),
        line: container.dataset.beatLine,
        heads: container.dataset.debugBeatHeads,
      });
    });
    observer.observe(container, { attributes: true, attributeFilter: ['style'] });
  });

  await page.getByTestId('button-playback-start').click();
  await expect(page.getByTestId('status-playback')).toHaveText('Playing');
  await expect.poll(() => page.evaluate(() =>
    (window as typeof window & { __beatNotes?: Array<Record<string, unknown>> }).__beatNotes?.length ?? 0,
  ), { timeout: 20_000 }).toBeGreaterThanOrEqual(30);
  await page.getByTestId('button-playback-stop').click();
  const observedNotes = await page.evaluate(() =>
    (window as typeof window & { __beatNotes?: Array<Record<string, unknown>> }).__beatNotes ?? [],
  );
  console.log('Beat note observations:', JSON.stringify(observedNotes));
});
