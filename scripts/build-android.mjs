import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');
const androidDir = path.join(projectRoot, 'android');

const mode = (process.argv[2] ?? 'debug').toLowerCase();
if (mode !== 'debug' && mode !== 'release' && mode !== 'apk-release') {
  console.error(`Usage: node scripts/build-android.mjs [debug|release|apk-release]`);
  process.exit(1);
}
const isReleaseMode = mode === 'release' || mode === 'apk-release';

function findJavaHome() {
  if (process.env.JAVA_HOME && fs.existsSync(path.join(process.env.JAVA_HOME, 'bin', 'java.exe'))) {
    return process.env.JAVA_HOME;
  }
  const candidates = [
    'C:\\Program Files\\Android\\Android Studio\\jbr',
  ];
  const adoptiumDir = 'C:\\Program Files\\Eclipse Adoptium';
  if (fs.existsSync(adoptiumDir)) {
    for (const entry of fs.readdirSync(adoptiumDir)) {
      if (entry.toLowerCase().startsWith('jdk-17') || entry.toLowerCase().startsWith('jdk-21')) {
        candidates.unshift(path.join(adoptiumDir, entry));
      }
    }
  }
  for (const dir of candidates) {
    const javaBin = path.join(dir, 'bin', process.platform === 'win32' ? 'java.exe' : 'java');
    if (fs.existsSync(javaBin)) {
      return dir;
    }
  }
  return null;
}

function findAndroidSdk() {
  const envSdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT;
  if (envSdk && fs.existsSync(envSdk)) {
    return envSdk;
  }
  const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
  const candidates = [
    path.join(localAppData, 'Android', 'Sdk'),
    path.join(os.homedir(), 'Android', 'Sdk'),
    'C:\\Android\\Sdk',
    'D:\\Android\\Sdk',
    'E:\\Android\\Sdk',
  ];
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'platforms')) || fs.existsSync(path.join(dir, 'platform-tools'))) {
      return dir;
    }
  }
  return null;
}

const javaHome = findJavaHome();
if (!javaHome) {
  console.error('[ERROR] JDK 17+ not found. Install JDK 17 or Android Studio first.');
  process.exit(1);
}

const androidSdk = findAndroidSdk();
if (!androidSdk) {
  console.error('[ERROR] Android SDK not found.');
  console.error('Open Android Studio once and finish the SDK Setup Wizard (Next -> Next -> Finish).');
  console.error('It installs the Android SDK to: %LOCALAPPDATA%\\Android\\Sdk');
  console.error('Then re-run: npm run android:apk');
  process.exit(1);
}

// Write android/local.properties cleanly so Gradle finds the SDK without needing global env vars.
const localPropsPath = path.join(androidDir, 'local.properties');
const escapedSdk = androidSdk.replace(/\\/g, '\\\\').replace(/:/g, '\\:');
fs.writeFileSync(localPropsPath, `sdk.dir=${escapedSdk}\n`, 'utf8');

const env = {
  ...process.env,
  JAVA_HOME: javaHome,
  ANDROID_HOME: androidSdk,
  ANDROID_SDK_ROOT: androidSdk,
  PATH: `${path.join(javaHome, 'bin')}${path.delimiter}${path.join(androidSdk, 'platform-tools')}${path.delimiter}${process.env.PATH ?? ''}`,
};

function run(cmd, args, cwd = projectRoot) {
  console.log(`\n> ${cmd} ${args.join(' ')}`);
  const res = spawnSync(cmd, args, {
    cwd,
    env,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  if (res.status !== 0) {
    process.exit(res.status ?? 1);
  }
}

function parseEnvFile(filePath) {
  const out = {};
  if (!fs.existsSync(filePath)) return out;
  for (const rawLine of fs.readFileSync(filePath, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const idx = line.indexOf('=');
    if (idx <= 0) continue;
    const key = line.slice(0, idx).trim();
    let val = line.slice(idx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1).trim();
    }
    out[key] = val;
  }
  return out;
}

if (isReleaseMode) {
  const prodEnvPath = path.join(projectRoot, '.env.production.local');
  const prodEnv = parseEnvFile(prodEnvPath);
  const keystorePropsPath = path.join(androidDir, 'keystore.properties');
  const hasKeystore = fs.existsSync(keystorePropsPath);
  const hasRealAdmob =
    Boolean(prodEnv.ADMOB_APP_ID) &&
    Boolean(prodEnv.VITE_ADMOB_BANNER_ID) &&
    Boolean(prodEnv.VITE_ADMOB_INTERSTITIAL_ID) &&
    Boolean(prodEnv.VITE_ADMOB_REWARDED_ID);
  const testModeOn = String(prodEnv.VITE_ADMOB_TEST_MODE ?? '').toLowerCase() === 'true';

  console.log('\n=== PRODUCTION RELEASE PRE-FLIGHT ===');
  console.log(`Keystore signing : ${hasKeystore ? 'CONFIGURED (android/keystore.properties)' : 'UNSIGNED (copy android/keystore.properties.example -> android/keystore.properties)'}`);
  console.log(`AdMob Production : ${hasRealAdmob ? 'REAL IDs loaded (.env.production.local)' : 'TEST IDs fallback (fill .env.production.local before CH Play upload)'}`);
  if (testModeOn) {
    console.warn('[WARN] VITE_ADMOB_TEST_MODE=true is set in .env.production.local — set to false for CH Play!');
  }
  console.log('=====================================\n');
}

// 1. Build web bundle and sync into Capacitor android/
run('npm', ['run', 'build']);
run('npx', ['cap', 'sync', 'android']);

// 2. Run Gradle assembleDebug (Debug APK), assembleRelease (Signed Release APK), or bundleRelease (Signed Release AAB)
const gradleWrapper =
  process.platform === 'win32' ? path.join(androidDir, 'gradlew.bat') : './gradlew';
const gradleTask =
  mode === 'release' ? 'bundleRelease' : mode === 'apk-release' ? 'assembleRelease' : 'assembleDebug';
run(`"${gradleWrapper}"`, [gradleTask], androidDir);

const artifactPath =
  mode === 'release'
    ? path.join(androidDir, 'app', 'build', 'outputs', 'bundle', 'release', 'app-release.aab')
    : mode === 'apk-release'
      ? path.join(androidDir, 'app', 'build', 'outputs', 'apk', 'release', 'app-release.apk')
      : path.join(androidDir, 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk');

if (fs.existsSync(artifactPath)) {
  const sizeMb = (fs.statSync(artifactPath).size / (1024 * 1024)).toFixed(2);
  console.log(`\n[OK] Built successfully: ${artifactPath} (${sizeMb} MB)`);
}
