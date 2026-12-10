import './ui/styles.css';
import { detectLocale } from './core/i18n/i18n';
import { PROGRESS_STORAGE_KEY, loadProgress } from './core/storage/StorageService';
import { createInitialProgress } from './game/cultivation';
import { GameSession } from './game/session';
import { AppShell } from './ui/AppShell';

function resolveInitialProgress() {
  try {
    if (typeof localStorage !== 'undefined' && localStorage.getItem(PROGRESS_STORAGE_KEY) === null) {
      return createInitialProgress(detectLocale());
    }
  } catch {
    // Restricted storage contexts fall back cleanly inside loadProgress.
  }
  return loadProgress();
}

async function bootstrap(): Promise<void> {
  const root = document.getElementById('app');
  if (!root) {
    return;
  }

  const initialProgress = resolveInitialProgress();
  document.documentElement.lang = initialProgress.locale;

  const session = new GameSession({ initialProgress });
  const shell = new AppShell(root, session);

  await shell.mount();
  await session.ads.requestConsentIfNeeded();
  await session.ads.showBanner();
}

void bootstrap();
