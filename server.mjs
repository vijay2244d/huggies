import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 5180;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.gltf': 'model/gltf+json',
  '.glb': 'model/gltf-binary',
  '.bin': 'application/octet-stream',
  '.hdr': 'application/octet-stream',
};

function resolveFile(urlPath) {
  const clean = decodeURIComponent(urlPath.split('?')[0]);
  if (clean === '/' || clean === '/index.html') {
    return path.join(__dirname, 'index.html');
  }
  const rel = clean.replace(/^\/+/, '');
  // Serve /src/* from workspace root, everything else from /public/* first
  const candidates = [
    path.join(__dirname, 'public', rel),
    path.join(__dirname, rel),
  ];
  for (const candidate of candidates) {
    const resolved = path.resolve(candidate);
    if (!resolved.startsWith(__dirname)) return null;
    if (fs.existsSync(resolved) && fs.statSync(resolved).isFile()) {
      return resolved;
    }
  }
  return null;
}

const IMAGE_EXT = new Set(['.jpg', '.jpeg', '.png', '.webp']);
const AUDIO_EXT = new Set(['.mp3', '.wav', '.ogg', '.m4a']);

function listAssets() {
  const portraitDir = path.join(__dirname, 'public', 'assets', 'portraits');
  const audioDir = path.join(__dirname, 'public', 'assets', 'audio');
  const rootAssetsDir = path.join(__dirname, 'public', 'assets');

  const safeSort = (arr) => arr.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

  const portraits = [];
  if (fs.existsSync(portraitDir)) {
    for (const f of safeSort(fs.readdirSync(portraitDir))) {
      if (IMAGE_EXT.has(path.extname(f).toLowerCase())) {
        portraits.push(`/assets/portraits/${encodeURIComponent(f)}`);
      }
    }
  }
  // Also accept direct portrait.* files dropped in public/assets/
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
    if (found) audio = `/assets/${encodeURIComponent(found)}`;
  }

  return { portraits, audio };
}

const server = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  if (urlPath === '/api/assets') {
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-cache',
    });
    res.end(JSON.stringify(listAssets()));
    return;
  }
  if (urlPath === '/api/models') {
    const customDir = path.join(__dirname, 'public', 'models', 'custom');
    const files = fs.existsSync(customDir)
      ? fs.readdirSync(customDir).filter((f) => /\.(glb|gltf)$/i.test(f))
      : [];
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-cache',
    });
    res.end(JSON.stringify({ custom: files }));
    return;
  }
  if (urlPath === '/api/music') {
    const musicDir = path.join(__dirname, 'public', 'assets', 'music');
    const tracks = {};
    if (fs.existsSync(musicDir)) {
      for (const f of fs.readdirSync(musicDir)) {
        if (!/\.(mp3|wav|ogg|m4a)$/i.test(f)) continue;
        const lower = f.toLowerCase();
        const url = `/assets/music/${encodeURIComponent(f)}`;
        if (lower.includes('marakkavillaye') || lower.includes('jersey') || lower.includes('reconcile') || lower.includes('fight')) {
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
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-cache',
    });
    res.end(JSON.stringify({ tracks }));
    return;
  }

  const filePath = resolveFile(req.url || '/');
  if (!filePath) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
    return;
  }
  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Cache-Control': 'no-cache',
  });
  fs.createReadStream(filePath).pipe(res);
});

server.listen(PORT, () => {
  console.log(`Our Future Home 3D running at http://localhost:${PORT}`);
});
