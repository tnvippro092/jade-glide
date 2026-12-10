# Jade Glide Studio Craft & Feature Upgrade Implementation Plan

**Goal:** Upgrade Jade Glide: Arrow Puzzle from prototype framing and web-like UI to a top-grossing studio mobile puzzle game with a 90%-width 3D board, carved 9-slice tactile UI, hand-painted alpha-sliced character/icon/boss sprites, Overdrive Fever, Hammer & Shuffle power-ups, Mirror Prisms, Star Chest, Daily Alchemy Spin, and 12 CH Play global languages, delivered as a verified Android debug APK.

**Spec:** [2026-12-10-jade-glide-v3-craft-upgrade.html](../../game-designs/2026-12-10-jade-glide-v3-craft-upgrade.html) (Option B — Full Studio Visual & Feature Upgrade, approved by user).

## Global Constraints
- Zero raw Unicode emojis anywhere in `src/`, `index.html`, or rendered UI copy.
- Preserve Celadon Porcelain & Imperial Jade sunlit palette (`#F6F4EC`, `#3C866E`, `#C49746`, `#162623`, `#C64B36`); no dark neon AI slop.
- Maintain AdMob bottom banner safe zone (`>= 16dp` above banner) and keep all existing 87 tests + new tests 100% green.
- Every generated or sliced sprite asset MUST have clean alpha transparency (no solid ivory boxes, no white halo fringe).

## Review Focus
1. **Board Framing on Portrait Mobile (`390×844` & `1080×2400`):** 3×3 through 8×8 boards must fill ~88–92% of portrait width without clipping under the top HUD plaque or bottom power-up dock + AdMob banner.
2. **Mirror Prism Infinite Loops & Deadlocks:** Ray tracing through `/` and `\` mirrors must track `(row, col, dir)` visited states so cycles never hang and `solveBoard` remains deterministic and fast.
3. **Hammer & Shuffle Safety:** Hammer must cleanly handle normal arrows, frozen arrows, and seals without corrupting win detection; Shuffle must guarantee a solver-verified solvable board when arrows remain.
4. **12-Language Key Parity & Text Fit:** Every i18n key must exist across all 12 locales (`vi, en, es, pt, ja, ko, zh-Hans, zh-Hant, fr, de, th, id`) and long German/French/Spanish strings must never clip or overflow buttons.
5. **Backward-Compatible Save Migration:** Existing `localStorage` saves (`schemaVersion: 1`) must seamlessly hydrate new fields (`hammersRemaining`, `shufflesRemaining`, `starsTotal`, `starChestProgress`, `lastSpinDate`, `spinsUsedToday`) without resetting player progress.

---

### Task 1: Studio Sprite Slicing & Alpha Extraction (`public/assets/studio/`)
- Slice `tieu_ngoc_long_character_sheet_1796890186746.jpg` → 6 animation keyframe PNGs (`dragon/idle.png`, `curious.png`, `cheer.png`, `fever.png`, `ascend.png`, `encourage.png`).
- Slice `jade_glide_ui_kit_atlas_1796890175713.jpg` → 12 icon PNGs (`icons/heart.png`, `stone.png`, `star.png`, `hint.png`, `undo.png`, `hammer.png`, `shuffle.png`, `chest.png`, `furnace.png`, `crown.png`, `shield.png`, `fever.png`).
- Slice `xianxia_boss_concept_sheet_1796890235258.jpg` → 3 boss PNGs (`bosses/tiger.png`, `phoenix.png`, `dragon.png`).
- Apply exterior flood-fill chroma/luminance alpha matte with smooth anti-aliased edge feathering + verify on a checkerboard contact sheet!

### Task 2: 12 Global CH Play Languages (`src/core/i18n/i18n.ts`, `src/game/types.ts`, `tests/i18n.test.ts`)
- Expand `Locale` to 12 languages + `LOCALE_OPTIONS` metadata + `detectLocale()` for all 12 languages + complete translations for all existing and new features.

### Task 3: Gameplay Depth — Mirrors, Fever, Hammer, Shuffle, Star Chest & Alchemy Spin (`src/game/*.ts`)
- Add `MirrorCell` (`/` and `\`) to `BoardState`, `boardRules.ts`, `solver.ts`, `generator.ts` (L45+), and 2-layer frost progression.
- Add `feverCharge`, `feverActive`, `feverRemainingMs`, `useHammer(tileId)`, `useShuffle()`, `starsEarned`, `claimStarChest()`, `spinAlchemyFurnace()`, and 7-state `MascotMood` to `cultivation.ts`, `session.ts`, `StorageService.ts`, and `AdService.ts`.

### Task 4: 90%-Width 3D Camera Framing, Mirror Prisms & 5-Beat Juice VFX (`src/game/renderer3d.ts`, `src/game/vfx.ts`)
- Tighten `computeFramingMetrics` so the octagonal Jade Altar fills 88–92% of portrait width; deepen inner tray contrast (`#1E4439`).
- Render 3D Mirror Prisms with 90° bent arrow flight path, 2-layer crystal ice shattering, Hammer impact burst, Shuffle wind swirl, and Fever golden aura + silk ribbon trail.

### Task 5: Carved Game UI, 3-Layer Glossy Buttons, Sculpted Typography & Feature Modals (`src/ui/*.ts`, `src/ui/styles.css`, `index.html`)
- Wire real sliced RGBA sprites for Tiểu Ngọc Long (6-state squash/stretch animations), 12 painted icons, and 3 Bosses.
- Redesign HUD, Home Path, Settings (12-language grid), Victory (3-star crest), Star Chest modal, and Alchemy Furnace Spin modal in carved 9-slice celadon-gold game craft.

### Task 6: Full Test Suite, Android APK Rebuild & Live Emulator Visual QA
- Run `npm test`, `npm run build`, `npm run android:apk`, boot `JadeGlide_Pixel`, install & capture live screenshots of Home + Gameplay 90% Board + AdMob Test Banner, inspect visually, stop emulator, and push to GitHub.
