// Lumen Labyrinth — hand-in program (Node 22, standard library only).
//
// The game itself is the static site under game/: a lantern-bearer crosses
// five seeded, fog-bound labyrinths in the browser, gathering gems,
// fetching keys for locked doors and racing a par-time bonus to the
// glowing exit. This program hands that game in: it copies game/ and
// screenshots/ from beside this file into the output directory (/output in
// the grader, MAKEFUN_OUTPUT_DIR elsewhere) and writes dossier.json there
// with the vendored make.fun library, under the competition's caps. The
// same input always writes the same bytes.
//
// Play it locally with `node serve.ts`, then open http://localhost:8080.
// Check the hand-in with:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DossierError, buildDossier, type DossierCaps } from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The competition's caps: a 160 KiB dossier text, at most four screenshots
// of 256 KiB, and a game tree that leaves room beside them in /output.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(outputDir, { recursive: true });
cpSync(join(repoRoot, 'game'), join(outputDir, 'game'), { recursive: true });
mkdirSync(join(outputDir, 'screenshots'), { recursive: true });
if (existsSync(join(repoRoot, 'screenshots'))) {
  cpSync(join(repoRoot, 'screenshots'), join(outputDir, 'screenshots'), { recursive: true });
}

try {
  writeFileSync(join(outputDir, 'dossier.json'), buildDossier(outputDir, caps));
} catch (error) {
  if (!(error instanceof DossierError)) throw error;
  // buildDossier stops at its first refusal; a local run should show every
  // problem at once, so walk the output and list them all before failing.
  const problems = collectRefusals(outputDir);
  console.error(`main.ts: no dossier.json written: buildDossier refuses this entry`);
  for (const problem of problems) console.error(`  ${problem}`);
  console.error(`  (first refusal: ${error.message})`);
  process.exitCode = 1;
}

/** Every cap or shape problem in the copied output, one line each. */
function collectRefusals(dir: string): string[] {
  const problems: string[] = [];
  collectGameProblems(join(dir, 'game'), problems);
  collectScreenshotProblems(join(dir, 'screenshots'), problems);
  return problems;
}

function isDirectory(path: string): boolean {
  try {
    return lstatSync(path).isDirectory();
  } catch {
    return false;
  }
}

/** Walk game/: entry count, total bytes, path lengths, links, index page. */
function collectGameProblems(gameDir: string, problems: string[]): void {
  if (!isDirectory(gameDir)) {
    problems.push('game/ is missing or not a directory');
    return;
  }
  const maxFiles = caps.game_max_files ?? Infinity;
  const maxBytes = caps.game_max_bytes ?? Infinity;
  const maxPath = caps.game_path_max_bytes ?? 1000;
  let entries = 0;
  let totalBytes = 0;
  let indexBytes: number | null = null;
  const stack = [''];
  while (stack.length > 0) {
    const rel = stack.pop() as string;
    let listing;
    try {
      listing = readdirSync(rel === '' ? gameDir : join(gameDir, rel), { withFileTypes: true });
    } catch {
      problems.push(`game/${rel} cannot be read`);
      continue;
    }
    for (const entry of listing) {
      const path = rel === '' ? entry.name : `${rel}/${entry.name}`;
      entries++;
      if (Buffer.byteLength(path) > maxPath) {
        problems.push(`game/${path} is a path of ${Buffer.byteLength(path)} bytes (max ${maxPath})`);
      }
      const stat = lstatSync(join(gameDir, path));
      if (stat.isDirectory()) {
        stack.push(path);
      } else if (stat.isFile()) {
        totalBytes += stat.size;
        if (path === 'index.html') indexBytes = stat.size;
      } else {
        problems.push(`game/${path} is a symbolic link or special file`);
      }
    }
  }
  if (entries > maxFiles) problems.push(`game/ has ${entries} files and directories (max ${maxFiles})`);
  if (totalBytes > maxBytes) problems.push(`game/ files come to ${totalBytes} bytes (max ${maxBytes})`);
  if (indexBytes === null) problems.push('game/index.html is missing');
  else if (indexBytes > 1024 * 1024) problems.push(`game/index.html is ${indexBytes} bytes (max ${1024 * 1024})`);
}

/** Check screenshots/: count, size, name shape, and PNG/JPEG magic. */
function collectScreenshotProblems(shotsDir: string, problems: string[]): void {
  if (!isDirectory(shotsDir)) {
    problems.push('screenshots/ is missing or not a directory');
    return;
  }
  const maxShots = caps.screenshots?.max ?? 4;
  const maxShotBytes = caps.screenshots?.max_bytes ?? 262144;
  const names = readdirSync(shotsDir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && !entry.name.startsWith('.'))
    .map((entry) => entry.name)
    .sort();
  if (names.length === 0) problems.push('screenshots/ holds no image');
  if (names.length > maxShots) {
    problems.push(`screenshots/ has ${names.length} files (max ${maxShots}): ${names.join(', ')}`);
  }
  for (const name of names) {
    if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
      problems.push(`screenshots/${name} has a name outside letters, digits and . _ -`);
    }
    const path = join(shotsDir, name);
    const size = lstatSync(path).size;
    if (size > maxShotBytes) {
      problems.push(`screenshots/${name} is ${size} bytes (max ${maxShotBytes})`);
    }
    const head = readFileSync(path).subarray(0, 8);
    const isPng = head.equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
    if (!isPng && !isJpeg) problems.push(`screenshots/${name} is neither a PNG nor a JPEG`);
  }
}
