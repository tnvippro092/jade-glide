# Jade Glide: Arrow Puzzle *(Linh Tiễn Đột Phá)*

A 60 FPS 3D stylized isometric arrow-flow puzzle game built with **Three.js + TypeScript + Vite + Capacitor (Android / Google Play)**, paired with a headless **Blender (`bpy`)** `.glb` asset generator and an isolated **Remotion** marketing & store-assets studio (`studio/`).

## Highlights

- **Studio Art Direction (Celadon Porcelain & Imperial Jade):** Sunlit misty sanctuary (`RoomEnvironment` IBL + warm directional lighting), carved octagonal floating altar, beveled stoneware tiles with brushed-gold directional chevrons, translucent crystal ice shells, antique-bronze compass spinners, and basalt seal monoliths.
- **Addictive Short-Session Loop (30–60s/stage):** Handcrafted Levels 1–5 onboarding + deterministic, solver-verified Levels 6–200+ & Daily Challenge (`100%` guaranteed solvable via bounded state-space DFS).
- **Xianxia Cultivation Progression & Retention:** 8 Major Realms × 3 Sub-tiers (`24` ranks + infinite Ascension), Breakthrough Trials with 3D light pillar, winding S-curve Ascension Path (*Tiên Đồ*), milestone chests every 5 levels, Daily Streak + Streak Freeze, 12 Achievements, 8 Realm Themes, 6 Flight Trails, and original **Tiểu Ngọc Long** companion.
- **AdMob Safeguards & Reusable Core (`src/core/`):** Rewarded Video placements (*Hint, Undo, Revive +2, Double Qi, Streak Freeze*), Interstitial frequency capping (`0%` on Levels 1–4, `<= 1 per 3 levels` & `>= 90s` cooldown on Level 5+, strictly banned before Breakthrough), `>= 16dp` Adaptive Banner safe zone, General Audience `13+` UMP consent readiness, and bilingual **VI / EN** UI.

## Quick Start (Web Dev)

```bash
npm install
npm run dev
```

## Verification

```bash
npm test                     # 10 Vitest suites (66 tests)
npm run build                # TypeScript typecheck + Vite production bundle
npm --prefix studio run typecheck
```

## 3D Asset & Store Pipelines

- **Blender headless `.glb` export:** See `tools/blender/README.md` (`blender --background --python tools/blender/generate_assets.py -- --out public/models/linh-tien-pack.glb`). Three.js falls back seamlessly to matching procedural beveled PBR meshes if `.glb` has not been exported yet.
- **Remotion marketing & Play Store graphics (`studio/`):**
  ```bash
  npm --prefix studio install
  npm --prefix studio run render:icon      # 512x512 App Icon
  npm --prefix studio run render:feature   # 1024x500 Feature Graphic
  npm --prefix studio run render:trailer   # 1080x1920 Vertical Trailer (9:16)
  npm --prefix studio run render:promo     # 1920x1080 Google Play Promo (16:9)
  ```
- **Google Play Release Playbook (Android SDK, `.aab`, AdMob, 12×14 Closed Testing):** See `docs/play-store-playbook.md` and `docs/privacy-policy.html`.
