// Copies the Daily Dots web app (../habit-app) into www/ for Capacitor.
// The web app is the single source of truth; it detects the native shell at runtime.
import { cpSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = join(root, '..', 'habit-app');
const out = join(root, 'www');
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
for (const f of ['index.html', 'privacy.html', 'icon-180.png', 'icon-192.png', 'icon-512.png']) {
  try { cpSync(join(src, f), join(out, f)); } catch (e) { if (f !== 'privacy.html') throw e; }
}
console.log('Copied Daily Dots web app into www/');
