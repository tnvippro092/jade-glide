# Headless Blender 3D Asset Pipeline

Generates `public/models/linh-tien-pack.glb` with all 7 canonical PBR meshes consumed by `src/game/assetLoader.ts`:

- `TileBase` — Beveled octagonal celadon stoneware tile (`#4B947C`)
- `ArrowGlyph` — Raised brushed antique-gold double-chevron arrow pointing `-Z` in Three.js (`+Y` in Blender)
- `IceShell` — Faceted translucent crystal prism (`#5C93B8`)
- `SpinnerRing` — Carved antique-bronze notched compass disk with directional pointer
- `KeyGlyph` — Sculpted brushed-gold imperial key medallion
- `SealBlock` — Chiseled dark basalt monolith (`#2F3437`) with recessed golden rune bands
- `RealmEmblem` — Hexagonal lotus & jade medallion

## Install Blender (Windows)

```powershell
winget install BlenderFoundation.Blender
```

Compatible with Blender 3.6 LTS and Blender 4.x.

## Export GLB Headlessly

Run from the repository root:

```powershell
blender --background --python tools/blender/generate_assets.py -- --out public/models/linh-tien-pack.glb
```

No Draco compression is used (`export_draco_mesh_compression_enable=False`), so `GLTFLoader` in Three.js loads the pack directly without extra WASM decoders. When the `.glb` is absent, `loadGameModels()` falls back seamlessly to matching procedural geometries.
