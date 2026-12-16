import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Pause,
  Play,
  RotateCcw,
  Save,
  Shuffle,
  Trophy,
  Undo2,
  Wifi,
} from 'lucide-react';
import {
  useGameSdkBridge,
  type GameComponentProps,
  type GameLifecycleStatus,
  type MultiplayerContextProps,
} from '../sdk/ArcadeGameSDK';
import { soundFx } from '../sdk/soundFx';
import type { RaceStanding, SlidingPuzzleRaceState } from '../multiplayer/roomEngine';
import { useLanRoom } from '../multiplayer/useLanRoom';
import { LanLobbyPanel } from '../components/LanLobbyPanel';
import { useArcadeStore } from '../store/useArcadeStore';
import {
  canSlideTile,
  countInversions,
  createSolvedBoard,
  isSolvable,
  isSolved,
  shuffleBoard,
  slideTileAt,
  type PuzzleSize,
} from './slidingPuzzleEngine';

export {
  canSlideTile,
  countInversions,
  createSolvedBoard,
  isSolvable,
  isSolved,
  shuffleBoard,
  slideTileAt,
};
export type { PuzzleSize };

function formatDuration(totalSec: number): string {
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatMs(ms: number | null): string {
  if (ms === null) return '--';
  return `${(ms / 1000).toFixed(1)}s`;
}

function formatRankLabel(rank: number | null, status: RaceStanding['status']): string {
  if (status === 'lost') return 'LOST';
  if (!rank) return 'SOLVING';
  if (rank === 1) return '1st';
  if (rank === 2) return '2nd';
  if (rank === 3) return '3rd';
  return `${rank}th`;
}

function computePuzzleScore(size: PuzzleSize, moves: number, seconds: number): number {
  const base = size === 3 ? 600 : size === 4 ? 1400 : 2600;
  const penalty = moves * 4 + seconds * 2;
  return Math.max(150, base - penalty);
}

interface SlidingPuzzleCoreProps extends GameComponentProps {
  onOpenLan?: () => void;
}

const SlidingPuzzleCore: React.FC<SlidingPuzzleCoreProps> = ({
  metadata,
  savedState,
  onRegisterSdk,
  onScoreUpdate,
  onSaveSnapshot,
  onMatchFinish,
  multiplayer,
  onOpenLan,
}) => {
  const initialSize: PuzzleSize =
    savedState?.size === 3 || savedState?.size === 4 || savedState?.size === 5
      ? (savedState.size as PuzzleSize)
      : 4;

  const [size, setSize] = useState<PuzzleSize>(initialSize);
  const [board, setBoard] = useState<number[]>(() =>
    Array.isArray(savedState?.board) && savedState.board.length === initialSize * initialSize
      ? (savedState.board as number[])
      : shuffleBoard(initialSize),
  );
  const [moves, setMoves] = useState<number>(() => Number(savedState?.moves ?? 0));
  const [elapsedSec, setElapsedSec] = useState<number>(() => Number(savedState?.elapsedSec ?? 0));
  const [history, setHistory] = useState<{ board: number[]; moves: number }[]>([]);
  const [status, setStatus] = useState<GameLifecycleStatus>('PLAYING');
  const [lastScore, setLastScore] = useState<number>(0);

  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const finishedRef = useRef(false);
  const raceSeedRef = useRef<number | null>(null);
  const moveIndicesRef = useRef<number[]>([]);

  const remoteRace = multiplayer?.latestServerState as SlidingPuzzleRaceState | undefined;
  const myStanding = useMemo(
    () => remoteRace?.standings?.find((s) => s.playerId === multiplayer?.playerId),
    [remoteRace?.standings, multiplayer?.playerId],
  );

  // Sync shared identical starting board when online/LAN race starts
  useEffect(() => {
    if (!multiplayer || !remoteRace || !Array.isArray(remoteRace.initialBoard)) return;
    const seed = remoteRace.startedAt ?? -1;
    if (seed !== raceSeedRef.current) {
      raceSeedRef.current = seed;
      moveIndicesRef.current = [];
      finishedRef.current = false;
      setSize(remoteRace.size);
      setBoard([...remoteRace.initialBoard]);
      setMoves(0);
      setElapsedSec(0);
      setHistory([]);
      setLastScore(0);
      setStatus('PLAYING');
    }
  }, [multiplayer, remoteRace]);

  useEffect(() => {
    if (!multiplayer || !remoteRace) return;
    if (
      multiplayer.roomStatus === 'finished' ||
      myStanding?.status === 'finished' ||
      myStanding?.status === 'lost'
    ) {
      setStatus('GAME_OVER');
      finishedRef.current = true;
    }
  }, [multiplayer, remoteRace, myStanding?.status]);

  const correctCount = useMemo(() => {
    let count = 0;
    for (let i = 0; i < board.length - 1; i++) {
      if (board[i] === i + 1) count++;
    }
    return count;
  }, [board]);

  const startNewGame = useCallback(
    (nextSize: PuzzleSize = size) => {
      if (multiplayer) return;
      setSize(nextSize);
      setBoard(shuffleBoard(nextSize));
      setMoves(0);
      setElapsedSec(0);
      setHistory([]);
      setLastScore(0);
      finishedRef.current = false;
      setStatus('PLAYING');
      onScoreUpdate(0);
      soundFx.move();
    },
    [size, onScoreUpdate, multiplayer],
  );

  useGameSdkBridge({
    metadata,
    status,
    score: lastScore > 0 ? lastScore : correctCount * 25,
    onStart: () => startNewGame(size),
    onPause: () => {
      if (!multiplayer) setStatus((s) => (s === 'PLAYING' ? 'PAUSED' : s));
    },
    onResume: () => {
      if (!multiplayer) setStatus((s) => (s === 'PAUSED' ? 'PLAYING' : s));
    },
    onRegisterSdk,
  });

  useEffect(() => {
    if (status !== 'PLAYING' || (!multiplayer && moves === 0)) return;
    const timer = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [status, moves, multiplayer]);

  const commitSlide = useCallback(
    (index: number) => {
      if (status !== 'PLAYING' || finishedRef.current) return;
      const result = slideTileAt(board, size, index);
      if (!result) return;

      const nextMoves = moves + result.steps;
      if (multiplayer) {
        moveIndicesRef.current = [...moveIndicesRef.current, index];
      } else {
        setHistory((prev) => [...prev.slice(-39), { board, moves }]);
      }
      setBoard(result.board);
      setMoves(nextMoves);
      soundFx.move();

      let nextCorrect = 0;
      for (let i = 0; i < result.board.length - 1; i++) {
        if (result.board[i] === i + 1) nextCorrect++;
      }

      if (isSolved(result.board)) {
        finishedRef.current = true;
        const finalScore = computePuzzleScore(size, nextMoves, elapsedSec);
        setLastScore(finalScore);
        onScoreUpdate(finalScore);
        setStatus('GAME_OVER');
        soundFx.win();

        if (multiplayer) {
          multiplayer.sendAction({
            type: 'sliding_solve',
            moveIndices: moveIndicesRef.current,
          });
        } else {
          onMatchFinish({
            score: finalScore,
            durationSec: Math.max(5, elapsedSec),
            won: true,
            mode: 'single',
          });
        }
      } else {
        onScoreUpdate(nextCorrect * 25);
      }
    },
    [board, size, moves, elapsedSec, status, onScoreUpdate, onMatchFinish, multiplayer],
  );

  const slideByDirection = useCallback(
    (dir: 'up' | 'down' | 'left' | 'right') => {
      if (status !== 'PLAYING') return;
      const blankIdx = board.indexOf(0);
      const br = Math.floor(blankIdx / size);
      const bc = blankIdx % size;

      let targetRow = br;
      let targetCol = bc;
      if (dir === 'up') targetRow = br + 1;
      if (dir === 'down') targetRow = br - 1;
      if (dir === 'left') targetCol = bc + 1;
      if (dir === 'right') targetCol = bc - 1;

      if (targetRow >= 0 && targetRow < size && targetCol >= 0 && targetCol < size) {
        commitSlide(targetRow * size + targetCol);
      }
    },
    [board, size, status, commitSlide],
  );

  const handleUndo = useCallback(() => {
    if (multiplayer || history.length === 0 || status !== 'PLAYING') return;
    const prev = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    setBoard(prev.board);
    setMoves(prev.moves);
    soundFx.move();
  }, [history, status, multiplayer]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (status !== 'PLAYING') return;
      const key = e.key.toLowerCase();
      if (key === 'arrowup' || key === 'w') {
        e.preventDefault();
        slideByDirection('up');
      } else if (key === 'arrowdown' || key === 's') {
        e.preventDefault();
        slideByDirection('down');
      } else if (key === 'arrowleft' || key === 'a') {
        e.preventDefault();
        slideByDirection('left');
      } else if (key === 'arrowright' || key === 'd') {
        e.preventDefault();
        slideByDirection('right');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [slideByDirection, status]);

  const totalTiles = size * size - 1;

  const sortedStandings = useMemo(() => {
    const list = [...(remoteRace?.standings ?? [])];
    return list.sort((a, b) => {
      if (a.rank !== null && b.rank !== null) return a.rank - b.rank;
      if (a.rank !== null) return -1;
      if (b.rank !== null) return 1;
      return 0;
    });
  }, [remoteRace?.standings]);

  const solvingRemaining = sortedStandings.filter((s) => s.status === 'solving').length;

  return (
    <div className="w-full max-w-[680px] flex flex-col items-center gap-5 select-none">
      {/* Top Controls & Size Switcher (Solo only) */}
      {!multiplayer ? (
        <div className="w-full flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 bg-[#FFFDF5] nb-border-2 p-1">
            {([3, 4, 5] as PuzzleSize[]).map((gridSize) => (
              <button
                key={gridSize}
                type="button"
                onClick={() => startNewGame(gridSize)}
                className={`px-3 py-1.5 font-mono text-xs font-bold transition-colors whitespace-nowrap ${
                  size === gridSize
                    ? 'bg-[#FFE14D] text-[#171717] border-2 border-[#171717]'
                    : 'text-neutral-700 hover:bg-white'
                }`}
              >
                {gridSize}×{gridSize} {gridSize === 4 ? '(15)' : ''}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onOpenLan && (
              <button
                type="button"
                onClick={onOpenLan}
                className="nb-btn bg-[#6685FF] text-white px-3 py-1.5 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap"
              >
                <Wifi className="w-3.5 h-3.5" /> LAN Race
              </button>
            )}
            <button
              type="button"
              onClick={handleUndo}
              disabled={history.length === 0 || status !== 'PLAYING'}
              className="nb-btn bg-white px-3 py-1.5 text-xs font-bold flex items-center gap-1.5 disabled:opacity-40 whitespace-nowrap"
            >
              <Undo2 className="w-3.5 h-3.5" /> Undo
            </button>
            <button
              type="button"
              onClick={() => setStatus((s) => (s === 'PAUSED' ? 'PLAYING' : s === 'PLAYING' ? 'PAUSED' : s))}
              disabled={status === 'GAME_OVER'}
              className="nb-btn bg-white px-3 py-1.5 text-xs font-bold flex items-center gap-1.5 disabled:opacity-40 whitespace-nowrap"
            >
              {status === 'PAUSED' ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
              {status === 'PAUSED' ? 'Resume' : 'Pause'}
            </button>
            <button
              type="button"
              onClick={() =>
                onSaveSnapshot(
                  { size, board, moves, elapsedSec },
                  correctCount * 25,
                  `${size}×${size} (${moves} moves)`,
                )
              }
              disabled={status === 'GAME_OVER'}
              className="nb-btn bg-[#B7F7A8] px-3 py-1.5 text-xs font-bold flex items-center gap-1.5 disabled:opacity-40 whitespace-nowrap"
            >
              <Save className="w-3.5 h-3.5" /> Save
            </button>
            <button
              type="button"
              onClick={() => startNewGame(size)}
              className="nb-btn bg-[#FFE14D] px-3 py-1.5 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap"
            >
              <Shuffle className="w-3.5 h-3.5" /> Shuffle
            </button>
          </div>
        </div>
      ) : (
        sortedStandings.length > 0 && (
          <div className="w-full nb-border-2 bg-[#FFFDF5] p-3 space-y-2">
            <div className="flex items-center justify-between font-mono text-[11px] font-bold text-neutral-600">
              <span>{size}×{size} RACE STANDINGS (BOARDS ARE PRIVATE)</span>
              <span>{solvingRemaining} STILL SOLVING</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {sortedStandings.map((st) => {
                const isMe = st.playerId === multiplayer.playerId;
                const pillBg =
                  st.status === 'lost'
                    ? 'bg-[#FF70A6] text-[#171717]'
                    : st.rank === 1
                      ? 'bg-[#FFE14D] text-[#171717]'
                      : st.status === 'finished'
                        ? 'bg-[#B7F7A8] text-[#171717]'
                        : 'bg-white text-neutral-700';
                return (
                  <div
                    key={st.playerId}
                    className={`nb-border-2 px-2.5 py-1 font-mono text-xs font-bold flex items-center gap-1.5 ${pillBg} ${
                      isMe ? 'ring-2 ring-[#6685FF]' : ''
                    }`}
                  >
                    <span>{formatRankLabel(st.rank, st.status)}</span>
                    <span>·</span>
                    <span>{isMe ? `${st.name} (YOU)` : st.name}</span>
                    {st.status !== 'solving' && st.elapsedMs !== null && (
                      <span className="text-[10px] opacity-80">({formatMs(st.elapsedMs)})</span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )
      )}

      {/* Live Metrics Bar */}
      <div className="w-full grid grid-cols-3 gap-3">
        <div className="nb-border bg-[#FFFDF5] px-4 py-2.5 text-center">
          <div className="font-mono text-[11px] font-bold text-neutral-600">MOVES</div>
          <div className="font-display text-2xl tabular-nums text-[#171717]">{moves}</div>
        </div>
        <div className="nb-border bg-[#FFE14D] px-4 py-2.5 text-center">
          <div className="font-mono text-[11px] font-bold text-[#171717]">TIME</div>
          <div className="font-display text-2xl tabular-nums text-[#171717]">{formatDuration(elapsedSec)}</div>
        </div>
        <div className="nb-border bg-[#B7F7A8] px-4 py-2.5 text-center">
          <div className="font-mono text-[11px] font-bold text-[#171717]">LOCKED</div>
          <div className="font-display text-2xl tabular-nums text-[#171717]">
            {correctCount}/{totalTiles}
          </div>
        </div>
      </div>

      {/* Neobrutalist Sliding Board */}
      <div className="relative w-full max-w-[460px] aspect-square nb-border nb-shadow-lg bg-[#171717] p-2.5 sm:p-3.5">
        <div
          className="w-full h-full grid gap-2 sm:gap-2.5 touch-none"
          style={{
            gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))`,
            gridTemplateRows: `repeat(${size}, minmax(0, 1fr))`,
          }}
          onTouchStart={(e) => {
            touchStartRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
          }}
          onTouchEnd={(e) => {
            if (!touchStartRef.current) return;
            const dx = e.changedTouches[0].clientX - touchStartRef.current.x;
            const dy = e.changedTouches[0].clientY - touchStartRef.current.y;
            touchStartRef.current = null;
            if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
            if (Math.abs(dx) > Math.abs(dy)) {
              slideByDirection(dx > 0 ? 'right' : 'left');
            } else {
              slideByDirection(dy > 0 ? 'down' : 'up');
            }
          }}
        >
          {board.map((val, idx) => {
            if (val === 0) {
              return (
                <div
                  key="blank"
                  aria-label="Empty slot"
                  className="w-full h-full bg-[#242429] border-2 border-dashed border-neutral-600 flex items-center justify-center"
                >
                  <span className="font-mono text-[10px] font-bold text-neutral-500">EMPTY</span>
                </div>
              );
            }

            const isHome = val === idx + 1;
            const movable = canSlideTile(board, size, idx);
            const tileBg = isHome ? 'bg-[#B7F7A8]' : movable ? 'bg-[#FFFDF5] hover:bg-[#FFE14D]' : 'bg-white';

            return (
              <button
                key={val}
                type="button"
                onClick={() => commitSlide(idx)}
                disabled={!movable || status !== 'PLAYING'}
                aria-label={`Tile ${val}${isHome ? ', in solved position' : ''}`}
                className={`relative w-full h-full border-[3px] border-[#171717] transition-transform duration-100 flex items-center justify-center font-display ${
                  size === 5 ? 'text-xl sm:text-2xl' : 'text-2xl sm:text-4xl'
                } text-[#171717] ${tileBg} ${
                  movable && status === 'PLAYING'
                    ? 'cursor-pointer shadow-[3px_3px_0px_#000] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none'
                    : 'cursor-default shadow-[2px_2px_0px_#000]'
                }`}
              >
                {val}
                {isHome && (
                  <span
                    className="absolute top-1 right-1.5 font-mono text-[9px] font-bold text-[#171717]/70"
                    aria-hidden="true"
                  >
                    OK
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Pause Curtain */}
        {!multiplayer && status === 'PAUSED' && (
          <div className="absolute inset-0 bg-[#171717]/90 flex flex-col items-center justify-center p-6 text-center z-10">
            <h3 className="font-display text-3xl text-[#FFE14D] mb-2">PUZZLE PAUSED</h3>
            <p className="font-mono text-xs text-neutral-300 mb-5">Timer paused at {formatDuration(elapsedSec)}</p>
            <button
              type="button"
              onClick={() => setStatus('PLAYING')}
              className="nb-btn bg-[#B7F7A8] px-6 py-2.5 text-sm font-bold flex items-center gap-2"
            >
              <Play className="w-4 h-4" /> Resume Puzzle
            </button>
          </div>
        )}

        {/* Solved Victory / Online Race Curtain */}
        {status === 'GAME_OVER' && (
          <div className="absolute inset-0 bg-[#FFE14D]/95 flex flex-col items-center justify-center p-5 sm:p-6 text-center z-10 border-[3px] border-[#171717] overflow-y-auto">
            {multiplayer ? (
              <>
                <Trophy className="w-11 h-11 text-[#171717] mb-2" />
                <h3 className="font-display text-2xl sm:text-3xl text-[#171717]">
                  {myStanding?.status === 'lost'
                    ? 'YOU LOST (LAST UNSOLVED)'
                    : myStanding?.rank === 1
                      ? '1ST PLACE — WINNER!'
                      : `${formatRankLabel(myStanding?.rank ?? null, myStanding?.status ?? 'finished')} PLACE!`}
                </h3>
                <p className="font-mono text-xs font-bold text-[#171717] mt-1 mb-3">
                  {multiplayer.roomStatus === 'finished'
                    ? 'Final Race Podium'
                    : `${solvingRemaining} player(s) still solving...`}
                </p>

                <div className="w-full max-w-sm space-y-1.5 mb-4 text-left">
                  {sortedStandings.map((st) => (
                    <div
                      key={st.playerId}
                      className={`nb-border-2 px-3 py-1.5 flex items-center justify-between font-mono text-xs font-bold ${
                        st.status === 'lost'
                          ? 'bg-[#FF70A6]'
                          : st.rank === 1
                            ? 'bg-[#B7F7A8]'
                            : 'bg-white'
                      }`}
                    >
                      <span>
                        {formatRankLabel(st.rank, st.status)} · {st.name}
                        {st.playerId === multiplayer.playerId ? ' (YOU)' : ''}
                      </span>
                      <span>
                        {st.status === 'solving'
                          ? 'Solving...'
                          : `${formatMs(st.elapsedMs)}${st.moves ? ` · ${st.moves}mv` : ''}`}
                      </span>
                    </div>
                  ))}
                </div>

                {multiplayer.roomStatus === 'finished' &&
                  (multiplayer.isHost ? (
                    <button
                      type="button"
                      onClick={() => multiplayer.onRematchRequest?.()}
                      className="nb-btn bg-[#171717] text-[#FFE14D] px-6 py-2.5 text-sm font-bold flex items-center gap-2"
                    >
                      <RotateCcw className="w-4 h-4" /> New Race (Same Room)
                    </button>
                  ) : (
                    <div className="font-mono text-xs font-bold text-[#171717]">
                      Waiting for Host to start another race...
                    </div>
                  ))}
              </>
            ) : (
              <>
                <Trophy className="w-12 h-12 text-[#171717] mb-2" />
                <h3 className="font-display text-3xl sm:text-4xl text-[#171717]">PUZZLE SOLVED</h3>
                <p className="font-mono text-xs sm:text-sm font-bold text-[#171717] mt-2 mb-5">
                  {moves} moves · {formatDuration(elapsedSec)} · Score {lastScore}
                </p>
                <button
                  type="button"
                  onClick={() => startNewGame(size)}
                  className="nb-btn bg-[#171717] text-[#FFE14D] px-6 py-2.5 text-sm font-bold flex items-center gap-2"
                >
                  <RotateCcw className="w-4 h-4" /> Play Again
                </button>
              </>
            )}
          </div>
        )}
      </div>

      {/* On-Screen Directional Pad (mobile/tablet accessibility) */}
      <div className="flex sm:hidden items-center justify-center gap-2">
        <button
          type="button"
          onClick={() => slideByDirection('left')}
          aria-label="Slide left"
          className="nb-btn bg-white p-3"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => slideByDirection('up')}
          aria-label="Slide up"
          className="nb-btn bg-white p-3"
        >
          <ArrowUp className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => slideByDirection('down')}
          aria-label="Slide down"
          className="nb-btn bg-white p-3"
        >
          <ArrowDown className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => slideByDirection('right')}
          aria-label="Slide right"
          className="nb-btn bg-white p-3"
        >
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>

      <p className="font-mono text-xs text-neutral-600 text-center">
        Click any aligned tile to slide entire rows/columns, or use Arrow Keys / WASD / swipe.
      </p>
    </div>
  );
};

export const SlidingPuzzleGame: React.FC<GameComponentProps> = (props) => {
  const ownerId = useArcadeStore((s) => s.getOwnerId());
  const username = useArcadeStore((s) => s.username);
  const [lanOpen, setLanOpen] = useState(false);

  const lan = useLanRoom(ownerId, username || 'Player', 'sliding-puzzle');

  if (props.multiplayer) {
    return <SlidingPuzzleCore {...props} />;
  }

  if (lanOpen) {
    const rRoom = lan.raceRoom;
    const isPlayingRace = rRoom && (rRoom.status === 'active' || rRoom.status === 'finished');
    if (isPlayingRace && rRoom) {
      const me = rRoom.players.find((p) => p.playerId === ownerId);
      const opponent = rRoom.players.find((p) => p.playerId !== ownerId);
      const lanMpContext: MultiplayerContextProps = {
        roomCode: rRoom.code,
        playerRole: me?.role ?? 'guest',
        playerId: ownerId,
        isHost: lan.isHost,
        opponentName: opponent?.name ?? 'LAN Rivals',
        players: rRoom.players,
        roomStatus: rRoom.status,
        sendAction: lan.sendAction,
        latestServerState: rRoom.state as unknown as Record<string, unknown>,
        connected: lan.connected,
        onRematchRequest: lan.playAgain,
      };
      return (
        <div className="w-full max-w-[680px] space-y-4">
          <div className="nb-border-2 bg-[#FFE14D] px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 font-mono text-xs font-bold">
            <span>
              LAN RACE · ROOM {rRoom.code} · {rRoom.players.length} PLAYERS
            </span>
            <button
              type="button"
              onClick={() => {
                lan.leaveRoom();
                setLanOpen(false);
              }}
              className="nb-btn bg-white px-2.5 py-1 text-[11px] font-bold"
            >
              Exit LAN Race
            </button>
          </div>
          <SlidingPuzzleCore
            {...props}
            multiplayer={lanMpContext}
          />
        </div>
      );
    }

    return (
      <div className="w-full max-w-[680px]">
        <LanLobbyPanel
          lan={lan}
          myPlayerId={ownerId}
          fixedGameId="sliding-puzzle"
          onBack={() => {
            lan.leaveRoom();
            setLanOpen(false);
          }}
        />
      </div>
    );
  }

  return <SlidingPuzzleCore {...props} onOpenLan={() => setLanOpen(true)} />;
};
