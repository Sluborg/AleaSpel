// Proof for the rooms: every piece of furniture and every apparatus, taken out in its own room on both
// phone sizes. It stands on the floor inside the screen, a real tap picks it, a real drag moves it and
// the new place is saved. `npm run check:rooms`. Pictures with her for scale: check-out/rooms/.
import { mkdirSync, rmSync } from 'node:fs';
import {
  arg,
  inParallel,
  inScene,
  launch,
  oldSave,
  openGame,
  ready,
  serve,
  toScene,
} from './lib.mjs';

const OUT = 'check-out/rooms/';
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
const { url, stop } = await serve();
const browser = await launch();
let failed = 0;
let checked = 0;
const wrong = (what) => {
  failed++;
  console.log('FAIL', what);
};
const PER_PICTURE = 3;
const GYMNAST_H = 258; // as drawn in Lagrummet; the walls of all rooms have the same scale

// Every thing of a room, from the game's own data (the scenes know it).
async function things(page, scene) {
  await toScene(page, scene);
  // The apparatus from Butiken too.
  await page.evaluate(() => {
    const bought = ['mat_pink', 'mat_lilac', 'minitramp', 'beam_low', 'vault_gold'];
    window.__save.update((d) => d.owned.push(...bought.map((id) => 'eq_' + id)));
  });
  return inScene(
    page,
    scene === 'Gym'
      ? `return x.placeables().map((p) => ({ id: p.id, flat: !!p.flat }))`
      : `return x.roomDefs().map((d) => ({ id: d.id, flat: !!d.flat, hangs: !!d.hangs }))`,
  );
}

async function check(size, scene, list, page) {
  const { width, height } = page.viewportSize();
  const scale = Math.min(width / 720, height / 1280);
  for (let i = 0; i < list.length; i += PER_PICTURE) {
    const group = list.slice(i, i + PER_PICTURE);
    await page.evaluate(
      ([scene, group]) => {
        const game = window.__game;
        const SaveService = window.__save;
        SaveService.update((d) => {
          if (scene === 'Gym') d.gym.equipment = {};
          else
            d.furniture = group.map((t) => ({
              uid: 'x' + t.id,
              def: t.id,
              x: 0,
              y: 0,
              stored: true,
            }));
          d.pets = [];
          d.owned = [...new Set([...d.owned, ...group.map((t) => t.id)])];
        });
        game.scene.getScenes(true)[0].scene.start(scene);
      },
      [scene, group],
    );
    await page.waitForTimeout(300);
    await ready(page, scene);
    await page.waitForTimeout(400);
    // Only the pieces of this picture: the rest of the gym would lie in the way.
    await inScene(
      page,
      `const ids = ${JSON.stringify(group.map((t) => t.id))};
       for (const o of x.items()) {
         const id = o.getData('id');
         if (id.startsWith('eq_') && !ids.includes(id)) o.setVisible(false).disableInteractive();
         if (id === 'pet:gymnast') o.disableInteractive(); // only there for scale
       }`,
    );
    for (const [n, thing] of group.entries()) {
      const name = `${scene} ${thing.id} (${size})`;
      checked++;
      const key = scene === 'Gym' ? thing.id : 'furn:x' + thing.id;
      // Out of Lådan like she does it, then side by side for the picture.
      const at = await inScene(
        page,
        `const find = () => x.items().find((o) => o.getData('id') === '${key}');
         if (!find()) x.unstore('x${thing.id}', x.roomDefs().find((d) => d.id === '${thing.id}'));
         const o = find();
         x.tweens.killTweensOf(o);
         o.setScale(x.lens.scale);
         x.deselect();
         const foot = o.y + o.getData('foot') * x.lens.scale;
         return { foot, floor: x.drawnY(x.floorRow), width: x.drawnRect(o).width, height: x.drawnRect(o).height };`,
      );
      if (thing.hangs ? at.foot > at.floor : at.foot < at.floor - 2)
        wrong(
          `${name} ${thing.hangs ? 'does not hang on the wall' : 'does not stand on the floor'}: ${Math.round(at.foot)} above ${Math.round(at.floor)}`,
        );
      if (at.width > 700 || at.height > 800) wrong(`${name} is bigger than the screen`);
      if (Math.max(at.width, at.height) < 40) wrong(`${name} is too small to see`);
      const put = await inScene(
        page,
        `const o = x.items().find((o) => o.getData('id') === '${key}');
         x.cameras.main.setScroll(0, x.cameras.main.scrollY);
         const foot = o.getData('foot');
         x.clampInto(o, x.unitX(${[130, 360, 590][n]}), x.unitY(${thing.hangs ? 440 : [900, 1010, 1120][n]}) - foot);
         x.sortByDepth();
         const r = x.drawnRect(o);
         return { x: r.centerX, y: r.centerY - x.cameras.main.scrollY, ox: o.x, oy: o.y };`,
      );
      const screen = (px, py) => [px * scale + (width - 720 * scale) / 2, py * scale];
      if (thing.flat || scene !== 'Gym') {
        await page.mouse.move(...screen(put.x, put.y));
        await page.mouse.down();
        await page.waitForTimeout(60);
        await page.mouse.up();
        await page.waitForTimeout(150);
        const picked = await inScene(
          page,
          `const id = x.selected?.getData('id'); x.deselect(); return id`,
        );
        if (scene !== 'Gym' && picked !== key) wrong(`${name} is not picked by a tap (${picked})`);
      }
      await page.mouse.move(...screen(put.x, put.y));
      await page.mouse.down();
      for (let k = 1; k <= 5; k++) {
        await page.mouse.move(...screen(put.x + 8 * k, put.y - 8 * k));
        await page.waitForTimeout(16);
      }
      await page.mouse.up();
      await page.waitForTimeout(80);
      const moved = await inScene(
        page,
        `const o = x.items().find((o) => o.getData('id') === '${key}');
         const save = JSON.parse(localStorage['aleaspel.save']);
         const s = ${scene === 'Gym' ? `save.gym.equipment['${thing.id}']` : `save.furniture.find((f) => 'furn:' + f.uid === '${key}')`};
         return { dx: o.x - ${put.ox}, dy: o.y - ${put.oy}, saved: !!s && Math.abs(x.drawnX(s.x) - o.x) < 2 };`,
      );
      if (Math.hypot(moved.dx, moved.dy) < 10) wrong(`${name} does not follow the finger`);
      if (!moved.saved) wrong(`${name}: its new place is not saved`);
    }
    // Her beside them, as big as she stands in Lagrummet.
    if (scene !== 'Clubhouse') {
      await inScene(
        page,
        `const g = window.__save.get().gymnasts[0];
         new window.__GymnastView(x, x.cameras.main.scrollX + 640, 760, HEIGHT, g, 'vardag').setDepth(9e6);`.replace(
          'HEIGHT',
          String(GYMNAST_H),
        ),
      );
      await page.waitForTimeout(500);
    }
    await page.screenshot({
      path: `${OUT}${size}-${scene}-${String(i / PER_PICTURE).padStart(2, '0')}.png`,
    });
  }
}

const jobs = [];
for (const size of arg('size', 'big,small').split(','))
  for (const scene of ['Home', 'Clubhouse', 'Gym']) jobs.push([size, scene]);
await inParallel(jobs, 4, async ([size, scene]) => {
  const { page, context, problems } = await openGame(browser, url, { size, save: oldSave() });
  try {
    await check(size, scene, await things(page, scene), page);
  } catch (e) {
    wrong(`script ${size} ${scene}: ${e.message.split('\n')[0]}`);
  }
  for (const p of problems) wrong(`${size} ${scene}: ${p}`);
  await context.close();
});
await browser.close();
stop();
console.log(failed ? `${failed} FAILED of ${checked}` : `ALL OK, ${checked} things`);
process.exitCode = failed ? 1 : 0;
