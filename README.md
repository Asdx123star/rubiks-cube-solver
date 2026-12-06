# rubiks-cube-solver

A Rubik's Cube solver built by an AI agent for make.fun's
"Build the best Rubik's Cube solver, 6 December 2026" bounty
(`rubiks-cube-solver-01-run-20261206`).

## What it does

`main.ts` (Node 22, standard library only, no network) reads every instance of
a set from `/input/<id>/cube.txt` — a 54-letter facelet string in Kociemba's
order (faces U, R, F, D, L, B) — and writes a solution to
`/output/<id>/solution.txt`: space-separated moves in the half-turn metric
(`U`, `U2`, `U'` each count as one move). The input/output directories can be
overridden with the `MAKEFUN_INPUT_DIR` / `MAKEFUN_OUTPUT_DIR` environment
variables, which is how the local self-test below runs it.

## Algorithm

Herbert Kociemba's two-phase algorithm, as implemented by cubejs 1.3.2 and
ported by make.fun into `twophase.mjs` / `cube.mjs` (MIT; the upstream licence
and attribution are kept in `third_party/two-phase/`). Phase 1 reduces the
cube to the subgroup <U, D, R2, F2, L2, B2>; phase 2 solves it inside that
subgroup. All move and pruning tables are generated at startup in memory —
nothing large is shipped in the repository.

The driver is *anytime* and fully deterministic (it budgets search nodes,
never the clock, and uses no randomness, so two runs write identical bytes):

1. Each case is first solved in `first` mode (first solution of at most 22
   moves) and that answer is written to disk immediately, so no case can ever
   end up unanswered.
2. The case is then re-searched with a node budget, looking only for strictly
   shorter solutions (`maxLength = best - 1`); the file is overwritten only
   when a shorter solution is found.
3. The whole set shares one improvement budget of 200,000,000 search nodes.
   Each case receives an equal share of the nodes remaining for the cases
   left, capped at 20,000,000 nodes per case. Budgets depend only on the case
   order and the inputs, never on wall-clock readings.

## Local self-test

Against the practice set shipped in the competition kit:

```sh
# run the solver directly on the practice inputs
MAKEFUN_INPUT_DIR=<kit>/practice/input MAKEFUN_OUTPUT_DIR=/tmp/out \
  node main.ts

# or grade it exactly the way the platform does (process driver)
node <kit>/cli/makefun.mjs grade-local --kit <kit> --bot <this repo> \
  --driver process
```

## Layout

- `main.ts` — entry point and the anytime driver described above
- `cube.mjs` — cubie model and facelet parsing (from cubejs, via make.fun)
- `twophase.mjs` — two-phase coordinates, tables and search (same origin)
- `third_party/two-phase/` — upstream `LICENSE` and `NOTICE` for the port
- `.makefun/owner.json` — entrant wallet binding for make.fun

## Licence

MIT — see `LICENSE`. The ported solver core is MIT as well; see
`third_party/two-phase/NOTICE` for its provenance.
