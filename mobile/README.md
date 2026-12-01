# Venom vs Spider-Man (mobile)

A 2D fighting game for phones, built with Expo (SDK 58) and React Native. You play Venom;
the computer plays Spider-Man. It runs in the standard **Expo Go** app, with no custom native build.

## Run it

```bash
cd mobile
npm install
npx expo start
```

Scan the QR code with **Expo Go** (Android) or with the Camera app (iOS). Your phone and computer
need to be on the same network; if they are not, use `npx expo start --tunnel`.

`npx expo start --web` also works in a desktop browser, where you can use the keyboard (see below).

## How to play

Pick a difficulty (Easy / Normal / Hard) and tap **Fight**. The game is landscape only.
Bring Spider-Man's HP to 0 before he does the same to you.

| Control | Touch | Keyboard (web) |
| --- | --- | --- |
| Move left / right | ◀ ▶ (bottom left) | ← → or A / D |
| Jump | ▲ (above the arrows) | ↑, W or Space |
| Attack | **ATTACK** (bottom right) | J, K or Enter |
| Pause / resume | II button (top centre) | P or Esc |

Touch controls are multi-touch: you can hold a direction and attack at the same time, and you can
slide a finger from one button to another. Attacks connect when the attack animation finishes and the
opponent is in range. On a phone you feel a vibration (haptics) on every hit. The game pauses
by itself when the app goes to the background.

## Project structure

```
mobile/
  App.tsx                  Screen state machine: menu <-> game (no navigation library)
  index.ts                 Expo entry point
  app.json                 Expo config (landscape, icon/splash = assets/venom.png)
  assets/
    sprites/<n>.png        Fighter animation frames (numbers referenced by ANIMATIONS)
    road_Dark.png          Fight background
    venom_background.jpg   Start-screen artwork
    venom.png              App icon / splash
  scripts/gen-sprites.js   Generates src/assets/sprites.ts from assets/sprites/
  src/
    game/                  Platform-independent game logic (no React)
      types.ts             Shared contract: world size, fighters, animations, Input, GameState
      engine.ts            createInitialState(), step(state, dtMs, inputs, rng?): a pure function
      ai.ts                createAI(self, difficulty, rng?) returns (state, dtMs) => Input
      rng.ts               Seeded RNG for tests
      __tests__/           Engine and AI tests
    assets/sprites.ts      GENERATED: sprite number -> { source: require(...), width, height }
    screens/
      StartScreen.tsx      Title, difficulty picker, Fight button
      GameScreen.tsx       Game loop, world rendering, HUD, pause and game-over overlays
    components/
      FighterSprite.tsx    Draws one fighter frame (offset, flip, hit flash)
      HpBar.tsx            Name + HP bar
      TouchControls.tsx    Multi-touch on-screen buttons
    theme.ts               Colours
```

### How it works

- **World and scaling.** The game world is 600×600 logical units. `GameScreen` scales it
  uniformly to fit the screen and centres it, with black bars on the sides. The road background is drawn
  at (0, −150), 600×600 in size. Sprites are drawn at their native pixel size multiplied by that scale.
- **Loop.** A `requestAnimationFrame` loop measures the real time since the last frame (`dt`,
  capped at 50 ms). It asks the AI for Spider-Man's input, combines the touch and keyboard input
  for Venom, and calls `step()`. It keeps the new state in a ref and forces a re-render. `state.hits`
  from each step starts the hit flash, the floating damage numbers and the haptic feedback.
- **Input.** `TouchControls` is a full-screen view that uses the raw `onTouchStart/Move/End/Cancel`
  events instead of `Pressable`, because React Native's responder system only allows one active
  responder at a time. It tracks every touch by its identifier, hit-tests the touch against the
  button rectangles and writes the result into an `Input` ref that the loop reads each frame.
- **Sprites.** Metro can only bundle images that are loaded with static `require()` calls. So
  `src/assets/sprites.ts` is generated, and it also stores each PNG's width and height. If you
  add or change sprites in `assets/sprites/`, run:

  ```bash
  npm run gen:sprites
  ```

## Scripts

- `npm start`: start the Expo dev server
- `npm run typecheck`: `tsc --noEmit`
- `npm run gen:sprites`: regenerate `src/assets/sprites.ts`
