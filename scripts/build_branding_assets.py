from pathlib import Path
from PIL import Image, ImageDraw, ImageOps

BRAIN_DIR = Path(r"C:\Users\dai.luu\.gemini\antigravity-cli\brain\96ba17e4-2935-4554-a143-4973f49ad9bd")
ROOT_DIR = Path(r"E:\dailuu\10languagesoneword")
RES_DIR = ROOT_DIR / "android" / "app" / "src" / "main" / "res"
PUBLIC_DIR = ROOT_DIR / "public"
STORE_DIR = ROOT_DIR / "docs" / "store-assets"

ICON_SRC = BRAIN_DIR / "jade_glide_app_icon_v2_1796892659370.jpg"
SPLASH_SRC = BRAIN_DIR / "jade_glide_launch_splash_1796892636512.jpg"

# Sample exact edge color of the emerald sunburst for seamless adaptive padding
BG_RGB = (22, 82, 66)  # #165242


def make_round_icon(src: Image.Image, size: int) -> Image.Image:
    im = ImageOps.fit(src.convert("RGBA"), (size, size), method=Image.Resampling.LANCZOS)
    # 4x supersampled anti-aliased circle mask
    ss = size * 4
    mask = Image.new("L", (ss, ss), 0)
    ImageDraw.Draw(mask).ellipse((0, 0, ss - 1, ss - 1), fill=255)
    mask = mask.resize((size, size), Image.Resampling.LANCZOS)
    out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    out.paste(im, (0, 0), mask)
    return out


def make_squircle_icon(src: Image.Image, size: int, radius_ratio=0.22) -> Image.Image:
    im = ImageOps.fit(src.convert("RGBA"), (size, size), method=Image.Resampling.LANCZOS)
    ss = size * 4
    r = int(round(ss * radius_ratio))
    mask = Image.new("L", (ss, ss), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, ss - 1, ss - 1), radius=r, fill=255)
    mask = mask.resize((size, size), Image.Resampling.LANCZOS)
    out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    out.paste(im, (0, 0), mask)
    return out


def make_adaptive_foreground(src: Image.Image, size: int) -> Image.Image:
    """
    Create an Android 108dp adaptive foreground PNG where the hero dragon & jade arrow
    sit comfortably inside the 66dp/72dp inner safe circle with seamless sunburst bleed.
    """
    canvas = Image.new("RGBA", (size, size), (*BG_RGB, 255))
    # Scale master art to 86% of 108dp canvas so dragon antlers & tile never touch the 66dp crop rim
    inner = int(round(size * 0.86))
    art = ImageOps.fit(src.convert("RGBA"), (inner, inner), method=Image.Resampling.LANCZOS)
    # Feather outer 8% edge into BG_RGB so the transition is completely invisible
    mask = Image.new("L", (inner, inner), 255)
    draw = ImageDraw.Draw(mask)
    fade = max(4, int(round(inner * 0.08)))
    for i in range(fade):
        alpha = int(round(255 * (i + 1) / fade))
        draw.rectangle((i, i, inner - 1 - i, inner - 1 - i), outline=alpha)
    offset = (size - inner) // 2
    canvas.paste(art, (offset, offset), mask)
    return canvas


def main():
    icon_master = Image.open(ICON_SRC).convert("RGBA")
    splash_master = Image.open(SPLASH_SRC).convert("RGBA")

    # 1. Android mipmap launcher icons (legacy, round, adaptive foreground)
    densities = {
        "mdpi":    (48,  108),
        "hdpi":    (72,  162),
        "xhdpi":   (96,  216),
        "xxhdpi":  (144, 324),
        "xxxhdpi": (192, 432),
    }
    for density, (icon_px, fg_px) in densities.items():
        d_dir = RES_DIR / f"mipmap-{density}"
        d_dir.mkdir(parents=True, exist_ok=True)
        make_squircle_icon(icon_master, icon_px).save(d_dir / "ic_launcher.png", optimize=True)
        make_round_icon(icon_master, icon_px).save(d_dir / "ic_launcher_round.png", optimize=True)
        make_adaptive_foreground(icon_master, fg_px).save(d_dir / "ic_launcher_foreground.png", optimize=True)

    # 2. Android Splash Screens (default + port + land densities)
    port_sizes = {
        "mdpi":    (320, 480),
        "hdpi":    (480, 800),
        "xhdpi":   (720, 1280),
        "xxhdpi":  (960, 1600),
        "xxxhdpi": (1280, 1920),
    }
    land_sizes = {
        "mdpi":    (480, 320),
        "hdpi":    (800, 480),
        "xhdpi":   (1280, 720),
        "xxhdpi":  (1600, 960),
        "xxxhdpi": (1920, 1280),
    }
    # 2. Android Splash Screens as crisp native WebP (minSdk 22 supports WebP; saves ~14 MB APK bloat!)
    def save_splash(folder: Path, w: int, h: int, cy: float):
        folder.mkdir(parents=True, exist_ok=True)
        stale_png = folder / "splash.png"
        if stale_png.exists():
            stale_png.unlink()
        ImageOps.fit(
            splash_master.convert("RGB"),
            (w, h),
            method=Image.Resampling.LANCZOS,
            centering=(0.5, cy),
        ).save(folder / "splash.webp", format="WEBP", quality=84, method=6)

    save_splash(RES_DIR / "drawable", 720, 1280, 0.48)
    for density, (w, h) in port_sizes.items():
        save_splash(RES_DIR / f"drawable-port-{density}", w, h, 0.48)
    for density, (w, h) in land_sizes.items():
        save_splash(RES_DIR / f"drawable-land-{density}", w, h, 0.44)

    # 3. Web Favicons & Google Play Console 512x512 Hi-Res App Icon
    PUBLIC_DIR.mkdir(parents=True, exist_ok=True)
    STORE_DIR.mkdir(parents=True, exist_ok=True)

    play_512 = ImageOps.fit(icon_master.convert("RGB"), (512, 512), method=Image.Resampling.LANCZOS)
    play_512.save(PUBLIC_DIR / "icon-512.png", optimize=True)
    play_512.save(STORE_DIR / "play-icon-512.png", optimize=True)
    make_squircle_icon(icon_master, 64).save(PUBLIC_DIR / "favicon.png", optimize=True)
    make_squircle_icon(icon_master, 180).save(PUBLIC_DIR / "apple-touch-icon.png", optimize=True)
    ImageOps.fit(splash_master.convert("RGB"), (1080, 1920), method=Image.Resampling.LANCZOS).save(
        STORE_DIR / "splash-1080x1920.png", optimize=True
    )

    print("BRANDING_ASSETS_BUILT=OK")


if __name__ == "__main__":
    main()
