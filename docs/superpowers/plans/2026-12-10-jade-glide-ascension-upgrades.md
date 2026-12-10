# Jade Glide: Arrow Puzzle — Ascension Upgrades Implementation Plan

> **For agentic workers:** Execute task-by-task with strict TDD, per-task review, and live WebGL visual verification.

**Goal:** Upgrade *Jade Glide: Arrow Puzzle* with exotic puzzle mechanics (Chain Lightning, Portals, Sawtooth Boss stages), 3D Xianxia Flying-Sword Combat Clashes against a hovering Spirit Guardian, 8 progressively grander 3D floating-island biomes, a 5-tier Weekly League Leaderboard (*Thiên Bảng*) with GPGS adapter, and the complete 2025–2026 Google AdMob & Play Console approval playbook.

**Spec:** `docs/game-designs/2026-12-10-v2-upgrade-and-playstore-guide.html` (and locked Celadon Porcelain & Imperial Jade Art Bible `docs/game-designs/2026-12-10-studio-art-bible.html`).

## Global Constraints
- **Zero raw Unicode emojis** anywhere in `src/`, `index.html`, or UI copy; zero dark-navy neon slop; keep Celadon Porcelain & Imperial Jade studio elegance.
- **100% Solvability:** Every generated level (including Lightning L35+, Portals L55+, Boss stages every 10th level) MUST pass `solveBoard` verification.
- **60 FPS Android WebGL:** Dispose previous biome meshes cleanly when switching themes; keep object pools fixed-size; `dpr <= 2`.
- **AdMob safety:** Preserve Levels 1–4 grace period, 3-level/90s interstitial cap, Breakthrough/Boss finale interstitial ban, and `>= 16px` safe zone above the 50dp banner.
- **Backward-compatible saves:** `StorageService` must seamlessly migrate existing v1 saves to include `weeklyLeague` fields without losing progress.

---

### Task 1: Chain Lightning, Twin Portals, Boss Stages & Sawtooth Generator
**Files:** `src/game/types.ts`, `src/game/boardRules.ts`, `src/game/solver.ts`, `src/game/generator.ts`, `tests/boardRules.test.ts`, `tests/solver.test.ts`, `tests/generator.test.ts`
- Add `lightning?: boolean` on `TileState`, `PortalPair { id: number; a: { row: number; col: number }; b: { row: number; col: number }; color: TileColor }` and `portals?: PortalPair[]` on `BoardState`, `isBossStage?: boolean` on `LevelDefinition`, and `lightningStrikeIds: number[]` + `usedPortalId: number | null` on `MoveOutcome`.
- Raycast warps cleanly through empty portal cells (`a -> b` or `b -> a` continuing in `dir`, with visited-portal cycle guard).
- Clearing a `lightning` tile zaps orthogonally adjacent remaining `frozen > 0` tiles for 1 additional frost layer thaw (in addition to normal global thaw), returning their IDs in `lightningStrikeIds`.
- Generator introduces `lightning` at Level 35+, 1 `PortalPair` at Level 55+, `isBossStage: true` on every 10th level (`10, 20, 30...`), and sawtooth difficulty pacing — every board verified by `solveBoard`.

### Task 2: 5-Tier Weekly League Leaderboard (*Thiên Bảng*) & GPGS Adapter
**Files:** `src/game/types.ts`, `src/game/leaderboard.ts`, `src/core/leaderboard/PlayGamesAdapter.ts`, `src/core/storage/StorageService.ts`, `src/game/session.ts`, `tests/leaderboard.test.ts`, `tests/storage.test.ts`, `tests/session.test.ts`
- 5 Weekly Leagues (`0..4`: Phàm Nhân / Linh / Địa / Thiên / Tiên Đế Bảng), 30 cultivators per weekly bracket seeded deterministically by ISO week (`YYYY-Www`).
- Calculate weekly score per win (`base + comboBonus + perfect50% + speedBonus + boss2x`), compute player's live rank & rank-up delta, handle weekly rollover (Top 5 promotion + Spirit Stones & Hints reward), and call `PlayGamesAdapter.submitScore()` hook.
- Migrate existing `localStorage` saves cleanly via `StorageService`.

### Task 3: 8 Evolving 3D World Biomes & 3D Xianxia Flying-Sword Combat Clashes
**Files:** `src/game/vfx.ts`, `src/game/renderer3d.ts`, `src/core/audio/AudioEngine.ts`, `tests/vfx.test.ts`
- Build 8 distinct procedural 3D `biomeGroup` dioramas in `renderer3d.ts` (Bamboo Mist → Waterfall & Lanterns → Golden Pavilions & Halo → Amethyst Shards & Moons → Volcanic Spires & Fire Lanterns → Dual Astrolabe Rings → White-Marble Arches & Lotus → Triple Celestial Astrolabe & Aurora) with clean geometry/material disposal on theme change.
- Render visual 3D Lightning rune emblem on `lightning` tiles (plus 3D crackling arc on clear) and twin rotating glowing **Cổng Càn Khôn** vortex rings on `board.portals`.
- Render a sculpted stylized **3D Spirit Beast (Tâm Ma Yêu Thú)** hovering above the back of the altar on Boss / Breakthrough stages (and emerging briefly on Combo x4+), animate launched tiles curving upward as glowing **3D Jade-and-Gold Flying Swords (Phi Kiếm)** striking the Beast with impact burst + hitstop + recoil + `AudioEngine.playSwordClash()`, plus a dramatic 1.8s Boss Finale shatter!

### Task 4: Thiên Bảng UI, Boss Gauge, AdMob 2025–2026 Playbook & Live Chrome 390×844 QA
**Files:** `src/core/i18n/i18n.ts`, `src/ui/svgIcons.ts`, `src/ui/styles.css`, `src/ui/AppShell.ts`, `docs/play-store-playbook.md`
- Add **Thiên Bảng (Leaderboard)** button on Tiên Đồ Home Screen + refined Celadon Porcelain Weekly League modal (Top 5 promotion zone, countdown, weekly reward claim, live rank-up badge on Victory).
- Add Boss Spirit Gauge at top of HUD on Boss / Breakthrough stages (updating smoothly per clear) + 1-tap skip during the 1.8s Boss Finale.
- Update `docs/play-store-playbook.md` with exact 2025–2026 Google Play Console + AdMob checklist (`AD_ID` XML, Data Safety form, UMP GDPR, `app-ads.txt`, Invalid Traffic prevention, GPGS Leaderboard setup, 12×14 engagement tips).
- Run `npm test`, `npm run build`, and live headless Chrome `390×844` visual QA across Home, Leaderboard Modal, and Boss 3D Combat Screen!
