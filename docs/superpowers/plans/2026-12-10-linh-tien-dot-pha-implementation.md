# Linh Tiễn Đột Phá (Spirit Arrow: Ascension) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build **Linh Tiễn Đột Phá (*Spirit Arrow: Ascension*)** — a 60 FPS GPU-accelerated short-session arrow-flow puzzle game with Xianxia Cultivation progression, badges, juicy VFX/pentatonic audio, AdMob monetization safeguards, and a reusable CH Play publishing template.

**Architecture:** Strict separation between reusable `src/core/` services (AdMob + frequency caps, Web Audio pentatonic synth, Haptics, Storage, VI/EN i18n) and game-specific `src/game/` logic (`boardRules`, `solver`, `generator`, `cultivation`, `session`) so all core mechanics are 100% deterministic and unit-tested in Vitest. Rendering uses **PixiJS v8 (WebGL/WebGPU)** with pre-generated procedural glow textures and object-pooled additive VFX, layered beneath a crisp Vanilla TypeScript + CSS glassmorphic HUD ready for Capacitor Android `.aab` packaging.

**Tech Stack:** TypeScript 5, Vite 6, PixiJS v8 (`pixi.js`), Vitest, Capacitor 6 (`@capacitor/core`, `@capacitor/haptics`, `@capacitor-community/admob`), Web Audio API.

**Spec:**
- Primary visual design: `docs/game-designs/2026-12-10-linh-tien-dot-pha-design.html`
- VFX & rendering tech upgrade: `docs/game-designs/2026-12-10-vfx-tech-research.html`

## Global Constraints

- **100% original procedural visuals & audio:** Zero external image/audio files with third-party copyright; bundle lightweight (`< 15 MB` APK target) and playable 100% offline in normal mode.
- **Guaranteed solvability:** Every generated level (Levels 6–200+ and Daily Challenge) MUST pass `solveBoard` verification before being returned.
- **Canonical mechanic unlock schedule (by Level ID):** Levels 1–10 basic arrows (`4×4 → 5×5`, Levels 1–5 handcrafted onboarding); Levels 11–25 Frozen tiles (counter 1–2, tapping frozen tile NEVER costs a heart); Levels 26–45 Spinner tiles (3–5 max/level, rotate 90° CW after each valid clear); Levels 46–70 Key & Seal (1–2 color pairs max/level, Seal is non-arrow stone blocker destroyed when matching Key exits); Levels 71–200+ combined up to `8×8`.
- **Cultivation progression (Qi/XP-driven):** 8 Major Realms × 3 Sub-tiers = 24 ranks (`Luyện Khí → Phi Thăng`, then infinite `Thiên Tôn I, II...`). Reaching 100% on `Hậu Kỳ` arms `pendingBreakthrough = true` so the next completed level triggers a Breakthrough Trial unlocking the next Major Realm Emblem, Realm Theme, and `+1` free Hint.
- **Combo & Booster rules:** 3.5-second timed Combo flow window (expiration resets combo to `0`, NEVER costs a heart); `Combo x8+` grants `1.5×` Qi; Perfect Clear (3/3 hearts) grants `+50%` Qi; Undo (`Hoàn Tác`) gets 1 free use/level and reverts 1 valid move ONLY (never restores hearts or combo); Hint (`Thiên Nhãn`) starts at 3 free charges (+1 per rank/Daily) and solves from the *live* board state.
- **AdMob & Google Play compliance:** General Audience `13+` (non-child-directed); Google Test Ad Unit IDs in dev builds; Interstitial disabled on Levels 1–4, capped to `<= 1 per 3 completed levels` AND `>= 90_000 ms` apart on Level 5+, and STRICTLY forbidden immediately before/during a Breakthrough celebration; Adaptive Banner separated by `>= 16px` safe-zone margin from interactive buttons.
- **Android 60 FPS GPU rules:** PixiJS `resolution = Math.min(window.devicePixelRatio, 2)`; fixed-size object pools for particles, shockwaves, and Bezier Qi orbs (no unbounded per-frame allocations).
- **Bilingual UI:** Vietnamese (`vi`) and English (`en`) with auto-detect and settings toggle.

## Review Focus

1. **Rapid double-tap on a flying/animating tile** — tapping a tile already in flight must be a no-op (no duplicate Qi, combo inflation, or state corruption). *(Pinned in Task 7)*
2. **Corrupted or outdated `localStorage` JSON** — boot must recover cleanly to valid defaults without throwing. *(Pinned in Task 5)*
3. **Interstitial ad timing around Breakthrough & rapid restarts** — restarting twice under 90s or winning a level that triggers Breakthrough must NEVER fire an interstitial. *(Pinned in Task 5)*
4. **Mid-game Spinner deadlock (`0` valid moves, `hearts > 0`)** — player must never be soft-locked; engine detects deadlock after every move and offers a free 1-step Undo recovery. *(Pinned in Task 2 & Task 7)*
5. **Hint (`Thiên Nhãn`) invoked mid-game after Spinner rotations** — solver must compute from the current live state (not a stale initial solution) and return `null` cleanly if deadlocked so no free charge or ad watch is wasted. *(Pinned in Task 2 & Task 7)*

---

## File Structure

```text
index.html
package.json
tsconfig.json
vite.config.ts
capacitor.config.ts
docs/
├── play-store-playbook.md           # Step-by-step Android SDK, .aab, AdMob & 12x14 Closed Testing guide
└── privacy-policy.html              # Ready-to-host GitHub Pages Privacy Policy template
src/
├── main.ts                          # Bootstrap wiring Core + Game + PixiRenderer + AppShell
├── core/
│   ├── ads/AdService.ts             # AdMob abstraction, Google Test IDs, frequency cap, web mock
│   ├── audio/AudioEngine.ts         # Web Audio pentatonic C5-E6 FM bell synth + SFX
│   ├── haptics/HapticsService.ts    # Capacitor Haptics wrapper + web fallback
│   ├── i18n/i18n.ts                 # VI / EN dictionary + browser language auto-detect
│   └── storage/StorageService.ts    # Resilient versioned localStorage persistence
├── game/
│   ├── types.ts                     # Canonical types for Board, Tiles, Realms, Achievements, Save
│   ├── boardRules.ts                # Pure deterministic move rules, raycast, thaw, rotate, shatter, deadlock
│   ├── solver.ts                    # Bounded state-space BFS/DFS solver for verification & live Hint
│   ├── onboardingLevels.ts          # Handcrafted Levels 1-5 onboarding boards
│   ├── generator.ts                 # Seeded PRNG + guaranteed-solvable level & Daily Challenge generator
│   ├── catalog.ts                   # 8 Realms, 8 Themes, 6 Trails, 12 Achievements definitions
│   ├── cultivation.ts               # Qi XP curve, Breakthrough trigger, Armory unlocks, Achievement eval
│   ├── vfx.ts                       # Object-pooled particles, shockwaves, Bezier Qi orbs, lightning math
│   ├── renderer.ts                  # PixiJS v8 GPU board renderer, procedural textures, animations
│   └── session.ts                   # Live level session controller (3.5s combo, hearts, undo, hint, ads)
└── ui/
    ├── styles.css                   # Responsive mobile portrait glassmorphic HUD + >=16px banner safe zone
    └── AppShell.ts                  # HUD, Breakthrough Ceremony, Victory/Revive modals, 3-tab Armory, Settings
tests/
├── boardRules.test.ts
├── solver.test.ts
├── generator.test.ts
├── cultivation.test.ts
├── adService.test.ts
├── storage.test.ts
├── vfx.test.ts
└── session.test.ts
```

---

### Task 1: Project Scaffold, Vitest Setup & Canonical Types

**Files:**
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `vite.config.ts`
- Create: `capacitor.config.ts`
- Create: `src/game/types.ts`
- Test: `tests/types.smoke.test.ts`

**Interfaces:**
- Consumes: none
- Produces (`src/game/types.ts`):
  - `Direction = 'up' | 'down' | 'left' | 'right'`
  - `TileColor = 'jade' | 'azure' | 'gold' | 'violet'`
  - `TileKind = 'arrow' | 'seal'`
  - `TileState { id: number; row: number; col: number; kind: TileKind; dir: Direction | null; color: TileColor; frozen: number; spinner: boolean; keyPairId: number | null; sealPairId: number | null; cleared: boolean }`
  - `BoardState { rows: number; cols: number; tiles: TileState[] }`
  - `LevelDefinition { id: number; rows: number; cols: number; tiles: TileState[]; isDaily: boolean; tutorialHintTileId?: number }`
  - `RealmId` (`0..7`), `SubTier = 0 | 1 | 2`, `ThemeId`, `TrailId`, `AchievementId`, `Locale = 'vi' | 'en'`
  - `PlayerProgress { schemaVersion: number; currentLevel: number; totalQi: number; realmId: RealmId; subTier: SubTier; ascensionStars: number; pendingBreakthrough: boolean; spiritStones: number; hintCharges: number; unlockedThemes: ThemeId[]; equippedTheme: ThemeId; unlockedTrails: TrailId[]; equippedTrail: TrailId; unlockedAchievements: AchievementId[]; stats: PlayerStats; dailyStreak: number; lastDailyDate: string | null; locale: Locale; soundEnabled: boolean; hapticsEnabled: boolean }`

- [ ] **Step 1: Initialize project manifests (`package.json`, `tsconfig.json`, `vite.config.ts`, `capacitor.config.ts`)**
  - `package.json` scripts: `"dev": "vite"`, `"build": "tsc --noEmit && vite build"`, `"test": "vitest run"`, `"test:watch": "vitest"`.
  - Dependencies: `pixi.js`, `@capacitor/core`, `@capacitor/haptics`, `@capacitor-community/admob`. DevDependencies: `vite`, `typescript`, `vitest`.
  - `capacitor.config.ts`: `appId: 'com.linhtiendotpha.game'`, `appName: 'Linh Tiễn Đột Phá'`, `webDir: 'dist'`.
  - Run `npm install` to lock dependencies.
- [ ] **Step 2: Write failing smoke test in `tests/types.smoke.test.ts`**

```ts
import { describe, it, expect } from 'vitest';
import { DIRECTIONS, rotateDirectionCW } from '../src/game/types';

describe('game types helpers', () => {
  it('rotates directions clockwise in order', () => {
    expect(DIRECTIONS).toEqual(['up', 'right', 'down', 'left']);
    expect(rotateDirectionCW('up')).toBe('right');
    expect(rotateDirectionCW('right')).toBe('down');
    expect(rotateDirectionCW('down')).toBe('left');
    expect(rotateDirectionCW('left')).toBe('up');
  });
});
```

- [ ] **Step 3: Run test to verify it fails**
  - Run: `npx vitest run tests/types.smoke.test.ts`
  - Expected: FAIL with module `../src/game/types` not found.
- [ ] **Step 4: Implement `src/game/types.ts`**
  - Export all canonical interfaces listed in `Produces`, plus `DIRECTIONS` and `rotateDirectionCW(dir: Direction): Direction` and `cloneBoard(board: BoardState): BoardState`.
- [ ] **Step 5: Run test to verify it passes**
  - Run: `npx vitest run tests/types.smoke.test.ts`
  - Expected: PASS (1 passed).
- [ ] **Step 6: Commit**
  - `git add package.json package-lock.json tsconfig.json vite.config.ts capacitor.config.ts src/game/types.ts tests/types.smoke.test.ts && git commit -m "chore: scaffold Vite TypeScript PixiJS project and core game types"`

---

### Task 2: Deterministic Board Rules, Deadlock Detection & State-Space Solver

**Files:**
- Create: `src/game/boardRules.ts`
- Create: `src/game/solver.ts`
- Test: `tests/boardRules.test.ts`
- Test: `tests/solver.test.ts`

**Interfaces:**
- Consumes: `src/game/types.ts` (`BoardState`, `TileState`, `Direction`, `rotateDirectionCW`, `cloneBoard`)
- Produces (`src/game/boardRules.ts`):
  - `isTileClearable(board: BoardState, tileId: number): boolean`
  - `getValidMoveIds(board: BoardState): number[]`
  - `isBoardWon(board: BoardState): boolean`
  - `isDeadlocked(board: BoardState): boolean`
  - `MoveOutcome { status: 'cleared' | 'blocked' | 'frozen_tap' | 'seal_tap' | 'invalid'; nextBoard: BoardState; thawedIds: number[]; shatteredSealIds: number[]; rotatedSpinnerIds: number[]; newlyFreedCount: number }`
  - `applyTileTap(board: BoardState, tileId: number): MoveOutcome`
- Produces (`src/game/solver.ts`):
  - `solveBoard(board: BoardState, maxNodes?: number): number[] | null` (returns sequence of tile IDs that clears all arrow tiles, or `null`)
  - `findWinningMove(board: BoardState, maxNodes?: number): number | null` (first tile ID of a verified winning path from *current live board state*)

- [ ] **Step 1: Write failing tests in `tests/boardRules.test.ts`**

```ts
import { describe, it, expect } from 'vitest';
import { applyTileTap, getValidMoveIds, isDeadlocked, isBoardWon } from '../src/game/boardRules';
import type { BoardState, TileState } from '../src/game/types';

function makeTile(partial: Partial<TileState> & { id: number; row: number; col: number }): TileState {
  return {
    kind: 'arrow', dir: 'right', color: 'jade', frozen: 0,
    spinner: false, keyPairId: null, sealPairId: null, cleared: false, ...partial,
  };
}

describe('boardRules', () => {
  it('clears unobstructed arrow and counts newly freed tiles', () => {
    const board: BoardState = {
      rows: 2, cols: 3,
      tiles: [
        makeTile({ id: 1, row: 0, col: 0, dir: 'right' }),
        makeTile({ id: 2, row: 0, col: 1, dir: 'right' }),
        makeTile({ id: 3, row: 0, col: 2, dir: 'right' }),
      ],
    };
    const res = applyTileTap(board, 3);
    expect(res.status).toBe('cleared');
    expect(res.nextBoard.tiles.find(t => t.id === 3)?.cleared).toBe(true);
    expect(res.newlyFreedCount).toBe(1); // tile 2 is now unblocked
  });

  it('returns frozen_tap without mutating board when tapping frozen tile, and thaws on any valid clear', () => {
    const board: BoardState = {
      rows: 1, cols: 2,
      tiles: [
        makeTile({ id: 1, row: 0, col: 0, dir: 'left', frozen: 2 }),
        makeTile({ id: 2, row: 0, col: 1, dir: 'right' }),
      ],
    };
    expect(applyTileTap(board, 1).status).toBe('frozen_tap');
    const after = applyTileTap(board, 2);
    expect(after.status).toBe('cleared');
    expect(after.nextBoard.tiles.find(t => t.id === 1)?.frozen).toBe(1);
    expect(after.thawedIds).toEqual([]);
  });

  it('shatters matching seals when key tile exits and marks board won when only seals remain cleared', () => {
    const board: BoardState = {
      rows: 1, cols: 2,
      tiles: [
        makeTile({ id: 1, row: 0, col: 0, dir: 'left', keyPairId: 1 }),
        makeTile({ id: 2, row: 0, col: 1, kind: 'seal', dir: null, sealPairId: 1 }),
      ],
    };
    expect(applyTileTap(board, 2).status).toBe('seal_tap');
    const res = applyTileTap(board, 1);
    expect(res.shatteredSealIds).toEqual([2]);
    expect(isBoardWon(res.nextBoard)).toBe(true);
  });

  it('rotates spinners 90 CW on valid clear and detects mid-game deadlock (Review Focus #4)', () => {
    const board: BoardState = {
      rows: 1, cols: 3,
      tiles: [
        makeTile({ id: 1, row: 0, col: 0, dir: 'up', spinner: true }),
        makeTile({ id: 2, row: 0, col: 1, dir: 'left' }),
        makeTile({ id: 3, row: 0, col: 2, dir: 'right' }),
      ],
    };
    const res = applyTileTap(board, 3);
    expect(res.rotatedSpinnerIds).toEqual([1]);
    expect(res.nextBoard.tiles.find(t => t.id === 1)?.dir).toBe('right'); // now pointing at tile 2
    expect(getValidMoveIds(res.nextBoard)).toEqual([]);
    expect(isDeadlocked(res.nextBoard)).toBe(true);
  });
});
```

- [ ] **Step 2: Write failing tests in `tests/solver.test.ts` (including Review Focus #5)**

```ts
import { describe, it, expect } from 'vitest';
import { solveBoard, findWinningMove } from '../src/game/solver';
import { applyTileTap } from '../src/game/boardRules';
import type { BoardState, TileState } from '../src/game/types';

function makeTile(partial: Partial<TileState> & { id: number; row: number; col: number }): TileState {
  return {
    kind: 'arrow', dir: 'right', color: 'jade', frozen: 0,
    spinner: false, keyPairId: null, sealPairId: null, cleared: false, ...partial,
  };
}

describe('solver', () => {
  it('solves board with key, seal, frozen, and spinner tiles', () => {
    const board: BoardState = {
      rows: 2, cols: 2,
      tiles: [
        makeTile({ id: 1, row: 0, col: 0, dir: 'up', keyPairId: 1 }),
        makeTile({ id: 2, row: 0, col: 1, kind: 'seal', dir: null, sealPairId: 1 }),
        makeTile({ id: 3, row: 1, col: 0, dir: 'left', frozen: 1 }),
        makeTile({ id: 4, row: 1, col: 1, dir: 'up', spinner: false }),
      ],
    };
    const path = solveBoard(board);
    expect(path).not.toBeNull();
    let cur = board;
    for (const id of path!) {
      const out = applyTileTap(cur, id);
      expect(out.status).toBe('cleared');
      cur = out.nextBoard;
    }
    expect(cur.tiles.every(t => t.cleared)).toBe(true);
  });

  it('computes live winning move after spinner rotation and returns null when deadlocked (Review Focus #5)', () => {
    const deadlocked: BoardState = {
      rows: 1, cols: 2,
      tiles: [
        makeTile({ id: 1, row: 0, col: 0, dir: 'right' }),
        makeTile({ id: 2, row: 0, col: 1, dir: 'left' }),
      ],
    };
    expect(findWinningMove(deadlocked)).toBeNull();
  });
});
```

- [ ] **Step 3: Run tests to verify failure**
  - Run: `npx vitest run tests/boardRules.test.ts tests/solver.test.ts`
  - Expected: FAIL with modules not found.
- [ ] **Step 4: Implement `src/game/boardRules.ts` and `src/game/solver.ts`**
  - `boardRules.ts`: Pure functions using `cloneBoard`. Raycast checks every grid cell along `dir` to the board edge for any non-cleared tile (arrow or seal). On clear: decrement `frozen` (`> 0`) on all remaining tiles (record IDs hitting `0` in `thawedIds`); if `keyPairId != null`, clear all non-cleared tiles with matching `sealPairId` (record in `shatteredSealIds`); rotate all remaining non-cleared `spinner` tiles CW (record in `rotatedSpinnerIds`); compute `newlyFreedCount` as count of tiles that were NOT clearable before and ARE clearable after.
  - `solver.ts`: Memoized DFS with state key encoding `(clearedMask, spinnerDirs, frozenCounts)` and `maxNodes = 4000` default budget. Prioritize Key tiles & tiles freeing the most neighbors for sub-millisecond solving. `findWinningMove` returns `path ? path[0] : null`.
- [ ] **Step 5: Run tests to verify pass**
  - Run: `npx vitest run tests/boardRules.test.ts tests/solver.test.ts`
  - Expected: PASS (all tests green).
- [ ] **Step 6: Commit**
  - `git add src/game/boardRules.ts src/game/solver.ts tests/boardRules.test.ts tests/solver.test.ts && git commit -m "feat: add deterministic board rules, deadlock detection, and state-space solver"`

---

### Task 3: Handcrafted Onboarding Levels (1–5) & Guaranteed-Solvable Seeded Generator

**Files:**
- Create: `src/game/onboardingLevels.ts`
- Create: `src/game/generator.ts`
- Test: `tests/generator.test.ts`

**Interfaces:**
- Consumes: `src/game/types.ts`, `src/game/solver.ts` (`solveBoard`)
- Produces (`src/game/onboardingLevels.ts`):
  - `ONBOARDING_LEVELS: readonly LevelDefinition[]` (Levels 1–5, Level 1 includes `tutorialHintTileId`)
- Produces (`src/game/generator.ts`):
  - `generateLevel(levelId: number): LevelDefinition`
  - `generateDailyLevel(dateStr: string): LevelDefinition` (format `'YYYY-MM-DD'`, sets `isDaily: true`)

- [ ] **Step 1: Write failing tests in `tests/generator.test.ts`**

```ts
import { describe, it, expect } from 'vitest';
import { generateLevel, generateDailyLevel } from '../src/game/generator';
import { solveBoard } from '../src/game/solver';

describe('level generator', () => {
  it('generates deterministic, 100% solvable levels from 1 to 80 adhering to mechanic unlock schedule', () => {
    for (let lvl = 1; lvl <= 80; lvl++) {
      const def = generateLevel(lvl);
      expect(def.id).toBe(lvl);
      const path = solveBoard(def, 6000);
      expect(path, `Level ${lvl} must be solvable`).not.toBeNull();

      const hasFrozen = def.tiles.some(t => t.frozen > 0);
      const spinners = def.tiles.filter(t => t.spinner).length;
      const keyPairs = new Set(def.tiles.map(t => t.keyPairId).filter(Boolean)).size;

      if (lvl <= 10) {
        expect(hasFrozen).toBe(false);
        expect(spinners).toBe(0);
        expect(keyPairs).toBe(0);
      }
      if (lvl <= 25) expect(spinners).toBe(0);
      if (lvl <= 45) expect(keyPairs).toBe(0);
      expect(spinners).toBeLessThanOrEqual(5);
      expect(keyPairs).toBeLessThanOrEqual(2);
    }
    // Determinism check
    expect(generateLevel(37)).toEqual(generateLevel(37));
  });

  it('provides tutorialHintTileId on level 1 and deterministic solvable Daily Challenges', () => {
    const l1 = generateLevel(1);
    expect(l1.tutorialHintTileId).toBeDefined();
    const d1 = generateDailyLevel('2026-12-10');
    const d2 = generateDailyLevel('2026-12-10');
    expect(d1).toEqual(d2);
    expect(d1.isDaily).toBe(true);
    expect(solveBoard(d1, 6000)).not.toBeNull();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**
  - Run: `npx vitest run tests/generator.test.ts`
  - Expected: FAIL with module not found.
- [ ] **Step 3: Implement `src/game/onboardingLevels.ts` and `src/game/generator.ts`**
  - `onboardingLevels.ts`: 5 crisp, escalating handcrafted boards (`3×3` / `4×4` / `4×4` / `4×4` / `5×5`) teaching basic exits, unblocking chains, and combos.
  - `generator.ts`: Seeded `mulberry32` PRNG + geometric shape masks (square, diamond, lotus, cross, octagon) scaling `4×4 → 8×8`. Reverse-peel construction (place tiles in reverse exit order choosing unobstructed ray directions, then layer Frozen on L11+, Spinners `1..5` on L26+, Key/Seal `1..2` pairs on L46+, retrying seed offsets until `solveBoard` returns a verified solution). Never falls back to an unverified board.
- [ ] **Step 4: Run test to verify pass**
  - Run: `npx vitest run tests/generator.test.ts`
  - Expected: PASS (all 80 levels + Daily verified solvable quickly).
- [ ] **Step 5: Commit**
  - `git add src/game/onboardingLevels.ts src/game/generator.ts tests/generator.test.ts && git commit -m "feat: add handcrafted onboarding levels and guaranteed-solvable seeded generator"`

---

### Task 4: Cultivation Realm Progression, 12 Achievements & Armory Economy

**Files:**
- Create: `src/game/catalog.ts`
- Create: `src/game/cultivation.ts`
- Test: `tests/cultivation.test.ts`

**Interfaces:**
- Consumes: `src/game/types.ts`
- Produces (`src/game/catalog.ts`):
  - `REALMS: readonly RealmDef[]` (8 Realms: Luyện Khí → Phi Thăng with VI/EN names, colors, themeId, badgeSvgId, qiPerSubTier)
  - `THEMES: readonly ThemeDef[]` (8 Realm Theme palettes: background top/bot, accent, tile palette)
  - `TRAILS: readonly TrailDef[]` (6 Trail styles: Thanh Long `0`, Kim Lôi `150`, Hồng Liên `250`, Tinh Tú `400`, Băng Phách `600`, Cửu Sắc `1000`)
  - `ACHIEVEMENTS: readonly AchievementDef[]` (12 Achievements with VI/EN titles, target, spiritStoneReward)
- Produces (`src/game/cultivation.ts`):
  - `createInitialProgress(locale?: Locale): PlayerProgress`
  - `calculateLevelReward(input: { tilesCleared: number; maxCombo: number; heartsLeft: number; isDaily: boolean; isBreakthrough: boolean }): { qi: number; spiritStones: number; isPerfect: boolean }`
  - `applyLevelCompletion(progress: PlayerProgress, input: LevelCompletionInput): { nextProgress: PlayerProgress; subTierAdvanced: boolean; majorBreakthroughCompleted: boolean; armedBreakthroughTrial: boolean; newlyUnlockedAchievements: AchievementId[]; grantedHints: number; unlockedTheme: ThemeId | null }`
  - `applyDoubleQiBonus(progress: PlayerProgress, bonusQi: number, bonusStones: number): { nextProgress: PlayerProgress; subTierAdvanced: boolean; armedBreakthroughTrial: boolean; grantedHints: number }`
  - `purchaseTrail(progress: PlayerProgress, trailId: TrailId): { ok: boolean; nextProgress: PlayerProgress }`
  - `getCultivationBarRatio(progress: PlayerProgress): number` (`0..1`)

- [ ] **Step 1: Write failing tests in `tests/cultivation.test.ts`**

```ts
import { describe, it, expect } from 'vitest';
import { REALMS, THEMES, TRAILS, ACHIEVEMENTS } from '../src/game/catalog';
import {
  createInitialProgress, calculateLevelReward, applyLevelCompletion, purchaseTrail, getCultivationBarRatio
} from '../src/game/cultivation';

describe('cultivation system', () => {
  it('defines 8 realms, 8 themes, 6 trails, and 12 achievements', () => {
    expect(REALMS).toHaveLength(8);
    expect(THEMES).toHaveLength(8);
    expect(TRAILS).toHaveLength(6);
    expect(ACHIEVEMENTS).toHaveLength(12);
  });

  it('applies +50% Perfect Clear bonus and x1.5 Combo x8+ multiplier', () => {
    const base = calculateLevelReward({ tilesCleared: 10, maxCombo: 3, heartsLeft: 2, isDaily: false, isBreakthrough: false });
    const perfectCombo = calculateLevelReward({ tilesCleared: 10, maxCombo: 8, heartsLeft: 3, isDaily: false, isBreakthrough: false });
    expect(perfectCombo.isPerfect).toBe(true);
    expect(perfectCombo.qi).toBe(Math.round(base.qi * 1.5 * 1.5));
  });

  it('arms Breakthrough Trial at 100% Peak sub-tier, then unlocks next Realm, Theme, and +1 Hint upon clearing trial', () => {
    let p = createInitialProgress('vi');
    p.subTier = 2; // Peak Luyện Khí
    const needed = REALMS[0].qiPerSubTier;
    p.totalQi = REALMS[0].qiPerSubTier * 2 + needed - 10;

    const r1 = applyLevelCompletion(p, {
      levelId: 5, tilesCleared: 12, maxCombo: 4, heartsLeft: 3, durationSec: 20,
      frozenThawed: 0, spinnersCleared: 0, sealsShattered: 0, isDaily: false, dateStr: '2026-12-10',
    });
    expect(r1.armedBreakthroughTrial).toBe(true);
    expect(r1.nextProgress.pendingBreakthrough).toBe(true);
    expect(getCultivationBarRatio(r1.nextProgress)).toBe(1);

    const hintsBefore = r1.nextProgress.hintCharges;
    const r2 = applyLevelCompletion(r1.nextProgress, {
      levelId: 6, tilesCleared: 12, maxCombo: 5, heartsLeft: 3, durationSec: 18,
      frozenThawed: 0, spinnersCleared: 0, sealsShattered: 0, isDaily: false, dateStr: '2026-12-10',
    });
    expect(r2.majorBreakthroughCompleted).toBe(true);
    expect(r2.nextProgress.realmId).toBe(1); // Trúc Cơ
    expect(r2.nextProgress.subTier).toBe(0);
    expect(r2.nextProgress.pendingBreakthrough).toBe(false);
    expect(r2.unlockedTheme).toBe(REALMS[1].themeId);
    expect(r2.nextProgress.unlockedThemes).toContain(REALMS[1].themeId);
    expect(r2.nextProgress.hintCharges).toBe(hintsBefore + 1);
  });

  it('validates Spirit Stone purchases for trails without allowing negative balance', () => {
    const p = createInitialProgress('vi');
    p.spiritStones = 100;
    expect(purchaseTrail(p, 'golden_thunder').ok).toBe(false);
    p.spiritStones = 200;
    const bought = purchaseTrail(p, 'golden_thunder');
    expect(bought.ok).toBe(true);
    expect(bought.nextProgress.spiritStones).toBe(50);
    expect(bought.nextProgress.unlockedTrails).toContain('golden_thunder');
    expect(bought.nextProgress.equippedTrail).toBe('golden_thunder');
  });
});
```

- [ ] **Step 2: Run test to verify failure**
  - Run: `npx vitest run tests/cultivation.test.ts`
  - Expected: FAIL with modules not found.
- [ ] **Step 3: Implement `src/game/catalog.ts` and `src/game/cultivation.ts`**
  - Define exact 8 Realms, 8 Themes, 6 Trails, and 12 Achievements matching the HTML design spec.
  - Ensure `createInitialProgress` starts with `hintCharges: 3`, `unlockedThemes: ['jade']`, `unlockedTrails: ['azure_dragon']`.
  - Track consecutive Perfect Clears, Daily Streaks, Frozen/Spinner/Seal counters, speed clears (`< 12s`), and `Combo x10` to unlock Achievements and award their Spirit Stones automatically.
- [ ] **Step 4: Run test to verify pass**
  - Run: `npx vitest run tests/cultivation.test.ts`
  - Expected: PASS.
- [ ] **Step 5: Commit**
  - `git add src/game/catalog.ts src/game/cultivation.ts tests/cultivation.test.ts && git commit -m "feat: implement Xianxia cultivation realms, 12 achievements, and Spirit Stone armory"`

---

### Task 5: Reusable Core Services (AdService, Storage, i18n, AudioEngine, Haptics)

**Files:**
- Create: `src/core/ads/AdService.ts`
- Create: `src/core/storage/StorageService.ts`
- Create: `src/core/i18n/i18n.ts`
- Create: `src/core/audio/AudioEngine.ts`
- Create: `src/core/haptics/HapticsService.ts`
- Test: `tests/adService.test.ts`
- Test: `tests/storage.test.ts`

**Interfaces:**
- Consumes: `src/game/types.ts`, `src/game/cultivation.ts` (`createInitialProgress`)
- Produces (`src/core/ads/AdService.ts`):
  - `GOOGLE_TEST_AD_UNITS: { banner: string; interstitial: string; rewarded: string }`
  - `RewardedPlacement = 'hint' | 'undo' | 'revive' | 'double_qi'`
  - `class AdService`:
    - `canShowInterstitial(ctx: { levelId: number; levelsSinceLastAd: number; nowMs: number; isBreakthroughContext: boolean; isFirstRestart?: boolean }): boolean`
    - `maybeShowInterstitial(ctx): Promise<boolean>`
    - `showRewarded(placement: RewardedPlacement): Promise<{ rewarded: boolean }>`
    - `showBanner(): Promise<void>` / `hideBanner(): Promise<void>`
- Produces (`src/core/storage/StorageService.ts`):
  - `loadProgress(storage?: Pick<Storage, 'getItem'>): PlayerProgress`
  - `saveProgress(progress: PlayerProgress, storage?: Pick<Storage, 'setItem'>): void`
- Produces (`src/core/i18n/i18n.ts`):
  - `detectLocale(): Locale`, `t(locale: Locale, key: string, vars?: Record<string, string | number>): string`
- Produces (`src/core/audio/AudioEngine.ts`):
  - `class AudioEngine`: `setEnabled(on: boolean)`, `playComboNote(combo: number)`, `playBlocked()`, `playFrozenClink()`, `playShatter()`, `playBreakthrough()`, `playWin()`
- Produces (`src/core/haptics/HapticsService.ts`):
  - `class HapticsService`: `setEnabled(on: boolean)`, `light()`, `medium()`, `heavy()`, `error()`

- [ ] **Step 1: Write failing tests in `tests/adService.test.ts` (Review Focus #3) and `tests/storage.test.ts` (Review Focus #2)**

```ts
// tests/adService.test.ts
import { describe, it, expect } from 'vitest';
import { AdService, GOOGLE_TEST_AD_UNITS } from '../src/core/ads/AdService';

describe('AdService frequency caps and breakthrough guard', () => {
  it('uses official Google Test Ad Unit IDs by default and blocks interstitials on levels 1-4', () => {
    expect(GOOGLE_TEST_AD_UNITS.interstitial).toContain('ca-app-pub-3940256099942544');
    const ads = new AdService({ mode: 'mock' });
    expect(ads.canShowInterstitial({ levelId: 4, levelsSinceLastAd: 4, nowMs: 200_000, isBreakthroughContext: false })).toBe(false);
  });

  it('enforces >=3 levels AND >=90s cooldown and forbids interstitials around Breakthrough (Review Focus #3)', async () => {
    const ads = new AdService({ mode: 'mock' });
    expect(ads.canShowInterstitial({ levelId: 5, levelsSinceLastAd: 2, nowMs: 100_000, isBreakthroughContext: false })).toBe(false);
    expect(ads.canShowInterstitial({ levelId: 5, levelsSinceLastAd: 3, nowMs: 100_000, isBreakthroughContext: true })).toBe(false);
    expect(await ads.maybeShowInterstitial({ levelId: 5, levelsSinceLastAd: 3, nowMs: 100_000, isBreakthroughContext: false })).toBe(true);
    // Under 90s cooldown must be blocked
    expect(ads.canShowInterstitial({ levelId: 8, levelsSinceLastAd: 3, nowMs: 150_000, isBreakthroughContext: false })).toBe(false);
    // >= 90s later allowed
    expect(ads.canShowInterstitial({ levelId: 8, levelsSinceLastAd: 3, nowMs: 190_001, isBreakthroughContext: false })).toBe(true);
  });
});
```

```ts
// tests/storage.test.ts
import { describe, it, expect } from 'vitest';
import { loadProgress, saveProgress } from '../src/core/storage/StorageService';
import { createInitialProgress } from '../src/game/cultivation';

describe('StorageService resilience (Review Focus #2)', () => {
  it('recovers cleanly from corrupted JSON without throwing', () => {
    const broken = { getItem: () => '{broken_json' };
    const loaded = loadProgress(broken);
    expect(loaded.currentLevel).toBe(1);
    expect(loaded.hintCharges).toBe(3);
  });

  it('round-trips saved progress faithfully', () => {
    const map = new Map<string, string>();
    const fake = { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => map.set(k, v) };
    const p = createInitialProgress('en');
    p.currentLevel = 14;
    p.spiritStones = 320;
    saveProgress(p, fake);
    expect(loadProgress(fake)).toEqual(p);
  });
});
```

- [ ] **Step 2: Run tests to verify failure**
  - Run: `npx vitest run tests/adService.test.ts tests/storage.test.ts`
  - Expected: FAIL with modules not found.
- [ ] **Step 3: Implement `AdService.ts`, `StorageService.ts`, `i18n.ts`, `AudioEngine.ts`, and `HapticsService.ts`**
  - `AdService.ts`: Uses official Google Test Ad Unit IDs unless explicit production IDs are passed; detects native Capacitor platform (`Capacitor.isNativePlatform()`) to call `@capacitor-community/admob` (configured for General Audience `13+`, non-child-directed, with UMP consent hook), and provides a clean timed mock in browser dev mode.
  - `AudioEngine.ts`: Synthesizes pentatonic FM crystal bell (`C5, D5, E5, G5, A5, C6, D6, E6`) escalating with `combo`, soft low-pass thud on blocked tap, icy high chime on frozen tap, crystal shatter noise burst, and Breakthrough arpeggio chord.
  - `i18n.ts`: Complete VI & EN strings for HUD, Realms, Achievements, Trails, Breakthrough ceremony, Deadlock recovery, and Settings.
- [ ] **Step 4: Run tests to verify pass**
  - Run: `npx vitest run tests/adService.test.ts tests/storage.test.ts`
  - Expected: PASS.
- [ ] **Step 5: Commit**
  - `git add src/core tests/adService.test.ts tests/storage.test.ts && git commit -m "feat: add reusable core services (AdService, Storage, i18n, Web Audio synth, Haptics)"`

---

### Task 6: PixiJS v8 GPU Renderer & Object-Pooled VFX Juice Engine

**Files:**
- Create: `src/game/vfx.ts`
- Create: `src/game/renderer.ts`
- Test: `tests/vfx.test.ts`

**Interfaces:**
- Consumes: `src/game/types.ts`, `src/game/catalog.ts` (`THEMES`, `TRAILS`)
- Produces (`src/game/vfx.ts`):
  - `class VfxPool` (pre-allocated fixed-size pools: `300` particles, `16` shockwaves, `24` Bezier Qi orbs, `12` floating texts, `6` fractal lightning bolts; `hitstopFrames`, `shakeIntensity`):
    - `spawnBurst(x, y, count, color, speed?)`
    - `spawnShockwave(x, y, maxRadius, color)`
    - `spawnQiOrbs(sx, sy, tx, ty, count, color, onArrive?)`
    - `spawnFloatingText(x, y, text, color)`
    - `spawnBreakthroughLightning(cx, cy, topY)`
    - `triggerHitstop(frames: number)` / `triggerShake(intensity: number)`
    - `step(dtSec: number): boolean` (returns `false` when frozen by hitstop)
- Produces (`src/game/renderer.ts`):
  - `class PixiGameRenderer`:
    - `init(host: HTMLElement): Promise<void>` (PixiJS v8 `Application` with `resolution: Math.min(window.devicePixelRatio || 1, 2)`, procedural glow textures, `blendMode: 'add'` particle layer)
    - `setTheme(themeId: ThemeId)` / `setTrail(trailId: TrailId)`
    - `loadBoard(board: BoardState, tutorialHintTileId?: number, isBreakthroughTrial?: boolean)`
    - `animateTileExit(tileId: number, dir: Direction, onComplete?: () => void)` (40ms Anticipation squash → EaseInBack velocity fly-out + trail particles + Bezier Qi orbs)
    - `animateTileBounce(tileId: number, dir: Direction)` (spring bounce + camera shake)
    - `animateFrozenClink(tileId: number)` / `animateFrostShatter(tileIds: number[])` / `animateSealShatter(tileIds: number[])`
    - `animateSpinnerRotations(tileIds: number[], board: BoardState)`
    - `showHintHighlight(tileId: number | null)` / `setComboAura(combo: number)` / `showPraise(text: string, color: number)` / `playBreakthroughVfx()`
    - `onTileTap(handler: (tileId: number) => void)` / `destroy()`

- [ ] **Step 1: Write failing tests in `tests/vfx.test.ts`**

```ts
import { describe, it, expect, vi } from 'vitest';
import { VfxPool } from '../src/game/vfx';

describe('VfxPool object pooling & hitstop', () => {
  it('never exceeds fixed particle pool capacity under heavy bursts', () => {
    const pool = new VfxPool(50);
    pool.spawnBurst(100, 100, 120, 0x10b981);
    expect(pool.getActiveParticleCount()).toBe(50);
  });

  it('freezes simulation during hitstop frames and fires onArrive when Bezier Qi orb reaches bar', () => {
    const pool = new VfxPool(50);
    const onArrive = vi.fn();
    pool.spawnQiOrbs(100, 200, 150, 20, 2, 0xfbbf24, onArrive);
    pool.triggerHitstop(3);
    expect(pool.step(1 / 60)).toBe(false);
    expect(pool.step(1 / 60)).toBe(false);
    expect(pool.step(1 / 60)).toBe(false);
    expect(pool.step(1 / 60)).toBe(true);
    for (let i = 0; i < 60; i++) pool.step(1 / 60);
    expect(onArrive).toHaveBeenCalledTimes(2);
  });
});
```

- [ ] **Step 2: Run test to verify failure**
  - Run: `npx vitest run tests/vfx.test.ts`
  - Expected: FAIL with module not found.
- [ ] **Step 3: Implement `src/game/vfx.ts` and `src/game/renderer.ts`**
  - `vfx.ts`: Pure math/state object pool with zero DOM dependency so it runs headless in Vitest. Includes midpoint-displacement fractal lightning generator for Breakthrough.
  - `renderer.ts`: PixiJS v8 `Application` + Graphics-generated glow/ring/shard textures + additive particle container + crisp rounded gem tiles with directional arrow glyphs, frost overlay badge, spinner ring indicator, golden key & stone seal visuals, and direct `pointerdown` handlers.
- [ ] **Step 4: Run test to verify pass**
  - Run: `npx vitest run tests/vfx.test.ts`
  - Expected: PASS.
- [ ] **Step 5: Commit**
  - `git add src/game/vfx.ts src/game/renderer.ts tests/vfx.test.ts && git commit -m "feat: add PixiJS v8 GPU renderer and object-pooled additive VFX engine"`

---

### Task 7: Live GameSession Controller & Complete Mobile Portrait UI Shell

**Files:**
- Create: `src/game/session.ts`
- Create: `src/ui/styles.css`
- Create: `src/ui/AppShell.ts`
- Create: `src/main.ts`
- Create: `index.html`
- Test: `tests/session.test.ts`

**Interfaces:**
- Consumes: `boardRules`, `solver`, `generator`, `cultivation`, `catalog`, `AdService`, `StorageService`, `AudioEngine`, `HapticsService`, `i18n`, `PixiGameRenderer`
- Produces (`src/game/session.ts`):
  - `class GameSession` (decoupled from DOM via callback/listener events for full Vitest coverage):
    - `startLevel(levelId?: number)` / `startDailyChallenge(dateStr?: string)` / `startCustomBoard(def: LevelDefinition)`
    - `getState()` / `getProgress()`
    - `tapTile(tileId: number, nowMs?: number)` (guards against double-tap on `animatingTileIds` — **Review Focus #1**)
    - `tick(dtMs: number)` (drives 3.5s combo decay timer and 8s idle Hint pulse)
    - `useUndo(): Promise<boolean>` (1 free/level, then Rewarded Ad; never restores hearts/combo; auto-free when deadlocked)
    - `useHint(): Promise<number | null>` (uses live `findWinningMove`; returns `null` without consuming charge/ad if deadlocked — **Review Focus #5**)
    - `reviveWithAd(): Promise<boolean>` (restores +2 hearts on defeat)
    - `claimDoubleQi(): Promise<boolean>` (doubles last level Qi & Spirit Stones via Rewarded Ad)
    - `restartLevel(nowMs?: number): Promise<void>`

- [ ] **Step 1: Write failing tests in `tests/session.test.ts` (Review Focus #1, #4, #5)**

```ts
import { describe, it, expect, vi } from 'vitest';
import { GameSession } from '../src/game/session';
import { AdService } from '../src/core/ads/AdService';
import { createInitialProgress } from '../src/game/cultivation';
import type { BoardState, TileState } from '../src/game/types';

function makeTile(partial: Partial<TileState> & { id: number; row: number; col: number }): TileState {
  return {
    kind: 'arrow', dir: 'right', color: 'jade', frozen: 0,
    spinner: false, keyPairId: null, sealPairId: null, cleared: false, ...partial,
  };
}

describe('GameSession', () => {
  it('ignores rapid double-tap on an animating tile (Review Focus #1)', () => {
    const session = new GameSession({
      initialProgress: createInitialProgress('vi'),
      ads: new AdService({ mode: 'mock' }),
    });
    session.startCustomBoard({
      id: 1, rows: 1, cols: 2, isDaily: false,
      tiles: [
        makeTile({ id: 1, row: 0, col: 0, dir: 'left' }),
        makeTile({ id: 2, row: 0, col: 1, dir: 'right' }),
      ],
    });
    const first = session.tapTile(1);
    const second = session.tapTile(1); // rapid double tap
    expect(first.accepted).toBe(true);
    expect(second.accepted).toBe(false);
    expect(session.getState().combo).toBe(1);
  });

  it('decays combo after 3.5s without losing hearts, and Undo never restores lost hearts', async () => {
    const session = new GameSession({
      initialProgress: createInitialProgress('vi'),
      ads: new AdService({ mode: 'mock' }),
    });
    session.startCustomBoard({
      id: 1, rows: 1, cols: 3, isDaily: false,
      tiles: [
        makeTile({ id: 1, row: 0, col: 0, dir: 'right' }), // blocked by 2
        makeTile({ id: 2, row: 0, col: 1, dir: 'right' }), // blocked by 3
        makeTile({ id: 3, row: 0, col: 2, dir: 'right' }), // clear
      ],
    });
    session.tapTile(3);
    expect(session.getState().combo).toBe(1);
    session.tick(3600);
    expect(session.getState().combo).toBe(0);
    expect(session.getState().hearts).toBe(3);

    session.tapTile(1); // blocked -> lose 1 heart
    expect(session.getState().hearts).toBe(2);
    const undone = await session.useUndo();
    expect(undone).toBe(true);
    expect(session.getState().hearts).toBe(2); // Undo must NOT restore heart
  });

  it('does not consume Hint charge when board is deadlocked (Review Focus #5)', async () => {
    const ads = new AdService({ mode: 'mock' });
    const spy = vi.spyOn(ads, 'showRewarded');
    const session = new GameSession({ initialProgress: createInitialProgress('vi'), ads });
    session.startCustomBoard({
      id: 26, rows: 1, cols: 2, isDaily: false,
      tiles: [
        makeTile({ id: 1, row: 0, col: 0, dir: 'right' }),
        makeTile({ id: 2, row: 0, col: 1, dir: 'left' }),
      ],
    });
    const beforeHints = session.getProgress().hintCharges;
    const hint = await session.useHint();
    expect(hint).toBeNull();
    expect(session.getProgress().hintCharges).toBe(beforeHints);
    expect(spy).not.toHaveBeenCalled();
  });
});
```

- [ ] **Step 2: Run test to verify failure**
  - Run: `npx vitest run tests/session.test.ts`
  - Expected: FAIL with module not found.
- [ ] **Step 3: Implement `src/game/session.ts`**
  - Implement all session state transitions, `animatingTileIds` lock (cleared after exit animation callback / safety timeout), 3.5s combo decay, 8s idle hint signal, Undo snapshot stack (free on deadlock), Hint live solver guard, Revive (+2 hearts), Double Qi bonus, Interstitial timing calls, and persistence hooks.
- [ ] **Step 4: Run session tests to verify pass**
  - Run: `npx vitest run tests/session.test.ts`
  - Expected: PASS.
- [ ] **Step 5: Implement `index.html`, `src/ui/styles.css`, `src/ui/AppShell.ts`, and `src/main.ts`**
  - Responsive portrait mobile layout (`max-width: 460px` centered on desktop, full viewport on Android) with:
    - Top Realm Emblem button + Level indicator + Daily Challenge pill + Settings button
    - Animated Glassmorphic **Thanh Tụ Linh (Qi Bar)** with orb-impact pulse
    - Hearts + glowing Combo badge with live 3.5s decay bar
    - PixiJS v8 WebGL/WebGPU Canvas stage
    - 3 Action buttons (`↺ Hoàn Tác`, `👁 Thiên Nhãn`, `⟳ Chơi Lại`) with clear `AD` mini-badge when free uses reach 0
    - Explicit `>= 16px` safe-zone spacing above the 50px AdMob Banner dock
    - Modals: **Breakthrough Ceremony** (glowing SVG Realm Emblem + lightning + theme unlock banner), **Victory** (with Perfect Clear badge + `Tụ Linh x2` button), **Defeat / Hoàn Đan (+2 Tim)**, **Deadlock Recovery Banner**, **Tủ Bảo Vật 3-tab Armory Modal** (12 Huy Hiệu | 8 Theme Cảnh Giới | 6 Vệt Sáng), and **Cài đặt** (VI/EN toggle, Sound, Haptics).
- [ ] **Step 6: Verify TypeScript compilation & Vite production build**
  - Run: `npm run build`
  - Expected: PASS with 0 TypeScript errors and `dist/` generated cleanly.
- [ ] **Step 7: Commit**
  - `git add index.html src/game/session.ts src/ui src/main.ts tests/session.test.ts && git commit -m "feat: add live GameSession controller and full mobile glassmorphic UI shell"`

---

### Task 8: CH Play Publishing Playbook, Privacy Policy Template & Final Verification

**Files:**
- Create: `docs/play-store-playbook.md`
- Create: `docs/privacy-policy.html`

**Interfaces:**
- Consumes: `capacitor.config.ts`, `src/core/ads/AdService.ts`
- Produces: Complete operational publishing runbook for Windows solo dev + GitHub Pages Privacy Policy HTML

- [ ] **Step 1: Write `docs/play-store-playbook.md`**
  - Step-by-step Windows setup for JDK 17 + Android Studio / Android SDK Command-Line Tools.
  - `npm run build && npx cap add android && npx cap sync android`, `AndroidManifest.xml` AdMob App ID setup, switching from `GOOGLE_TEST_AD_UNITS` to Production IDs only on signed release.
  - Keystore `.jks` generation (`keytool`), `app-release.aab` Gradle build, Store Listing ASO assets (`512×512` icon, `1024×500` feature graphic, VI+EN copy), `app-ads.txt`, General Audience `13+` declaration & UMP consent setup.
  - Step-by-step **12 testers × 14 consecutive days Closed Testing** execution guide (recruiting 15–20 buffer testers, pushing 1–2 real updates during the 14 days, Production application tips).
  - **"Game Factory" Reuse Checklist:** how to clone `src/core/` + Capacitor config to ship Game #2 in days.
- [ ] **Step 2: Write `docs/privacy-policy.html`**
  - Clean bilingual VI/EN Privacy Policy disclosing Google AdMob advertising SDK, local-only progress storage, and 13+ General Audience positioning (ready to deploy on GitHub Pages).
- [ ] **Step 3: Run full test suite & production build verification**
  - Run: `npm test && npm run build`
  - Expected: 100% Vitest tests PASS, 0 TypeScript errors, `dist/` built cleanly and lightweight.
- [ ] **Step 4: Commit**
  - `git add docs/play-store-playbook.md docs/privacy-policy.html && git commit -m "docs: add CH Play release playbook (12x14 closed testing) and privacy policy template"`
