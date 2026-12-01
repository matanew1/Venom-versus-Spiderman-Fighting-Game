// Shared contract between the game engine (engine.ts, ai.ts) and the UI layer.
// Values mirror the original pygame game (venom_fight_game/).

export const WORLD = {
  width: 600,
  height: 600,
  /** Fighters stand at this x-range: [minX, maxX] (top-left of sprite). */
  minX: 0,
  maxX: 450,
  /** Ground y for each fighter (top-left of sprite), as in the pygame version. */
  groundY: { venom: 320, spiderman: 330 } as Record<FighterId, number>,
} as const;

export type FighterId = 'venom' | 'spiderman';
export type AnimState = 'idle' | 'attack' | 'dead' | 'celebrate';
export type Difficulty = 'easy' | 'normal' | 'hard';
export type Phase = 'playing' | 'over';

export interface Input {
  left: boolean;
  right: boolean;
  jump: boolean;
  attack: boolean;
}

export const NO_INPUT: Input = { left: false, right: false, jump: false, attack: false };

export interface FighterState {
  id: FighterId;
  name: string;
  /** Top-left of the sprite in world coordinates. */
  x: number;
  y: number;
  /** Vertical velocity in px/s (negative = up). 0 when grounded. */
  vy: number;
  grounded: boolean;
  hp: number;
  alive: boolean;
  anim: AnimState;
  /** Index into ANIMATIONS[id][anim].frames. */
  frame: number;
  /** Time accumulated in the current frame, ms. */
  frameElapsedMs: number;
}

export interface GameState {
  phase: Phase;
  fighters: Record<FighterId, FighterState>;
  winner: FighterId | null;
  /** Total simulated time, ms. */
  timeMs: number;
  /** Damage events from the most recent step (for hit flashes / sounds). */
  hits: { attacker: FighterId; target: FighterId; damage: number }[];
}

export interface FighterConfig {
  name: string;
  maxHp: number;
  /** Horizontal speed, px/s (pygame: 15px/frame). */
  speed: number;
  /** Initial jump velocity, px/s. */
  jumpVelocity: number;
  /** Attack hits if |attacker.x - target.x| < attackRange when the attack animation finishes. */
  attackRange: number;
  /** Damage = baseDamage + random integer in [-damageSpread, damageSpread], minimum 1. */
  baseDamage: number;
  damageSpread: number;
}

export const GRAVITY = 2400; // px/s^2

export const FIGHTERS: Record<FighterId, FighterConfig> = {
  venom: {
    name: 'Venom', maxHp: 100, speed: 450, jumpVelocity: -900,
    attackRange: 220, baseDamage: 6, damageSpread: 4,
  },
  spiderman: {
    name: 'Spider-man', maxHp: 100, speed: 450, jumpVelocity: -900,
    attackRange: 140, baseDamage: 6, damageSpread: 4,
  },
};

export interface AnimationDef {
  /** Sprite numbers: images/<n>.png */
  frames: number[];
  frameMs: number;
  /** idle and celebrate loop; attack ends (engine resolves the hit, returns to idle);
   *  dead holds on the last frame. */
  loop: boolean;
  flipX: boolean;
  flipY: boolean;
  /** Draw offset relative to fighter x/y. */
  offset: { x: number; y: number };
}

const range = (lo: number, hi: number) => Array.from({ length: hi - lo }, (_, i) => lo + i);

export const ANIMATIONS: Record<FighterId, Record<AnimState, AnimationDef>> = {
  venom: {
    idle: { frames: range(30, 43), frameMs: 60, loop: true, flipX: false, flipY: false, offset: { x: 0, y: 0 } },
    attack: { frames: range(2, 7), frameMs: 60, loop: false, flipX: false, flipY: false, offset: { x: 0, y: 0 } },
    dead: { frames: range(600, 608), frameMs: 50, loop: false, flipX: true, flipY: true, offset: { x: 0, y: 10 } },
    celebrate: { frames: range(300, 303), frameMs: 120, loop: true, flipX: false, flipY: false, offset: { x: -150, y: -60 } },
  },
  spiderman: {
    idle: { frames: range(50, 58), frameMs: 60, loop: true, flipX: true, flipY: false, offset: { x: 0, y: 0 } },
    attack: { frames: range(60, 66), frameMs: 60, loop: false, flipX: true, flipY: false, offset: { x: 0, y: 0 } },
    dead: { frames: range(500, 506), frameMs: 180, loop: false, flipX: true, flipY: false, offset: { x: 0, y: 0 } },
    celebrate: { frames: range(400, 405), frameMs: 110, loop: true, flipX: true, flipY: false, offset: { x: 0, y: 0 } },
  },
};

/** All sprite numbers used by the game (for preloading / require map). */
export const ALL_SPRITES: number[] = Array.from(
  new Set(Object.values(ANIMATIONS).flatMap((a) => Object.values(a).flatMap((d) => d.frames))),
).sort((a, b) => a - b);

// ---- Function signatures implemented in engine.ts / ai.ts ----
// engine.ts:
//   export function createInitialState(): GameState
//   export function step(state: GameState, dtMs: number, inputs: Record<FighterId, Input>,
//                        rng?: () => number /* defaults to Math.random */): GameState
//     - pure: returns a new state, never mutates the argument
//     - clamps dtMs to <= 50
// ai.ts:
//   export type AIController = (state: GameState, dtMs: number) => Input
//   export function createAI(self: FighterId, difficulty: Difficulty,
//                            rng?: () => number): AIController
