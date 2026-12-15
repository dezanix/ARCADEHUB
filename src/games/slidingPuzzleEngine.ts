export type PuzzleSize = 3 | 4 | 5;

export function createSolvedBoard(size: PuzzleSize): number[] {
  const total = size * size;
  const board: number[] = [];
  for (let i = 1; i < total; i++) board.push(i);
  board.push(0);
  return board;
}

export function countInversions(board: number[]): number {
  let inv = 0;
  for (let i = 0; i < board.length; i++) {
    if (board[i] === 0) continue;
    for (let j = i + 1; j < board.length; j++) {
      if (board[j] !== 0 && board[i] > board[j]) inv++;
    }
  }
  return inv;
}

export function isSolvable(board: number[], size: PuzzleSize): boolean {
  const inversions = countInversions(board);
  if (size % 2 === 1) {
    return inversions % 2 === 0;
  }
  const blankIdx = board.indexOf(0);
  const blankRowFromBottom = size - Math.floor(blankIdx / size);
  if (blankRowFromBottom % 2 === 0) {
    return inversions % 2 === 1;
  }
  return inversions % 2 === 0;
}

export function isSolved(board: number[]): boolean {
  for (let i = 0; i < board.length - 1; i++) {
    if (board[i] !== i + 1) return false;
  }
  return board[board.length - 1] === 0;
}

export function shuffleBoard(size: PuzzleSize): number[] {
  const total = size * size;
  const nums = Array.from({ length: total }, (_, i) => i);
  for (let attempt = 0; attempt < 30; attempt++) {
    for (let i = nums.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [nums[i], nums[j]] = [nums[j], nums[i]];
    }
    if (!isSolvable(nums, size)) {
      const a = nums[0] === 0 ? 2 : 0;
      const b = nums[1] === 0 ? 2 : 1;
      [nums[a], nums[b]] = [nums[b], nums[a]];
    }
    if (!isSolved(nums)) {
      return [...nums];
    }
  }
  return createSolvedBoard(size);
}

export function canSlideTile(board: number[], size: PuzzleSize, index: number): boolean {
  const blankIdx = board.indexOf(0);
  if (index === blankIdx || index < 0 || index >= board.length) return false;
  const r1 = Math.floor(index / size);
  const c1 = index % size;
  const r2 = Math.floor(blankIdx / size);
  const c2 = blankIdx % size;
  return r1 === r2 || c1 === c2;
}

export function slideTileAt(
  board: number[],
  size: PuzzleSize,
  index: number,
): { board: number[]; steps: number } | null {
  const blankIdx = board.indexOf(0);
  if (index === blankIdx || index < 0 || index >= board.length) return null;

  const r = Math.floor(index / size);
  const c = index % size;
  const br = Math.floor(blankIdx / size);
  const bc = blankIdx % size;

  if (r !== br && c !== bc) return null;

  const next = [...board];
  let steps = 0;

  if (r === br) {
    const dir = c < bc ? -1 : 1;
    for (let col = bc; col !== c; col += dir) {
      next[r * size + col] = next[r * size + col + dir];
      steps++;
    }
    next[index] = 0;
  } else {
    const dir = r < br ? -1 : 1;
    for (let row = br; row !== r; row += dir) {
      next[row * size + c] = next[(row + dir) * size + c];
      steps++;
    }
    next[index] = 0;
  }

  return { board: next, steps };
}

/**
 * Authoritatively replays a sequence of tile click indices from initialBoard
 * to verify the board truly reaches the solved state.
 */
export function verifySlidingMoveSequence(
  initialBoard: number[],
  size: PuzzleSize,
  moveIndices: number[],
): { valid: boolean; totalSteps: number } {
  if (!Array.isArray(moveIndices) || moveIndices.length === 0 || moveIndices.length > 5000) {
    return { valid: false, totalSteps: 0 };
  }
  let current = [...initialBoard];
  let totalSteps = 0;
  for (const idx of moveIndices) {
    if (!Number.isInteger(idx)) return { valid: false, totalSteps: 0 };
    const res = slideTileAt(current, size, idx);
    if (!res) return { valid: false, totalSteps: 0 };
    current = res.board;
    totalSteps += res.steps;
  }
  return { valid: isSolved(current), totalSteps };
}
