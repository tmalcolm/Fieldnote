import { execFileSync } from 'node:child_process';
import { chmod, copyFile, cp, mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const artifactDir = path.resolve(scriptDir, '..');
const workspaceDir = path.resolve(artifactDir, '../..');
const offlineSourceDir = path.join(artifactDir, 'offline');
const generatedDir = path.join(workspaceDir, 'generated-artifacts');
const packageName = 'fieldnote-offline';
const packageDir = path.join(generatedDir, packageName);
const siteDir = path.join(packageDir, 'site');
const archivePath = path.join(generatedDir, `${packageName}.zip`);
const pyodideDir = path.join(artifactDir, 'node_modules', 'pyodide');
const buildDir = path.join(artifactDir, 'dist', 'public');

function run(command, args, options = {}) {
  execFileSync(command, args, {
    stdio: 'inherit',
    ...options,
  });
}

await rm(packageDir, { recursive: true, force: true });
await rm(archivePath, { force: true });
await mkdir(generatedDir, { recursive: true });

run('pnpm', ['exec', 'vite', 'build', '--config', 'vite.config.ts', '--mode', 'offline'], {
  cwd: artifactDir,
  env: {
    ...process.env,
    PORT: process.env.PORT || '26107',
    BASE_PATH: '/',
  },
});

await cp(buildDir, siteDir, { recursive: true });
await rm(path.join(siteDir, 'converter', 'bww_abc', '__pycache__'), {
  recursive: true,
  force: true,
});
await mkdir(path.join(siteDir, 'pyodide'), { recursive: true });

for (const filename of [
  'pyodide.asm.mjs',
  'pyodide.asm.wasm',
  'python_stdlib.zip',
  'pyodide-lock.json',
]) {
  await copyFile(path.join(pyodideDir, filename), path.join(siteDir, 'pyodide', filename));
}

await mkdir(path.join(packageDir, 'bin'), { recursive: true });
await mkdir(path.join(packageDir, 'licenses'), { recursive: true });

await copyFile(
  path.join(offlineSourceDir, 'launch-windows.bat'),
  path.join(packageDir, 'launch-windows.bat'),
);
const macLauncher = path.join(packageDir, 'launch-macos.command');
await copyFile(path.join(offlineSourceDir, 'launch-macos.command'), macLauncher);
await chmod(macLauncher, 0o755);
const windowsLauncher = path.join(packageDir, 'launch-windows.bat');
await writeFile(
  windowsLauncher,
  (await readFile(windowsLauncher, 'utf8')).replace(/\r?\n/g, '\r\n'),
);
await copyFile(
  path.join(offlineSourceDir, 'README.txt'),
  path.join(packageDir, 'README.txt'),
);
await copyFile(
  path.join(workspaceDir, 'LICENSE.md'),
  path.join(packageDir, 'LICENSE.md'),
);
await copyFile(
  path.join(offlineSourceDir, 'third-party', 'MPL-2.0.txt'),
  path.join(packageDir, 'licenses', 'Pyodide-MPL-2.0.txt'),
);
await copyFile(
  path.join(offlineSourceDir, 'third-party', 'Python-PSF-2.0.txt'),
  path.join(packageDir, 'licenses', 'Python-PSF-2.0.txt'),
);
await copyFile(
  path.join(offlineSourceDir, 'third-party', 'Emscripten-MIT.txt'),
  path.join(packageDir, 'licenses', 'Emscripten-MIT.txt'),
);
await copyFile(
  path.join(offlineSourceDir, 'third-party', 'abcjs-MIT.txt'),
  path.join(packageDir, 'licenses', 'abcjs-MIT.txt'),
);
await copyFile(
  path.join(offlineSourceDir, 'third-party', 'README.txt'),
  path.join(packageDir, 'licenses', 'README.txt'),
);

const serverDir = path.join(offlineSourceDir, 'server');
const serverTargets = [
  { goos: 'windows', goarch: 'amd64', filename: 'bagpipe-server-windows-amd64.exe' },
  { goos: 'darwin', goarch: 'amd64', filename: 'bagpipe-server-macos-amd64' },
  { goos: 'darwin', goarch: 'arm64', filename: 'bagpipe-server-macos-arm64' },
];

for (const target of serverTargets) {
  const output = path.join(packageDir, 'bin', target.filename);
  run('go', ['build', '-trimpath', '-ldflags=-s -w', '-o', output, '.'], {
    cwd: serverDir,
    env: {
      ...process.env,
      CGO_ENABLED: '0',
      GOOS: target.goos,
      GOARCH: target.goarch,
    },
  });
}

run('zip', ['-qr', archivePath, packageName], { cwd: generatedDir });
const archiveStats = await stat(archivePath);

console.log(`Offline bundle created: ${path.relative(workspaceDir, archivePath)}`);
console.log(`Bundle size: ${(archiveStats.size / (1024 * 1024)).toFixed(1)} MB`);

const platformPackages = [
  {
    name: 'fieldnote-windows',
    launcher: 'launch-windows.bat',
    binaries: ['bagpipe-server-windows-amd64.exe'],
  },
  {
    name: 'fieldnote-macos',
    launcher: 'launch-macos.command',
    binaries: ['bagpipe-server-macos-amd64', 'bagpipe-server-macos-arm64'],
  },
];

for (const platform of platformPackages) {
  const platformDir = path.join(generatedDir, platform.name);
  await rm(platformDir, { recursive: true, force: true });
  await mkdir(platformDir, { recursive: true });
  await cp(siteDir, path.join(platformDir, 'site'), { recursive: true });
  await cp(
    path.join(packageDir, 'licenses'),
    path.join(platformDir, 'licenses'),
    { recursive: true },
  );
  await copyFile(
    path.join(packageDir, 'README.txt'),
    path.join(platformDir, 'README.txt'),
  );
  await copyFile(
    path.join(packageDir, 'LICENSE.md'),
    path.join(platformDir, 'LICENSE.md'),
  );
  await copyFile(
    path.join(packageDir, platform.launcher),
    path.join(platformDir, platform.launcher),
  );
  await mkdir(path.join(platformDir, 'bin'), { recursive: true });

  if (platform.launcher.endsWith('.command')) {
    await chmod(path.join(platformDir, platform.launcher), 0o755);
  }

  for (const binary of platform.binaries) {
    const destination = path.join(platformDir, 'bin', binary);
    await copyFile(path.join(packageDir, 'bin', binary), destination);
    if (!binary.endsWith('.exe')) {
      await chmod(destination, 0o755);
    }
  }

  console.log(`Platform package staged: ${path.relative(workspaceDir, platformDir)}`);
}
