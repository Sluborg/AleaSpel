// Goes through every scene with an old save and measures the pictures held in memory: a phone throws
// out a game that takes too much. Also checks that the save survives.
// `npm run check:memory -- [--url https://sluborg.github.io/AleaSpel/]` (the live site after a release).
import { mkdirSync } from 'node:fs';
import { arg, launch, memory, oldSave, openGame, serve, toScene } from './lib.mjs';

const LIMIT = Number(arg('limit', 200)); // MB
const out = arg('out', 'check-out/memory');
mkdirSync(out, { recursive: true });
const SCENES = [
  ['Wardrobe', { gymnastId: 'g1' }],
  ['Shop'],
  ['Home'],
  ['Clubhouse'],
  ['Gym'],
  ['Trampoline', { gymnastId: 'g1' }],
  ['TeamCompetition'],
  ['Pets'],
  ['Gift'],
  ['Makeup', { gymnastId: 'g1' }],
  ['Sky'],
  ['AvatarEditor'],
  ['MainMenu'],
];
const save = oldSave();
save.gymnasts[0].looks = {
  vardag: { onepiece: { item: 'leotard_basic', tint: 0xff56aa } },
  chill: { tops: { item: 'tshirt_basic', tint: 0x5aa9ff } },
  tavling: { onepiece: { item: 'leotard_longsleeve', tint: 0x123456 } },
};

const { url, stop } = await serve();
const browser = await launch();
const { page, problems } = await openGame(browser, url, { save });
for (const [scene, data] of SCENES) {
  await toScene(page, scene, data);
  await page.waitForTimeout(1200);
  const mb = await memory(page);
  if (mb > LIMIT) problems.push(`${scene} holds ${mb} MB, the limit is ${LIMIT}`);
  console.log(scene.padEnd(16), mb, 'MB');
  await page.screenshot({ path: `${out}/${scene}.png` });
}
const now = await page.evaluate(() => JSON.parse(localStorage['aleaspel.save']));
const kept = (what, a, b) => {
  if (JSON.stringify(a) !== JSON.stringify(b)) problems.push(`the save lost ${what}`);
};
kept('medals', now.medals, save.medals);
kept(
  'gymnasts',
  now.gymnasts.map((g) => g.name),
  save.gymnasts.map((g) => g.name),
);
kept('looks', now.gymnasts[0].looks, save.gymnasts[0].looks);
kept(
  'pets',
  now.pets.map((p) => p.name),
  save.pets.map((p) => p.name),
);
kept('furniture', now.furniture.length, save.furniture.length);
kept('bought things', now.owned, save.owned);
await browser.close();
stop();
console.log(`save version ${now.version}`);
console.log(problems.length ? problems.join('\n') : 'ALL OK');
process.exitCode = problems.length ? 1 : 0;
