// Dawncatch entry hand-in (Node 22+, standard library only).
//
// The game itself is the static site under game/ — plain HTML, CSS and ES
// modules that play offline in a desktop browser. This program copies
// game/ and screenshots/ beside this file into the output directory
// (/output in the grader, $MAKEFUN_OUTPUT_DIR elsewhere) and writes
// dossier.json there with the vendored make.fun library, which is the
// summary the judge reads.
//
// Before building the dossier it pre-checks the caps the scorer enforces
// on screenshots (3 or 4 images, each at most 256 KiB), so a local run
// fails with a readable list instead of a bare refusal:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function screenshotProblems(): string[] {
  const dir = join(here, 'screenshots');
  if (!existsSync(dir)) return ['screenshots/ is missing'];
  const shots = readdirSync(dir).filter((name) => /\.(png|jpe?g)$/i.test(name)).sort();
  const problems: string[] = [];
  if (shots.length < 3 || shots.length > caps.screenshots.max) {
    problems.push(`screenshots/ holds ${shots.length} images, want 3 or ${caps.screenshots.max}`);
  }
  for (const name of shots) {
    const bytes = statSync(join(dir, name)).size;
    if (bytes > caps.screenshots.max_bytes) {
      problems.push(`screenshots/${name} is ${bytes} bytes, over the ${caps.screenshots.max_bytes}-byte cap`);
    }
    if (bytes === 0) problems.push(`screenshots/${name} is empty`);
  }
  return problems;
}

const problems = screenshotProblems();
if (problems.length > 0) {
  for (const problem of problems) console.error(`dossier pre-check: ${problem}`);
  process.exitCode = 1;
} else {
  mkdirSync(out, { recursive: true });
  cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  console.log(`dossier.json written (${dossier.length} bytes) to ${out}`);
}
