// Stateful AI opponent. Pure TypeScript, no React / React Native imports.
import { FIGHTERS, NO_INPUT, type Difficulty, type FighterId, type GameState, type Input } from './types';

export type AIController = (state: GameState, dtMs: number) => Input;

export interface AIProfile {
  /** Decisions are re-evaluated every this many ms (reaction delay). */
  decisionMs: number;
  /** Probability of attacking at a decision when the opponent is in range. */
  attackProb: number;
  /** Extra px the AI may misjudge its range by (attacks out of range). 0 = never whiffs out of range. */
  rangeSlack: number;
  /** Probability of jumping when the opponent is attacking and close. */
  dodgeProb: number;
  /** Probability of backing off after one of its own attacks. */
  retreatProb: number;
  /** How long a retreat lasts, ms [min, max]. */
  retreatMs: [number, number];
  /** Stop approaching at attackRange - approachMargin px. */
  approachMargin: number;
}

export const AI_PROFILES: Record<Difficulty, AIProfile> = {
  easy: {
    decisionMs: 450, attackProb: 0.5, rangeSlack: 60, dodgeProb: 0.1,
    retreatProb: 0.4, retreatMs: [250, 500], approachMargin: 30,
  },
  normal: {
    decisionMs: 250, attackProb: 0.75, rangeSlack: 20, dodgeProb: 0.3,
    retreatProb: 0.25, retreatMs: [150, 350], approachMargin: 30,
  },
  hard: {
    decisionMs: 120, attackProb: 0.95, rangeSlack: 0, dodgeProb: 0.6,
    retreatProb: 0.15, retreatMs: [100, 250], approachMargin: 35,
  },
};

type Plan = 'hold' | 'approach' | 'attack' | 'retreat';

export function createAI(self: FighterId, difficulty: Difficulty, rng: () => number = Math.random): AIController {
  const profile = AI_PROFILES[difficulty];
  const cfg = FIGHTERS[self];
  const oppId: FighterId = self === 'venom' ? 'spiderman' : 'venom';
  const oppCfg = FIGHTERS[oppId];

  let sinceDecisionMs = Infinity; // decide on the first call
  let plan: Plan = 'approach';
  let retreatLeftMs = 0;
  let jumpNow = false;
  let wasAttacking = false;
  let pendingRetreat = false;

  const decide = (state: GameState): void => {
    const me = state.fighters[self];
    const opp = state.fighters[oppId];
    const dist = Math.abs(me.x - opp.x);
    const attacking = me.anim === 'attack';

    // Dodge: opponent is mid-attack and close enough to be hit.
    if (opp.anim === 'attack' && dist < oppCfg.attackRange + 20 && me.grounded && !attacking) {
      if (rng() < profile.dodgeProb) jumpNow = true;
    }

    // Back off after an attack.
    if (pendingRetreat) {
      pendingRetreat = false;
      if (rng() < profile.retreatProb) {
        const [lo, hi] = profile.retreatMs;
        plan = 'retreat';
        retreatLeftMs = lo + rng() * (hi - lo);
        return;
      }
    }
    if (plan === 'retreat' && retreatLeftMs > 0) return;

    if (dist < cfg.attackRange + profile.rangeSlack && !attacking && rng() < profile.attackProb) {
      plan = 'attack';
    } else if (dist > cfg.attackRange - profile.approachMargin) {
      plan = 'approach';
    } else {
      plan = 'hold';
    }
  };

  return (state: GameState, dtMs: number): Input => {
    const me = state.fighters[self];
    const opp = state.fighters[oppId];
    if (state.phase === 'over' || !me.alive) return { ...NO_INPUT };
    const dt = Number.isFinite(dtMs) ? Math.max(0, dtMs) : 0;

    const attacking = me.anim === 'attack';
    if (wasAttacking && !attacking) pendingRetreat = true;
    wasAttacking = attacking;

    if (retreatLeftMs > 0) retreatLeftMs -= dt;
    if (plan === 'retreat' && retreatLeftMs <= 0) plan = 'hold';

    sinceDecisionMs += dt;
    if (sinceDecisionMs >= profile.decisionMs) {
      sinceDecisionMs = 0;
      decide(state);
    }

    const input: Input = { ...NO_INPUT };
    const dist = Math.abs(me.x - opp.x);
    const toward: 'left' | 'right' = opp.x >= me.x ? 'right' : 'left';
    const away: 'left' | 'right' = toward === 'right' ? 'left' : 'right';

    if (jumpNow) {
      input.jump = true;
      jumpNow = false;
    }

    switch (plan) {
      case 'attack':
        if (!attacking) {
          // Re-check range at press time; on 'hard' (slack 0) never attacks out of range.
          if (dist < cfg.attackRange + profile.rangeSlack) input.attack = true;
          plan = 'hold'; // one press per decision
        }
        break;
      case 'approach':
        if (dist > cfg.attackRange - profile.approachMargin) input[toward] = true;
        break;
      case 'retreat':
        input[away] = true;
        break;
      case 'hold':
        break;
    }
    return input;
  };
}
