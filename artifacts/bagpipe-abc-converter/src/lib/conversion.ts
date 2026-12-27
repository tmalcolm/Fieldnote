import { zipSync } from 'fflate';
import { loadPyodide, version as pyodideVersion, type PyodideInterface } from 'pyodide';

export type SourceFile = {
  file: File;
  path: string;
};

export type ConvertedTune = {
  id: string;
  sourcePath: string;
  outputPath: string;
  title: string;
  abc: string;
  warnings: string[];
  error?: string;
  loadError?: boolean;
};

type ConsolidationResult = {
  tunes: ConvertedTune[];
  removed: ConvertedTune[];
};

const CONVERTER_FILES = [
  'bww_abc/__init__.py',
  'bww_abc/converter.py',
  'bww_abc/grace_notes.py',
  'bww_abc/bww-tokens.json',
] as const;

const PYTHON_WORKDIR = '/bagpipe_converter';
const APP_BASE_URL = `${import.meta.env?.BASE_URL?.replace(/\/?$/, '/') ?? '/'}`;
const IS_OFFLINE_BUILD = import.meta.env?.MODE === 'offline';
const PYODIDE_INDEX_URL = IS_OFFLINE_BUILD
  ? `${APP_BASE_URL}pyodide/`
  : `https://cdn.jsdelivr.net/pyodide/v${pyodideVersion}/full/`;
const PUBLIC_CONVERTER_URL = `${APP_BASE_URL}converter/`;
const CONVERTER_LOAD_ERROR = IS_OFFLINE_BUILD
  ? 'The local conversion engine could not load. Restart the offline launcher and retry; your selected source files remain on this device.'
  : 'The conversion engine could not load. Check your internet connection and retry; your selected source files remain on this device.';

let pyodidePromise: Promise<PyodideInterface> | undefined;
let pythonStderr = '';
let conversionQueue: Promise<void> = Promise.resolve();

function getPyodide(loader: typeof loadPyodide = loadPyodide): Promise<PyodideInterface> {
  if (!pyodidePromise) {
    pyodidePromise = initializePyodide(loader).catch((error: unknown) => {
      pyodidePromise = undefined;
      throw error;
    });
  }

  return pyodidePromise;
}

async function initializePyodide(
  loader: typeof loadPyodide = loadPyodide,
): Promise<PyodideInterface> {
  const pyodide = await loader({
    indexURL: PYODIDE_INDEX_URL,
    stdout: () => undefined,
    stderr: (message) => {
      pythonStderr += message;
    },
  });

  const packagePath = `${PYTHON_WORKDIR}/bww_abc`;
  pyodide.FS.mkdirTree(packagePath);

  for (const relativePath of CONVERTER_FILES) {
    const response = await fetch(`${PUBLIC_CONVERTER_URL}${relativePath}`);
    if (!response.ok) {
      throw new Error(`The bundled conversion engine could not be loaded (${response.status}).`);
    }

    const source = await response.text();
    pyodide.FS.writeFile(
      `${PYTHON_WORKDIR}/${relativePath}`,
      new TextEncoder().encode(source),
    );
  }

  await pyodide.runPythonAsync(
    `import sys\nsys.path.insert(0, ${JSON.stringify(PYTHON_WORKDIR)})\nfrom bww_abc.converter import convert`,
  );

  return pyodide;
}

function decodeScore(bytes: Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

function getBasename(path: string): string {
  return path.split(/[\\/]/).filter(Boolean).pop() ?? 'untitled';
}

function safeRelativePath(path: string): string {
  return path
    .replace(/[\\\u2215\u2044\uFF0F\u29F8]/g, '/')
    .split('/')
    .flatMap((part, index) => {
      const normalized = part.trim();
      if (
        !normalized ||
        normalized === '.' ||
        /^\.{2}[. ]*$/.test(normalized)
      ) {
        return [];
      }

      // A drive prefix is absolute on Windows; colons can also name alternate
      // data streams there, so neither belongs in an archive path component.
      const withoutDrive = index === 0 ? normalized.replace(/^[a-z]:/i, '') : normalized;
      const safePart = withoutDrive.replace(/:/g, '');
      return safePart && safePart !== '.' && safePart !== '..' ? [safePart] : [];
    })
    .join('/');
}

function getOutputPath(sourcePath: string): string {
  const safePath = safeRelativePath(sourcePath);
  const slash = safePath.lastIndexOf('/');
  const directory = slash >= 0 ? safePath.slice(0, slash + 1) : '';
  const filename = slash >= 0 ? safePath.slice(slash + 1) : safePath;
  const stem = filename.replace(/\.(bmw|bww)$/i, '');
  return `${directory}${stem || 'tune'}.abc`;
}

function getTitle(abc: string, fallback: string): string {
  const title = abc.match(/^T:(.*)$/m)?.[1]?.trim();
  return title || fallback.replace(/\.(bmw|bww)$/i, '') || 'Untitled tune';
}

function isSupportedSource(source: SourceFile): boolean {
  return /\.(bmw|bww)$/i.test(source.path || source.file.name);
}

function unsupportedFormatResult(source: SourceFile): ConvertedTune {
  const sourcePath = safeRelativePath(source.path || source.file.name);
  const basename = getBasename(sourcePath);
  return {
    id: `${sourcePath}:${source.file.size}:${source.file.lastModified}`,
    sourcePath,
    outputPath: getOutputPath(sourcePath),
    title: basename,
    abc: '',
    warnings: [],
    error: 'Only .bmw and .bww input files are supported.',
  };
}

function uniqueOutputPaths(tunes: ConvertedTune[]): ConvertedTune[] {
  const used = new Set<string>();
  return tunes.map((tune) => {
    const original = safeRelativePath(tune.outputPath) || 'tune.abc';
    if (!used.has(original.toLowerCase())) {
      used.add(original.toLowerCase());
      return { ...tune, outputPath: original };
    }

    const slash = original.lastIndexOf('/');
    const folder = slash >= 0 ? original.slice(0, slash + 1) : '';
    const filename = slash >= 0 ? original.slice(slash + 1) : original;
    const stem = filename.replace(/\.abc$/i, '');
    let suffix = 2;
    let candidate = `${folder}${stem} (${suffix}).abc`;
    while (used.has(candidate.toLowerCase())) {
      suffix += 1;
      candidate = `${folder}${stem} (${suffix}).abc`;
    }
    used.add(candidate.toLowerCase());
    return { ...tune, outputPath: candidate };
  });
}

async function convertOne(
  pyodide: PyodideInterface,
  source: SourceFile,
): Promise<ConvertedTune> {
  const sourcePath = safeRelativePath(source.path || source.file.name);
  const basename = getBasename(sourcePath);
  const id = `${sourcePath}:${source.file.size}:${source.file.lastModified}`;
  const outputPath = getOutputPath(sourcePath);

  try {
    const text = decodeScore(new Uint8Array(await source.file.arrayBuffer()));
    pythonStderr = '';
    const abc = await pyodide.runPythonAsync(
      `convert(${JSON.stringify(text)}, filename=${JSON.stringify(basename)})`,
    );
    const warnings = pythonStderr
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);

    if (typeof abc !== 'string' || !abc.includes('\nK:')) {
      throw new Error('The file did not produce a valid ABC tune.');
    }

    return {
      id,
      sourcePath,
      outputPath,
      title: getTitle(abc, basename),
      abc,
      warnings,
    };
  } catch (error) {
    return {
      id,
      sourcePath,
      outputPath,
      title: basename.replace(/\.(bmw|bww)$/i, ''),
      abc: '',
      warnings: pythonStderr
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean),
      error: error instanceof Error ? error.message : 'This score could not be converted.',
    };
  }
}

export function convertSources(
  sources: SourceFile[],
  onProgress?: (done: number, total: number) => void,
  loader: typeof loadPyodide = loadPyodide,
): Promise<ConvertedTune[]> {
  const run = conversionQueue.then(async () => {
    const candidates = sources.filter(isSupportedSource);
    const resultsBySource = new Map<SourceFile, ConvertedTune>();
    for (const source of sources) {
      if (!isSupportedSource(source)) {
        resultsBySource.set(source, unsupportedFormatResult(source));
      }
    }

    onProgress?.(0, candidates.length);

    if (candidates.length === 0) {
      return sources.map((source) => resultsBySource.get(source)!);
    }

    let pyodide: PyodideInterface;
    try {
      pyodide = await getPyodide(loader);
    } catch {
      for (const source of candidates) {
        resultsBySource.set(source, {
          id: `${source.path}:${source.file.size}:${source.file.lastModified}`,
          sourcePath: safeRelativePath(source.path || source.file.name),
          outputPath: getOutputPath(source.path || source.file.name),
          title: getBasename(source.path || source.file.name),
          abc: '',
          warnings: [],
          error: CONVERTER_LOAD_ERROR,
          loadError: true,
        });
      }
      return sources.map((source) => resultsBySource.get(source)!);
    }

    let completed = 0;
    for (const source of candidates) {
      const result = await convertOne(pyodide, source);
      resultsBySource.set(source, result);
      completed += 1;
      onProgress?.(completed, candidates.length);
    }

    return uniqueOutputPaths(sources.map((source) => resultsBySource.get(source)!));
  });

  conversionQueue = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

function normalizedMusic(abc: string): string {
  const lines = abc.split(/\r?\n/);
  const keyLines = lines.filter((line) => /^(?:M|L|K):/.test(line.trim()));
  const keyIndex = lines.findIndex((line) => /^K:/.test(line.trim()));
  const music = keyIndex >= 0 ? lines.slice(keyIndex + 1) : lines;
  const body = music
    .filter((line) => !line.trimStart().startsWith('%'))
    .join('')
    .replace(/\s+/g, '');
  return `${keyLines.join('').replace(/\s+/g, '')}|${body}`;
}

export function consolidateTunes(tunes: ConvertedTune[]): ConsolidationResult {
  const seen = new Set<string>();
  const unique: ConvertedTune[] = [];
  const removed: ConvertedTune[] = [];

  for (const tune of tunes) {
    if (tune.error || !tune.abc.trim()) {
      unique.push(tune);
      continue;
    }

    const fingerprint = normalizedMusic(tune.abc);
    if (seen.has(fingerprint)) {
      removed.push(tune);
    } else {
      seen.add(fingerprint);
      unique.push(tune);
    }
  }

  return { tunes: unique, removed };
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function successfulTunes(tunes: ConvertedTune[]): ConvertedTune[] {
  return tunes.filter((tune) => !tune.error && tune.abc.trim());
}

export async function downloadSeparateZip(tunes: ConvertedTune[]): Promise<void> {
  const entries = uniqueOutputPaths(successfulTunes(tunes));
  if (entries.length === 0) {
    throw new Error('There are no successful conversions to download.');
  }

  const archive: Record<string, Uint8Array> = {};
  for (const tune of entries) {
    archive[tune.outputPath] = new TextEncoder().encode(tune.abc);
  }

  const zipped = zipSync(archive, { level: 6 });
  downloadBlob(new Blob([zipped], { type: 'application/zip' }), 'bagpipe-abc-files.zip');
}

export function downloadCollection(tunes: ConvertedTune[]): void {
  const entries = successfulTunes(tunes);
  if (entries.length === 0) {
    throw new Error('There are no successful conversions to download.');
  }

  const collection = entries
    .map((tune, index) =>
      tune.abc.replace(/^X:\s*\d+/m, `X:${index + 1}`).trim(),
    )
    .join('\n\n');
  const content = `%abc-2.2\n% Bagpipe ABC collection\n\n${collection}\n`;

  downloadBlob(
    new Blob([content], { type: 'text/vnd.abc;charset=utf-8' }),
    'bagpipe-abc-collection.abc',
  );
}
