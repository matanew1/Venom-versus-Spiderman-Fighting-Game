import { StyleSheet, Text, View } from 'react-native';

import { COLORS } from '../theme';

interface Props {
  name: string;
  hp: number;
  maxHp: number;
  align: 'left' | 'right';
  width: number;
}

export default function HpBar({ name, hp, maxHp, align, width }: Props) {
  const pct = Math.max(0, Math.min(1, hp / maxHp));
  const fill = pct > 0.5 ? COLORS.green : pct > 0.25 ? '#ffcc00' : COLORS.red;
  return (
    <View style={{ width, alignItems: align === 'left' ? 'flex-start' : 'flex-end' }}>
      <Text style={styles.name} numberOfLines={1}>
        {align === 'left' ? `${name}  ${Math.max(0, Math.ceil(hp))}` : `${Math.max(0, Math.ceil(hp))}  ${name}`}
      </Text>
      <View
        style={[styles.track, { width }]}
        accessibilityRole="progressbar"
        accessibilityLabel={`${name} HP`}
        accessibilityValue={{ min: 0, max: maxHp, now: Math.max(0, hp) }}
      >
        <View
          style={[
            styles.fill,
            { width: `${pct * 100}%`, backgroundColor: fill },
            align === 'right' ? { right: 0 } : { left: 0 },
          ]}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  name: {
    color: COLORS.white,
    fontWeight: '900',
    fontSize: 14,
    marginBottom: 3,
    textShadowColor: '#000',
    textShadowOffset: { width: 1, height: 1 },
    textShadowRadius: 2,
  },
  track: {
    height: 12,
    borderRadius: 6,
    backgroundColor: 'rgba(0,0,0,0.6)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.6)',
    overflow: 'hidden',
  },
  fill: { position: 'absolute', top: 0, bottom: 0 },
});
