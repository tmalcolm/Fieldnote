import type * as AbcJs from 'abcjs';
import { type ChangeEvent, type DragEvent, type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ErrorBoundary } from '@/components/error-boundary';
import { AbcLibrary } from '@/components/AbcLibrary';
import { AbcScoreViewer } from '@/components/AbcScoreViewer';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import NotFound from '@/pages/not-found';
import { convertSources, consolidateTunes, downloadCollection, downloadSeparateZip, type ConvertedTune, type SourceFile } from '@/lib/conversion';
import { getBarAnchoredBeatTimes } from '@/lib/beat-grid';
import { splitAbcTunebook } from '@/lib/abc-tunebook';
import { Activity, AlertTriangle, ArrowDownToLine, AudioLines, Check, CheckCheck, ChevronDown, CircleHelp, FileAudio2, FileCode2, FolderOpen, FolderTree, HardDrive, LoaderCircle, LockKeyhole, Music2, Plus, Trash2, Upload, Wifi, X } from 'lucide-react';
import {
  Route,
  Switch,
  useLocation,
  Router as WouterRouter,
} from 'wouter';

const queryClient = new QueryClient();

const DEFAULT_BPM = 120;
const IS_OFFLINE_BUILD = import.meta.env.MODE === 'offline';

type EmbeddedServerInfo = {
  localUrl: string;
  networkUrls: string[];
};

function getDisplayedScoreBpm(visualObject: AbcJs.TuneObject) {
  const bpm = visualObject.metaText.tempo?.bpm;
  return bpm
    ? Math.min(280, Math.max(20, Math.round(bpm)))
    : DEFAULT_BPM;
}

function getScoreTempoSignature(visualObject: AbcJs.TuneObject) {
  const tempo = visualObject.metaText.tempo;
  return tempo?.bpm
    ? `${tempo.bpm}:${tempo.duration?.join(',') ?? ''}`
    : 'default';
}

function getScoreBeatLengthInQuarterNotes(visualObject: AbcJs.TuneObject) {
  const tempo = visualObject.metaText.tempo;
  const beatLength = visualObject.getBeatLength();
  const tempoUnit = tempo?.duration?.[0] ?? beatLength;
  return tempoUnit / beatLength;
}

function getQuarterNoteBpm(visualObject: AbcJs.TuneObject, displayedBpm: number) {
  return displayedBpm * getScoreBeatLengthInQuarterNotes(visualObject);
}

function Home() {
  const [mode, setMode] = useState<'view' | 'convert' | 'library'>('view');
  const [sources, setSources] = useState<SourceFile[]>([]);
  const [tunes, setTunes] = useState<ConvertedTune[]>([]);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [format, setFormat] = useState<'separate' | 'collection'>('separate');
  const [dragging, setDragging] = useState(false);
  const [notice, setNotice] = useState<{ text: string; kind: 'info' | 'warning'; retry?: boolean } | null>(null);
  const [selectedTune, setSelectedTune] = useState<string | null>(null);
  const [abcText, setAbcText] = useState('');
  const [selectedAbcTuneIndex, setSelectedAbcTuneIndex] = useState(0);
  const [bpm, setBpm] = useState(DEFAULT_BPM);
  const [playbackState, setPlaybackState] = useState<'stopped' | 'playing' | 'paused'>('stopped');
  const [renderError, setRenderError] = useState<string | null>(null);
  const [embeddedServerInfo, setEmbeddedServerInfo] = useState<EmbeddedServerInfo | null>(null);
  const [embeddedServerError, setEmbeddedServerError] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const directoryInput = useRef<HTMLInputElement>(null);
  const scoreContainerRef = useRef<HTMLDivElement>(null);
  const abcjsModuleRef = useRef<typeof import('abcjs') | null>(null);
  const visualObjectRef = useRef<AbcJs.TuneObject | null>(null);
  const timingCallbacksRef = useRef<AbcJs.TimingCallbacks | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const playbackStateRef = useRef<'stopped' | 'playing' | 'paused'>('stopped');
  const activeQuarterBpmRef = useRef(bpm);
  const scoreTempoSignatureRef = useRef<string | null>(null);
  const lastBeatLineRef = useRef<number | null>(null);
  const lineStartScrollHoldUntilRef = useRef(0);
  const totalBytes = useMemo(() => sources.reduce((sum, item) => sum + item.file.size, 0), [sources]);
  const abcTunebook = useMemo(() => splitAbcTunebook(abcText), [abcText]);
  const activeAbcTune = abcTunebook[selectedAbcTuneIndex] ?? abcTunebook[0];
  const successfulCount = tunes.filter((tune) => !tune.error && tune.abc.trim()).length;
  const embeddedNetworkUrls = embeddedServerInfo?.networkUrls ?? [];
  const selectedNetworkUrl = embeddedNetworkUrls[embeddedNetworkUrls.length - 1];

  useEffect(() => {
    setSelectedAbcTuneIndex((current) => Math.min(current, Math.max(0, abcTunebook.length - 1)));
  }, [abcTunebook.length]);

  useEffect(() => {
    if (!IS_OFFLINE_BUILD) return;
    let active = true;

    const loadEmbeddedServerInfo = async () => {
      try {
        const response = await fetch(`${import.meta.env.BASE_URL}__fieldnote/network`);
        if (!response.ok) throw new Error('Server connection details are unavailable.');
        const info = await response.json() as EmbeddedServerInfo;
        if (
          typeof info.localUrl !== 'string'
          || !Array.isArray(info.networkUrls)
          || !info.networkUrls.every((url) => typeof url === 'string')
        ) {
          throw new Error('Server connection details are invalid.');
        }
        if (active) setEmbeddedServerInfo(info);
      } catch {
        if (active) setEmbeddedServerError(true);
      }
    };

    void loadEmbeddedServerInfo();
    return () => {
      active = false;
    };
  }, []);

  const updatePlaybackState = (nextState: 'stopped' | 'playing' | 'paused') => {
    playbackStateRef.current = nextState;
    setPlaybackState(nextState);
  };
  const clearBeatMarker = () => {
    const container = scoreContainerRef.current;
    if (!container) return;
    container.dataset.beatActive = 'false';
    delete container.dataset.beatLine;
    lastBeatLineRef.current = null;
    lineStartScrollHoldUntilRef.current = 0;
    container.style.removeProperty('--beat-left');
    container.style.removeProperty('--beat-top');
  };
  const showBeatMarker = (
    position: AbcJs.TimingCallbacksPosition,
    beatEvent?: AbcJs.NoteTimingEvent,
  ) => {
    const container = scoreContainerRef.current;
    const svg = container?.querySelector('svg');
    if (!container || !svg) return;
    const containerRect = container.getBoundingClientRect();
    const noteheads = beatEvent?.elements?.flatMap((group) =>
      group.flatMap((element) => Array.from(element.querySelectorAll('.abcjs-notehead'))),
    ) ?? [];
    const noteheadRects = noteheads
      .map((notehead) => notehead.getBoundingClientRect())
      .filter((rect) => rect.width > 0 && rect.height > 0);
    const principalNotehead = noteheadRects.reduce<DOMRect | null>(
      (rightmost, rect) => !rightmost || rect.left + rect.width / 2 > rightmost.left + rightmost.width / 2 ? rect : rightmost,
      null,
    );
    const stems = beatEvent?.elements?.flatMap((group) =>
      group.flatMap((element) => Array.from(element.querySelectorAll('.abcjs-stem'))),
    ) ?? [];
    const stemRects = stems
      .map((stem) => stem.getBoundingClientRect())
      .filter((rect) => rect.width > 0 && rect.height > 0);
    const principalStem = principalNotehead
      ? stemRects.reduce<DOMRect | null>((closest, rect) => {
          const headX = principalNotehead.left + principalNotehead.width / 2;
          const closestDistance = closest ? Math.abs(closest.left + closest.width / 2 - headX) : Infinity;
          const currentDistance = Math.abs(rect.left + rect.width / 2 - headX);
          return currentDistance < closestDistance ? rect : closest;
        }, null)
      : null;
    const svgRect = svg.getBoundingClientRect();
    const viewBox = svg.viewBox.baseVal;
    const scaleX = viewBox.width ? svgRect.width / viewBox.width : 1;
    const scaleY = viewBox.height ? svgRect.height / viewBox.height : 1;
    const noteAnchorX = principalStem
      ? principalStem.left + principalStem.width / 2
      : principalNotehead
        ? principalNotehead.left + principalNotehead.width / 2
        : svgRect.left + position.left * scaleX;
    const staffTop = beatEvent?.top ?? position.top;
    const staffHeight = beatEvent?.height ?? position.height;
    const markerLeft = noteAnchorX - containerRect.left;
    const markerTop = svgRect.top - containerRect.top + (staffTop + staffHeight) * scaleY + 10;
    container.style.setProperty('--beat-left', `${markerLeft}px`);
    container.style.setProperty('--beat-top', `${markerTop}px`);
    container.dataset.beatActive = 'true';
    const beatLine = beatEvent?.line;
    const startsNewLine = beatLine !== undefined
      && lastBeatLineRef.current !== null
      && beatLine !== lastBeatLineRef.current;
    if (beatLine !== undefined) {
      lastBeatLineRef.current = beatLine;
      container.dataset.beatLine = String(beatLine);
    }
    if (startsNewLine) {
      lineStartScrollHoldUntilRef.current = performance.now() + 750;
    }
    const viewport = container.closest<HTMLElement>('.abc-viewer__score-canvas');
    if (!viewport) return;
    const viewportRect = viewport.getBoundingClientRect();
    const viewportLeft = viewportRect.left + viewport.clientLeft;
    const viewportTop = viewportRect.top + viewport.clientTop;
    const markerScreenLeft = containerRect.left + markerLeft;
    const edgePadding = 28;
    const markerDiameter = 9;
    const markerRadius = markerDiameter / 2;
    const leftSafeEdge = viewportLeft + edgePadding;
    const rightSafeEdge = viewportLeft + viewport.clientWidth - edgePadding;
    const currentLineBars = beatLine === undefined
      ? []
      : Array.from(svg.querySelectorAll<SVGElement>(`.abcjs-bar.abcjs-l${beatLine}`));
    const nextBarEnd = currentLineBars
      .map((bar) => bar.getBoundingClientRect())
      .filter((rect) => rect.width > 0 && rect.right > markerScreenLeft + markerRadius)
      .sort((left, right) => left.left - right.left)[0];
    const holdingLineStart = !startsNewLine && performance.now() < lineStartScrollHoldUntilRef.current;
    // Keep aiming at the line start while held, or a vertical scroll would cancel it midway.
    let nextScrollLeft = startsNewLine || holdingLineStart ? 0 : viewport.scrollLeft;
    let nextScrollTop = viewport.scrollTop;
    if (!startsNewLine && !holdingLineStart) {
      const minimumScrollDelta = Math.max(
        markerScreenLeft + markerRadius - rightSafeEdge,
        nextBarEnd ? nextBarEnd.right - rightSafeEdge : Number.NEGATIVE_INFINITY,
      );
      const maximumScrollDelta = markerScreenLeft - markerRadius - leftSafeEdge;
      let scrollDelta = 0;
      if (minimumScrollDelta <= maximumScrollDelta) {
        if (minimumScrollDelta > 0) scrollDelta = minimumScrollDelta;
        else if (maximumScrollDelta < 0) scrollDelta = maximumScrollDelta;
      } else {
        // If one measure is wider than the viewport, keep the active beat visible.
        scrollDelta = maximumScrollDelta;
      }
      nextScrollLeft += scrollDelta;
    }
    const markerScreenTop = containerRect.top + markerTop;
    const topSafeEdge = viewportTop + edgePadding;
    const bottomSafeEdge = viewportTop + viewport.clientHeight - edgePadding;
    if (markerScreenTop - markerRadius < topSafeEdge) {
      nextScrollTop += markerScreenTop - markerRadius - topSafeEdge;
    } else if (markerScreenTop + markerRadius > bottomSafeEdge) {
      nextScrollTop += markerScreenTop + markerRadius - bottomSafeEdge;
    }
    nextScrollLeft = Math.max(0, Math.min(viewport.scrollWidth - viewport.clientWidth, nextScrollLeft));
    nextScrollTop = Math.max(0, Math.min(viewport.scrollHeight - viewport.clientHeight, nextScrollTop));
    if (Math.abs(nextScrollLeft - viewport.scrollLeft) < 1 && Math.abs(nextScrollTop - viewport.scrollTop) < 1) return;
    viewport.scrollTo({ left: nextScrollLeft, top: nextScrollTop, behavior: 'smooth' });
  };
  const playMetronomeTick = () => {
    const context = audioContextRef.current;
    if (!context || context.state !== 'running') return;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const startAt = context.currentTime;
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(1050, startAt);
    gain.gain.setValueAtTime(0.0001, startAt);
    gain.gain.exponentialRampToValueAtTime(0.16, startAt + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.035);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start(startAt);
    oscillator.stop(startAt + 0.04);
    oscillator.onended = () => {
      oscillator.disconnect();
      gain.disconnect();
    };
  };
  const createTimingCallbacks = (visualObject: AbcJs.TuneObject, tempo: number) => {
    const abcjs = abcjsModuleRef.current;
    if (!abcjs) throw new Error('The score renderer is still loading.');
    const scoreBeatLength = getScoreBeatLengthInQuarterNotes(visualObject);
    const timing = new abcjs.TimingCallbacks(visualObject, {
      qpm: tempo,
      beatCallback: (beatNumber, totalBeats, _totalTime, position, debugInfo) => {
        if (beatNumber >= totalBeats) {
          updatePlaybackState('stopped');
          clearBeatMarker();
          return;
        }
        showBeatMarker(position, debugInfo.ev);
        playMetronomeTick();
      },
    });
    // Replace abcjs's single running pulse with one that restarts at each bar line.
    const schedule = timing as unknown as {
      qpm: number;
      beatStarts: { b: number; ts: number }[];
      totalBeats: number;
    };
    const events = timing.noteTimings;
    const beatTimes = getBarAnchoredBeatTimes(
      events,
      (60000 / schedule.qpm) * scoreBeatLength,
      events[0]?.millisecondsPerMeasure ?? 0,
    );
    const endMs = events[events.length - 1]?.milliseconds ?? 0;
    schedule.beatStarts = [...beatTimes, endMs].map((ts, b) => ({ b, ts }));
    schedule.totalBeats = beatTimes.length;
    return timing;
  };

  useEffect(() => {
    const container = scoreContainerRef.current;
    if (mode !== 'view') {
      timingCallbacksRef.current?.stop();
      timingCallbacksRef.current = null;
      visualObjectRef.current = null;
      updatePlaybackState('stopped');
      clearBeatMarker();
      return;
    }
    if (!container) return;
    timingCallbacksRef.current?.stop();
    timingCallbacksRef.current = null;
    updatePlaybackState('stopped');
    clearBeatMarker();
    visualObjectRef.current = null;
    container.replaceChildren();
    container.classList.remove('has-score');
    if (!abcText.trim() || !activeAbcTune) {
      setRenderError(null);
      return;
    }
    let cancelled = false;
    const renderScore = async () => {
      try {
        const abcjs = abcjsModuleRef.current ?? await import('abcjs');
        if (cancelled) return;
        abcjsModuleRef.current = abcjs;
        const tunes = abcjs.renderAbc(container, activeAbcTune.text, {
          add_classes: true,
          responsive: 'resize',
          staffwidth: 900,
          wrap: {
            preferredMeasuresPerLine: 4,
            minSpacing: 1.8,
            maxSpacing: 2.7,
          },
        });
        const visualObject = tunes[0];
        if (!visualObject) throw new Error('No score was found in this ABC notation.');
        visualObjectRef.current = visualObject;
        const tempoSignature = getScoreTempoSignature(visualObject);
        if (scoreTempoSignatureRef.current !== tempoSignature) {
          scoreTempoSignatureRef.current = tempoSignature;
          setBpm(getDisplayedScoreBpm(visualObject));
        }
        container.classList.add('has-score');
        setRenderError(null);
      } catch (error) {
        container.replaceChildren();
        setRenderError(error instanceof Error ? error.message : 'The ABC notation could not be rendered.');
      }
    };
    void renderScore();
    return () => {
      cancelled = true;
      timingCallbacksRef.current?.stop();
      timingCallbacksRef.current = null;
    };
  }, [abcText, activeAbcTune, mode]);

  useEffect(() => {
    const currentTiming = timingCallbacksRef.current;
    const visualObject = visualObjectRef.current;
    const nextQuarterBpm = visualObject ? getQuarterNoteBpm(visualObject, bpm) : bpm;
    if (activeQuarterBpmRef.current === nextQuarterBpm) return;
    const previousQuarterBpm = activeQuarterBpmRef.current;
    activeQuarterBpmRef.current = nextQuarterBpm;
    if (!currentTiming || playbackStateRef.current === 'stopped' || !visualObject) return;
    const shouldResume = playbackStateRef.current === 'playing';
    const currentBeat = currentTiming.currentMillisecond() * previousQuarterBpm / 60000;
    currentTiming.pause();
    const replacement = createTimingCallbacks(visualObject, nextQuarterBpm);
    replacement.setProgress(currentBeat, 'beats');
    timingCallbacksRef.current = replacement;
    if (shouldResume) replacement.start();
  }, [bpm]);

  useEffect(() => () => {
    timingCallbacksRef.current?.stop();
    void audioContextRef.current?.close();
  }, []);

  const startPlayback = async () => {
    if (!visualObjectRef.current) return;
    try {
      let audioContext = audioContextRef.current;
      if (!audioContext) {
        audioContext = new AudioContext();
        audioContextRef.current = audioContext;
      }
      if (audioContext.state !== 'running') await audioContext.resume();
      if (playbackStateRef.current === 'paused' && timingCallbacksRef.current) {
        updatePlaybackState('playing');
        timingCallbacksRef.current.start();
        return;
      }
      const quarterBpm = getQuarterNoteBpm(visualObjectRef.current, bpm);
      activeQuarterBpmRef.current = quarterBpm;
      timingCallbacksRef.current = createTimingCallbacks(visualObjectRef.current, quarterBpm);
      updatePlaybackState('playing');
      timingCallbacksRef.current.start();
    } catch {
      setRenderError('Audio playback could not start. Check your browser audio settings and try again.');
    }
  };
  const pausePlayback = () => {
    timingCallbacksRef.current?.pause();
    updatePlaybackState('paused');
  };
  const stopPlayback = () => {
    timingCallbacksRef.current?.stop();
    timingCallbacksRef.current = null;
    updatePlaybackState('stopped');
    clearBeatMarker();
  };

  const addFiles = (incoming: FileList | File[]) => {
    const supported = Array.from(incoming).filter((file) => /\.(bmw|bww)$/i.test(file.name));
    const rejected = incoming.length - supported.length;
    if (rejected) setNotice({ text: `${rejected} unsupported file${rejected === 1 ? '' : 's'} skipped. Choose .bmw or .bww files only.`, kind: 'warning' });
    if (!supported.length) return;
    const prepared = supported.map((file) => {
      const relative = (file as File & { webkitRelativePath?: string }).webkitRelativePath;
      return { file, path: relative || file.name };
    });
    setSources((current) => {
      const paths = new Set(current.map((entry) => entry.path));
      const additions = prepared.filter((entry) => !paths.has(entry.path));
      return [...current, ...additions];
    });
    setTunes([]);
    setSelectedTune(null);
    setNotice({ text: `${supported.length} supported file${supported.length === 1 ? '' : 's'} ready. Your files remain on this device.`, kind: 'info' });
  };
  const onFilesSelected = (event: ChangeEvent<HTMLInputElement>) => {
    if (event.currentTarget.files) addFiles(event.currentTarget.files);
    event.currentTarget.value = '';
  };
  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    addFiles(event.dataTransfer.files);
  };
  const removeSource = (path: string) => {
    setSources((current) => current.filter((source) => source.path !== path));
    setTunes([]);
  };
  const clearSources = () => {
    setSources([]);
    setTunes([]);
    setSelectedTune(null);
    setNotice(null);
  };
  const runConversion = async () => {
    if (!sources.length || busy) return;
    setBusy(true);
    setProgress({ done: 0, total: sources.length });
    setNotice(null);
    try {
      const converted = await convertSources(sources, (done, total) => setProgress({ done, total }));
      setTunes(converted);
      setSelectedTune(converted[0]?.id ?? null);
      const errors = converted.filter((tune) => tune.error).length;
      const engineFailed = converted.some((tune) => tune.loadError);
      setNotice({
        text: engineFailed
          ? 'The conversion engine could not load. Check your internet connection and retry; your selected source files remain on this device.'
          : errors
            ? `Finished with ${errors} file${errors === 1 ? '' : 's'} that could not be converted. Review the results below.`
            : `${converted.length} tune${converted.length === 1 ? '' : 's'} converted. Ready to export.`,
        kind: errors ? 'warning' : 'info',
        retry: engineFailed,
      });
    } catch (error) {
      setNotice({ text: error instanceof Error ? error.message : 'Conversion did not finish. Please try again.', kind: 'warning' });
    } finally {
      setBusy(false);
    }
  };
  const consolidate = () => {
    const result = consolidateTunes(tunes);
    setTunes(result.tunes);
    setSelectedTune(result.tunes[0]?.id ?? null);
    setNotice({ text: result.removed.length ? `${result.removed.length} duplicate tune${result.removed.length === 1 ? '' : 's'} removed from this export. Original source files are unchanged.` : 'No duplicate tunes found. Your converted results are unchanged.', kind: 'info' });
  };
  const exportResults = async () => {
    if (!successfulCount) return;
    try {
      if (format === 'separate') await downloadSeparateZip(tunes);
      else downloadCollection(tunes);
      setNotice({ text: format === 'separate' ? 'ZIP archive prepared with folders preserved.' : 'ABC collection downloaded.', kind: 'info' });
    } catch (error) {
      setNotice({ text: error instanceof Error ? error.message : 'Download could not be prepared. Please try again.', kind: 'warning' });
    }
  };
  const formatBytes = (bytes: number) => bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  const openAbcFile = (text: string) => {
    scoreTempoSignatureRef.current = null;
    setBpm(visualObjectRef.current ? getDisplayedScoreBpm(visualObjectRef.current) : DEFAULT_BPM);
    setSelectedAbcTuneIndex(0);
    setAbcText(text);
  };
  const convertOpenedSourceFile = async (file: File) => {
    const [result] = await convertSources([{ file, path: file.name }]);
    if (!result || result.error || !result.abc.trim()) {
      throw new Error(result?.error ?? 'This score did not produce ABC notation.');
    }
    return result.abc;
  };

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand" data-testid="text-brand"><span className="brand-mark"><AudioLines size={19} strokeWidth={1.8} /></span><span>Fieldnote <span style={{ fontWeight: 500, color: '#82877e' }}>/ abc tune tools</span></span></div>
        <div className="topbar-actions">
          <div className="mode-switch" role="group" aria-label="Choose a tool">
            <button className={`mode-button${mode === 'view' ? ' active' : ''}`} type="button" aria-pressed={mode === 'view'} onClick={() => setMode('view')} data-testid="button-mode-view">View</button>
            <button className={`mode-button${mode === 'convert' ? ' active' : ''}`} type="button" aria-pressed={mode === 'convert'} onClick={() => setMode('convert')} data-testid="button-mode-convert">Convert</button>
            <button
              className={`mode-button${mode === 'library' ? ' active' : ''}`}
              type="button"
              aria-pressed={mode === 'library'}
              onClick={() => setMode('library')}
              data-testid="button-mode-library"
            >
              Library
            </button>
          </div>
          <a
            className="help-button"
            href={`${import.meta.env.BASE_URL}help.html`}
            aria-label="Open Fieldnote help"
            data-testid="link-help"
          >
            <CircleHelp size={15} />
            Help
          </a>
        </div>
      </header>
      <main className="main">
        {mode === 'convert' ? (
          <>
        <div className="workbench">
          <section className="panel source-panel" aria-label="Source files">
            <div className="section-head">
              <div><div className="section-title"><span className="step-number">01</span> Bring in your source files</div><p className="section-sub">Select a few scores or sweep through a whole folder.</p></div>
              <span className="count-pill" data-testid="text-file-count">{sources.length} FILE{sources.length === 1 ? '' : 'S'}</span>
            </div>
            <div className={`dropzone ${dragging ? 'dragging' : ''}`} onDragOver={(event) => { event.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={onDrop} data-testid="dropzone-source-files">
              <span className="drop-icon"><Upload size={18} /></span><strong>Drop your bagpipe files here</strong><p>BMW / BWW only · folders keep their original structure</p>
              <div className="file-actions">
                <button className="btn btn-primary" onClick={() => fileInput.current?.click()} data-testid="button-add-files"><Plus size={14} /> Choose files</button>
                <button className="btn" onClick={() => directoryInput.current?.click()} data-testid="button-add-folder"><FolderTree size={14} /> Choose folder</button>
              </div>
              <input ref={fileInput} type="file" accept=".bmw,.bww" multiple hidden onChange={onFilesSelected} data-testid="input-source-files" />
              <input ref={directoryInput} type="file" accept=".bmw,.bww" multiple hidden {...({ webkitdirectory: '', directory: '' } as Record<string, string>)} onChange={onFilesSelected} data-testid="input-source-folder" />
            </div>
            <div className="source-list">
              <div className="list-label"><span>Selected source files</span>{sources.length > 0 && <button className="btn btn-quiet" onClick={clearSources} data-testid="button-clear-files"><Trash2 size={12} /> Clear all</button>}</div>
              {sources.length ? sources.map(({ file, path }) => (
                <div className="source-row" key={path} data-testid={`row-source-${path}`}>
                  <span className="file-glyph"><FileAudio2 size={16} /></span>
                  <div className="source-info"><div className="source-name" title={file.name}>{file.name}</div><div className="source-path" title={path}>{path.includes('/') ? path : `Library root / ${path}`}</div></div>
                  <span className="file-size">{formatBytes(file.size)}</span>
                  <button className="icon-btn" aria-label={`Remove ${file.name}`} onClick={() => removeSource(path)} data-testid={`button-remove-${path}`}><X size={15} /></button>
                </div>
              )) : <div className="empty-files" data-testid="empty-source-files"><span className="empty-mark"><FolderOpen size={16} /></span><div>Your library is waiting.</div></div>}
            </div>
            <div className="list-label" style={{ borderTop: '1px solid #eeece3', paddingTop: 13, marginTop: 4 }}>
              <span><HardDrive size={12} style={{ verticalAlign: 'middle', marginRight: 6 }} />{sources.length} files · {formatBytes(totalBytes)} total</span><span>ACCEPTED: .BMW · .BWW</span>
            </div>
          </section>
          <aside className="panel action-panel">
            <div className="section-title"><span className="step-number">02</span> Choose your output</div>
            <p className="intro">Pick the arrangement that suits the way you work. Nothing edits your original files.</p>
            <label className={`choice ${format === 'separate' ? 'selected' : ''}`} data-testid="choice-separate">
              <input type="radio" name="output-format" checked={format === 'separate'} onChange={() => setFormat('separate')} data-testid="radio-separate" />
              <span className="choice-copy"><span className="choice-name">Separate ABC files</span><span className="choice-desc">One tune per file, bundled in a ZIP with folders preserved.</span></span><FolderTree size={16} color="#678074" />
            </label>
            <label className={`choice ${format === 'collection' ? 'selected' : ''}`} data-testid="choice-collection">
              <input type="radio" name="output-format" checked={format === 'collection'} onChange={() => setFormat('collection')} data-testid="radio-collection" />
              <span className="choice-copy"><span className="choice-name">ABC tunebook</span><span className="choice-desc">All converted tunes together in one ABC file.</span></span><FileCode2 size={16} color="#678074" />
            </label>
            <button className="btn btn-primary convert-cta" onClick={runConversion} disabled={!sources.length || busy} data-testid="button-convert">{busy ? <><LoaderCircle size={15} className="spin" /> Converting tunes…</> : <><Music2 size={15} /> Convert to ABC <ArrowDownToLine size={14} /></>}</button>
            {busy && <div className="progress-wrap" data-testid="status-conversion-progress"><div className="progress-meta"><span>Reading source scores</span><span>{progress.done} / {progress.total}</span></div><div className="progress-track"><span style={{ width: `${progress.total ? progress.done / progress.total * 100 : 0}%` }} /></div></div>}
            <div className="local-note"><LockKeyhole size={14} style={{ flexShrink: 0, marginTop: 1 }} /><span>Conversion happens here, on your device. No upload, sync, or server copy.</span></div>
          </aside>
        </div>
        {notice && <div className={`notice ${notice.kind === 'info' ? 'info' : ''}`} role="status" data-testid="status-operation">{notice.kind === 'warning' ? <AlertTriangle size={15} /> : <Check size={15} />}{notice.text}{notice.retry && <button className="btn btn-primary" onClick={runConversion} disabled={busy} data-testid="button-retry-conversion">Retry conversion</button>}</div>}
        {tunes.length > 0 && <section className="panel results" data-testid="section-conversion-results">
          <div className="results-head">
            <div><div className="result-title result-success"><CheckCheck size={18} /> Conversion results</div><div className="result-count" data-testid="text-result-summary">{successfulCount} ready · {tunes.length - successfulCount} failed · {tunes.reduce((sum, tune) => sum + tune.warnings.length, 0)} notes</div></div>
            <div className="result-actions">
              <button className="btn" onClick={consolidate} disabled={!successfulCount} data-testid="button-consolidate"><Activity size={14} /> Consolidate duplicates</button>
              <button className="btn btn-primary" onClick={exportResults} disabled={!successfulCount} data-testid="button-download"><ArrowDownToLine size={14} /> {format === 'separate' ? 'Download ZIP' : 'Download collection'}</button>
            </div>
          </div>
          {tunes.map((tune) => (
            <div className="result-row" key={tune.id} data-testid={`row-result-${tune.id}`}>
              <button className="result-main" onClick={() => setSelectedTune(selectedTune === tune.id ? null : tune.id)} style={{ border: 0, background: 'transparent', padding: 0, textAlign: 'left', cursor: 'pointer' }} aria-expanded={selectedTune === tune.id} data-testid={`button-preview-${tune.id}`}>
                <div className="result-heading"><strong>{tune.title || tune.outputPath}</strong><span className={`badge ${tune.error ? 'badge-error' : tune.warnings.length ? 'badge-warn' : 'badge-ok'}`}>{tune.error ? 'FAILED' : tune.warnings.length ? `${tune.warnings.length} NOTE${tune.warnings.length > 1 ? 'S' : ''}` : 'READY'}</span></div>
                <div className="result-sub">{tune.error || tune.outputPath}</div>
                {tune.warnings.map((warning, index) => <div className="warning-line" key={`${tune.id}-${index}`}><AlertTriangle size={11} style={{ verticalAlign: 'middle', marginRight: 4 }} />{warning}</div>)}
              </button>
              <button className="icon-btn" onClick={() => setSelectedTune(selectedTune === tune.id ? null : tune.id)} aria-label={`Preview ${tune.title}`} data-testid={`button-expand-${tune.id}`}><ChevronDown size={15} style={{ transform: selectedTune === tune.id ? 'rotate(180deg)' : undefined, transition: 'transform .2s' }} /></button>
              {selectedTune === tune.id && !tune.error && <pre className="abc-preview" data-testid={`preview-abc-${tune.id}`}>{tune.abc}</pre>}
            </div>
          ))}
        </section>}
          </>
        ) : mode === 'library' ? (
          <AbcLibrary
            isOfflineBuild={IS_OFFLINE_BUILD}
            onOpenFile={(_name, content) => { openAbcFile(content); setMode('view'); }}
          />
        ) : (
          <AbcScoreViewer
            abcText={abcText}
            onAbcTextChange={setAbcText}
            onAbcFileLoad={openAbcFile}
            onSourceFileConvert={convertOpenedSourceFile}
            tunebook={abcTunebook}
            selectedTuneIndex={activeAbcTune ? abcTunebook.indexOf(activeAbcTune) : 0}
            onSelectTune={setSelectedAbcTuneIndex}
            scoreContainerRef={scoreContainerRef}
            bpm={bpm}
            onBpmChange={setBpm}
            playbackState={playbackState}
            onStart={startPlayback}
            onPause={pausePlayback}
            onStop={stopPlayback}
            renderError={renderError}
          />
        )}
        <div className={`footer${IS_OFFLINE_BUILD ? ' footer--offline' : ''}`}>
          <span>Scores stay local</span>
          <a href={`${import.meta.env.BASE_URL}converter/NOTICE.txt`} target="_blank" rel="noreferrer" data-testid="link-converter-notices" style={{ color: 'inherit', textDecoration: 'underline' }}>Licenses &amp; notices</a>
          {IS_OFFLINE_BUILD && (
            <div className="footer-server" data-testid="text-server-url" aria-live="polite">
              <span className="footer-server-label"><Wifi size={13} /> Embedded web server:</span>
              {embeddedServerInfo ? (
                selectedNetworkUrl ? (
                  <a
                    href={selectedNetworkUrl}
                    data-testid="link-network-server"
                  >
                    Local network: {selectedNetworkUrl}
                  </a>
                ) : (
                  <span>No local IPv4 address found. Connect to Wi-Fi or Ethernet and restart the launcher.</span>
                )
              ) : (
                <span>{embeddedServerError ? 'Server address unavailable. Keep the launcher running and refresh.' : 'Finding server addresses…'}</span>
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

function Router() {
  return (
    // Keep a shared shell (sidebar, navbar) outside the boundary so it
    // survives a page crash.
    <RoutedErrorBoundary>
      <Switch>
        <Route path="/" component={Home} />
        <Route component={NotFound} />
      </Switch>
    </RoutedErrorBoundary>
  );
}

function RoutedErrorBoundary({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  return <ErrorBoundary resetKey={location}>{children}</ErrorBoundary>;
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}>
          <Router />
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
