import React from 'react';
import type { GameComponentProps } from '../sdk/ArcadeGameSDK';
import { SnakeRushGame } from './SnakeRushGame';
import { PixelPongGame } from './PixelPongGame';
import { TicTacToeGame } from './TicTacToeGame';
import { SpaceBlasterGame } from './SpaceBlasterGame';
import { BlockMasterGame } from './BlockMasterGame';
import { ChessArenaGame } from './ChessArenaGame';
import { PixelRunnerGame } from './PixelRunnerGame';
import { MineHunterGame } from './MineHunterGame';
import { NumberMergeGame } from './NumberMergeGame';
import { MemoryMatchGame } from './MemoryMatchGame';
import { BrickBreakerGame } from './BrickBreakerGame';
import { SudokuMasterGame } from './SudokuMasterGame';

export const GAME_COMPONENTS: Record<string, React.FC<GameComponentProps>> = {
  'snake-rush': SnakeRushGame,
  'pixel-pong': PixelPongGame,
  'tic-tac-toe': TicTacToeGame,
  'space-blaster': SpaceBlasterGame,
  'block-master': BlockMasterGame,
  'chess-arena': ChessArenaGame,
  'pixel-runner': PixelRunnerGame,
  'mine-hunter': MineHunterGame,
  'number-merge': NumberMergeGame,
  'memory-match': MemoryMatchGame,
  'brick-breaker': BrickBreakerGame,
  'sudoku-master': SudokuMasterGame,
};

export function resolveGameComponent(slug: string): React.FC<GameComponentProps> | null {
  return GAME_COMPONENTS[slug] ?? null;
}
