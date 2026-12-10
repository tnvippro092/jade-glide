from collections import deque
from pathlib import Path
from PIL import Image, ImageDraw
import math

BRAIN_DIR = Path(r"C:\Users\dai.luu\.gemini\antigravity-cli\brain\96ba17e4-2935-4554-a143-4973f49ad9bd")
OUT_DIR = Path(r"E:\dailuu\10languagesoneword\public\assets\studio")
SRC = BRAIN_DIR / "jade_glide_evolution_crest_sheet_1796896003999.jpg"
QA_SHEET = BRAIN_DIR / "scratch" / "evolution_relics_qa_sheet.png"


def color_dist(a, b):
    return math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2)


def remove_bg(crop: Image.Image, tol_bg=24.0, tol_fg=50.0, clear_interior=False) -> Image.Image:
    rgba = crop.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()
    corners = [px[2, 2][:3], px[w - 3, 2][:3], px[2, h - 3][:3], px[w - 3, h - 3][:3]]
    bg = tuple(sum(c[i] for c in corners) / 4.0 for i in range(3))

    visited = bytearray(w * h)
    q = deque()

    def seed(x, y):
        idx = y * w + x
        if not visited[idx] and color_dist(px[x, y][:3], bg) <= tol_fg:
            visited[idx] = 1
            q.append((x, y))

    for x in range(w):
        seed(x, 0)
        seed(x, h - 1)
    for y in range(h):
        seed(0, y)
        seed(w - 1, y)

    while q:
        x, y = q.popleft()
        for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
            if 0 <= nx < w and 0 <= ny < h:
                idx = ny * w + nx
                if not visited[idx] and color_dist(px[nx, ny][:3], bg) <= tol_bg + 12.0:
                    visited[idx] = 1
                    q.append((nx, ny))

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
                    nr = max(0, min(255, int((r - (1 - t) * bg[0]) / max(0.25, t))))
                    ng = max(0, min(255, int((g - (1 - t) * bg[1]) / max(0.25, t))))
                    nb = max(0, min(255, int((b - (1 - t) * bg[2]) / max(0.25, t))))
                    px[x, y] = (nr, ng, nb, int(t * 255))
            else:
                touching = any(
                    0 <= nx < w and 0 <= ny < h and visited[ny * w + nx]
                    for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1))
                )
                if touching and d < tol_fg + 12.0:
                    t = max(0.0, min(1.0, (d - tol_bg) / max(1.0, (tol_fg + 12.0) - tol_bg)))
                    px[x, y] = (r, g, b, int(t * 255))

    if clear_interior:
        for y in range(h):
            for x in range(w):
                r, g, b, a = px[x, y]
                if a == 0:
                    continue
                d = color_dist((r, g, b), bg)
                if d <= 15.0:
                    px[x, y] = (r, g, b, 0)
                elif d <= 26.0 and min(r, g, b) > 220:
                    t = max(0.0, min(1.0, (d - 15.0) / 11.0))
                    px[x, y] = (r, g, b, int(a * t))

    return rgba


def fit_square(rgba: Image.Image, size: int, pad=0.06) -> Image.Image:
    mask = rgba.split()[3].point(lambda a: 255 if a >= 22 else 0)
    bbox = mask.getbbox()
    if bbox:
        rgba = rgba.crop(bbox)
    w, h = rgba.size
    inner = int(size * (1.0 - pad * 2))
    scale = min(inner / max(1, w), inner / max(1, h))
    nw, nh = max(1, int(round(w * scale))), max(1, int(round(h * scale)))
    resized = rgba.resize((nw, nh), Image.Resampling.LANCZOS)
    canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    canvas.paste(resized, ((size - nw) // 2, (size - nh) // 2), resized)
    return canvas


def main():
    img = Image.open(SRC)
    W, H = img.size
    specs = [
        # Top row: Dragon Evolution Stage 2 & Stage 3 (Stage 1 already uses our 6 expressive poses!)
        ("dragon/evo_stage2.png", (0.33, 0.04, 0.65, 0.44), 256, False),
        ("dragon/evo_stage3.png", (0.64, 0.02, 0.98, 0.45), 256, True),
        # Middle row: 4 Carved Realm Crests
        ("crests/crest_1.png", (0.04, 0.44, 0.27, 0.72), 160, False),
        ("crests/crest_2.png", (0.27, 0.44, 0.50, 0.72), 160, False),
        ("crests/crest_3.png", (0.50, 0.44, 0.73, 0.72), 160, True),
        ("crests/crest_4.png", (0.73, 0.44, 0.96, 0.72), 160, False),
        # Bottom row: 3 Passive Spirit Relics
        ("relics/gourd.png",   (0.14, 0.71, 0.39, 0.98), 160, False),
        ("relics/compass.png", (0.39, 0.71, 0.61, 0.98), 160, True),
        ("relics/bell.png",    (0.61, 0.71, 0.86, 0.98), 160, False),
    ]

    saved = []
    for rel, box, size, clear_int in specs:
        crop = img.crop((int(box[0] * W), int(box[1] * H), int(box[2] * W), int(box[3] * H)))
        clean = remove_bg(crop, clear_interior=clear_int)
        final = fit_square(clean, size)
        out = OUT_DIR / rel
        out.parent.mkdir(parents=True, exist_ok=True)
        final.save(out, optimize=True)
        saved.append((rel, final))

    # QA Contact sheet (3x3)
    cols, rows, cell = 3, 3, 180
    sheet = Image.new("RGB", (cols * cell, rows * cell), (35, 68, 57))
    draw = ImageDraw.Draw(sheet)
    for y in range(0, rows * cell, 16):
        for x in range(0, cols * cell, 16):
            c = (46, 84, 71) if ((x // 16 + y // 16) % 2 == 0) else (60, 102, 88)
            draw.rectangle([x, y, x + 15, y + 15], fill=c)
    for idx, (label, im) in enumerate(saved):
        r, c = divmod(idx, cols)
        thumb = im.resize((144, 144), Image.Resampling.LANCZOS)
        sheet.paste(thumb, (c * cell + 18, r * cell + 8), thumb)
        draw.text((c * cell + 8, r * cell + 158), label, fill=(250, 245, 220))
    sheet.save(QA_SHEET)
    print(f"SLICED_NEW={len(saved)} QA={QA_SHEET}")


if __name__ == "__main__":
    main()
