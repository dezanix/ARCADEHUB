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

export const HARD_MAX_VALUE = 150;

function randInt(min: number, max: number): number {
  if (max <= min) return min;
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
  maxVal = 999,
  preferHigh = false,
): { op: MathOp; b: number; c: number } {
  const ops = [...allowedOps].sort(() => Math.random() - 0.5);
  for (const op of ops) {
    if (op === '÷') {
      const divs: number[] = [];
      for (let d = 2; d <= Math.min(15, Math.floor(a / 2)); d++) {
        if (a % d === 0 && a / d <= maxVal && a / d >= 1) divs.push(d);
      }
      if (divs.length > 0) {
        const b = pickRandom(divs);
        return { op, b, c: a / b };
      }
    } else if (op === '×' && a >= 2 && a <= Math.min(18, Math.floor(maxVal / 2))) {
      const maxFactor = Math.min(12, Math.floor(maxVal / a));
      if (maxFactor >= 2) {
        if (preferHigh) {
          const minHighFactor = Math.ceil(100 / a);
          if (minHighFactor <= maxFactor && minHighFactor >= 2) {
            const b = randInt(minHighFactor, maxFactor);
            return { op, b, c: a * b };
          }
        }
        const b = randInt(2, Math.min(6, maxFactor));
        return { op, b, c: a * b };
      }
    } else if (op === '−' && a >= 5) {
      if (preferHigh && a >= 104) {
        const b = randInt(2, Math.min(a - 100, 40));
        return { op, b, c: a - b };
      }
      const b = randInt(1, Math.min(a - 2, maxVal));
      return { op, b, c: a - b };
    } else if (op === '+' && a <= maxVal - 2) {
      if (preferHigh && a >= 55 && a < 100 && maxVal >= 100) {
        const lowB = 100 - a;
        const highB = Math.min(60, maxVal - a);
        if (highB >= lowB) {
          const b = randInt(lowB, highB);
          return { op, b, c: a + b };
        }
      }
      const maxB = Math.min(preferHigh ? 48 : 18, maxVal - a);
      if (maxB >= 2) {
        const b = randInt(2, maxB);
        return { op, b, c: a + b };
      }
    }
  }
  if (a <= maxVal - 1) {
    const b = randInt(1, Math.min(14, maxVal - a));
    return { op: '+', b, c: a + b };
  }
  const b = randInt(1, Math.max(1, a - 1));
  return { op: '−', b, c: a - b };
}

function makeReverseEqFromRight(
  c: number,
  allowedOps: MathOp[],
  maxVal = 999,
  preferHigh = false,
): { a: number; op: MathOp; b: number } {
  const ops = [...allowedOps].sort(() => Math.random() - 0.5);
  for (const op of ops) {
    if (op === '−' && c <= maxVal - 2) {
      if (preferHigh && c >= 55 && c <= 145 && maxVal >= 100) {
        const minA = Math.max(100, c + 2);
        if (minA <= maxVal) {
          const a = randInt(minA, maxVal);
          return { a, op, b: a - c };
        }
      }
      const b = randInt(2, Math.min(18, maxVal - c));
      return { a: c + b, op, b };
    }
    if (op === '+' && c >= 4) {
      const b = randInt(1, Math.min(c - 1, 60));
      return { a: c - b, op, b };
    }
    if (op === '×' && c >= 6) {
      const divs: number[] = [];
      for (let d = 2; d <= Math.min(12, Math.floor(c / 2)); d++) {
        if (c % d === 0 && c / d <= maxVal) divs.push(d);
      }
      if (divs.length > 0) {
        const b = pickRandom(divs);
        return { a: c / b, op, b };
      }
    }
    if (op === '÷' && c >= 2 && c <= Math.floor(maxVal / 2)) {
      const maxB = Math.min(12, Math.floor(maxVal / c));
      if (maxB >= 2) {
        if (preferHigh) {
          const minHighB = Math.ceil(100 / c);
          if (minHighB <= maxB && minHighB >= 2) {
            const b = randInt(minHighB, maxB);
            return { a: c * b, op, b };
          }
        }
        const b = randInt(2, Math.min(5, maxB));
        return { a: c * b, op, b };
      }
    }
  }
  if (c >= 3) {
    const b = randInt(1, c - 1);
    return { a: c - b, op: '+', b };
  }
  const b = randInt(2, Math.min(9, maxVal - c));
  return { a: c + b, op: '−', b };
}

function linkTwoFixedWithLeft(
  b: number,
  c: number,
  maxVal = 999,
): { a: number; op: MathOp } {
  if (c > b && c - b <= maxVal) return { a: c - b, op: '+' };
  if (c + b <= maxVal) return { a: c + b, op: '−' };
  if (b !== 0 && c % b === 0 && c / b >= 1 && c / b <= maxVal) {
    return { a: c / b, op: '×' };
  }
  return { a: Math.max(1, Math.min(maxVal, c + b)), op: '−' };
}

function combineKnownPair(
  a: number,
  b: number,
  allowedOps: MathOp[],
  maxVal = 999,
): { op: MathOp; c: number } {
  if (allowedOps.includes('÷') && b >= 2 && a % b === 0 && a / b >= 1 && a / b <= maxVal) {
    return { op: '÷', c: a / b };
  }
  if (allowedOps.includes('×') && a <= 15 && b <= 15 && a * b <= maxVal && Math.random() < 0.38) {
    return { op: '×', c: a * b };
  }
  if (allowedOps.includes('−') && a > b && (a + b > maxVal || Math.random() < 0.55)) {
    return { op: '−', c: a - b };
  }
  if (a + b <= maxVal) {
    return { op: '+', c: a + b };
  }
  if (a > b) {
    return { op: '−', c: a - b };
  }
  return { op: '+', c: Math.min(maxVal, a + b) };
}

function buildHardLayout(ops: MathOp[]): {
  nums: Map<string, number>;
  eqDefs: { r0: number; c0: number; dr: number; dc: number; op: MathOp }[];
} {
  const key = (r: number, c: number) => `${r},${c}`;

  for (let attempt = 0; attempt < 40; attempt++) {
    const nums = new Map<string, number>();
    const eqDefs: { r0: number; c0: number; dr: number; dc: number; op: MathOp }[] = [];
    const addEq = (r0: number, c0: number, dr: number, dc: number, op: MathOp) => {
      eqDefs.push({ r0, c0, dr, dc, op });
    };

    // Randomly decide which regions feature 100–150 problems on this Hard board
    const highLeftTop = Math.random() < 0.65;
    const highLeftBottom = Math.random() < 0.65;
    const highRightTop = Math.random() < 0.85;
    const highRightBottom = Math.random() < 0.7;

    // Top-left equation (0,0) op (0,2) = (0,4)
    const n00 = highLeftTop ? randInt(100, 138) : randInt(12, 48);
    const h1 = makeForwardEq(
      n00,
      highLeftTop ? ['−', '÷', '+'] : ops,
      HARD_MAX_VALUE,
      highLeftTop,
    );
    nums.set(key(0, 0), n00);
    nums.set(key(0, 2), h1.b);
    nums.set(key(0, 4), h1.c);
    addEq(0, 0, 0, 1, h1.op);

    // (0,2) op (2,2) = (4,2)
    const v1 = makeForwardEq(h1.b, ops, HARD_MAX_VALUE, false);
    nums.set(key(2, 2), v1.b);
    nums.set(key(4, 2), v1.c);
    addEq(0, 2, 1, 0, v1.op);

    // (0,4) op (2,4) = (4,4)
    const v2 = makeForwardEq(h1.c, ops, HARD_MAX_VALUE, false);
    nums.set(key(2, 4), v2.b);
    nums.set(key(4, 4), v2.c);
    addEq(0, 4, 1, 0, v2.op);

    // (4,0) op (4,2) = (4,4) — keep (4,0) <= 150
    const h2 = linkTwoFixedWithLeft(v1.c, v2.c, HARD_MAX_VALUE);
    nums.set(key(4, 0), h2.a);
    addEq(4, 0, 0, 1, h2.op);

    // (4,0) op (6,0) = (8,0)
    const v3 = makeForwardEq(h2.a, ops, HARD_MAX_VALUE, false);
    nums.set(key(6, 0), v3.b);
    nums.set(key(8, 0), v3.c);
    addEq(4, 0, 1, 0, v3.op);

    // (6,0) op (6,2) = (6,4)
    const h3 = makeForwardEq(v3.b, ops, HARD_MAX_VALUE, false);
    nums.set(key(6, 2), h3.b);
    nums.set(key(6, 4), h3.c);
    addEq(6, 0, 0, 1, h3.op);

    // (6,2) op (8,2) = (10,2)
    const v4 = makeForwardEq(h3.b, ops, HARD_MAX_VALUE, false);
    nums.set(key(8, 2), v4.b);
    nums.set(key(10, 2), v4.c);
    addEq(6, 2, 1, 0, v4.op);

    // (10,0) op (10,2) = (10,4) — optionally push (10,4) into 100..150 via addition!
    const target10_4 =
      highLeftBottom && v4.c <= 145
        ? randInt(Math.max(100, v4.c + 4), HARD_MAX_VALUE)
        : Math.min(HARD_MAX_VALUE, v4.c + randInt(5, 36));
    const h4Left = target10_4 - v4.c;
    if (h4Left >= 1 && h4Left <= HARD_MAX_VALUE) {
      nums.set(key(10, 0), h4Left);
      nums.set(key(10, 4), target10_4);
      addEq(10, 0, 0, 1, '+');
    } else {
      const h4 = linkTwoFixedWithLeft(v4.c, v4.c + randInt(3, 12), HARD_MAX_VALUE);
      nums.set(key(10, 0), h4.a);
      nums.set(key(10, 4), checkVal(h4.a, h4.op, v4.c));
      addEq(10, 0, 0, 1, h4.op);
    }

    // Bridge: (2,4) op (2,6) = (2,8)
    const bridge = makeForwardEq(v2.b, ops, HARD_MAX_VALUE, false);
    nums.set(key(2, 6), bridge.b);
    nums.set(key(2, 8), bridge.c);
    addEq(2, 4, 0, 1, bridge.op);

    // Right cluster: seed (0,6) & (0,8) with large 100..150 values when highRightTop!
    const n06 = highRightTop
      ? randInt(Math.max(100, bridge.b + 5), HARD_MAX_VALUE)
      : randInt(10, 45);
    const v5 = combineKnownPair(n06, bridge.b, highRightTop ? ['−', '÷', '+'] : ops, HARD_MAX_VALUE);
    nums.set(key(0, 6), n06);
    nums.set(key(4, 6), v5.c);
    addEq(0, 6, 1, 0, v5.op);

    const n08 =
      highRightTop && n06 >= 100
        ? randInt(Math.max(4, bridge.c + 2), Math.min(48, HARD_MAX_VALUE - n06, n06 - 1))
        : randInt(6, 28);
    const v6 = combineKnownPair(n08, bridge.c, ops, HARD_MAX_VALUE);
    nums.set(key(0, 8), n08);
    nums.set(key(4, 8), v6.c);
    addEq(0, 8, 1, 0, v6.op);

    // (0,6) op (0,8) = (0,10)
    const h6 = combineKnownPair(n06, n08, ops, HARD_MAX_VALUE);
    nums.set(key(0, 10), h6.c);
    addEq(0, 6, 0, 1, h6.op);

    // (4,6) op (4,8) = (4,10)
    const h7 = combineKnownPair(v5.c, v6.c, ['+', '−'], HARD_MAX_VALUE);
    nums.set(key(4, 10), h7.c);
    addEq(4, 6, 0, 1, h7.op);

    // (4,10) op (6,10) = (8,10) — push (8,10) into 100..150 if highRightBottom
    const v7 = makeForwardEq(
      h7.c,
      ['+', '−'],
      HARD_MAX_VALUE,
      highRightBottom,
    );
    nums.set(key(6, 10), v7.b);
    nums.set(key(8, 10), v7.c);
    addEq(4, 10, 1, 0, v7.op);

    // (8,6) op (8,8) = (8,10)
    const h8 = makeReverseEqFromRight(v7.c, ['+', '−'], HARD_MAX_VALUE, highRightBottom);
    nums.set(key(8, 6), h8.a);
    nums.set(key(8, 8), h8.b);
    addEq(8, 6, 0, 1, h8.op);

    // (6,8) op (8,8) = (10,8)
    const n68 = highRightBottom && h8.b <= 48 ? randInt(100, HARD_MAX_VALUE) : randInt(6, 35);
    const v8 = combineKnownPair(n68, h8.b, ['+', '−'], HARD_MAX_VALUE);
    nums.set(key(6, 8), n68);
    nums.set(key(10, 8), v8.c);
    addEq(6, 8, 1, 0, v8.op);

    // Validate bounds (1..150), >= 2 numbers in 100..150, and exact arithmetic for all 16 equations
    const allValues = Array.from(nums.values());
    const inBounds = allValues.every((v) => Number.isInteger(v) && v >= 1 && v <= HARD_MAX_VALUE);
    const highCount = allValues.filter((v) => v >= 100 && v <= HARD_MAX_VALUE).length;
    const allEqsOk = eqDefs.every((def) => {
      const a = nums.get(key(def.r0, def.c0));
      const b = nums.get(key(def.r0 + def.dr * 2, def.c0 + def.dc * 2));
      const c = nums.get(key(def.r0 + def.dr * 4, def.c0 + def.dc * 4));
      return a !== undefined && b !== undefined && c !== undefined && checkEquation(a, def.op, b, c);
    });

    if (inBounds && highCount >= 2 && allEqsOk) {
      return { nums, eqDefs };
    }
  }

  // Deterministic fallback guaranteed valid and <= 150 with 100+ numbers
  const fallbackNums = new Map<string, number>([
    ['0,0', 120], ['0,2', 12], ['0,4', 10],
    ['2,2', 6], ['4,2', 18],
    ['2,4', 4], ['4,4', 40],
    ['4,0', 22],
    ['6,0', 11], ['8,0', 33],
    ['6,2', 3], ['6,4', 14],
    ['8,2', 15], ['10,2', 18],
    ['10,0', 114], ['10,4', 132],
    ['2,6', 8], ['2,8', 12],
    ['0,6', 136], ['4,6', 128],
    ['0,8', 14], ['4,8', 2],
    ['0,10', 150], ['4,10', 130],
    ['6,10', 15], ['8,10', 115],
    ['8,6', 145], ['8,8', 30],
    ['6,8', 110], ['10,8', 140],
  ]);
  const fallbackEqs: { r0: number; c0: number; dr: number; dc: number; op: MathOp }[] = [
    { r0: 0, c0: 0, dr: 0, dc: 1, op: '÷' },
    { r0: 0, c0: 2, dr: 1, dc: 0, op: '+' },
    { r0: 0, c0: 4, dr: 1, dc: 0, op: '×' },
    { r0: 4, c0: 0, dr: 0, dc: 1, op: '+' },
    { r0: 4, c0: 0, dr: 1, dc: 0, op: '+' },
    { r0: 6, c0: 0, dr: 0, dc: 1, op: '+' },
    { r0: 6, c0: 2, dr: 1, dc: 0, op: '+' },
    { r0: 10, c0: 0, dr: 0, dc: 1, op: '+' },
    { r0: 2, c0: 4, dr: 0, dc: 1, op: '+' },
    { r0: 0, c0: 6, dr: 1, dc: 0, op: '−' },
    { r0: 0, c0: 8, dr: 1, dc: 0, op: '−' },
    { r0: 0, c0: 6, dr: 0, dc: 1, op: '+' },
    { r0: 4, c0: 6, dr: 0, dc: 1, op: '+' },
    { r0: 4, c0: 10, dr: 1, dc: 0, op: '−' },
    { r0: 8, c0: 6, dr: 0, dc: 1, op: '−' },
    { r0: 6, c0: 8, dr: 1, dc: 0, op: '+' },
  ];
  return { nums: fallbackNums, eqDefs: fallbackEqs };
}

function checkVal(a: number, op: MathOp, b: number): number {
  if (op === '+') return a + b;
  if (op === '−') return a - b;
  if (op === '×') return a * b;
  return Math.floor(a / b);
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

  let nums = new Map<string, number>();
  const key = (r: number, c: number) => `${r},${c}`;
  let eqDefs: { r0: number; c0: number; dr: number; dc: number; op: MathOp }[] = [];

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
    const built = buildHardLayout(ops);
    nums = built.nums;
    eqDefs = built.eqDefs;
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
