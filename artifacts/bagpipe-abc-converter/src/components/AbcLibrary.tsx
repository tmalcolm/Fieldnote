import { useCallback, useEffect, useState } from 'react';
import { BookOpen, Download, FileMusic, RefreshCw } from 'lucide-react';

const LIBRARY_URL = `${import.meta.env.BASE_URL}__fieldnote/library`;

type LibraryFile = {
  name: string;
  size: number;
  modifiedAt: string;
  downloadUrl: string;
};

type LibraryResponse = {
  files: LibraryFile[];
};

type AbcLibraryProps = {
  isOfflineBuild: boolean;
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

export function AbcLibrary({ isOfflineBuild, onOpenFile }: AbcLibraryProps) {
  const [files, setFiles] = useState<LibraryFile[]>([]);
  const [loading, setLoading] = useState(isOfflineBuild);
  const [busyName, setBusyName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadLibrary = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch(LIBRARY_URL);
      if (!response.ok) throw new Error(await responseError(response));
      const result = await response.json() as LibraryResponse;
      if (!Array.isArray(result.files)) {
        throw new Error('The library returned an invalid response.');
      }
      setFiles(result.files);
      setError(null);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'The shared library could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isOfflineBuild) {
      void loadLibrary();
    } else {
      setLoading(false);
    }
  }, [isOfflineBuild, loadLibrary]);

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

  return (
    <section className="panel library-panel" data-testid="section-abc-library">
      <div className="library-header">
        <div>
          <div className="section-title"><BookOpen size={18} /> Shared ABC library</div>
          <p className="library-description">
            {isOfflineBuild
              ? 'Browse and open ABC scores shared by the computer running Fieldnote.'
              : 'The shared-folder library is available in the offline edition.'}
          </p>
        </div>
        <div className="library-actions">
          {isOfflineBuild && (
            <button
              className="btn"
              type="button"
              onClick={() => void loadLibrary()}
              disabled={loading || busyName !== null}
              data-testid="button-refresh-library"
            >
              <RefreshCw size={14} /> Refresh
            </button>
          )}
        </div>
      </div>

      <div className="library-access-note" data-testid="text-library-access">
        {isOfflineBuild
          ? 'Read-only in Fieldnote. Manage .abc files directly in the library folder on the host computer, then choose Refresh. Any device on this local network can browse and download the library.'
          : 'This preview does not access a host computer library folder. Use the offline edition to browse scores shared over a local network.'}
      </div>

      {isOfflineBuild && error && <div className="library-message library-message-error" role="alert" data-testid="status-library-error">{error}</div>}

      {!isOfflineBuild ? (
        <div className="library-empty" data-testid="status-library-unavailable">
          The Replit preview can show this screen, but local-folder sharing runs in the offline app.
        </div>
      ) : loading ? (
        <div className="library-empty" data-testid="status-library-loading">Loading the shared library…</div>
      ) : files.length === 0 ? (
        <div className="library-empty" data-testid="empty-abc-library">
          <span className="empty-mark"><FileMusic size={16} /></span>
          <div>No ABC scores are in the shared library yet. Add .abc files to the library folder on the host computer.</div>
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
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
