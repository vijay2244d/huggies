import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.resolve(path.dirname(fileURLToPath(import.meta.url)));
const PUBLIC_DIR = path.join(__dirname, 'public');
const SRC_DIR = path.join(__dirname, 'src');
const INDEX_FILE = path.join(__dirname, 'index.html');
const PORT = Number(process.env.PORT) || 5180;
const HOST = process.env.HOST || '127.0.0.1';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.m4a': 'audio/mp4',
  '.gltf': 'model/gltf+json',
  '.glb': 'model/gltf-binary',
  '.bin': 'application/octet-stream',
  '.hdr': 'application/octet-stream',
};

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'same-origin',
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self' blob:; worker-src 'self' blob:;",
};

function isInsideDir(filePath, dirPath) {
  const rel = path.relative(dirPath, filePath);
  return !!rel && !rel.startsWith('..') && !path.isAbsolute(rel);
}

function hasHiddenSegment(relPath) {
  return relPath.split(/[\\/]+/).some((seg) => seg.startsWith('.'));
}

// Strict allowlist: ONLY serve index.html, /src/*, and /public/* (blocks .git, backups, scripts, server.mjs, etc.)
function resolveFile(rawUrl) {
  let clean;
  try {
    clean = decodeURIComponent(rawUrl.split('?')[0]);
  } catch {
    return null;
  }
  if (clean.includes('\0')) return null;
  if (clean === '/' || clean === '/index.html') {
    return fs.existsSync(INDEX_FILE) ? INDEX_FILE : null;
  }

  const rel = clean.replace(/^\/+/, '');
  if (!rel || hasHiddenSegment(rel)) return null;

  let candidate;
  if (rel.startsWith('src/')) {
    candidate = path.resolve(__dirname, rel);
    if (!isInsideDir(candidate, SRC_DIR)) return null;
  } else if (rel.startsWith('public/')) {
    candidate = path.resolve(PUBLIC_DIR, rel.slice('public/'.length));
    if (!isInsideDir(candidate, PUBLIC_DIR)) return null;
  } else {
    candidate = path.resolve(PUBLIC_DIR, rel);
    if (!isInsideDir(candidate, PUBLIC_DIR)) return null;
  }

  if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
    return candidate;
  }
  return null;
}

const IMAGE_EXT = new Set(['.jpg', '.jpeg', '.png', '.webp']);
const AUDIO_EXT = new Set(['.mp3', '.wav', '.ogg', '.m4a']);

function sendJson(res, payload, isHead = false) {
  const body = JSON.stringify(payload);
  res.writeHead(200, {
    ...SECURITY_HEADERS,
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-cache',
  });
  res.end(isHead ? undefined : body);
}

function listAssets() {
  const portraitDir = path.join(PUBLIC_DIR, 'assets', 'portraits');
  const audioDir = path.join(PUBLIC_DIR, 'assets', 'audio');
  const rootAssetsDir = path.join(PUBLIC_DIR, 'assets');

  const safeSort = (arr) => arr.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

  const portraits = [];
  if (fs.existsSync(portraitDir)) {
    for (const f of safeSort(fs.readdirSync(portraitDir))) {
      if (IMAGE_EXT.has(path.extname(f).toLowerCase())) {
        portraits.push(`/assets/portraits/${encodeURIComponent(f)}`);
      }
    }
  }
  if (fs.existsSync(rootAssetsDir)) {
    for (const f of safeSort(fs.readdirSync(rootAssetsDir))) {
      if (IMAGE_EXT.has(path.extname(f).toLowerCase()) && /^portrait/i.test(f)) {
        portraits.push(`/assets/${encodeURIComponent(f)}`);
      }
    }
  }

  let audio = null;
  if (fs.existsSync(audioDir)) {
    const found = safeSort(fs.readdirSync(audioDir)).find((f) =>
      AUDIO_EXT.has(path.extname(f).toLowerCase())
    );
    if (found) audio = `/assets/audio/${encodeURIComponent(found)}`;
  }
  if (!audio && fs.existsSync(rootAssetsDir)) {
    const found = safeSort(fs.readdirSync(rootAssetsDir)).find((f) =>
      AUDIO_EXT.has(path.extname(f).toLowerCase())
    );
    if (found) audio = `/assets/${encodeURIComponent(f)}`;
  }

  return { portraits, audio };
}

const server = http.createServer((req, res) => {
  const method = req.method || 'GET';
  if (method !== 'GET' && method !== 'HEAD') {
    res.writeHead(405, { ...SECURITY_HEADERS, 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Method not allowed');
    return;
  }
  const isHead = method === 'HEAD';
  const urlPath = (req.url || '/').split('?')[0];

  if (urlPath === '/api/assets') {
    sendJson(res, listAssets(), isHead);
    return;
  }
  if (urlPath === '/api/models') {
    const customDir = path.join(PUBLIC_DIR, 'models', 'custom');
    const files = fs.existsSync(customDir)
      ? fs.readdirSync(customDir).filter((f) => /\.(glb|gltf)$/i.test(f))
      : [];
    sendJson(res, { custom: files }, isHead);
    return;
  }
  if (urlPath === '/api/museum') {
    const museumDir = path.join(PUBLIC_DIR, 'assets', 'museum');
    const images = fs.existsSync(museumDir)
      ? fs.readdirSync(museumDir)
        .filter((f) => IMAGE_EXT.has(path.extname(f).toLowerCase()))
        .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
        .map((f) => `/assets/museum/${encodeURIComponent(f)}`)
      : [];
    sendJson(res, { images }, isHead);
    return;
  }
  if (urlPath === '/api/music') {
    const musicDir = path.join(PUBLIC_DIR, 'assets', 'music');
    const tracks = {};
    const bedroom = [];
    if (fs.existsSync(musicDir)) {
      const files = fs.readdirSync(musicDir).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
      for (const f of files) {
        if (!AUDIO_EXT.has(path.extname(f).toLowerCase())) continue;
        const lower = f.toLowerCase();
        const url = `/assets/music/${encodeURIComponent(f)}`;
        if (lower.startsWith('bedroom_') || lower.startsWith('bedroom-')) {
          bedroom.push({ url, name: f });
        } else if (lower.includes('marakkavillaye') || lower.includes('jersey') || lower.includes('reconcile') || lower.includes('fight')) {
          tracks.reconcile = { url, name: f };
        } else if (lower.includes('morning')) {
          tracks.morning = { url, name: f };
        } else if (lower.includes('romantic') || lower.includes('night') || lower.includes('dusk')) {
          tracks.romantic = { url, name: f };
        } else if (lower.includes('sleep') || lower.includes('lullaby')) {
          tracks.sleep = { url, name: f };
        } else if (!tracks.reconcile) {
          tracks.reconcile = { url, name: f };
        }
      }
    }
    sendJson(res, { tracks, bedroom }, isHead);
    return;
  }

  const filePath = resolveFile(req.url || '/');
  if (!filePath) {
    res.writeHead(404, { ...SECURITY_HEADERS, 'Content-Type': 'text/plain; charset=utf-8' });
    res.end(isHead ? undefined : 'Not found');
    return;
  }
  const ext = path.extname(filePath).toLowerCase();
  const stat = fs.statSync(filePath);
  const etag = `"${stat.size.toString(16)}-${Math.floor(stat.mtimeMs).toString(16)}"`;
  const lastMod = stat.mtime.toUTCString();
  const headers = {
    ...SECURITY_HEADERS,
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Cache-Control': 'no-cache',
    ETag: etag,
    'Last-Modified': lastMod,
  };
  // Fast 304 Not Modified for unchanged heavy GLBs, HDRIs & textures (instant reload with zero stale edits!)
  const inm = req.headers['if-none-match'];
  if (inm && inm === etag) {
    res.writeHead(304, headers);
    res.end();
    return;
  }
  res.writeHead(200, headers);
  if (isHead) {
    res.end();
    return;
  }
  fs.createReadStream(filePath).pipe(res);
});

server.listen(PORT, HOST, () => {
  console.log(`Our Future Home 3D running at http://localhost:${PORT}`);
});
