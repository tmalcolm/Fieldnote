import assert from 'node:assert/strict';
import { test } from 'node:test';
import { unzipSync } from 'fflate';
import { loadPyodide, type PyodideInterface } from 'pyodide';
import {
  convertSources,
  downloadCollection,
  downloadSeparateZip,
  type SourceFile,
} from '../src/lib/conversion.ts';

test('keeps same-named tunes from different folders in both downloads', async () => {
  const originalFetch = globalThis.fetch;
  const originalDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const originalCreateObjectURL = Object.getOwnPropertyDescriptor(URL, 'createObjectURL');
  const originalRevokeObjectURL = Object.getOwnPropertyDescriptor(URL, 'revokeObjectURL');
  const fetchedUrls: string[] = [];
  const downloads: Blob[] = [];
  const abcByFolder = {
    north: 'X:1\nT:North March\nM:4/4\nL:1/8\nK:D\nDEFGABcd',
    south: 'X:1\nT:South March\nM:4/4\nL:1/8\nK:G\nGABcdefg',
  };

  globalThis.fetch = async (input: string | URL | Request) => {
    fetchedUrls.push(String(input));
    return new Response('bundled converter resource');
  };
  Object.defineProperty(URL, 'createObjectURL', {
    configurable: true,
    value: (blob: Blob) => {
      downloads.push(blob);
      return `blob:test-${downloads.length}`;
    },
  });
  Object.defineProperty(URL, 'revokeObjectURL', {
    configurable: true,
    value: () => undefined,
  });
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: {
      body: { append: () => undefined },
      createElement: () => ({
        download: '',
        href: '',
        style: {},
        click: () => undefined,
        remove: () => undefined,
      }),
    },
  });
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: { setTimeout: () => 0 },
  });

  const pyodide = {
    FS: { mkdirTree: () => undefined, writeFile: () => undefined },
    runPythonAsync: async (code: string) => {
      if (!code.startsWith('convert(')) return undefined;
      return code.includes('north score') ? abcByFolder.north : abcByFolder.south;
    },
  } as unknown as PyodideInterface;
  const loader: typeof loadPyodide = async () => pyodide;
  const sources: SourceFile[] = [
    { file: new File(['north score'], 'march.bww'), path: 'north/march.bww' },
    { file: new File(['south score'], 'march.bww'), path: 'south/march.bww' },
  ];

  try {
    const tunes = await convertSources(sources, undefined, loader);

    assert.equal(tunes.length, 2);
    assert.ok(tunes.every((tune) => !tune.error), 'both scores convert successfully');
    assert.deepEqual(tunes.map((tune) => tune.outputPath), [
      'north/march.abc',
      'south/march.abc',
    ]);
    assert.deepEqual(tunes.map((tune) => tune.abc), [
      abcByFolder.north,
      abcByFolder.south,
    ]);

    await downloadSeparateZip(tunes);
    assert.equal(downloads.length, 1);
    const archive = unzipSync(new Uint8Array(await downloads[0].arrayBuffer()));
    assert.deepEqual(Object.keys(archive).sort(), [
      'north/march.abc',
      'south/march.abc',
    ]);
    assert.equal(new TextDecoder().decode(archive['north/march.abc']), abcByFolder.north);
    assert.equal(new TextDecoder().decode(archive['south/march.abc']), abcByFolder.south);

    downloadCollection(tunes);
    assert.equal(downloads.length, 2);
    const collection = await downloads[1].text();
    assert.match(collection, /X:1\nT:North March/);
    assert.match(collection, /X:2\nT:South March/);
    assert.match(collection, /DEFGABcd/);
    assert.match(collection, /GABcdefg/);
    assert.ok(fetchedUrls.length > 0, 'the bundled converter resources were loaded');
  } finally {
    globalThis.fetch = originalFetch;
    if (originalDocument) {
      Object.defineProperty(globalThis, 'document', originalDocument);
    } else {
      Reflect.deleteProperty(globalThis, 'document');
    }
    if (originalWindow) {
      Object.defineProperty(globalThis, 'window', originalWindow);
    } else {
      Reflect.deleteProperty(globalThis, 'window');
    }
    if (originalCreateObjectURL) {
      Object.defineProperty(URL, 'createObjectURL', originalCreateObjectURL);
    } else {
      Reflect.deleteProperty(URL, 'createObjectURL');
    }
    if (originalRevokeObjectURL) {
      Object.defineProperty(URL, 'revokeObjectURL', originalRevokeObjectURL);
    } else {
      Reflect.deleteProperty(URL, 'revokeObjectURL');
    }
  }
});
