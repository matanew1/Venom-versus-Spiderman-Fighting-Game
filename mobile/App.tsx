import { useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet, View } from 'react-native';

import type { Difficulty } from './src/game/types';
import StartScreen from './src/screens/StartScreen';
import GameScreen from './src/screens/GameScreen';

type Screen = { name: 'menu' } | { name: 'game'; difficulty: Difficulty; round: number };

export default function App() {
  const [screen, setScreen] = useState<Screen>({ name: 'menu' });
  const [difficulty, setDifficulty] = useState<Difficulty>('normal');

  return (
    <View style={styles.root}>
      <StatusBar hidden />
      {screen.name === 'menu' ? (
        <StartScreen
          difficulty={difficulty}
          onChangeDifficulty={setDifficulty}
          onFight={() => setScreen({ name: 'game', difficulty, round: Date.now() })}
        />
      ) : (
        <GameScreen
          // A new key remounts the screen => fresh game state and AI.
          key={screen.round}
          difficulty={screen.difficulty}
          onPlayAgain={() => setScreen({ ...screen, round: Date.now() })}
          onMenu={() => setScreen({ name: 'menu' })}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000' },
});
