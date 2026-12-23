import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const site = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = path.join(site, 'src');
const target = path.join(site, 'dist');
const rootFiles = ['index.html', 'styles.css', 'main.js'];
const assetFiles = fs.readdirSync(path.join(source, 'assets')).filter((name) => /\.(?:webm|webp|svg)$/i.test(name)).sort();
fs.mkdirSync(path.join(target, 'assets'), { recursive: true });
for (const name of rootFiles) {
  fs.copyFileSync(path.join(source, name), path.join(target, name));
}
for (const name of assetFiles) {
  fs.copyFileSync(path.join(source, 'assets', name), path.join(target, 'assets', name));
}
const expected = new Set([...rootFiles, ...assetFiles.map((name) => 'assets/' + name)]);
function inspect(dir, prefix = '') {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const relative = prefix + entry.name;
    if (entry.isDirectory()) inspect(path.join(dir, entry.name), relative + '/');
    else {
      if (!expected.has(relative.replaceAll('\\', '/'))) throw new Error('Unexpected staging file: ' + relative);
      if (!entry.isFile() || entry.isSymbolicLink()) throw new Error('Staging entry must be a regular file: ' + relative);
    }
  }
}
inspect(target);
console.log('Staged ' + expected.size + ' public files in ' + target);
