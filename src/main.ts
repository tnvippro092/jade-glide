import './ui/styles.css';
import { AdService, GOOGLE_TEST_AD_UNITS, parseTestDeviceIds } from './core/ads/AdService';
import { crazyGamesBridge } from './core/ads/CrazyGamesBridge';
import { detectLocale } from './core/i18n/i18n';
import { PROGRESS_STORAGE_KEY, loadProgress } from './core/storage/StorageService';
import { createInitialProgress } from './game/cultivation';
import { GameSession } from './game/session';
import { AppShell } from './ui/AppShell';

function readEnvAdUnit(value: unknown, fallback: string): string {
  if (typeof value !== 'string') {
    return fallback;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : fallback;
}

function resolveInitialProgress() {
  try {
    if (typeof localStorage !== 'undefined' && localStorage.getItem(PROGRESS_STORAGE_KEY) === null) {
      const forceEnglishDefault =
        import.meta.env.MODE === 'crazygames' || crazyGamesBridge.isAvailable();
      return createInitialProgress(forceEnglishDefault ? 'en' : detectLocale());
    }
  } catch {
    // Restricted storage contexts fall back cleanly inside loadProgress.
  }
  return loadProgress();
}

async function waitForInitialPaint(root: HTMLElement): Promise<void> {
  const imgs = Array.from(root.querySelectorAll('img')).slice(0, 12);
  const decodeAll = Promise.all(
    imgs.map((img) => {
      if (img.complete && img.naturalWidth > 0) {
        return Promise.resolve();
      }
      if (typeof img.decode === 'function') {
        return img.decode().catch(() => undefined);
      }
      return new Promise<void>((resolve) => {
        img.addEventListener('load', () => resolve(), { once: true });
        img.addEventListener('error', () => resolve(), { once: true });
      });
    }),
  );
  const cap = new Promise<void>((resolve) => setTimeout(resolve, 1200));
  await Promise.race([decodeAll, cap]);
  await new Promise<void>((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  });
}

async function bootstrap(): Promise<void> {
  const root = document.getElementById('app');
  if (!root) {
    return;
  }

  const initialProgress = resolveInitialProgress();
  document.documentElement.lang = initialProgress.locale;

  const ads = new AdService({
    adUnits: {
      banner: readEnvAdUnit(import.meta.env.VITE_ADMOB_BANNER_ID, GOOGLE_TEST_AD_UNITS.banner),
      interstitial: readEnvAdUnit(
        import.meta.env.VITE_ADMOB_INTERSTITIAL_ID,
        GOOGLE_TEST_AD_UNITS.interstitial,
      ),
      rewarded: readEnvAdUnit(import.meta.env.VITE_ADMOB_REWARDED_ID, GOOGLE_TEST_AD_UNITS.rewarded),
    },
    testingDevices: parseTestDeviceIds(import.meta.env.VITE_ADMOB_TEST_DEVICES),
    forceTestMode: String(import.meta.env.VITE_ADMOB_TEST_MODE ?? '').trim().toLowerCase() === 'true',
  });
  const session = new GameSession({ initialProgress, ads });
  const shell = new AppShell(root, session);

  await session.ads.initWebPortalSdk();
  crazyGamesBridge.loadingStart();
  await shell.mount();
  await waitForInitialPaint(root);
  crazyGamesBridge.loadingStop();
  const splashBridge = (window as Window & { AndroidSplash?: { onAppReady?: () => void } }).AndroidSplash;
  splashBridge?.onAppReady?.();
  await session.ads.requestConsentIfNeeded();
  await session.ads.showBanner();
}

void bootstrap();
