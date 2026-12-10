"""Render dramatic, beat-synced 16:9 YouTube (26s) and 9:16 Vertical (22s) CH Play trailers
with GPU-captured smooth 3D gameplay, golden flash transitions, Ken Burns motion, and cinematic Xianxia drum + SFX score."""
import subprocess
import wave
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(r"E:\dailuu\10languagesoneword")
ASSETS = ROOT / "play-store-assets"
RAW = ASSETS / "raw-screenshots"
GPU_CLIPS = RAW / "gpu-clips"
OUT_DIR = ASSETS / "video"
TMP_DIR = OUT_DIR / "_tmp_v2"
FONTS_DIR = Path(r"C:\Windows\Fonts")

FEATURE_CLEAN = ASSETS / "02-feature-graphic-1024x500-clean.png"
ICON_PATH = ASSETS / "01-app-icon-512x512.png"
CLIP_FLOW = GPU_CLIPS / "clip3_stage3_flow.webm"
CLIP_BOSS = GPU_CLIPS / "clip2_boss_clash.webm"


def load_font(names: list[str], size: int) -> ImageFont.FreeTypeFont:
    for n in names:
        p = FONTS_DIR / n
        if p.exists():
            return ImageFont.truetype(str(p), size=size)
    return ImageFont.load_default()


F_SERIF = ["timesbd.ttf", "segoeuib.ttf"]
F_SANS_B = ["segoeuib.ttf", "arialbd.ttf"]
F_SANS = ["segoeui.ttf", "arial.ttf"]


# =============================================================================
# 1. CINEMATIC XIANXIA ACTION-PUZZLE SOUNDTRACK + BEAT-SYNCED SFX (48 kHz)
# =============================================================================
def add_stereo(L: np.ndarray, R: np.ndarray, start_s: float, sig: np.ndarray, sr: int, gain: float = 1.0, pan: float = 0.0) -> None:
    """Mix mono signal into stereo buffers with constant-power pan (-1..+1)."""
    idx0 = int(round(start_s * sr))
    if idx0 >= len(L) or idx0 + len(sig) <= 0:
        return
    src0 = max(0, -idx0)
    dst0 = max(0, idx0)
    n = min(len(sig) - src0, len(L) - dst0)
    if n <= 0:
        return
    angle = (pan + 1.0) * 0.25 * np.pi
    gl = gain * np.cos(angle)
    gr = gain * np.sin(angle)
    chunk = sig[src0 : src0 + n]
    L[dst0 : dst0 + n] += chunk * gl
    R[dst0 : dst0 + n] += chunk * gr


def synth_taiko(sr: int, pitch_hz: float = 62.0, dur: float = 0.55, punch: float = 1.0) -> np.ndarray:
    t = np.arange(int(dur * sr)) / sr
    # Pitch drops swiftly from 2.4x to base pitch -> chest-thumping Taiko boom
    freq_env = pitch_hz * (1.0 + 1.45 * np.exp(-t * 26.0))
    phase = 2.0 * np.pi * np.cumsum(freq_env) / sr
    body = np.sin(phase) * np.exp(-t * 6.2)
    sub = np.sin(2.0 * np.pi * (pitch_hz * 0.72) * t) * np.exp(-t * 4.2) * 0.55
    # Tight leather attack click
    rng = np.random.default_rng(int(pitch_hz * 100))
    noise = rng.standard_normal(len(t))
    slap = noise * np.exp(-t * 75.0) * 0.35
    sig = (body + sub + slap) * np.minimum(1.0, t / 0.004)
    return np.tanh(sig * 1.4) * punch


def synth_woodblock(sr: int, freq: float = 920.0) -> np.ndarray:
    t = np.arange(int(0.09 * sr)) / sr
    sig = (np.sin(2.0 * np.pi * freq * t) + 0.45 * np.sin(2.0 * np.pi * freq * 2.13 * t)) * np.exp(-t * 48.0)
    return sig * np.minimum(1.0, t / 0.002)


def synth_gong(sr: int, base_hz: float = 146.83, dur: float = 2.8) -> np.ndarray:
    t = np.arange(int(dur * sr)) / sr
    ratios = [1.0, 1.41, 1.98, 2.57, 3.31, 4.18]
    amps = [0.45, 0.32, 0.25, 0.18, 0.12, 0.08]
    decays = [1.1, 1.4, 1.9, 2.4, 3.2, 4.1]
    sig = np.zeros_like(t)
    for r, a, d in zip(ratios, amps, decays):
        sig += a * np.sin(2.0 * np.pi * (base_hz * r) * t) * np.exp(-t * d)
    # Shimmer swell
    swell = 0.8 + 0.2 * np.sin(2.0 * np.pi * 4.5 * t)
    att = np.minimum(1.0, t / 0.015)
    return sig * swell * att


def synth_pluck(sr: int, freq: float, dur: float = 1.15, bright: float = 0.45) -> np.ndarray:
    t = np.arange(int(dur * sr)) / sr
    att = np.minimum(1.0, t / 0.006)
    sig = (
        np.sin(2.0 * np.pi * freq * t) * np.exp(-t * 3.2)
        + bright * np.sin(2.0 * np.pi * freq * 2.0 * t) * np.exp(-t * 5.8)
        + (bright * 0.45) * np.sin(2.0 * np.pi * freq * 3.0 * t) * np.exp(-t * 8.5)
        + (bright * 0.2) * np.sin(2.0 * np.pi * freq * 4.0 * t) * np.exp(-t * 12.0)
    )
    return sig * att


def synth_flute(sr: int, freq: float, dur: float = 1.4) -> np.ndarray:
    t = np.arange(int(dur * sr)) / sr
    att = np.minimum(1.0, t / 0.14)
    rel = np.minimum(1.0, np.maximum(0.0, (dur - t) / 0.22))
    vib = 1.0 + 0.0065 * np.sin(2.0 * np.pi * 5.6 * t) * np.minimum(1.0, t / 0.25)
    phase = 2.0 * np.pi * np.cumsum(freq * vib) / sr
    sig = 0.78 * np.sin(phase) + 0.22 * np.sin(2.0 * phase) + 0.06 * np.sin(3.0 * phase)
    return sig * att * rel


def synth_sword_whoosh(sr: int, dur: float = 0.34, rise: bool = True) -> np.ndarray:
    t = np.arange(int(dur * sr)) / sr
    f0, f1 = (320.0, 2100.0) if rise else (1800.0, 380.0)
    f = f0 + (f1 - f0) * (t / dur) ** 1.4
    phase = 2.0 * np.pi * np.cumsum(f) / sr
    rng = np.random.default_rng(42 if rise else 99)
    air = rng.standard_normal(len(t)) * 0.22
    env = np.sin(np.pi * t / dur) ** 1.2
    return (0.55 * np.sin(phase) + air) * env


def synth_jade_chime(sr: int, freq: float = 1174.66) -> np.ndarray:
    t = np.arange(int(0.45 * sr)) / sr
    sig = (
        np.sin(2.0 * np.pi * freq * t) * np.exp(-t * 7.5)
        + 0.45 * np.sin(2.0 * np.pi * freq * 2.76 * t) * np.exp(-t * 14.0)
    )
    return sig * np.minimum(1.0, t / 0.003)


def synth_riser(sr: int, dur: float = 1.2) -> np.ndarray:
    t = np.arange(int(dur * sr)) / sr
    u = t / dur
    f = 180.0 * (8.5 ** u)
    phase = 2.0 * np.pi * np.cumsum(f) / sr
    rng = np.random.default_rng(777)
    shimmer = rng.standard_normal(len(t)) * 0.25
    env = (u ** 2.2) * np.minimum(1.0, (dur - t) / 0.04)
    return (0.45 * np.sin(phase) + shimmer) * env


def build_cinematic_score(wav_path: Path, duration: float, cut_times: list[float], cta_time: float, sr: int = 48000) -> None:
    """Compose dramatic 128 BPM Xianxia action-puzzle trailer score synced to exact visual cuts."""
    n = int(round(duration * sr))
    L = np.zeros(n, dtype=np.float64)
    R = np.zeros(n, dtype=np.float64)

    # D minor / D pentatonic dramatic scale (heroic Xianxia battle + puzzle energy)
    N = {
        "D2": 73.42, "A2": 110.00, "C3": 130.81, "D3": 146.83, "F3": 174.61, "G3": 196.00, "A3": 220.00,
        "C4": 261.63, "D4": 293.66, "E4": 329.63, "F4": 349.23, "G4": 392.00, "A4": 440.00, "C5": 523.25,
        "D5": 587.33, "E5": 659.25, "F5": 698.46, "G5": 783.99, "A5": 880.00, "C6": 1046.50, "D6": 1174.66,
    }

    # 1) Epic Warm Low Drone / Pad across the entire trailer
    t_all = np.arange(n) / sr
    pad_env = np.minimum(1.0, t_all / 0.6) * np.minimum(1.0, np.maximum(0.0, (duration - t_all) / 1.4))
    pad = (
        0.16 * np.sin(2.0 * np.pi * N["D2"] * t_all)
        + 0.12 * np.sin(2.0 * np.pi * N["A2"] * t_all)
        + 0.08 * np.sin(2.0 * np.pi * N["D3"] * t_all)
    ) * pad_env * (0.88 + 0.12 * np.sin(2.0 * np.pi * 0.5 * t_all))
    L += pad * 0.95
    R += pad * 1.05

    # 2) Opening Hook Impact (0.04s): Massive Taiko + Bronze Gong + Guzheng Glissando sweep!
    add_stereo(L, R, 0.04, synth_taiko(sr, 54.0, 0.85, 1.0), sr, gain=0.85, pan=0.0)
    add_stereo(L, R, 0.06, synth_gong(sr, N["D3"], 2.8), sr, gain=0.45, pan=0.0)
    gliss = ["D4", "F4", "G4", "A4", "C5", "D5", "F5", "G5", "A5", "C6", "D6"]
    for i, note in enumerate(gliss):
        add_stereo(L, R, 0.35 + i * 0.075, synth_pluck(sr, N[note], 1.1, 0.55), sr, gain=0.28, pan=-0.5 + i * 0.1)

    # Pre-drop riser into gameplay start (cut_times[0])
    drop0 = cut_times[0]
    add_stereo(L, R, max(0.2, drop0 - 1.05), synth_riser(sr, 1.05), sr, gain=0.42, pan=0.0)

    # 3) Driving 128 BPM Action-Puzzle Pulse from drop0 -> cta_time
    beat = 60.0 / 128.0  # 0.46875s per beat
    half_beat = beat / 2.0

    # Syncopated Taiko + Woodblock percussion engine
    t_cur = drop0
    step_i = 0
    while t_cur < cta_time - 0.15:
        bar_pos = step_i % 8
        in_climax = t_cur >= cut_times[-1] - 0.1  # Fast showcase double-time rolls!
        if bar_pos == 0:
            add_stereo(L, R, t_cur, synth_taiko(sr, 56.0, 0.50, 1.0), sr, gain=0.72, pan=0.0)
        elif bar_pos == 3:
            add_stereo(L, R, t_cur, synth_taiko(sr, 68.0, 0.36, 0.85), sr, gain=0.52, pan=-0.22)
        elif bar_pos == 4:
            add_stereo(L, R, t_cur, synth_taiko(sr, 58.0, 0.45, 0.92), sr, gain=0.66, pan=0.18)
        elif bar_pos == 6:
            add_stereo(L, R, t_cur, synth_taiko(sr, 76.0, 0.30, 0.80), sr, gain=0.48, pan=-0.15)
        elif in_climax and bar_pos in (2, 5, 7):
            # Energetic Taiko double-time roll during rapid showcase cuts!
            add_stereo(L, R, t_cur, synth_taiko(sr, 84.0, 0.22, 0.7), sr, gain=0.38, pan=0.28 if bar_pos % 2 else -0.28)

        # Crisp rhythmic woodblock accents
        if bar_pos in (2, 6) or (in_climax and bar_pos % 2 == 1):
            add_stereo(L, R, t_cur, synth_woodblock(sr, 960.0 if bar_pos == 2 else 1180.0), sr, gain=0.22, pan=0.32 if bar_pos == 2 else -0.32)

        t_cur += half_beat
        step_i += 1

    # Energetic Guzheng / Pipa heroic ostinato riff (eighth-note bounce)
    riff = [
        "D4", "A4", "F4", "A4", "G4", "A4", "C5", "A4",
        "D4", "A4", "F4", "A4", "G4", "F4", "E4", "C4",
        "C4", "G4", "E4", "G4", "A4", "G4", "C5", "G4",
        "A3", "E4", "A4", "C5", "D5", "C5", "A4", "G4",
    ]
    t_cur = drop0
    idx = 0
    while t_cur < cta_time - 0.1:
        note = riff[idx % len(riff)]
        accent = 0.30 if (idx % 4 == 0) else 0.19
        pan = -0.35 if (idx % 2 == 0) else 0.35
        add_stereo(L, R, t_cur, synth_pluck(sr, N[note], 0.55, 0.62), sr, gain=accent, pan=pan)
        t_cur += half_beat
        idx += 1

    # Soaring Heroic Bamboo Flute (Dizi) Melody across Gameplay & Boss Battle
    flute_notes = [
        (drop0 + 0.0, 1.2, "A5"), (drop0 + 1.35, 0.7, "C6"), (drop0 + 2.1, 1.3, "D6"),
        (drop0 + 3.6, 0.8, "C6"), (drop0 + 4.45, 1.3, "A5"),
        (cut_times[1] + 0.1, 1.4, "D6"), (cut_times[1] + 1.6, 0.9, "C6"), (cut_times[1] + 2.6, 1.2, "A5"),
        (cut_times[1] + 3.9, 0.9, "G5"), (cut_times[1] + 4.9, 1.4, "A5"),
    ]
    for st, dur_n, nn in flute_notes:
        if st < cta_time - 0.4:
            add_stereo(L, R, st, synth_flute(sr, N[nn], dur_n), sr, gain=0.22, pan=0.08)

    # 4) Beat-Synced Tactile Gameplay SFX (Jade Chime Combos + Sword Slashes!)
    combo_ladder = ["D5", "E5", "G5", "A5", "C6", "D6"]
    # Flow gameplay combo pops
    for i, nn in enumerate(combo_ladder):
        t_hit = drop0 + 0.85 + i * 0.68
        if t_hit < cut_times[1] - 0.3:
            add_stereo(L, R, t_hit, synth_jade_chime(sr, N[nn]), sr, gain=0.24, pan=-0.3 + i * 0.12)
    add_stereo(L, R, drop0 + 2.55, synth_sword_whoosh(sr, 0.34, rise=True), sr, gain=0.32, pan=-0.2)
    add_stereo(L, R, drop0 + 4.35, synth_sword_whoosh(sr, 0.36, rise=False), sr, gain=0.34, pan=0.2)

    # Boss Clash dramatic sword slashes & combo chimes
    boss_t = cut_times[1]
    for i, nn in enumerate(combo_ladder):
        t_hit = boss_t + 0.95 + i * 0.78
        if t_hit < cut_times[2] - 0.3:
            add_stereo(L, R, t_hit, synth_jade_chime(sr, N[nn]), sr, gain=0.25, pan=0.3 - i * 0.12)
    add_stereo(L, R, boss_t + 2.2, synth_sword_whoosh(sr, 0.38, rise=True), sr, gain=0.38, pan=0.0)
    add_stereo(L, R, boss_t + 4.5, synth_sword_whoosh(sr, 0.38, rise=False), sr, gain=0.38, pan=0.0)

    # 5) Monumental Cut-Synced Drum Impacts + Whooshes on EVERY Scene Transition!
    for ci, ct in enumerate(cut_times):
        add_stereo(L, R, max(0.0, ct - 0.22), synth_sword_whoosh(sr, 0.28, rise=True), sr, gain=0.34, pan=0.0)
        add_stereo(L, R, ct, synth_taiko(sr, 52.0 if ci < 2 else 64.0, 0.75, 1.0), sr, gain=0.88, pan=0.0)
        if ci == 1:  # Boss Entry Gong!
            add_stereo(L, R, ct + 0.02, synth_gong(sr, N["A2"] * 1.5, 2.2), sr, gain=0.36, pan=0.0)

    # 6) Grand Finale Riser -> CTA Imperial Gong + Golden Chord Resolve!
    add_stereo(L, R, max(0.0, cta_time - 0.95), synth_riser(sr, 0.95), sr, gain=0.48, pan=0.0)
    add_stereo(L, R, cta_time, synth_taiko(sr, 50.0, 1.1, 1.0), sr, gain=0.92, pan=0.0)
    add_stereo(L, R, cta_time + 0.02, synth_gong(sr, N["D3"], 3.2), sr, gain=0.52, pan=0.0)
    for i, nn in enumerate(["D4", "A4", "D5", "F#5" if False else "A5", "D6"]):
        add_stereo(L, R, cta_time + 0.06 + i * 0.06, synth_pluck(sr, N[nn], 2.2, 0.5), sr, gain=0.30, pan=-0.4 + i * 0.2)
    add_stereo(L, R, cta_time + 0.25, synth_jade_chime(sr, N["D6"]), sr, gain=0.28, pan=0.0)

    # Mastering stage: gentle warm saturation + clean peak normalization to -1.2 dBFS + smooth fade out
    L = np.tanh(L * 0.85)
    R = np.tanh(R * 0.85)
    peak = max(float(np.max(np.abs(L))), float(np.max(np.abs(R))), 1e-6)
    gain = 0.87 / peak
    L *= gain
    R *= gain

    fade_n = int(0.8 * sr)
    fade = np.linspace(1.0, 0.0, fade_n)
    L[-fade_n:] *= fade
    R[-fade_n:] *= fade

    interleaved = np.empty(n * 2, dtype=np.int16)
    interleaved[0::2] = np.clip(L * 32767.0, -32767, 32767).astype(np.int16)
    interleaved[1::2] = np.clip(R * 32767.0, -32767, 32767).astype(np.int16)

    wav_path.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(wav_path), "w") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        wf.writeframes(interleaved.tobytes())
    print(f"Synthesized cinematic score: {wav_path.name} ({duration:.1f}s @ 48kHz)")


# =============================================================================
# 2. VISUAL CARD BUILDERS (DYNAMIC HIGH-CONTRAST EDITORIAL COMPOSITIONS)
# =============================================================================
def make_gradient(size: tuple[int, int], c1: tuple[int, int, int], c2: tuple[int, int, int]) -> Image.Image:
    w, h = size
    arr = np.zeros((h, 1, 3), dtype=np.uint8)
    for k in range(3):
        arr[:, 0, k] = np.linspace(c1[k], c2[k], h).astype(np.uint8)
    return Image.fromarray(arr, mode="RGB").resize((w, h), Image.Resampling.BILINEAR).convert("RGBA")


def rounded_mask(size: tuple[int, int], radius: int) -> Image.Image:
    m = Image.new("L", size, 0)
    ImageDraw.Draw(m).rounded_rectangle([(0, 0), (size[0] - 1, size[1] - 1)], radius=radius, fill=255)
    return m


def draw_centered(draw: ImageDraw.ImageDraw, cx: int, y: int, text: str, font, fill, stroke=0, sfill=(10, 38, 30, 240)):
    bb = draw.textbbox((0, 0), text, font=font, stroke_width=stroke)
    tw = bb[2] - bb[0]
    x = int(cx - tw / 2)
    draw.text((x, y + 5), text, font=font, fill=(6, 22, 18, 195), stroke_width=stroke, stroke_fill=(6, 22, 18, 195))
    draw.text((x, y), text, font=font, fill=fill, stroke_width=stroke, stroke_fill=sfill)


def build_landscape_assets() -> dict[str, Path]:
    TMP_DIR.mkdir(parents=True, exist_ok=True)
    W, H = 1920, 1080

    # 1. Hook Intro Card (oversampled cleanly for smooth zoompan)
    feat = Image.open(FEATURE_CLEAN).convert("RGBA").resize((W, H), Image.Resampling.LANCZOS)
    scrim = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    sd = ImageDraw.Draw(scrim)
    for y in range(690, H):
        a = int(((y - 690) / (H - 690)) * 210)
        sd.line([(0, y), (W, y)], fill=(10, 38, 30, a))
    intro = Image.alpha_composite(feat, scrim)
    d = ImageDraw.Draw(intro)
    draw_centered(d, W // 2, 745, "JADE GLIDE: ARROW PUZZLE", load_font(F_SERIF, 92), (255, 244, 196, 255), stroke=3)
    draw_centered(d, W // 2, 868, "SLIDE JADE ARROWS · UNLEASH KOI & SWORD DANCE · ASCEND 12 REALMS", load_font(F_SANS_B, 34), (228, 250, 238, 255))
    p_intro = TMP_DIR / "l_intro.png"
    intro.convert("RGB").save(p_intro)

    # 2. Gameplay Backdrop A — Flow Combos & Spirit Dances (phone video slot: 518x920 at x=196, y=80)
    def make_gp_backdrop(fname: str, c1, c2, badge_txt: str, title1: str, title2: str, bullets: list[tuple[str, str]], accent_rgb) -> Path:
        bg = make_gradient((W, H), c1, c2)
        glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        ImageDraw.Draw(glow).ellipse([(60, 20), (880, 1060)], fill=(*accent_rgb, 68))
        ImageDraw.Draw(glow).ellipse([(1020, 120), (1860, 960)], fill=(255, 236, 178, 34))
        glow = glow.filter(ImageFilter.GaussianBlur(radius=95))
        bg = Image.alpha_composite(bg, glow)
        d = ImageDraw.Draw(bg)
        # Gold-trimmed phone bezel (outer: 180,64 .. 730,1016; inner video 518x920 at 196,80)
        d.rounded_rectangle([(180, 64), (730, 1016)], radius=48, fill=(12, 34, 28, 255), outline=(232, 192, 98, 255), width=6)

        rx = 1325
        # Kicker pill
        f_k = load_font(F_SANS_B, 28)
        kb = d.textbbox((0, 0), badge_txt, font=f_k)
        kw = kb[2] - kb[0]
        d.rounded_rectangle([(rx - kw // 2 - 32, 126), (rx + kw // 2 + 32, 182)], radius=28, fill=(14, 52, 42, 230), outline=(236, 196, 102, 255), width=3)
        draw_centered(d, rx, 136, badge_txt, f_k, (255, 240, 186, 255))

        draw_centered(d, rx, 212, title1, load_font(F_SERIF, 76), (255, 250, 232, 255), stroke=3)
        draw_centered(d, rx, 304, title2, load_font(F_SERIF, 76), (255, 228, 148, 255), stroke=3)

        by = 456
        f1 = load_font(F_SANS_B, 34)
        f2 = load_font(F_SANS, 26)
        for en_t, vi_t in bullets:
            d.rounded_rectangle([(845, by), (1805, by + 132)], radius=24, fill=(10, 44, 36, 205), outline=(224, 184, 92, 210), width=2)
            d.ellipse([(880, by + 48), (916, by + 84)], fill=(*accent_rgb, 255))
            d.text((942, by + 24), en_t, font=f1, fill=(255, 248, 224, 255))
            d.text((942, by + 74), vi_t, font=f2, fill=(210, 240, 228, 255))
            by += 158
        out_p = TMP_DIR / fname
        bg.convert("RGB").save(out_p)
        return out_p

    p_gp_flow = make_gp_backdrop(
        "l_gp_flow.png",
        (14, 68, 60), (36, 122, 108),
        "SILKY 60 FPS 3D GAMEPLAY",
        "CHAIN FLOW", "COMBOS x2!",
        [
            ("3D Koi Fish Spirit Dance", "Clear a full row to unleash leaping Spirit Koi"),
            ("Triple Flying Sword Dance", "Clear a full column for celestial sword arcs"),
            ("Fever x2 Score Cascade", "Charge Fever to double points & blast every block"),
        ],
        (124, 240, 206),
    )

    p_gp_boss = make_gp_backdrop(
        "l_gp_boss.png",
        (42, 48, 34), (86, 72, 34),
        "EPIC BREAKTHROUGH TRIALS",
        "OUTSMART", "ROAMING BOSSES",
        [
            ("Azure Tiger, Phoenix & Dragon", "Dynamic Spirit Guardians patrol the 3D arena"),
            ("Stun Boss with Fever Slash", "Counter thunder seals and shatter locked tiles"),
            ("Frost, Mirrors, Twins & Armor", "100+ handcrafted chokepoint stages & endless play"),
        ],
        (250, 198, 92),
    )

    # 3. Three Beat-Synced Feature Showcase Cards (single bold zoom-in per card!)
    def make_feature_card(fname: str, raw_img: Path, kicker: str, head: str, sub: str, c1, c2) -> Path:
        bg = make_gradient((W, H), c1, c2)
        glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        ImageDraw.Draw(glow).ellipse([(160, 40), (1040, 1040)], fill=(255, 242, 196, 62))
        glow = glow.filter(ImageFilter.GaussianBlur(radius=90))
        bg = Image.alpha_composite(bg, glow)
        d = ImageDraw.Draw(bg)

        raw = Image.open(raw_img).convert("RGBA")
        crop = raw.crop((0, int(raw.height * 0.056), raw.width, int(raw.height * 0.903)))
        sw, sh = 472, 888
        scr = crop.resize((sw, sh), Image.Resampling.LANCZOS)
        fx, fy = 210, 76
        d.rounded_rectangle([(fx, fy), (fx + sw + 32, fy + sh + 32)], radius=46, fill=(14, 38, 32, 255), outline=(232, 192, 98, 255), width=6)
        bg.paste(scr, (fx + 16, fy + 16), rounded_mask((sw, sh), 34))

        rx = 1320
        draw_centered(d, rx, 310, kicker, load_font(F_SANS_B, 32), (255, 232, 152, 255))
        draw_centered(d, rx, 376, head, load_font(F_SERIF, 82), (255, 250, 232, 255), stroke=3)
        draw_centered(d, rx, 496, sub, load_font(F_SANS_B, 34), (218, 246, 234, 255))

        out_p = TMP_DIR / fname
        bg.convert("RGB").save(out_p)
        return out_p

    p_f1 = make_feature_card("l_feat1.png", RAW / "clean_realms.png", "XIANXIA PROGRESSION", "12 REALMS", "Qi Gathering to Immortal Ascension · Evolve Your Dragon", (18, 72, 62), (44, 126, 104))
    p_f2 = make_feature_card("l_feat2.png", RAW / "clean_armory.png", "SANCTUARY ARMORY", "3 SPIRIT RELICS", "Forge Jade Gourd · Celestial Compass · Thunder Bell", (22, 66, 58), (58, 118, 92))
    p_f3 = make_feature_card("l_feat3.png", RAW / "clean_league.png", "WEEKLY COMPETITION", "5 SECT LEAGUES", "Climb Top 5 from Mortal League to Immortal League", (16, 68, 66), (40, 118, 112))

    # 4. Grand Outro CTA Card
    outro = make_gradient((W, H), (14, 62, 50), (36, 112, 88))
    glow2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(glow2).ellipse([(480, 40), (1440, 920)], fill=(255, 236, 166, 86))
    glow2 = glow2.filter(ImageFilter.GaussianBlur(radius=95))
    outro = Image.alpha_composite(outro, glow2)
    icon = Image.open(ICON_PATH).convert("RGBA").resize((340, 340), Image.Resampling.LANCZOS)
    ix = (W - 340) // 2
    outro.paste(icon, (ix, 130), rounded_mask((340, 340), 70))
    d = ImageDraw.Draw(outro)
    d.rounded_rectangle([(ix, 130), (ix + 340, 470)], radius=70, outline=(244, 206, 112, 255), width=7)
    draw_centered(d, W // 2, 514, "JADE GLIDE: ARROW PUZZLE", load_font(F_SERIF, 80), (255, 248, 214, 255), stroke=3)
    draw_centered(d, W // 2, 620, "3D Zen Strategy  ·  12 Languages  ·  Free to Play", load_font(F_SANS_B, 34), (222, 248, 236, 255))
    d.rounded_rectangle([(600, 738), (1320, 864)], radius=63, fill=(232, 178, 64, 255), outline=(255, 244, 198, 255), width=5)
    draw_centered(d, W // 2, 772, "PLAY FREE ON GOOGLE PLAY", load_font(F_SANS_B, 44), (18, 42, 32, 255))
    p_outro = TMP_DIR / "l_outro.png"
    outro.convert("RGB").save(p_outro)

    return {
        "intro": p_intro,
        "gp_flow": p_gp_flow,
        "gp_boss": p_gp_boss,
        "feat1": p_f1,
        "feat2": p_f2,
        "feat3": p_f3,
        "outro": p_outro,
    }


def build_vertical_assets() -> dict[str, Path]:
    W, H = 1080, 1920

    # Vertical Intro (Splash with bold hook)
    sp = Image.open(RAW / "clean_splash.png").convert("RGBA")
    sp_c = sp.crop((0, int(sp.height * 0.05), sp.width, int(sp.height * 0.96))).resize((W, H), Image.Resampling.LANCZOS)
    scrim = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    sd = ImageDraw.Draw(scrim)
    for y in range(1340, H):
        a = int(((y - 1340) / (H - 1340)) * 220)
        sd.line([(0, y), (W, y)], fill=(10, 40, 32, a))
    vi = Image.alpha_composite(sp_c, scrim)
    d = ImageDraw.Draw(vi)
    draw_centered(d, W // 2, 1468, "JADE GLIDE", load_font(F_SERIF, 102), (255, 244, 198, 255), stroke=3)
    draw_centered(d, W // 2, 1598, "3D ARROW PUZZLE · ASCEND 12 REALMS", load_font(F_SANS_B, 34), (228, 250, 238, 255))
    p_vi = TMP_DIR / "v_intro.png"
    vi.convert("RGB").save(p_vi)

    # Vertical Gameplay Frame Overlays (header banner + bezel around 864x1536 live gameplay video at x=108, y=310)
    def make_vert_gp(fname: str, c1, c2, badge: str, head: str) -> Path:
        bg = make_gradient((W, H), c1, c2)
        d = ImageDraw.Draw(bg)
        draw_centered(d, W // 2, 68, badge, load_font(F_SANS_B, 32), (255, 234, 152, 255))
        draw_centered(d, W // 2, 126, head, load_font(F_SERIF, 72), (255, 250, 232, 255), stroke=3)
        d.rounded_rectangle([(92, 294), (988, 1862)], radius=52, fill=(12, 34, 28, 255), outline=(232, 192, 98, 255), width=6)
        p = TMP_DIR / fname
        bg.convert("RGB").save(p)
        return p

    p_vg1 = make_vert_gp("v_gp1.png", (14, 68, 60), (36, 122, 108), "SILKY 3D COMBO ACTION", "KOI & SWORD DANCE!")
    p_vg2 = make_vert_gp("v_gp2.png", (42, 48, 34), (86, 72, 34), "STAGE 4 · BREAKTHROUGH", "DEFEAT ROAMING BOSS!")

    # Vertical Outro CTA
    vo = make_gradient((W, H), (14, 62, 50), (36, 112, 88))
    glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(glow).ellipse([(140, 260), (940, 1060)], fill=(255, 236, 166, 86))
    glow = glow.filter(ImageFilter.GaussianBlur(radius=90))
    vo = Image.alpha_composite(vo, glow)
    icon = Image.open(ICON_PATH).convert("RGBA").resize((370, 370), Image.Resampling.LANCZOS)
    vo.paste(icon, (355, 410), rounded_mask((370, 370), 76))
    d = ImageDraw.Draw(vo)
    d.rounded_rectangle([(355, 410), (725, 780)], radius=76, outline=(244, 206, 112, 255), width=7)
    draw_centered(d, W // 2, 854, "JADE GLIDE", load_font(F_SERIF, 92), (255, 248, 214, 255), stroke=3)
    draw_centered(d, W // 2, 976, "3D ARROW PUZZLE · 12 REALMS", load_font(F_SANS_B, 36), (224, 248, 236, 255))
    d.rounded_rectangle([(150, 1148), (930, 1280)], radius=66, fill=(232, 178, 64, 255), outline=(255, 244, 198, 255), width=5)
    draw_centered(d, W // 2, 1188, "PLAY FREE ON GOOGLE PLAY", load_font(F_SANS_B, 44), (18, 42, 32, 255))
    p_vo = TMP_DIR / "v_outro.png"
    vo.convert("RGB").save(p_vo)

    return {"intro": p_vi, "gp1": p_vg1, "gp2": p_vg2, "outro": p_vo}


def run_ffmpeg(args: list[str]) -> None:
    cmd = ["ffmpeg", "-y", "-hide_banner", "-loglevel", "warning", *args]
    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode != 0:
        raise RuntimeError(f"ffmpeg failed:\n{res.stderr}")


def render_zoom_card(img_path: Path, out_mp4: Path, w: int, h: int, dur: float, z_step: float = 0.0014, fps: int = 30) -> None:
    """Render smooth Ken Burns zoom-in video segment from a still card."""
    frames = int(round(dur * fps))
    run_ffmpeg([
        "-loop", "1", "-i", str(img_path),
        "-vf",
        f"scale={w*2}:{h*2},zoompan=z='min(1.14,zoom+{z_step:.5f})':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d={frames}:s={w}x{h}:fps={fps},format=yuv420p",
        "-t", f"{dur:.3f}", "-c:v", "libx264", "-preset", "medium", "-crf", "19", str(out_mp4),
    ])


def chain_with_flash_xfade(clips: list[tuple[Path, float]], out_video: Path, trans_dur: float = 0.22) -> None:
    """Chain segments with punchy golden-white flash transitions (fadewhite) right on musical beats."""
    inputs: list[str] = []
    for p, _ in clips:
        inputs.extend(["-i", str(p)])

    filters: list[str] = []
    cur_label = "0:v"
    cur_offset = clips[0][1] - trans_dur
    for i in range(1, len(clips)):
        out_label = f"v{i}"
        filters.append(
            f"[{cur_label}][{i}:v]xfade=transition=fadewhite:duration={trans_dur:.3f}:offset={cur_offset:.3f}[{out_label}]"
        )
        cur_label = out_label
        cur_offset += clips[i][1] - trans_dur

    filters.append(f"[{cur_label}]format=yuv420p[vout]")
    run_ffmpeg([
        *inputs,
        "-filter_complex", ";".join(filters),
        "-map", "[vout]", "-r", "30", "-c:v", "libx264", "-preset", "medium", "-crf", "19",
        str(out_video),
    ])


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    la = build_landscape_assets()
    va = build_vertical_assets()

    # =========================================================================
    # A. 16:9 YOUTUBE / CH PLAY TRAILER (1920x1080, 26.0s, Dramatic Beat-Synced)
    # =========================================================================
    T = 0.22  # golden flash xfade overlap
    # Segment durations chosen so cut timestamps land cleanly on dramatic beats!
    # Effective timeline with 0.22s overlap:
    # S1 intro: 3.22s -> cut 1 at 3.00s
    # S2 flow gameplay: 6.22s -> cut 2 at 9.00s
    # S3 boss clash: 7.22s -> cut 3 at 16.00s
    # S4 feat1 Realms: 2.02s -> cut 4 at 17.80s
    # S5 feat2 Relics: 2.02s -> cut 5 at 19.60s
    # S6 feat3 League: 2.12s -> cut 6 (CTA) at 21.50s
    # S7 outro CTA: 4.50s -> total = 26.00s
    s1 = TMP_DIR / "ls1_intro.mp4"
    s2 = TMP_DIR / "ls2_flow.mp4"
    s3 = TMP_DIR / "ls3_boss.mp4"
    s4 = TMP_DIR / "ls4_f1.mp4"
    s5 = TMP_DIR / "ls5_f2.mp4"
    s6 = TMP_DIR / "ls6_f3.mp4"
    s7 = TMP_DIR / "ls7_outro.mp4"

    render_zoom_card(la["intro"], s1, 1920, 1080, 3.22, z_step=0.0012)

    # S2: Real GPU Stage 3 Flow + Koi + Sword Dance (starts at 1.4s right as gameplay launches, 1.05x snappy speed!)
    run_ffmpeg([
        "-loop", "1", "-t", "6.22", "-i", str(la["gp_flow"]),
        "-ss", "1.40", "-i", str(CLIP_FLOW),
        "-filter_complex",
        "[1:v]setpts=0.95*PTS,scale=518:920:flags=lanczos,fps=30[gp];"
        "[0:v][gp]overlay=196:80:shortest=1,format=yuv420p[out]",
        "-map", "[out]", "-t", "6.22", "-r", "30", "-c:v", "libx264", "-preset", "medium", "-crf", "19", str(s2),
    ])

    # S3: Real GPU Stage 4 Breakthrough Boss Clash (Roaming Tiger Boss + Twin Koi + Sword Dance!)
    run_ffmpeg([
        "-loop", "1", "-t", "7.22", "-i", str(la["gp_boss"]),
        "-ss", "1.80", "-i", str(CLIP_BOSS),
        "-filter_complex",
        "[1:v]setpts=0.96*PTS,scale=518:920:flags=lanczos,fps=30[gp];"
        "[0:v][gp]overlay=196:80:shortest=1,format=yuv420p[out]",
        "-map", "[out]", "-t", "7.22", "-r", "30", "-c:v", "libx264", "-preset", "medium", "-crf", "19", str(s3),
    ])

    render_zoom_card(la["feat1"], s4, 1920, 1080, 2.02, z_step=0.0016)
    render_zoom_card(la["feat2"], s5, 1920, 1080, 2.02, z_step=0.0016)
    render_zoom_card(la["feat3"], s6, 1920, 1080, 2.12, z_step=0.0016)
    render_zoom_card(la["outro"], s7, 1920, 1080, 4.50, z_step=0.0008)

    land_vid_only = TMP_DIR / "land_video_only.mp4"
    chain_with_flash_xfade(
        [(s1, 3.22), (s2, 6.22), (s3, 7.22), (s4, 2.02), (s5, 2.02), (s6, 2.12), (s7, 4.50)],
        land_vid_only,
        trans_dur=T,
    )

    land_wav = TMP_DIR / "score_16x9.wav"
    build_cinematic_score(
        land_wav,
        duration=26.0,
        cut_times=[3.0, 9.0, 16.0, 17.8, 19.6],
        cta_time=21.5,
    )

    out_16x9 = OUT_DIR / "jade-glide-trailer-16x9-youtube.mp4"
    run_ffmpeg([
        "-i", str(land_vid_only), "-i", str(land_wav),
        "-c:v", "copy", "-c:a", "aac", "-b:a", "224k", "-shortest", "-movflags", "+faststart",
        str(out_16x9),
    ])
    print(f"Rendered Dramatic 16:9 YouTube Trailer: {out_16x9} ({out_16x9.stat().st_size // 1024} KB)")

    # =========================================================================
    # B. 9:16 VERTICAL TRAILER (1080x1920, 22.0s — Shorts / TikTok / Google UAC)
    # =========================================================================
    # Timeline with 0.22s flash overlap:
    # V1 intro: 2.82s -> cut 1 at 2.60s
    # V2 flow gameplay: 5.82s -> cut 2 at 8.20s
    # V3 boss clash: 6.52s -> cut 3 at 14.50s
    # V4 realms slide: 1.97s -> cut 4 at 16.25s
    # V5 league slide: 1.97s -> cut 5 (CTA) at 18.00s
    # V6 outro CTA: 4.00s -> total = 22.00s
    v1 = TMP_DIR / "vs1_intro.mp4"
    v2 = TMP_DIR / "vs2_flow.mp4"
    v3 = TMP_DIR / "vs3_boss.mp4"
    v4 = TMP_DIR / "vs4_realms.mp4"
    v5 = TMP_DIR / "vs5_league.mp4"
    v6 = TMP_DIR / "vs6_outro.mp4"

    render_zoom_card(va["intro"], v1, 1080, 1920, 2.82, z_step=0.0014)

    run_ffmpeg([
        "-loop", "1", "-t", "5.82", "-i", str(va["gp1"]),
        "-ss", "1.45", "-i", str(CLIP_FLOW),
        "-filter_complex",
        "[1:v]setpts=0.95*PTS,scale=864:1536:flags=lanczos,fps=30[gp];"
        "[0:v][gp]overlay=108:310:shortest=1,format=yuv420p[out]",
        "-map", "[out]", "-t", "5.82", "-r", "30", "-c:v", "libx264", "-preset", "medium", "-crf", "20", str(v2),
    ])

    run_ffmpeg([
        "-loop", "1", "-t", "6.52", "-i", str(va["gp2"]),
        "-ss", "1.85", "-i", str(CLIP_BOSS),
        "-filter_complex",
        "[1:v]setpts=0.95*PTS,scale=864:1536:flags=lanczos,fps=30[gp];"
        "[0:v][gp]overlay=108:310:shortest=1,format=yuv420p[out]",
        "-map", "[out]", "-t", "6.52", "-r", "30", "-c:v", "libx264", "-preset", "medium", "-crf", "20", str(v3),
    ])

    render_zoom_card(ASSETS / "screenshots-en" / "03-jade-glide-en.png", v4, 1080, 1920, 1.97, z_step=0.0016)
    render_zoom_card(ASSETS / "screenshots-en" / "05-jade-glide-en.png", v5, 1080, 1920, 1.97, z_step=0.0016)
    render_zoom_card(va["outro"], v6, 1080, 1920, 4.00, z_step=0.0009)

    vert_vid_only = TMP_DIR / "vert_video_only.mp4"
    chain_with_flash_xfade(
        [(v1, 2.82), (v2, 5.82), (v3, 6.52), (v4, 1.97), (v5, 1.97), (v6, 4.00)],
        vert_vid_only,
        trans_dur=T,
    )

    vert_wav = TMP_DIR / "score_9x16.wav"
    build_cinematic_score(
        vert_wav,
        duration=22.0,
        cut_times=[2.6, 8.2, 14.5, 16.25],
        cta_time=18.0,
    )

    out_9x16 = OUT_DIR / "jade-glide-trailer-9x16-vertical.mp4"
    run_ffmpeg([
        "-i", str(vert_vid_only), "-i", str(vert_wav),
        "-c:v", "copy", "-c:a", "aac", "-b:a", "224k", "-shortest", "-movflags", "+faststart",
        str(out_9x16),
    ])
    print(f"Rendered Dramatic 9:16 Vertical Trailer: {out_9x16} ({out_9x16.stat().st_size // 1024} KB)")

    # Extract 4 verification frames across both trailers!
    run_ffmpeg(["-ss", "4.8", "-i", str(out_16x9), "-frames:v", "1", "-update", "1", str(TMP_DIR / "qa_16x9_flow.png")])
    run_ffmpeg(["-ss", "11.2", "-i", str(out_16x9), "-frames:v", "1", "-update", "1", str(TMP_DIR / "qa_16x9_boss.png")])
    run_ffmpeg(["-ss", "16.8", "-i", str(out_16x9), "-frames:v", "1", "-update", "1", str(TMP_DIR / "qa_16x9_realms.png")])
    run_ffmpeg(["-ss", "10.6", "-i", str(out_9x16), "-frames:v", "1", "-update", "1", str(TMP_DIR / "qa_9x16_boss.png")])
    print("Extracted 4 QA preview frames.")


if __name__ == "__main__":
    main()
