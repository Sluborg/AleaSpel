// Takes a picture of every screen and state of the game, and fails on page errors, files that do not
// load and missing pictures. `npm run check:screens -- [--size small] [--save new] [--only regex]`.
// Pictures end up in check-out/screens-<size>-<save>/.
import { mkdirSync, rmSync } from 'node:fs';
import { arg, inParallel, inScene, launch, oldSave, openGame, serve, toScene } from './lib.mjs';

const size = arg('size', 'big');
const kind = arg('save', 'old');
const out = arg('out', `check-out/screens-${size}-${kind}`);
const only = new RegExp(arg('only', '.'));

// A game's intro and result cards lie at this depth.
const NO_CARD = 'x.children.list.filter((o) => o.depth === 60000).forEach((o) => o.destroy());';
// Tap the intro card away, so the game itself is in the picture.
const START = 'TAP';

// name, scene, scene data, script to run there (x = the scene)
const STATES = [
  ['home', 'Home'],
  ['home-select', 'Home', null, `x.select(x.items().find(o=>o.getData('def')==='bed'))`],
  ['home-box', 'Home', null, `x.openStore()`],
  ['garden', 'Garden'],
  ['garden-build', 'Garden', null, `x.openBuilder()`],
  ['club', 'Clubhouse'],
  ['club-shelf', 'Clubhouse', null, `x.furnitureAction({ action: 'trophies' }).run()`],
  [
    'club-select',
    'Clubhouse',
    null,
    `x.select(x.items().find(o=>(o.getData('id')||'').startsWith('furn:')))`,
  ],
  ['gym', 'Gym'],
  ['pets', 'Pets'],
  ['pets-food', 'Pets', null, `x.openFoods()`],
  ['pets-games', 'Pets', null, `x.openGames()`],
  ['pets-about', 'Pets', null, `x.openAbout()`],
  ['pets-adopt', 'Pets', null, `x.openAdopt()`],
  ['pets-brush', 'Pets', null, `x.startBrush()`],
  ['team', 'AvatarEditor'],
  [
    'team-full',
    'AvatarEditor',
    null,
    `const d=__save.get(),hair=['bun_top','buns_space','curly','pigtails','bob'];
     while(d.gymnasts.length<8){const n=d.gymnasts.length;
       d.gymnasts.push({...structuredClone(d.gymnasts[0]),id:'x'+n,name:'Wilhelmina-Agnes',
         outfit:{hair_front:{item:'hair_'+hair[n-3],tint:0xe8b874},eyes:{item:'eyes_green'}},looks:{}})}
     d.activeGymnastId='x7';x.build()`,
  ],
  ['ward', 'Wardrobe', { gymnastId: 'g1' }],
  [
    'ward-tops',
    'Wardrobe',
    { gymnastId: 'g1' },
    `x.tab='Tröjor';x.renderPanel();x.wear(x.items.find(i=>i.id==='tshirt_basic'))`,
  ],
  [
    'ward-before',
    'Wardrobe',
    { gymnastId: 'g2' },
    `x.tab='Byxor';x.renderPanel();x.wear(x.items.find(i=>i.id==='skirt_tutu'));setTimeout(()=>x.compare(true),400)`,
  ],
  [
    'ward-colour',
    'Wardrobe',
    { gymnastId: 'g3' },
    `x.tab='Dräkter';x.palette=true;x.renderPanel()`,
  ],
  ['face', 'Wardrobe', { gymnastId: 'g2', mode: 'face' }],
  [
    'face-hair',
    'Wardrobe',
    { gymnastId: 'g1', mode: 'face' },
    `x.tab='Frisyr';x.renderPanel();x.wear(x.items.find(i=>i.id==='hair_curly'))`,
  ],
  [
    'face-before',
    'Wardrobe',
    { gymnastId: 'g2', mode: 'face' },
    `x.wear(x.items.find(i=>i.id==='eyes_violet'));setTimeout(()=>x.compare(true),400)`,
  ],
  [
    'ward-shop',
    'Wardrobe',
    { gymnastId: 'g2', occasion: 'fest' },
    `x.tab='Skor';x.renderPanel();x.toShop()`,
  ],
  ['makeup', 'Makeup', { gymnastId: 'g1' }],
  [
    'makeup-spot',
    'Makeup',
    { gymnastId: 'g1' },
    `x.setColour(0xff8a3d);setTimeout(()=>{x.tweens.killTweensOf(x.zoneMark);x.zoneMark.setAlpha(1)},300)`,
  ],
  [
    'gym-game',
    'Gym',
    null,
    `x.openGame({id:'eq_trampoline',name:'Studsmatta',minigame:'trampoline'})`,
  ],
  ['gym-beam', 'Gym', null, `x.openGame({id:'eq_beam',name:'Bom',minigame:'beam'})`],
  ['gym-warmup', 'Gym', null, `x.openWarmups()`],
  ['club-far', 'Clubhouse', null, `x.cameras.main.scrollX=600`],
  ['gym-far', 'Gym', null, `x.cameras.main.scrollX=600`],
  ['home-far', 'Home', null, `x.cameras.main.scrollX=600`],
  ['day', 'TeamCompetition'],
  ['shop', 'Shop'],
  ['shop-clothes', 'Shop', null, `x.tab='clothes';x.build()`],
  [
    'shop-item',
    'Shop',
    null,
    `x.show({id:'plush_bunny',kind:'furniture',name:'Gosekanin',price:5,icon:'x'},false)`,
  ],
  [
    'shop-dress',
    'Shop',
    null,
    `x.show({id:'top_jul',kind:'clothes',name:'Jultröja',price:6,icon:'x'},false)`,
  ],
  [
    'shop-poor',
    'Shop',
    null,
    `x.show({id:'shoes_boots',kind:'clothes',name:'Glitterboots',price:100,icon:'x'},false)`,
  ],
  ['name', 'AvatarEditor', null, `x.addGymnast()`],
  ['intro', 'Trampoline', { gymnastId: 'g1' }],
  [
    'club-pet',
    'Clubhouse',
    null,
    `const o=x.items().find(o=>o.getData('id')==='pet:p2');x.select(o);x.react(o)`,
  ],
  ['pets-color', 'Pets', null, `x.editLook('dog',x.pets()[1])`],
  ['pets-ball', 'Pets', null, `x.startGame({id:'ball',kind:'ball',name:'Boll',icon:'x'})`],
  [
    'prac-end',
    'Beam',
    { gymnastId: 'g1', practice: true, returnTo: 'Gym' },
    NO_CARD + `x.total=0;x.maxTotal=12;x.finish()`,
  ],
  [
    'team-end',
    'Bars',
    { gymnastId: 'g2', team: true, returnTo: 'TeamCompetition' },
    NO_CARD + `x.total=6;x.maxTotal=12;x.finish()`,
  ],
  [
    'day-end',
    'TeamCompetition',
    null,
    `localStorage['aleaspel.teamday']=JSON.stringify({finished:false,results:['g1','g2','g3'].map((gymnastId)=>({gymnastId,gameId:'trampoline',stars:9,max:12}))});x.scene.restart()`,
  ],
  ['party', 'Clubhouse', null, `x.toggleParty()`],
  ['shop-gym', 'Shop', null, `x.tab='gym';x.build()`],
  ['quick-intro', 'OrderGame', { gymnastId: 'g1' }],
  [
    'shop-buy',
    'Shop',
    null,
    `x.buy({id:'plush_bunny',kind:'furniture',name:'Gosekanin',price:5,icon:'x'})`,
  ],
  ['gift', 'Gift'],
  ['tramp-end', 'Trampoline', { gymnastId: 'g1' }, NO_CARD + `x.total=9;x.maxTotal=12;x.finish()`],
  ['quick-end', 'OrderGame', { gymnastId: 'g1' }, NO_CARD + `x.total=9;x.finish()`],
  ['sky', 'Sky'],
  ['beam-play', 'Beam', { gymnastId: 'g1' }, START],
  ['bars-play', 'Bars', { gymnastId: 'g2' }, START],
  ['vault-play', 'Vault', { gymnastId: 'g3' }, START],
  ['tramp-play', 'Trampoline', { gymnastId: 'g1' }, START],
  ['floor-play', 'Floor', { gymnastId: 'g2' }, START],
  ['order-play', 'OrderGame', { gymnastId: 'g1' }, START],
  ['timing-play', 'TimingGame', { gymnastId: 'g1' }, START],
  ['colour-play', 'ColorMemory', { gymnastId: 'g1' }, START],
  ['sky-play', 'Sky', null, START],
  ['movelab', 'MoveLab'],
  ['menu', 'MainMenu'],
];

if (only.source === '.') rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
const PET = /^(club-pet|pets-(food|games))$/; // a new player has no pet yet
const jobs = STATES.filter(([name]) => only.test(name) && !(kind === 'new' && PET.test(name)));
const count = jobs.length;
const { url, stop } = await serve();
const browser = await launch();
let failed = 0;
// One page per worker, used for state after state: starting the game anew every time takes three
// times as long. A state that broke gets the next one a fresh page.
const WORKERS = 4;
await inParallel(Array(WORKERS).fill(0), WORKERS, async () => {
  let game;
  while (jobs.length) {
    const [name, scene, data, script] = jobs.shift();
    // A new player has no saved gymnasts with known ids: the scenes pick the first one.
    game ??= await openGame(browser, url, { size, save: kind === 'new' ? null : oldSave() });
    const { page, problems } = game;
    problems.length = 0;
    try {
      await inScene(page, 'x.game.registry.remove("teamDay")');
      await toScene(
        page,
        scene,
        (data && kind === 'new' ? { ...data, gymnastId: undefined } : data) || {},
      );
      await page.waitForTimeout(800);
      if (script === START) {
        const { width } = page.viewportSize();
        const [px, py] = await inScene(
          page,
          `let r; const walk = (o) => { for (const c of o.list || []) { if (c.text === 'Kör!') {
             const m = c.getWorldTransformMatrix(); r = [m.tx, m.ty - x.cameras.main.scrollY]; } walk(c); } };
           walk(x.children); return r;`,
          scene,
        );
        await page.mouse.click((px * width) / 720, (py * width) / 720);
        // A slow machine takes its time over the first round.
        for (let i = 0; i < 30; i++) {
          await page.waitForTimeout(500);
          if (await inScene(page, 'return x.round ?? x.roundNo ?? 1', scene)) break;
        }
        await page.waitForTimeout(700);
      } else if (script) await inScene(page, script, scene);
      // The helping finger comes and goes: not in the pictures.
      await inScene(
        page,
        `x.children.list.filter((o) => o.texture?.key === 'icon_hand').forEach((o) => o.setVisible(false))`,
      );
      await page.waitForTimeout(script ? 900 : 300);
      const missing = await inScene(
        page,
        `let n = 0; const walk = (o) => { if (o.texture?.key === '__MISSING') n++; o.list?.forEach(walk); };
         x.children.list.forEach(walk); return n;`,
      );
      if (missing) problems.push(`${missing} missing pictures`);
      await page.screenshot({ path: `${out}/${name}.png` });
    } catch (e) {
      problems.push('script: ' + e.message.split('\n')[0]);
    }
    if (problems.length) failed++;
    for (const p of problems) console.log(`FAIL ${name}: ${p}`);
    if (problems.length) {
      await game.context.close();
      game = undefined;
    }
  }
});
await browser.close();
stop();
console.log(failed ? `${failed} of ${count} FAILED` : `ALL OK, ${count} screens in ${out}`);
process.exitCode = failed ? 1 : 0;
