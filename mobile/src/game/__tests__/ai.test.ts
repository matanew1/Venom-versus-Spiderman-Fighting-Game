import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createAI, type AIController } from '../ai';
import { createInitialState, step } from '../engine';
import { createRng } from '../rng';
import { FIGHTERS, NO_INPUT, type Difficulty, type FighterId, type GameState, type Input } from '../types';

const DIFFS: Difficulty[] = ['easy', 'normal', 'hard'];
const DT = 16;

function withX(s: GameState, vx: number, sx: number): GameState {
  return { ...s, fighters: { venom: { ...s.fighters.venom, x: vx }, spiderman: { ...s.fighters.spiderman, x: sx } } };
}

type Ctl = AIController | null;

function simulate(venom: Ctl, spiderman: Ctl, seed: number, maxMs: number, start = createInitialState()) {
  const rng = createRng(seed);
  let s = start;
  const log: { state: GameState; inputs: Record<FighterId, Input> }[] = [];
  while (s.phase === 'playing' && s.timeMs < maxMs) {
    const inputs = {
      venom: venom ? venom(s, DT) : { ...NO_INPUT },
      spiderman: spiderman ? spiderman(s, DT) : { ...NO_INPUT },
    };
    log.push({ state: s, inputs });
    s = step(s, DT, inputs, rng);
  }
  return { s, log };
}

for (const d of DIFFS) {
  test(`[${d}] approaches opponent from far away`, () => {
    for (const self of ['venom', 'spiderman'] as FighterId[]) {
      const ai = createAI(self, d, createRng(5));
      const other: FighterId = self === 'venom' ? 'spiderman' : 'venom';
      let s = withX(createInitialState(), 0, 450);
      const d0 = Math.abs(s.fighters.venom.x - s.fighters.spiderman.x);
      for (let i = 0; i < 150; i++) {
        const inputs = { [self]: ai(s, DT), [other]: { ...NO_INPUT } } as Record<FighterId, Input>;
        s = step(s, DT, inputs, createRng(i));
      }
      const d1 = Math.abs(s.fighters.venom.x - s.fighters.spiderman.x);
      assert.ok(d1 < d0, `${self} ${d}: ${d0} -> ${d1}`);
      assert.ok(d1 < FIGHTERS[self].attackRange, `${self} ${d} ended at ${d1}`);
    }
  });

  test(`[${d}] attacks when in range`, () => {
    for (const self of ['venom', 'spiderman'] as FighterId[]) {
      const ai = createAI(self, d, createRng(11));
      const other: FighterId = self === 'venom' ? 'spiderman' : 'venom';
      let s = withX(createInitialState(), 200, 260);
      let attacked = false;
      for (let i = 0; i < 250 && !attacked; i++) {
        const input = ai(s, DT);
        if (input.attack) attacked = true;
        s = step(s, DT, { [self]: input, [other]: { ...NO_INPUT } } as Record<FighterId, Input>, createRng(i));
      }
      assert.ok(attacked, `${self} ${d} never attacked`);
    }
  });

  test(`[${d}] AI vs AI match finishes with a winner`, () => {
    for (let seed = 1; seed <= 5; seed++) {
      const { s } = simulate(createAI('venom', d, createRng(seed * 3)), createAI('spiderman', d, createRng(seed * 7)), seed, 180_000);
      assert.equal(s.phase, 'over', `seed ${seed} timed out`);
      assert.ok(s.winner === 'venom' || s.winner === 'spiderman');
      assert.equal(s.fighters[s.winner!].alive, true);
      assert.equal(s.fighters[s.winner === 'venom' ? 'spiderman' : 'venom'].hp, 0);
    }
  });

  test(`[${d}] AI vs idle player: AI wins within reasonable time`, () => {
    for (const self of ['venom', 'spiderman'] as FighterId[]) {
      const ai = createAI(self, d, createRng(99));
      const { s } = simulate(self === 'venom' ? ai : null, self === 'spiderman' ? ai : null, 4, 90_000);
      assert.equal(s.phase, 'over', `${self} ${d} did not finish`);
      assert.equal(s.winner, self);
      assert.ok(s.timeMs < 60_000, `${self} ${d} took ${s.timeMs}ms`);
    }
  });

  test(`[${d}] returns NO_INPUT when match is over or self dead`, () => {
    const ai = createAI('spiderman', d, createRng(1));
    const s0 = createInitialState();
    const over: GameState = { ...s0, phase: 'over', winner: 'venom' };
    assert.deepEqual(ai(over, DT), NO_INPUT);
    const dead: GameState = {
      ...s0,
      fighters: { ...s0.fighters, spiderman: { ...s0.fighters.spiderman, alive: false, hp: 0, anim: 'dead' } },
    };
    assert.deepEqual(ai(dead, DT), NO_INPUT);
  });
}

test('[hard] never presses attack when out of range', () => {
  for (let seed = 1; seed <= 5; seed++) {
    const { log } = simulate(createAI('venom', 'hard', createRng(seed)), createAI('spiderman', 'hard', createRng(seed + 100)), seed, 180_000);
    for (const { state, inputs } of log) {
      const dist = Math.abs(state.fighters.venom.x - state.fighters.spiderman.x);
      if (inputs.venom.attack && state.fighters.venom.anim !== 'attack') assert.ok(dist < FIGHTERS.venom.attackRange, `venom @${dist}`);
      if (inputs.spiderman.attack && state.fighters.spiderman.anim !== 'attack') assert.ok(dist < FIGHTERS.spiderman.attackRange, `spidey @${dist}`);
    }
  }
});

test('reaction delay: harder difficulties react faster when opponent comes in range', () => {
  // Measure time until first attack press after the opponent is placed in range.
  const firstAttackMs = (d: Difficulty, seed: number) => {
    const ai = createAI('spiderman', d, createRng(seed));
    let s = createInitialState(); // far apart
    ai(s, DT); // initial decision while out of range
    s = withX(s, 300, 400);
    for (let t = 0; t < 5000; t += DT) {
      if (ai(s, DT).attack) return t;
    }
    return Infinity;
  };
  const avg = (d: Difficulty) => {
    let sum = 0;
    for (let seed = 1; seed <= 30; seed++) sum += firstAttackMs(d, seed);
    return sum / 30;
  };
  const e = avg('easy'), n = avg('normal'), h = avg('hard');
  assert.ok(h < n && n < e, `easy ${e} normal ${n} hard ${h}`);
});

test('AI is deterministic given rng seed', () => {
  const run = () =>
    simulate(createAI('venom', 'normal', createRng(8)), createAI('spiderman', 'normal', createRng(9)), 3, 180_000).s;
  assert.deepEqual(run(), run());
});

test('hard AI tends to beat easy AI', () => {
  let hardWins = 0;
  const N = 20;
  for (let seed = 1; seed <= N; seed++) {
    // Alternate sides so the range advantage of venom does not decide it.
    const hardIsVenom = seed % 2 === 0;
    const v = createAI('venom', hardIsVenom ? 'hard' : 'easy', createRng(seed));
    const sp = createAI('spiderman', hardIsVenom ? 'easy' : 'hard', createRng(seed + 50));
    const { s } = simulate(v, sp, seed, 180_000);
    if ((s.winner === 'venom') === hardIsVenom) hardWins++;
  }
  assert.ok(hardWins > N / 2, `hard won ${hardWins}/${N}`);
});
