import {
  createWriteStream,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
} from 'node:fs';
import { join, relative, resolve } from 'node:path';
import JSZip from 'jszip';

const DIST_DIR = resolve(process.cwd(), 'dist');
const RELEASE_DIR = resolve(process.cwd(), 'release');
const PKG = JSON.parse(readFileSync(resolve(process.cwd(), 'package.json'), 'utf8'));
const ZIP_NAME = `floatnote-v${PKG.version}-chrome.zip`;
const ZIP_PATH = join(RELEASE_DIR, ZIP_NAME);

if (!existsSync(join(DIST_DIR, 'manifest.json'))) {
  console.error('Error: dist/manifest.json not found. Run npm run build first.');
  process.exit(1);
}

mkdirSync(RELEASE_DIR, { recursive: true });

const zip = new JSZip();

function addDirectory(dirPath) {
  const entries = readdirSync(dirPath);
  for (const entry of entries) {
    if (entry.startsWith('.') || entry.endsWith('.map')) continue;
    const fullPath = join(dirPath, entry);
    const stat = statSync(fullPath);
    if (stat.isDirectory()) {
      addDirectory(fullPath);
    } else {
      const relPath = relative(DIST_DIR, fullPath).replace(/\\/g, '/');
      zip.file(relPath, readFileSync(fullPath));
    }
  }
}

addDirectory(DIST_DIR);

const buffer = await zip.generateAsync({
  type: 'nodebuffer',
  compression: 'DEFLATE',
  compressionOptions: { level: 9 },
});

await new Promise((resolvePromise, rejectPromise) => {
  const stream = createWriteStream(ZIP_PATH);
  stream.on('finish', resolvePromise);
  stream.on('error', rejectPromise);
  stream.end(buffer);
});

console.log(`Created Chrome Web Store package: ${ZIP_PATH} (${buffer.length} bytes)`);
