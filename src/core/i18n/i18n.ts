import type { Locale } from '../../game/types';

type Dictionary = Record<string, string>;

const STRINGS: Record<Locale, Dictionary> = {
  vi: {
    // Game Identity & Common
    'app.title': 'Linh Tiễn Đột Phá',
    'app.subtitle': 'Thanh Từ Bát Giác',

    // HUD
    'hud.level': 'Ải {level}',
    'hud.breakthroughBadge': 'Độ Kiếp',
    'hud.dailyBadge': 'Tu Luyện Hằng Ngày',
    'hud.bossStageBadge': 'Trảm Yêu',
    'hud.bossLabel': 'Tâm Ma Yêu Thú',
    'hud.hearts': 'Đan Hỏa',
    'hud.combo': 'Liên Kích x{combo}',
    'hud.hint': 'Thiên Nhãn',
    'hud.undo': 'Hồi Niệm',
    'hud.restart': 'Tái Khởi',
    'hud.settings': 'Tĩnh Tâm',
    'hud.armory': 'Bảo Khố',
    'hud.ascensionPath': 'Tiên Đồ',
    'hud.spiritStones': 'Linh Thạch',
    'hud.streakDays': 'Chuỗi {days} ngày',

    // Tiên Đồ (Ascension Path)
    'path.title': 'Tiên Đồ',
    'path.currentRealm': 'Cảnh Giới Hiện Tại',
    'path.subTier0': 'Sơ Kỳ',
    'path.subTier1': 'Trung Kỳ',
    'path.subTier2': 'Hậu Kỳ',
    'path.readyForBreakthrough': 'Đỉnh Phong — Sẵn Sàng Độ Kiếp',
    'path.ascensionTier': 'Phi Thăng Tầng {tier}',
    'path.playLevel': 'Vào Ải {level}',
    'path.playBreakthrough': 'Khiêu Chiến Độ Kiếp',
    'path.dailyChallenge': 'Thử Thách Hằng Ngày',
    'path.dailyDone': 'Hôm Nay Đã Viên Mãn',
    'path.dailyCompact': 'Hằng Ngày',
    'path.dailyDoneCompact': 'Đã Viên Mãn',
    'path.leaderboard': 'Thiên Bảng',
    'path.armory': 'Bảo Khố',
    'path.milestoneChest': 'Rương Cơ Duyên',
    'boss.skipFinale': 'Chạm bất kỳ để bỏ qua',

    // 4-tier Praise Ladder & Chain Unblock
    'praise.tier1': 'Tinh Tế',
    'praise.tier2': 'Mỹ Diệu',
    'praise.tier3': 'Kinh Diễm',
    'praise.tier4': 'VÔ SONG!',
    'feedback.chainUnblock': 'Khai Thông!',

    // Deadlock Banner
    'banner.deadlockTitle': 'Trận Pháp Bế Tắc',
    'banner.deadlockBody': 'Không còn Linh Tiễn nào thông thoáng. Hãy Hồi Niệm hoặc Tái Khởi bàn cờ.',

    // Breakthrough Ceremony
    'breakthrough.title': 'Độ Kiếp Thành Công',
    'breakthrough.subtitle': 'Tâm cảnh khai mở, bước vào cảnh giới {realm}',
    'breakthrough.themeUnlocked': 'Khai mở Cảnh Vực: {theme}',
    'breakthrough.ascensionPlus': 'Thiên Đạo Cộng Hưởng — Phi Thăng Tầng {tier}',
    'breakthrough.hintBonus': '+1 Thiên Nhãn',
    'breakthrough.continue': 'Bước Vào Cảnh Giới Mới',

    // Victory Modal
    'victory.title': 'Hoàn Thành Ải {level}',
    'victory.dailyTitle': 'Tu Luyện Hằng Ngày Viên Mãn',
    'victory.perfect': 'Toàn Mỹ',
    'victory.qiGained': '+{qi} Linh Khí',
    'victory.stonesGained': '+{stones} Linh Thạch',
    'victory.doubleQi': 'Tụ Linh x2',
    'victory.doubleQiClaimed': 'Đã Tụ Linh x2',
    'victory.nextLevel': 'Ải Tiếp Theo',
    'victory.breakthroughReady': 'Khiêu Chiến Độ Kiếp',
    'victory.returnPath': 'Về Tiên Đồ',
    'victory.achievementUnlocked': 'Thành Tựu Mới: {name}',
    'victory.rankUp': '+{score} đ · Hạng #{rank} (↑{delta})',
    'victory.rankSame': '+{score} đ · Hạng #{rank}',

    // Weekly League (Thiên Bảng Tuần)
    'league.title': 'Thiên Bảng Tuần',
    'league.weekTag': 'Tuần {week}',
    'league.countdown': 'Còn {d}n {h}g',
    'league.promoZone': 'Top 5 thăng lên {tier} · Thưởng {stones} Linh Thạch + {hints} Thiên Nhãn',
    'league.championZone': 'Top 5 Quán Quân {tier} · Thưởng {stones} Linh Thạch + {hints} Thiên Nhãn',
    'league.rewardTitle': 'Thưởng Thăng Hạng Tuần Trước',
    'league.rewardBanner': 'Hạng #{rank} · Thăng lên {tier} (+{stones} Linh Thạch, +{hints} Thiên Nhãn)',
    'league.rewardChampionBanner': 'Hạng #{rank} · Quán Quân {tier} (+{stones} Linh Thạch, +{hints} Thiên Nhãn)',
    'league.claimReward': 'Nhận Thưởng Tuần',
    'league.rewardClaimedToast': 'Đã nhận thưởng Thiên Bảng: +{stones} Linh Thạch, +{hints} Thiên Nhãn',
    'league.youTag': 'Bạn',
    'league.rankPill': 'Hạng #{rank}/30',
    'league.inPromoTag': 'Nhóm Thăng Hạng',
    'league.pointsToTop5': 'Cần thêm {pts} đ để vào Top 5',
    'league.scoreUnit': '{score} đ',
    'league.nativeBtn': 'Bảng Xếp Hạng Google Play',
    'league.close': 'Đóng',
    'league.tier0': 'Phàm Nhân Bảng',
    'league.tier1': 'Linh Bảng',
    'league.tier2': 'Địa Bảng',
    'league.tier3': 'Thiên Bảng',
    'league.tier4': 'Tiên Đế Bảng',

    // Defeat / Revive Modal
    'defeat.title': 'Đan Hỏa Đã Tắt',
    'defeat.subtitle': 'Tâm lực tạm suy, có thể hồi phục để tiếp tục bàn cờ.',
    'defeat.reviveAd': 'Hoàn Đan (+2 Đan Hỏa)',
    'defeat.retry': 'Thử Lại',
    'defeat.returnPath': 'Về Tiên Đồ',

    // Armory 3 Tabs
    'armory.title': 'Bảo Khố',
    'armory.tabTrails': 'Lưu Quang',
    'armory.tabThemes': 'Cảnh Vực',
    'armory.tabAchievements': 'Công Đức',
    'armory.equip': 'Trang Bị',
    'armory.equipped': 'Đang Dùng',
    'armory.buy': 'Thỉnh ({cost})',
    'armory.locked': 'Chưa Khai Mở',
    'armory.insufficient': 'Chưa Đủ Linh Thạch',
    'armory.claimed': 'Đã Đạt',
    'armory.close': 'Đóng',

    // Chests (Rương Cơ Duyên)
    'chest.title': 'Rương Cơ Duyên',
    'chest.level': 'Mốc Ải {level}',
    'chest.claim': 'Khai Rương',
    'chest.claimed': 'Đã Nhận',
    'chest.reward': '+{stones} Linh Thạch, +{hints} Thiên Nhãn',

    // Streak Freeze (Phù Hộ Mệnh)
    'streak.title': 'Chuỗi Tu Luyện',
    'streak.freezeName': 'Phù Hộ Mệnh',
    'streak.freezeDesc': 'Tự động bảo vệ chuỗi ngày khi lỡ gián đoạn 1 ngày.',
    'streak.freezeCount': 'Hiện có: {count}',
    'streak.freezeUsed': 'Phù Hộ Mệnh đã bảo toàn chuỗi {days} ngày.',
    'streak.buyFreeze': 'Thỉnh Phù ({cost} Linh Thạch)',
    'streak.watchFreezeAd': 'Nhận Phù Miễn Phí',

    // Settings
    'settings.title': 'Tĩnh Tâm Điện',
    'settings.sound': 'Âm Thanh',
    'settings.haptics': 'Rung Phản Hồi',
    'settings.language': 'Ngôn Ngữ',
    'settings.localeVi': 'Tiếng Việt',
    'settings.localeEn': 'English',
    'settings.on': 'Bật',
    'settings.off': 'Tắt',
    'settings.close': 'Đóng',

    // Ad Mock Overlay
    'ad.mockTitle': 'Linh Giám Chiếu Ảnh',
    'ad.mockBody': 'Đang tụ linh khí trong {seconds} giây...',
    'ad.mockReady': 'Linh khí đã viên mãn. Có thể nhận thưởng.',
    'ad.mockPlacementHint': 'Phần thưởng: +1 Thiên Nhãn',
    'ad.mockPlacementUndo': 'Phần thưởng: +1 Hồi Niệm',
    'ad.mockPlacementRevive': 'Phần thưởng: Hoàn Đan (+2 Đan Hỏa)',
    'ad.mockPlacementDoubleQi': 'Phần thưởng: Nhân Đôi Linh Khí',
    'ad.mockPlacementStreakFreeze': 'Phần thưởng: +1 Phù Hộ Mệnh',
    'ad.mockClaim': 'Nhận Linh Thưởng',
    'ad.mockCancel': 'Hủy Bỏ',
    'path.breakthroughGate': 'Cổng Độ Kiếp',
    'path.chestClaimedToast': 'Khai rương thành công: +{stones} Linh Thạch, +{hints} Thiên Nhãn',
    'path.dailyCompletedToday': 'Bạn đã hoàn thành Tu Luyện Hằng Ngày hôm nay.',
    'hud.free': 'Miễn Phí',
    'hud.adTag': 'AD',
    'hud.deadlockUndo': 'Hồi Niệm Miễn Phí',
    'armory.unlockedTag': 'Đã Khai Mở',
    'armory.rewardTag': '+{stones} Linh Thạch',
    'streak.modalSubtitle': 'Duy trì Tu Luyện Hằng Ngày để tích lũy Linh Khí và danh hiệu.',
  },
  en: {
    // Game Identity & Common
    'app.title': 'Jade Glide: Arrow Puzzle',
    'app.subtitle': 'Celadon Sanctuary',

    // HUD
    'hud.level': 'Stage {level}',
    'hud.breakthroughBadge': 'Breakthrough',
    'hud.dailyBadge': 'Daily Trial',
    'hud.bossStageBadge': 'Boss',
    'hud.bossLabel': 'Shadow Guardian',
    'hud.hearts': 'Sparks',
    'hud.combo': 'Flow x{combo}',
    'hud.hint': 'Insight',
    'hud.undo': 'Recall',
    'hud.restart': 'Reset',
    'hud.settings': 'Settings',
    'hud.armory': 'Armory',
    'hud.ascensionPath': 'Ascension Path',
    'hud.spiritStones': 'Spirit Stones',
    'hud.streakDays': '{days}-Day Streak',

    // Ascension Path
    'path.title': 'Ascension Path',
    'path.currentRealm': 'Current Realm',
    'path.subTier0': 'Early',
    'path.subTier1': 'Middle',
    'path.subTier2': 'Peak',
    'path.readyForBreakthrough': 'Peak — Ready to Ascend',
    'path.ascensionTier': 'Ascension Tier {tier}',
    'path.playLevel': 'Enter Stage {level}',
    'path.playBreakthrough': 'Begin Breakthrough Trial',
    'path.dailyChallenge': 'Daily Trial',
    'path.dailyDone': 'Daily Completed',
    'path.dailyCompact': 'Daily Trial',
    'path.dailyDoneCompact': 'Daily Done',
    'path.leaderboard': 'Weekly League',
    'path.armory': 'Armory',
    'path.milestoneChest': 'Milestone Chest',
    'boss.skipFinale': 'Tap anywhere to skip',

    // 4-tier Praise Ladder & Chain Unblock
    'praise.tier1': 'Crisp',
    'praise.tier2': 'Radiant',
    'praise.tier3': 'Sublime',
    'praise.tier4': 'ASCENDANT!',
    'feedback.chainUnblock': 'Breakthrough Move!',

    // Deadlock Banner
    'banner.deadlockTitle': 'Path Obstructed',
    'banner.deadlockBody': 'No spirit arrow has a clear exit. Recall a move or reset the board.',

    // Breakthrough Ceremony
    'breakthrough.title': 'Breakthrough Achieved',
    'breakthrough.subtitle': 'Your spirit clears, ascending into {realm}',
    'breakthrough.themeUnlocked': 'Sanctuary Unlocked: {theme}',
    'breakthrough.ascensionPlus': 'Celestial Resonance — Ascension Tier {tier}',
    'breakthrough.hintBonus': '+1 Insight',
    'breakthrough.continue': 'Enter New Realm',

    // Victory Modal
    'victory.title': 'Stage {level} Cleared',
    'victory.dailyTitle': 'Daily Trial Completed',
    'victory.perfect': 'Flawless',
    'victory.qiGained': '+{qi} Qi',
    'victory.stonesGained': '+{stones} Spirit Stones',
    'victory.doubleQi': 'Double Qi (Ad)',
    'victory.doubleQiClaimed': 'Double Qi Claimed',
    'victory.nextLevel': 'Next Stage',
    'victory.breakthroughReady': 'Begin Breakthrough Trial',
    'victory.returnPath': 'Ascension Path',
    'victory.achievementUnlocked': 'Achievement Unlocked: {name}',
    'victory.rankUp': '+{score} pts · Rank #{rank} (↑{delta})',
    'victory.rankSame': '+{score} pts · Rank #{rank}',

    // Weekly League
    'league.title': 'Weekly Sect League',
    'league.weekTag': 'Week {week}',
    'league.countdown': '{d}d {h}h left',
    'league.promoZone': 'Top 5 advance to {tier} · Reward: {stones} Spirit Stones + {hints} Insight',
    'league.championZone': 'Top 5 {tier} Champions · Reward: {stones} Spirit Stones + {hints} Insight',
    'league.rewardTitle': 'Weekly Promotion Reward',
    'league.rewardBanner': 'Rank #{rank} · Promoted to {tier} (+{stones} Spirit Stones, +{hints} Insight)',
    'league.rewardChampionBanner': 'Rank #{rank} · {tier} Champion (+{stones} Spirit Stones, +{hints} Insight)',
    'league.claimReward': 'Claim Reward',
    'league.rewardClaimedToast': 'Weekly League reward claimed: +{stones} Spirit Stones, +{hints} Insight',
    'league.youTag': 'You',
    'league.rankPill': 'Rank #{rank}/30',
    'league.inPromoTag': 'Promotion Zone',
    'league.pointsToTop5': '{pts} pts to Top 5',
    'league.scoreUnit': '{score} pts',
    'league.nativeBtn': 'Google Play Leaderboard',
    'league.close': 'Close',
    'league.tier0': 'Mortal League',
    'league.tier1': 'Spirit League',
    'league.tier2': 'Earth League',
    'league.tier3': 'Heaven League',
    'league.tier4': 'Immortal League',

    // Defeat / Revive Modal
    'defeat.title': 'Sparks Exhausted',
    'defeat.subtitle': 'Focus faltered. Restore your spark to continue this stage.',
    'defeat.reviveAd': 'Revive (+2 Sparks)',
    'defeat.retry': 'Try Again',
    'defeat.returnPath': 'Ascension Path',

    // Armory 3 Tabs
    'armory.title': 'Sanctuary Armory',
    'armory.tabTrails': 'Flight Trails',
    'armory.tabThemes': 'Realms & Themes',
    'armory.tabAchievements': 'Achievements',
    'armory.equip': 'Equip',
    'armory.equipped': 'Equipped',
    'armory.buy': 'Acquire ({cost})',
    'armory.locked': 'Locked',
    'armory.insufficient': 'Insufficient Stones',
    'armory.claimed': 'Completed',
    'armory.close': 'Close',

    // Milestone Chests
    'chest.title': 'Milestone Chest',
    'chest.level': 'Stage {level} Milestone',
    'chest.claim': 'Claim Chest',
    'chest.claimed': 'Claimed',
    'chest.reward': '+{stones} Spirit Stones, +{hints} Insight',

    // Streak Freeze
    'streak.title': 'Daily Vigil',
    'streak.freezeName': 'Vigil Talisman',
    'streak.freezeDesc': 'Automatically preserves your streak if you miss one day.',
    'streak.freezeCount': 'Owned: {count}',
    'streak.freezeUsed': 'Vigil Talisman preserved your {days}-day streak.',
    'streak.buyFreeze': 'Acquire Talisman ({cost} Stones)',
    'streak.watchFreezeAd': 'Free Talisman (Ad)',

    // Settings
    'settings.title': 'Settings',
    'settings.sound': 'Sound',
    'settings.haptics': 'Haptics',
    'settings.language': 'Language',
    'settings.localeVi': 'Tiếng Việt',
    'settings.localeEn': 'English',
    'settings.on': 'On',
    'settings.off': 'Off',
    'settings.close': 'Close',

    // Ad Mock Overlay
    'ad.mockTitle': 'Sponsored Vision',
    'ad.mockBody': 'Channeling reward in {seconds}s...',
    'ad.mockReady': 'Channeling complete. Claim your reward.',
    'ad.mockPlacementHint': 'Reward: +1 Insight',
    'ad.mockPlacementUndo': 'Reward: +1 Recall',
    'ad.mockPlacementRevive': 'Reward: +2 Revival Sparks',
    'ad.mockPlacementDoubleQi': 'Reward: Double Qi',
    'ad.mockPlacementStreakFreeze': 'Reward: +1 Vigil Talisman',
    'ad.mockClaim': 'Claim Reward',
    'ad.mockCancel': 'Dismiss',
    'path.breakthroughGate': 'Breakthrough Gate',
    'path.chestClaimedToast': 'Chest opened: +{stones} Spirit Stones, +{hints} Insight',
    'path.dailyCompletedToday': 'You have completed today’s Daily Trial.',
    'hud.free': 'Free',
    'hud.adTag': 'AD',
    'hud.deadlockUndo': 'Free Recall',
    'armory.unlockedTag': 'Unlocked',
    'armory.rewardTag': '+{stones} Stones',
    'streak.modalSubtitle': 'Complete Daily Trials to grow your cultivation streak.',
  },
};

/**
 * Detect initial locale from the browser/device language (`vi` if Vietnamese, otherwise `en`).
 */
export function detectLocale(): Locale {
  if (typeof navigator === 'undefined') {
    return 'en';
  }
  const candidate =
    navigator.language ||
    (Array.isArray(navigator.languages) ? navigator.languages[0] : '') ||
    '';
  return candidate.toLowerCase().startsWith('vi') ? 'vi' : 'en';
}

/**
 * Look up localized copy for a key and interpolate `{var}` placeholders cleanly.
 */
export function t(
  locale: Locale,
  key: string,
  vars?: Record<string, string | number>,
): string {
  const template = STRINGS[locale]?.[key] ?? STRINGS.en[key] ?? key;
  if (!vars) {
    return template;
  }
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    Object.prototype.hasOwnProperty.call(vars, name) ? String(vars[name]) : match,
  );
}
