// Bannerfall Vale — entry packager.
// Copies the playable game and its screenshots into the output directory and
// writes dossier.json describing them, within the competition caps.
import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

const here = dirname(fileURLToPath(import.meta.url));
const outDir = resolve(process.env.MAKEFUN_OUTPUT_DIR || '/output');

const CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function refuse(message: string): never {
  const report = { ok: false, game: 'Bannerfall Vale', error: message };
  try {
    mkdirSync(outDir, { recursive: true });
    writeFileSync(join(outDir, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  } catch { /* the stderr line below still carries the refusal */ }
  console.error('Bannerfall Vale: refusing to package — ' + message);
  process.exit(1);
}

function main(): void {
  for (const part of ['game', 'screenshots']) {
    if (!existsSync(join(here, part))) refuse(`missing ${part}/ next to main.ts`);
  }
  // Build the dossier first: if the entry breaks a cap we refuse before
  // copying anything, and the output folder itself is never deleted.
  let dossier: Uint8Array;
  try {
    dossier = buildDossier(here, CAPS);
  } catch (err) {
    if (err instanceof DossierError) refuse(err.message);
    throw err;
  }
  mkdirSync(outDir, { recursive: true });
  cpSync(join(here, 'game'), join(outDir, 'game'), { recursive: true });
  cpSync(join(here, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });
  writeFileSync(join(outDir, 'dossier.json'), dossier);
  console.log(`Bannerfall Vale packaged to ${outDir} (dossier ${dossier.length} bytes)`);
}

main();
