from collections import deque
from pathlib import Path
from PIL import Image, ImageDraw
import math

BRAIN_DIR = Path(r"C:\Users\dai.luu\.gemini\antigravity-cli\brain\96ba17e4-2935-4554-a143-4973f49ad9bd")
OUT_DIR = Path(r"E:\dailuu\10languagesoneword\public\assets\studio")
QA_SHEET = BRAIN_DIR / "scratch" / "studio_sprites_qa_sheet.png"

DRAGON_SRC = BRAIN_DIR / "tieu_ngoc_long_character_sheet_1796890186746.jpg"
UIKIT_SRC = BRAIN_DIR / "jade_glide_ui_kit_atlas_1796890175713.jpg"
BOSS_SRC = BRAIN_DIR / "xianxia_boss_concept_sheet_1796890235258.jpg"


def color_dist(a, b):
    dr = a[0] - b[0]
    dg = a[1] - b[1]
    db = a[2] - b[2]
    return math.sqrt(dr * dr + dg * dg + db * db)


def remove_exterior_bg(
    crop: Image.Image,
    tol_bg=26.0,
    tol_fg=54.0,
    keep_glow=False,
    clear_interior_ivory=False,
) -> Image.Image:
    """Exterior BFS flood-fill matte from perimeter corners with smooth edge feathering."""
    rgba = crop.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()

    # Sample local background color from 4 corners
    corners = [
        px[2, 2][:3],
        px[w - 3, 2][:3],
        px[2, h - 3][:3],
        px[w - 3, h - 3][:3],
    ]
    bg = (
        sum(c[0] for c in corners) / 4.0,
        sum(c[1] for c in corners) / 4.0,
        sum(c[2] for c in corners) / 4.0,
    )

    visited = bytearray(w * h)
    q = deque()

    def try_seed(x, y):
        idx = y * w + x
        if visited[idx]:
            return
        d = color_dist(px[x, y][:3], bg)
        if d <= tol_fg:
            visited[idx] = 1
            q.append((x, y))

    for x in range(w):
        try_seed(x, 0)
        try_seed(x, h - 1)
    for y in range(h):
        try_seed(0, y)
        try_seed(w - 1, y)

    while q:
        x, y = q.popleft()
        for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
            if 0 <= nx < w and 0 <= ny < h:
                idx = ny * w + nx
                if not visited[idx]:
                    d = color_dist(px[nx, ny][:3], bg)
                    # Stop flood fill at opaque contour edge
                    if d <= (tol_bg + 10.0 if keep_glow else tol_bg + 14.0):
                        visited[idx] = 1
                        q.append((nx, ny))

    # Apply smooth alpha to exterior visited region & 1px fringe
    for y in range(h):
        for x in range(w):
            idx = y * w + x
            r, g, b, _ = px[x, y]
            d = color_dist((r, g, b), bg)
            if visited[idx]:
                if d <= tol_bg:
                    px[x, y] = (r, g, b, 0)
                else:
                    t = max(0.0, min(1.0, (d - tol_bg) / max(1.0, tol_fg - tol_bg)))
                    # Subtle decontaminate away from ivory bg
                    nr = max(0, min(255, int((r - (1 - t) * bg[0]) / max(0.25, t))))
                    ng = max(0, min(255, int((g - (1 - t) * bg[1]) / max(0.25, t))))
                    nb = max(0, min(255, int((b - (1 - t) * bg[2]) / max(0.25, t))))
                    px[x, y] = (nr, ng, nb, int(t * 255))
            else:
                # Soften 1px halo pixels directly touching visited exterior
                touching_bg = False
                for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
                    if 0 <= nx < w and 0 <= ny < h and visited[ny * w + nx]:
                        touching_bg = True
                        break
                if touching_bg and d < tol_fg + 14.0:
                    t = max(0.0, min(1.0, (d - tol_bg) / max(1.0, (tol_fg + 14.0) - tol_bg)))
                    nr = max(0, min(255, int((r - (1 - t) * bg[0]) / max(0.35, t))))
                    ng = max(0, min(255, int((g - (1 - t) * bg[1]) / max(0.35, t))))
                    nb = max(0, min(255, int((b - (1 - t) * bg[2]) / max(0.35, t))))
                    px[x, y] = (nr, ng, nb, int(t * 255))

    if clear_interior_ivory:
        # Remove enclosed pure-ivory holes inside halos/flame rings/wind loops
        for y in range(h):
            for x in range(w):
                r, g, b, a = px[x, y]
                if a == 0:
                    continue
                d = color_dist((r, g, b), bg)
                if d <= 16.0:
                    px[x, y] = (r, g, b, 0)
                elif d <= 30.0 and min(r, g, b) > 215:
                    t = max(0.0, min(1.0, (d - 16.0) / 14.0))
                    px[x, y] = (r, g, b, int(a * t))

    return rgba


def fit_square_canvas(rgba: Image.Image, target_size: int, pad_ratio=0.06) -> Image.Image:
    # Remove faint noise speckles (alpha < 18) when computing tight bbox
    alpha = rgba.split()[3]
    mask = alpha.point(lambda a: 255 if a >= 22 else 0)
    bbox = mask.getbbox()
    if bbox:
        rgba = rgba.crop(bbox)
    w, h = rgba.size
    inner = int(target_size * (1.0 - pad_ratio * 2))
    scale = min(inner / max(1, w), inner / max(1, h))
    nw = max(1, int(round(w * scale)))
    nh = max(1, int(round(h * scale)))
    resized = rgba.resize((nw, nh), Image.Resampling.LANCZOS)
    canvas = Image.new("RGBA", (target_size, target_size), (0, 0, 0, 0))
    canvas.paste(resized, ((target_size - nw) // 2, (target_size - nh) // 2), resized)
    return canvas


def extract_region(
    img: Image.Image,
    box_frac,
    target_size: int,
    out_path: Path,
    tol_bg=26.0,
    tol_fg=54.0,
    keep_glow=False,
    clear_interior_ivory=False,
):
    W, H = img.size
    x0 = int(round(box_frac[0] * W))
    y0 = int(round(box_frac[1] * H))
    x1 = int(round(box_frac[2] * W))
    y1 = int(round(box_frac[3] * H))
    crop = img.crop((x0, y0, x1, y1))
    clean = remove_exterior_bg(
        crop,
        tol_bg=tol_bg,
        tol_fg=tol_fg,
        keep_glow=keep_glow,
        clear_interior_ivory=clear_interior_ivory,
    )
    final = fit_square_canvas(clean, target_size)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    final.save(out_path, optimize=True)
    return final


def main():
    saved = []

    # 1. Tieu Ngoc Long — 6 animation states (middle & bottom rows of 3x3 sheet)
    dragon_img = Image.open(DRAGON_SRC)
    dragon_regions = [
        ("idle",      (0.01, 0.355, 0.335, 0.655), False),
        ("curious",   (0.335, 0.355, 0.660, 0.655), False),
        ("cheer",     (0.660, 0.355, 0.990, 0.655), False),
        ("fever",     (0.01, 0.665, 0.330, 0.975), True),
        ("ascend",    (0.325, 0.665, 0.675, 0.975), True),
        ("encourage", (0.675, 0.665, 0.990, 0.975), False),
    ]
    for name, box, glow in dragon_regions:
        out = OUT_DIR / "dragon" / f"{name}.png"
        im = extract_region(
            dragon_img,
            box,
            256,
            out,
            tol_bg=22.0 if glow else 26.0,
            tol_fg=48.0 if glow else 54.0,
            keep_glow=glow,
            clear_interior_ivory=False,
        )
        saved.append((f"dragon/{name}", im))

    # 2. 12 Painted Game Icons (bottom 3 rows x 4 cols of UI kit atlas)
    uikit_img = Image.open(UIKIT_SRC)
    icon_grid = [
        # Row 1 (y: 0.520 -> 0.675)
        ("heart",   (0.05, 0.520, 0.28, 0.670)),
        ("stone",   (0.28, 0.520, 0.50, 0.670)),
        ("star",    (0.50, 0.520, 0.72, 0.670)),
        ("hint",    (0.72, 0.520, 0.95, 0.670)),
        # Row 2 (y: 0.675 -> 0.822)
        ("undo",    (0.05, 0.675, 0.28, 0.822)),
        ("hammer",  (0.28, 0.675, 0.50, 0.822)),
        ("shuffle", (0.50, 0.675, 0.72, 0.822)),
        ("chest",   (0.72, 0.675, 0.95, 0.822)),
        # Row 3 (y: 0.822 -> 0.975)
        ("furnace", (0.05, 0.822, 0.28, 0.975)),
        ("crown",   (0.28, 0.822, 0.50, 0.975)),
        ("shield",  (0.50, 0.822, 0.72, 0.975)),
        ("fever",   (0.72, 0.822, 0.95, 0.975)),
    ]
    for name, box in icon_grid:
        out = OUT_DIR / "icons" / f"{name}.png"
        im = extract_region(uikit_img, box, 128, out, tol_bg=24.0, tol_fg=50.0)
        saved.append((f"icon/{name}", im))

    # 3. 3 Spirit Guardian Bosses (left, center, right of boss sheet; trim ground shadow)
    boss_img = Image.open(BOSS_SRC)
    boss_regions = [
        ("tiger",   (0.01, 0.08, 0.308, 0.875)),
        ("phoenix", (0.312, 0.04, 0.688, 0.905)),
        ("dragon",  (0.685, 0.03, 0.990, 0.915)),
    ]
    for name, box in boss_regions:
        out = OUT_DIR / "bosses" / f"{name}.png"
        im = extract_region(
            boss_img,
            box,
            384,
            out,
            tol_bg=22.0,
            tol_fg=46.0,
            keep_glow=True,
            clear_interior_ivory=True,
        )
        saved.append((f"boss/{name}", im))

    # Build checkerboard QA contact sheet (7 cols x 3 rows)
    cols = 7
    rows = math.ceil(len(saved) / cols)
    cell = 160
    sheet = Image.new("RGB", (cols * cell, rows * cell), (35, 68, 57))
    draw = ImageDraw.Draw(sheet)
    for y in range(0, rows * cell, 16):
        for x in range(0, cols * cell, 16):
            c = (46, 84, 71) if ((x // 16 + y // 16) % 2 == 0) else (60, 102, 88)
            draw.rectangle([x, y, x + 15, y + 15], fill=c)

    for idx, (label, im) in enumerate(saved):
        r, c = divmod(idx, cols)
        thumb = im.resize((132, 132), Image.Resampling.LANCZOS)
        sheet.paste(thumb, (c * cell + 14, r * cell + 8), thumb)
        draw.text((c * cell + 8, r * cell + 142), label, fill=(250, 245, 220))

    QA_SHEET.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(QA_SHEET)
    total_kb = sum(p.stat().st_size for p in OUT_DIR.rglob("*.png")) / 1024.0
    print(f"EXTRACTED={len(saved)} TOTAL_KB={total_kb:.1f} QA_SHEET={QA_SHEET}")


if __name__ == "__main__":
    main()
