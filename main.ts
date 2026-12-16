// Twin Tide hand-in builder: copy the playable game/ tree and the four
// screenshots into the output directory, then write dossier.json with
// the kit's buildDossier over that directory - the "## Game" block,
// every source in page load order, and the screenshots by name.
import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { buildDossier } from './vendor/makefun-game.ts';

const root = process.cwd();
const outDir = process.env.MAKEFUN_OUTPUT_DIR
  ? resolve(root, process.env.MAKEFUN_OUTPUT_DIR)
  : join(root, 'output');

mkdirSync(outDir, { recursive: true });
cpSync(join(root, 'game'), join(outDir, 'game'), { recursive: true });
cpSync(join(root, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });

const dossier = buildDossier(outDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
});

writeFileSync(join(outDir, 'dossier.json'), dossier);
console.log('Twin Tide hand-in written to ' + outDir);
