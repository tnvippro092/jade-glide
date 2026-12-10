import { describe, it, expect } from 'vitest';
import { CANONICAL_MODEL_NAMES } from '../src/game/assetLoader';

interface NodeFs {
  existsSync(path: string): boolean;
  readFileSync(path: string, encoding: 'utf8'): string;
  rmSync(path: string, options?: { recursive?: boolean; force?: boolean }): void;
}

interface NodePath {
  resolve(...segments: string[]): string;
}

interface NodeChildProcess {
  spawnSync(
    command: string,
    args: readonly string[],
    options?: { cwd?: string; encoding?: 'utf8' },
  ): {
    status: number | null;
    stdout: string;
    stderr: string;
    error?: Error;
  };
}

interface NodeUrl {
  fileURLToPath(url: string): string;
}

async function loadNodeBuiltins() {
  // Dynamic specifier keeps strict TypeScript checks green without @types/node.
  const specifier = (name: string) => ['node', name].join(':');
  const [fs, path, childProcess, url] = await Promise.all([
    import(/* @vite-ignore */ specifier('fs')) as Promise<NodeFs>,
    import(/* @vite-ignore */ specifier('path')) as Promise<NodePath>,
    import(/* @vite-ignore */ specifier('child_process')) as Promise<NodeChildProcess>,
    import(/* @vite-ignore */ specifier('url')) as Promise<NodeUrl>,
  ]);
  const testDir = path.resolve(url.fileURLToPath(import.meta.url), '..');
  const repoRoot = path.resolve(testDir, '..');
  return { fs, path, childProcess, repoRoot };
}

describe('Blender headless 3D asset generator pipeline', () => {
  it('exists and compiles cleanly with python -m py_compile', async () => {
    const { fs, path, childProcess, repoRoot } = await loadNodeBuiltins();
    const scriptPath = path.resolve(repoRoot, 'tools/blender/generate_assets.py');

    expect(fs.existsSync(scriptPath)).toBe(true);

    const pycacheDir = path.resolve(repoRoot, 'tools/blender/__pycache__');
    const hadPycache = fs.existsSync(pycacheDir);
    const pythonCandidates = ['python', 'python3', 'py'];
    let ran = false;
    let lastError = '';

    try {
      for (const pyCmd of pythonCandidates) {
        const result = childProcess.spawnSync(pyCmd, ['-m', 'py_compile', scriptPath], {
          cwd: repoRoot,
          encoding: 'utf8',
        });
        if (result.error) {
          lastError = result.error.message;
          continue;
        }
        ran = true;
        expect(result.status, `py_compile stderr: ${result.stderr}`).toBe(0);
        break;
      }

      expect(ran, `No Python interpreter available (${lastError})`).toBe(true);
    } finally {
      if (!hadPycache && fs.existsSync(pycacheDir)) {
        fs.rmSync(pycacheDir, { recursive: true, force: true });
      }
    }
  });

  it('defines and exports all canonical mesh names expected by assetLoader.ts', async () => {
    const { fs, path, repoRoot } = await loadNodeBuiltins();
    const scriptPath = path.resolve(repoRoot, 'tools/blender/generate_assets.py');
    const source = fs.readFileSync(scriptPath, 'utf8');

    expect(CANONICAL_MODEL_NAMES).toEqual([
      'TileBase',
      'ArrowGlyph',
      'IceShell',
      'SpinnerRing',
      'KeyGlyph',
      'SealBlock',
      'RealmEmblem',
    ]);

    for (const modelName of CANONICAL_MODEL_NAMES) {
      expect(source).toContain(`"${modelName}"`);
    }

    expect(source).toContain('bpy.ops.export_scene.gltf');
    expect(source).toContain("export_format='GLB'");
    expect(source).toContain('export_draco_mesh_compression_enable=False');
    expect(source).toContain('export_yup=True');
  });

  it('documents Windows installation and headless GLB export in tools/blender/README.md', async () => {
    const { fs, path, repoRoot } = await loadNodeBuiltins();
    const readmePath = path.resolve(repoRoot, 'tools/blender/README.md');

    expect(fs.existsSync(readmePath)).toBe(true);

    const readme = fs.readFileSync(readmePath, 'utf8');
    expect(readme).toContain('winget install BlenderFoundation.Blender');
    expect(readme).toContain(
      'blender --background --python tools/blender/generate_assets.py -- --out public/models/linh-tien-pack.glb',
    );
  });
});
