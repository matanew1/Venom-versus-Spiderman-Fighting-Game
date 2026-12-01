import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState, step } from '../engine';
import { createRng } from '../rng';
import {
  ANIMATIONS, FIGHTERS, NO_INPUT, WORLD,
  type FighterId, type GameState, type Input,
} from '../types';

const idle = (): Record<FighterId, Input> => ({ venom: { ...NO_INPUT }, spiderman: { ...NO_INPUT } });
const inp = (venom: Partial<Input> = {}, spiderman: Partial<Input> = {}): Record<FighterId, Input> => ({
  venom: { ...NO_INPUT, ...venom },
  spiderman: { ...NO_INPUT, ...spiderman },
});

function run(s: GameState, ms: number, inputs: Record<FighterId, Input>, rng = createRng(1), dt = 16): GameState {
  let t = 0;
  while (t < ms) {
    const d = Math.min(dt, ms - t);
    s = step(s, d, inputs, rng);
    t += d;
  }
  return s;
}

function withX(s: GameState, vx: number, sx: number): GameState {
  return {
    ...s,
    fighters: { venom: { ...s.fighters.venom, x: vx }, spiderman: { ...s.fighters.spiderman, x: sx } },
  };
}

function withHp(s: GameState, vhp: number, shp: number): GameState {
  return {
    ...s,
    fighters: { venom: { ...s.fighters.venom, hp: vhp }, spiderman: { ...s.fighters.spiderman, hp: shp } },
  };
}

/** Runs until the given fighter's attack resolves (anim leaves 'attack'), collecting hits. */
function attackOnce(s: GameState, inputs: Record<FighterId, Input>, rng = createRng(7)) {
  const hits: GameState['hits'] = [];
  s = step(s, 16, inputs, rng);
  hits.push(...s.hits);
  for (let i = 0; i < 100 && (s.fighters.venom.anim === 'attack' || s.fighters.spiderman.anim === 'attack'); i++) {
    s = step(s, 16, idle(), rng);
    hits.push(...s.hits);
  }
  return { s, hits };
}

test('initial state', () => {
  const s = createInitialState();
  assert.equal(s.phase, 'playing');
  assert.equal(s.winner, null);
  assert.equal(s.fighters.venom.hp, FIGHTERS.venom.maxHp);
  assert.equal(s.fighters.spiderman.y, WORLD.groundY.spiderman);
  assert.equal(s.fighters.venom.y, WORLD.groundY.venom);
  assert.ok(s.fighters.venom.grounded);
});

test('horizontal movement uses speed and clamps to world bounds', () => {
  let s = createInitialState();
  const x0 = s.fighters.venom.x;
  s = step(s, 20, inp({ right: true }));
  assert.ok(Math.abs(s.fighters.venom.x - (x0 + FIGHTERS.venom.speed * 0.02)) < 1e-9);
  s = run(s, 3000, inp({ left: true }, { right: true }));
  assert.equal(s.fighters.venom.x, WORLD.minX);
  assert.equal(s.fighters.spiderman.x, WORLD.maxX);
  s = run(s, 3000, inp({ right: true }, { left: true }));
  assert.equal(s.fighters.venom.x, WORLD.maxX);
  assert.equal(s.fighters.spiderman.x, WORLD.minX);
});

test('dtMs is clamped to [0, 50]', () => {
  let s = createInitialState();
  const x0 = s.fighters.venom.x;
  s = step(s, 1000, inp({ right: true }));
  assert.equal(s.timeMs, 50);
  assert.ok(Math.abs(s.fighters.venom.x - (x0 + FIGHTERS.venom.speed * 0.05)) < 1e-9);
  const s2 = step(s, -100, inp({ right: true }));
  assert.equal(s2.timeMs, 50);
  assert.equal(s2.fighters.venom.x, s.fighters.venom.x);
});

test('jump only when grounded, rises then lands on groundY', () => {
  let s = createInitialState();
  s = step(s, 16, inp({ jump: true }));
  assert.equal(s.fighters.venom.grounded, false);
  assert.ok(s.fighters.venom.y < WORLD.groundY.venom);
  assert.ok(s.fighters.venom.vy < 0);
  // Holding jump mid-air does not re-launch.
  const vyBefore = s.fighters.venom.vy;
  s = step(s, 16, inp({ jump: true }));
  assert.ok(s.fighters.venom.vy > vyBefore);
  let minY = s.fighters.venom.y;
  let landed = false;
  for (let i = 0; i < 200; i++) {
    s = step(s, 16, idle());
    minY = Math.min(minY, s.fighters.venom.y);
    if (s.fighters.venom.grounded) { landed = true; break; }
  }
  assert.ok(landed);
  assert.equal(s.fighters.venom.y, WORLD.groundY.venom);
  assert.equal(s.fighters.venom.vy, 0);
  assert.ok(minY < WORLD.groundY.venom - 100, `apex ${minY}`);
  // Spider-man lands on his own ground.
  s = run(s, 2000, inp({}, { jump: true }));
  s = run(s, 2000, idle());
  assert.equal(s.fighters.spiderman.y, WORLD.groundY.spiderman);
});

test('cannot move or jump while attacking', () => {
  let s = createInitialState();
  s = step(s, 16, inp({ attack: true }));
  assert.equal(s.fighters.venom.anim, 'attack');
  const x = s.fighters.venom.x;
  s = step(s, 16, inp({ right: true, jump: true }));
  assert.equal(s.fighters.venom.x, x);
  assert.ok(s.fighters.venom.grounded);
});

test('attack in range deals damage within bounds and returns to idle', () => {
  for (const attacker of ['venom', 'spiderman'] as FighterId[]) {
    const cfg = FIGHTERS[attacker];
    const target: FighterId = attacker === 'venom' ? 'spiderman' : 'venom';
    for (let seed = 1; seed <= 40; seed++) {
      const s0 = withX(createInitialState(), 100, 100 + cfg.attackRange - 1);
      const { s, hits } = attackOnce(s0, attacker === 'venom' ? inp({ attack: true }) : inp({}, { attack: true }), createRng(seed));
      assert.equal(hits.length, 1);
      const h = hits[0]!;
      assert.equal(h.attacker, attacker);
      assert.equal(h.target, target);
      assert.ok(h.damage >= Math.max(1, cfg.baseDamage - cfg.damageSpread));
      assert.ok(h.damage <= cfg.baseDamage + cfg.damageSpread);
      assert.equal(s.fighters[target].hp, FIGHTERS[target].maxHp - h.damage);
      assert.equal(s.fighters[attacker].anim, 'idle');
      assert.equal(s.fighters[attacker].hp, FIGHTERS[attacker].maxHp);
    }
  }
});

test('attack resolves at end of animation, not before', () => {
  let s = withX(createInitialState(), 100, 150);
  const def = ANIMATIONS.venom.attack;
  const duration = def.frames.length * def.frameMs;
  s = step(s, 10, inp({ attack: true }), createRng(3));
  let t = 10;
  while (t + 10 < duration) {
    s = step(s, 10, idle(), createRng(3));
    t += 10;
    assert.equal(s.hits.length, 0);
    assert.equal(s.fighters.venom.anim, 'attack');
  }
  s = step(s, 10, idle(), createRng(3));
  assert.equal(s.hits.length, 1);
  // hits are cleared on the following step
  s = step(s, 10, idle(), createRng(3));
  assert.equal(s.hits.length, 0);
});

test('out of range attack deals no damage', () => {
  const s0 = withX(createInitialState(), 0, Math.max(FIGHTERS.venom.attackRange, FIGHTERS.spiderman.attackRange)); // at the longer range: both miss
  const { s, hits } = attackOnce(s0, inp({ attack: true }, { attack: true }));
  assert.equal(hits.length, 0);
  assert.equal(s.fighters.venom.hp, 100);
  assert.equal(s.fighters.spiderman.hp, 100);
  assert.equal(s.fighters.venom.anim, 'idle');
  assert.equal(s.fighters.spiderman.anim, 'idle');
});

test('asymmetric ranges: spiderman reaches, venom does not', () => {
  const s0 = withX(createInitialState(), 100, 275); // 175 apart: spidey 190 ok, venom 160 no
  const { s, hits } = attackOnce(s0, inp({ attack: true }, { attack: true }));
  assert.equal(hits.length, 1);
  assert.equal(hits[0]!.attacker, 'spiderman');
  assert.ok(s.fighters.venom.hp < 100);
  assert.equal(s.fighters.spiderman.hp, 100);
});

test('simultaneous attacks each hit the correct target', () => {
  const s0 = withX(createInitialState(), 200, 260);
  const { s, hits } = attackOnce(s0, inp({ attack: true }, { attack: true }));
  assert.equal(hits.length, 2);
  const byAttacker = Object.fromEntries(hits.map((h) => [h.attacker, h]));
  assert.equal(byAttacker.venom!.target, 'spiderman');
  assert.equal(byAttacker.spiderman!.target, 'venom');
  assert.equal(s.fighters.spiderman.hp, 100 - byAttacker.venom!.damage);
  assert.equal(s.fighters.venom.hp, 100 - byAttacker.spiderman!.damage);
});

test('KO: phase over, winner set, dead/celebrate anims, hp clamped at 0', () => {
  const s0 = withHp(withX(createInitialState(), 200, 260), 100, 1);
  const { s, hits } = attackOnce(s0, inp({ attack: true }));
  assert.equal(hits.length, 1);
  assert.equal(s.phase, 'over');
  assert.equal(s.winner, 'venom');
  assert.equal(s.fighters.spiderman.hp, 0);
  assert.equal(s.fighters.spiderman.alive, false);
  assert.equal(s.fighters.spiderman.anim, 'dead');
  assert.equal(s.fighters.venom.anim, 'celebrate');
});

test('double KO in the same step: venom resolves first, spiderman hit does not apply', () => {
  // Spider-man's attack is longer (6 frames vs 5), so start his attack earlier so both end together.
  let s = withHp(withX(createInitialState(), 200, 260), 1, 1);
  const vDur = ANIMATIONS.venom.attack.frames.length * ANIMATIONS.venom.attack.frameMs;
  const sDur = ANIMATIONS.spiderman.attack.frames.length * ANIMATIONS.spiderman.attack.frameMs;
  s = step(s, sDur - vDur, inp({}, { attack: true }));
  s = step(s, 0, inp({ attack: true }));
  assert.equal(s.fighters.venom.anim, 'attack');
  assert.equal(s.fighters.spiderman.anim, 'attack');
  const hits: GameState['hits'] = [];
  for (let i = 0; i < 100 && s.phase === 'playing'; i++) {
    s = step(s, 10, idle(), createRng(2));
    hits.push(...s.hits);
  }
  assert.equal(hits.length, 1);
  assert.equal(hits[0]!.attacker, 'venom');
  assert.equal(s.winner, 'venom');
  assert.equal(s.fighters.venom.alive, true);
  assert.equal(s.fighters.venom.hp, 1);
  assert.equal(s.fighters.venom.anim, 'celebrate');
  assert.equal(s.fighters.spiderman.anim, 'dead');
});

test('dead holds last frame; celebrate loops; over phase ignores input', () => {
  let s = withHp(withX(createInitialState(), 200, 260), 100, 1);
  s = attackOnce(s, inp({ attack: true })).s;
  assert.equal(s.phase, 'over');
  const lastDead = ANIMATIONS.spiderman.dead.frames.length - 1;
  const celebrateLen = ANIMATIONS.venom.celebrate.frames.length;
  const seenCelebrate = new Set<number>();
  let sawCelebrateWrap = false;
  let prevCelebrate = s.fighters.venom.frame;
  const x = s.fighters.venom.x;
  for (let i = 0; i < 300; i++) {
    s = step(s, 16, inp({ attack: true, right: true, jump: true }, { attack: true, left: true }));
    seenCelebrate.add(s.fighters.venom.frame);
    if (s.fighters.venom.frame < prevCelebrate) sawCelebrateWrap = true;
    prevCelebrate = s.fighters.venom.frame;
    assert.ok(s.fighters.spiderman.frame <= lastDead);
  }
  assert.equal(s.fighters.spiderman.anim, 'dead');
  assert.equal(s.fighters.spiderman.frame, lastDead);
  assert.equal(s.fighters.venom.anim, 'celebrate');
  assert.equal(seenCelebrate.size, celebrateLen);
  assert.ok(sawCelebrateWrap);
  assert.equal(s.fighters.venom.x, x);
  assert.ok(s.fighters.venom.grounded);
  assert.equal(s.hits.length, 0);
  assert.equal(s.fighters.venom.hp, 100);
});

test('airborne fighter falls to ground after match ends', () => {
  let s = withHp(withX(createInitialState(), 200, 260), 100, 1);
  s = step(s, 16, inp({ attack: true }, { jump: true }));
  s = run(s, 400, idle());
  assert.equal(s.phase, 'over');
  s = run(s, 2000, idle());
  assert.ok(s.fighters.spiderman.grounded);
  assert.equal(s.fighters.spiderman.y, WORLD.groundY.spiderman);
});

test('idle animation loops', () => {
  let s = createInitialState();
  const len = ANIMATIONS.venom.idle.frames.length;
  const seen = new Set<number>();
  for (let i = 0; i < 100; i++) {
    s = step(s, 16, idle());
    seen.add(s.fighters.venom.frame);
    assert.equal(s.fighters.venom.anim, 'idle');
  }
  assert.equal(seen.size, len);
});

test('step is pure: input state is not mutated', () => {
  let s = withX(createInitialState(), 200, 260);
  s = step(s, 16, inp({ attack: true, jump: true }, { attack: true }));
  for (let i = 0; i < 30; i++) {
    const snapshot = JSON.parse(JSON.stringify(s));
    const frozen = structuredClone(s);
    const next = step(s, 16, inp({ right: true }, { left: true, jump: true }), createRng(i));
    assert.deepEqual(s, snapshot);
    assert.deepEqual(s, frozen);
    assert.notEqual(next, s);
    assert.notEqual(next.fighters, s.fighters);
    assert.notEqual(next.fighters.venom, s.fighters.venom);
    s = next;
  }
});

test('deterministic with the same rng seed', () => {
  const play = (seed: number) => {
    const rng = createRng(seed);
    let s = withX(createInitialState(), 200, 260);
    for (let i = 0; i < 2000 && s.phase === 'playing'; i++) s = step(s, 16, inp({ attack: true }, { attack: true }), rng);
    return s;
  };
  assert.deepEqual(play(42), play(42));
});
