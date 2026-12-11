import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');
const outBuildDir = path.join(projectRoot, 'dist-crazygames');
const outAssetDir = path.join(projectRoot, 'play-store-assets', 'crazygames');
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
fs.mkdirSync(outAssetDir, { recursive: true });

// 2. Type-check and build clean HTML5 bundle (--mode crazygames prevents bundling Android .env.production.local IDs)
run('npx', ['tsc', '--noEmit']);
run('npx', ['vite', 'build', '--mode', 'crazygames', '--outDir', 'dist-crazygames']);

// 3. Inject CrazyGames SDK v3 script + responsive desktop/mobile framing + strip AdMob dock
const indexPath = path.join(outBuildDir, 'index.html');
let html = fs.readFileSync(indexPath, 'utf8');
const cgHeadInjection = `  <script src="https://sdk.crazygames.com/crazygames-sdk-v3.js"></script>
  <style>
    .admob-banner-dock { display: none !important; height: 0 !important; }
    @media (min-width: 640px) {
      html, body {
        width: 100%;
        height: 100%;
        margin: 0;
        overflow: hidden;
        background: radial-gradient(circle at 50% 20%, #1c6b54 0%, #0d362b 78%) !important;
        display: flex;
        align-items: center;
        justify-content: center;
      }
      #app {
        width: min(500px, 56.25vh, 96vw);
        height: min(96vh, 920px);
        border-radius: 24px;
        overflow: hidden;
        box-shadow: 0 20px 56px rgba(0, 0, 0, 0.45), 0 0 0 3px rgba(224, 184, 96, 0.72);
      }
    }
  </style>
</head>`;
html = html.replace('</head>', cgHeadInjection);
fs.writeFileSync(indexPath, html, 'utf8');

// 4. Zip dist-crazygames with index.html strictly at root using Python zipfile (reliable cross-platform forward slashes)
const pyRes = spawnSync(
  'python',
  [
    '-c',
    `import os, zipfile; src=r'${outBuildDir}'; dst=r'${outZipPath}'; zf=zipfile.ZipFile(dst,'w',zipfile.ZIP_DEFLATED,compresslevel=9); c=0\nfor r,_,fs in os.walk(src):\n for f in sorted(fs):\n  p=os.path.join(r,f); zf.write(p,os.path.relpath(p,src).replace('\\\\','/')); c+=1\nzf.close(); print(f'Packaged {c} files -> {dst} ({os.path.getsize(dst)/(1024*1024):.2f} MB)')`,
  ],
  { cwd: projectRoot, stdio: 'inherit', shell: false },
);
if (pyRes.status !== 0) {
  process.exit(pyRes.status ?? 1);
}

// 5. Clean temporary build folder
fs.rmSync(outBuildDir, { recursive: true, force: true });
