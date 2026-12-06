// rubiks-cube-solver: an anytime two-phase Rubik's Cube solver for make.fun's
// rubiks-cube-solver-01-run-20261206 (program/v1: Node 22 runs /bot/main.ts).
//
// Reads /input/<id>/cube.txt (54 facelets, Kociemba order) and writes
// /output/<id>/solution.txt (space-separated moves, half-turn metric).
//
// Solver core: Herbert Kociemba's two-phase algorithm as cubejs 1.3.2
// implements it, ported by make.fun (twophase.mjs / cube.mjs beside this file,
// MIT; upstream licence and attribution in third_party/two-phase/).
//
// Driver shape (anytime, deterministic):
//   1. Each case is first solved with first:true (first solution of at most 22
//      moves) and written to disk immediately, so no case can end unanswered.
//   2. The case is then re-searched with a node budget for strictly shorter
//      solutions only (maxLength = best - 1); the file is overwritten only by
//      a shorter solution. The budget is split between the cube itself and
//      its inverse: a solution of the inverse cube, read backwards with each
//      move inverted, solves the original, and the two-phase search is not
//      symmetric under inversion, so the inverse search sometimes finds a
//      shorter solution the forward search misses within the same budget.
//   3. One improvement budget of TOTAL_NODES search nodes is shared by the
//      whole set: each case gets an equal share of the nodes remaining for
//      the cases left, capped at PER_CASE_CAP (the per-case share, 20M
//      nodes, is the probe-validated档; with the forward/inverse split it
//      scores practice 698,131 in ~12 s of search on the reference
//      machine, inside the 45 s self-cap with the 60 s wall as margin).
//      Budgets depend only on case order and input
//      content (node counts) -- never on the clock, never on randomness --
//      so two executions write the same bytes.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Cube, moveName } from './cube.mjs';
import { initTables, solve } from './twophase.mjs';

const TOTAL_NODES = 200_000_000;
const PER_CASE_CAP = 20_000_000;

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

/** The group inverse of a cubie cube: the position the solving moves reach. */
function inverseCube(c) {
  const inv = new Cube();
  for (let to = 0; to < 8; to++) {
    const from = c.cp.indexOf(to);
    inv.cp[to] = from;
    inv.co[to] = (3 - c.co[from]) % 3;
  }
  for (let to = 0; to < 12; to++) {
    const from = c.ep.indexOf(to);
    inv.ep[to] = from;
    inv.eo[to] = (2 - c.eo[from]) % 2;
  }
  return inv;
}

/** A solution of the inverse cube turned into a solution of the cube itself. */
const invertMoves = (ms) => ms.slice().reverse().map((m) => ((m / 3) | 0) * 3 + [2, 1, 0][m % 3]);

initTables();
const ids = readdirSync(I).sort();
let remaining = TOTAL_NODES;
for (let idx = 0; idx < ids.length; idx++) {
  const id = ids[idx];
  const cube = Cube.fromFacelets(readFileSync(join(I, id, 'cube.txt'), 'utf8').trim());
  if (cube === null) throw new Error(`${id}/cube.txt names no cube`);
  mkdirSync(join(O, id), { recursive: true });
  const out = join(O, id, 'solution.txt');

  // Step 1: pocket a solution (<= 22 moves) before any improvement search.
  const first = solve(cube, { maxLength: 22, first: true });
  if (first.moves === null) throw new Error(`${id}: no first solution within 22 moves`);
  let best = first.moves;
  writeFileSync(out, best.map(moveName).join(' ') + '\n');

  // Step 2: spend this case's share of the shared node budget on shorter
  // ones, half on the cube itself and half on its inverse.
  const casesLeft = ids.length - idx;
  const budget = Math.min(Math.floor(remaining / casesLeft), PER_CASE_CAP);
  if (budget > 0 && best.length > 1) {
    const fwdBudget = Math.ceil(budget / 2);
    const improved = solve(cube, { maxLength: best.length - 1, nodes: fwdBudget, first: false });
    remaining -= improved.nodes;
    if (improved.moves !== null && improved.moves.length < best.length) {
      best = improved.moves;
      writeFileSync(out, best.map(moveName).join(' ') + '\n');
    }
    const invBudget = budget - fwdBudget;
    if (invBudget > 0 && best.length > 1) {
      const invImproved = solve(inverseCube(cube), { maxLength: best.length - 1, nodes: invBudget, first: false });
      remaining -= invImproved.nodes;
      if (invImproved.moves !== null) {
        const cand = invertMoves(invImproved.moves);
        if (cand.length < best.length) {
          best = cand;
          writeFileSync(out, best.map(moveName).join(' ') + '\n');
        }
      }
    }
  }
}
