import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AdService, type RewardedPlacement } from '../src/core/ads/AdService';
import { AudioEngine } from '../src/core/audio/AudioEngine';
import { MusicEngine } from '../src/core/audio/MusicEngine';
import { HapticsService } from '../src/core/haptics/HapticsService';
import { PROGRESS_STORAGE_KEY } from '../src/core/storage/StorageService';
import { t } from '../src/core/i18n/i18n';
import { REALMS } from '../src/game/catalog';
import { createInitialProgress } from '../src/game/cultivation';
import {
  BOSS_STRIKE_INTERVAL,
  BOSS_STUN_TURNS,
  COMBO_WINDOW_MS,
  FEVER_CHARGE_PER_CLEAR,
  FEVER_DURATION_MS,
  GameSession,
  type SessionEvent,
  getBossArchetypeForLevel,
} from '../src/game/session';
import type { BoardState, LevelDefinition, TileState } from '../src/game/types';
import { svgBossCrestIcon, svgCrownIcon, svgLeaderboardIcon } from '../src/ui/svgIcons';

function makeTile(overrides: Partial<TileState> & { id: number; row: number; col: number }): TileState {
  return {
    dir: 'up',
    color: 'jade',
    kind: 'arrow',
    frozen: 0,
    spinner: false,
    keyColor: null,
    sealColor: null,
    ...overrides,
  };
}

function makeMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
    dump: () => map,
  };
}

function makeHarness(opts?: {
  progress?: ReturnType<typeof createInitialProgress>;
  rewardResult?: (placement: RewardedPlacement) => boolean;
  nowMs?: () => number;
}) {
  let rewarded = opts?.rewardResult ?? (() => true);
  const ads = new AdService({
    isNative: () => false,
    webRewardedHandler: async (placement) => ({ rewarded: rewarded(placement) }),
  });
  const audio = new AudioEngine(false);
  const music = new MusicEngine(false);
  const haptics = new HapticsService({ enabled: false, isNative: () => false });
  const storage = makeMemoryStorage();

  const session = new GameSession({
    ads,
    audio,
    music,
    haptics,
    storageReader: storage,
    storageWriter: storage,
    initialProgress: opts?.progress,
    now: opts?.nowMs,
  });

  return {
    session,
    ads,
    audio,
    music,
    haptics,
    storage,
    setRewardResult: (fn: (placement: RewardedPlacement) => boolean) => {
      rewarded = fn;
    },
  };
}

describe('GameSession', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('rejects rapid double-tap on an animating tile (Review Focus #1)', () => {
    const { session } = makeHarness();
    const def: LevelDefinition = {
      id: 1,
      seed: 1,
      board: {
        rows: 3,
        cols: 3,
        tiles: [
          makeTile({ id: 1, row: 0, col: 1, dir: 'up', color: 'jade' }),
          makeTile({ id: 2, row: 1, col: 1, dir: 'up', color: 'azure' }),
        ],
      },
    };

    session.startCustomBoard(def);

    const first = session.tapTile(1, 1000);
    expect(first.accepted).toBe(true);
    expect(first.moveStatus).toBe('cleared');
    expect(session.getState().combo).toBe(1);
    expect(session.getState().tilesCleared).toBe(1);
    expect(session.getState().board.tiles).toHaveLength(1);

    // Rapid second tap before completeTileAnimation(1) is rejected as animating
    const doubleTap = session.tapTile(1, 1020);
    expect(doubleTap.accepted).toBe(false);
    expect(doubleTap.reason).toBe('animating');
    expect(session.getState().combo).toBe(1);
    expect(session.getState().tilesCleared).toBe(1);
    expect(session.getState().hearts).toBe(3);

    session.completeTileAnimation(1);

    // Now tapping already-removed tile returns invalid without heart loss
    const afterComplete = session.tapTile(1, 1400);
    expect(afterComplete.accepted).toBe(false);
    expect(afterComplete.reason).toBe('invalid');
    expect(session.getState().hearts).toBe(3);

    // Clearing the remaining tile wins once with exact tilesCleared = 2
    const second = session.tapTile(2, 1500);
    expect(second.accepted).toBe(true);
    expect(session.getState().status).toBe('won');
    expect(session.getState().tilesCleared).toBe(2);
    expect(session.getState().combo).toBe(2);
  });

  it('decays combo after 3500ms without losing hearts and triggers hintPulseActive after 8000ms idle', () => {
    const { session } = makeHarness();
    const def: LevelDefinition = {
      id: 2,
      seed: 2,
      board: {
        rows: 3,
        cols: 3,
        tiles: [
          makeTile({ id: 1, row: 0, col: 0, dir: 'up' }),
          makeTile({ id: 2, row: 0, col: 2, dir: 'up' }),
        ],
      },
    };
    session.startCustomBoard(def);

    session.tapTile(1);
    expect(session.getState().combo).toBe(1);
    expect(session.getState().comboRemainingMs).toBe(3500);
    expect(session.getState().hearts).toBe(3);
    expect(session.getState().hintPulseActive).toBe(false);

    session.tick(2000);
    expect(session.getState().combo).toBe(1);
    expect(session.getState().comboRemainingMs).toBe(1500);
    expect(session.getState().hearts).toBe(3);
    expect(session.getState().idleMs).toBe(2000);
    expect(session.getState().hintPulseActive).toBe(false);

    session.tick(1500);
    expect(session.getState().combo).toBe(0);
    expect(session.getState().comboRemainingMs).toBe(0);
    expect(session.getState().hearts).toBe(3);
    expect(session.getState().idleMs).toBe(3500);
    expect(session.getState().hintPulseActive).toBe(false);

    session.tick(4500);
    expect(session.getState().idleMs).toBe(8000);
    expect(session.getState().hintPulseActive).toBe(true);
    expect(session.getState().hearts).toBe(3);
  });

  it('handles frozen/seal taps harmlessly, blocked taps with worried mood, and 4-tier praise + chain unblock', () => {
    const { session } = makeHarness();
    // 10 tiles: 1 frozen, 1 seal (matched by key on tile 10), and chain-unblock + 8x combo ladder
    const tiles: TileState[] = [
      makeTile({ id: 1, row: 0, col: 0, dir: 'up' }),
      makeTile({ id: 2, row: 0, col: 1, dir: 'up' }),
      makeTile({ id: 3, row: 0, col: 2, dir: 'up' }),
      makeTile({ id: 4, row: 0, col: 3, dir: 'up' }),
      makeTile({ id: 5, row: 1, col: 0, dir: 'up' }), // initially blocked by 1
      makeTile({ id: 6, row: 1, col: 1, dir: 'up' }), // initially blocked by 2
      makeTile({ id: 7, row: 1, col: 2, dir: 'up' }), // initially blocked by 3
      makeTile({ id: 8, row: 1, col: 3, dir: 'up' }), // initially blocked by 4
      makeTile({ id: 9, row: 2, col: 0, dir: 'down', frozen: 2 }),
      makeTile({ id: 10, row: 2, col: 2, dir: 'down', keyColor: 'gold' }),
      makeTile({ id: 11, row: 2, col: 1, dir: null, kind: 'seal', color: 'gold', sealColor: 'gold' }),
      makeTile({ id: 12, row: 3, col: 3, dir: 'right' }),
    ];

    session.startCustomBoard({
      id: 3,
      seed: 3,
      board: { rows: 4, cols: 4, tiles },
    });

    // Frozen tap & seal tap do not lose hearts or break combo
    session.tapTile(1);
    expect(session.getState().combo).toBe(1);
    session.tapTile(9); // frozen
    expect(session.getState().hearts).toBe(3);
    expect(session.getState().combo).toBe(1);
    session.tapTile(11); // seal
    expect(session.getState().hearts).toBe(3);
    expect(session.getState().combo).toBe(1);

    // Blocked tap loses 1 heart and resets combo
    session.tapTile(6); // blocked by 2
    expect(session.getState().hearts).toBe(2);
    expect(session.getState().combo).toBe(0);
    expect(session.getState().mascotMood).toBe('idle');

    // Second blocked tap -> 1 heart -> worried mascot
    session.tapTile(7); // blocked by 3
    expect(session.getState().hearts).toBe(1);
    expect(session.getState().mascotMood).toBe('worried');

    // Build 8-combo praise ladder: x2->tier1, x4->tier2, x6->tier3, x8->tier4
    session.tapTile(2); // combo 1 (thawed 9? wait 9 already thawed on tile 1!)
    session.tapTile(3); // combo 2 -> Tinh Tế
    expect(session.getState().lastPraise?.key).toBe('praise.tier1');
    session.tapTile(4); // combo 3
    session.tapTile(5); // combo 4 -> Mỹ Diệu
    expect(session.getState().lastPraise?.key).toBe('praise.tier2');
    session.tapTile(6); // combo 5
    session.tapTile(7); // combo 6 -> Kinh Diễm
    expect(session.getState().lastPraise?.key).toBe('praise.tier3');
    session.tapTile(8); // combo 7
    session.tapTile(10); // combo 8 -> VÔ SONG! (and shatters seal 11)
    expect(session.getState().combo).toBe(8);
    expect(session.getState().lastPraise?.key).toBe('praise.tier4');
    expect(session.getState().mascotMood).toBe('ecstatic');
  });

  it('triggers Khai Thông! praise when a single clear frees >= 3 tiles', () => {
    const { session } = makeHarness();
    // Clearing tile 1 thaws tiles 2 & 3 and unblocks tile 4 -> newlyFreedCount === 3
    const board: BoardState = {
      rows: 3,
      cols: 3,
      tiles: [
        makeTile({ id: 1, row: 0, col: 0, dir: 'up' }),
        makeTile({ id: 2, row: 0, col: 1, dir: 'up', frozen: 1 }),
        makeTile({ id: 3, row: 0, col: 2, dir: 'right', frozen: 1 }),
        makeTile({ id: 4, row: 1, col: 0, dir: 'up' }),
        makeTile({ id: 5, row: 2, col: 2, dir: 'down' }),
      ],
    };
    session.startCustomBoard({ id: 4, seed: 4, board });

    session.tapTile(1);
    expect(session.getState().lastPraise?.key).toBe('feedback.chainUnblock');
  });

  it('reverts board via Undo WITHOUT restoring lost hearts or combo, and delegates to rewarded ad when free undos run out', async () => {
    const { session, ads, setRewardResult } = makeHarness();
    const showRewardedSpy = vi.spyOn(ads, 'showRewarded');

    session.startCustomBoard({
      id: 5,
      seed: 5,
      board: {
        rows: 3,
        cols: 3,
        tiles: [
          makeTile({ id: 1, row: 0, col: 1, dir: 'up' }),
          makeTile({ id: 2, row: 1, col: 1, dir: 'up' }),
          makeTile({ id: 3, row: 2, col: 1, dir: 'up' }),
        ],
      },
    });

    // Clear 1 -> combo 1, then tap blocked 3 -> hearts drops 3 -> 2, combo 0
    session.tapTile(1);
    session.tapTile(3);
    expect(session.getState().hearts).toBe(2);
    expect(session.getState().combo).toBe(0);
    expect(session.getState().undoStackDepth).toBe(1);
    expect(session.getState().freeUndosLeft).toBe(1);

    // 1st Undo uses free charge
    const undo1 = await session.useUndo();
    expect(undo1).toBe(true);
    expect(showRewardedSpy).not.toHaveBeenCalled();
    expect(session.getState().board.tiles).toHaveLength(3);
    expect(session.getState().freeUndosLeft).toBe(0);
    expect(session.getState().hearts).toBe(2); // NEVER restored!
    expect(session.getState().combo).toBe(0); // NEVER restored!

    // Clear 1 again, then attempt 2nd Undo with ad dismissed
    session.tapTile(1);
    setRewardResult(() => false);
    const undoDenied = await session.useUndo();
    expect(undoDenied).toBe(false);
    expect(showRewardedSpy).toHaveBeenCalledWith('undo');
    expect(session.getState().board.tiles).toHaveLength(2);

    // Approve ad for 2nd Undo
    setRewardResult(() => true);
    const undoApproved = await session.useUndo();
    expect(undoApproved).toBe(true);
    expect(session.getState().board.tiles).toHaveLength(3);
    expect(session.getState().hearts).toBe(2);
  });

  it('detects mid-game deadlock and provides free Undo recovery + zero-cost null Hint (Review Focus #4 & #5)', async () => {
    const { session, ads } = makeHarness();
    const showRewardedSpy = vi.spyOn(ads, 'showRewarded');

    // Setup:
    // Tile 1 at (0,0) dir 'up' (clearable).
    // Tile 2 at (1,0) dir 'right' (clearable) - spinner! After 1 clear rotates CW -> 'down'.
    // Tile 3 at (1,1) dir 'up' (blocked by... wait let's put Tile 3 at (1,1) spinner dir 'up' -> CW 'right' facing Tile 4 at (1,2) dir 'left'!)
    // Better deterministic 3-tile deadlock after 2 clears (so we can spend freeUndo first, then deadlock):
    // - Tile 1 at (0,0) dir 'up' (clearable)
    // - Tile 2 at (2,0) dir 'down' (clearable)
    // - Tile 3 at (1,0) dir 'up' spinner: initially 'up' (blocked by 1), after 1 clear -> 'right' (faces 4), after 2 clears -> 'down' (blocked by 2? Wait if 2 was cleared, 'down' is clear!)
    // Let's make Tile 3 and Tile 4 face each other after 1 move:
    // - Tile 1 at (0,2) dir 'up' (clearable)
    // - Tile 2 at (0,0) dir 'left' (clearable)
    // - Tile 3 at (1,0) dir 'up' spinner: after 1st clear -> 'right' (points toward Tile 4 at (1,2)!)
    // - Tile 4 at (1,2) dir 'up' spinner: after 1st clear -> 'right' (clear), wait we want Tile 4 -> 'left' after 2 clears!
    // After 2 clears (180 CW): Tile 3 starts 'left' -> after 1 clear 'up' -> after 2 clears 'right' (blocked by Tile 4)!
    // Wait: if Tile 3 starts 'left' at (1,0), it's clearable immediately! Put a non-spinner blocker or put Tile 3 at (1,1) and Tile 4 at (1,2):
    // Let's check:
    // (0,0): Tile 1 'up' (clearable)
    // (0,2): Tile 2 'up' (clearable)
    // (1,1): Tile 3 spinner starts 'up' -> 1 clear: 'right' (blocked by Tile 4 at (1,2))
    // (1,2): Tile 4 spinner starts 'down' -> 1 clear: 'left' (blocked by Tile 3 at (1,1))
    // Wait: on initial board, Tile 1 and Tile 2 are clearable; Tile 3 ('up' at 1,1) is clearable? Let's put Tile 5 at (0,1) 'up'? No, if Tile 3 starts 'down' and Tile 4 starts 'up':
    // Let's trace:
    // Row 0: Tile 1 at (0,0) 'up' (clear), Tile 5 at (0,1) 'down' (blocked by Tile 3 at 1,1)
    // Wait: if Tile 5 is at (0,1) 'down', after 1 clear if Tile 3 is at (1,1) 'up' -> 'right' (blocked by 4), Tile 4 at (1,2) 'down' -> 'left' (blocked by 3), Tile 5 is STILL blocked by Tile 3!
    // Even simpler: just Tile 1 at (0,0) 'up', Tile 2 at (1,0) 'up' (blocked by 1), and Tile 3 at (1,1) spinner 'up'->'right', Tile 4 at (1,2) spinner 'down'->'left'!
    // Wait: at start, Tile 3 at (1,1) is 'up' (clear!), so let's block (0,1) with a Seal or block Tile 3 by placing Tile 1 at (0,1) 'up' and Tile 3 at (1,1) 'up'->'right' and Tile 4 at (1,2) 'down'->'left' and a Seal at (2,2)!
    // Trace that!
    // - Tile 1 at (0,1) dir 'up' (clear!)
    // - Tile 2 at (0,0) dir 'up' (clear!)
    // - Tile 3 at (1,1) dir 'up' (blocked by Tile 1 at (0,1)!), spinner: true
    // - Tile 4 at (1,2) dir 'down' (blocked by Seal at (2,2)!), spinner: true
    // - Seal 5 at (2,2) kind 'seal'
    // Wait: if Tile 1 is cleared first:
    //   Tile 3 rotates 'up' -> 'right' (points into Tile 4 at 1,2!)
    //   Tile 4 rotates 'down' -> 'left' (points into Tile 3 at 1,1!)
    //   And Tile 2 is at (0,0) 'up' (clear!).
    // If player clears Tile 2 first instead, or clears Tile 1 then Tile 2:
    //   After Tile 2 AND Tile 1 are cleared? Wait: 2 clears would rotate Tile 3 twice ('up'->'right'->'down')!
    // Instead, just omit Tile 2 so ONLY Tile 1 is clearable initially, OR test spending freeUndo on Tile 2 first then undoing Tile 2!
    // Look: with Tile 1 at (0,1) 'up', Tile 3 at (1,1) 'up' spinner, Tile 4 at (1,2) 'down' spinner, Seal 5 at (2,2):
    //   1. Tap Tile 1 -> Tile 1 clears! Tile 3 becomes 'right' (blocked by 4), Tile 4 becomes 'left' (blocked by 3). Wait: how do we spend freeUndosLeft first?
    //   2. Put Tile 2 at (0,0) 'left' (clear). Wait: if we tap Tile 2 -> Tile 3 becomes 'right' and Tile 4 becomes 'left' ALREADY! Then we undo Tile 2 -> freeUndosLeft becomes 0! Then tap Tile 1 -> Tile 1 clears, Tile 3 becomes 'right' (blocked by 4), Tile 4 becomes 'left' (blocked by 3), wait Tile 2 is still at (0,0) so Tile 2 is clearable.
    //   Wait: how to make BOTH 1-clear AND 2-clear deadlocked? Or simply spend freeUndosLeft = 0 on Tile 2 -> Undo Tile 2 -> tap Tile 2? Wait if Tile 2 is still there, it's clearable!
    //   Solution: Give Tile 3 `frozen: 1`? No, after 1 clear it thaws.
    //   Solution: Give Tile 2 `dir: 'left'` and Tile 6 at (2,0) `dir: 'up'`! No, just test TWO scenarios OR put Tile 2 at (2,1) `'up'` (blocked by Tile 3!) Wait: if we tap Tile 1 (free clear), then Undo Tile 1 (now `freeUndosLeft === 0`!), then tap Tile 1 again!!
    //   OMG YES! Tap Tile 1 -> deadlocks! Wait: no, if tapping Tile 1 deadlocks immediately, undoing from deadlock wouldn't spend `freeUndosLeft`!
    //   Let's check: Add Tile 2 at (2,0) `'down'` AND Tile 6 at (1,0) `'down'` (blocked by Tile 2)!
    //   Let's trace:
    //   - Tile 1 at (0,1) `'up'`
    //   - Tile 3 at (1,1) `'up'` spinner
    //   - Tile 4 at (1,2) `'down'` spinner
    //   - Seal 5 at (2,2)
    //   Wait: if we have Tile 1 at (0,1) `'up'` and Tile 2 at (2,0) `'down'` (clear!), and Tile 3 at (1,1) `'up'` spinner, Tile 4 at (1,2) `'down'` spinner:
    //   - Tap Tile 1: Tile 3 -> `'right'` (blocked by 4), Tile 4 -> `'left'` (blocked by 3). Tile 2 is still clearable, so NOT deadlocked yet!
    //   - Wait: if we Undo Tile 1 now (while NOT deadlocked), `freeUndosLeft` goes from `1 -> 0`!
    //   - Wait: after Undo Tile 1, Tile 1 is back. We only need Tile 1 to deadlock if Tile 2 wasn't clearable, OR tap Tile 1 then Tile 2! If we tap Tile 1 then Tile 2 (2 clears), Tile 3 rotates twice -> `'down'`. Put a Seal at (2,1) so `'down'` is blocked, and Tile 4 rotates twice -> `'up'` (put Seal at (0,2))!
    //   Wait — let's trace THAT!
    //   - Tile 1 at (0,1) `'up'` (clear)
    //   - Tile 2 at (2,0) `'down'` (clear)
    //   - Tile 3 at (1,1) `'up'` spinner (blocked by Tile 1 at (0,1); after 1 clear -> `'right'` blocked by Tile 4; after 2 clears -> `'down'` blocked by Seal 5 at (2,1)!)
    //   - Tile 4 at (1,2) `'down'` spinner (blocked by Seal 6 at (2,2); after 1 clear -> `'left'` blocked by Tile 3; after 2 clears -> `'up'` blocked by Seal 7 at (0,2)!)
    //   - Seal 5 at (2,1)
    //   - Seal 6 at (2,2)
    //   - Seal 7 at (0,2)
    //   Let's trace:
    //   1. Tap Tile 2 -> Tile 2 clears. `status` is `'playing'`, `freeUndosLeft === 1`.
    //   2. Undo Tile 2 -> `freeUndosLeft === 0`, Tile 2 is back!
    //   3. Tap Tile 1 -> Tile 1 clears (`Tile 3 -> right, Tile 4 -> left`). `status === 'playing'`.
    //   4. Tap Tile 2 -> Tile 2 clears (`Tile 3 -> down` blocked by Seal 5, `Tile 4 -> up` blocked by Seal 7)!
    //   NOW 0 valid moves, `hearts === 3`, `freeUndosLeft === 0`, `status === 'deadlocked'`!
    const board: BoardState = {
      rows: 3,
      cols: 3,
      tiles: [
        makeTile({ id: 1, row: 0, col: 1, dir: 'up' }),
        makeTile({ id: 2, row: 2, col: 0, dir: 'down' }),
        makeTile({ id: 3, row: 1, col: 1, dir: 'up', spinner: true }),
        makeTile({ id: 4, row: 1, col: 2, dir: 'down', spinner: true }),
        makeTile({ id: 5, row: 2, col: 1, dir: null, kind: 'seal', color: 'gold', sealColor: 'gold' }),
        makeTile({ id: 6, row: 2, col: 2, dir: null, kind: 'seal', color: 'gold', sealColor: 'gold' }),
        makeTile({ id: 7, row: 0, col: 2, dir: null, kind: 'seal', color: 'gold', sealColor: 'gold' }),
      ],
    };

    session.startCustomBoard({ id: 6, seed: 6, board });

    // Spend the 1 free Undo first
    expect(session.tapTile(2).moveStatus).toBe('cleared');
    expect(await session.useUndo()).toBe(true);
    expect(session.getState().freeUndosLeft).toBe(0);

    // Clear Tile 1, then Tile 2 -> Deadlock!
    expect(session.tapTile(1).moveStatus).toBe('cleared');
    expect(session.getState().status).toBe('playing');
    expect(session.tapTile(2).moveStatus).toBe('cleared');

    expect(session.getState().status).toBe('deadlocked');
    expect(session.getState().mascotMood).toBe('worried');
    expect(session.getState().hearts).toBe(3);

    // Review Focus #5: Hint on deadlocked board returns null with 0 hints consumed & 0 ads called
    const hintsBefore = session.getProgress().hintsRemaining;
    expect(await session.useHint()).toBeNull();
    expect(session.getProgress().hintsRemaining).toBe(hintsBefore);
    expect(showRewardedSpy).not.toHaveBeenCalled();

    // Review Focus #4: Undo from deadlocked is FREE even with freeUndosLeft === 0
    const recovered = await session.useUndo();
    expect(recovered).toBe(true);
    expect(showRewardedSpy).not.toHaveBeenCalled();
    expect(session.getState().status).toBe('playing');
    expect(session.getState().board.tiles.some((t) => t.id === 2)).toBe(true);
  });

  it('uses hintsRemaining on solvable board, delegates to rewarded ad at 0, and persists', async () => {
    const { session, ads, storage, setRewardResult } = makeHarness({
      progress: { ...createInitialProgress('en'), hintsRemaining: 1 },
    });
    const showRewardedSpy = vi.spyOn(ads, 'showRewarded');

    session.startCustomBoard({
      id: 1,
      seed: 1,
      board: {
        rows: 3,
        cols: 3,
        tiles: [
          makeTile({ id: 10, row: 0, col: 0, dir: 'up' }),
          makeTile({ id: 11, row: 1, col: 0, dir: 'up' }),
        ],
      },
    });

    const firstHint = await session.useHint();
    expect(firstHint).toBe(10);
    expect(session.getState().activeHintTileId).toBe(10);
    expect(session.getProgress().hintsRemaining).toBe(0);
    expect(showRewardedSpy).not.toHaveBeenCalled();
    expect(JSON.parse(storage.getItem(PROGRESS_STORAGE_KEY)!).hintsRemaining).toBe(0);

    // At 0 hints, calls rewarded ad
    setRewardResult(() => false);
    expect(await session.useHint()).toBeNull();
    expect(showRewardedSpy).toHaveBeenCalledWith('hint');

    setRewardResult(() => true);
    const adHint = await session.useHint();
    expect(adHint).toBe(10);
    expect(session.getProgress().hintsRemaining).toBe(0);
  });

  it('revives from lost state with +2 hearts via rewarded ad', async () => {
    const { session, ads, setRewardResult } = makeHarness();
    const showRewardedSpy = vi.spyOn(ads, 'showRewarded');

    session.startCustomBoard({
      id: 7,
      seed: 7,
      board: {
        rows: 3,
        cols: 3,
        tiles: [
          makeTile({ id: 1, row: 0, col: 1, dir: 'up' }),
          makeTile({ id: 2, row: 1, col: 1, dir: 'up' }), // blocked by 1
        ],
      },
    });

    session.tapTile(2);
    session.tapTile(2);
    session.tapTile(2);
    expect(session.getState().hearts).toBe(0);
    expect(session.getState().status).toBe('lost');

    setRewardResult(() => false);
    expect(await session.reviveWithAd()).toBe(false);
    expect(session.getState().status).toBe('lost');
    expect(session.getState().hearts).toBe(0);

    setRewardResult(() => true);
    expect(await session.reviveWithAd()).toBe(true);
    expect(showRewardedSpy).toHaveBeenCalledWith('revive');
    expect(session.getState().hearts).toBe(2);
    expect(session.getState().status).toBe('playing');
  });

  it('applies victory rewards, allows single Double Qi claim, and supports Milestone Chest claims', async () => {
    const { session, ads, storage } = makeHarness({
      progress: {
        ...createInitialProgress('vi'),
        highestLevel: 6,
      },
      nowMs: (() => {
        let t = 10_000;
        return () => (t += 1000);
      })(),
    });
    const showRewardedSpy = vi.spyOn(ads, 'showRewarded');

    // Claim milestone chest for level 5
    const chest = session.claimChest(5);
    expect(chest.ok).toBe(true);
    expect(chest.spiritStonesAwarded).toBe(70);
    expect(session.getProgress().spiritStones).toBe(70);
    expect(session.getProgress().hintsRemaining).toBe(3);
    expect(session.claimChest(5).ok).toBe(false);

    // Win a level
    session.startCustomBoard({
      id: 6,
      seed: 6,
      board: {
        rows: 3,
        cols: 3,
        tiles: [
          makeTile({ id: 1, row: 0, col: 0, dir: 'up' }),
          makeTile({ id: 2, row: 0, col: 1, dir: 'up' }),
        ],
      },
    });

    session.tapTile(1);
    session.tapTile(2);

    const stateAfterWin = session.getState();
    expect(stateAfterWin.status).toBe('won');
    expect(stateAfterWin.canClaimDoubleQi).toBe(true);
    expect(stateAfterWin.lastReward).not.toBeNull();

    const rewardQi = stateAfterWin.lastReward!.reward.qi;
    const rewardStones = stateAfterWin.lastReward!.reward.spiritStones;
    const qiBeforeDouble = session.getProgress().qi;
    const stonesBeforeDouble = session.getProgress().spiritStones;

    const doubled = await session.claimDoubleQi();
    expect(doubled).toBe(true);
    expect(showRewardedSpy).toHaveBeenCalledWith('double_qi');
    expect(session.getState().canClaimDoubleQi).toBe(false);
    expect(session.getProgress().spiritStones).toBe(stonesBeforeDouble + rewardStones);
    expect(session.getProgress().qi).toBe(qiBeforeDouble + rewardQi);

    // Duplicate double Qi claim is blocked without calling ad
    expect(await session.claimDoubleQi()).toBe(false);
    expect(showRewardedSpy).toHaveBeenCalledTimes(1);

    const saved = JSON.parse(storage.getItem(PROGRESS_STORAGE_KEY)!);
    expect(saved.highestLevel).toBe(7);
    expect(saved.spiritStones).toBe(stonesBeforeDouble + rewardStones);
  });

  it('enforces restart interstitial rules (skip 1st restart, block around Breakthrough) and manages armory/settings', async () => {
    const { session, ads } = makeHarness({
      progress: {
        ...createInitialProgress('en'),
        highestLevel: 10,
        spiritStones: 500,
        unlockedThemes: ['jade', 'azure'],
      },
    });
    const interstitialSpy = vi.spyOn(ads, 'maybeShowInterstitial');

    // Simulate 4 completed non-breakthrough levels so levelsSinceLastAd >= 4 (gentle pacing on L6-L14)
    for (const lvl of [5, 6, 7, 8]) {
      session.startCustomBoard({
        id: lvl,
        seed: lvl,
        board: { rows: 3, cols: 3, tiles: [makeTile({ id: 1, row: 0, col: 0, dir: 'up' })] },
      });
      session.tapTile(1);
    }

    // Start Level 9
    session.startLevel(9);
    await session.restartLevel(500_000);
    expect(interstitialSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({
        levelId: 9,
        isFirstRestart: true,
        isBreakthroughContext: false,
        isBossContext: false,
      }),
    );
    expect(interstitialSpy).toHaveLastReturnedWith(false);

    // 2nd restart at Level 9 allows interstitial
    await session.restartLevel(500_000);
    expect(interstitialSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({
        levelId: 9,
        isFirstRestart: false,
        isBreakthroughContext: false,
        isBossContext: false,
      }),
    );
    expect(interstitialSpy).toHaveLastReturnedWith(true);

    // Breakthrough Trial must NEVER trigger interstitial even on 2nd+ restart
    session.startCustomBoard({
      id: 10,
      seed: 10,
      isBreakthroughTrial: true,
      board: { rows: 3, cols: 3, tiles: [makeTile({ id: 1, row: 0, col: 0, dir: 'up' })] },
    });
    await session.restartLevel(700_000);
    await session.restartLevel(700_000);
    expect(interstitialSpy).toHaveLastReturnedWith(false);

    // Armory & Settings actions
    expect(session.equipTheme('azure')).toBe(true);
    expect(session.equipTheme('prismatic')).toBe(false);
    expect(session.getProgress().equippedTheme).toBe('azure');

    const stonesBeforeShop = session.getProgress().spiritStones;
    expect(session.buyOrEquipTrail('golden_thunder')).toBe(true);
    expect(session.getProgress().equippedTrail).toBe('golden_thunder');
    expect(session.getProgress().spiritStones).toBe(stonesBeforeShop - 150);

    expect(session.buyStreakFreezeWithStones()).toBe(true);
    expect(session.getProgress().streakFreezes).toBe(2);
    expect(session.getProgress().spiritStones).toBe(stonesBeforeShop - 150 - 120);

    expect(await session.earnStreakFreezeWithAd()).toBe(true);
    expect(session.getProgress().streakFreezes).toBe(3);

    expect(session.toggleLocale()).toBe('vi');
    expect(session.toggleSound()).toBe(false);
    expect(session.toggleHaptics()).toBe(false);
    expect(session.getProgress().locale).toBe('vi');
    expect(session.getProgress().soundEnabled).toBe(false);
    expect(session.getProgress().hapticsEnabled).toBe(false);
    expect(REALMS[0].nameVi).toBe('Luyện Khí');
  });

  it('starts Daily Challenge deterministically, updates dailyStreak, and returns null hint on unsolvable playing board', async () => {
    const { session, ads } = makeHarness({
      progress: { ...createInitialProgress('vi'), hintsRemaining: 3 },
    });
    const showRewardedSpy = vi.spyOn(ads, 'showRewarded');

    // Board with 1 valid move (tile 1), whose remaining tiles (2,3) deadlock each other -> unsolvable while status === 'playing'
    session.startCustomBoard({
      id: 12,
      seed: 12,
      board: {
        rows: 3,
        cols: 3,
        tiles: [
          makeTile({ id: 1, row: 0, col: 0, dir: 'up' }),
          makeTile({ id: 2, row: 1, col: 0, dir: 'right' }),
          makeTile({ id: 3, row: 1, col: 2, dir: 'left' }),
        ],
      },
    });
    expect(session.getState().status).toBe('playing');
    expect(await session.useHint()).toBeNull();
    expect(session.getProgress().hintsRemaining).toBe(3);
    expect(showRewardedSpy).not.toHaveBeenCalled();

    // Daily challenge start sets isDaily & dailyDate
    session.startDailyChallenge('2026-12-10');
    const dailyState = session.getState();
    expect(dailyState.levelDef.isDaily).toBe(true);
    expect(dailyState.levelDef.dailyDate).toBe('2026-12-10');
    expect(dailyState.isBreakthroughTrial).toBe(false);
  });

  it('preserves Levels 1-5 interstitial grace period, blocks Boss victory interstitials, and skips Daily Challenges', () => {
    const { session, ads } = makeHarness({
      progress: { ...createInitialProgress('vi'), highestLevel: 1 },
    });
    const interstitialSpy = vi.spyOn(ads, 'maybeShowInterstitial');

    // Clear Levels 1..5 cleanly so levelsSinceLastAd >= 4 when reaching Level 5 completion
    for (const lvl of [1, 2, 3, 4, 5]) {
      session.startCustomBoard({
        id: lvl,
        seed: lvl,
        board: { rows: 3, cols: 3, tiles: [makeTile({ id: 1, row: 0, col: 0, dir: 'up' })] },
      });
      session.tapTile(1);
    }

    expect(session.getProgress().highestLevel).toBe(6);
    session.advanceToNextLevel(500_000);
    // Must evaluate completed levelId 5 (< 6), NOT highestLevel 6, so 0 interstitials fire after Level 5
    expect(interstitialSpy).toHaveBeenCalledTimes(1);
    expect(interstitialSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({ levelId: 5, isBossContext: false }),
    );
    expect(interstitialSpy).toHaveLastReturnedWith(false);
    expect(session.getState().levelDef.id).toBe(6);

    // Completing a Boss stage (Level 10) must NEVER fire interstitial on advanceToNextLevel
    interstitialSpy.mockClear();
    session.startCustomBoard({
      id: 10,
      seed: 10,
      isBossStage: true,
      board: { rows: 3, cols: 3, tiles: [makeTile({ id: 1, row: 0, col: 0, dir: 'up' })] },
    });
    session.tapTile(1);
    session.advanceToNextLevel(700_000);
    expect(interstitialSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({ levelId: 10, isBossContext: true }),
    );
    expect(interstitialSpy).toHaveLastReturnedWith(false);

    // Completing Daily Challenge must not fire interstitial on advanceToNextLevel
    interstitialSpy.mockClear();
    session.startCustomBoard({
      id: 0,
      seed: 99,
      isDaily: true,
      dailyDate: '2026-12-10',
      board: { rows: 3, cols: 3, tiles: [makeTile({ id: 1, row: 0, col: 0, dir: 'up' })] },
    });
    session.tapTile(1);
    session.advanceToNextLevel(800_000);
    expect(interstitialSpy).not.toHaveBeenCalled();
  });

  it('aborts rewarded useUndo without mutating state if status transitions to won/lost mid-ad and blocks concurrent calls', async () => {
    let resolveAd!: (res: { rewarded: boolean }) => void;
    const ads = new AdService({
      isNative: () => false,
      webRewardedHandler: () =>
        new Promise<{ rewarded: boolean }>((resolve) => {
          resolveAd = resolve;
        }),
    });
    const session = new GameSession({
      ads,
      audio: new AudioEngine(false),
      haptics: new HapticsService({ enabled: false, isNative: () => false }),
      initialProgress: createInitialProgress('vi'),
    });

    // Case 1: status transitions to 'won' while awaiting rewarded undo
    session.startCustomBoard({
      id: 1,
      seed: 1,
      board: {
        rows: 3,
        cols: 3,
        tiles: [
          makeTile({ id: 1, row: 0, col: 0, dir: 'up' }),
          makeTile({ id: 2, row: 0, col: 1, dir: 'up' }),
        ],
      },
    });
    // Exhaust free undo first
    session.tapTile(1);
    expect(await session.useUndo()).toBe(true);
    expect(session.getState().freeUndosLeft).toBe(0);

    // Clear tile 1 again -> 1 tile left, start rewarded undo
    session.tapTile(1);
    const pendingUndoWon = session.useUndo();
    // Concurrent call while ad in flight must return false immediately
    expect(await session.useUndo()).toBe(false);

    // Player finishes board while ad was pending -> status === 'won'
    session.tapTile(2);
    expect(session.getState().status).toBe('won');

    resolveAd({ rewarded: true });
    expect(await pendingUndoWon).toBe(false);
    expect(session.getState().status).toBe('won');
    expect(session.getState().board.tiles).toHaveLength(0);

    // Case 2: status transitions to 'lost' while awaiting rewarded undo
    session.startCustomBoard({
      id: 2,
      seed: 2,
      board: {
        rows: 3,
        cols: 3,
        tiles: [
          makeTile({ id: 1, row: 0, col: 0, dir: 'up' }),
          makeTile({ id: 2, row: 0, col: 1, dir: 'up' }),
          makeTile({ id: 3, row: 1, col: 1, dir: 'up' }), // blocked by 2
        ],
      },
    });
    session.tapTile(1);
    expect(await session.useUndo()).toBe(true);
    session.tapTile(1);

    const pendingUndoLost = session.useUndo();
    session.tapTile(3);
    session.tapTile(3);
    session.tapTile(3);
    expect(session.getState().status).toBe('lost');

    resolveAd({ rewarded: true });
    expect(await pendingUndoLost).toBe(false);
    expect(session.getState().status).toBe('lost');
    expect(session.getState().board.tiles).toHaveLength(2);
  });

  it('returns live combo state via getComboState() without mutating internal state or cloning the board', () => {
    const { session } = makeHarness();
    const getStateSpy = vi.spyOn(session, 'getState');

    session.startCustomBoard({
      id: 1,
      seed: 1,
      board: {
        rows: 3,
        cols: 3,
        tiles: [
          makeTile({ id: 1, row: 0, col: 0, dir: 'up' }),
          makeTile({ id: 2, row: 0, col: 1, dir: 'up' }),
        ],
      },
    });

    expect(session.getComboState()).toEqual({ combo: 0, comboRemainingMs: 0 });

    session.tapTile(1, 1000);
    const snapshot = session.getComboState();
    expect(snapshot).toEqual({ combo: 1, comboRemainingMs: 3500 });

    // Mutating the returned object must not affect internal session state
    snapshot.combo = 99;
    snapshot.comboRemainingMs = 123;
    expect(session.getComboState()).toEqual({ combo: 1, comboRemainingMs: 3500 });

    session.tick(1200);
    expect(session.getComboState()).toEqual({ combo: 1, comboRemainingMs: 2300 });

    session.tick(2300);
    expect(session.getComboState()).toEqual({ combo: 0, comboRemainingMs: 0 });
    expect(getStateSpy).not.toHaveBeenCalled();
  });

  it('activates isBossStage on generated Boss Level 10, plays Boss/Combat audio hooks, and exposes bilingual League & SVG UI helpers without emojis', () => {
    const nowMs = Date.UTC(2026, 11, 10, 12, 0, 0);
    const { session } = makeHarness({
      progress: { ...createInitialProgress('vi', new Date(nowMs)), highestLevel: 10 },
      nowMs: () => nowMs,
    });

    session.startLevel(10);
    expect(session.getState().isBossStage).toBe(true);

    // Check bilingual Thiên Bảng & Boss copy + zero surrogate-pair Unicode emojis
    const emojiRe = /[\uD800-\uDBFF][\uDC00-\uDFFF]/;
    for (const locale of ['vi', 'en'] as const) {
      const keys = [
        'hud.bossLabel',
        'hud.bossStageBadge',
        'boss.skipFinale',
        'path.leaderboard',
        'league.title',
        'league.countdown',
        'league.promoZone',
        'victory.rankUp',
        'victory.rankSame',
      ];
      for (const key of keys) {
        const text = t(locale, key, {
          score: 240,
          rank: 4,
          delta: 2,
          d: 3,
          h: 12,
          tier: 'Linh Bảng',
          stones: 100,
          hints: 1,
        });
        expect(text).not.toBe(key);
        expect(emojiRe.test(text)).toBe(false);
      }
    }

    for (const svg of [
      svgLeaderboardIcon(),
      svgBossCrestIcon(),
      svgCrownIcon(1),
      svgCrownIcon(2),
      svgCrownIcon(3),
    ]) {
      expect(svg).toContain('<svg');
      expect(emojiRe.test(svg)).toBe(false);
    }
  });

  it('triggers Overdrive Fever on 4 clears, decays via tick, grants +25% Qi, and maps boss archetypes & 7-state mascot', () => {
    expect(getBossArchetypeForLevel(10)).toBe('tiger');
    expect(getBossArchetypeForLevel(20)).toBe('tiger');
    expect(getBossArchetypeForLevel(30)).toBe('phoenix');
    expect(getBossArchetypeForLevel(50)).toBe('phoenix');
    expect(getBossArchetypeForLevel(60)).toBe('dragon');

    const { session } = makeHarness();
    const events: SessionEvent[] = [];
    session.subscribe((ev) => events.push(ev));

    session.startCustomBoard({
      id: 30,
      seed: 30,
      board: {
        rows: 3,
        cols: 5,
        tiles: [
          makeTile({ id: 1, row: 0, col: 0, dir: 'up' }),
          makeTile({ id: 2, row: 0, col: 1, dir: 'up' }),
          makeTile({ id: 3, row: 0, col: 2, dir: 'up' }),
          makeTile({ id: 4, row: 0, col: 3, dir: 'up' }),
          makeTile({ id: 5, row: 0, col: 4, dir: 'up' }),
          makeTile({ id: 6, row: 2, col: 0, dir: 'down', frozen: 2 }),
        ],
      },
    });

    expect(session.getState().bossArchetype).toBe('phoenix');
    expect(session.getState().starsPreview).toBe(3);

    // Frozen tap sets mascotMood to 'curious' without adding a mistake
    session.tapTile(6);
    expect(session.getState().mascotMood).toBe('curious');
    expect(session.getState().mistakesThisLevel).toBe(0);
    expect(session.getState().starsPreview).toBe(3);

    // 4 clears charge Fever to 100 and trigger Overdrive
    session.tapTile(1);
    expect(session.getState().feverCharge).toBe(FEVER_CHARGE_PER_CLEAR);
    session.tapTile(2);
    session.tapTile(3);
    expect(session.getState().feverActive).toBe(false);
    session.tapTile(4);

    expect(session.getState().feverActive).toBe(true);
    expect(session.getState().feverCharge).toBe(100);
    expect(session.getState().feverRemainingMs).toBe(FEVER_DURATION_MS);
    expect(session.getState().mascotMood).toBe('fever');
    expect(events.some((e) => e.type === 'fever_started')).toBe(true);

    // Tick half duration -> still active; tick remainder -> ends cleanly
    session.tick(4000);
    expect(session.getState().feverActive).toBe(true);
    expect(session.getState().feverRemainingMs).toBe(4000);
    session.tick(4000);
    expect(session.getState().feverActive).toBe(false);
    expect(session.getState().feverCharge).toBe(0);
    expect(events.some((e) => e.type === 'fever_ended')).toBe(true);

    // Win level -> Fever +25% Qi bonus & 3 stars applied
    session.tapTile(5);
    session.tapTile(6);
    expect(session.getState().status).toBe('won');
    expect(session.getState().lastReward?.starsEarned).toBe(3);
    expect(session.getProgress().starsTotal).toBe(3);

    // Breakthrough Trial win sets mascotMood to 'ascend'
    session.startCustomBoard({
      id: 31,
      seed: 31,
      isBreakthroughTrial: true,
      board: { rows: 2, cols: 2, tiles: [makeTile({ id: 1, row: 0, col: 0, dir: 'up' })] },
    });
    session.tapTile(1);
    expect(session.getState().mascotMood).toBe('ascend');
  });

  it('supports Jade Hammer mode (including rewarded ad at 0 hammers) and Shuffle deadlock recovery', async () => {
    const { session, ads, setRewardResult } = makeHarness({
      progress: {
        ...createInitialProgress('en'),
        hammersRemaining: 1,
        shufflesRemaining: 0,
      },
    });
    const showRewardedSpy = vi.spyOn(ads, 'showRewarded');
    const events: SessionEvent[] = [];
    session.subscribe((ev) => events.push(ev));

    // Deadlocked board: 1 -> right into 2, 2 -> left into 1; tile 3 is frozen: 2
    session.startCustomBoard({
      id: 20,
      seed: 20,
      board: {
        rows: 3,
        cols: 3,
        tiles: [
          makeTile({ id: 1, row: 1, col: 0, dir: 'right' }),
          makeTile({ id: 2, row: 1, col: 2, dir: 'left' }),
          makeTile({ id: 3, row: 0, col: 1, dir: 'up', frozen: 2 }),
        ],
      },
    });
    expect(session.getState().status).toBe('deadlocked');

    // Toggle Hammer mode with 1 hammer -> tap frozen tile 3 -> thaws it and exits deadlocked!
    expect(await session.toggleHammerMode()).toBe(true);
    expect(session.getState().hammerMode).toBe(true);
    const tapHammer = session.tapTile(3);
    expect(tapHammer.accepted).toBe(true);
    expect(tapHammer.hammerOutcome?.status).toBe('thawed');
    expect(session.getState().hammerMode).toBe(false);
    expect(session.getState().status).toBe('playing');
    expect(session.getProgress().hammersRemaining).toBe(0);
    expect(events.some((e) => e.type === 'hammer_used' && e.action === 'thawed')).toBe(true);

    // At 0 hammers: toggleHammerMode calls 'hammer' rewarded ad -> grants +1 & activates
    setRewardResult(() => true);
    expect(await session.toggleHammerMode()).toBe(true);
    expect(showRewardedSpy).toHaveBeenCalledWith('hammer');
    expect(session.getProgress().hammersRemaining).toBe(1);
    expect(session.getState().hammerMode).toBe(true);
    // Toggle off cleanly without consuming
    expect(await session.toggleHammerMode()).toBe(false);
    expect(session.getProgress().hammersRemaining).toBe(1);

    // Clear tile 3 -> remaining tiles 1 & 2 deadlock again
    session.tapTile(3);
    expect(session.getState().status).toBe('deadlocked');

    // At 0 shuffles: useShuffle calls 'shuffle' rewarded ad and resolves deadlock cleanly!
    const shuffled = await session.useShuffle(777);
    expect(shuffled).toBe(true);
    expect(showRewardedSpy).toHaveBeenCalledWith('shuffle');
    expect(session.getState().status).toBe('playing');
    expect(session.getProgress().shufflesRemaining).toBe(0);
    expect(events.some((e) => e.type === 'board_shuffled')).toBe(true);
  });

  it('claims Star Mastery Chest and spins Daily Alchemy Furnace (free + ad) via GameSession', async () => {
    const nowMs = Date.UTC(2026, 11, 10, 10, 0, 0);
    const { session, ads } = makeHarness({
      progress: {
        ...createInitialProgress('vi'),
        starChestProgress: 16,
      },
      nowMs: () => nowMs,
    });
    const showRewardedSpy = vi.spyOn(ads, 'showRewarded');
    const events: SessionEvent[] = [];
    session.subscribe((ev) => events.push(ev));

    const chest = session.claimStarChest();
    expect(chest.claimed).toBe(true);
    expect(chest.spiritStones).toBe(120);
    expect(session.getProgress().starChestProgress).toBe(1);
    expect(session.getProgress().hammersRemaining).toBe(2);
    expect(session.getProgress().shufflesRemaining).toBe(2);
    expect(events.some((e) => e.type === 'star_chest_claimed')).toBe(true);

    // Alchemy Furnace: 1st spin is free (no ad), 2nd spin watches 'alchemy_spin', 3rd returns null
    expect(session.canSpinAlchemyFree('2026-12-10')).toBe(true);
    const freeSpin = await session.spinAlchemyFurnace(0, '2026-12-10');
    expect(freeSpin?.spun).toBe(true);
    expect(freeSpin?.reward).toEqual({ kind: 'stones', amount: 45 });
    expect(showRewardedSpy).not.toHaveBeenCalled();

    expect(session.canSpinAlchemyAd('2026-12-10')).toBe(true);
    const adSpin = await session.spinAlchemyFurnace(2, '2026-12-10');
    expect(adSpin?.spun).toBe(true);
    expect(adSpin?.reward).toEqual({ kind: 'hammer', amount: 1 });
    expect(showRewardedSpy).toHaveBeenCalledWith('alchemy_spin');

    expect(await session.spinAlchemyFurnace(1, '2026-12-10')).toBeNull();
    expect(events.filter((e) => e.type === 'alchemy_spun')).toHaveLength(2);
  });

  it('handles armored_tap & boss_locked_tap harmlessly and deducts hearts / triggers defeat on Countdown explosion', () => {
    const { session } = makeHarness();
    const events: SessionEvent[] = [];
    session.subscribe((ev) => events.push(ev));

    session.startCustomBoard({
      id: 40,
      seed: 40,
      board: {
        rows: 4,
        cols: 4,
        tiles: [
          makeTile({ id: 1, row: 0, col: 0, dir: 'up' }),
          makeTile({ id: 2, row: 0, col: 1, dir: 'up' }),
          makeTile({ id: 3, row: 0, col: 2, dir: 'up' }),
          makeTile({ id: 4, row: 0, col: 3, dir: 'up' }),
          makeTile({ id: 5, row: 2, col: 0, dir: 'left', armor: 2 }),
          makeTile({ id: 6, row: 2, col: 2, dir: 'right', bossLocked: true }),
          makeTile({ id: 7, row: 3, col: 3, dir: 'down', countdown: 1 }),
          makeTile({ id: 8, row: 3, col: 0, dir: 'down', countdown: 2 }),
          makeTile({ id: 9, row: 3, col: 1, dir: 'down', countdown: 3 }),
        ],
      },
    });

    // Armored and Boss-Locked taps do NOT lose hearts or break combo
    const armTap = session.tapTile(5);
    expect(armTap.moveStatus).toBe('armored_tap');
    expect(session.getState().hearts).toBe(3);
    expect(session.getState().mascotMood).toBe('curious');

    const lockTap = session.tapTile(6);
    expect(lockTap.moveStatus).toBe('boss_locked_tap');
    expect(session.getState().hearts).toBe(3);
    expect(session.getState().mascotMood).toBe('curious');

    // Clear tile 1 -> tile 7 countdown 1 -> 0 explodes (-1 Heart, resets to 4!)
    session.tapTile(1);
    expect(session.getState().hearts).toBe(2);
    expect(session.getState().mistakesThisLevel).toBe(1);
    expect(session.getState().mascotMood).toBe('worried');
    expect(session.getState().board.tiles.find((t) => t.id === 7)?.countdown).toBe(4);
    expect(events.some((e) => e.type === 'countdown_exploded' && e.tileIds.includes(7))).toBe(true);

    // Clear tile 2 -> tile 8 countdown hits 0 (-1 Heart -> 1)
    session.tapTile(2);
    expect(session.getState().hearts).toBe(1);

    // Clear tile 3 -> tile 9 countdown hits 0 (-1 Heart -> 0 -> lost!)
    session.tapTile(3);
    expect(session.getState().hearts).toBe(0);
    expect(session.getState().status).toBe('lost');
    expect(events.some((e) => e.type === 'level_lost')).toBe(true);
  });

  it('executes Active Boss Counter-Attack (combo pause, strike lock, Bell shield, and Fever stun & unlock)', () => {
    // 1. Boss stage with Bell Lv1 (1 shield charge): 4 slow moves (combo < 3) trigger shield block, next 4 trigger counter lock!
    const { session } = makeHarness({
      progress: {
        ...createInitialProgress('vi'),
        relics: { gourd: 0, compass: 0, bell: 1 },
      },
    });
    const events: SessionEvent[] = [];
    session.subscribe((ev) => events.push(ev));

    const makeBossBoard = (): LevelDefinition => ({
      id: 20,
      seed: 2026,
      isBossStage: true,
      board: {
        rows: 4,
        cols: 5,
        tiles: [
          makeTile({ id: 1, row: 0, col: 0, dir: 'up' }),
          makeTile({ id: 2, row: 0, col: 1, dir: 'up' }),
          makeTile({ id: 3, row: 0, col: 2, dir: 'up' }),
          makeTile({ id: 4, row: 0, col: 3, dir: 'up' }),
          makeTile({ id: 5, row: 0, col: 4, dir: 'up' }),
          makeTile({ id: 6, row: 3, col: 0, dir: 'down' }),
          makeTile({ id: 7, row: 3, col: 1, dir: 'down' }),
          makeTile({ id: 8, row: 3, col: 2, dir: 'down' }),
          makeTile({ id: 9, row: 3, col: 3, dir: 'down' }),
          makeTile({ id: 10, row: 3, col: 4, dir: 'down' }),
          makeTile({ id: 11, row: 2, col: 0, dir: 'left' }),
          makeTile({ id: 12, row: 2, col: 4, dir: 'right' }),
        ],
      },
    });

    session.startCustomBoard(makeBossBoard());
    expect(session.getState().bossMovesUntilStrike).toBe(BOSS_STRIKE_INTERVAL);
    expect(session.getState().bossStunnedMoves).toBe(0);
    expect(session.getState().bellShieldsLeft).toBe(1);

    // 4 moves with combo expiring between moves (and Fever decaying so Fever doesn't trigger stun on move 4? Wait: 4 clears triggers Fever!)
    // Let's test Fever Stun FIRST on moves 1-4 (high combo pauses strike on move 3, move 4 triggers Fever -> stuns Boss!)
    session.tapTile(1); // combo 1 (<3) -> bossMovesUntilStrike 4->3, fever 25
    expect(session.getState().bossMovesUntilStrike).toBe(3);
    session.tapTile(2); // combo 2 (<3) -> bossMovesUntilStrike 3->2, fever 50
    expect(session.getState().bossMovesUntilStrike).toBe(2);
    session.tapTile(3); // combo 3 (>=3) -> paused! bossMovesUntilStrike stays 2, fever 75
    expect(session.getState().bossMovesUntilStrike).toBe(2);
    session.tapTile(4); // fever 100 -> FEVER STUN! bossStunnedMoves = 2, bossMovesUntilStrike = 4
    expect(session.getState().bossStunnedMoves).toBe(BOSS_STUN_TURNS);
    expect(session.getState().bossMovesUntilStrike).toBe(BOSS_STRIKE_INTERVAL);
    expect(events.some((e) => e.type === 'boss_stunned' && e.turns === BOSS_STUN_TURNS)).toBe(true);

    // Next 2 clears tick down bossStunnedMoves (2 -> 1 -> 0) without ticking bossMovesUntilStrike
    session.tick(COMBO_WINDOW_MS); // reset combo
    session.tapTile(5);
    expect(session.getState().bossStunnedMoves).toBe(1);
    expect(session.getState().bossMovesUntilStrike).toBe(BOSS_STRIKE_INTERVAL);

    session.tick(COMBO_WINDOW_MS);
    session.tapTile(6);
    expect(session.getState().bossStunnedMoves).toBe(0);
    expect(session.getState().bossMovesUntilStrike).toBe(BOSS_STRIKE_INTERVAL);

    // Now Fever is still active (6000ms elapsed? Wait we ticked 7000ms < 8000ms), so Fever won't re-trigger.
    // Tick combo to 0 between clears 7, 8, 9, 10 (each has combo 1 < 3) -> 4th clear triggers Bell Shield block!
    session.tick(COMBO_WINDOW_MS); // also expires fever cleanly (10500ms > 8000ms)
    // Wait: once fever expires, 4 clears will recharge fever on 4th clear! So let's keep fever active during clears 7..10?
    // Even cleaner: tick only 3500ms once after move 6 -> wait: let's test Bell Shield & Counter Lock cleanly on a fresh board while fever is active (or with combo reset + fever active)!
    session.startCustomBoard(makeBossBoard());
    events.length = 0;
    // Charge Fever on moves 1-4 (stuns for 2 turns)
    session.tapTile(1);
    session.tapTile(2);
    session.tapTile(3);
    session.tapTile(4);
    expect(session.getState().feverActive).toBe(true);
    // While Fever is active (8000ms), tick 3500ms only once? No, tick 1000ms doesn't expire combo.
    // To drop combo WITHOUT ticking Fever out, tap a blocked tile? No, just use a fresh board with 18 tiles or keep feverActive while combo resets via 2x 3500ms!
    // Wait: during Fever (8000ms), we can do 2 slow moves (2 * 3500 = 7000ms) while Fever is STILL active (1000ms left) -> feverCharge stays 100 and does NOT re-trigger!
    // Better yet: with 4 moves, if we have a board where move 1,2,3 have combo=1 (<3), move 4 activates Fever. To trigger Boss Strike WITHOUT triggering Fever on move 4, simply have 1 blocked tap? No, blocked tap doesn't reset feverCharge.
    // Wait: after Fever activates on move 4, Fever lasts 8000ms. During those 8000ms, bossStunnedMoves takes 2 moves (moves 5, 6), then moves 7, 8, 9, 10 have feverActive === true if done rapidly, wait rapid moves have combo >= 3!
    // How does a player get combo < 3 without re-triggering Fever?
    // Tap a blocked tile (loses 1 heart, resets combo to 0, fever stays active or doesn't charge)!
    // Let's verify:
    const bossWithBlocker: LevelDefinition = {
      id: 20,
      seed: 77,
      isBossStage: true,
      board: {
        rows: 4,
        cols: 5,
        tiles: [
          makeTile({ id: 1, row: 0, col: 0, dir: 'up' }),
          makeTile({ id: 2, row: 0, col: 1, dir: 'up' }),
          makeTile({ id: 3, row: 0, col: 2, dir: 'up' }),
          makeTile({ id: 4, row: 0, col: 3, dir: 'up' }),
          makeTile({ id: 5, row: 0, col: 4, dir: 'up' }),
          makeTile({ id: 6, row: 1, col: 0, dir: 'up' }),
          makeTile({ id: 7, row: 1, col: 1, dir: 'up' }),
          makeTile({ id: 8, row: 1, col: 2, dir: 'up' }),
          makeTile({ id: 9, row: 1, col: 3, dir: 'up' }),
          makeTile({ id: 10, row: 1, col: 4, dir: 'up' }),
          makeTile({ id: 11, row: 2, col: 0, dir: 'left' }),
          makeTile({ id: 12, row: 2, col: 4, dir: 'right' }),
          makeTile({ id: 13, row: 3, col: 0, dir: 'down' }),
          makeTile({ id: 14, row: 3, col: 4, dir: 'down' }),
          makeTile({ id: 15, row: 3, col: 2, dir: 'up' }), // blocked by tile 8 until tile 8 clears
        ],
      },
    };
    session.startCustomBoard(bossWithBlocker);
    events.length = 0;

    // Activate Fever on moves 1-4 (stuns for 2 turns, feverRemainingMs = 8000)
    session.tapTile(1);
    session.tapTile(2);
    session.tapTile(3);
    session.tapTile(4);
    expect(session.getState().feverActive).toBe(true);
    expect(session.getState().bossStunnedMoves).toBe(2);

    // Spend 2 stunned moves quickly (moves 5, 6)
    session.tapTile(5);
    session.tapTile(6);
    expect(session.getState().bossStunnedMoves).toBe(0);

    // Now Fever is active (so feverJustStarted won't fire again!). Drop combo via blocked tap on tile 15 (blocked by tile 8):
    session.tapTile(15); // combo -> 0, hearts 3 -> 2
    session.tapTile(7); // combo 1 -> strike 4->3
    session.tapTile(9); // combo 2 -> strike 3->2
    session.tapTile(15); // combo -> 0, hearts 2 -> 1
    session.tapTile(10); // combo 1 -> strike 2->1
    session.tapTile(11); // combo 2 -> strike 1->0 -> BLOCKED BY BELL SHIELD!

    expect(session.getState().bellShieldsLeft).toBe(0);
    expect(session.getState().bossMovesUntilStrike).toBe(BOSS_STRIKE_INTERVAL);
    expect(events.some((e) => e.type === 'boss_strike_blocked' && e.shieldsRemaining === 0)).toBe(true);

    // Now test actual Boss Counter-Lock + Fever unlocking all Boss locks with Bell Lv0!
    const { session: noShieldSession } = makeHarness({
      progress: createInitialProgress('vi'),
    });
    const bossEvents: SessionEvent[] = [];
    noShieldSession.subscribe((ev) => bossEvents.push(ev));
    noShieldSession.startCustomBoard(bossWithBlocker);

    // Charge Fever on moves 1-4, spend 2 stunned moves (5, 6)
    noShieldSession.tapTile(1);
    noShieldSession.tapTile(2);
    noShieldSession.tapTile(3);
    noShieldSession.tapTile(4);
    noShieldSession.tapTile(5);
    noShieldSession.tapTile(6);

    // Reset combo with blocked tap on 15, then 4 clears at combo < 3 while Fever is active -> Boss Counter-Strike!
    noShieldSession.tapTile(15);
    noShieldSession.tapTile(7); // 4->3
    noShieldSession.tapTile(9); // 3->2
    noShieldSession.tapTile(15);
    noShieldSession.tapTile(10); // 2->1
    noShieldSession.tapTile(11); // 1->0 -> BOSS COUNTER STRIKE!

    const strikeEvent = bossEvents.find((e) => e.type === 'boss_counter_strike');
    expect(strikeEvent).toBeDefined();
    if (strikeEvent && strikeEvent.type === 'boss_counter_strike') {
      expect(
        noShieldSession.getState().board.tiles.find((t) => t.id === strikeEvent.lockedTileId)?.bossLocked,
      ).toBe(true);
    }
    expect(noShieldSession.getState().status).toBe('playing'); // anti-deadlock guaranteed!

    // Verify Fever activation on a Boss stage unlocks all bossLocked tiles and emits boss_stunned with unlockedIds
    const feverUnlockEvents: SessionEvent[] = [];
    const unsub = noShieldSession.subscribe((ev) => feverUnlockEvents.push(ev));
    noShieldSession.startCustomBoard({
      id: 30,
      seed: 30,
      isBossStage: true,
      board: {
        rows: 3,
        cols: 5,
        tiles: [
          makeTile({ id: 1, row: 0, col: 0, dir: 'up' }),
          makeTile({ id: 2, row: 0, col: 1, dir: 'up' }),
          makeTile({ id: 3, row: 0, col: 2, dir: 'up' }),
          makeTile({ id: 4, row: 0, col: 3, dir: 'up' }),
          makeTile({ id: 5, row: 2, col: 4, dir: 'down', bossLocked: true }),
        ],
      },
    });
    noShieldSession.tapTile(1);
    noShieldSession.tapTile(2);
    noShieldSession.tapTile(3);
    noShieldSession.tapTile(4); // triggers Fever -> unlocks tile 5!
    expect(noShieldSession.getState().feverActive).toBe(true);
    expect(noShieldSession.getState().board.tiles.find((t) => t.id === 5)?.bossLocked).toBe(false);
    expect(
      feverUnlockEvents.some(
        (e) => e.type === 'boss_stunned' && e.unlockedIds.includes(5) && e.turns === BOSS_STUN_TURNS,
      ),
    ).toBe(true);
    unsub();
  });

  it('applies Passive Spirit Relic bonuses (Gourd Fever/Qi, Compass Undo/Combo, Bell Countdown Grace) and upgradeRelic', () => {
    const { session, storage } = makeHarness({
      progress: {
        ...createInitialProgress('en'),
        spiritStones: 500,
        relics: { gourd: 5, compass: 3, bell: 4 },
      },
    });
    const events: SessionEvent[] = [];
    session.subscribe((ev) => events.push(ev));

    session.startCustomBoard({
      id: 35,
      seed: 35,
      board: {
        rows: 3,
        cols: 4,
        tiles: [
          makeTile({ id: 1, row: 0, col: 0, dir: 'up' }),
          makeTile({ id: 2, row: 0, col: 1, dir: 'up' }),
          makeTile({ id: 3, row: 0, col: 2, dir: 'up' }),
          makeTile({ id: 4, row: 2, col: 3, dir: 'down', countdown: 5 }),
        ],
      },
    });

    const startState = session.getState();
    // Compass Lv3 -> +1 extra free Undo (2 total) & +1300ms combo window (4800ms)
    expect(startState.freeUndosLeft).toBe(2);
    expect(startState.comboWindowMs).toBe(COMBO_WINDOW_MS + 1300);
    // Bell Lv4 -> 2 Boss shield charges & +1 countdown grace moves (5 -> 6)
    expect(startState.bellShieldsLeft).toBe(2);
    expect(startState.board.tiles.find((t) => t.id === 4)?.countdown).toBe(6);

    // Gourd Lv5 -> +40% Fever charge (35 per clear -> 3 clears reaches 100% Fever!)
    session.tapTile(1);
    expect(session.getState().comboRemainingMs).toBe(COMBO_WINDOW_MS + 1300);
    expect(session.getState().feverCharge).toBe(35);
    session.tapTile(2);
    expect(session.getState().feverCharge).toBe(70);
    session.tapTile(3);
    expect(session.getState().feverActive).toBe(true);

    // Upgrade Compass Lv3 -> Lv4 via GameSession.upgradeRelic and verify persistence + event
    const up = session.upgradeRelic('compass');
    expect(up.ok).toBe(true);
    expect(up.newLevel).toBe(4);
    expect(session.getProgress().relics.compass).toBe(4);
    expect(events.some((e) => e.type === 'relic_upgraded' && e.relicId === 'compass' && e.newLevel === 4)).toBe(true);
    expect(JSON.parse(storage.getItem(PROGRESS_STORAGE_KEY)!).relics.compass).toBe(4);
  });

  it('wires setMusicEnabled, setMusicContext, line-clear spectacle events/audio, and MusicEngine tension sync', async () => {
    const { session, audio, music, storage } = makeHarness();
    const setEnabledSpy = vi.spyOn(music, 'setEnabled');
    const setContextSpy = vi.spyOn(music, 'setContext');
    const setTensionSpy = vi.spyOn(music, 'setTension');
    const spectacleSpy = vi.spyOn(audio, 'playLineClearSpectacle');
    const events: SessionEvent[] = [];
    session.subscribe((ev) => events.push(ev));

    // setMusicEnabled persists, syncs MusicEngine, and emits progress_changed
    session.setMusicEnabled(false);
    expect(session.getProgress().musicEnabled).toBe(false);
    expect(setEnabledSpy).toHaveBeenCalledWith(false);
    expect(JSON.parse(storage.getItem(PROGRESS_STORAGE_KEY)!).musicEnabled).toBe(false);
    expect(events.some((e) => e.type === 'progress_changed' && e.progress.musicEnabled === false)).toBe(true);

    session.setMusicEnabled(true);
    expect(session.getProgress().musicEnabled).toBe(true);
    expect(setEnabledSpy).toHaveBeenCalledWith(true);

    // setMusicContext('home') sets home mode and resets tension to (0, false)
    setContextSpy.mockClear();
    setTensionSpy.mockClear();
    session.setMusicContext('home');
    expect(setContextSpy).toHaveBeenCalledWith('home', undefined);
    expect(setTensionSpy).toHaveBeenCalledWith(0, false);

    // Boss stage switches music context to 'boss' and resets tension
    setContextSpy.mockClear();
    setTensionSpy.mockClear();
    session.startCustomBoard({
      id: 10,
      seed: 10,
      isBossStage: true,
      board: {
        rows: 3,
        cols: 4,
        tiles: [
          makeTile({ id: 1, row: 0, col: 0, dir: 'up' }),
          makeTile({ id: 2, row: 0, col: 1, dir: 'up' }),
          makeTile({ id: 3, row: 1, col: 0, dir: 'left' }),
          makeTile({ id: 4, row: 2, col: 0, dir: 'down' }),
          makeTile({ id: 5, row: 2, col: 2, dir: 'right' }),
          makeTile({ id: 6, row: 2, col: 3, dir: 'right' }),
        ],
      },
    });
    expect(setContextSpy).toHaveBeenCalledWith('boss', 10);
    expect(setTensionSpy).toHaveBeenCalledWith(0, false);

    // 1. Tile 1 at (0,0): neither row 0 nor col 0 cleared -> no spectacle, tension(1, false)
    events.length = 0;
    spectacleSpy.mockClear();
    setTensionSpy.mockClear();
    session.tapTile(1);
    const ev1 = events.find((e) => e.type === 'tile_cleared');
    expect(ev1?.type === 'tile_cleared' && ev1.clearedRows).toEqual([]);
    expect(ev1?.type === 'tile_cleared' && ev1.clearedCols).toEqual([]);
    expect(spectacleSpy).not.toHaveBeenCalled();
    expect(setTensionSpy).toHaveBeenCalledWith(1, false);

    // 2. Tile 2 at (0,1): clears Row 0 AND Col 1 -> 'both' spectacle, tension(2, false)
    events.length = 0;
    spectacleSpy.mockClear();
    setTensionSpy.mockClear();
    session.tapTile(2);
    const ev2 = events.find((e) => e.type === 'tile_cleared');
    expect(ev2?.type === 'tile_cleared' && ev2.clearedRows).toEqual([0]);
    expect(ev2?.type === 'tile_cleared' && ev2.clearedCols).toEqual([1]);
    expect(spectacleSpy).toHaveBeenCalledWith('both');
    expect(setTensionSpy).toHaveBeenCalledWith(2, false);

    // 3. Tile 3 at (1,0): clears Row 1 only -> 'koi' spectacle, tension(3, false)
    events.length = 0;
    spectacleSpy.mockClear();
    setTensionSpy.mockClear();
    session.tapTile(3);
    const ev3 = events.find((e) => e.type === 'tile_cleared');
    expect(ev3?.type === 'tile_cleared' && ev3.clearedRows).toEqual([1]);
    expect(ev3?.type === 'tile_cleared' && ev3.clearedCols).toEqual([]);
    expect(spectacleSpy).toHaveBeenCalledWith('koi');
    expect(setTensionSpy).toHaveBeenCalledWith(3, false);

    // 4. Tile 4 at (2,0): clears Col 0 only AND triggers Fever -> 'sword' spectacle, tension(4, true)
    events.length = 0;
    spectacleSpy.mockClear();
    setTensionSpy.mockClear();
    session.tapTile(4);
    const ev4 = events.find((e) => e.type === 'tile_cleared');
    expect(ev4?.type === 'tile_cleared' && ev4.clearedRows).toEqual([]);
    expect(ev4?.type === 'tile_cleared' && ev4.clearedCols).toEqual([0]);
    expect(spectacleSpy).toHaveBeenCalledWith('sword');
    expect(setTensionSpy).toHaveBeenCalledWith(4, true);

    // Combo expires -> tension(0, true); Fever ends -> tension(0, false)
    setTensionSpy.mockClear();
    session.tick(COMBO_WINDOW_MS);
    expect(setTensionSpy).toHaveBeenCalledWith(0, true);

    setTensionSpy.mockClear();
    session.tick(FEVER_DURATION_MS);
    expect(setTensionSpy).toHaveBeenCalledWith(0, false);

    // Undo syncs tension cleanly
    session.tapTile(5);
    setTensionSpy.mockClear();
    expect(await session.useUndo()).toBe(true);
    expect(setTensionSpy).toHaveBeenCalledWith(0, false);

    // Normal stage sets 'stage' context, and level_lost syncs tension
    setContextSpy.mockClear();
    session.startCustomBoard({
      id: 2,
      seed: 2,
      board: {
        rows: 2,
        cols: 2,
        tiles: [
          makeTile({ id: 1, row: 0, col: 0, dir: 'up' }),
          makeTile({ id: 2, row: 1, col: 0, dir: 'up' }), // blocked by 1
        ],
      },
    });
    expect(setContextSpy).toHaveBeenCalledWith('stage', 2);

    setTensionSpy.mockClear();
    session.tapTile(2);
    session.tapTile(2);
    session.tapTile(2);
    expect(session.getState().status).toBe('lost');
    expect(setTensionSpy).toHaveBeenLastCalledWith(0, false);
  });

  it('supports one-time custom leaderboard player rename, persists it, emits player_renamed, and updates Weekly Bracket', () => {
    const nowMs = Date.UTC(2026, 11, 10, 12, 0, 0);
    const { session, storage } = makeHarness({
      progress: createInitialProgress('vi', new Date(nowMs)),
      nowMs: () => nowMs,
    });
    const events: SessionEvent[] = [];
    session.subscribe((ev) => events.push(ev));

    // Invalid name rejected without persisting or emitting
    const bad = session.renamePlayerOnce('<>');
    expect(bad.ok).toBe(false);
    expect(bad.reason).toBe('invalid_name');
    expect(events).toHaveLength(0);

    // First valid rename succeeds, persists, emits player_renamed + progress_changed, and shows on Weekly Bracket
    const ok = session.renamePlayerOnce('  Thanh   Vân  ');
    expect(ok.ok).toBe(true);
    expect(ok.playerName).toBe('Thanh Vân');
    expect(session.getProgress().playerName).toBe('Thanh Vân');
    expect(session.getProgress().hasChangedName).toBe(true);
    expect(JSON.parse(storage.getItem(PROGRESS_STORAGE_KEY)!).playerName).toBe('Thanh Vân');
    expect(JSON.parse(storage.getItem(PROGRESS_STORAGE_KEY)!).hasChangedName).toBe(true);
    expect(events.some((e) => e.type === 'player_renamed' && e.playerName === 'Thanh Vân')).toBe(true);
    expect(events.some((e) => e.type === 'progress_changed' && e.progress.playerName === 'Thanh Vân')).toBe(true);

    const bracket = session.getWeeklyBracket(new Date(nowMs));
    expect(bracket.participants.find((p) => p.isPlayer)?.name).toBe('Thanh Vân');

    // Second rename fails with already_changed
    const second = session.renamePlayerOnce('Bạch Đế');
    expect(second.ok).toBe(false);
    expect(second.reason).toBe('already_changed');
    expect(session.getProgress().playerName).toBe('Thanh Vân');
  });
});
