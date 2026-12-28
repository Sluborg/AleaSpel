// Mitt rum furnished at random, then used: Framför and Bakom, real drags, Lägg undan. After each thing
// the room is opened again and must look the same: same places, same order, nothing big in the air, no
// button that does nothing. `npm run check:furnish -- [--rooms 12] [--seed 1] [--size big,small]`
import {
  arg,
  inParallel,
  inScene,
  launch,
  oldSave,
  openGame,
  SIZES,
  serve,
  toScene,
} from './lib.mjs';

const ROOMS = Number(arg('rooms', '12'));
const KINDS =
  'bed sofa table bookshelf trophy_shelf plush_toybox lamp plush_teddy plush_whale plush_cat plant cushion rug';

const { url, stop } = await serve();
const browser = await launch();
let failed = 0;

async function run(size) {
  // Random but the same every time, so a fault can be looked up again.
  let s = Number(arg('seed', '1')) * 7919 + size.length;
  const random = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
  const between = (a, b) => Math.round(a + random() * (b - a));
  const pick = (list) => list[Math.floor(random() * list.length)];

  const { page, problems } = await openGame(browser, url, {
    size,
    save: { ...oldSave(), furniture: [] },
  });
  await toScene(page, 'Home');
  await page.waitForTimeout(1500);
  await page.evaluate(() => (window.__game.renderer.render = () => {})); // only positions matter here
  const known = await inScene(page, 'return x.roomDefs().map((d) => d.id)', 'Home');
  const kinds = KINDS.split(' ').filter((k) => known.includes(k));

  const room = () =>
    inScene(
      page,
      `x.landAll(); // what falls has fallen
       x.sortByDepth();
       return x.items().filter((o) => o.getData('def')).sort((a, b) => a.depth - b.depth).map((o) => ({
         id: o.getData('id'), x: Math.round(x.unitX(o.x)), y: Math.round(x.unitY(o.y)),
         on: x.carrier(o)?.getData('id'), big: !!o.getData('stands'),
         // On the window sill it stands too.
         air: x.footOf(o) < x.floorRow - 2 && !o.getData('flat') && !x.carrier(o) &&
           (!!o.getData('stands') || Math.abs(x.footOf(o) - x.sills.row) > 2),
       }))`,
      'Home',
    );
  const reopen = async () => {
    await page.evaluate(() => window.__game.scene.getScene('Home').scene.restart());
    await page.waitForFunction(
      () => {
        const x = window.__game.scene.getScene('Home');
        if (!x.sys.isActive() || x.__seen === x.outline) return false;
        x.__seen = x.outline;
        return true;
      },
      null,
      { polling: 20 },
    );
  };
  let at = '';
  const wrong = (what, ...more) => {
    failed++;
    console.log(`FAIL ${size} ${at}: ${what}`, ...more.map((m) => JSON.stringify(m)));
  };
  const same = async (before, what) => {
    await reopen();
    const now = await room();
    const ok =
      now.length === before.length &&
      now.every((o, i) => {
        const b = before[i];
        return o.id === b.id && Math.abs(o.x - b.x) <= 1 && Math.abs(o.y - b.y) <= 1;
      });
    if (!ok) wrong(`the room is another one when it opens again after ${what}`, before, now);
    if (now.some((o) => o.big && o.air)) wrong(`a big piece is in the air after ${what}`, now);
    return now;
  };
  const order = (list) => list.map((o) => o.id).join();
  const find = (id) => `x.items().find((o) => o.getData('id') === '${id}')`;

  let done = 0;
  for (let n = 0; n < ROOMS; n++) {
    at = `room ${n}`;
    const furniture = kinds
      .filter(() => random() < 0.75)
      .map((def, i) => ({
        uid: 'f' + i,
        def,
        x: between(200, 620),
        y: between(300, 1200),
        ...(random() < 0.2 && { z: between(10700, 11500) }),
      }));
    if (!furniture.length) continue;
    await page.evaluate((f) => window.__save.update((d) => (d.furniture = f)), furniture);
    await reopen();
    let now = await same(await room(), 'opening');

    for (let k = 0; k < 3; k++) {
      const o = pick(now);
      const dir = random() < 0.5 ? 1 : -1;
      const word = dir > 0 ? 'Framför' : 'Bakom';
      const said = await inScene(
        page,
        `const n = x.children.list.length; x.layer(${find(o.id)}, ${dir}); return x.children.list.length > n`,
        'Home',
      );
      const after = await room();
      if (said === (order(now) !== order(after)))
        wrong(`${word} on ${o.id} ${said ? 'says it is last but moved it' : 'does nothing'}`, now);
      now = await same(after, `${word} on ${o.id}`);
      done++;
    }

    // Something that carries things, moved with a finger.
    const carriers = now.filter((o) => now.some((p) => p.on === o.id));
    const { width, height } = SIZES[size];
    const scale = width / 720;
    for (const o of carriers.slice(0, 2)) {
      const [px, py] = await inScene(
        page,
        `x.cameras.main.scrollX = 0; const r = x.drawnRect(${find(o.id)}); return [r.centerX, r.bottom - 12]`,
        'Home',
      );
      const from = [px * scale, py * scale + (height - 1280 * scale) / 2];
      const by = [between(-80, 80), between(-100, 100)];
      await page.mouse.move(...from);
      await page.mouse.down();
      for (let i = 1; i <= 4; i++) {
        await page.mouse.move(from[0] + (by[0] * i) / 4, from[1] + (by[1] * i) / 4);
        await page.waitForTimeout(25);
      }
      await page.waitForTimeout(40);
      await page.mouse.up();
      await page.waitForTimeout(80);
      const after = await room();
      const riders = (list) => list.filter((p) => p.on === o.id).map((p) => p.id);
      const stayed = riders(after).filter((id) => riders(now).includes(id));
      if (
        stayed.join() !==
        riders(now)
          .filter((id) => stayed.includes(id))
          .join()
      )
        wrong(`the things on ${o.id} change order when it is moved`, now, after);
      now = await same(after, `moving ${o.id}`);
      done++;
    }

    const away = pick(now.filter((o) => now.some((p) => p.on === o.id)));
    if (away) {
      const riders = now.filter((o) => o.on === away.id).map((o) => o.id);
      await inScene(page, `x.store(${find(away.id)})`, 'Home');
      await reopen();
      now = await same(await room(), `putting ${away.id} away`);
      if (now.some((o) => o.air && riders.includes(o.id)))
        wrong(`what lay on ${away.id} stays in the air`, now);
      done++;
    }
  }
  for (const p of problems) wrong(p);
  console.log(`ok   ${size}: ${ROOMS} rooms, ${done} things done`);
}

await inParallel(arg('size', 'big,small').split(','), 2, run);
await browser.close();
stop();
console.log(failed ? `${failed} FAILED` : 'ALL OK');
process.exitCode = failed ? 1 : 0;
