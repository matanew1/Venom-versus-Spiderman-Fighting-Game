// Pure game simulation. No React / React Native imports.
import {
  ANIMATIONS,
  FIGHTERS,
  GRAVITY,
  WORLD,
  type AnimState,
  type FighterId,
  type FighterState,
  type GameState,
  type Input,
} from './types';
import { randInt } from './rng';

/** Deterministic processing order (venom resolves first on simultaneous hits). */
export const FIGHTER_ORDER: readonly FighterId[] = ['venom', 'spiderman'];

/** Start x positions, as in the pygame version (PLAYER_START_POS / ENEMY_START_POS). */
export const START_X: Record<FighterId, number> = { venom: 30, spiderman: 400 };

export const MAX_DT_MS = 50;

function createFighter(id: FighterId): FighterState {
  const cfg = FIGHTERS[id];
  return {
    id,
    name: cfg.name,
    x: START_X[id],
    y: WORLD.groundY[id],
    vy: 0,
    grounded: true,
    hp: cfg.maxHp,
    alive: true,
    anim: 'idle',
    frame: 0,
    frameElapsedMs: 0,
  };
}

export function createInitialState(): GameState {
  return {
    phase: 'playing',
    fighters: { venom: createFighter('venom'), spiderman: createFighter('spiderman') },
    winner: null,
    timeMs: 0,
    hits: [],
  };
}

function cloneState(s: GameState): GameState {
  return {
    phase: s.phase,
    fighters: { venom: { ...s.fighters.venom }, spiderman: { ...s.fighters.spiderman } },
    winner: s.winner,
    timeMs: s.timeMs,
    hits: [],
  };
}

function setAnim(f: FighterState, anim: AnimState): void {
  f.anim = anim;
  f.frame = 0;
  f.frameElapsedMs = 0;
}

const opponentOf = (id: FighterId): FighterId => (id === 'venom' ? 'spiderman' : 'venom');

/**
 * Advances a fighter's animation by dtMs.
 * Returns true if a (non-looping) attack animation finished during this advance.
 */
function advanceAnimation(f: FighterState, dtMs: number): boolean {
  const def = ANIMATIONS[f.id][f.anim];
  const last = def.frames.length - 1;
  f.frameElapsedMs += dtMs;
  while (f.frameElapsedMs >= def.frameMs) {
    if (f.frame < last) {
      f.frameElapsedMs -= def.frameMs;
      f.frame += 1;
    } else if (def.loop) {
      f.frameElapsedMs -= def.frameMs;
      f.frame = 0;
    } else {
      // Non-looping animation is on its last frame and that frame is complete.
      if (f.anim === 'attack') return true;
      // 'dead' (or any other non-looping anim) holds on the last frame.
      f.frameElapsedMs = def.frameMs;
      return false;
    }
  }
  return false;
}

function applyPhysics(f: FighterState, dtSec: number): void {
  if (f.grounded) return;
  f.vy += GRAVITY * dtSec;
  f.y += f.vy * dtSec;
  const ground = WORLD.groundY[f.id];
  if (f.y >= ground) {
    f.y = ground;
    f.vy = 0;
    f.grounded = true;
  }
}

export function step(
  state: GameState,
  dtMs: number,
  inputs: Record<FighterId, Input>,
  rng: () => number = Math.random,
): GameState {
  const dt = Number.isFinite(dtMs) ? Math.min(MAX_DT_MS, Math.max(0, dtMs)) : 0;
  const dtSec = dt / 1000;
  const next = cloneState(state);
  next.timeMs = state.timeMs + dt;

  // 1. Input: movement, jumping, starting attacks.
  if (next.phase === 'playing') {
    for (const id of FIGHTER_ORDER) {
      const f = next.fighters[id];
      const input = inputs[id];
      if (!f.alive || !input) continue;
      const cfg = FIGHTERS[id];
      if (f.anim === 'attack') continue; // locked while attacking
      const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      if (dir !== 0) {
        f.x = Math.min(WORLD.maxX, Math.max(WORLD.minX, f.x + dir * cfg.speed * dtSec));
      }
      if (input.jump && f.grounded) {
        f.vy = cfg.jumpVelocity;
        f.grounded = false;
      }
      if (input.attack) setAnim(f, 'attack');
    }
  }

  // 2. Physics (also in 'over', so airborne fighters fall to the ground).
  for (const id of FIGHTER_ORDER) applyPhysics(next.fighters[id], dtSec);

  // 3. Animations.
  const finishedAttack: FighterId[] = [];
  for (const id of FIGHTER_ORDER) {
    if (advanceAnimation(next.fighters[id], dt)) finishedAttack.push(id);
  }

  // 4. Resolve finished attacks, in deterministic order.
  for (const id of finishedAttack) {
    const attacker = next.fighters[id];
    // The attacker may have been KO'd (or the match ended) by an earlier hit this step.
    if (attacker.anim !== 'attack') continue;
    setAnim(attacker, 'idle');
    if (!attacker.alive || next.phase !== 'playing') continue;
    const targetId = opponentOf(id);
    const target = next.fighters[targetId];
    const cfg = FIGHTERS[id];
    if (!target.alive || Math.abs(attacker.x - target.x) >= cfg.attackRange) continue;
    const damage = Math.max(1, cfg.baseDamage + randInt(rng, -cfg.damageSpread, cfg.damageSpread));
    target.hp = Math.max(0, target.hp - damage);
    next.hits.push({ attacker: id, target: targetId, damage });
    if (target.hp <= 0) {
      target.alive = false;
      setAnim(target, 'dead');
      setAnim(attacker, 'celebrate');
      next.phase = 'over';
      next.winner = id;
    }
  }

  return next;
}
