"""Generate complete Google Play Store visual asset pack (Icon, Feature Graphics, EN/VI 1080x1920 Screenshots)."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(r"E:\dailuu\10languagesoneword")
OUT = ROOT / "play-store-assets"
RAW = OUT / "raw-screenshots"
FEATURE_SRC = Path(
    r"C:\Users\dai.luu\.gemini\antigravity-cli\brain\96ba17e4-2935-4554-a143-4973f49ad9bd\jade_glide_feature_graphic_1796904316404.jpg"
)
ICON_SRC = ROOT / "public" / "icon-512.png"

FONTS_DIR = Path(r"C:\Windows\Fonts")


def load_font(candidates: list[str], size: int) -> ImageFont.FreeTypeFont:
    for name in candidates:
        p = FONTS_DIR / name
        if p.exists():
            return ImageFont.truetype(str(p), size=size)
    return ImageFont.load_default()


FONT_SERIF_BOLD = ["timesbd.ttf", "segoeuib.ttf", "arialbd.ttf"]
FONT_SANS_BOLD = ["segoeuib.ttf", "arialbd.ttf", "tahomabd.ttf"]
FONT_SANS_REG = ["segoeui.ttf", "arial.ttf", "tahoma.ttf"]


def vertical_gradient(size: tuple[int, int], top_rgb: tuple[int, int, int], bot_rgb: tuple[int, int, int]) -> Image.Image:
    w, h = size
    grad = Image.new("RGB", (1, h))
    for y in range(h):
        t = y / max(1, h - 1)
        r = int(top_rgb[0] + (bot_rgb[0] - top_rgb[0]) * t)
        g = int(top_rgb[1] + (bot_rgb[1] - top_rgb[1]) * t)
        b = int(top_rgb[2] + (bot_rgb[2] - top_rgb[2]) * t)
        grad.putpixel((0, y), (r, g, b))
    return grad.resize((w, h), Image.Resampling.BILINEAR)


def rounded_mask(size: tuple[int, int], radius: int) -> Image.Image:
    mask = Image.new("L", size, 0)
    d = ImageDraw.Draw(mask)
    d.rounded_rectangle([(0, 0), (size[0] - 1, size[1] - 1)], radius=radius, fill=255)
    return mask


def draw_text_centered(
    draw: ImageDraw.ImageDraw,
    center_x: int,
    y: int,
    text: str,
    font: ImageFont.FreeTypeFont,
    fill: tuple[int, int, int, int],
    shadow: tuple[int, int, int, int] | None = (10, 42, 34, 150),
    stroke_width: int = 0,
    stroke_fill: tuple[int, int, int, int] | None = None,
) -> int:
    bbox = draw.textbbox((0, 0), text, font=font, stroke_width=stroke_width)
    tw = bbox[2] - bbox[0]
    th = bbox[3] - bbox[1]
    x = int(center_x - tw / 2)
    if shadow is not None:
        draw.text((x, y + 4), text, font=font, fill=shadow, stroke_width=stroke_width, stroke_fill=shadow)
    draw.text((x, y), text, font=font, fill=fill, stroke_width=stroke_width, stroke_fill=stroke_fill)
    return th


def build_app_icon() -> None:
    im = Image.open(ICON_SRC).convert("RGBA").resize((512, 512), Image.Resampling.LANCZOS)
    im.save(OUT / "01-app-icon-512x512.png", format="PNG", optimize=True)
    print("Saved 01-app-icon-512x512.png")


def build_feature_graphics() -> None:
    src = Image.open(FEATURE_SRC).convert("RGBA")
    # Center-crop 16:9 source cleanly to exact 1024x500 (2.048:1)
    target_w, target_h = 1024, 500
    target_ratio = target_w / target_h
    src_ratio = src.width / src.height
    if src_ratio > target_ratio:
        new_w = int(round(src.height * target_ratio))
        x0 = (src.width - new_w) // 2
        cropped = src.crop((x0, 0, x0 + new_w, src.height))
    else:
        new_h = int(round(src.width / target_ratio))
        y0 = int(round((src.height - new_h) * 0.44))
        cropped = src.crop((0, y0, src.width, y0 + new_h))
    clean = cropped.resize((target_w, target_h), Image.Resampling.LANCZOS)
    clean.convert("RGB").save(OUT / "02-feature-graphic-1024x500-clean.png", format="PNG", optimize=True)

    # Create branded EN & VI versions with subtle dark jade bottom ribbon badge so hero dragon & tiles stay 100% unobstructed
    variants = [
        ("02-feature-graphic-1024x500-en.png", "JADE GLIDE", "ARROW PUZZLE · 12 REALMS"),
        ("02-feature-graphic-1024x500-vi.png", "JADE GLIDE", "LINH TIỄN ĐỘT PHÁ · TU TIÊN GIẢI ĐỐ"),
    ]
    for filename, title, subtitle in variants:
        canvas = clean.copy()
        overlay = Image.new("RGBA", (target_w, target_h), (0, 0, 0, 0))
        od = ImageDraw.Draw(overlay)
        # Subtle warm jade bottom scrim for crisp badge readability
        for y in range(360, target_h):
            alpha = int(((y - 360) / (target_h - 360)) * 165)
            od.line([(0, y), (target_w, y)], fill=(12, 46, 38, alpha))
        canvas = Image.alpha_composite(canvas, overlay)
        draw = ImageDraw.Draw(canvas)
        f_title = load_font(FONT_SERIF_BOLD, 54)
        f_sub = load_font(FONT_SANS_BOLD, 21)

        # Centered elegant title along bottom safe bar
        draw_text_centered(
            draw,
            target_w // 2,
            386,
            title,
            f_title,
            fill=(255, 244, 206, 255),
            shadow=(8, 30, 24, 210),
            stroke_width=2,
            stroke_fill=(22, 68, 54, 240),
        )
        draw_text_centered(
            draw,
            target_w // 2,
            452,
            subtitle,
            f_sub,
            fill=(228, 248, 238, 255),
            shadow=(8, 30, 24, 200),
        )
        canvas.convert("RGB").save(OUT / filename, format="PNG", optimize=True)
        print(f"Saved {filename}")


def build_screenshot_slide(
    raw_path: Path,
    out_path: Path,
    kicker: str,
    headline: str,
    subline: str,
    palette: tuple[tuple[int, int, int], tuple[int, int, int]],
) -> None:
    W, H = 1080, 1920
    bg = vertical_gradient((W, H), palette[0], palette[1]).convert("RGBA")

    # Soft radiant aura behind phone
    glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    gd.ellipse([(90, 400), (990, 1520)], fill=(255, 245, 210, 68))
    gd.ellipse([(220, 120), (860, 480)], fill=(195, 240, 220, 48))
    glow = glow.filter(ImageFilter.GaussianBlur(radius=90))
    bg = Image.alpha_composite(bg, glow)

    # Subtle imperial gold top ornament line
    draw = ImageDraw.Draw(bg)
    f_kicker = load_font(FONT_SANS_BOLD, 28)
    f_head = load_font(FONT_SERIF_BOLD, 62)
    f_sub = load_font(FONT_SANS_REG, 32)

    # Kicker pill
    kb = draw.textbbox((0, 0), kicker, font=f_kicker)
    kw, kh = kb[2] - kb[0], kb[3] - kb[1]
    pill_w = kw + 56
    pill_h = kh + 26
    px0 = (W - pill_w) // 2
    py0 = 74
    draw.rounded_rectangle(
        [(px0, py0), (px0 + pill_w, py0 + pill_h)],
        radius=pill_h // 2,
        fill=(22, 74, 59, 215),
        outline=(220, 182, 92, 235),
        width=3,
    )
    draw.text((px0 + 28, py0 + (pill_h - kh) // 2 - kb[1]), kicker, font=f_kicker, fill=(255, 240, 194, 255))

    # Headline & subline
    draw_text_centered(
        draw,
        W // 2,
        158,
        headline,
        f_head,
        fill=(255, 249, 230, 255),
        shadow=(9, 36, 28, 175),
        stroke_width=2,
        stroke_fill=(18, 60, 48, 220),
    )
    draw_text_centered(
        draw,
        W // 2,
        244,
        subline,
        f_sub,
        fill=(224, 246, 236, 255),
        shadow=(9, 36, 28, 140),
    )

    # Load raw 1080x2400 emulator screenshot and crop cleanly to remove Android status bar + Test Ad banner!
    raw = Image.open(raw_path).convert("RGBA")
    rw, rh = raw.size
    crop_top = int(rh * 0.056)      # below Android status bar (~134px)
    crop_bottom = int(rh * 0.903)   # cleanly includes tool labels while staying above Test Ad banner (~2167px)
    cropped = raw.crop((0, crop_top, rw, crop_bottom))

    # Fit cleanly inside sleek gold-trimmed smartphone frame
    phone_w = 792
    phone_h = int(round(phone_w * cropped.height / cropped.width))
    max_phone_h = 1490
    if phone_h > max_phone_h:
        phone_h = max_phone_h
        phone_w = int(round(phone_h * cropped.width / cropped.height))

    screen_img = cropped.resize((phone_w, phone_h), Image.Resampling.LANCZOS)
    bezel = 20
    frame_w = phone_w + bezel * 2
    frame_h = phone_h + bezel * 2
    fx0 = (W - frame_w) // 2
    fy0 = 338 + max(0, (1520 - frame_h) // 2)

    # Drop shadow behind phone frame
    shadow_layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow_layer)
    sd.rounded_rectangle(
        [(fx0 + 6, fy0 + 24), (fx0 + frame_w + 6, fy0 + frame_h + 24)],
        radius=58,
        fill=(8, 28, 22, 135),
    )
    shadow_layer = shadow_layer.filter(ImageFilter.GaussianBlur(radius=30))
    bg = Image.alpha_composite(bg, shadow_layer)

    # Outer sleek obsidian-jade bezel with antique gold rim
    draw = ImageDraw.Draw(bg)
    draw.rounded_rectangle(
        [(fx0, fy0), (fx0 + frame_w, fy0 + frame_h)],
        radius=56,
        fill=(18, 42, 36, 255),
        outline=(216, 178, 92, 255),
        width=5,
    )

    # Rounded clipped screen paste
    mask = rounded_mask((phone_w, phone_h), radius=40)
    bg.paste(screen_img, (fx0 + bezel, fy0 + bezel), mask)

    out_path.parent.mkdir(parents=True, exist_ok=True)
    bg.convert("RGB").save(out_path, format="PNG", optimize=True)
    print(f"Saved {out_path.relative_to(OUT)}")


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    build_app_icon()
    build_feature_graphics()

    palettes = [
        ((20, 82, 66), (48, 134, 108)),
        ((24, 92, 76), (34, 118, 96)),
        ((26, 78, 72), (62, 128, 112)),
        ((22, 68, 62), (56, 118, 98)),
        ((18, 74, 68), (44, 122, 108)),
        ((26, 86, 68), (64, 138, 108)),
    ]

    slides_en = [
        ("clean_victory_card.png", "3D ARROW PUZZLE", "SLIDE JADE ARROWS", "Clear every path with clever strategy"),
        ("clean_victory.png", "SPIRIT DANCE VFX", "CHAIN FLOW COMBOS", "Unleash Koi Dance, Sword Dance & Fever"),
        ("clean_realms.png", "XIANXIA JOURNEY", "ASCEND 12 REALMS", "Cultivate Qi from Mortal to Immortal"),
        ("clean_armory.png", "PASSIVE RELICS", "FORGE SPIRIT RELICS", "Upgrade Gourd, Compass & Thunder Bell"),
        ("clean_league.png", "WEEKLY COMPETITION", "CLIMB SECT LEAGUES", "Reach Top 5 to rise to Immortal League"),
        ("clean_alchemy.png", "DAILY SANCTUARY", "ALCHEMY & REWARDS", "Spin daily tools, chests & endless stages"),
    ]

    slides_vi = [
        ("clean_victory_card.png", "GIẢI ĐỐ MŨI TÊN 3D", "LƯỚT LINH TIỄN NGỌC", "Khơi thông đạo lộ bằng nước đi tinh tế"),
        ("clean_victory.png", "HIỆU ỨNG TIÊN HIỆP", "LIÊN KÍCH MÚA CÁ CHÉP", "Kích hoạt Kiếm Ý, Múa Cá & Múa Kiếm 3D"),
        ("clean_realms.png", "LỘ TRÌNH TU TIÊN", "ĐỘT PHÁ 12 CẢNH GIỚI", "Tích tụ Linh Khí từ Luyện Khí đến Phi Thăng"),
        ("clean_armory.png", "PHÁP BẢO BỊ ĐỘNG", "RÈN PHÁP BẢO TIÊN GIA", "Nâng cấp Hồ Lô, La Bàn & Chuông Chấn Lôi"),
        ("clean_league.png", "ĐUA TOP HÀNG TUẦN", "TRANH HẠNG 5 BẢNG TUẦN", "Lọt Top 5 thăng cấp lên Tiên Đế Bảng"),
        ("clean_alchemy.png", "PHÚC LỢI MỖI NGÀY", "LÒ LUYỆN ĐAN & QUÀ TẶNG", "Quay miễn phí pháp khí, Linh Thạch & Rương Sao"),
    ]

    for idx, (fname, kicker, head, sub) in enumerate(slides_en, start=1):
        build_screenshot_slide(
            RAW / fname,
            OUT / "screenshots-en" / f"{idx:02d}-jade-glide-en.png",
            kicker,
            head,
            sub,
            palettes[idx - 1],
        )

    for idx, (fname, kicker, head, sub) in enumerate(slides_vi, start=1):
        build_screenshot_slide(
            RAW / fname,
            OUT / "screenshots-vi" / f"{idx:02d}-jade-glide-vi.png",
            kicker,
            head,
            sub,
            palettes[idx - 1],
        )


if __name__ == "__main__":
    main()
