// Proof for the clothes: 200 random outfits, each standing and in one pose of a move. Every garment
// is drawn, and wherever her bare body is seen in the same pose, the dressed one is there too (no gaps
// or missing parts). Clipping is for the eye: check-out/outfits/ holds the pictures, four to a sheet.
<<<<<<< HEAD
// `npm run check:outfits -- [--count 200] [--seed 1]`
=======
// `npm run check:outfits -- [--count 200] [--seed 1] [--sheets 6,13]`
>>>>>>> origin/integrate/alea2
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { PNG } from 'pngjs';
import { arg, inParallel, inScene, launch, oldSave, openGame, serve, toScene } from './lib.mjs';

const COUNT = Number(arg('count', '200'));
const OUT = 'check-out/outfits/';
<<<<<<< HEAD
=======
const only = arg('sheets', '').split(',').filter(Boolean).map(Number); // some sheets only
>>>>>>> origin/integrate/alea2
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

// The strongest pose of the moves in data/moves.ts.
const POSES = {
  stand: null,
  tuck: {
    thighL: -6,
    thighR: 6,
    upperArmL: -8,
    lowerArmL: -30,
    upperArmR: 8,
    lowerArmR: 30,
    thighL_len: 0.35,
    thighR_len: 0.35,
  },
  straddle: { thighL: 62, thighR: -62, upperArmL: 95, upperArmR: -95 },
<<<<<<< HEAD
  armsUp: { upperArmL: 165, upperArmR: -165 },
  star: { upperArmL: 130, upperArmR: -130, thighL: 24, thighR: -24 },
  armsLow: { upperArmL: -20, lowerArmL: -10, upperArmR: 20, lowerArmR: 10 },
  barTuck: { upperArmL: 160, upperArmR: -160, thighL: 70, thighR: 70, shinL: -95, shinR: -95 },
=======
  armsUp: { upperArmL: 136, lowerArmL: 18, upperArmR: -136, lowerArmR: -18 },
  star: { upperArmL: 130, upperArmR: -130, thighL: 24, thighR: -24 },
  armsLow: { upperArmL: -20, lowerArmL: -10, upperArmR: 20, lowerArmR: 10 },
  barTuck: { upperArmL: 149, upperArmR: -149, thighL: 70, thighR: 70, shinL: -95, shinR: -95 },
>>>>>>> origin/integrate/alea2
  side: { upperArmL: 95, upperArmR: -95, thighL: 40 },
};

// Random but the same every time, so a fault can be looked up again.
let s = Number(arg('seed', '1')) * 7919;
const random = () => {
  s = (s * 1103515245 + 12345) % 2147483648;
  return s / 2147483648;
};
const pick = (list) => list[Math.floor(random() * list.length)];

const { url, stop } = await serve();
const browser = await launch();
const items = {};
const layerOf = {};
{
  const wardrobe = JSON.parse(readFileSync('src/data/wardrobe.json', 'utf8'));
  const { assets } = JSON.parse(readFileSync('public/assets/manifest.json', 'utf8'));
  for (const c of wardrobe.categories) layerOf[c.id] = c.layer;
  for (const a of assets)
    if (layerOf[a.category] && !a.id.endsWith('_front') && a.category !== 'hair_back')
      (items[layerOf[a.category]] ??= []).push(a);
}

const TINTS = [0xff56aa, 0xffffff, 0xffd84d, 0x5aa9ff, 0x2f2a4a, 0x7ed957];
const CHANCE = {
  tops: 0.45,
  bottoms: 0.6,
  outerwear: 0.35,
  shoes: 0.75,
  socks: 0.45,
  acc_bag: 0.3,
  acc_head: 0.5,
  acc_face: 0.2,
  acc_neck: 0.35,
  acc_wrist: 0.35,
  hair_front: 0.8,
  eyes: 0.3,
  mouth: 0.3,
};
function outfit() {
  const o = { onepiece: pick(items.onepiece) };
  for (const [layer, chance] of Object.entries(CHANCE))
    if (items[layer] && random() < chance) o[layer] = pick(items[layer]);
  // The game's own rules (services/Dress.ts).
  if (o.onepiece.id.startsWith('dress_')) {
    delete o.tops;
    if (o.bottoms?.id.startsWith('skirt_tutu')) delete o.bottoms;
  }
  return Object.fromEntries(
    Object.entries(o).map(([l, a]) => [
      l,
      { item: a.id, ...(a.tintable && { tint: l === 'hair_front' ? 0x7a4a2a : pick(TINTS) }) },
    ]),
  );
}

const poses = Object.keys(POSES).slice(1);
const figures = Array.from({ length: COUNT }, outfit).flatMap((o, i) => [
  { n: i, pose: 'stand', o },
  { n: i, pose: poses[i % poses.length], o },
]);
const sheets = [];
for (let i = 0; i < figures.length; i += 4) sheets.push(figures.slice(i, i + 4));

let failed = 0;
const wrong = (what) => {
  failed++;
  console.log('FAIL', what);
};
const SHARED = ['eyes', 'brows', 'mouth', 'hair_front'];
const bodyOnly = (o) => ({
  ...(o.hair_front && { hair_front: o.hair_front }),
  // A hat turns some hairstyles into a flatter one.
  ...(o.acc_head?.item.startsWith('hat_') && { acc_head: o.acc_head }),
});

async function draw(page, sheet, dressed) {
  const people = sheet.map((f) => {
    const o = dressed ? f.o : bodyOnly(f.o);
    const shared = Object.fromEntries(Object.entries(o).filter(([l]) => SHARED.includes(l)));
    const look = Object.fromEntries(Object.entries(o).filter(([l]) => !SHARED.includes(l)));
    return {
      id: 't',
      name: 't',
      outfit: shared,
      looks: { vardag: look },
      bests: {},
      pose: POSES[f.pose],
    };
  });
  return page.evaluate(async (people) => {
    const x = window.__game.scene.getScene('Wardrobe');
    const View = x.view.constructor;
    for (const v of window.__people ?? []) v.destroy();
    x.cameras.main.setBackgroundColor(0x00d060);
    const drawn = [];
    const views = people.map(
      (g, i) => new View(x, 180 + 360 * (i % 2), 320 + 640 * (i >> 1), 470, g, 'vardag'),
    );
    window.__people = views;
<<<<<<< HEAD
    const want = (g) => Object.values({ ...g.outfit, ...g.looks.vardag }).map((w) => w.item);
    const t0 = performance.now();
    for (const [i, v] of views.entries()) {
      const need = want(people[i]).filter((id) => !id.startsWith('hair_'));
      while (performance.now() - t0 < 9000) {
        const have = v.layers.map((l) => l.key.split('@')[0]);
        if (v.layers.length && need.every((id) => have.includes(id))) break;
        await new Promise((r) => setTimeout(r, 30));
      }
      const have = v.layers.map((l) => l.key.split('@')[0]);
      drawn.push(need.filter((id) => !have.includes(id)));
=======
    const want = (g) => Object.keys({ ...g.outfit, ...g.looks.vardag });
    const t0 = performance.now();
    for (const [i, v] of views.entries()) {
      const need = want(people[i]).filter((l) => l !== 'hair_front');
      while (performance.now() - t0 < 9000) {
        const have = v.layers.map((l) => l.layer);
        if (v.layers.length && need.every((l) => have.includes(l))) break;
        await new Promise((r) => setTimeout(r, 30));
      }
      const have = v.layers.map((l) => l.layer);
      drawn.push(need.filter((l) => !have.includes(l)));
>>>>>>> origin/integrate/alea2
      if (people[i].pose) {
        await v.prepareRig();
        v.showRig(true);
        v.setPose(people[i].pose);
      }
    }
    await new Promise((r) => setTimeout(r, 60));
    const url = await new Promise((done) =>
      window.__game.renderer.snapshotArea(0, 0, 720, window.__game.renderer.height, (img) =>
        done(img.src),
      ),
    );
    return { missing: drawn, png: url };
  }, people);
}

const isBack = (d, k) => d[k] < 40 && d[k + 1] > 180 && d[k + 2] > 60 && d[k + 2] < 140;

await inParallel([0, 1, 2], 3, async (worker) => {
  const { page, context, problems } = await openGame(browser, url, { save: oldSave() });
  await toScene(page, 'Wardrobe', { gymnastId: 'g1' });
  await inScene(
    page,
    `x.children.list.forEach((o) => o.setVisible(false)); x.tweens.killAll?.(); x.before = undefined`,
  );
  for (let i = worker; i < sheets.length; i += 3) {
<<<<<<< HEAD
=======
    if (only.length && !only.includes(i)) continue;
>>>>>>> origin/integrate/alea2
    const sheet = sheets[i];
    try {
      const bare = await draw(page, sheet, false);
      const full = await draw(page, sheet, true);
      full.missing.forEach((m, k) => m.length && wrong(`outfit ${sheet[k].n} lacks ${m}`));
      const [a, b] = [bare, full].map((p) =>
        PNG.sync.read(Buffer.from(p.png.split(',')[1], 'base64')),
      );
      const gone = [0, 0, 0, 0];
      const { width, height, data } = b;
      const top = (height - 1280) / 2;
      for (let y = 0; y < height; y++)
        for (let xx = 0; xx < width; xx++) {
          const k = (y * width + xx) * 4;
          if (isBack(data, k) && !isBack(a.data, k))
            gone[Math.min(1, Math.max(0, Math.floor((y - top) / 640))) * 2 + (xx >= 360 ? 1 : 0)]++;
        }
      gone.forEach((n, k) => {
        const f = sheet[k];
<<<<<<< HEAD
        if (f && n > 150)
=======
        // A jacket's sleeve stands in for her arm, and is not as wide in the armpit.
        if (f && n > (f.o.outerwear ? 350 : 150))
>>>>>>> origin/integrate/alea2
          wrong(
            `outfit ${f.n} ${f.pose}: ${n} pixels of her are missing (${Object.values(f.o)
              .map((w) => w.item)
              .join(' ')}) sheet ${i}`,
          );
      });
      writeFileSync(
        `${OUT}${String(i).padStart(3, '0')}.png`,
        Buffer.from(full.png.split(',')[1], 'base64'),
      );
    } catch (e) {
      wrong(`script, sheet ${i}: ${e.message.split('\n')[0]}`);
    }
    // Let go of the clothes no longer shown, as the game does.
    await page.evaluate(() => {
      const x = window.__game.scene.getScene('Wardrobe');
      for (const v of window.__people) v.destroy();
      window.__people = [];
      for (const k of x.textures.getTextureKeys())
        if (/^[a-z]+_[a-z_]+(@|$)/.test(k) && k.includes('@')) x.textures.remove(k);
    });
  }
  for (const p of problems) wrong(p);
  await context.close();
});
writeFileSync(
  `${OUT}outfits.json`,
  JSON.stringify(
    sheets.map((s) =>
      s.map((f) => ({ n: f.n, pose: f.pose, wears: Object.values(f.o).map((w) => w.item) })),
    ),
    null,
    1,
  ),
);
await browser.close();
stop();
console.log(failed ? `${failed} FAILED` : `ALL OK, ${COUNT} outfits`);
process.exitCode = failed ? 1 : 0;
