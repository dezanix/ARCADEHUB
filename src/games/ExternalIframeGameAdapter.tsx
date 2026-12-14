import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Flag,
  Info,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  WifiOff,
} from 'lucide-react';
import { useGameSdkBridge, type GameComponentProps, type GameLifecycleStatus } from '../sdk/ArcadeGameSDK';
import { useArcadeStore } from '../store/useArcadeStore';

export const ExternalIframeGameAdapter: React.FC<GameComponentProps> = ({
  metadata,
  onRegisterSdk,
  onScoreUpdate,
  onMatchFinish,
}) => {
  const isApiReachable = useArcadeStore((s) => s.isApiReachable);
  const downloadedGames = useArcadeStore((s) => s.downloadedGames);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const startTimeRef = useRef<number>(Date.now());
  const sessionEndedRef = useRef<boolean>(false);

  const [reloadNonce, setReloadNonce] = useState(0);
  const [status, setStatus] = useState<GameLifecycleStatus>('PLAYING');
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [errorReason, setErrorReason] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [liveScore, setLiveScore] = useState(0);
  const [showLicenseInfo, setShowLicenseInfo] = useState(false);

  const isCachedOffline = downloadedGames.some((d) => d.gameId === metadata.id && d.status === 'ready');
  const gameUrl = metadata.iframeSrc ?? `/games/${metadata.slug}/index.html`;

  const handleRestart = useCallback(() => {
    setLoadState('loading');
    setErrorReason(null);
    setLiveScore(0);
    onScoreUpdate(0);
    startTimeRef.current = Date.now();
    sessionEndedRef.current = false;
    setStatus('PLAYING');
    setReloadNonce((n) => n + 1);
  }, [onScoreUpdate]);

  const handleTogglePause = useCallback(() => {
    const win = iframeRef.current?.contentWindow;
    if (win && metadata.supportsPauseMessage) {
      win.postMessage({ type: 'ARCADEHUB_PAUSE_TOGGLE' }, window.location.origin);
    }
    setStatus((prev) => (prev === 'PAUSED' ? 'PLAYING' : 'PAUSED'));
    iframeRef.current?.focus();
  }, [metadata.supportsPauseMessage]);

  const handleRecordSession = useCallback(
    (scoreOverride?: number, won?: boolean) => {
      if (sessionEndedRef.current) return;
      sessionEndedRef.current = true;
      const finalScore = typeof scoreOverride === 'number' ? scoreOverride : liveScore;
      const durationSec = Math.max(5, Math.round((Date.now() - startTimeRef.current) / 1000));
      setStatus('GAME_OVER');
      onMatchFinish({
        score: finalScore,
        durationSec,
        won,
        mode: 'single',
      });
    },
    [liveScore, onMatchFinish],
  );

  useGameSdkBridge({
    metadata,
    status,
    score: liveScore,
    onStart: handleRestart,
    onPause: () => setStatus('PAUSED'),
    onResume: () => setStatus('PLAYING'),
    onRegisterSdk,
  });

  // Loading timeout & offline guard
  useEffect(() => {
    setLoadState('loading');
    setErrorReason(null);
    const timeoutId = window.setTimeout(() => {
      setLoadState((cur) => {
        if (cur === 'loading') {
          setErrorReason(
            !isApiReachable && !isCachedOffline
              ? 'You appear to be offline and this game bundle has not been cached yet.'
              : 'The game frame took too long to initialize. Try reloading the cartridge.',
          );
          return 'error';
        }
        return cur;
      });
    }, 9000);
    return () => window.clearTimeout(timeoutId);
  }, [reloadNonce, isApiReachable, isCachedOffline]);

  // Listen for safe postMessage telemetry from embedded same-origin sandboxed games
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (!iframeRef.current || event.source !== iframeRef.current.contentWindow) return;
      const data = event.data;
      if (!data || typeof data !== 'object') return;

      const rec = data as Record<string, unknown>;
      if (typeof rec.score === 'number' && Number.isFinite(rec.score)) {
        const cleanScore = Math.max(0, Math.round(rec.score));
        setLiveScore(cleanScore);
        onScoreUpdate(cleanScore);
      }

      const msgType = typeof rec.type === 'string' ? rec.type.toLowerCase() : '';
      if (msgType === 'gameover' || msgType === 'game_over' || msgType === 'win' || msgType === 'lose') {
        const finalScore = typeof rec.score === 'number' && Number.isFinite(rec.score)
          ? Math.max(0, Math.round(rec.score))
          : liveScore;
        handleRecordSession(finalScore, msgType === 'win' ? true : undefined);
      }
    };

    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [liveScore, onScoreUpdate, handleRecordSession]);

  // Track Fullscreen changes cleanly
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(document.fullscreenElement === containerRef.current);
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = async () => {
    const el = containerRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (el.requestFullscreen) {
        await el.requestFullscreen();
      }
    } catch {
      // Ignore fullscreen denial on restricted browsers
    }
  };

  const frameSizeClass =
    metadata.iframeAspect === 'square'
      ? 'w-full max-w-[780px]'
      : 'w-full max-w-[960px]';

  const viewportHeightClass = isFullscreen
    ? 'h-[calc(100vh-112px)]'
    : metadata.iframeAspect === 'square'
      ? 'h-[480px] sm:h-[580px] md:h-[640px] lg:h-[680px]'
      : 'h-[440px] sm:h-[520px] md:h-[580px] lg:h-[640px]';

  return (
    <div className="w-full flex flex-col items-center gap-4">
      {/* ArcadeHub Neobrutalist Cabinet Frame surrounding the embedded game screen */}
      <div
        ref={containerRef}
        className={`${frameSizeClass} nb-border nb-shadow-lg bg-[#FFFDF5] flex flex-col overflow-hidden ${
          isFullscreen ? 'max-w-none w-screen h-screen rounded-none' : ''
        }`}
      >
        {/* Top Neobrutalist Cabinet Bezel / Marquee */}
        <div
          className="flex flex-wrap items-center justify-between gap-2 px-3 sm:px-4 py-2.5 border-b-[3px] border-[#171717]"
          style={{ backgroundColor: metadata.accentColor }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <span className="inline-flex items-center gap-1.5 bg-[#171717] text-[#FFE14D] px-2.5 py-1 font-mono text-[11px] font-bold tracking-wider">
              <ShieldCheck className="w-3.5 h-3.5" />
              {metadata.license}
            </span>
            <span className="font-display text-sm sm:text-base text-[#171717] truncate">
              {metadata.title}
            </span>
            <span className="hidden md:inline-block font-mono text-[11px] font-bold text-[#171717]/80">
              · {metadata.originalAuthor}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            {metadata.supportsPauseMessage && (
              <button
                type="button"
                onClick={handleTogglePause}
                className="nb-btn bg-white px-2.5 py-1 text-xs font-bold flex items-center gap-1"
                title="Pause or resume game"
              >
                {status === 'PAUSED' ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                <span className="hidden sm:inline">{status === 'PAUSED' ? 'Resume' : 'Pause'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleRestart}
              className="nb-btn bg-white px-2.5 py-1 text-xs font-bold flex items-center gap-1"
              title="Restart game"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Restart</span>
            </button>

            <button
              type="button"
              onClick={() => handleRecordSession()}
              disabled={sessionEndedRef.current}
              className="nb-btn bg-[#B7F7A8] px-2.5 py-1 text-xs font-bold flex items-center gap-1 disabled:opacity-50"
              title="Finish and log session XP"
            >
              <Flag className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Log Run</span>
            </button>

            <button
              type="button"
              onClick={toggleFullscreen}
              className="nb-btn bg-white px-2.5 py-1 text-xs font-bold flex items-center gap-1"
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            >
              {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>

        {/* Sandboxed Game Screen */}
        <div className={`relative w-full ${viewportHeightClass} bg-[#111116]`}>
          <iframe
            key={`${metadata.slug}-${reloadNonce}`}
            ref={iframeRef}
            src={gameUrl}
            title={`${metadata.title} — Sandboxed Game Screen`}
            sandbox="allow-scripts allow-same-origin allow-pointer-lock allow-forms"
            allow="fullscreen; gamepad"
            onLoad={() => {
              setLoadState('ready');
              setErrorReason(null);
              iframeRef.current?.focus();
            }}
            onError={() => {
              setLoadState('error');
              setErrorReason('Failed to load game bundle from local storage.');
            }}
            className="w-full h-full border-0 block bg-[#05050d]"
          />

          {/* Loading State Overlay */}
          {loadState === 'loading' && (
            <div className="absolute inset-0 bg-[#171717] flex flex-col items-center justify-center p-6 text-center z-10">
              <div
                className="nb-border px-5 py-3 font-display text-lg sm:text-xl text-[#171717] mb-3"
                style={{ backgroundColor: metadata.accentColor }}
              >
                LOADING {metadata.title.toUpperCase()}...
              </div>
              <p className="font-mono text-xs text-neutral-300">
                Booting sandboxed offline module from local bundle
              </p>
            </div>
          )}

          {/* Error / Unavailable Offline Overlay */}
          {loadState === 'error' && (
            <div className="absolute inset-0 bg-[#171717]/95 flex flex-col items-center justify-center p-6 text-center z-20">
              <AlertTriangle className="w-10 h-10 text-[#FFE14D] mb-3" />
              <h3 className="font-display text-xl text-white mb-2">Unable to Boot Game Screen</h3>
              <p className="font-mono text-xs text-neutral-300 max-w-md mb-4">
                {errorReason ?? 'An unexpected issue prevented this game from loading.'}
              </p>
              <button
                type="button"
                onClick={handleRestart}
                className="nb-btn bg-[#FFE14D] text-[#171717] px-5 py-2.5 text-sm font-bold flex items-center gap-2"
              >
                <RotateCcw className="w-4 h-4" /> Retry Cartridge
              </button>
            </div>
          )}
        </div>

        {/* Bottom Neobrutalist Control Deck & Attribution Strip */}
        <div className="border-t-[3px] border-[#171717] bg-[#FFFDF5] px-3 sm:px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2 font-mono">
            <span className="inline-flex items-center gap-1 font-bold text-[#171717]">
              {metadata.offlineCompatible ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" /> Offline Ready
                </>
              ) : (
                <>
                  <WifiOff className="w-3.5 h-3.5 text-amber-700" /> Online Required
                </>
              )}
            </span>
            <span className="text-neutral-400">|</span>
            <span className="text-neutral-700">
              <strong>Controls:</strong> {metadata.controlsSummary}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setShowLicenseInfo((v) => !v)}
            className="nb-btn bg-white px-2.5 py-1 text-[11px] font-mono font-bold flex items-center gap-1"
          >
            <Info className="w-3.5 h-3.5" />
            {showLicenseInfo ? 'Hide License' : 'Credits & License'}
          </button>
        </div>

        {showLicenseInfo && (
          <div className="border-t-2 border-[#171717] bg-white px-4 py-3 text-xs font-mono space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>
                <strong>Original Author:</strong> {metadata.originalAuthor}
              </span>
              <span>
                <strong>License:</strong> {metadata.license}
              </span>
            </div>
            <p className="text-neutral-700">
              <strong>Attribution:</strong> {metadata.attributionRequirements}
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <a
                href={metadata.sourceRepository}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-bold underline text-[#171717]"
              >
                Source Repository <ExternalLink className="w-3 h-3" />
              </a>
              <a
                href={`/games/${metadata.slug}/LICENSE.txt`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-bold underline text-[#171717]"
              >
                View Bundle LICENSE.txt <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
