import { memo } from 'react';
import { Image, StyleSheet, View } from 'react-native';

import { SPRITES } from '../assets/sprites';
import { ANIMATIONS, type FighterState } from '../game/types';

interface Props {
  fighter: FighterState;
  /** Screen px per world unit. */
  scale: number;
  /** True for a short time after taking damage. */
  flash: boolean;
}

/**
 * Draws one fighter at its world position (top-left) plus the animation's draw offset,
 * at the sprite's native size (the original game blitted sprites unscaled), mirrored
 * with scaleX/scaleY like pygame.transform.flip.
 */
function FighterSprite({ fighter, scale, flash }: Props) {
  const anim = ANIMATIONS[fighter.id][fighter.anim];
  const spriteNo = anim.frames[Math.min(fighter.frame, anim.frames.length - 1)];
  const sprite = SPRITES[spriteNo];
  if (!sprite) return null;

  const box = {
    left: (fighter.x + anim.offset.x) * scale,
    top: (fighter.y + anim.offset.y) * scale,
    width: sprite.width * scale,
    height: sprite.height * scale,
    transform: [{ scaleX: anim.flipX ? -1 : 1 }, { scaleY: anim.flipY ? -1 : 1 }],
  };

  return (
    <View pointerEvents="none" style={[styles.abs, box]}>
      <Image source={sprite.source} style={styles.fill} fadeDuration={0} />
      {flash && (
        <Image
          source={sprite.source}
          style={[styles.fill, styles.flash]}
          tintColor="#ff2020"
          fadeDuration={0}
        />
      )}
    </View>
  );
}

export default memo(FighterSprite);

const styles = StyleSheet.create({
  abs: { position: 'absolute' },
  fill: { position: 'absolute', left: 0, top: 0, width: '100%', height: '100%' },
  flash: { opacity: 0.55 },
});
