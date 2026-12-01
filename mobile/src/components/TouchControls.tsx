import { useCallback, useMemo, useRef, useState } from 'react';
import { GestureResponderEvent, StyleSheet, Text, View } from 'react-native';

import type { Input } from '../game/types';
import { COLORS } from '../theme';

type ButtonId = keyof Input;

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Props {
  width: number;
  height: number;
  /** Written on every touch change; read by the game loop each frame. */
  inputRef: React.MutableRefObject<Input>;
  disabled?: boolean;
}

const LABELS: Record<ButtonId, string> = { left: '◀', right: '▶', jump: '▲', attack: 'ATTACK' };
const HIT_SLOP = 14;

/** Lays out the four buttons for the given screen size (screen px, origin top-left). */
export function layoutButtons(width: number, height: number): Record<ButtonId, Rect> {
  const size = Math.max(56, Math.min(88, Math.round(height * 0.2)));
  const gap = Math.round(size * 0.2);
  const marginX = Math.max(24, Math.round(width * 0.03));
  const marginY = Math.max(16, Math.round(height * 0.05));
  const bottom = height - marginY - size;
  const attack = Math.round(size * 1.35);
  return {
    left: { x: marginX, y: bottom, w: size, h: size },
    right: { x: marginX + size + gap, y: bottom, w: size, h: size },
    jump: { x: marginX + (size + gap) / 2, y: bottom - size - gap, w: size, h: size },
    attack: { x: width - marginX - attack, y: height - marginY - attack, w: attack, h: attack },
  };
}

function hitTest(rects: Record<ButtonId, Rect>, x: number, y: number): ButtonId | null {
  for (const id of Object.keys(rects) as ButtonId[]) {
    const r = rects[id];
    if (
      x >= r.x - HIT_SLOP && x <= r.x + r.w + HIT_SLOP &&
      y >= r.y - HIT_SLOP && y <= r.y + r.h + HIT_SLOP
    ) {
      return id;
    }
  }
  return null;
}

/**
 * Full-screen multi-touch layer. Uses raw onTouch* events (not the single-responder
 * Pressable system) and tracks every active touch by identifier, so several buttons can
 * be held at once and a finger can slide from one button to another.
 * Must be a full-screen view at (0,0) because hit-testing uses pageX/pageY.
 */
export default function TouchControls({ width, height, inputRef, disabled }: Props) {
  const rects = useMemo(() => layoutButtons(width, height), [width, height]);
  const touches = useRef(new Map<string, ButtonId>());
  const [pressed, setPressed] = useState<Record<ButtonId, boolean>>({
    left: false, right: false, jump: false, attack: false,
  });

  const publish = useCallback(() => {
    const next: Input = { left: false, right: false, jump: false, attack: false };
    for (const id of touches.current.values()) next[id] = true;
    inputRef.current = next;
    setPressed((prev) =>
      prev.left === next.left && prev.right === next.right &&
      prev.jump === next.jump && prev.attack === next.attack ? prev : next,
    );
  }, [inputRef]);

  const onStartOrMove = useCallback(
    (e: GestureResponderEvent) => {
      if (disabled) return;
      for (const t of Array.from(e.nativeEvent.changedTouches)) {
        const id = hitTest(rects, t.pageX, t.pageY);
        if (id) touches.current.set(String(t.identifier), id);
        else touches.current.delete(String(t.identifier));
      }
      // Drop touches the OS no longer reports (guards against lost touchend events).
      const live = new Set(Array.from(e.nativeEvent.touches, (t) => String(t.identifier)));
      for (const key of [...touches.current.keys()]) if (!live.has(key)) touches.current.delete(key);
      publish();
    },
    [disabled, rects, publish],
  );

  const onEnd = useCallback(
    (e: GestureResponderEvent) => {
      for (const t of Array.from(e.nativeEvent.changedTouches)) touches.current.delete(String(t.identifier));
      const live = new Set(Array.from(e.nativeEvent.touches, (t) => String(t.identifier)));
      for (const key of [...touches.current.keys()]) if (!live.has(key)) touches.current.delete(key);
      publish();
    },
    [publish],
  );

  return (
    <View
      style={StyleSheet.absoluteFill}
      onTouchStart={onStartOrMove}
      onTouchMove={onStartOrMove}
      onTouchEnd={onEnd}
      onTouchCancel={onEnd}
    >
      {(Object.keys(rects) as ButtonId[]).map((id) => {
        const r = rects[id];
        return (
          <View
            key={id}
            pointerEvents="none"
            accessibilityLabel={id}
            style={[
              styles.button,
              id === 'attack' && styles.attack,
              pressed[id] && styles.pressed,
              { left: r.x, top: r.y, width: r.w, height: r.h, borderRadius: r.w / 2 },
            ]}
          >
            <Text style={[styles.label, id === 'attack' && styles.attackLabel]}>{LABELS[id]}</Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  button: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.45)',
  },
  attack: { backgroundColor: 'rgba(200,0,0,0.35)', borderColor: 'rgba(255,80,80,0.8)' },
  pressed: { backgroundColor: 'rgba(170,255,58,0.45)', borderColor: COLORS.green },
  label: { color: COLORS.white, fontSize: 26, fontWeight: '900' },
  attackLabel: { fontSize: 16, letterSpacing: 1 },
});
