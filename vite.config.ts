import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import JSZip from 'jszip';
import path from 'path';
import {defineConfig, type Plugin} from 'vite';

const GITHUB_ZIP_FILENAME = 'trading-review-github.zip';

const ROOT_INCLUDE_FILES = [
  'index.html',
  'package.json',
  'package-lock.json',
  'server.ts',
  'tsconfig.json',
  'vite.config.ts',
  'metadata.json',
  '.gitignore',
  '.env.example',
];

const EXCLUDED_NAMES = new Set([
  'node_modules',
  'dist',
  'build',
  '.git',
  '.aistudio',
  '.DS_Store',
  'Thumbs.db',
  'bun.lock',
]);

function isSafeRelativeFile(relPosix: string): boolean {
  const parts = relPosix.split('/');
  if (parts.some((p) => !p || p === '.' || p === '..' || EXCLUDED_NAMES.has(p))) {
    return false;
  }
  const base = parts[parts.length - 1];
  if (base.endsWith('.zip') || base.endsWith('.log')) {
    return false;
  }
  if (base === '.env' || (base.startsWith('.env.') && base !== '.env.example')) {
    return false;
  }
  if (relPosix.startsWith('public/assets/aistudio/')) {
    return false;
  }
  if (
    relPosix === 'public/trading-review-standalone.html' ||
    relPosix === 'public/trading-review-spec.md'
  ) {
    return false;
  }
  return true;
}

function addDirectoryToZip(zip: JSZip, rootDir: string, dirRel: string): void {
  const absDir = path.resolve(rootDir, dirRel);
  if (!fs.existsSync(absDir)) {
    return;
  }
  const entries = fs.readdirSync(absDir, {withFileTypes: true});
  for (const entry of entries) {
    if (EXCLUDED_NAMES.has(entry.name)) {
      continue;
    }
    const childRel = `${dirRel}/${entry.name}`.replace(/\\/g, '/');
    if (!isSafeRelativeFile(childRel)) {
      continue;
    }
    const childAbs = path.resolve(rootDir, childRel);
    if (entry.isDirectory()) {
      addDirectoryToZip(zip, rootDir, childRel);
    } else if (entry.isFile()) {
      zip.file(childRel, fs.readFileSync(childAbs));
    }
  }
}

function buildReadmeContent(): string {
  return [
    '# 매매 복기 & 레버리지 분석기',
    '',
    '거래소 매매 내역 차트 복기, 블라인드·랜덤 차트게임, 봉판단 연습, 레버리지 수익률 시뮬레이션을 로컬 PC에서 바로 실행할 수 있는 프로젝트입니다.',
    '',
    '## 내 컴퓨터에서 바로 실행하기',
    '',
    '사전 준비: [Node.js](https://nodejs.org/) (LTS 버전 권장)가 설치되어 있어야 합니다.',
    '',
    '### Windows',
    '1. 압축을 원하는 폴더에 풉니다.',
    '2. `start-local.bat` 파일을 더블클릭합니다.',
    '3. 브라우저가 열리지 않으면 `http://localhost:3000` 으로 접속하세요.',
    '',
    '### macOS / Linux',
    '```bash',
    'chmod +x start-local.sh',
    './start-local.sh',
    '```',
    '',
    '### 터미널에서 직접 실행',
    '```bash',
    'npm install',
    'npm run dev',
    '```',
    '',
    '## 프로덕션 빌드',
    '```bash',
    'npm run build',
    'npm run preview',
    '```',
    '',
    '## GitHub에 저장하기',
    '```bash',
    'git init',
    'git add .',
    'git commit -m "chore: backup project"',
    'git branch -M main',
    'git remote add origin <내-깃허브-저장소-URL>',
    'git push -u origin main',
    '```',
    '',
    '## 거래 내역 백업 안내',
    '- 거래 내역(실제·가상·복기·랜덤/청산·봉판단)은 브라우저 로컬 저장소(`localStorage`)에 보관됩니다.',
    '- 앱 안의 **백업 → 전체 거래 JSON** 으로 내역만 별도 다운로드한 뒤 새 환경에서 **거래 JSON 복원** 으로 불러올 수 있습니다.',
    '',
  ].join('\n');
}

function buildWindowsLauncher(): string {
  return [
    '@echo off',
    'chcp 65001 >nul',
    'title Trading Review Local Server',
    'where node >nul 2>nul',
    'if errorlevel 1 (',
    '  echo [ERROR] Node.js is not installed. Download LTS from https://nodejs.org/',
    '  pause',
    '  exit /b 1',
    ')',
    'if not exist "node_modules" (',
    '  echo Installing dependencies...',
    '  call npm install',
    '  if errorlevel 1 (',
    '    echo [ERROR] npm install failed.',
    '    pause',
    '    exit /b 1',
    '  )',
    ')',
    'echo Starting server at http://localhost:3000 ...',
    'start "" "http://localhost:3000"',
    'call npm run dev',
    'pause',
    '',
  ].join('\r\n');
}

function buildUnixLauncher(): string {
  return [
    '#!/usr/bin/env bash',
    'set -euo pipefail',
    'if ! command -v node >/dev/null 2>&1; then',
    '  echo "[ERROR] Node.js is not installed. Download LTS from https://nodejs.org/"',
    '  exit 1',
    'fi',
    'if [ ! -d "node_modules" ]; then',
    '  echo "Installing dependencies..."',
    '  npm install',
    'fi',
    'echo "Starting server at http://localhost:3000 ..."',
    'if command -v open >/dev/null 2>&1; then',
    '  (sleep 2 && open "http://localhost:3000") &',
    'elif command -v xdg-open >/dev/null 2>&1; then',
    '  (sleep 2 && xdg-open "http://localhost:3000") &',
    'fi',
    'exec npm run dev',
    '',
  ].join('\n');
}

async function createGithubBackupZip(rootDir: string): Promise<Buffer> {
  const zip = new JSZip();

  for (const rel of ROOT_INCLUDE_FILES) {
    if (!isSafeRelativeFile(rel)) {
      continue;
    }
    const abs = path.resolve(rootDir, rel);
    if (fs.existsSync(abs) && fs.statSync(abs).isFile()) {
      zip.file(rel, fs.readFileSync(abs));
    }
  }

  addDirectoryToZip(zip, rootDir, 'src');
  addDirectoryToZip(zip, rootDir, 'public');

  zip.file('README.md', buildReadmeContent());
  zip.file('start-local.bat', buildWindowsLauncher());
  zip.file('start-local.sh', buildUnixLauncher(), {unixPermissions: '755'});

  return zip.generateAsync({
    type: 'nodebuffer',
    platform: 'UNIX',
    compression: 'DEFLATE',
    compressionOptions: {level: 6},
  });
}

function githubBackupZipPlugin(rootDir: string): Plugin {
  return {
    name: 'github-backup-zip',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const rawUrl = req.url || '';
        const pathname = rawUrl.split('?')[0];
        if (
          req.method !== 'GET' ||
          !pathname.endsWith(`/${GITHUB_ZIP_FILENAME}`)
        ) {
          next();
          return;
        }
        try {
          const buf = await createGithubBackupZip(rootDir);
          const dateTag = new Date().toISOString().slice(0, 10);
          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/zip');
          res.setHeader(
            'Content-Disposition',
            `attachment; filename="trading-review-github-${dateTag}.zip"`,
          );
          res.setHeader('Cache-Control', 'no-store');
          res.setHeader('Content-Length', String(buf.length));
          res.end(buf);
        } catch (err) {
          res.statusCode = 500;
          res.setHeader('Content-Type', 'text/plain; charset=utf-8');
          res.end(
            err instanceof Error
              ? err.message
              : 'Failed to generate GitHub backup zip',
          );
        }
      });
    },
    async closeBundle(error?: Error): Promise<void> {
      if (error) {
        return;
      }
      const distDir = path.resolve(rootDir, 'dist');
      if (!fs.existsSync(distDir)) {
        return;
      }
      const buf = await createGithubBackupZip(rootDir);
      fs.writeFileSync(path.resolve(distDir, GITHUB_ZIP_FILENAME), buf);
    },
  };
}

export default defineConfig(() => {
  const rootDir = __dirname;
  return {
    plugins: [
      react(),
      tailwindcss(),
      githubBackupZipPlugin(rootDir),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(rootDir, 'dist');
          const srcAssets = path.resolve(rootDir, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    // Pre-bundle pre-installed React hook libraries at boot so lazy discovery
    // with HMR disabled cannot split React across mismatched .vite/deps hashes.
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react'],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(rootDir, '.'),
      },
    },
    server: {
      host: '0.0.0.0',
      port: 3000,
      allowedHosts: true as const,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
