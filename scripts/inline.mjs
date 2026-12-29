// Folds the built script and styles into one HTML file that can be hosted or opened anywhere.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
const dir = 'dist/single/', assets = readdirSync(dir + 'assets');
const load = ext => readFileSync(`${dir}assets/${assets.find(f => f.endsWith(ext))}`, 'utf8');
const html = readFileSync(dir + 'index.html', 'utf8')
  .replace(/\s*<script type="module"[^>]*><\/script>/, '')
  .replace(/\s*<link rel="stylesheet"[^>]*>/, () => `\n    <style>${load('.css')}</style>`)
  .replace('</body>', () => `<script type="module">${load('.js').replaceAll('</script', '<\\/script')}</script>\n  </body>`);
writeFileSync(dir + 'willa.html', html);
console.log(`dist/single/willa.html ${(html.length / 1024).toFixed(0)} KB`);
