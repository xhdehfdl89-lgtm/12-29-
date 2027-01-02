import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import JSZip from 'jszip';
import path from 'path';
import {defineConfig, build as viteBuild, type Plugin} from 'vite';

const GITHUB_ZIP_FILENAME = 'trading-review-github.zip';
const STANDALONE_HTML_FILENAME = 'trading-review-standalone.html';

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
    '> **Node.js 없이 바로 쓰고 싶다면?** 앱 내 **백업 → 단일 HTML 다운로드** 로 내려받은 파일을 크롬/엣지로 더블클릭하면 설치 없이 바로 실행됩니다. (단, 로컬 시세 프록시가 없어 브라우저 네트워크 환경에 따라 일부 차트 로딩이 제한될 수 있습니다.)',
    '',
    '### Windows',
    '1. 압축을 원하는 폴더에 풉니다.',
    '2. `start-local.bat` 파일을 더블클릭합니다.',
    '3. 잠시 후 브라우저가 자동으로 열리며, 안 열리면 `http://localhost:3000` 으로 접속하세요.',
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
    '## 프로덕션 빌드 및 실행',
    '실시간 차트 시세 프록시(`/api/klines`)가 포함되어야 하므로 `vite preview` 대신 서버 엔트리로 실행하세요.',
    '```bash',
    'npm run build',
    'NODE_ENV=production npx tsx server.ts',
    '```',
    'Windows PowerShell:',
    '```powershell',
    'npm run build',
    '$env:NODE_ENV="production"; npx tsx server.ts',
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
    '- 거래 내역(실제·가상·복기·랜덤/청산·봉판단·누적 판돈·실패 차트)은 브라우저 로컬 저장소(`localStorage`)에 보관됩니다.',
    '- 앱 안의 **백업 → 전체 거래 JSON** 으로 내역만 별도 다운로드한 뒤 새 환경에서 **거래 JSON 복원** 으로 불러올 수 있습니다.',
    '',
  ].join('\n');
}

function buildWindowsLauncher(): string {
  return [
    '@echo off',
    'setlocal',
    'cd /d "%~dp0"',
    'chcp 65001 >nul',
    'title Trading Review Local Server',
    'where node >nul 2>nul',
    'if errorlevel 1 (',
    '  echo [ERROR] Node.js is not installed. Download LTS from https://nodejs.org/',
    '  pause',
    '  exit /b 1',
    ')',
    'where npm >nul 2>nul',
    'if errorlevel 1 (',
    '  echo [ERROR] npm was not found. Reinstall Node.js LTS from https://nodejs.org/',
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
    'start "" cmd /c "ping -n 4 127.0.0.1 >nul && start http://localhost:3000"',
    'call npm run dev',
    'pause',
    '',
  ].join('\r\n');
}

function buildUnixLauncher(): string {
  return [
    '#!/usr/bin/env bash',
    'set -euo pipefail',
    'cd "$(dirname "$0")"',
    'if ! command -v node >/dev/null 2>&1; then',
    '  echo "[ERROR] Node.js is not installed. Download LTS from https://nodejs.org/"',
    '  exit 1',
    'fi',
    'if ! command -v npm >/dev/null 2>&1; then',
    '  echo "[ERROR] npm was not found. Reinstall Node.js LTS from https://nodejs.org/"',
    '  exit 1',
    'fi',
    'if [ ! -d "node_modules" ]; then',
    '  echo "Installing dependencies..."',
    '  npm install',
    'fi',
    'echo "Starting server at http://localhost:3000 ..."',
    'if command -v open >/dev/null 2>&1; then',
    '  (sleep 3 && open "http://localhost:3000") &',
    'elif command -v xdg-open >/dev/null 2>&1; then',
    '  (sleep 3 && xdg-open "http://localhost:3000") &',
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

function assembleStandaloneHtml(html: string, js: string, css: string): string {
  const safeCss = css.replace(/<\/style/gi, '<\\/style');
  const safeJs = js.replace(/<\/script/gi, '<\\/script');

  // Remove external built CSS/JS references and inline them cleanly.
  let out = html
    .replace(/<link\b[^>]*rel=["']stylesheet["'][^>]*href=["'][^"']*\/assets\/[^"']+\.css["'][^>]*\/?>/gi, '')
    .replace(/<script\b[^>]*src=["'][^"']*\/assets\/[^"']+\.js["'][^>]*><\/script>/gi, '');

  const styleTag = `<style>${safeCss}</style>`;
  if (/<\/head>/i.test(out)) {
    out = out.replace(/<\/head>/i, () => `${styleTag}\n  </head>`);
  } else {
    out = `${styleTag}\n${out}`;
  }

  // Wrap in a classic strict IIFE script so it runs reliably via file:// without module CORS issues.
  const scriptTag = `<script>(() => {"use strict";\n${safeJs}\n})();</script>`;
  if (/<\/body>/i.test(out)) {
    out = out.replace(/<\/body>/i, () => `    ${scriptTag}\n  </body>`);
  } else {
    out = `${out}\n${scriptTag}`;
  }
  return out;
}

function buildStandaloneHtmlFromDist(distDir: string): string | null {
  const indexPath = path.resolve(distDir, 'index.html');
  if (!fs.existsSync(indexPath)) {
    return null;
  }
  const html = fs.readFileSync(indexPath, 'utf8');
  const assetsDir = path.resolve(distDir, 'assets');
  if (!fs.existsSync(assetsDir)) {
    return null;
  }

  const cssMatch = html.match(/href=["'][^"']*\/assets\/([^"']+\.css)["']/i);
  const jsMatch = html.match(/src=["'][^"']*\/assets\/([^"']+\.js)["']/i);
  if (!cssMatch || !jsMatch) {
    return null;
  }

  const cssPath = path.resolve(assetsDir, path.basename(cssMatch[1]));
  const jsPath = path.resolve(assetsDir, path.basename(jsMatch[1]));
  if (
    !cssPath.startsWith(assetsDir + path.sep) ||
    !jsPath.startsWith(assetsDir + path.sep) ||
    !fs.existsSync(cssPath) ||
    !fs.existsSync(jsPath)
  ) {
    return null;
  }

  let js = fs.readFileSync(jsPath, 'utf8');
  let css = fs.readFileSync(cssPath, 'utf8');
  const mimeMap: Record<string, string> = {
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.png': 'image/png',
    '.webp': 'image/webp',
    '.gif': 'image/gif',
    '.svg': 'image/svg+xml',
  };
  for (const name of fs.readdirSync(assetsDir)) {
    const ext = path.extname(name).toLowerCase();
    const mime = mimeMap[ext];
    if (!mime) continue;
    const token = `/assets/${name}`;
    if (!js.includes(token) && !css.includes(token)) continue;
    const filePath = path.resolve(assetsDir, name);
    if (!filePath.startsWith(assetsDir + path.sep) || !fs.statSync(filePath).isFile()) continue;
    const dataUri = `data:${mime};base64,${fs.readFileSync(filePath).toString('base64')}`;
    if (js.includes(token)) js = js.split(token).join(dataUri);
    if (css.includes(token)) css = css.split(token).join(dataUri);
  }

  return assembleStandaloneHtml(html, js, css);
}

let standaloneBuildInFlight: Promise<string> | null = null;

async function runStandaloneProductionBuild(rootDir: string): Promise<string> {
  const hadNodeEnv = Object.prototype.hasOwnProperty.call(process.env, 'NODE_ENV');
  const prevNodeEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';
  let result;
  try {
    result = await viteBuild({
      root: rootDir,
      mode: 'production',
      configFile: false,
      publicDir: false,
      logLevel: 'silent',
      plugins: [react(), tailwindcss()],
      resolve: {
        dedupe: ['react', 'react-dom'],
        alias: {
          '@': path.resolve(rootDir, '.'),
        },
      },
      build: {
        write: false,
        minify: true,
        assetsInlineLimit: 100_000_000,
      },
    });
  } finally {
    if (hadNodeEnv) {
      process.env.NODE_ENV = prevNodeEnv;
    } else {
      delete process.env.NODE_ENV;
    }
  }

  const outputs = Array.isArray(result) ? result : [result];
  let html = '';
  const cssParts: string[] = [];
  const jsParts: string[] = [];

  for (const out of outputs) {
    if (!('output' in out) || !Array.isArray(out.output)) {
      continue;
    }
    for (const item of out.output) {
      if (item.type === 'asset') {
        const source =
          typeof item.source === 'string'
            ? item.source
            : Buffer.from(item.source).toString('utf8');
        if (item.fileName === 'index.html') {
          html = source;
        } else if (item.fileName.endsWith('.css')) {
          cssParts.push(source);
        }
      } else if (item.type === 'chunk' && item.isEntry) {
        jsParts.push(item.code);
      }
    }
  }

  if (!html || jsParts.length === 0) {
    throw new Error('단일 HTML 번들 생성에 실패했습니다.');
  }

  return assembleStandaloneHtml(html, jsParts.join('\n'), cssParts.join('\n'));
}

async function buildStandaloneHtmlOnDemand(rootDir: string): Promise<string> {
  if (!standaloneBuildInFlight) {
    standaloneBuildInFlight = runStandaloneProductionBuild(rootDir).finally(() => {
      standaloneBuildInFlight = null;
    });
  }
  return standaloneBuildInFlight;
}

function githubBackupZipPlugin(rootDir: string): Plugin {
  return {
    name: 'github-backup-zip',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const rawUrl = req.url || '';
        const pathname = rawUrl.split('?')[0];
        if (req.method !== 'GET') {
          next();
          return;
        }
        if (pathname.endsWith(`/${STANDALONE_HTML_FILENAME}`)) {
          try {
            const htmlStr = await buildStandaloneHtmlOnDemand(rootDir);
            const buf = Buffer.from(htmlStr, 'utf8');
            res.statusCode = 200;
            res.setHeader('Content-Type', 'text/html; charset=utf-8');
            res.setHeader(
              'Content-Disposition',
              `attachment; filename="${STANDALONE_HTML_FILENAME}"`,
            );
            res.setHeader('Cache-Control', 'no-store');
            res.setHeader('Content-Length', String(buf.length));
            res.end(buf);
          } catch (err) {
            console.error('[standalone-html] build failed:', err);
            res.statusCode = 500;
            res.setHeader('Content-Type', 'text/plain; charset=utf-8');
            res.end(
              err instanceof Error
                ? err.message
                : 'Failed to generate standalone HTML',
            );
          }
          return;
        }
        if (!pathname.endsWith(`/${GITHUB_ZIP_FILENAME}`)) {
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
      const standaloneHtml = buildStandaloneHtmlFromDist(distDir);
      if (standaloneHtml) {
        fs.writeFileSync(
          path.resolve(distDir, STANDALONE_HTML_FILENAME),
          standaloneHtml,
          'utf8',
        );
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
