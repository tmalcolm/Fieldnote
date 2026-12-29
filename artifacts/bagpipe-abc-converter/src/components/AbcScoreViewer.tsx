import { type ChangeEvent, type RefObject, useEffect, useRef, useState } from 'react';
import { Activity, CircleAlert, CirclePause, CirclePlay, CircleStop, FileMusic, FileUp, Minus, Plus, Printer, Save as SaveIcon, Volume2 } from 'lucide-react';
import * as ScrollArea from '@radix-ui/react-scroll-area';
import type { AbcTuneSection } from '@/lib/abc-tunebook';
import './abc-score-viewer.css';

type AbcScoreViewerProps = {
  abcText: string;
  onAbcTextChange: (value: string) => void;
  onAbcFileLoad: (value: string) => void;
  onSourceFileConvert: (file: File) => Promise<string>;
  tunebook: AbcTuneSection[];
  selectedTuneIndex: number;
  onSelectTune: (index: number) => void;
  scoreContainerRef: RefObject<HTMLDivElement | null>;
  bpm: number;
  onBpmChange: (value: number) => void;
  playbackState: 'stopped' | 'playing' | 'paused';
  onStart: () => void;
  onPause: () => void;
  onStop: () => void;
  renderError: string | null;
};

function getAbcFilename(abcText: string) {
  const title = abcText.match(/^\s*T:\s*(.+)$/m)?.[1] ?? 'fieldnote-score';
  const safeTitle = title
    .normalize('NFC')
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '-')
    .replace(/\s+/g, ' ')
    .replace(/[. ]+$/g, '')
    .trim();
  const usableTitle = safeTitle && !/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(safeTitle)
    ? safeTitle
    : 'fieldnote-score';
  return `${usableTitle}.abc`;
}

export function AbcScoreViewer({
  abcText,
  onAbcTextChange,
  onAbcFileLoad,
  onSourceFileConvert,
  tunebook,
  selectedTuneIndex,
  onSelectTune,
  scoreContainerRef,
  bpm,
  onBpmChange,
  playbackState,
  onStart,
  onPause,
  onStop,
  renderError,
}: AbcScoreViewerProps) {
  const hasScoreText = abcText.trim().length > 0;
  const boundedBpm = Math.min(280, Math.max(20, bpm));
  const [scoreZoom, setScoreZoom] = useState(100);
  const abcFileInputRef = useRef<HTMLInputElement>(null);
  const notationTextareaRef = useRef<HTMLTextAreaElement>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [isOpeningFile, setIsOpeningFile] = useState(false);
  const [openingFileStatus, setOpeningFileStatus] = useState<string | null>(null);
  const selectedTune = tunebook[selectedTuneIndex];
  const selectedTuneLineIndex = selectedTune
    ? abcText.slice(0, selectedTune.start).split('\n').length - 1
    : 0;
  useEffect(() => {
    const textarea = notationTextareaRef.current;
    if (!textarea || tunebook.length < 2 || !selectedTune) return;
    const lineHeight = Number.parseFloat(getComputedStyle(textarea).lineHeight) || 29;
    textarea.scrollTop = Math.max(0, (selectedTuneLineIndex - 1) * lineHeight);
  }, [selectedTuneIndex, selectedTuneLineIndex, tunebook.length]);
  const saveAbcFile = () => {
    if (!abcText.trim()) return;
    const downloadUrl = URL.createObjectURL(new Blob([abcText], { type: 'text/plain;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = downloadUrl;
    link.download = getAbcFilename(abcText);
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
  };
  const printViewerContent = (target: 'score' | 'abc') => {
    const printHost = document.createElement('main');
    printHost.className = 'fieldnote-print-content';
    if (target === 'score') {
      const svg = scoreContainerRef.current?.querySelector('svg');
      if (!svg) return;
      printHost.classList.add('fieldnote-print-content--score');
      printHost.append(svg.cloneNode(true));
    } else {
      const notation = document.createElement('pre');
      notation.textContent = abcText;
      printHost.classList.add('fieldnote-print-content--abc');
      printHost.append(notation);
    }

    const cleanup = () => {
      printHost.remove();
      document.body.classList.remove('fieldnote-printing');
      window.removeEventListener('afterprint', cleanup);
    };
    document.body.append(printHost);
    document.body.classList.add('fieldnote-printing');
    window.addEventListener('afterprint', cleanup, { once: true });
    window.print();
  };
  const openSelectedFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    const isAbcFile = /\.abc$/i.test(file.name);
    const isBagpipeFile = /\.(bmw|bww)$/i.test(file.name);
    if (!isAbcFile && !isBagpipeFile) {
      setFileError('Choose an .abc, .bmw, or .bww file.');
      input.value = '';
      return;
    }

    setIsOpeningFile(true);
    setOpeningFileStatus(isAbcFile ? 'Opening ABC file…' : 'Converting score to ABC…');
    try {
      const notation = isAbcFile ? await file.text() : await onSourceFileConvert(file);
      onAbcFileLoad(notation);
      setFileError(null);
    } catch (error) {
      setFileError(error instanceof Error ? error.message : 'This file could not be opened. Try another file.');
    } finally {
      setIsOpeningFile(false);
      setOpeningFileStatus(null);
      input.value = '';
    }
  };

  return (
    <section className="abc-viewer" aria-label="ABC score viewer" data-testid="section-abc-score-viewer">
      <div className="abc-viewer__score-card">
        <div className="abc-viewer__score-toolbar">
          <div className="abc-viewer__score-label">
            <span className="abc-viewer__score-icon"><FileMusic size={16} strokeWidth={1.8} /></span>
            <div>
              <strong>Printed score</strong>
              <span>{hasScoreText ? 'ABC notation · rendered locally' : 'Ready for your notation'}</span>
            </div>
          </div>
          <div className="abc-viewer__score-tools">
            <div className="abc-viewer__zoom-control" aria-label="Score zoom controls">
              <button
                className="abc-viewer__zoom-button"
                type="button"
                onClick={() => setScoreZoom((current) => Math.max(50, current - 10))}
                disabled={scoreZoom <= 50}
                aria-label="Zoom out"
                data-testid="button-score-zoom-out"
              >
                <Minus size={13} />
              </button>
              <output className="abc-viewer__zoom-value" data-testid="text-score-zoom">{scoreZoom}%</output>
              <button
                className="abc-viewer__zoom-button"
                type="button"
                onClick={() => setScoreZoom((current) => Math.min(200, current + 10))}
                disabled={scoreZoom >= 200}
                aria-label="Zoom in"
                data-testid="button-score-zoom-in"
              >
                <Plus size={13} />
              </button>
            </div>
            <div className={`abc-viewer__playback-status is-${playbackState}`} role="status" data-testid="status-playback">
              <span className="abc-viewer__status-led" />
              {playbackState === 'playing' ? 'Playing' : playbackState === 'paused' ? 'Paused' : 'Ready'}
            </div>
          </div>
        </div>

        {renderError && (
          <div className="abc-viewer__error" role="alert" data-testid="status-score-render-error">
            <CircleAlert size={16} strokeWidth={1.8} />
            <span>{renderError}</span>
          </div>
        )}

        <ScrollArea.Root type="auto" className="abc-viewer__scroll-area">
          <ScrollArea.Viewport disableImplicitContentElement className={`abc-viewer__score-canvas${hasScoreText ? ` has-score${scoreZoom > 100 ? ' is-zoomed' : ''}` : ' is-empty'}`} data-testid="score-viewport">
            {!hasScoreText && !renderError && (
              <div className="abc-viewer__empty" data-testid="empty-score">
                <div className="abc-viewer__empty-mark"><FileMusic size={23} strokeWidth={1.5} /></div>
                <strong>Your score will appear here</strong>
                <p>Add ABC notation below to bring the staff into view.</p>
                <span className="abc-viewer__empty-rule" />
              </div>
            )}
            {/* abcjs computes its height as a percentage of its parent's width. */}
            <ScrollArea.Content style={{ display: 'block', minWidth: 0, width: `${scoreZoom}%` }}>
              <div ref={scoreContainerRef} className="abc-viewer__score-content" data-testid="score-container" />
            </ScrollArea.Content>
          </ScrollArea.Viewport>
          {(['vertical', 'horizontal'] as const).map(orientation => (
            <ScrollArea.Scrollbar key={orientation} orientation={orientation} className="abc-viewer__scrollbar">
              <ScrollArea.Thumb className="abc-viewer__thumb" data-testid={`score-${orientation}-thumb`} />
            </ScrollArea.Scrollbar>
          ))}
          <ScrollArea.Corner />
        </ScrollArea.Root>

        <div className="abc-viewer__transport">
          <div className="abc-viewer__metronome-controls">
            <div className="abc-viewer__tempo" data-testid="control-tempo">
              <div className="abc-viewer__tempo-heading">
                <span><Volume2 size={14} strokeWidth={1.8} /> Metronome</span>
                <output htmlFor="abc-tempo" data-testid="text-tempo-value">{boundedBpm}<small> BPM</small></output>
              </div>
              <div className="abc-viewer__tempo-control">
                <button
                  type="button"
                  className="abc-viewer__tempo-step"
                  onClick={() => onBpmChange(Math.max(20, boundedBpm - 1))}
                  disabled={boundedBpm <= 20}
                  aria-label="Decrease tempo by one beat per minute"
                  data-testid="button-tempo-decrease"
                >
                  <Minus size={13} />
                </button>
                <input
                  id="abc-tempo"
                  type="range"
                  min={20}
                  max={280}
                  step={1}
                  value={boundedBpm}
                  onChange={(event) => onBpmChange(Number(event.currentTarget.value))}
                  aria-label="Tempo in beats per minute"
                  data-testid="input-tempo"
                />
                <button
                  type="button"
                  className="abc-viewer__tempo-step"
                  onClick={() => onBpmChange(Math.min(280, boundedBpm + 1))}
                  disabled={boundedBpm >= 280}
                  aria-label="Increase tempo by one beat per minute"
                  data-testid="button-tempo-increase"
                >
                  <Plus size={13} />
                </button>
              </div>
            </div>

            <div className="abc-viewer__transport-actions" aria-label="Playback controls">
              {playbackState === 'playing' ? (
                <button
                  className="abc-viewer__transport-button abc-viewer__transport-button--primary"
                  type="button"
                  onClick={onPause}
                  aria-label="Pause playback"
                  data-testid="button-playback-pause"
                >
                  <CirclePause size={19} strokeWidth={1.8} />
                </button>
              ) : (
                <button
                  className="abc-viewer__transport-button abc-viewer__transport-button--primary"
                  type="button"
                  onClick={onStart}
                  disabled={!hasScoreText}
                  aria-label={playbackState === 'paused' ? 'Resume playback' : 'Start playback'}
                  data-testid="button-playback-start"
                >
                  <CirclePlay size={19} strokeWidth={1.8} />
                </button>
              )}
              <button
                className="abc-viewer__transport-button abc-viewer__transport-button--stop"
                type="button"
                onClick={onStop}
                aria-label="Stop playback"
                data-testid="button-playback-stop"
              >
                <CircleStop size={17} strokeWidth={1.8} />
              </button>
              {playbackState !== 'stopped' && (
                <span className="abc-viewer__transport-caption">
                  {playbackState === 'playing' ? 'Practice in progress' : 'Practice paused'}
                </span>
              )}
            </div>
          </div>

          {tunebook.length > 1 && selectedTune && (
            <nav className="abc-viewer__tunebook-nav" aria-label="Tunebook navigation" data-testid="tunebook-navigation">
              <span className="abc-viewer__tunebook-label">Tunebook</span>
              <div className="abc-viewer__tunebook-controls">
                <button
                  className="abc-viewer__tunebook-button"
                  type="button"
                  onClick={() => onSelectTune(selectedTuneIndex - 1)}
                  disabled={selectedTuneIndex <= 0}
                  aria-label="Previous tune"
                  data-testid="button-previous-tune"
                >
                  &lt;&lt;
                </button>
                <output aria-live="polite" data-testid="text-selected-tune">X: {selectedTune.reference}</output>
                <button
                  className="abc-viewer__tunebook-button"
                  type="button"
                  onClick={() => onSelectTune(selectedTuneIndex + 1)}
                  disabled={selectedTuneIndex >= tunebook.length - 1}
                  aria-label="Next tune"
                  data-testid="button-next-tune"
                >
                  &gt;&gt;
                </button>
              </div>
            </nav>
          )}
        </div>
      </div>

      <div className="abc-viewer__editor panel">
        <div className="abc-viewer__editor-head">
          <div>
            <div className="abc-viewer__editor-title"><span className="abc-viewer__editor-index">ABC</span> Tune notation</div>
            <p>Edits update the score above as you work.</p>
          </div>
          <div className="abc-viewer__editor-tools">
            <button
              className="btn abc-viewer__open-button"
              type="button"
              onClick={() => abcFileInputRef.current?.click()}
              disabled={isOpeningFile}
              data-testid="button-open-abc-file"
            >
              <FileUp size={14} />
              {isOpeningFile ? 'Opening…' : 'Open'}
            </button>
            <button
              className="btn abc-viewer__print-button"
              type="button"
              onClick={saveAbcFile}
              disabled={!hasScoreText}
              data-testid="button-save-abc"
            >
              <SaveIcon size={14} />
              Save
            </button>
            <div className="abc-viewer__print-actions" aria-label="Print options">
              <button
                className="btn abc-viewer__print-button"
                type="button"
                onClick={() => printViewerContent('score')}
                disabled={!hasScoreText || Boolean(renderError)}
                data-testid="button-print-score"
              >
                <Printer size={14} />
                Print Score
              </button>
              <button
                className="btn abc-viewer__print-button"
                type="button"
                onClick={() => printViewerContent('abc')}
                disabled={!hasScoreText}
                data-testid="button-print-abc"
              >
                <Printer size={14} />
                Print ABC
              </button>
            </div>
            <input
              ref={abcFileInputRef}
              type="file"
              accept=".abc,.bmw,.bww,text/plain"
              hidden
              onChange={openSelectedFile}
              data-testid="input-open-abc-file"
            />
          </div>
        </div>
        {fileError && <div className="abc-viewer__file-error" role="alert" data-testid="status-open-abc-error">{fileError}</div>}
        {openingFileStatus && <div className="abc-viewer__file-loading" role="status" data-testid="status-open-file">{openingFileStatus}</div>}
        <label className="abc-viewer__sr-only" htmlFor="abc-notation">ABC notation</label>
        <textarea
          ref={notationTextareaRef}
          id="abc-notation"
          className="abc-viewer__textarea"
          value={abcText}
          onChange={(event) => {
            setFileError(null);
            onAbcTextChange(event.currentTarget.value);
          }}
          placeholder={'X:1\nT:My tune\nM:4/4\nL:1/8\nK:A\nA2 d2 e2 f2 |'}
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          aria-describedby="abc-editor-help"
          data-testid="input-abc-notation"
        />
        <div className="abc-viewer__editor-foot">
          <span id="abc-editor-help"><Activity size={13} /> Notation is kept in your browser.</span>
          <span className="abc-viewer__char-count" data-testid="text-abc-character-count">{abcText.length} characters</span>
        </div>
      </div>
    </section>
  );
}

export default AbcScoreViewer;
