import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadPyodide, type PyodideInterface } from 'pyodide';
import { convertSources, type SourceFile } from '../src/lib/conversion.ts';

test('retries a failed first load with the same local score file', async () => {
  const originalFetch = globalThis.fetch;
  const fetchedUrls: string[] = [];
  globalThis.fetch = async (input: string | URL | Request) => {
    const url = String(input);
    fetchedUrls.push(url);
    return new Response('bundled converter resource');
  };

  const scoreFile = new File(['local score bytes'], 'march.bww', {
    lastModified: 123,
  });
  let localReads = 0;
  const readLocalFile = scoreFile.arrayBuffer.bind(scoreFile);
  Object.defineProperty(scoreFile, 'arrayBuffer', {
    value: async () => {
      localReads += 1;
      return readLocalFile();
    },
  });
  const source: SourceFile = { file: scoreFile, path: 'folder/march.bww' };

  const abc = 'X:1\nT:Recovered tune\nM:4/4\nL:1/8\nK:D\nDEFG';
  const pyodide = {
    FS: { mkdirTree: () => undefined, writeFile: () => undefined },
    runPythonAsync: async (code: string) =>
      code.includes('from bww_abc.converter import convert') ? undefined : abc,
  } as unknown as PyodideInterface;

  let attempts = 0;
  const loader: typeof loadPyodide = async () => {
    attempts += 1;
    if (attempts === 1) throw new TypeError('simulated network failure');
    return pyodide;
  };

  try {
    const failed = await convertSources([source], undefined, loader);
    assert.equal(failed.length, 1);
    assert.equal(failed[0].loadError, true);
    assert.match(failed[0].error ?? '', /check your internet connection and retry/i);
    assert.match(failed[0].error ?? '', /remain on this device/i);
    assert.equal(localReads, 0, 'the file is not read until the engine is ready');

    const retried = await convertSources([source], undefined, loader);
    assert.equal(attempts, 2, 'a failed engine initialization is attempted again');
    assert.equal(retried.length, 1);
    assert.equal(retried[0].loadError, undefined);
    assert.equal(retried[0].abc, abc);
    assert.equal(source.file, scoreFile, 'retry uses the original selected File object');
    assert.equal(localReads, 1, 'the selected file is read locally during conversion');
    assert.ok(fetchedUrls.length > 0, 'the bundled converter resources were loaded');
    assert.ok(
      fetchedUrls.every((url) => !url.includes('march.bww')),
      'no network request contains the selected score file',
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('retries when a bundled converter asset fails with the same local score file', async () => {
  const { convertSources: convertWithFreshCache } = await import(
    '../src/lib/conversion.ts?bundled-asset-retry'
  );
  const originalFetch = globalThis.fetch;
  const fetchedUrls: string[] = [];
  let tokenTableFailures = 0;
  globalThis.fetch = async (input: string | URL | Request) => {
    const url = String(input);
    fetchedUrls.push(url);
    if (url.endsWith('/bww_abc/bww-tokens.json') && tokenTableFailures === 0) {
      tokenTableFailures += 1;
      return new Response('simulated bundled asset failure', { status: 503 });
    }
    return new Response('bundled converter resource');
  };

  const scoreFile = new File(['local score bytes'], 'march.bww', {
    lastModified: 456,
  });
  let localReads = 0;
  const readLocalFile = scoreFile.arrayBuffer.bind(scoreFile);
  Object.defineProperty(scoreFile, 'arrayBuffer', {
    value: async () => {
      localReads += 1;
      return readLocalFile();
    },
  });
  const source: SourceFile = { file: scoreFile, path: 'folder/march.bww' };

  const abc = 'X:1\nT:Recovered after asset failure\nM:4/4\nL:1/8\nK:D\nDEFG';
  const pyodide = {
    FS: { mkdirTree: () => undefined, writeFile: () => undefined },
    runPythonAsync: async (code: string) =>
      code.includes('from bww_abc.converter import convert') ? undefined : abc,
  } as unknown as PyodideInterface;

  let loaderAttempts = 0;
  const loader: typeof loadPyodide = async () => {
    loaderAttempts += 1;
    return pyodide;
  };

  try {
    const failed = await convertWithFreshCache([source], undefined, loader);
    assert.equal(failed.length, 1);
    assert.equal(failed[0].loadError, true);
    assert.equal(tokenTableFailures, 1, 'the bundled token table fails once');
    assert.equal(localReads, 0, 'the file is not read until all bundled assets load');

    const retried = await convertWithFreshCache([source], undefined, loader);
    assert.equal(loaderAttempts, 2, 'the failed bundled-asset initialization is retried');
    assert.equal(retried.length, 1);
    assert.equal(retried[0].loadError, undefined);
    assert.equal(retried[0].abc, abc);
    assert.equal(source.file, scoreFile, 'retry uses the original selected File object');
    assert.equal(localReads, 1, 'the selected file is read locally during conversion');
    assert.ok(
      fetchedUrls.every((url) => !url.includes('march.bww')),
      'no network request contains the selected score file',
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('keeps Python stderr warnings when a score conversion fails', async () => {
  const { convertSources: convertWithFreshCache } = await import(
    '../src/lib/conversion.ts?score-failure-warnings'
  );
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response('bundled converter resource');

  let stderr: ((message: string) => void) | undefined;
  const pyodide = {
    FS: { mkdirTree: () => undefined, writeFile: () => undefined },
    runPythonAsync: async (code: string) => {
      if (!code.startsWith('convert(')) return undefined;
      stderr?.('warning: score contains an unsupported ornament');
      throw new Error('simulated conversion failure');
    },
  } as unknown as PyodideInterface;
  const loader: typeof loadPyodide = async (options) => {
    stderr = options.stderr;
    return pyodide;
  };

  try {
    const [result] = await convertWithFreshCache(
      [{ file: new File(['score bytes'], 'failure.bww'), path: 'failure.bww' }],
      undefined,
      loader,
    );

    assert.equal(result.error, 'simulated conversion failure');
    assert.deepEqual(result.warnings, [
      'warning: score contains an unsupported ornament',
    ]);
    assert.equal(result.loadError, undefined, 'the initialized engine did not fail to load');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('returns format errors for unsupported files without loading the engine', async () => {
  const originalFetch = globalThis.fetch;
  const fetchedUrls: string[] = [];
  let loaderCalls = 0;
  globalThis.fetch = async (input: string | URL | Request) => {
    fetchedUrls.push(String(input));
    return new Response('unexpected bundled converter resource');
  };

  const sources: SourceFile[] = [
    { file: new File(['readme'], 'readme.txt'), path: 'folder/readme.txt' },
    { file: new File(['image'], 'cover.png'), path: 'folder/cover.png' },
  ];
  const loader: typeof loadPyodide = async () => {
    loaderCalls += 1;
    throw new Error('the engine should not be initialized');
  };

  try {
    const results = await convertSources(sources, undefined, loader);

    assert.equal(results.length, sources.length);
    assert.deepEqual(
      results.map(({ sourcePath, error }) => ({ sourcePath, error })),
      sources.map(({ path }) => ({
        sourcePath: path,
        error: 'Only .bmw and .bww input files are supported.',
      })),
    );
    assert.equal(loaderCalls, 0, 'unsupported files do not initialize Pyodide');
    assert.deepEqual(fetchedUrls, [], 'unsupported files do not fetch bundled resources');
  } finally {
    globalThis.fetch = originalFetch;
  }
});
