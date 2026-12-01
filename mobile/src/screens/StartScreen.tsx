import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import type { Difficulty } from '../game/types';
import { COLORS } from '../theme';

const DIFFICULTIES: { value: Difficulty; label: string }[] = [
  { value: 'easy', label: 'Easy' },
  { value: 'normal', label: 'Normal' },
  { value: 'hard', label: 'Hard' },
];

interface Props {
  difficulty: Difficulty;
  onChangeDifficulty: (d: Difficulty) => void;
  onFight: () => void;
}

export default function StartScreen({ difficulty, onChangeDifficulty, onFight }: Props) {
  return (
    <View style={styles.bg}>
      {/* The artwork is portrait with the face centred: show it in its own panel so
          'cover' keeps the face visible in landscape. */}
      <View style={styles.art}>
        <Image
          source={require('../../assets/venom_background.jpg')}
          style={styles.artImage}
          resizeMode="cover"
          accessibilityIgnoresInvertColors
        />
      </View>
      <View style={styles.panel}>
        <Text style={styles.title}>VENOM vs SPIDER-MAN</Text>
        <Text style={styles.subtitle}>You are Venom. Defeat Spider-Man.</Text>

        <View style={styles.row} accessibilityRole="radiogroup">
          {DIFFICULTIES.map((d) => {
            const selected = d.value === difficulty;
            return (
              <Pressable
                key={d.value}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                onPress={() => onChangeDifficulty(d.value)}
                style={({ pressed }) => [
                  styles.chip,
                  selected && styles.chipSelected,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{d.label}</Text>
              </Pressable>
            );
          })}
        </View>

        <Pressable
          accessibilityRole="button"
          onPress={onFight}
          style={({ pressed }) => [styles.fight, pressed && styles.pressed]}
        >
          <Text style={styles.fightText}>FIGHT</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bg: { flex: 1, flexDirection: 'row', backgroundColor: '#0d0a0b' },
  art: { flex: 1, overflow: 'hidden' },
  artImage: { width: '100%', height: '100%' },
  panel: {
    flex: 1.3,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  title: {
    color: COLORS.red,
    fontSize: 34,
    fontWeight: '900',
    letterSpacing: 2,
    textAlign: 'center',
    textShadowColor: '#000',
    textShadowOffset: { width: 2, height: 2 },
    textShadowRadius: 4,
  },
  subtitle: { color: COLORS.white, fontSize: 16, marginTop: 6, marginBottom: 24 },
  row: { flexDirection: 'row', gap: 12, marginBottom: 24 },
  chip: {
    minWidth: 96,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 24,
    borderWidth: 2,
    borderColor: COLORS.white,
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  chipSelected: { backgroundColor: COLORS.green, borderColor: COLORS.green },
  chipText: { color: COLORS.white, fontSize: 16, fontWeight: '700' },
  chipTextSelected: { color: '#111' },
  fight: {
    backgroundColor: COLORS.red,
    paddingVertical: 14,
    paddingHorizontal: 56,
    borderRadius: 32,
  },
  fightText: { color: COLORS.white, fontSize: 24, fontWeight: '900', letterSpacing: 3 },
  pressed: { opacity: 0.7 },
});
