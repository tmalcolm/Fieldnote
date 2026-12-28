import assert from 'node:assert/strict';
import test from 'node:test';
import { getBarAnchoredBeatTimes } from '../src/lib/beat-grid.ts';

// Times are in eighth notes x 100; a beat is a quarter (200) and a 4/4 bar is 800.
const events = (barStarts: number[], end: number) => [
  ...barStarts.map((milliseconds) => ({ milliseconds, measureStart: true })),
  { milliseconds: end },
];

test('restarts the beat at the bar after a short bar', () => {
  assert.deepEqual(
    getBarAnchoredBeatTimes(events([0, 750], 1550), 200, 800),
    [0, 200, 400, 600, 750, 950, 1150, 1350],
  );
});

test('counts a pickup backwards from the first full bar', () => {
  assert.deepEqual(getBarAnchoredBeatTimes(events([0, 100], 900), 200, 800), [100, 300, 500, 700]);
  assert.deepEqual(getBarAnchoredBeatTimes(events([0, 300], 700), 200, 800), [100, 300, 500]);
});

test('does not double-tick around long bars or split bars', () => {
  assert.deepEqual(
    getBarAnchoredBeatTimes(events([0, 850], 1250), 200, 800),
    [0, 200, 400, 600, 850, 1050],
  );
  assert.deepEqual(
    getBarAnchoredBeatTimes(events([0, 700, 800], 1200), 200, 800),
    [0, 200, 400, 600, 800, 1000],
  );
});
