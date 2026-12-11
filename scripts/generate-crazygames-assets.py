"""Generate all 5 mandatory CrazyGames store media assets:
- 3 Cover Images: Landscape 1920x1080 (16:9), Portrait 800x1200 (2:3), Square 800x800 (1:1)
- 2 Silent Preview Videos (<= 20s, no audio): Landscape 1920x1080 (16:9) & Portrait 1080x1620 (2:3)
"""
import subprocess
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(r"E:\dailuu\10languagesoneword")
ASSETS = ROOT / "play-store-assets"
CG_DIR = ASSETS / "crazygames"
FONTS_DIR = Path(r"C:\Windows\Fonts")

FEATURE_ART = Path(
    r"C:\Users\dai.luu\.gemini\antigravity-cli\brain\96ba17e4-2935-4554-a143-4973f49ad9bd\jade_glide_feature_graphic_1796904316404.jpg"
)
SPLASH_ART = Path(
    r"C:\Users\dai.luu\.gemini\antigravity-cli\brain\96ba17e4-2935-4554-a143-4973f49ad9bd\jade_glide_launch_splash_1796892636512.jpg"
)
ICON_ART = ASSETS / "01-app-icon-512x512.png"
TRAILER_16X9 = ASSETS / "video" / "jade-glide-trailer-16x9-youtube.mp4"
TRAILER_9X16 = ASSETS / "video" / "jade-glide-trailer-9x16-vertical.mp4"


def load_font(names: list[str], size: int) -> ImageFont.FreeTypeFont:
    for n in names:
        p = FONTS_DIR / n
        if p.exists():
            return ImageFont.truetype(str(p), size=size)
    return ImageFont.load_default()


F_SERIF = ["timesbd.ttf", "segoeuib.ttf"]
F_SANS = ["segoeuib.ttf", "arialbd.ttf"]


def cover_crop(src: Image.Image, tw: int, th: int, y_bias: float = 0.5) -> Image.Image:
    tr = tw / th
    sr = src.width / src.height
    if sr > tr:
        nw = int(round(src.height * tr))
        x0 = (src.width - nw) // 2
        cropped = src.crop((x0, 0, x0 + nw, src.height))
    else:
        nh = int(round(src.width / tr))
        y0 = int(round((src.height - nh) * y_bias))
        cropped = src.crop((0, y0, src.width, y0 + nh))
    return cropped.resize((tw, th), Image.Resampling.LANCZOS)


def draw_title(img: Image.Image, title: str, subtitle: str | None, title_size: int, sub_size: int, bottom_scrim_start: float) -> Image.Image:
    w, h = img.size
    canvas = img.convert("RGBA")
    scrim = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    sd = ImageDraw.Draw(scrim)
    y_start = int(h * bottom_scrim_start)
    for y in range(y_start, h):
        a = int(((y - y_start) / max(1, h - y_start)) * 205)
        sd.line([(0, y), (w, y)], fill=(10, 42, 34, a))
    canvas = Image.alpha_composite(canvas, scrim)
    d = ImageDraw.Draw(canvas)

    f_t = load_font(F_SERIF, title_size)
    bb = d.textbbox((0, 0), title, font=f_t, stroke_width=3)
    tw, th = bb[2] - bb[0], bb[3] - bb[1]
    tx = (w - tw) // 2
    ty = h - int(h * 0.165) if subtitle else h - int(h * 0.13)
    d.text((tx, ty + 4), title, font=f_t, fill=(6, 24, 18, 210), stroke_width=3, stroke_fill=(6, 24, 18, 210))
    d.text((tx, ty), title, font=f_t, fill=(255, 246, 206, 255), stroke_width=3, stroke_fill=(16, 58, 46, 240))

    if subtitle:
        f_s = load_font(F_SANS, sub_size)
        sbb = d.textbbox((0, 0), subtitle, font=f_s)
        sw = sbb[2] - sbb[0]
        sx = (w - sw) // 2
        sy = ty + th + int(title_size * 0.22)
        d.text((sx, sy + 2), subtitle, font=f_s, fill=(6, 24, 18, 195))
        d.text((sx, sy), subtitle, font=f_s, fill=(224, 248, 236, 255))

    return canvas.convert("RGB")


def run_ffmpeg(args: list[str]) -> None:
    res = subprocess.run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "warning", *args], capture_output=True, text=True)
    if res.returncode != 0:
        raise RuntimeError(res.stderr)


def main() -> None:
    CG_DIR.mkdir(parents=True, exist_ok=True)

    # 1. Landscape Cover 1920x1080 (16:9)
    land = cover_crop(Image.open(FEATURE_ART), 1920, 1080)
    land = draw_title(land, "JADE GLIDE", "ARROW PUZZLE", title_size=118, sub_size=40, bottom_scrim_start=0.70)
    land.save(CG_DIR / "01-cover-landscape-1920x1080.png", format="PNG", optimize=True)
    print("Saved 01-cover-landscape-1920x1080.png")

    # 2. Portrait Cover 800x1200 (2:3)
    port = cover_crop(Image.open(SPLASH_ART), 800, 1200, y_bias=0.45)
    port = draw_title(port, "JADE GLIDE", "ARROW PUZZLE", title_size=82, sub_size=30, bottom_scrim_start=0.74)
    port.save(CG_DIR / "02-cover-portrait-800x1200.png", format="PNG", optimize=True)
    print("Saved 02-cover-portrait-800x1200.png")

    # 3. Square Cover 800x800 (1:1)
    sq = Image.open(ICON_ART).convert("RGB").resize((800, 800), Image.Resampling.LANCZOS)
    sq = draw_title(sq, "JADE GLIDE", None, title_size=86, sub_size=26, bottom_scrim_start=0.76)
    sq.save(CG_DIR / "03-cover-square-800x800.png", format="PNG", optimize=True)
    print("Saved 03-cover-square-800x800.png")

    # 4. Landscape Silent Preview Video (1920x1080, 18s, -an NO AUDIO, starts right on dynamic action!)
    out_v_land = CG_DIR / "04-preview-landscape-16x9-silent.mp4"
    run_ffmpeg([
        "-ss", "1.5", "-t", "18.0", "-i", str(TRAILER_16X9),
        "-an", "-c:v", "libx264", "-preset", "medium", "-crf", "21",
        "-pix_fmt", "yuv420p", "-movflags", "+faststart",
        str(out_v_land),
    ])
    print(f"Saved {out_v_land.name} ({out_v_land.stat().st_size // 1024} KB)")

    # 5. Portrait Silent Preview Video (2:3 -> 1080x1620, 18s, -an NO AUDIO, center-cropped cleanly from 1080x1920!)
    out_v_port = CG_DIR / "05-preview-portrait-2x3-silent.mp4"
    run_ffmpeg([
        "-ss", "1.2", "-t", "18.0", "-i", str(TRAILER_9X16),
        "-vf", "crop=1080:1620:0:170,format=yuv420p",
        "-an", "-c:v", "libx264", "-preset", "medium", "-crf", "21",
        "-movflags", "+faststart",
        str(out_v_port),
    ])
    print(f"Saved {out_v_port.name} ({out_v_port.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    main()
