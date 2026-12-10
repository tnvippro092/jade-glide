"""Record silky-smooth GPU-accelerated 100%-frame real gameplay clips using Playwright + Chrome."""
import functools
import http.server
import json
import socketserver
import threading
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(r"E:\dailuu\10languagesoneword")
DIST_DIR = ROOT / "dist"
CLIP_DIR = ROOT / "play-store-assets" / "raw-screenshots" / "gpu-clips"
PORT = 4179


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format, *args):
        pass


def start_static_server() -> socketserver.TCPServer:
    handler = functools.partial(QuietHandler, directory=str(DIST_DIR))
    socketserver.TCPServer.allow_reuse_address = True
    httpd = socketserver.TCPServer(("127.0.0.1", PORT), handler)
    thread = threading.Thread(target=httpd.serve_forever, daemon=True)
    thread.start()
    return httpd


def make_seed_progress(
    level: int,
    realm_id: int = 0,
    sub_tier: int = 0,
    breakthrough: bool = False,
    theme: str = "jade",
    trail: str = "azure_dragon",
    locale: str = "en",
) -> dict:
    return {
        "schemaVersion": 3,
        "highestLevel": level,
        "qi": 140 if breakthrough else 60,
        "realmId": realm_id,
        "subTier": sub_tier,
        "ascensionTier": 0,
        "pendingBreakthrough": breakthrough,
        "spiritStones": 580,
        "hintsRemaining": 5,
        "hammersRemaining": 3,
        "shufflesRemaining": 3,
        "streakFreezes": 2,
        "starsTotal": 18,
        "starChestProgress": 12,
        "starChestsClaimed": 1,
        "levelStars": {str(i): 3 for i in range(1, level)},
        "lastSpinDate": None,
        "spinsUsedToday": 0,
        "claimedChestLevels": [],
        "dailyStreak": 5,
        "lastDailyDate": None,
        "completedDailyDates": [],
        "unlockedThemes": ["jade", "azure", "gold", "violet"],
        "equippedTheme": theme,
        "unlockedTrails": ["azure_dragon", "golden_thunder", "crimson_lotus"],
        "equippedTrail": trail,
        "unlockedAchievements": ["combo_10", "realm_foundation"],
        "relics": {"gourd": 3, "compass": 3, "bell": 2},
        "playerName": "Ngoc Long",
        "hasChangedName": True,
        "locale": locale,
        "soundEnabled": False,
        "musicEnabled": False,
        "hapticsEnabled": False,
        "stats": {
            "levelsCompleted": max(0, level - 1),
            "perfectClearsTotal": max(0, level - 2),
            "perfectStreak": 3,
            "bestPerfectStreak": 5,
            "maxComboEver": 10,
            "fastestClearSec": 9,
            "frozenThawedTotal": 12,
            "spinnersClearedTotal": 8,
            "sealsShatteredTotal": 6,
            "dailyCompletedTotal": 3,
        },
    }


def click_grid_cell(page, rows: int, cols: int, r: int, c: int, viewport_w: int = 540, viewport_h: int = 960) -> None:
    """Click the exact screen center of board cell (r, c) inside the 62-deg 3D canvas."""
    # Measured directly from 540x960 GPU screenshot:
    # Green board spans y ~ 0.308..0.692 (height 0.384), x ~ 0.09..0.91 (half_w ~ 0.405 + perspective)
    u = (c + 0.5) / cols
    v = (r + 0.5) / rows
    half_w = 0.395 + 0.030 * (v - 0.5)
    cx = 0.5 + (u - 0.5) * 2.0 * half_w
    cy = 0.312 + v * 0.376
    page.mouse.click(cx * viewport_w, cy * viewport_h)


def hide_web_ad_bar(page) -> None:
    page.evaluate("""
        () => {
            document.documentElement.style.setProperty('--ad-banner-height', '0px');
            for (const el of document.querySelectorAll('*')) {
                if (el.children.length === 0 && (el.textContent || '').includes('AdMob Adaptive Banner')) {
                    el.style.display = 'none';
                    if (el.parentElement && el.parentElement.className.includes('ad')) {
                        el.parentElement.style.display = 'none';
                    }
                }
            }
        }
    """)


def record_clip(browser, name: str, seed: dict, actions_fn) -> Path:
    CLIP_DIR.mkdir(parents=True, exist_ok=True)
    ctx = browser.new_context(
        viewport={"width": 540, "height": 960},
        device_scale_factor=2,
        record_video_dir=str(CLIP_DIR),
        record_video_size={"width": 540, "height": 960},
    )
    page = ctx.new_page()
    seed_json = json.dumps(seed)
    page.add_init_script(f"""
        localStorage.setItem('linh_tien_dot_pha_progress_v1', {json.dumps(seed_json)});
    """)
    page.goto(f"http://127.0.0.1:{PORT}/", wait_until="networkidle")
    page.add_style_tag(content=":root { --ad-banner-height: 0px !important; } .ad-banner-shell, .ad-safe-zone { display: none !important; }")
    hide_web_ad_bar(page)
    page.wait_for_timeout(350)
    actions_fn(page)
    video = page.video
    ctx.close()
    raw_path = Path(video.path())
    target = CLIP_DIR / f"{name}.webm"
    if target.exists():
        target.unlink()
    raw_path.rename(target)
    print(f"Recorded {target.name} ({target.stat().st_size // 1024} KB)")
    return target


def main() -> None:
    # Clean any stale random webm files first
    if CLIP_DIR.exists():
        for old in CLIP_DIR.glob("page@*.webm"):
            old.unlink()

    httpd = start_static_server()
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(
                channel="chrome",
                headless=True,
                args=[
                    "--use-gl=angle",
                    "--use-angle=d3d11",
                    "--enable-webgl",
                    "--ignore-gpu-blocklist",
                ],
            )

            # CLIP 1: Stage 2 (4x4, Jade Sanctuary) — 7-move rapid combo -> Koi Dance + Sword Dance + Fever x2 + Victory!
            def play_stage2(page):
                page.locator('[data-action="play-current"]').first.click()
                page.wait_for_timeout(850)
                hide_web_ad_bar(page)
                moves = [(0, 1), (0, 3), (1, 1), (1, 2), (2, 2), (2, 0), (3, 0)]
                for idx, (r, c) in enumerate(moves):
                    click_grid_cell(page, 4, 4, r, c)
                    page.wait_for_timeout(460 if idx < 5 else 540)
                page.wait_for_timeout(1200)

            record_clip(
                browser,
                "clip1_stage2_combo",
                make_seed_progress(2, realm_id=0, sub_tier=2, theme="jade", trail="azure_dragon"),
                play_stage2,
            )

            # CLIP 2: Stage 4 (5x5, Golden Core Dawn + Breakthrough Boss Trial!) — Roaming Boss + Golden Thunder Trail!
            def play_boss_stage(page):
                page.locator('[data-action="play-current"]').first.click()
                page.wait_for_timeout(1050)
                hide_web_ad_bar(page)
                # Verified Stage 4 (5x5) deterministic solve sequence:
                # 1:(0,2)up -> 2:(1,2)up -> 3:(1,4)left -> 4:(3,4)up -> 5:(3,1)right -> 6:(2,1)down ->
                # 7:(2,3)left -> 8:(4,3)up -> 9:(4,0)right -> 10:(0,0)left -> 11:(0,4)right -> 12:(2,0)up
                moves = [
                    (0, 2), (1, 2), (1, 4), (3, 4),
                    (3, 1), (2, 1), (2, 3), (4, 3),
                    (4, 0), (0, 0), (0, 4), (2, 0),
                ]
                for r, c in moves:
                    click_grid_cell(page, 5, 5, r, c)
                    page.wait_for_timeout(390)
                page.wait_for_timeout(1400)

            record_clip(
                browser,
                "clip2_boss_clash",
                make_seed_progress(4, realm_id=2, sub_tier=3, breakthrough=True, theme="gold", trail="golden_thunder"),
                play_boss_stage,
            )

            # CLIP 3: Stage 3 (4x4, Azure Cloud Sea + Crimson Lotus Trail) — 9-move rapid interlocking cascade!
            def play_stage3(page):
                page.locator('[data-action="play-current"]').first.click()
                page.wait_for_timeout(850)
                hide_web_ad_bar(page)
                moves = [
                    (0, 0), (0, 2), (1, 2),
                    (1, 3), (2, 3), (2, 1),
                    (3, 1), (3, 3), (1, 0),
                ]
                for r, c in moves:
                    click_grid_cell(page, 4, 4, r, c)
                    page.wait_for_timeout(390)
                page.wait_for_timeout(1100)

            record_clip(
                browser,
                "clip3_stage3_flow",
                make_seed_progress(3, realm_id=1, sub_tier=2, theme="azure", trail="crimson_lotus"),
                play_stage3,
            )

            browser.close()
    finally:
        httpd.shutdown()


if __name__ == "__main__":
    main()
