export type CrossDifficulty = 'easy' | 'medium' | 'hard';
export type MathOp = '+' | '−' | '×' | '÷';

export interface CrossEquation {
  id: string;
  cells: [number, number][];
  op: MathOp;
}

export type CrossCell =
  | { kind: 'op'; symbol: MathOp | '=' }
  | { kind: 'clue'; value: number }
  | { kind: 'input'; solution: number; userValue: number | null; bankTileId: string | null };

export interface CrossBankTile {
  id: string;
  value: number;
  used: boolean;
}

export interface CrossMathPuzzle {
  difficulty: CrossDifficulty;
  rows: number;
  cols: number;
  grid: (CrossCell | null)[][];
  equations: CrossEquation[];
  bank: CrossBankTile[];
}

function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function pickRandom<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function checkEquation(a: number, op: MathOp, b: number, c: number): boolean {
  if (op === '+') return a + b === c;
  if (op === '−') return a - b === c;
  if (op === '×') return a * b === c;
  return b !== 0 && a % b === 0 && a / b === c;
}

function makeForwardEq(
  a: number,
  allowedOps: MathOp[],
): { op: MathOp; b: number; c: number } {
  const ops = [...allowedOps].sort(() => Math.random() - 0.5);
  for (const op of ops) {
    if (op === '÷') {
      const divs: number[] = [];
      for (let d = 2; d <= Math.min(12, Math.floor(a / 2)); d++) {
        if (a % d === 0) divs.push(d);
      }
      if (divs.length > 0) {
        const b = pickRandom(divs);
        return { op, b, c: a / b };
      }
    } else if (op === '×' && a <= 14) {
      const b = randInt(2, 6);
      return { op, b, c: a * b };
    } else if (op === '−' && a >= 5) {
      const b = randInt(1, a - 2);
      return { op, b, c: a - b };
    } else if (op === '+' && a <= 35) {
      const b = randInt(2, 18);
      return { op, b, c: a + b };
    }
  }
  const b = randInt(1, 14);
  return { op: '+', b, c: a + b };
}

function makeReverseEqFromRight(
  c: number,
  allowedOps: MathOp[],
): { a: number; op: MathOp; b: number } {
  const ops = [...allowedOps].sort(() => Math.random() - 0.5);
  for (const op of ops) {
    if (op === '−' && c <= 22) {
      const b = randInt(2, 12);
      return { a: c + b, op, b };
    }
    if (op === '+' && c >= 4) {
      const b = randInt(1, c - 1);
      return { a: c - b, op, b };
    }
    if (op === '×' && c >= 6) {
      const divs: number[] = [];
      for (let d = 2; d <= Math.min(9, Math.floor(c / 2)); d++) {
        if (c % d === 0) divs.push(d);
      }
      if (divs.length > 0) {
        const b = pickRandom(divs);
        return { a: c / b, op, b };
      }
    }
    if (op === '÷' && c >= 2 && c <= 12) {
      const b = randInt(2, 5);
      return { a: c * b, op, b };
    }
  }
  if (c >= 3) {
    const b = randInt(1, c - 1);
    return { a: c - b, op: '+', b };
  }
  const b = randInt(2, 9);
  return { a: c + b, op: '−', b };
}

function linkTwoFixedWithLeft(b: number, c: number): { a: number; op: MathOp } {
  if (c > b) return { a: c - b, op: '+' };
  if (b > c && c >= 1) return { a: c + b, op: '−' };
  return { a: c + b, op: '−' };
}

function combineKnownPair(
  a: number,
  b: number,
  allowedOps: MathOp[],
): { op: MathOp; c: number } {
  if (allowedOps.includes('÷') && b >= 2 && a % b === 0 && a / b >= 1) {
    return { op: '÷', c: a / b };
  }
  if (allowedOps.includes('×') && a <= 12 && b <= 12 && Math.random() < 0.35) {
    return { op: '×', c: a * b };
  }
  if (allowedOps.includes('−') && a > b && Math.random() < 0.5) {
    return { op: '−', c: a - b };
  }
  return { op: '+', c: a + b };
}

export function generateCrossMathPuzzle(difficulty: CrossDifficulty): CrossMathPuzzle {
  const ops: MathOp[] =
    difficulty === 'easy'
      ? ['+', '−']
      : difficulty === 'medium'
        ? ['+', '−', '×']
        : ['+', '−', '×', '÷'];

  const rows = difficulty === 'easy' ? 7 : difficulty === 'medium' ? 9 : 11;
  const cols = difficulty === 'easy' ? 9 : difficulty === 'medium' ? 9 : 11;

  const nums = new Map<string, number>();
  const key = (r: number, c: number) => `${r},${c}`;
  const eqDefs: { r0: number; c0: number; dr: number; dc: number; op: MathOp }[] = [];

  const addEq = (r0: number, c0: number, dr: number, dc: number, op: MathOp) => {
    eqDefs.push({ r0, c0, dr, dc, op });
  };

  if (difficulty === 'easy') {
    const n00 = randInt(4, 18);
    const h1 = makeForwardEq(n00, ops);
    nums.set(key(0, 0), n00);
    nums.set(key(0, 2), h1.b);
    nums.set(key(0, 4), h1.c);
    addEq(0, 0, 0, 1, h1.op);

    const v1 = makeForwardEq(h1.b, ops);
    nums.set(key(2, 2), v1.b);
    nums.set(key(4, 2), v1.c);
    addEq(0, 2, 1, 0, v1.op);

    const v2 = makeForwardEq(h1.c, ops);
    nums.set(key(2, 4), v2.b);
    nums.set(key(4, 4), v2.c);
    addEq(0, 4, 1, 0, v2.op);

    const h2 = linkTwoFixedWithLeft(v1.c, v2.c);
    nums.set(key(4, 0), h2.a);
    addEq(4, 0, 0, 1, h2.op);

    const h3 = makeForwardEq(v2.b, ops);
    nums.set(key(2, 6), h3.b);
    nums.set(key(2, 8), h3.c);
    addEq(2, 4, 0, 1, h3.op);

    const v3 = makeForwardEq(h3.c, ops);
    nums.set(key(4, 8), v3.b);
    nums.set(key(6, 8), v3.c);
    addEq(2, 8, 1, 0, v3.op);
  } else if (difficulty === 'medium') {
    const n00 = randInt(6, 20);
    const h1 = makeForwardEq(n00, ops);
    nums.set(key(0, 0), n00);
    nums.set(key(0, 2), h1.b);
    nums.set(key(0, 4), h1.c);
    addEq(0, 0, 0, 1, h1.op);

    const v1 = makeForwardEq(h1.b, ops);
    nums.set(key(2, 2), v1.b);
    nums.set(key(4, 2), v1.c);
    addEq(0, 2, 1, 0, v1.op);

    const v2 = makeForwardEq(h1.c, ops);
    nums.set(key(2, 4), v2.b);
    nums.set(key(4, 4), v2.c);
    addEq(0, 4, 1, 0, v2.op);

    const h2 = linkTwoFixedWithLeft(v1.c, v2.c);
    nums.set(key(4, 0), h2.a);
    addEq(4, 0, 0, 1, h2.op);

    const v3 = makeForwardEq(h2.a, ops);
    nums.set(key(6, 0), v3.b);
    nums.set(key(8, 0), v3.c);
    addEq(4, 0, 1, 0, v3.op);

    const h3 = makeForwardEq(v2.b, ops);
    nums.set(key(2, 6), h3.b);
    nums.set(key(2, 8), h3.c);
    addEq(2, 4, 0, 1, h3.op);

    const v4 = makeForwardEq(h3.c, ops);
    nums.set(key(4, 8), v4.b);
    nums.set(key(6, 8), v4.c);
    addEq(2, 8, 1, 0, v4.op);

    const h4 = makeForwardEq(v3.b, ops);
    nums.set(key(6, 2), h4.b);
    nums.set(key(6, 4), h4.c);
    addEq(6, 0, 0, 1, h4.op);
  } else {
    const n00 = randInt(8, 22);
    const h1 = makeForwardEq(n00, ops);
    nums.set(key(0, 0), n00);
    nums.set(key(0, 2), h1.b);
    nums.set(key(0, 4), h1.c);
    addEq(0, 0, 0, 1, h1.op);

    const v1 = makeForwardEq(h1.b, ops);
    nums.set(key(2, 2), v1.b);
    nums.set(key(4, 2), v1.c);
    addEq(0, 2, 1, 0, v1.op);

    const v2 = makeForwardEq(h1.c, ops);
    nums.set(key(2, 4), v2.b);
    nums.set(key(4, 4), v2.c);
    addEq(0, 4, 1, 0, v2.op);

    const h2 = linkTwoFixedWithLeft(v1.c, v2.c);
    nums.set(key(4, 0), h2.a);
    addEq(4, 0, 0, 1, h2.op);

    const v3 = makeForwardEq(h2.a, ops);
    nums.set(key(6, 0), v3.b);
    nums.set(key(8, 0), v3.c);
    addEq(4, 0, 1, 0, v3.op);

    const h3 = makeForwardEq(v3.b, ops);
    nums.set(key(6, 2), h3.b);
    nums.set(key(6, 4), h3.c);
    addEq(6, 0, 0, 1, h3.op);

    const v4 = makeForwardEq(h3.b, ops);
    nums.set(key(8, 2), v4.b);
    nums.set(key(10, 2), v4.c);
    addEq(6, 2, 1, 0, v4.op);

    const h4 = linkTwoFixedWithLeft(v4.c, v4.c + randInt(3, 12));
    nums.set(key(10, 0), h4.a);
    nums.set(key(10, 4), v4.c + (h4.op === '+' ? h4.a : -h4.a));
    addEq(10, 0, 0, 1, h4.op);

    const bridge = makeForwardEq(v2.b, ops);
    nums.set(key(2, 6), bridge.b);
    nums.set(key(2, 8), bridge.c);
    addEq(2, 4, 0, 1, bridge.op);

    const n06 = randInt(4, 16);
    const v5 = combineKnownPair(n06, bridge.b, ops);
    nums.set(key(0, 6), n06);
    nums.set(key(4, 6), v5.c);
    addEq(0, 6, 1, 0, v5.op);

    const n08 = randInt(3, 14);
    const v6 = combineKnownPair(n08, bridge.c, ops);
    nums.set(key(0, 8), n08);
    nums.set(key(4, 8), v6.c);
    addEq(0, 8, 1, 0, v6.op);

    const h6 = combineKnownPair(n06, n08, ops);
    nums.set(key(0, 10), h6.c);
    addEq(0, 6, 0, 1, h6.op);

    const h7 = combineKnownPair(v5.c, v6.c, ['+', '−']);
    nums.set(key(4, 10), h7.c);
    addEq(4, 6, 0, 1, h7.op);

    const v7 = makeForwardEq(h7.c, ['+', '−']);
    nums.set(key(6, 10), v7.b);
    nums.set(key(8, 10), v7.c);
    addEq(4, 10, 1, 0, v7.op);

    const h8 = makeReverseEqFromRight(v7.c, ['+', '−']);
    nums.set(key(8, 6), h8.a);
    nums.set(key(8, 8), h8.b);
    addEq(8, 6, 0, 1, h8.op);

    const n68 = randInt(4, 15);
    const v8 = combineKnownPair(n68, h8.b, ['+', '−']);
    nums.set(key(6, 8), n68);
    nums.set(key(10, 8), v8.c);
    addEq(6, 8, 1, 0, v8.op);
  }

  const numKeys = Array.from(nums.keys());
  const clueCount = Math.max(
    3,
    Math.round(numKeys.length * (difficulty === 'easy' ? 0.42 : difficulty === 'medium' ? 0.36 : 0.30)),
  );
  const shuffledKeys = [...numKeys].sort(() => Math.random() - 0.5);
  const clueSet = new Set(shuffledKeys.slice(0, clueCount));

  const grid: (CrossCell | null)[][] = Array.from({ length: rows }, () =>
    Array<CrossCell | null>(cols).fill(null),
  );

  const bankValues: number[] = [];
  for (const [k, val] of nums.entries()) {
    const [r, c] = k.split(',').map(Number);
    if (clueSet.has(k)) {
      grid[r][c] = { kind: 'clue', value: val };
    } else {
      grid[r][c] = { kind: 'input', solution: val, userValue: null, bankTileId: null };
      bankValues.push(val);
    }
  }

  const equations: CrossEquation[] = eqDefs.map((def, idx) => {
    const cells: [number, number][] = [];
    for (let step = 0; step < 5; step++) {
      cells.push([def.r0 + def.dr * step, def.c0 + def.dc * step]);
    }
    const [opR, opC] = cells[1];
    const [eqR, eqC] = cells[3];
    grid[opR][opC] = { kind: 'op', symbol: def.op };
    grid[eqR][eqC] = { kind: 'op', symbol: '=' };
    return {
      id: `eq-${idx}`,
      cells,
      op: def.op,
    };
  });

  const bank: CrossBankTile[] = bankValues
    .sort(() => Math.random() - 0.5)
    .map((value, idx) => ({
      id: `tile-${idx}-${value}`,
      value,
      used: false,
    }));

  return { difficulty, rows, cols, grid, equations, bank };
}

export function evaluateCrossMathBoard(puzzle: CrossMathPuzzle): {
  allFilled: boolean;
  allValid: boolean;
  validEqCount: number;
  equationStatus: Record<string, 'pending' | 'valid' | 'invalid'>;
} {
  const getVal = (r: number, c: number): number | null => {
    const cell = puzzle.grid[r]?.[c];
    if (!cell) return null;
    if (cell.kind === 'clue') return cell.value;
    if (cell.kind === 'input') return cell.userValue;
    return null;
  };

  let allFilled = true;
  for (let r = 0; r < puzzle.rows; r++) {
    for (let c = 0; c < puzzle.cols; c++) {
      const cell = puzzle.grid[r][c];
      if (cell?.kind === 'input' && cell.userValue === null) {
        allFilled = false;
      }
    }
  }

  const equationStatus: Record<string, 'pending' | 'valid' | 'invalid'> = {};
  let validEqCount = 0;
  let allValid = true;

  for (const eq of puzzle.equations) {
    const a = getVal(eq.cells[0][0], eq.cells[0][1]);
    const b = getVal(eq.cells[2][0], eq.cells[2][1]);
    const c = getVal(eq.cells[4][0], eq.cells[4][1]);

    if (a === null || b === null || c === null) {
      equationStatus[eq.id] = 'pending';
      allValid = false;
    } else if (checkEquation(a, eq.op, b, c)) {
      equationStatus[eq.id] = 'valid';
      validEqCount++;
    } else {
      equationStatus[eq.id] = 'invalid';
      allValid = false;
    }
  }

  return {
    allFilled,
    allValid: allFilled && allValid,
    validEqCount,
    equationStatus,
  };
}

/**
 * Strips hidden solution digits from a puzzle before sending to multiplayer clients,
 * while preserving the exact clues, operators, blank input slots, and shuffled Number Bank.
 */
export function sanitizePuzzleForMultiplayer(puzzle: CrossMathPuzzle): CrossMathPuzzle {
  return {
    ...puzzle,
    grid: puzzle.grid.map((row) =>
      row.map((cell) => {
        if (!cell) return null;
        if (cell.kind === 'input') {
          return {
            kind: 'input',
            solution: -1,
            userValue: null,
            bankTileId: null,
          };
        }
        return { ...cell };
      }),
    ),
    bank: puzzle.bank.map((t) => ({ ...t, used: false })),
  };
}

/**
 * Authoritatively checks a player's submitted Cross Math placements against
 * the server-held puzzle & multiset of Number Bank tile values.
 */
export function verifyCrossMathSubmission(
  serverPuzzle: CrossMathPuzzle,
  placements: { r: number; c: number; value: number }[],
): boolean {
  if (!Array.isArray(placements)) return false;

  const expectedInputCoords = new Set<string>();
  for (let r = 0; r < serverPuzzle.rows; r++) {
    for (let c = 0; c < serverPuzzle.cols; c++) {
      if (serverPuzzle.grid[r][c]?.kind === 'input') {
        expectedInputCoords.add(`${r},${c}`);
      }
    }
  }

  if (placements.length !== expectedInputCoords.size) return false;

  // Verify placed values form exact multiset of serverPuzzle.bank
  const bankCounts = new Map<number, number>();
  for (const tile of serverPuzzle.bank) {
    bankCounts.set(tile.value, (bankCounts.get(tile.value) ?? 0) + 1);
  }

  const testGrid = serverPuzzle.grid.map((row) => row.map((c) => (c ? { ...c } : null)));
  const seenCoords = new Set<string>();

  for (const item of placements) {
    if (!Number.isInteger(item.r) || !Number.isInteger(item.c) || !Number.isFinite(item.value)) {
      return false;
    }
    const coord = `${item.r},${item.c}`;
    if (!expectedInputCoords.has(coord) || seenCoords.has(coord)) return false;
    seenCoords.add(coord);

    const remaining = bankCounts.get(item.value) ?? 0;
    if (remaining <= 0) return false;
    bankCounts.set(item.value, remaining - 1);

    const cell = testGrid[item.r][item.c];
    if (!cell || cell.kind !== 'input') return false;
    cell.userValue = item.value;
  }

  const result = evaluateCrossMathBoard({ ...serverPuzzle, grid: testGrid });
  return result.allFilled && result.allValid;
}
