import { useEffect, useReducer, useRef, useState } from 'react';
import {
  AppState,
  Image,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import * as Haptics from 'expo-haptics';

import { createInitialState, step } from '../game/engine';
import { createAI } from '../game/ai';
import {
  FIGHTERS,
  NO_INPUT,
  WORLD,
  type Difficulty,
  type FighterId,
  type GameState,
  type Input,
} from '../game/types';
import FighterSprite from '../components/FighterSprite';
import HpBar from '../components/HpBar';
import TouchControls from '../components/TouchControls';
import { COLORS } from '../theme';

/** The original drew road_Dark.png scaled to 600x600 at (0, HEIGHT - BOTTOM_PANEL) = (0, -150). */
const ROAD = { x: 0, y: WORLD.height - 750, w: WORLD.width, h: WORLD.height };
const FLASH_MS = 140;
const POPUP_MS = 800;

interface Popup {
  id: number;
  target: FighterId;
  damage: number;
  bornMs: number;
}

interface Props {
  difficulty: Difficulty;
  onPlayAgain: () => void;
  onMenu: () => void;
}

export default function GameScreen({ difficulty, onPlayAgain, onMenu }: Props) {
  const { width, height } = useWindowDimensions();
  // World is 600x600 logical units, scaled uniformly and centred (letterboxed).
  const scale = Math.min(width / WORLD.width, height / WORLD.height);
  const worldW = WORLD.width * scale;
  const worldH = WORLD.height * scale;
  const worldLeft = (width - worldW) / 2;
  const worldTop = (height - worldH) / 2;

  const stateRef = useRef<GameState>(createInitialState());
  const aiRef = useRef(createAI('spiderman', difficulty));
  const touchInput = useRef<Input>(NO_INPUT);
  const keyInput = useRef<Input>({ ...NO_INPUT });
  const pausedRef = useRef(false);
  const lastHitMs = useRef<Record<FighterId, number>>({ venom: -1e9, spiderman: -1e9 });
  const popups = useRef<Popup[]>([]);
  const popupId = useRef(0);
  const nowRef = useRef(0);

  const [paused, setPaused] = useState(false);
  const [, forceRender] = useReducer((n: number) => n + 1, 0);

  const setPausedBoth = (p: boolean) => {
    pausedRef.current = p;
    setPaused(p);
  };

  // ---- Game loop: requestAnimationFrame, real dt, AI queried every frame. ----
  useEffect(() => {
    let raf = 0;
    let last: number | null = null;
    const frame = (t: number) => {
      raf = requestAnimationFrame(frame);
      nowRef.current = t;
      if (pausedRef.current || last === null) {
        last = t;
        forceRender();
        return;
      }
      const dt = Math.min(t - last, 50);
      last = t;

      const s = stateRef.current;
      const playing = s.phase === 'playing';
      const tin = touchInput.current;
      const kin = keyInput.current;
      const venomInput: Input = playing
        ? {
            left: tin.left || kin.left,
            right: tin.right || kin.right,
            jump: tin.jump || kin.jump,
            attack: tin.attack || kin.attack,
          }
        : NO_INPUT;
      const spidermanInput = playing ? aiRef.current(s, dt) : NO_INPUT;
      const next = step(s, dt, { venom: venomInput, spiderman: spidermanInput });
      stateRef.current = next;

      for (const h of next.hits) {
        lastHitMs.current[h.target] = t;
        popups.current.push({ id: popupId.current++, target: h.target, damage: h.damage, bornMs: t });
        if (Platform.OS !== 'web') {
          Haptics.impactAsync(
            h.target === 'venom' ? Haptics.ImpactFeedbackStyle.Heavy : Haptics.ImpactFeedbackStyle.Light,
          ).catch(() => {});
        }
      }
      if (popups.current.length) popups.current = popups.current.filter((p) => t - p.bornMs < POPUP_MS);
      forceRender();
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);

  // Auto-pause when the app is backgrounded.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active' && stateRef.current.phase === 'playing') setPausedBoth(true);
    });
    return () => sub.remove();
  }, []);

  // Keyboard support for web / emulators: arrows or A/D move, W/Up/Space jump, J/K/Enter attack.
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const map: Record<string, keyof Input> = {
      ArrowLeft: 'left', a: 'left', ArrowRight: 'right', d: 'right',
      ArrowUp: 'jump', w: 'jump', ' ': 'jump', j: 'attack', k: 'attack', Enter: 'attack',
    };
    const handle = (down: boolean) => (e: KeyboardEvent) => {
      const key = map[e.key.length === 1 ? e.key.toLowerCase() : e.key];
      if (key) {
        keyInput.current = { ...keyInput.current, [key]: down };
        e.preventDefault();
      } else if (down && (e.key === 'p' || e.key === 'Escape')) {
        setPausedBoth(!pausedRef.current);
      }
    };
    const onDown = handle(true);
    const onUp = handle(false);
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
  }, []);

  const state = stateRef.current;
  const now = nowRef.current;
  const { venom, spiderman } = state.fighters;
  // Draw the dead fighter underneath the living one.
  const order: FighterId[] = venom.alive ? ['spiderman', 'venom'] : ['venom', 'spiderman'];
  const over = state.phase === 'over';
  const loser: FighterId | null = state.winner ? (state.winner === 'venom' ? 'spiderman' : 'venom') : null;
  const barW = Math.min(220, worldW * 0.38);

  return (
    <View style={styles.root}>
      {/* ---- World (letterboxed 600x600) ---- */}
      <View
        pointerEvents="none"
        style={[styles.world, { left: worldLeft, top: worldTop, width: worldW, height: worldH }]}
      >
        <Image
          source={require('../../assets/road_Dark.png')}
          style={{
            position: 'absolute',
            left: ROAD.x * scale,
            top: ROAD.y * scale,
            width: ROAD.w * scale,
            height: ROAD.h * scale,
          }}
          fadeDuration={0}
        />
        {order.map((id) => (
          <FighterSprite
            key={id}
            fighter={state.fighters[id]}
            scale={scale}
            flash={now - lastHitMs.current[id] < FLASH_MS}
          />
        ))}
        {popups.current.map((p) => {
          const f = state.fighters[p.target];
          const age = (now - p.bornMs) / POPUP_MS;
          return (
            <Text
              key={p.id}
              style={[
                styles.popup,
                {
                  left: (f.x + 40) * scale,
                  top: (f.y - 20 - age * 60) * scale,
                  opacity: Math.max(0, 1 - age),
                  fontSize: Math.max(16, 34 * scale),
                  color: p.target === 'venom' ? '#ff4040' : COLORS.green,
                },
              ]}
            >
              -{p.damage}
            </Text>
          );
        })}
      </View>

      {/* ---- Multi-touch controls (full-screen layer, below HUD buttons) ---- */}
      <TouchControls width={width} height={height} inputRef={touchInput} disabled={over || paused} />

      {/* ---- HUD ---- */}
      <View pointerEvents="box-none" style={[styles.hud, { left: worldLeft, width: worldW }]}>
        <HpBar name={venom.name} hp={venom.hp} maxHp={FIGHTERS.venom.maxHp} align="left" width={barW} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={paused ? 'Resume' : 'Pause'}
          hitSlop={10}
          onPress={() => setPausedBoth(!paused)}
          disabled={over}
          style={({ pressed }) => [styles.pauseBtn, pressed && { opacity: 0.6 }, over && { opacity: 0 }]}
        >
          <Text style={styles.pauseText}>{paused ? '▶' : 'II'}</Text>
        </Pressable>
        <HpBar
          name={spiderman.name}
          hp={spiderman.hp}
          maxHp={FIGHTERS.spiderman.maxHp}
          align="right"
          width={barW}
        />
      </View>

      {/* ---- Pause overlay ---- */}
      {paused && !over && (
        <View style={styles.overlay}>
          <Text style={styles.overlayTitle}>PAUSED</Text>
          <View style={styles.overlayRow}>
            <OverlayButton label="Resume" onPress={() => setPausedBoth(false)} primary />
            <OverlayButton label="Menu" onPress={onMenu} />
          </View>
        </View>
      )}

      {/* ---- Game over overlay ---- */}
      {over && state.winner && loser && (
        <View style={styles.overlay}>
          <Text style={[styles.overlayTitle, { color: state.winner === 'venom' ? COLORS.green : COLORS.red }]}>
            {`${FIGHTERS[state.winner].name.toUpperCase()} DEFEATED ${FIGHTERS[loser].name.toUpperCase()}`}
          </Text>
          <Text style={styles.overlaySub}>{state.winner === 'venom' ? 'You win!' : 'You lose.'}</Text>
          <View style={styles.overlayRow}>
            <OverlayButton label="Play again" onPress={onPlayAgain} primary />
            <OverlayButton label="Menu" onPress={onMenu} />
          </View>
        </View>
      )}
    </View>
  );
}

function OverlayButton({ label, onPress, primary }: { label: string; onPress: () => void; primary?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.btn, primary && styles.btnPrimary, pressed && { opacity: 0.7 }]}
    >
      <Text style={styles.btnText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000' },
  world: { position: 'absolute', overflow: 'hidden', backgroundColor: '#000' },
  popup: {
    position: 'absolute',
    fontWeight: '900',
    textShadowColor: '#000',
    textShadowOffset: { width: 2, height: 2 },
    textShadowRadius: 3,
  },
  hud: {
    position: 'absolute',
    top: 8,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingHorizontal: 8,
  },
  pauseBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.55)',
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.6)',
  },
  pauseText: { color: COLORS.white, fontWeight: '900', fontSize: 16 },
  overlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0,0,0,0.65)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  overlayTitle: {
    color: COLORS.white,
    fontSize: 30,
    fontWeight: '900',
    textAlign: 'center',
    letterSpacing: 1,
  },
  overlaySub: { color: COLORS.white, fontSize: 18, marginTop: 6 },
  overlayRow: { flexDirection: 'row', gap: 16, marginTop: 24 },
  btn: {
    paddingVertical: 12,
    paddingHorizontal: 28,
    borderRadius: 28,
    borderWidth: 2,
    borderColor: COLORS.white,
    backgroundColor: 'rgba(0,0,0,0.4)',
  },
  btnPrimary: { backgroundColor: COLORS.red, borderColor: COLORS.red },
  btnText: { color: COLORS.white, fontSize: 18, fontWeight: '800' },
});
