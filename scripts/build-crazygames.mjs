import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');
const outBuildDir = path.join(projectRoot, 'dist-crazygames');
const outAssetDir = path.join(projectRoot, 'play-store-assets', 'crazygames');
const outUploadDir = path.join(outAssetDir, 'upload-folder');
const outZipPath = path.join(outAssetDir, 'jade-glide-crazygames.zip');

function run(cmd, args) {
  console.log(`\n> ${cmd} ${args.join(' ')}`);
  const res = spawnSync(cmd, args, {
    cwd: projectRoot,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  if (res.status !== 0) {
    process.exit(res.status ?? 1);
  }
}

// 1. Clean previous CrazyGames build output
fs.rmSync(outBuildDir, { recursive: true, force: true });
fs.rmSync(outUploadDir, { recursive: true, force: true });
fs.mkdirSync(outAssetDir, { recursive: true });

// 2. Type-check and build clean HTML5 bundle (--mode crazygames prevents bundling Android .env.production.local IDs)
run('npx', ['tsc', '--noEmit']);
run('npx', ['vite', 'build', '--mode', 'crazygames', '--outDir', 'dist-crazygames']);

// 3. Inject CrazyGames SDK v3 at the VERY TOP of <head> (before any game module scripts!)
//    and keep 100% full-viewport 16:9 widescreen canvas (NO mobile phone-box pillarbox!)
const indexPath = path.join(outBuildDir, 'index.html');
let html = fs.readFileSync(indexPath, 'utf8');
html = html.replace(
  '<head>',
  '<head>\n  <script src="https://sdk.crazygames.com/crazygames-sdk-v3.js"></script>',
);
const cgStyleInjection = `  <style>
    .admob-banner-dock { display: none !important; height: 0 !important; }
    html, body, #app {
      width: 100%;
      height: 100%;
      margin: 0;
      padding: 0;
      overflow: hidden;
    }
  </style>
</head>`;
html = html.replace('</head>', cgStyleInjection);
fs.writeFileSync(indexPath, html, 'utf8');

// 4. Copy clean unzipped upload-folder directly for CrazyGames drag-and-drop uploader
fs.cpSync(outBuildDir, outUploadDir, { recursive: true });

// 5. Also package ZIP backup with index.html strictly at root
const pyRes = spawnSync(
  'python',
  [
    '-c',
    `import os, zipfile; src=r'${outBuildDir}'; dst=r'${outZipPath}'; zf=zipfile.ZipFile(dst,'w',zipfile.ZIP_DEFLATED,compresslevel=9); c=0\nfor r,_,fs in os.walk(src):\n for f in sorted(fs):\n  p=os.path.join(r,f); zf.write(p,os.path.relpath(p,src).replace('\\\\','/')); c+=1\nzf.close(); print(f'Packaged {c} files -> {dst} ({os.path.getsize(dst)/(1024*1024):.2f} MB) + upload-folder ready')`,
  ],
  { cwd: projectRoot, stdio: 'inherit', shell: false },
);
if (pyRes.status !== 0) {
  process.exit(pyRes.status ?? 1);
}

// 6. Clean temporary build folder
fs.rmSync(outBuildDir, { recursive: true, force: true });
