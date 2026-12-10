"""Render 16:9 YouTube (1920x1080) and 9:16 Vertical (1080x1920) CH Play promo trailers with original Xianxia BGM."""
import math
import struct
import subprocess
import wave
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(r"E:\dailuu\10languagesoneword")
ASSETS = ROOT / "play-store-assets"
RAW = ASSETS / "raw-screenshots"
OUT_DIR = ASSETS / "video"
TMP_DIR = OUT_DIR / "_tmp"
FONTS_DIR = Path(r"C:\Windows\Fonts")

FEATURE_CLEAN = ASSETS / "02-feature-graphic-1024x500-clean.png"
ICON_PATH = ASSETS / "01-app-icon-512x512.png"
RAW_VIDEO = RAW / "raw_gameplay_clean.mp4"


def load_font(names: list[str], size: int) -> ImageFont.FreeTypeFont:
    for n in names:
        p = FONTS_DIR / n
        if p.exists():
            return ImageFont.truetype(str(p), size=size)
    return ImageFont.load_default()


F_SERIF = ["timesbd.ttf", "segoeuib.ttf"]
F_SANS_B = ["segoeuib.ttf", "arialbd.ttf"]
F_SANS = ["segoeui.ttf", "arial.ttf"]


def synthesize_xianxia_bgm(wav_path: Path, duration_sec: float = 24.5, sr: int = 44100) -> None:
    """Synthesize warm, click-free, royalty-free Xianxia pentatonic Guzheng + Dizi + Pad soundtrack."""
    n_samples = int(duration_sec * sr)
    left = [0.0] * n_samples
    right = [0.0] * n_samples

    # D major pentatonic: D4, E4, F#4, A4, B4, D5, E5, F#5, A5
    notes = {
        "D3": 146.83, "A3": 220.00, "B3": 246.94,
        "D4": 293.66, "E4": 329.63, "F#4": 369.99, "A4": 440.00, "B4": 493.88,
        "D5": 587.33, "E5": 659.25, "F#5": 739.99, "A5": 880.00,
    }

    # 1) Warm ambient jade pad (D3 + A3 + F#4 subtle breathing chord)
    pad_freqs = [(notes["D3"], 0.14), (notes["A3"], 0.10), (notes["F#4"], 0.06)]
    for i in range(n_samples):
        t = i / sr
        env = min(1.0, t / 1.5) * min(1.0, max(0.0, (duration_sec - t) / 2.0))
        lfo = 0.85 + 0.15 * math.sin(2.0 * math.pi * 0.22 * t)
        val = 0.0
        for f, amp in pad_freqs:
            val += amp * math.sin(2.0 * math.pi * f * t)
        s = val * env * lfo
        left[i] += s * 0.96
        right[i] += s * 1.04

    # 2) Guzheng pentatonic arpeggio plucks (92 BPM -> step = 0.326s)
    step = 60.0 / 92.0 / 2.0
    melody = [
        "D4", "F#4", "A4", "D5", "E5", "D5", "A4", "F#4",
        "B3", "D4", "F#4", "B4", "D5", "B4", "F#4", "D4",
        "A3", "E4", "A4", "E5", "F#5", "E5", "A4", "E4",
        "D4", "A4", "D5", "F#5", "A5", "F#5", "D5", "A4",
    ]
    t_cur = 0.25
    idx = 0
    while t_cur < duration_sec - 1.2:
        freq = notes[melody[idx % len(melody)]]
        dur = 1.6
        pan = 0.5 + 0.24 * math.sin(idx * 0.7)
        amp = 0.20 if (idx % 4 == 0) else 0.14
        start_i = int(t_cur * sr)
        end_i = min(n_samples, start_i + int(dur * sr))
        for i in range(start_i, end_i):
            dt = (i - start_i) / sr
            att = min(1.0, dt / 0.012)
            dec = math.exp(-dt * 3.1)
            # Warm plucked string: fundamental + gentle 2nd & 3rd harmonics
            sig = (
                math.sin(2.0 * math.pi * freq * dt)
                + 0.32 * math.sin(2.0 * math.pi * freq * 2.0 * dt) * math.exp(-dt * 4.5)
                + 0.10 * math.sin(2.0 * math.pi * freq * 3.0 * dt) * math.exp(-dt * 6.5)
            ) * att * dec * amp
            left[i] += sig * (1.0 - pan * 0.45)
            right[i] += sig * (0.55 + pan * 0.45)
        t_cur += step
        idx += 1

    # 3) Singing Dizi bamboo flute long lyrical phrases
    flute_phrases = [
        (2.0, 2.2, "A5"), (4.4, 1.8, "F#5"), (6.5, 2.0, "E5"), (8.7, 2.4, "D5"),
        (12.2, 2.0, "F#5"), (14.4, 1.8, "A5"), (16.5, 2.2, "F#5"), (19.2, 3.2, "D5"),
    ]
    for start_t, dur, n_name in flute_phrases:
        freq = notes[n_name]
        start_i = int(start_t * sr)
        end_i = min(n_samples, start_i + int(dur * sr))
        for i in range(start_i, end_i):
            dt = (i - start_i) / sr
            att = min(1.0, dt / 0.22)
            rel = min(1.0, max(0.0, (dur - dt) / 0.35))
            vib = 1.0 + 0.005 * math.sin(2.0 * math.pi * 5.2 * dt) * min(1.0, dt / 0.4)
            sig = (
                0.78 * math.sin(2.0 * math.pi * freq * vib * dt)
                + 0.22 * math.sin(2.0 * math.pi * freq * 2.0 * vib * dt)
            ) * att * rel * 0.11
            left[i] += sig * 0.92
            right[i] += sig * 1.08

    # Soft peak limit + normalize cleanly to -1.8 dBFS (zero clipping!)
    peak = max(max(abs(x) for x in left), max(abs(x) for x in right), 1e-6)
    gain = 0.80 / peak
    fade_out_samples = int(1.6 * sr)

    wav_path.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(wav_path), "w") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        frames = bytearray()
        for i in range(n_samples):
            fo = 1.0
            if i > n_samples - fade_out_samples:
                fo = max(0.0, (n_samples - i) / fade_out_samples)
            l_val = max(-0.98, min(0.98, left[i] * gain * fo))
            r_val = max(-0.98, min(0.98, right[i] * gain * fo))
            frames.extend(struct.pack("<hh", int(l_val * 32767), int(r_val * 32767)))
        wf.writeframes(bytes(frames))
    print(f"Synthesized soundtrack: {wav_path.name} ({duration_sec:.1f}s)")


def make_gradient(size: tuple[int, int], c1: tuple[int, int, int], c2: tuple[int, int, int]) -> Image.Image:
    w, h = size
    g = Image.new("RGB", (1, h))
    for y in range(h):
        t = y / max(1, h - 1)
        g.putpixel((0, y), tuple(int(c1[k] + (c2[k] - c1[k]) * t) for k in range(3)))
    return g.resize((w, h), Image.Resampling.BILINEAR).convert("RGBA")


def rounded_mask(size: tuple[int, int], radius: int) -> Image.Image:
    m = Image.new("L", size, 0)
    ImageDraw.Draw(m).rounded_rectangle([(0, 0), (size[0] - 1, size[1] - 1)], radius=radius, fill=255)
    return m


def draw_centered(draw: ImageDraw.ImageDraw, cx: int, y: int, text: str, font, fill, stroke=0, sfill=(12, 46, 36, 230)):
    bb = draw.textbbox((0, 0), text, font=font, stroke_width=stroke)
    tw = bb[2] - bb[0]
    x = int(cx - tw / 2)
    draw.text((x, y + 4), text, font=font, fill=(8, 28, 22, 180), stroke_width=stroke, stroke_fill=(8, 28, 22, 180))
    draw.text((x, y), text, font=font, fill=fill, stroke_width=stroke, stroke_fill=sfill)


def build_landscape_cards() -> dict[str, Path]:
    TMP_DIR.mkdir(parents=True, exist_ok=True)
    W, H = 1920, 1080

    # Card 1: Intro Hero Card (1920x1080)
    feat = Image.open(FEATURE_CLEAN).convert("RGBA").resize((W, H), Image.Resampling.LANCZOS)
    scrim = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    sd = ImageDraw.Draw(scrim)
    for y in range(740, H):
        a = int(((y - 740) / (H - 740)) * 185)
        sd.line([(0, y), (W, y)], fill=(12, 46, 36, a))
    intro = Image.alpha_composite(feat, scrim)
    d = ImageDraw.Draw(intro)
    draw_centered(d, W // 2, 795, "JADE GLIDE: ARROW PUZZLE", load_font(F_SERIF, 88), (255, 245, 206, 255), stroke=3)
    draw_centered(d, W // 2, 912, "LINH TIỄN ĐỘT PHÁ  ·  SLIDE JADE ARROWS · ASCEND 12 REALMS", load_font(F_SANS_B, 34), (228, 248, 238, 255))
    intro_p = TMP_DIR / "land_intro.png"
    intro.convert("RGB").save(intro_p)

    # Card 2: Gameplay Stage Backdrop (1920x1080) — phone video overlays on left (x=150..650), rich feature callouts on right
    bg = make_gradient((W, H), (16, 70, 56), (44, 126, 102))
    glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(glow).ellipse([(80, 40), (880, 1040)], fill=(255, 244, 204, 58))
    glow = glow.filter(ImageFilter.GaussianBlur(radius=95))
    bg = Image.alpha_composite(bg, glow)
    d = ImageDraw.Draw(bg)

    # Sleek gold-rimmed phone shell positioned at x=190, y=54 (inner video slot: 486x924 -> x=206, y=70)
    d.rounded_rectangle([(190, 54), (708, 1026)], radius=48, fill=(14, 38, 32, 255), outline=(222, 184, 96, 255), width=6)

    # Right editorial callout panel
    rx = 1320
    draw_centered(d, rx, 175, "LIVE 3D GAMEPLAY", load_font(F_SANS_B, 30), (255, 234, 168, 255))
    draw_centered(d, rx, 238, "SLIDE & UNLOCK", load_font(F_SERIF, 74), (255, 250, 232, 255), stroke=2)
    draw_centered(d, rx, 330, "EVERY PATH", load_font(F_SERIF, 74), (255, 238, 178, 255), stroke=2)

    bullets = [
        ("100+ Handcrafted & Endless 3D Stages", "Lối chơi lướt mũi tên ngọc sắc nét"),
        ("Koi Fish Dance & Flying Sword Combos", "Hiệu ứng múa cá chép & kiếm trận 3D"),
        ("4 Sanctuary Tools & Spirit Relics", "4 vật phẩm hỗ trợ & 3 Pháp Bảo tiên gia"),
    ]
    by = 485
    f_b1 = load_font(F_SANS_B, 34)
    f_b2 = load_font(F_SANS, 26)
    for b_en, b_vi in bullets:
        d.rounded_rectangle([(850, by), (1790, by + 124)], radius=24, fill=(14, 54, 44, 195), outline=(212, 174, 88, 190), width=2)
        d.ellipse([(884, by + 44), (918, by + 78)], fill=(238, 196, 98, 255))
        d.text((942, by + 22), b_en, font=f_b1, fill=(255, 248, 224, 255))
        d.text((942, by + 68), b_vi, font=f_b2, fill=(208, 238, 226, 255))
        by += 152

    gameplay_bg_p = TMP_DIR / "land_gameplay_bg.png"
    bg.convert("RGB").save(gameplay_bg_p)

    # Card 3: 3-Screen Showcase Montage (Realms + Armory + Weekly League)
    m_bg = make_gradient((W, H), (18, 76, 62), (48, 132, 108))
    d = ImageDraw.Draw(m_bg)
    draw_centered(d, W // 2, 46, "12 REALMS · SPIRIT RELICS · WEEKLY LEAGUE", load_font(F_SERIF, 58), (255, 247, 214, 255), stroke=2)
    draw_centered(d, W // 2, 122, "Tu luyện 12 Cảnh Giới · Rèn Pháp Bảo · Tranh Top 5 Tiên Đế Bảng", load_font(F_SANS_B, 30), (218, 244, 232, 255))

    showcase_files = [
        (RAW / "clean_realms.png", 170),
        (RAW / "clean_armory.png", 745),
        (RAW / "clean_league.png", 1320),
    ]
    cw, ch = 430, 815
    for sp, x0 in showcase_files:
        raw = Image.open(sp).convert("RGBA")
        crop = raw.crop((0, int(raw.height * 0.056), raw.width, int(raw.height * 0.903)))
        scr = crop.resize((cw - 24, ch - 24), Image.Resampling.LANCZOS)
        d.rounded_rectangle([(x0, 198), (x0 + cw, 198 + ch)], radius=38, fill=(14, 38, 32, 255), outline=(220, 182, 92, 255), width=4)
        m_bg.paste(scr, (x0 + 12, 198 + 12), rounded_mask((cw - 24, ch - 24), 28))
    montage_p = TMP_DIR / "land_montage.png"
    m_bg.convert("RGB").save(montage_p)

    # Card 4: CTA Outro Card (1920x1080)
    outro = make_gradient((W, H), (16, 66, 54), (36, 110, 88))
    glow2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(glow2).ellipse([(540, 80), (1380, 860)], fill=(255, 238, 178, 72))
    glow2 = glow2.filter(ImageFilter.GaussianBlur(radius=90))
    outro = Image.alpha_composite(outro, glow2)
    icon = Image.open(ICON_PATH).convert("RGBA").resize((330, 330), Image.Resampling.LANCZOS)
    ix = (W - 330) // 2
    outro.paste(icon, (ix, 145), rounded_mask((330, 330), 68))
    d = ImageDraw.Draw(outro)
    d.rounded_rectangle([(ix, 145), (ix + 330, 475)], radius=68, outline=(238, 200, 108, 255), width=6)
    draw_centered(d, W // 2, 520, "JADE GLIDE: ARROW PUZZLE", load_font(F_SERIF, 76), (255, 248, 218, 255), stroke=3)
    draw_centered(d, W // 2, 622, "Linh Tiễn Đột Phá  ·  12 Languages  ·  Relaxing Xianxia Soundtrack", load_font(F_SANS, 34), (222, 246, 236, 255))
    # CTA Button pill
    d.rounded_rectangle([(620, 742), (1300, 862)], radius=60, fill=(224, 172, 66, 255), outline=(255, 240, 190, 255), width=4)
    draw_centered(d, W // 2, 774, "PLAY FREE ON GOOGLE PLAY", load_font(F_SANS_B, 42), (20, 44, 34, 255), stroke=0)
    outro_p = TMP_DIR / "land_outro.png"
    outro.convert("RGB").save(outro_p)

    return {
        "intro": intro_p,
        "gameplay_bg": gameplay_bg_p,
        "montage": montage_p,
        "outro": outro_p,
    }


def build_vertical_cards() -> dict[str, Path]:
    W, H = 1080, 1920
    # Intro from full-screen splash
    sp = Image.open(RAW / "clean_splash.png").convert("RGBA")
    sp_crop = sp.crop((0, int(sp.height * 0.05), sp.width, int(sp.height * 0.96))).resize((W, H), Image.Resampling.LANCZOS)
    scrim = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    sd = ImageDraw.Draw(scrim)
    for y in range(1400, H):
        a = int(((y - 1400) / (H - 1400)) * 205)
        sd.line([(0, y), (W, y)], fill=(12, 46, 36, a))
    v_intro = Image.alpha_composite(sp_crop, scrim)
    d = ImageDraw.Draw(v_intro)
    draw_centered(d, W // 2, 1510, "JADE GLIDE", load_font(F_SERIF, 96), (255, 246, 210, 255), stroke=3)
    draw_centered(d, W // 2, 1632, "ARROW PUZZLE · LINH TIỄN ĐỘT PHÁ", load_font(F_SANS_B, 34), (228, 248, 238, 255))
    v_intro_p = TMP_DIR / "vert_intro.png"
    v_intro.convert("RGB").save(v_intro_p)

    # Vertical gameplay backdrop (video slot: 800x1520 at x=140, y=318)
    v_bg = make_gradient((W, H), (16, 70, 56), (44, 126, 102))
    d = ImageDraw.Draw(v_bg)
    draw_centered(d, W // 2, 74, "SLIDE JADE ARROWS", load_font(F_SERIF, 68), (255, 248, 220, 255), stroke=2)
    draw_centered(d, W // 2, 166, "Chain Combos · Unleash Koi & Sword Dance", load_font(F_SANS_B, 32), (222, 246, 236, 255))
    d.rounded_rectangle([(124, 302), (956, 1854)], radius=52, fill=(14, 38, 32, 255), outline=(222, 184, 96, 255), width=6)
    v_bg_p = TMP_DIR / "vert_gameplay_bg.png"
    v_bg.convert("RGB").save(v_bg_p)

    # Vertical Outro CTA
    v_out = make_gradient((W, H), (16, 66, 54), (38, 114, 92))
    icon = Image.open(ICON_PATH).convert("RGBA").resize((360, 360), Image.Resampling.LANCZOS)
    v_out.paste(icon, (360, 420), rounded_mask((360, 360), 74))
    d = ImageDraw.Draw(v_out)
    d.rounded_rectangle([(360, 420), (720, 780)], radius=74, outline=(238, 200, 108, 255), width=6)
    draw_centered(d, W // 2, 850, "JADE GLIDE", load_font(F_SERIF, 88), (255, 248, 218, 255), stroke=3)
    draw_centered(d, W // 2, 965, "ARROW PUZZLE · 12 REALMS", load_font(F_SANS_B, 36), (224, 246, 236, 255))
    d.rounded_rectangle([(165, 1140), (915, 1268)], radius=64, fill=(224, 172, 66, 255), outline=(255, 240, 190, 255), width=4)
    draw_centered(d, W // 2, 1178, "DOWNLOAD ON GOOGLE PLAY", load_font(F_SANS_B, 42), (20, 44, 34, 255))
    v_out_p = TMP_DIR / "vert_outro.png"
    v_out.convert("RGB").save(v_out_p)

    return {"intro": v_intro_p, "gameplay_bg": v_bg_p, "outro": v_out_p}


def run_ffmpeg(args: list[str]) -> None:
    cmd = ["ffmpeg", "-y", "-hide_banner", "-loglevel", "warning", *args]
    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode != 0:
        raise RuntimeError(f"ffmpeg failed:\n{res.stderr}")


def render_trailers() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    bgm_24 = TMP_DIR / "xianxia_bgm_24s.wav"
    bgm_20 = TMP_DIR / "xianxia_bgm_20s.wav"
    synthesize_xianxia_bgm(bgm_24, duration_sec=24.0)
    synthesize_xianxia_bgm(bgm_20, duration_sec=20.0)

    lc = build_landscape_cards()
    vc = build_vertical_cards()

    # 1) 16:9 YouTube Promo Trailer (1920x1080, 24s)
    # Segment A (4s): Intro card subtle zoom-in
    seg_a = TMP_DIR / "land_a.mp4"
    run_ffmpeg([
        "-loop", "1", "-t", "4", "-i", str(lc["intro"]),
        "-vf", "scale=1920:1080,fade=t=in:st=0:d=0.45,fade=t=out:st=3.55:d=0.45,format=yuv420p",
        "-r", "30", "-c:v", "libx264", "-preset", "medium", "-crf", "20", str(seg_a),
    ])

    # Segment B (11s): Real recorded gameplay cropped clean (no status bar / no test ad!) overlaid in phone shell
    seg_b = TMP_DIR / "land_b.mp4"
    run_ffmpeg([
        "-loop", "1", "-t", "11", "-i", str(lc["gameplay_bg"]),
        "-t", "11", "-i", str(RAW_VIDEO),
        "-filter_complex",
        "[1:v]crop=1080:2032:0:134,scale=486:940:flags=lanczos,fps=30[phone];"
        "[0:v][phone]overlay=206:70:shortest=1,fade=t=in:st=0:d=0.4,fade=t=out:st=10.6:d=0.4,format=yuv420p[out]",
        "-map", "[out]", "-r", "30", "-c:v", "libx264", "-preset", "medium", "-crf", "20", str(seg_b),
    ])

    # Segment C (5s): 3-Screen Showcase Montage (Realms, Armory, League)
    seg_c = TMP_DIR / "land_c.mp4"
    run_ffmpeg([
        "-loop", "1", "-t", "5", "-i", str(lc["montage"]),
        "-vf", "scale=1920:1080,fade=t=in:st=0:d=0.4,fade=t=out:st=4.6:d=0.4,format=yuv420p",
        "-r", "30", "-c:v", "libx264", "-preset", "medium", "-crf", "20", str(seg_c),
    ])

    # Segment D (4s): End CTA Card
    seg_d = TMP_DIR / "land_d.mp4"
    run_ffmpeg([
        "-loop", "1", "-t", "4", "-i", str(lc["outro"]),
        "-vf", "scale=1920:1080,fade=t=in:st=0:d=0.4,fade=t=out:st=3.5:d=0.5,format=yuv420p",
        "-r", "30", "-c:v", "libx264", "-preset", "medium", "-crf", "20", str(seg_d),
    ])

    concat_land = TMP_DIR / "concat_land.txt"
    concat_land.write_text(
        f"file '{seg_a.as_posix()}'\nfile '{seg_b.as_posix()}'\nfile '{seg_c.as_posix()}'\nfile '{seg_d.as_posix()}'\n",
        encoding="utf-8",
    )
    out_16x9 = OUT_DIR / "jade-glide-trailer-16x9-youtube.mp4"
    run_ffmpeg([
        "-f", "concat", "-safe", "0", "-i", str(concat_land),
        "-i", str(bgm_24),
        "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart",
        str(out_16x9),
    ])
    print(f"Rendered 16:9 YouTube Trailer: {out_16x9} ({out_16x9.stat().st_size // 1024} KB)")

    # 2) 9:16 Vertical Promo Trailer (1080x1920, 20s) for Shorts / TikTok / Google UAC
    va = TMP_DIR / "vert_a.mp4"
    run_ffmpeg([
        "-loop", "1", "-t", "3", "-i", str(vc["intro"]),
        "-vf", "scale=1080:1920,fade=t=in:st=0:d=0.35,fade=t=out:st=2.65:d=0.35,format=yuv420p",
        "-r", "30", "-c:v", "libx264", "-preset", "medium", "-crf", "21", str(va),
    ])
    vb = TMP_DIR / "vert_b.mp4"
    run_ffmpeg([
        "-loop", "1", "-t", "10", "-i", str(vc["gameplay_bg"]),
        "-t", "10", "-i", str(RAW_VIDEO),
        "-filter_complex",
        "[1:v]crop=1080:2032:0:134,scale=800:1520:flags=lanczos,fps=30[phone];"
        "[0:v][phone]overlay=140:318:shortest=1,fade=t=in:st=0:d=0.35,fade=t=out:st=9.65:d=0.35,format=yuv420p[out]",
        "-map", "[out]", "-r", "30", "-c:v", "libx264", "-preset", "medium", "-crf", "21", str(vb),
    ])
    vc_slide = TMP_DIR / "vert_c.mp4"
    run_ffmpeg([
        "-loop", "1", "-t", "3.5", "-i", str(ASSETS / "screenshots-vi" / "03-jade-glide-vi.png"),
        "-vf", "scale=1080:1920,fade=t=in:st=0:d=0.35,fade=t=out:st=3.15:d=0.35,format=yuv420p",
        "-r", "30", "-c:v", "libx264", "-preset", "medium", "-crf", "21", str(vc_slide),
    ])
    vd = TMP_DIR / "vert_d.mp4"
    run_ffmpeg([
        "-loop", "1", "-t", "3.5", "-i", str(vc["outro"]),
        "-vf", "scale=1080:1920,fade=t=in:st=0:d=0.35,fade=t=out:st=3.0:d=0.5,format=yuv420p",
        "-r", "30", "-c:v", "libx264", "-preset", "medium", "-crf", "21", str(vd),
    ])

    concat_vert = TMP_DIR / "concat_vert.txt"
    concat_vert.write_text(
        f"file '{va.as_posix()}'\nfile '{vb.as_posix()}'\nfile '{vc_slide.as_posix()}'\nfile '{vd.as_posix()}'\n",
        encoding="utf-8",
    )
    out_9x16 = OUT_DIR / "jade-glide-trailer-9x16-vertical.mp4"
    run_ffmpeg([
        "-f", "concat", "-safe", "0", "-i", str(concat_vert),
        "-i", str(bgm_20),
        "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart",
        str(out_9x16),
    ])
    print(f"Rendered 9:16 Vertical Trailer: {out_9x16} ({out_9x16.stat().st_size // 1024} KB)")

    # Extract 2 preview frames from rendered 16:9 trailer to visually verify our video output!
    run_ffmpeg(["-ss", "6.5", "-i", str(out_16x9), "-vframes", "1", str(TMP_DIR / "preview_16x9_gameplay.png")])
    run_ffmpeg(["-ss", "17.0", "-i", str(out_16x9), "-vframes", "1", str(TMP_DIR / "preview_16x9_montage.png")])
    run_ffmpeg(["-ss", "21.5", "-i", str(out_16x9), "-vframes", "1", str(TMP_DIR / "preview_16x9_outro.png")])
    print("Extracted video QA preview frames.")


if __name__ == "__main__":
    render_trailers()
