// The game as an installed app: it starts without network after one visit, and a new release never
// takes her out of what she does. Needs a build in dist/.   npm run check:app
import {
  cpSync,
  createReadStream,
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  appendFileSync,
} from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { arg, inScene, launch, oldSave, toScene } from './lib.mjs';

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json' };
const dir = mkdtempSync(join(tmpdir(), 'alea-app-'));
cpSync(arg('dist', 'dist'), dir, { recursive: true });
// Like GitHub Pages, but the browser forgets after 3 seconds instead of 10 minutes.
let slow = false; // half a second for each picture
const server = createServer(async (req, res) => {
  const path = new URL(req.url, 'http://x').pathname;
  const file = join(dir, path.endsWith('/') ? path + 'index.html' : path);
  if (!existsSync(file)) return res.writeHead(404).end();
  const type = TYPES[extname(file)];
  if (slow && /webp|png/.test(file)) await new Promise((go) => setTimeout(go, 500));
  res.writeHead(200, {
    'Cache-Control': `max-age=${slow ? 30 : 3}`,
    ...(type && { 'Content-Type': type }),
  });
  createReadStream(file).pipe(res);
});
await new Promise((go) => server.listen(0, go));
const url = `http://localhost:${server.address().port}/`;

let bad = 0;
const ok = (what, good, seen = '') => {
  console.log(good ? 'ok  ' : 'FAIL', what, good ? '' : JSON.stringify(seen));
  if (!good) bad++;
};
const browser = await launch();
const context = await browser.newContext({ viewport: { width: 412, height: 915 } });
await context.addInitScript((save) => {
  localStorage['aleaspel.save'] ??= save;
}, JSON.stringify(oldSave()));
const open = async () => {
  const page = await context.newPage();
  await page.goto(url + '?debug', { timeout: 20000 }).catch(() => {});
  const up = await page
    .waitForFunction(() => window.__game?.scene?.isActive('MainMenu'), null, { timeout: 30000 })
    .catch(() => null);
  return up && page;
};
const kept = (page) =>
  page.evaluate(async () => {
    const n = {};
    for (const k of await caches.keys()) n[k] = (await (await caches.open(k)).keys()).length;
    return n;
  });

const { assets } = JSON.parse(readFileSync('public/assets/manifest.json', 'utf-8'));
// Every row, and the small picture of every garment.
const all = assets.length + assets.filter((a) => a.file.startsWith('wardrobe/')).length;

const menuGaps = (page) =>
  inScene(
    page,
    `let n = 0; const walk = (o) => { if (o.texture?.key === '__MISSING') n++; o.list?.forEach(walk); };
    walk(x.children); return n + (x.textures.exists('menu_meadow') ? 0 : 100);`,
  );
// A first visit where the menu's pictures did not come: they come when there is internet again.
{
  const poor = await browser.newContext({
    viewport: { width: 412, height: 915 },
    serviceWorkers: 'block',
  });
  await poor.addInitScript((save) => {
    localStorage['aleaspel.save'] ??= save;
  }, JSON.stringify(oldSave()));
  let cut = true;
  await poor.route(/\.(webp|png)/, (r) => (cut ? r.abort() : r.continue()));
  for (const how of ['by itself', 'after a visit to Hus']) {
    cut = true;
    const page = await poor.newPage();
    await page.goto(url + '?debug');
    await page.waitForFunction(() => window.__game?.scene?.isActive('MainMenu'));
    await page.waitForTimeout(1000);
    const before = await menuGaps(page);
    cut = false;
    if (how === 'by itself') await page.evaluate(() => window.dispatchEvent(new Event('online')));
    else {
      await toScene(page, 'Home');
      await toScene(page, 'MainMenu');
    }
    await page.waitForTimeout(4000);
    const after = await menuGaps(page);
    ok(`the menu gets its pictures back ${how}`, before > 0 && after === 0, [before, after]);
    await page.close();
  }
  await poor.close();
}
// Offline soon after the first visit on a slow net: at least the menu is there next time.
{
  slow = true;
  const far = await browser.newContext({ viewport: { width: 412, height: 915 } });
  await far.addInitScript((save) => {
    localStorage['aleaspel.save'] ??= save;
  }, JSON.stringify(oldSave()));
  const page = await far.newPage();
  await page.goto(url + '?debug');
  await page.waitForFunction(() => window.__game?.scene?.isActive('MainMenu'), null, {
    timeout: 60000,
  });
  await page.waitForTimeout(12000);
  await far.setOffline(true);
  // The browser itself remembers for a while: not the pictures from this visit any more.
  await page.waitForTimeout(32000);
  await page.reload();
  await page.waitForFunction(() => window.__game?.scene?.isActive('MainMenu'), null, {
    timeout: 60000,
  });
  await page.waitForTimeout(1000);
  const gaps = await menuGaps(page);
  ok('offline soon after a slow first visit: the menu has its pictures', gaps === 0, gaps);
  await far.close();
  slow = false;
}

let page = await open();
let n = {};
for (let i = 0; i < 25; i++) {
  await page.waitForTimeout(2000);
  n = await kept(page);
  if (n['alea-art-v2'] >= all) break;
}
console.log('     kept on the phone:', JSON.stringify(n));
ok('all pictures are kept after one visit', n['alea-art-v2'] >= all, [n, all]);
await page.close();

await new Promise((go) => setTimeout(go, 4000));
await context.setOffline(true);
page = await open();
ok('it starts without network', !!page);
if (page) {
  const missing = `let n = 0; const walk = (o) => { if (o.texture?.key === '__MISSING') n++; o.list?.forEach(walk); };
    walk(x.children); return n;`;
  for (const key of ['MainMenu', 'Home', 'Gym', 'Pets', 'Wardrobe', 'Shop', 'Vault']) {
    if (key !== 'MainMenu') await toScene(page, key, { gymnastId: 'g1' });
    await page.waitForTimeout(700);
    const gone = await inScene(page, missing);
    ok(`without network: ${key} has its pictures`, gone === 0, gone);
  }
  await page.close();
}
await context.setOffline(false);

page = await open();
await page.waitForTimeout(3000);
await toScene(page, 'AvatarEditor');
await page.evaluate(() => (window.__same = true));
appendFileSync(join(dir, 'sw.js'), '\n// a new release');
await page.waitForTimeout(4000);
await page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r.update()));
await page.waitForTimeout(6000);
ok('a new release waits while she is in Lag', await page.evaluate(() => !!window.__same));
await page.evaluate(() => window.__game.scene.getScene('AvatarEditor').scene.start('MainMenu'));
const fresh = await page
  .waitForFunction(() => !window.__same && window.__game?.scene?.isActive('MainMenu'), null, {
    timeout: 20000,
  })
  .catch(() => null);
ok('... and comes in the main menu', !!fresh);

// Two windows: what is saved in one is not lost in the other.
const other = await open();
const save = (p, js) => p.evaluate((code) => window.__save.update(new Function('s', code)), js);
const medals = () => other.evaluate(() => JSON.parse(localStorage['aleaspel.save']).medals);
const had = await medals();
await save(other, 's.medals += 7');
await page.waitForTimeout(300);
await save(page, 's.pets[0].needs.fun = 1');
ok('two windows: the old one does not write over the new', (await medals()) === had + 7);
await page.evaluate(() => (window.__same = true));
await page.mouse.click(200, 500);
const again = await page
  .waitForFunction(() => !window.__same && window.__save?.get().medals, null, { timeout: 20000 })
  .catch(() => null);
ok(
  'two windows: the old one starts over with the new save',
  (await again?.jsonValue()) === had + 7,
);

await browser.close();
server.close();
rmSync(dir, { recursive: true });
console.log(bad ? `${bad} FAILED` : 'ALL OK');
process.exit(bad ? 1 : 0);
