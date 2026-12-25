// Shared by the browser checks (screens, touch, memory): one server, one kind of page, one save.
// They need Playwright with Chromium, which is not in package.json: it is installed on the machine.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';

const { chromium } = createRequire(import.meta.url)('playwright');

export const SIZES = { big: { width: 412, height: 915 }, small: { width: 360, height: 640 } };

// A team that has played for a while, saved by an older version (15) so the migration runs too.
export function oldSave() {
  const furniture = [
    ['bed', 222, 900],
    ['lamp', 520, 870],
    ['plush_teddy', 420, 1080],
    ['rug', 0, 0, true],
    ['plant', 0, 0, true],
    ['sofa', 300, 1000],
    ['trophy_shelf', 560, 820],
    ['bush', 500, 1000],
  ].map(([def, x, y, stored], i) => ({ uid: 'f' + i, def, x, y, ...(stored && { stored }) }));
  const hair = {
    g2: { hair_front: { item: 'hair_ponytail', tint: 0x6b4238 } },
    g3: { hair_front: { item: 'hair_wavy', tint: 0xffd98f } },
  };
  const gymnasts = [
    ['g1', 'Alma', 0xff56aa],
    ['g2', 'Bea', 0x5aa9ff],
    ['g3', 'Cleo', 0x7ed957],
  ].map(([id, name, tint]) => ({
    id,
    name,
    outfit: { onepiece: { item: 'leotard_basic', tint }, ...hair[id] },
    looks: {},
    bests: { trampoline: 7 },
    levels: {},
  }));
  const pets = [
    ['p1', 'Morris', 'cat', 0xf5a65b],
    ['p2', 'Bella', 'dog', 0xc98a5a],
  ].map(([id, name, species, color]) => ({
    id,
    name,
    species,
    color,
    needs: { food: 40, clean: 55, fun: 70 },
    updatedAt: Date.now(),
    traits: {},
    known: [],
  }));
  return {
    version: 15,
    furniture,
    gymnasts,
    pets,
    medals: 64,
    owned: ['shoes_boots', 'bag_bunny'],
    activeGymnastId: 'g1',
    gym: { equipment: {} },
    clubhouse: { pets: {} },
    team: {
      days: 4,
      wins: 1,
      podiums: 3,
      trophies: [
        { place: 1, date: '2026-12-12' },
        { place: 3, date: '2026-12-14' },
      ],
    },
    gifts: { claimed: '' },
  };
}

// `--name value` from the command line.
export function arg(name, fallback) {
  const i = process.argv.indexOf('--' + name);
  return i < 0 ? fallback : process.argv[i + 1];
}

// Several checks can run at the same time, each with its own server.
const freePort = () =>
  new Promise((done) => {
    const probe = createServer().listen(0, () => {
      const { port } = probe.address();
      probe.close(() => done(port));
    });
  });

// The game to check: --url (the live site, or a server that is already up), else dist/ served here.
export async function serve() {
  const url = arg('url');
  if (url) return { url, stop: () => {} };
  const port = await freePort();
  const vite = createRequire(import.meta.url).resolve('vite/package.json');
  const child = spawn(
    process.execPath,
    [
      vite.replace('package.json', 'bin/vite.js'),
      'preview',
      '--port',
      String(port),
      '--strictPort',
    ],
    { stdio: 'ignore' },
  );
  process.on('exit', () => child.kill());
  for (const sign of ['SIGINT', 'SIGTERM']) process.on(sign, () => process.exit(1));
  const at = `http://localhost:${port}/`;
  for (let i = 0; i < 50; i++) {
    if (
      await fetch(at).then(
        (r) => r.ok,
        () => false,
      )
    )
      return { url: at, stop: () => child.kill() };
    await new Promise((r) => setTimeout(r, 200));
  }
  child.kill();
  throw new Error('The game did not start. Is there a build in dist/?');
}

export const launch = () => chromium.launch();

// Opens the game at the main menu. `save`: what is in the phone (null = a new player).
// `problems` collects page errors and files that did not load.
export async function openGame(browser, url, { size = 'big', save = oldSave() } = {}) {
  const context = await browser.newContext({
    viewport: SIZES[size],
    // A phone's screen is finer (--dpr 2.6): then the game draws finer too (src/ui/sharp.ts).
    deviceScaleFactor: Number(arg('dpr', 1)),
  });
  if (save)
    await context.addInitScript((v) => {
      if (!localStorage['aleaspel.save']) localStorage['aleaspel.save'] = v;
    }, JSON.stringify(save));
  const page = await context.newPage();
  const problems = [];
  page.on('pageerror', (e) => problems.push('error: ' + e.message));
  page.on('response', (r) => r.status() >= 400 && problems.push(`${r.status()} ${r.url()}`));
  await page.goto(url + '?debug', { waitUntil: 'commit', timeout: 60000 });
  await page.waitForFunction(() => window.__game?.scene?.isActive('MainMenu'), null, {
    timeout: 60000,
  });
  return { page, context, problems };
}

export async function toScene(page, key, data) {
  await page.evaluate(
    ([key, data]) => {
      const now = window.__game.scene.getScenes(true)[0];
      if (now && (now.scene.key !== key || data)) now.scene.start(key, data);
    },
    [key, data || undefined],
  );
  await ready(page, key);
}

export const ready = (page, key) =>
  page.waitForFunction((k) => window.__game.scene.getScene(k).sys.settings.status === 5, key, {
    timeout: 40000,
  });

// Runs `js` in the page with `x` = the scene.
export const inScene = (page, js, key) =>
  page.evaluate(
    async ([js, key]) => {
      const { scene } = window.__game;
      // Between two places there is none while the next one loads.
      const late = performance.now() + 30000;
      while (!key && !scene.getScenes(true).length && performance.now() < late)
        await new Promise((go) => requestAnimationFrame(go));
      return new Function('x', js)(key ? scene.getScene(key) : scene.getScenes(true)[0]);
    },
    [js, key],
  );

// Decoded pictures in memory, in MB: what makes a phone throw the game out.
export const memory = (page) =>
  page.evaluate(() => {
    let bytes = 0;
    for (const t of Object.values(window.__game.textures.list))
      // Sides that are powers of two get smaller copies too (mipmaps): a third more.
      for (const s of t.source) bytes += s.width * s.height * 4 * (s.isPowerOf2 ? 4 / 3 : 1);
    return Math.round(bytes / 1e6);
  });

// Runs the jobs a few at a time.
export async function inParallel(jobs, workers, run) {
  let next = 0;
  await Promise.all(
    Array.from({ length: workers }, async () => {
      while (next < jobs.length) await run(jobs[next++]);
    }),
  );
}
