# Linh Tiễn Đột Phá (Spirit Arrow: Ascension) — 3D Studio Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build **Linh Tiễn Đột Phá (*Spirit Arrow: Ascension*)** using a full 3D indie game-factory pipeline: **Blender (`bpy`) procedural `.glb` assets** + **Three.js stylized 3D isometric 60 FPS WebGL runtime** + **Remotion automated marketing trailer & Google Play store asset studio**, complete with Xianxia Cultivation progression, badges, pentatonic Web Audio synth, AdMob safeguards, and CH Play 12×14 playbook.

**Architecture:** Strict separation across 4 clean layers: (1) `src/core/` reusable mobile services (AdMob + caps, Web Audio pentatonic synth, Haptics, Storage, VI/EN i18n); (2) `src/game/` pure deterministic game logic (`types`, `boardRules`, `solver`, `generator`, `cultivation`, `session`) 100% unit-tested in Vitest; (3) `src/game/vfx.ts` + `src/game/renderer3d.ts` running **Three.js 3D Isometric WebGL** (`GLTFLoader` loading Blender `.glb` meshes from `public/models/` with matching PBR procedural 3D mesh fallbacks so the game runs immediately even before Blender runs) + object-pooled 3D additive particles, shattering fragments, and volumetric Breakthrough light pillar; (4) `tools/blender/generate_assets.py` (headless Blender `.glb` builder) and `studio/` (**Remotion** React video & store-asset generator isolated from the Android `.aab` bundle).

**Tech Stack:** TypeScript 5, Vite 6, **Three.js** (`three`, `@types/three`), Vitest, Capacitor 6 (`@capacitor/core`, `@capacitor/haptics`, `@capacitor-community/admob`), **Blender Python (`bpy`)**, **Remotion** (`remotion`, `@remotion/cli`, `react`, `react-dom` isolated in `studio/`), Web Audio API.

**Spec:**
- Visual game design: `docs/game-designs/2026-12-10-linh-tien-dot-pha-design.html`
- VFX juice techniques: `docs/game-designs/2026-12-10-vfx-tech-research.html`
- 3D Blender + Three.js + Remotion architecture: `docs/game-designs/2026-12-10-blender-threejs-remotion-architecture.html`
- Studio Art Bible (LOCKED visual truth): `docs/game-designs/2026-12-10-studio-art-bible.html` + concept art plates in `docs/game-designs/art/`

## Global Constraints

- **Studio Art Direction (Anti-AI-Slop — Celadon Porcelain & Imperial Jade):** Warm sunlit misty sanctuary palette (`#EDF2EF` Sương Ngọc mist, `#4B947C` Men Thanh Ngọc jade, `#C59B52` Đồng Vàng Cổ brushed gold, `#5C93B8` Thiên Thanh & ice crystal, `#2F3437` basalt & pine ink `#162623`). Display typography `Cormorant Garamond` + body `Be Vietnam Pro` (with safe fallback). **ZERO raw Unicode emojis** anywhere in the game UI or HUD — use crisp bespoke inline SVG icons & sculpted 3D meshes only. **ZERO dark-navy neon dashboard cards.** Follow `threejs-aaa-graphics-builder`: authored beveled forms first → PBR materials (`roughness 0.22–0.35`, brushed gold `metalness 0.85`) → `RoomEnvironment` IBL + warm directional morning sunlight → additive VFX ribbons last.
- **Retention & Gamification Pillars (Duolingo & Candy Crush inspired, 100% copyright-safe original Xianxia):** Winding S-curve **Tiên Đồ (Ascension Path)** home screen with milestone **Rương Cơ Duyên** every 5 levels, daily **Chuỗi Tu Luyện (Streak)** + **Phù Hộ Mệnh (Streak Freeze)** purchasable with Spirit Stones or Rewarded Ad, original companion mascot **Tiểu Ngọc Long** (reacting to Idle / Combo / Near-Miss 1 Đan Hỏa / Breakthrough), and 4-tier praise ladder (*Tinh Tế → Mỹ Diệu → Kinh Diễm → VÔ SONG!* / *Crisp → Radiant → Sublime → ASCENDANT!*).

- **100% original procedural 3D/audio assets:** Zero copyrighted third-party models/textures/audio; Android `.aab` remains lightweight (`< 15 MB` target) because Remotion lives strictly in `studio/` (never bundled into `dist/`).
- **Zero-blocker 3D asset loading:** `ThreeGameRenderer` loads Blender `.glb` models from `public/models/` when present and seamlessly falls back to matching beveled Three.js PBR procedural geometries when absent — game runs cleanly out-of-the-box without requiring Blender to be pre-installed.
- **Guaranteed solvability:** Every generated level (Levels 6–200+ and Daily Challenge) MUST pass `solveBoard` verification before returning.
- **Canonical mechanic unlock schedule (by Level ID):** Levels 1–10 basic arrows (`4×4 → 5×5`, Levels 1–5 handcrafted onboarding); Levels 11–25 Frozen tiles (counter 1–2, tapping frozen tile NEVER costs a heart); Levels 26–45 Spinner tiles (3–5 max/level, rotate 90° CW after each valid clear); Levels 46–70 Key & Seal (1–2 color pairs max/level, Seal is non-arrow stone blocker destroyed when matching Key exits); Levels 71–200+ combined up to `8×8`.
- **Cultivation progression (Qi/XP-driven):** 8 Major Realms × 3 Sub-tiers = 24 ranks (`Luyện Khí → Phi Thăng`, then infinite `Thiên Tôn I, II...`). Reaching 100% on `Hậu Kỳ` arms `pendingBreakthrough = true` so clearing the next Breakthrough Trial advances Major Realm, unlocks its Realm Theme + 3D Emblem, and grants `+1` free Hint.
- **Combo & Booster rules:** 3.5-second timed Combo flow window (expiration resets combo to `0`, NEVER costs a heart); `Combo x8+` grants `1.5×` Qi; Perfect Clear (3/3 hearts) grants `+50%` Qi; Undo (`Hoàn Tác`) gets 1 free use/level and reverts 1 valid move ONLY (never restores hearts/combo); Hint (`Thiên Nhãn`) starts at 3 free charges (+1 per rank/Daily) and solves from the *live* board state.
- **AdMob & Google Play compliance:** General Audience `13+` (non-child-directed); Google Test Ad Unit IDs in dev builds; Interstitial disabled on Levels 1–4, capped to `<= 1 per 3 completed levels` AND `>= 90_000 ms` apart on Level 5+, and STRICTLY forbidden before/during a Breakthrough celebration; Adaptive Banner separated by `>= 16px` safe-zone margin from interactive controls.
- **Android 60 FPS Three.js rules:** `renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))`, `ACESFilmicToneMapping`, fixed-size object pools for 3D particles/fragments/orbs (`300` max particles, zero per-frame geometry allocations), direct pointer raycasting.
- **Bilingual UI:** Vietnamese (`vi`) and English (`en`) with auto-detect and settings toggle.

## Review Focus

1. **Rapid double-tap on an animating 3D tile** — tapping a tile already launching must be a no-op (no duplicate Qi, combo inflation, or state desync). *(Pinned in Task 8)*
2. **Corrupted or outdated `localStorage` JSON** — boot must recover cleanly to valid defaults without throwing. *(Pinned in Task 5)*
3. **Interstitial timing around Breakthrough & rapid restarts** — restarting twice under 90s or winning a Breakthrough level must NEVER fire an interstitial. *(Pinned in Task 5)*
4. **Mid-game Spinner deadlock (`0` valid moves, `hearts > 0`)** — engine detects deadlock after every move and offers a free 1-step Undo recovery. *(Pinned in Task 2 & Task 8)*
5. **Hint (`Thiên Nhãn`) after Spinner rotations** — solver computes from live board state and returns `null` without consuming a charge/ad if deadlocked. *(Pinned in Task 2 & Task 8)*

---

## File Structure

```text
index.html
package.json
tsconfig.json
vite.config.ts
capacitor.config.ts
tools/
└── blender/
    ├── generate_assets.py           # Headless Blender (bpy) script exporting PBR .glb tiles, ice, key, seal, emblem
    └── README.md                    # 1-line winget install + headless export command
studio/                              # Isolated Remotion project (never bundled into Android .aab)
├── package.json
├── tsconfig.json
├── remotion.config.ts
└── src/
    ├── index.ts
    ├── Root.tsx                     # Registers 4 compositions: Trailer9x16, Promo16x9, AppIcon512, FeatureGraphic1024
    ├── Trailer9x16.tsx              # 1080x1920 vertical TikTok/Shorts/Reels gameplay + Breakthrough trailer
    ├── Promo16x9.tsx                # 1920x1080 Google Play Promo video
    └── StoreGraphics.tsx            # Programmatic 512x512 App Icon & 1024x500 Feature Graphic stills
docs/
├── play-store-playbook.md           # Android SDK, .aab, Blender export, Remotion render & 12x14 Closed Testing guide
└── privacy-policy.html              # Bilingual GitHub Pages Privacy Policy template
src/
├── main.ts
├── core/
│   ├── ads/AdService.ts
│   ├── audio/AudioEngine.ts
│   ├── haptics/HapticsService.ts
│   ├── i18n/i18n.ts
│   └── storage/StorageService.ts
├── game/
│   ├── types.ts
│   ├── boardRules.ts
│   ├── solver.ts
│   ├── onboardingLevels.ts
│   ├── generator.ts
│   ├── catalog.ts
│   ├── cultivation.ts
│   ├── vfx.ts                       # 3D object-pooled particle, gravity-shard, shockwave, Bezier orb, lightning math
│   ├── assetLoader.ts               # Three.js GLTFLoader + seamless beveled PBR procedural 3D fallback
│   ├── renderer3d.ts                # Three.js stylized 3D isometric board, lighting, raycast, animations & VFX
│   └── session.ts
└── ui/
    ├── styles.css
    └── AppShell.ts
tests/
├── types.smoke.test.ts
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

### Task 1: Project Scaffold (Three.js + Vite + Vitest + Capacitor) & Canonical Types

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
  - `Direction = 'up' | 'down' | 'left' | 'right'`, `DIRECTIONS`, `rotateDirectionCW(dir: Direction): Direction`
  - `TileColor = 'jade' | 'azure' | 'gold' | 'violet'`, `TileKind = 'arrow' | 'seal'`
  - `TileState`, `BoardState`, `LevelDefinition`, `cloneBoard(board: BoardState): BoardState`
  - `RealmId` (`0..7`), `SubTier = 0 | 1 | 2`, `ThemeId` (8 realm themes), `TrailId` (6 trails), `AchievementId` (12 achievements), `Locale = 'vi' | 'en'`, `MascotMood = 'idle' | 'happy' | 'ecstatic' | 'worried'`
  - `PlayerStats`, `PlayerProgress` (including `streakFreezes: number`, `claimedChestLevels: number[]`)

- [ ] **Step 1: Initialize project manifests (`package.json`, `tsconfig.json`, `vite.config.ts`, `capacitor.config.ts`)**
  - Dependencies: `three`, `@capacitor/core`, `@capacitor/haptics`, `@capacitor-community/admob`.
  - DevDependencies: `@types/three`, `vite`, `typescript`, `vitest`.
  - Scripts: `"dev": "vite"`, `"build": "tsc --noEmit && vite build"`, `"test": "vitest run"`.
  - `capacitor.config.ts`: `appId: 'com.linhtiendotpha.game'`, `appName: 'Linh Tiễn Đột Phá'`, `webDir: 'dist'`.
  - Run `npm install`.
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

- [ ] **Step 3: Run test to verify failure**
  - Run: `npx vitest run tests/types.smoke.test.ts`
  - Expected: FAIL (`../src/game/types` not found).
- [ ] **Step 4: Implement `src/game/types.ts`**
  - Export all canonical interfaces, `DIRECTIONS`, `rotateDirectionCW`, and `cloneBoard`.
- [ ] **Step 5: Run test and typecheck**
  - Run: `npx vitest run tests/types.smoke.test.ts` and `npx tsc --noEmit`
  - Expected: PASS (1 passed, 0 TS errors).
- [ ] **Step 6: Commit**
  - `git add package.json package-lock.json tsconfig.json vite.config.ts capacitor.config.ts src/game/types.ts tests/types.smoke.test.ts && git commit -m "chore: scaffold Three.js Vite Capacitor project and canonical game types"`

---

### Task 2: Deterministic Board Rules, Deadlock Detection & State-Space Solver

**Files:**
- Create: `src/game/boardRules.ts`
- Create: `src/game/solver.ts`
- Test: `tests/boardRules.test.ts`
- Test: `tests/solver.test.ts`

**Interfaces:**
- Consumes: `src/game/types.ts` (`BoardState`, `TileState`, `Direction`, `rotateDirectionCW`, `cloneBoard`)
- Produces (`src/game/boardRules.ts`): `isTileClearable`, `getValidMoveIds`, `isBoardWon`, `isDeadlocked`, `MoveOutcome`, `applyTileTap`
- Produces (`src/game/solver.ts`): `solveBoard(board: BoardState, maxNodes?: number): number[] | null`, `findWinningMove(board: BoardState, maxNodes?: number): number | null`

- [ ] **Step 1: Write failing tests in `tests/boardRules.test.ts` and `tests/solver.test.ts`**
  - Cover: unobstructed exit + `newlyFreedCount`, `frozen_tap` (no mutation/no heart loss) + global thaw countdown, `seal_tap` + Key→Seal multi-seal shatter + win condition, Spinner 90° CW rotation + mid-game `isDeadlocked` (**Review Focus #4**), `solveBoard` on combined special board, and `findWinningMove` returning `null` on deadlocked live state (**Review Focus #5**).
- [ ] **Step 2: Run tests to verify failure**
  - Run: `npx vitest run tests/boardRules.test.ts tests/solver.test.ts`
  - Expected: FAIL with modules not found.
- [ ] **Step 3: Implement `src/game/boardRules.ts` and `src/game/solver.ts`**
  - Pure immutable functions in `boardRules.ts`; memoized state-space DFS in `solver.ts` (`maxNodes = 4000`, prioritizing Key tiles and high-unblock moves).
- [ ] **Step 4: Run tests to verify pass**
  - Run: `npx vitest run tests/boardRules.test.ts tests/solver.test.ts`
  - Expected: PASS.
- [ ] **Step 5: Commit**
  - `git add src/game/boardRules.ts src/game/solver.ts tests/boardRules.test.ts tests/solver.test.ts && git commit -m "feat: add deterministic board rules, deadlock detection, and state-space solver"`

---

### Task 3: Handcrafted Onboarding Levels (1–5) & Guaranteed-Solvable Seeded Generator

**Files:**
- Create: `src/game/onboardingLevels.ts`
- Create: `src/game/generator.ts`
- Test: `tests/generator.test.ts`

**Interfaces:**
- Consumes: `src/game/types.ts`, `src/game/solver.ts` (`solveBoard`)
- Produces: `ONBOARDING_LEVELS`, `generateLevel(levelId: number): LevelDefinition`, `generateDailyLevel(dateStr: string): LevelDefinition`

- [ ] **Step 1: Write failing tests in `tests/generator.test.ts`**
  - Verify Levels 1–80 + Daily Challenge (`'2026-12-10'`) are deterministic, 100% solvable via `solveBoard`, obey canonical mechanic schedule (L1–10 basic, L11–25 Frozen, L26–45 Spinner `<= 5`, L46–70 Key/Seal `<= 2` pairs), and Level 1 defines `tutorialHintTileId`.
- [ ] **Step 2: Run test to verify failure**
  - Run: `npx vitest run tests/generator.test.ts`
  - Expected: FAIL.
- [ ] **Step 3: Implement `src/game/onboardingLevels.ts` and `src/game/generator.ts`**
  - 5 handcrafted onboarding levels + `mulberry32` seeded reverse-peel generator verified by `solveBoard`.
- [ ] **Step 4: Run test to verify pass**
  - Run: `npx vitest run tests/generator.test.ts`
  - Expected: PASS.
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
- Produces (`src/game/catalog.ts`): `REALMS` (8), `THEMES` (8, with CSS + Three.js hex colors), `TRAILS` (6, costs `0/150/250/400/600/1000`), `ACHIEVEMENTS` (12)
- Produces (`src/game/cultivation.ts`): `createInitialProgress`, `calculateLevelReward`, `applyLevelCompletion`, `applyDoubleQiBonus`, `purchaseTrail`, `purchaseStreakFreeze`, `claimMilestoneChest`, `getCultivationBarRatio`

- [ ] **Step 1: Write failing tests in `tests/cultivation.test.ts`**
  - Assert catalog counts (8/8/6/12), Perfect Clear `+50%` & Combo x8+ `1.5×` Qi, Peak sub-tier 100% arming `pendingBreakthrough`, clearing Breakthrough Trial advancing Realm + unlocking Theme + `+1` Hint, Spirit Stone purchase validation, and achievement unlock rewards.
- [ ] **Step 2: Run test to verify failure**
  - Run: `npx vitest run tests/cultivation.test.ts`
  - Expected: FAIL.
- [ ] **Step 3: Implement `src/game/catalog.ts` and `src/game/cultivation.ts`**
- [ ] **Step 4: Run test to verify pass**
  - Run: `npx vitest run tests/cultivation.test.ts`
  - Expected: PASS.
- [ ] **Step 5: Commit**
  - `git add src/game/catalog.ts src/game/cultivation.ts tests/cultivation.test.ts && git commit -m "feat: implement Xianxia cultivation realms, 12 achievements, and Spirit Stone armory"`

---

### Task 5: Reusable Core Services (AdService, Storage, i18n, Web Audio Synth, Haptics)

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
- Produces: `AdService`, `GOOGLE_TEST_AD_UNITS`, `RewardedPlacement`, `loadProgress`, `saveProgress`, `detectLocale`, `t`, `AudioEngine`, `HapticsService`

- [ ] **Step 1: Write failing tests in `tests/adService.test.ts` (Review Focus #3) and `tests/storage.test.ts` (Review Focus #2)**
  - Assert Google Test Ad Unit IDs default, Levels 1–4 0% interstitial, Level 5+ `>= 3` levels AND `>= 90_000ms` cooldown, Breakthrough ban, and corrupted JSON fallback in `StorageService`.
- [ ] **Step 2: Run tests to verify failure**
  - Run: `npx vitest run tests/adService.test.ts tests/storage.test.ts`
  - Expected: FAIL.
- [ ] **Step 3: Implement all 5 `src/core/` services**
  - `AudioEngine`: Pentatonic `C5–E6` FM crystal bell + blocked thud + frost clink + shatter + Breakthrough arpeggio.
  - `AdService`: Capacitor AdMob bridge (13+ General Audience, UMP hook) + Web mock.
- [ ] **Step 4: Run tests to verify pass**
  - Run: `npx vitest run tests/adService.test.ts tests/storage.test.ts`
  - Expected: PASS.
- [ ] **Step 5: Commit**
  - `git add src/core tests/adService.test.ts tests/storage.test.ts && git commit -m "feat: add reusable core services (AdService, Storage, i18n, Web Audio, Haptics)"`

---

### Task 6: Three.js 3D Isometric Engine, Blender `.glb` Loader & Pooled 3D VFX

**Files:**
- Create: `src/game/vfx.ts`
- Create: `src/game/assetLoader.ts`
- Create: `src/game/renderer3d.ts`
- Test: `tests/vfx.test.ts`

**Interfaces:**
- Consumes: `src/game/types.ts`, `src/game/catalog.ts` (`THEMES`, `TRAILS`), `three` (`WebGLRenderer`, `GLTFLoader`)
- Produces (`src/game/vfx.ts`):
  - `class VfxPool3D` (fixed-size 3D pools: `300` particles/gravity-shards, `16` shockwave rings, `24` 3D Bezier Qi orbs, `6` vertical breakthrough lightning bolts; `hitstopFrames`, `shakeIntensity`): `spawnBurst3D`, `spawnShards3D`, `spawnShockwave3D`, `spawnQiOrbs3D`, `spawnBreakthroughPillar`, `triggerHitstop`, `triggerShake`, `step(dtSec): boolean`, `getActiveParticleCount()`
- Produces (`src/game/assetLoader.ts`):
  - `interface LoadedAssets3D { tileBase: THREE.BufferGeometry; arrowGlyph: THREE.BufferGeometry; iceShell: THREE.BufferGeometry; spinnerRing: THREE.BufferGeometry; keyGlyph: THREE.BufferGeometry; sealBlock: THREE.BufferGeometry; realmEmblem: THREE.BufferGeometry; source: 'glb' | 'procedural' }`
  - `loadGameModels(baseUrl?: string): Promise<LoadedAssets3D>` (tries loading Blender `.glb` files from `${baseUrl}models/linh-tien-pack.glb` via `GLTFLoader`, falls back cleanly to beveled `ExtrudeGeometry` PBR meshes if missing)
- Produces (`src/game/renderer3d.ts`):
  - `class ThreeGameRenderer`: `init(host: HTMLElement): Promise<void>`, `setTheme(themeId)`, `setTrail(trailId)`, `loadBoard(board, tutorialHintTileId?, isBreakthroughTrial?)`, `animateTileExit(tileId, dir, onComplete?)`, `animateTileBounce(tileId, dir)`, `animateFrozenClink(tileId)`, `animateFrostShatter(tileIds)`, `animateSealShatter(tileIds)`, `animateSpinnerRotations(tileIds, board)`, `showHintHighlight(tileId | null)`, `setComboAura(combo)`, `playBreakthroughVfx()`, `onTileTap(handler)`, `destroy()`

- [ ] **Step 1: Write failing tests in `tests/vfx.test.ts`**
  - Verify 3D particle pool hard cap (`<= maxParticles`), 3D gravity shards falling along `-Y` / `vy`, hitstop freeze countdown (`step` returns `false` during hitstop), and 3D Bezier Qi orb arrival callback firing cleanly.
- [ ] **Step 2: Run test to verify failure**
  - Run: `npx vitest run tests/vfx.test.ts`
  - Expected: FAIL.
- [ ] **Step 3: Implement `src/game/vfx.ts`, `src/game/assetLoader.ts`, and `src/game/renderer3d.ts`**
  - `renderer3d.ts`: Stylized 3D isometric 38° camera over a sunlit misty Celadon sanctuary sky (`#EDF2EF` → warm ivory mist), carved octagonal limestone & celadon floating pedestal altar with recessed antique-gold trim, `RoomEnvironment` IBL + warm directional sunlight + soft drop shadows, glossy celadon/amber/sky/plum beveled stoneware tiles with raised brushed-gold chevron arrows (`metalness 0.85`), translucent faceted ice crystal shell, rotating antique-bronze compass disk, dark basalt seal monolith bound with glowing golden filaments, `renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))`, `ACESFilmicToneMapping`, pooled 3D additive sparks/trails/gravity-shards, 40ms Anticipation squash → 3D velocity tilt fly-out with golden silk ribbon trail, damped spring bounce + micro-shake, 3D Breakthrough Light Pillar + rotating Realm Emblem, and direct canvas `pointerdown` raycasting.
- [ ] **Step 4: Run test & typecheck**
  - Run: `npx vitest run tests/vfx.test.ts` and `npx tsc --noEmit`
  - Expected: PASS (0 TS errors).
- [ ] **Step 5: Commit**
  - `git add src/game/vfx.ts src/game/assetLoader.ts src/game/renderer3d.ts tests/vfx.test.ts && git commit -m "feat: implement Three.js 3D isometric renderer, GLB asset loader, and pooled 3D VFX"`

---

### Task 7: Headless Blender Python (`bpy`) 3D Asset Generator Pipeline

**Files:**
- Create: `tools/blender/generate_assets.py`
- Create: `tools/blender/README.md`
- Test: `tests/blenderScript.smoke.test.ts`

**Interfaces:**
- Consumes: exact mesh names expected by `src/game/assetLoader.ts` (`TileBase`, `ArrowGlyph`, `IceShell`, `SpinnerRing`, `KeyGlyph`, `SealBlock`, `RealmEmblem`)
- Produces: `public/models/linh-tien-pack.glb` when executed via `blender --background --python tools/blender/generate_assets.py -- --out public/models/linh-tien-pack.glb`

- [ ] **Step 1: Write failing smoke test in `tests/blenderScript.smoke.test.ts`**
  - Verify `tools/blender/generate_assets.py` exists, compiles cleanly with `python -m py_compile tools/blender/generate_assets.py`, and exports every canonical mesh name required by `assetLoader.ts` (`TileBase`, `ArrowGlyph`, `IceShell`, `SpinnerRing`, `KeyGlyph`, `SealBlock`, `RealmEmblem`).
- [ ] **Step 2: Run test to verify failure**
  - Run: `npx vitest run tests/blenderScript.smoke.test.ts`
  - Expected: FAIL (file not found).
- [ ] **Step 3: Implement `tools/blender/generate_assets.py` and `tools/blender/README.md`**
  - Clean headless `bpy` script building beveled jade tile base, crisp extruded 3D arrow emblem, faceted crystal ice shell, notched bronze spinner ring, 3D golden key, chiseled stone seal monolith, and hexagonal Lotus Realm Emblem with PBR Principled BSDF materials, exporting a single optimized GLB (`export_draco_mesh_compression_enable=False` for universal zero-decoder Three.js loading).
  - `README.md`: exact Windows install (`winget install BlenderFoundation.Blender`) + one-line export command.
- [ ] **Step 4: Run test to verify pass**
  - Run: `npx vitest run tests/blenderScript.smoke.test.ts`
  - Expected: PASS (Python syntax verified via `py_compile` + mesh contract verified).
- [ ] **Step 5: Commit**
  - `git add tools/blender tests/blenderScript.smoke.test.ts && git commit -m "feat: add headless Blender bpy procedural 3D asset generator for GLB pipeline"`

---

### Task 8: Live GameSession Controller & Complete Mobile Glassmorphic UI Shell

**Files:**
- Create: `src/game/session.ts`
- Create: `src/ui/styles.css`
- Create: `src/ui/AppShell.ts`
- Create: `src/main.ts`
- Create: `index.html`
- Test: `tests/session.test.ts`

**Interfaces:**
- Consumes: `boardRules`, `solver`, `generator`, `cultivation`, `catalog`, `AdService`, `StorageService`, `AudioEngine`, `HapticsService`, `i18n`, `ThreeGameRenderer`
- Produces (`src/game/session.ts`): `class GameSession` (`startLevel`, `startDailyChallenge`, `startCustomBoard`, `getState`, `getProgress`, `tapTile`, `tick`, `useUndo`, `useHint`, `reviveWithAd`, `claimDoubleQi`, `restartLevel`, `equipTheme`, `buyOrEquipTrail`, `toggleLocale`, `toggleSound`, `toggleHaptics`)

- [ ] **Step 1: Write failing tests in `tests/session.test.ts` (Review Focus #1, #4, #5)**
  - Cover: rapid double-tap on animating tile ignored, 3.5s combo decay without heart loss, Undo reverts board without restoring hearts, Deadlock auto-offers free Undo, deadlocked Hint returns `null` without consuming charge/ad, Revive restores +2 hearts.
- [ ] **Step 2: Run test to verify failure**
  - Run: `npx vitest run tests/session.test.ts`
  - Expected: FAIL.
- [ ] **Step 3: Implement `src/game/session.ts`, `index.html`, `src/ui/styles.css`, `src/ui/AppShell.ts`, and `src/main.ts`**
  - Refined porcelain-and-gold portrait UI layered over the sunlit Three.js 3D viewport (ZERO Unicode emojis — crisp custom inline SVG icons for Đan Hỏa flames, Streak, Jade Gems, Undo/Hint/Restart ceramic seals, and custom animated SVG Tiểu Ngọc Long mascot with 4 emotional states):
    - **Màn hình Tiên Đồ (Ascension Path Home Screen):** S-curve scrollable stepping-stone path climbing 8 Realms, milestone **Rương Cơ Duyên** chests every 5 levels, **Chuỗi Tu Luyện** streak + **Phù Hộ Mệnh (Streak Freeze)** pill, **Tiểu Ngọc Long** perched beside the current glowing node, and chunky warm-gold Play button.
    - **Màn hình Trận Pháp (In-Game):** Carved jade medallion header, liquid-gold **Thanh Tụ Linh**, 3 warm lantern **Đan Hỏa** icons, subtle **Tiểu Ngọc Long** companion reacting live to Combo & Near-Miss (1 Đan Hỏa), 4-tier praise ladder (*Tinh Tế / Mỹ Diệu / Kinh Diễm / VÔ SONG!*), 3 sculpted circular ceramic-and-gold Pháp Bảo buttons with `AD` tags when free uses reach 0, explicit `>= 16px` safe-zone margin above 50px AdMob Banner dock, Breakthrough Ceremony modal, Victory (`Tụ Linh x2`) & Defeat (`Hoàn Đan +2 Đan Hỏa`) modals, Deadlock recovery banner, **Tủ Bảo Vật 3-tab Armory Modal**, Daily Challenge, and Settings (VI/EN, Sound, Haptics).
- [ ] **Step 4: Run tests and production build**
  - Run: `npx vitest run tests/session.test.ts` and `npm run build`
  - Expected: PASS (0 TS errors, `dist/` built cleanly).
- [ ] **Step 5: Commit**
  - `git add index.html src/game/session.ts src/ui src/main.ts tests/session.test.ts && git commit -m "feat: add GameSession controller and complete 3D mobile glassmorphic UI"`

---

### Task 9: Remotion Marketing & CH Play Store Assets Studio + Release Playbook

**Files:**
- Create: `studio/package.json`
- Create: `studio/tsconfig.json`
- Create: `studio/remotion.config.ts`
- Create: `studio/src/index.ts`
- Create: `studio/src/Root.tsx`
- Create: `studio/src/Trailer9x16.tsx`
- Create: `studio/src/Promo16x9.tsx`
- Create: `studio/src/StoreGraphics.tsx`
- Create: `docs/play-store-playbook.md`
- Create: `docs/privacy-policy.html`

**Interfaces:**
- Consumes: Game branding, 8 Cultivation Realms colors/names, and `capacitor.config.ts`
- Produces:
  - Isolated Remotion workspace in `studio/` with 4 renderable compositions (`Trailer9x16` 1080×1920 @ 30fps, `Promo16x9` 1920×1080 @ 30fps, `AppIcon512` 512×512 still, `FeatureGraphic1024` 1024×500 still) verified with TypeScript compilation (`tsc --noEmit`).
  - Complete Windows CH Play Playbook (`docs/play-store-playbook.md`: Blender `.glb` export, Remotion video/icon rendering with FFmpeg, JDK 17 + Android SDK + Capacitor `.aab`, AdMob Test→Production, 12-tester × 14-day Closed Testing, Game #2 reuse checklist) + `docs/privacy-policy.html`.

- [ ] **Step 1: Scaffold isolated `studio/` Remotion project and install its dependencies (`npm --prefix studio install`)**
  - Verify `studio/` is completely outside root Vite `dist/` bundle so Android APK size is untouched.
- [ ] **Step 2: Implement `Root.tsx`, `Trailer9x16.tsx`, `Promo16x9.tsx`, and `StoreGraphics.tsx`**
  - Spring-animated 3D-styled isometric tile cascade, Combo escalation text, Golden Breakthrough lightning scene, 8 Realm Badges showcase, and Google Play CTA end-card; plus pixel-exact `512×512` App Icon and `1024×500` Feature Graphic still compositions.
- [ ] **Step 3: Verify Remotion studio compiles cleanly**
  - Run: `npm --prefix studio run typecheck`
  - Expected: PASS (0 TS errors).
- [ ] **Step 4: Write `docs/play-store-playbook.md` and `docs/privacy-policy.html`**
- [ ] **Step 5: Run complete root verification (`npm test` + `npm run build`)**
  - Run: `npm test` and `npm run build`
  - Expected: 100% Vitest suites PASS, 0 TS errors, clean lightweight `dist/`.
- [ ] **Step 6: Commit**
  - `git add studio docs/play-store-playbook.md docs/privacy-policy.html && git commit -m "feat: add isolated Remotion marketing/store studio and CH Play release playbook"`
