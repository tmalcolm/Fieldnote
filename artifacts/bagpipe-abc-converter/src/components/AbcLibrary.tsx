import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import { BookOpen, Download, FileMusic, Plus, RefreshCw, Trash2 } from 'lucide-react';

const LIBRARY_URL = `${import.meta.env.BASE_URL}__fieldnote/library`;
const MAX_FILE_SIZE = 10 * 1024 * 1024;

type LibraryFile = {
  name: string;
  size: number;
  modifiedAt: string;
  downloadUrl: string;
};

type LibraryResponse = {
  files: LibraryFile[];
  canManage: boolean;
};

type AbcLibraryProps = {
  onOpenFile: (name: string, content: string) => void;
};

function getFileUrl(name: string) {
  return `${LIBRARY_URL}/file?name=${encodeURIComponent(name)}`;
}

function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

async function responseError(response: Response) {
  const message = (await response.text()).trim();
  return message || `The request failed (${response.status}).`;
}

export function AbcLibrary({ onOpenFile }: AbcLibraryProps) {
  const [files, setFiles] = useState<LibraryFile[]>([]);
  const [canManage, setCanManage] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busyName, setBusyName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const loadLibrary = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch(LIBRARY_URL);
      if (!response.ok) throw new Error(await responseError(response));
      const result = await response.json() as LibraryResponse;
      if (!Array.isArray(result.files) || typeof result.canManage !== 'boolean') {
        throw new Error('The library returned an invalid response.');
      }
      setFiles(result.files);
      setCanManage(result.canManage);
      setError(null);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'The shared library could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadLibrary();
  }, [loadLibrary]);

  const onFilesSelected = async (event: ChangeEvent<HTMLInputElement>) => {
    const chosenFiles = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = '';
    if (!chosenFiles.length) return;

    setNotice(null);
    setError(null);
    setBusyName('__uploading__');
    let addedCount = 0;
    const failures: string[] = [];

    for (const file of chosenFiles) {
      if (!file.name.toLowerCase().endsWith('.abc')) {
        failures.push(`${file.name}: choose an .abc file.`);
        continue;
      }
      if (file.size > MAX_FILE_SIZE) {
        failures.push(`${file.name}: ABC files must be 10 MB or smaller.`);
        continue;
      }
      try {
        const response = await fetch(getFileUrl(file.name), {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain; charset=utf-8' },
          body: file,
        });
        if (!response.ok) {
          failures.push(`${file.name}: ${await responseError(response)}`);
          continue;
        }
        addedCount += 1;
      } catch {
        failures.push(`${file.name}: could not connect to the library.`);
      }
    }

    await loadLibrary();
    setBusyName(null);
    if (addedCount > 0) {
      setNotice(`${addedCount} ABC file${addedCount === 1 ? '' : 's'} added to the shared library.`);
    }
    if (failures.length > 0) setError(failures.join(' '));
  };

  const openFile = async (file: LibraryFile) => {
    setBusyName(file.name);
    setError(null);
    try {
      const response = await fetch(getFileUrl(file.name));
      if (!response.ok) throw new Error(await responseError(response));
      const content = await response.text();
      if (!content.trim()) throw new Error('This library file is empty.');
      onOpenFile(file.name, content);
    } catch (openError) {
      setError(openError instanceof Error ? openError.message : 'The ABC file could not be opened.');
    } finally {
      setBusyName(null);
    }
  };

  const removeFile = async (file: LibraryFile) => {
    if (!window.confirm(`Remove “${file.name}” from the shared library?`)) return;
    setBusyName(file.name);
    setNotice(null);
    setError(null);
    try {
      const response = await fetch(getFileUrl(file.name), { method: 'DELETE' });
      if (!response.ok) throw new Error(await responseError(response));
      setNotice(`${file.name} was removed from the shared library.`);
      await loadLibrary();
    } catch (removeError) {
      setError(removeError instanceof Error ? removeError.message : 'The ABC file could not be removed.');
    } finally {
      setBusyName(null);
    }
  };

  return (
    <section className="panel library-panel" data-testid="section-abc-library">
      <div className="library-header">
        <div>
          <div className="section-title"><BookOpen size={18} /> Shared ABC library</div>
          <p className="library-description">Browse and open ABC scores shared by the computer running Fieldnote.</p>
        </div>
        <div className="library-actions">
          {canManage && (
            <>
              <input
                ref={inputRef}
                type="file"
                accept=".abc,text/plain"
                multiple
                hidden
                onChange={onFilesSelected}
                data-testid="input-library-files"
              />
              <button
                className="btn btn-primary"
                type="button"
                onClick={() => inputRef.current?.click()}
                disabled={loading || busyName !== null}
                data-testid="button-add-library-files"
              >
                <Plus size={14} /> Add ABC files
              </button>
            </>
          )}
          <button
            className="btn"
            type="button"
            onClick={() => void loadLibrary()}
            disabled={loading || busyName !== null}
            data-testid="button-refresh-library"
          >
            <RefreshCw size={14} /> Refresh
          </button>
        </div>
      </div>

      <div className="library-access-note" data-testid="text-library-access">
        {canManage
          ? 'This computer can add and remove files. Any device on this local network can browse and download the library.'
          : 'Read-only access: any device on this local network can browse and download these files. Pairing is not required.'}
      </div>

      {error && <div className="library-message library-message-error" role="alert" data-testid="status-library-error">{error}</div>}
      {notice && <div className="library-message library-message-success" role="status" data-testid="status-library-notice">{notice}</div>}

      {loading ? (
        <div className="library-empty" data-testid="status-library-loading">Loading the shared library…</div>
      ) : files.length === 0 ? (
        <div className="library-empty" data-testid="empty-abc-library">
          <span className="empty-mark"><FileMusic size={16} /></span>
          <div>{canManage ? 'No ABC scores yet. Add files from this computer to share them.' : 'No ABC scores have been added to the shared library yet.'}</div>
        </div>
      ) : (
        <div className="library-list" data-testid="list-abc-library">
          {files.map((file) => (
            <div className="library-row" key={file.name} data-testid={`row-library-${file.name}`}>
              <span className="file-glyph"><FileMusic size={16} /></span>
              <div className="library-file-info">
                <div className="source-name" title={file.name}>{file.name}</div>
                <div className="library-file-meta">
                  {formatSize(file.size)} · Updated {new Date(file.modifiedAt).toLocaleDateString()}
                </div>
              </div>
              <div className="library-file-actions">
                <button
                  className="btn"
                  type="button"
                  onClick={() => void openFile(file)}
                  disabled={busyName !== null}
                  data-testid={`button-open-library-${file.name}`}
                >
                  Open
                </button>
                <a
                  className="btn"
                  href={getFileUrl(file.name)}
                  download={file.name}
                  data-testid={`link-download-library-${file.name}`}
                >
                  <Download size={13} /> Download
                </a>
                {canManage && (
                  <button
                    className="btn btn-danger"
                    type="button"
                    onClick={() => void removeFile(file)}
                    disabled={busyName !== null}
                    data-testid={`button-remove-library-${file.name}`}
                  >
                    <Trash2 size={13} /> Remove
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
