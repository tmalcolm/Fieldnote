import assert from 'node:assert/strict';
import test from 'node:test';
import { splitAbcTunebook } from '../src/lib/abc-tunebook.ts';

test('splits a tunebook by X fields and keeps its preamble with the first tune', () => {
  const abc = [
    '% collection note',
    'X: 4',
    'T:First',
    'K:C',
    'CDEF|',
    'X: 12',
    'T:Second',
    'K:G',
    'GABc|',
  ].join('\n');
  const tunes = splitAbcTunebook(abc);

  assert.equal(tunes.length, 2);
  assert.equal(tunes[0].reference, '4');
  assert.equal(tunes[0].text, abc.slice(0, tunes[1].start));
  assert.match(tunes[0].text, /^% collection note\nX: 4/m);
  assert.equal(tunes[1].reference, '12');
  assert.equal(tunes[1].text, abc.slice(tunes[1].start));
});

test('treats notation without X fields as one tune', () => {
  const abc = 'T:Standalone\nK:C\nCDEF|';
  assert.deepEqual(splitAbcTunebook(abc), [
    { reference: '1', start: 0, end: abc.length, text: abc },
  ]);
});

test('returns no tune for blank notation', () => {
  assert.deepEqual(splitAbcTunebook('  \n'), []);
});
