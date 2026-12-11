// Publishes dist/index.html to the gh-pages branch, which GitHub Pages serves.
// usage: npm run deploy   (tests, builds, then pushes; history of the branch is kept)
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const BRANCH = 'gh-pages';
const root = fileURLToPath(new URL('..', import.meta.url));
const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();

const remote = git(root, 'remote', 'get-url', 'origin');
const name = git(root, 'config', 'user.name');
const email = git(root, 'config', 'user.email');
const exists = git(root, 'ls-remote', '--heads', 'origin', BRANCH) !== '';

const work = mkdtempSync(join(tmpdir(), 'dyno-pages-'));
try {
  if (exists) git(root, 'clone', '--quiet', '--depth', '1', '--branch', BRANCH, remote, work);
  else {
    git(work, 'init', '--quiet', '--initial-branch', BRANCH);
    git(work, 'remote', 'add', 'origin', remote);
  }
  copyFileSync(join(root, 'dist', 'index.html'), join(work, 'index.html'));
  writeFileSync(join(work, '.nojekyll'), '');
  // Model files of the custom cars of nfsu2.xyz: kept out of this repository, taken from the folder named in MODS
  // and put on the page branch only. Needs the author's approval before anything is published.
  const mods = process.env.MODS;
  if (!mods) throw new Error('Set MODS to the folder with the custom cars (one folder per car).');
  rmSync(join(work, 'mods'), { recursive: true, force: true });
  for (const car of ['HS2000', 'INTEGRA', 'IMPREZA25']) {
    for (const file of ['GEOMETRY.BIN', 'TEXTURES.BIN', 'PARTS_ANIMATIONS.BIN', 'VINYLS.BIN']) {
      const from = join(mods, car, file);
      if (!existsSync(from)) continue;
      mkdirSync(join(work, 'mods', car), { recursive: true });
      copyFileSync(from, join(work, 'mods', car, file));
    }
  }
  // nfsu2.xyz's vinyl packs (Underground 1 vinyls), from MODS/VINYLPACKS/CARS/<car>/VINYLS.BIN.
  const packs = join(mods, 'VINYLPACKS', 'CARS');
  if (existsSync(packs)) {
    for (const car of readdirSync(packs)) {
      const from = join(packs, car, 'VINYLS.BIN');
      if (!existsSync(from)) continue;
      mkdirSync(join(work, 'mods', 'VINYLPACKS', car), { recursive: true });
      copyFileSync(from, join(work, 'mods', 'VINYLPACKS', car, 'VINYLS.BIN'));
    }
  }
  git(work, 'add', '--all');
  if (!git(work, 'status', '--porcelain')) {
    console.log('The published page is already up to date.');
  } else {
    git(work, '-c', `user.name=${name}`, '-c', `user.email=${email}`, 'commit', '--quiet', '-m', 'Publish page');
    git(work, 'push', '--quiet', 'origin', BRANCH);
    console.log(`Published to the ${BRANCH} branch.`);
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}
