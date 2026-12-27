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
    branch: 'X:1\nT:Branch March\nM:4/4\nL:1/8\nK:A\nABcdefga',
    drive: 'X:1\nT:Drive March\nM:4/4\nL:1/8\nK:F\nFGABcdef',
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
      if (code.includes('north score')) return abcByFolder.north;
      if (code.includes('south score')) return abcByFolder.south;
      if (code.includes('nested score')) return abcByFolder.branch;
      return abcByFolder.drive;
    },
  } as unknown as PyodideInterface;
  const loader: typeof loadPyodide = async () => pyodide;
  const sources: SourceFile[] = [
    { file: new File(['north score'], 'march.bww'), path: 'north/march.bww' },
    { file: new File(['south score'], 'march.bww'), path: 'south/march.bww' },
    {
      file: new File(['nested score'], 'march.bww'),
      path: '../safe∕branch\\nested//march.bww',
    },
    {
      file: new File(['drive score'], 'march.bww'),
      path: 'C:\\safe\\drive\\march.bww',
    },
  ];

  try {
    const tunes = await convertSources(sources, undefined, loader);

    assert.equal(tunes.length, 4);
    assert.ok(tunes.every((tune) => !tune.error), 'all scores convert successfully');
    assert.deepEqual(tunes.map((tune) => tune.outputPath), [
      'north/march.abc',
      'south/march.abc',
      'safe/branch/nested/march.abc',
      'safe/drive/march.abc',
    ]);
    assert.deepEqual(tunes.map((tune) => tune.abc), [
      abcByFolder.north,
      abcByFolder.south,
      abcByFolder.branch,
      abcByFolder.drive,
    ]);

    await downloadSeparateZip(tunes);
    assert.equal(downloads.length, 1);
    const archive = unzipSync(new Uint8Array(await downloads[0].arrayBuffer()));
    assert.deepEqual(Object.keys(archive).sort(), [
      'north/march.abc',
      'safe/branch/nested/march.abc',
      'safe/drive/march.abc',
      'south/march.abc',
    ]);
    for (const entryPath of Object.keys(archive)) {
      assert.ok(!entryPath.startsWith('/'), `${entryPath} stays relative`);
      assert.ok(!/^[a-z]:/i.test(entryPath), `${entryPath} has no drive prefix`);
      assert.ok(!entryPath.includes('\\'), `${entryPath} uses ZIP separators`);
      assert.ok(
        entryPath.split('/').every((segment) => segment !== '..'),
        `${entryPath} contains no parent-directory segments`,
      );
    }
    assert.equal(new TextDecoder().decode(archive['north/march.abc']), abcByFolder.north);
    assert.equal(new TextDecoder().decode(archive['south/march.abc']), abcByFolder.south);

    await downloadSeparateZip([
      { ...tunes[0], outputPath: '.. /archive\\safe//march.abc' },
    ]);
    const sanitizedArchive = unzipSync(
      new Uint8Array(await downloads[1].arrayBuffer()),
    );
    assert.deepEqual(Object.keys(sanitizedArchive), ['archive/safe/march.abc']);
    assert.equal(
      new TextDecoder().decode(sanitizedArchive['archive/safe/march.abc']),
      tunes[0].abc,
    );

    downloadCollection(tunes);
    assert.equal(downloads.length, 3);
    const collection = await downloads[2].text();
    assert.match(collection, /X:1\nT:North March/);
    assert.match(collection, /X:2\nT:South March/);
    assert.match(collection, /DEFGABcd/);
    assert.match(collection, /GABcdefg/);

    const failedTune = {
      ...tunes[0],
      id: 'failed-score',
      sourcePath: 'failed/score.bww',
      outputPath: 'failed/score.abc',
      title: 'Failed Score',
      abc: '',
      error: 'This score could not be converted.',
    };
    const mixedTunes = [tunes[0], failedTune, tunes[1]];

    await downloadSeparateZip(mixedTunes);
    assert.equal(downloads.length, 4);
    const mixedArchive = unzipSync(
      new Uint8Array(await downloads[3].arrayBuffer()),
    );
    assert.deepEqual(Object.keys(mixedArchive).sort(), [
      'north/march.abc',
      'south/march.abc',
    ]);
    assert.equal(
      new TextDecoder().decode(mixedArchive['north/march.abc']),
      abcByFolder.north,
    );
    assert.equal(
      new TextDecoder().decode(mixedArchive['south/march.abc']),
      abcByFolder.south,
    );
    assert.ok(!Object.keys(mixedArchive).some((path) => path.includes('failed')));

    downloadCollection(mixedTunes);
    assert.equal(downloads.length, 5);
    const mixedCollection = await downloads[4].text();
    assert.match(mixedCollection, /X:1\nT:North March/);
    assert.match(mixedCollection, /X:2\nT:South March/);
    assert.match(mixedCollection, /DEFGABcd/);
    assert.match(mixedCollection, /GABcdefg/);
    assert.doesNotMatch(mixedCollection, /Failed Score|This score could not be converted/);

    const noSuccessfulTunes = [failedTune, { ...tunes[0], abc: '  ' }];
    await assert.rejects(
      downloadSeparateZip(noSuccessfulTunes),
      /There are no successful conversions to download\./,
    );
    assert.throws(
      () => downloadCollection(noSuccessfulTunes),
      /There are no successful conversions to download\./,
    );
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
