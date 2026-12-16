// Hand-in staging for Twin Tide.
// Copies the playable game/ tree and the named screenshots into the
// output directory, then asks the vendored make.fun library to build
// dossier.json from exactly that staged tree. Run with:
//   node main.ts
//   MAKEFUN_OUTPUT_DIR=out node main.ts
// The output directory defaults to /output, where the grader looks.
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

// Caps handed to buildDossier: they mirror the gate the scorer applies,
// so a local run fails in exactly the same places the real one would.
const DOSSIER_CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function repoRoot(): string {
  return resolve(fileURLToPath(new URL('.', import.meta.url)));
}

function outputDir(): string {
  const picked = process.env.MAKEFUN_OUTPUT_DIR || '/output';
  return isAbsolute(picked) ? picked : resolve(process.cwd(), picked);
}

// Names of the screenshots to stage, read from shots.json at the repo
// root. Only those files are copied, in the order the file lists them,
// so stray captures in screenshots/ never reach the dossier.
function shotNames(root: string): string[] {
  const listPath = join(root, 'shots.json');
  const parsed: unknown = JSON.parse(readFileSync(listPath, 'utf8'));
  if (!Array.isArray(parsed)) {
    throw new Error(`shots.json: expected a list of {name, query} entries`);
  }
  const names: string[] = [];
  for (const entry of parsed) {
    const name = (entry as { name?: unknown })?.name;
    if (typeof name !== 'string' || name === '') {
      throw new Error('shots.json: an entry without a file name');
    }
    names.push(name);
  }
  return names;
}

// Replace one staged subtree with a fresh copy of its source. Clearing
// the destination first keeps leftovers from earlier runs out of the
// dossier, which must describe the staged tree and nothing else.
function restage(sourceDir: string, destDir: string): void {
  rmSync(destDir, { recursive: true, force: true });
  mkdirSync(destDir, { recursive: true });
  cpSync(sourceDir, destDir, { recursive: true });
}

function stageGame(root: string, out: string): void {
  const source = join(root, 'game');
  if (!existsSync(source)) {
    throw new Error(`game/: no such directory under ${root}`);
  }
  restage(source, join(out, 'game'));
}

function stageShots(root: string, out: string): string[] {
  const names = shotNames(root);
  const sourceDir = join(root, 'screenshots');
  const destDir = join(out, 'screenshots');
  rmSync(destDir, { recursive: true, force: true });
  mkdirSync(destDir, { recursive: true });
  for (const name of names) {
    const from = join(sourceDir, name);
    if (!existsSync(from)) {
      throw new Error(`screenshots/${name}: listed in shots.json but missing`);
    }
    cpSync(from, join(destDir, name));
  }
  return names;
}

function main(): void {
  const root = repoRoot();
  const out = outputDir();
  mkdirSync(out, { recursive: true });

  stageGame(root, out);
  const shots = stageShots(root, out);

  const dossier = buildDossier(out, DOSSIER_CAPS);
  writeFileSync(join(out, 'dossier.json'), dossier);
  console.log(`staged game/ and ${shots.length} screenshot(s) into ${out}`);
  console.log(`wrote ${join(out, 'dossier.json')} (${dossier.byteLength} bytes)`);
}

try {
  main();
} catch (err) {
  if (err instanceof DossierError) {
    console.error(err.message);
    process.exitCode = 1;
  } else {
    throw err;
  }
}
