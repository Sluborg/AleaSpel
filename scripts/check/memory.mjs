// Goes through every scene with an old save and measures the pictures held in memory: a phone throws
// out a game that takes too much. Also checks that the save survives.
// `npm run check:memory -- [--url https://sluborg.github.io/AleaSpel/]` (the live site after a release).
import { mkdirSync } from 'node:fs';
import { arg, inScene, launch, memory, oldSave, openGame, serve, toScene } from './lib.mjs';

const LIMIT = Number(arg('limit', 200)); // MB
const out = arg('out', 'check-out/memory');
mkdirSync(out, { recursive: true });
// Goes to a scene; what a tap needs to know.
async function tapping(scene, data) {
  await toScene(page, scene, data);
  await page.waitForTimeout(1200);
  return { k: 412 / 720, oy: await inScene(page, 'return -x.cameras.main.scrollY') };
}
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
// A full team in different clothes, as after a month of play.
const wear = (o) =>
  Object.fromEntries(Object.entries(o).map(([layer, item]) => [layer, { item, tint: 0xffa0d0 }]));
const CLOTHES = [
  {
    onepiece: 'dress_party',
    socks: 'socks_ankle',
    shoes: 'shoes_sandals',
    acc_head: 'headband_cat',
  },
  {
    onepiece: 'dress_basic',
    shoes: 'shoes_ballet',
    acc_head: 'headband_bunny',
    acc_bag: 'bag_heart',
  },
  { onepiece: 'dress_lucia', shoes: 'shoes_strap', acc_wrist: 'wristbands' },
  { tops: 'top_crop', bottoms: 'shorts_gym', outerwear: 'jacket_track', shoes: 'shoes_gym' },
  { tops: 'top_jul', bottoms: 'pants_denim', shoes: 'slippers_gym', acc_neck: 'medal_gold' },
];
while (save.gymnasts.length < 8)
  save.gymnasts.push({ ...structuredClone(save.gymnasts[0]), id: `g${save.gymnasts.length + 1}` });
save.gymnasts.slice(1).forEach((g, i) => (g.looks = { vardag: wear(CLOTHES[i % 5]) }));
// And one pet of every kind, in a pattern and a blanket.
const KINDS = ['cat', 'dog', 'rabbit', 'guinea', 'hamster', 'pony'];
save.pets = KINDS.map((species, i) => ({
  ...structuredClone(save.pets[0]),
  id: `p${i + 1}`,
  species,
  pattern: 'spots',
  accessory: 'blanket',
}));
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
// Lag, one girl after the other; Garderob, one thing of every kind after the other.
const measure = async (what) => {
  await page.waitForTimeout(900);
  const mb = await memory(page);
  if (mb > LIMIT) problems.push(`${what} holds ${mb} MB, the limit is ${LIMIT}`);
  console.log(what.padEnd(16), mb, 'MB');
};
// Every pet's Stil, one after the other, and then home to all of them.
await tapping('Pets');
for (const species of KINDS) {
  await inScene(
    page,
    `x.editLook('${species}', window.__save.get().pets.find((p) => p.species === '${species}'))`,
  );
  await measure(`Stil, ${species}`);
  await page.evaluate(() => window.dispatchEvent(new PopStateEvent('popstate')));
}
await tapping('Clubhouse');
await inScene(page, 'x.toggleParty()');
await page.waitForTimeout(1500);
await measure('Fest, all pets');
const { k, oy } = await tapping('AvatarEditor');
for (let i = 1; i < 6; i++) {
  const [x, y] = await inScene(
    page,
    `const m=x.side.content.list[${i}].getWorldTransformMatrix();return [m.tx,m.ty]`,
  );
  await page.mouse.click(x * k, (y + oy) * k, { delay: 60 });
  await page.waitForTimeout(700);
}
await measure('Lag, all girls');
await tapping('Wardrobe', { gymnastId: 'g2' });
const worn = await inScene(
  page,
  `const all=x.cache.json.get('asset-manifest').assets.filter(a=>/^wardrobe.(tops|bottoms|onepiece|outerwear|shoes)/.test(a.file)&&!/_front$/.test(a.id)).slice(0,24);
   return (async()=>{for(const a of all){x.wear(a);await new Promise(r=>setTimeout(r,250))}return all.length})()`,
);
await measure(`${worn} clothes on`);
await browser.close();
stop();
console.log(`save version ${now.version}`);
console.log(problems.length ? problems.join('\n') : 'ALL OK');
process.exitCode = problems.length ? 1 : 0;
