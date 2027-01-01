/**
 * Syncs the shared core from the main monorepo copy (src/) into this package.
 * Run from packages/swastik-core:  npm run sync
 * The main repo remains the source of truth for shared code; panel repos
 * vendor this package (see ../../SPLIT.md).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '..', '..', '..');
const src = (...parts) => path.join(repoRoot, 'src', ...parts);
const dst = (...parts) => path.resolve(here, '..', 'src', ...parts);

function copyTree(fromDir, toDir, exts) {
  if (!fs.existsSync(fromDir)) return;
  fs.mkdirSync(toDir, { recursive: true });
  for (const entry of fs.readdirSync(fromDir, { withFileTypes: true })) {
    const from = path.join(fromDir, entry.name);
    const to = path.join(toDir, entry.name);
    if (entry.isDirectory()) copyTree(from, to, exts);
    else if (exts.some((e) => entry.name.endsWith(e))) {
      fs.copyFileSync(from, to);
      console.log('synced', path.relative(repoRoot, to));
    }
  }
}

copyTree(src('lib'), dst('lib'), ['.ts', '.json']);
copyTree(src('components', 'viewer3d'), dst('components', 'viewer3d'), ['.ts', '.tsx', '.css']);
copyTree(src('components', 'shared'), dst('components', 'shared'), ['.ts', '.tsx']);
copyTree(src('components', 'portal'), dst('components', 'portal'), ['.ts', '.tsx']);
copyTree(src('services'), dst('services'), ['.ts']);
copyTree(src('context'), dst('context'), ['.ts', '.tsx']);
copyTree(src('hooks'), dst('hooks'), ['.ts', '.tsx']);
console.log('swastik-core sync complete');
