// Plays the built game with real presses and drags and checks the rules in docs/design-system.md.
// `npm run check:touch -- [--only regex]`. One line per rule, FAIL when it is broken.
import { mkdirSync, readFileSync } from 'node:fs';
import {
  arg,
  inParallel,
  inScene,
  launch,
  memory,
  oldSave,
  openGame,
  ready,
  serve,
  toScene,
} from './lib.mjs';

const OUT = 'check-out/touch/';
mkdirSync(OUT, { recursive: true });
const only = new RegExp(arg('only', '.'));
let failed = 0;
const ok = (rule, passed, detail = '') => {
  if (!passed) failed++;
  console.log(passed ? 'ok  ' : 'FAIL', rule, detail);
};
const { url, stop } = await serve();
const browser = await launch();
const SCALE = 412 / 720; // screen pixels per design unit

// A page with helpers in design units: tap, drag, the scene, the save.
async function start(job, scene, data, change) {
  const save = oldSave();
  change?.(save);
  const { page: p, context, problems } = await openGame(browser, url, { save });
  // A check may open more than one game: all of them close, or they go on playing and slow the rest.
  const before = job.close;
  job.close = async () => {
    await before?.();
    ok(`no page errors ${scene}`, !problems.length, problems.join(' | '));
    await context.close();
  };
  await p.waitForTimeout(300);
  let oy = 0;
  p.settle = async (key) => {
    await ready(p, key).catch(() => {});
    await p.waitForTimeout(900);
    oy = await p.x('return -x.cameras.main.scrollY');
  };
  p.go = async (key, d) => {
    await toScene(p, key, d);
    await p.settle(key);
  };
  Object.defineProperty(p, 'oy', {
    get: () => oy,
    set: (v) => {
      oy = v;
    },
  });
  p.at = (x, y) => [x * SCALE, (y + oy) * SCALE];
  p.x = (js) => inScene(p, js);
  // Waits for a state, not for a time: a slow machine needs longer to fetch her clothes.
  p.until = (js) =>
    p.waitForFunction(
      (js) => new Function('x', `return ${js}`)(window.__game.scene.getScenes(true)[0]),
      js,
      { timeout: 60000 },
    );
  // A game that waits while another is played: all of them share one processor, and with three on at
  // once the next page may take a minute to load.
  p.rest = () => p.x('x.game.loop.sleep()');
  p.wake = () => p.x('x.game.loop.wake()');
  // The place she is in, once it has loaded.
  p.scene = () => p.x(`return x.game.scene.getScenes(true).map((s) => s.scene.key).join()`);
  p.save = () => p.evaluate(() => JSON.parse(localStorage['aleaspel.save']));
  p.panels = () =>
    p.x(`return x.children.list.filter((o) => o.depth === 60000 && o.type === 'Container').length`);
  p.tap = async (x, y, wait = 700) => {
    await p.mouse.move(...p.at(x, y));
    await p.mouse.down();
    await p.waitForTimeout(60);
    await p.mouse.up();
    await p.waitForTimeout(wait);
  };
  // Every text on the screen.
  p.said = () =>
    p.x(`const r=[];const walk=(o)=>{for(const c of o.list||[]){if(typeof c.text==='string')r.push(c.text);walk(c)}};
      walk(x.children);return r`);
  // The button with this word, wherever it is (the one on top when there are more).
  p.press = async (word, wait = 700) => {
    const at =
      await p.x(`let r;const walk=(o)=>{for(const c of o.list||[]){if(c.text===${JSON.stringify(word)}){
      const m=c.getWorldTransformMatrix();r=[m.tx,m.ty]}walk(c)}};walk(x.children);return r`);
    if (!at) throw new Error(`no button ${word}`);
    await p.tap(...at, wait);
  };
  // The ✕ of the pop-up on top.
  p.close = async (wait = 700) =>
    p.tap(
      ...(await p.x(`let r;const walk=(o)=>{for(const c of o.list||[]){if(c.name==='close'){
        const m=c.getWorldTransformMatrix();r=[m.tx,m.ty]}walk(c)}};walk(x.children);return r`)),
      wait,
    );
  p.begin = () => p.press('Kör!', 100); // on a start card
  // Taps from inside the game's own frame, for what is about timing: from out here a tap comes a few
  // frames late when the machine is slow. `js` gives [x, y] when it is time to tap.
  p.tapWhen = (js) =>
    p.x(`const c=x.game.canvas;const when=new Function('x',${JSON.stringify(js)});
      x.events.on('update',()=>{const at=when(x);if(!at)return;const r=c.getBoundingClientRect();
        const cam=x.cameras.main;const o={bubbles:true,button:0,buttons:1,
          clientX:r.left+(at[0]-cam.scrollX)*r.width/c.width,clientY:r.top+(at[1]-cam.scrollY)*r.height/c.height};
        c.dispatchEvent(new MouseEvent('mousemove',{...o,buttons:0}));
        c.dispatchEvent(new MouseEvent('mousedown',o));
        c.dispatchEvent(new MouseEvent('mouseup',{...o,buttons:0}))})`);
  // The same for a finger that holds: `js` gives [x, y] as long as it should be down there.
  p.holdWhen = (js) =>
    p.x(`const c=x.game.canvas;const where=new Function('x',${JSON.stringify(js)});let held;
      const send=(type,at,buttons)=>{const r=c.getBoundingClientRect();const cam=x.cameras.main;
        c.dispatchEvent(new MouseEvent(type,{bubbles:true,button:0,buttons,
          clientX:r.left+(at[0]-cam.scrollX)*r.width/c.width,clientY:r.top+(at[1]-cam.scrollY)*r.height/c.height}))};
      x.events.on('update',()=>{const at=where(x)||undefined;if(String(at)===String(held))return;
        if(held)send('mouseup',held,0);
        if(at){send('mousemove',at,0);send('mousedown',at,1)}held=at})`);
  p.drag = async (x, y, x2, y2, hold = 0) => {
    await p.mouse.move(...p.at(x, y));
    await p.mouse.down();
    for (let i = 1; i <= 12; i++) {
      await p.mouse.move(...p.at(x + ((x2 - x) * i) / 12, y + ((y2 - y) * i) / 12));
      await p.waitForTimeout(16);
    }
    if (hold) await p.waitForTimeout(hold);
    await p.mouse.up();
    await p.waitForTimeout(500);
  };
  if (scene === 'MainMenu') await p.settle(scene);
  else await p.go(scene, data);
  return p;
}

const TESTS = {
  // One round of every apparatus game, played the way the start card says.
  games: async (open) => {
    const p = await open('MainMenu');
    const play = async (key, step, when, hold) => {
      await p.go(key, { gymnastId: 'g1' });
      await p.begin();
      if (when) await p.tapWhen(when);
      if (hold) await p.holdWhen(hold);
      const until = Date.now() + 90000;
      while (Date.now() < until && (await p.x('return x.round')) < 2) await step();
      ok(`${key}: a round played right gives stars`, (await p.x('return x.total')) > 0);
    };
    const press = (x, y) => p.mouse.move(...p.at(x, y)).then(() => p.mouse.down());
    const watch = () => p.waitForTimeout(300);
    await play('Trampoline', watch, 'return x.landAt!==undefined&&x.landAt-x.clock<100&&[360,700]');
    await play(
      'Beam',
      watch,
      undefined,
      'if(x.walking&&Math.abs(x.lean)>4)return[x.lean>0?180:540,1175]',
    );
    let turn = 0;
    await play('Bars', async () => {
      const side = await p.x('return x.spinning?x.side:0');
      if (!side) return p.mouse.up();
      if (!turn) await press(360, 905);
      turn += 0.6 * side;
      const { x, y } = await p.x(`return x.spot(90+${(turn * 180) / Math.PI})`);
      await p.mouse.move(...p.at(x, y));
    });
    await p.mouse.up();
    await play(
      'Vault',
      watch,
      `if(x.mode==='run'&&(x.beat=(x.beat||0)+1)%2)return[x.next<0?180:540,1175];
       return x.mode==='board'&&x.boardIn<100&&[360,700]`,
    );
    await play('Floor', async () => {
      const shape = await p.x(`if(!x.accepting||x.evaluated)return null;
        x.move={...x.move,shape:'v'};return 1`);
      if (!shape) return;
      await press(210, 500);
      for (const [x, y] of [
        [245, 620],
        [285, 760],
        [320, 900],
        [360, 760],
        [400, 620],
        [430, 500],
      ])
        await p.mouse.move(...p.at(x, y));
      await p.mouse.up();
    });
  },
  shop: async (open) => {
    const p = await open('Shop');
    const m = (await p.save()).medals;
    await p.drag(134, 520, 134, 360);
    ok(
      'shop: scroll from a tile buys and opens nothing',
      (await p.save()).medals === m && !(await p.panels()),
    );
    ok('shop: list scrolled', await p.x('return x.list.offset>50'));
    const off = await p.x('return x.list.offset');
    await p.drag(134, 1000, 134, 500);
    await p.waitForTimeout(300);
    ok('shop: flick rolls on', (await p.x('return x.list.offset')) > off + 500 * 0.9);
    await p.x(`const t=x.list.content.list[0];x.list.offset=t.y+80`);
    await p.tap(134, 270);
    ok('shop: a tile under the tabs takes no tap', !(await p.panels()));
    await p.x('x.list.offset=300');
    const m0 = (await p.save()).medals;
    await p.tap(360, 700);
    ok('shop: tap opens the thing', (await p.panels()) === 1);
    await p.drag(360, 900, 360, 600);
    ok('shop: list behind stays still', await p.x('return Math.abs(x.list.offset-300)<1'));
    await p.tap(360, 1095);
    ok('shop: Köp spends medals', (await p.save()).medals < m0);
    ok('shop: list kept its place', await p.x('return Math.abs(x.list.offset-300)<1'));
    await p.tap(205, 1105, 1600);
    const s = await p.scene();
    ok('shop: Gå dit', s !== 'Shop', s);
    p.oy = await p.x('return -x.cameras.main.scrollY');
    // A new piece of furniture is shown in Lådan; back closes the box first, as everywhere.
    if (['Home', 'Clubhouse'].includes(s)) {
      for (let i = 0; i < 20 && !(await p.panels()); i++) await p.waitForTimeout(200);
      ok('shop: Gå dit shows it in Lådan', (await p.panels()) === 1);
      await p.tap(75, 75, 500);
      ok('shop: back closes the box', !(await p.panels()));
    }
    await p.tap(75, 75, 1500);
    ok('back returns to Butiken', (await p.scene()) === 'Shop', await p.scene());
    await p.tap(75, 75, 1200);
    ok('then to the menu', (await p.scene()) === 'MainMenu');
  },
  clubhouse: async (open) => {
    const p = await open('Clubhouse');
    await p.drag(490, 420, 330, 420);
    ok(
      'team room: a drag on the wall looks around',
      (await p.x('return x.cameras.main.scrollX')) > 100,
    );
    await p.drag(330, 420, 690, 420);
    ok('team room: and back', (await p.x('return x.cameras.main.scrollX')) < 5);
    await p.tap(226, 79, 1500);
    ok('house: the tab opens Mitt rum', (await p.scene()) === 'Home', await p.scene());
    await p.tap(410, 79, 1500);
    ok('house: the tab opens Lagrummet', (await p.scene()) === 'Clubhouse', await p.scene());
    const g = await p.x(
      `const o=x.items().find(o=>o.getData('id')==='gymnast:g1');return[o.x-x.cameras.main.scrollX,o.y]`,
    );
    await p.tap(...g);
    ok(
      'team room: tap on her selects, no jump away',
      (await p.scene()) === 'Clubhouse' && (await p.x('return !!x.selected')),
    );
    await p.x(`x.registry.set('look','fest')`); // what she last chose in Lag
    await p.tap(292, 1360, 1500);
    ok('team room: Klä om opens Mitt lag', (await p.scene()) === 'AvatarEditor', await p.scene());
    ok('team room: ...on the look the room shows', (await p.x('return x.occasion')) === 'vardag');
    await p.tap(75, 75, 1500);
    ok('back returns to the team room', (await p.scene()) === 'Clubhouse');
    await p.tap(226, 79, 1500);
    await p.tap(75, 75, 1500);
    ok(
      'house: the arrow leads out of the house',
      (await p.scene()) !== 'Clubhouse',
      await p.scene(),
    );
  },
  fest: async (open) => {
    const p = await open('Clubhouse', 0, (s) => (s.team.trophies = []));
    await p.tap(616, 204, 500);
    ok('fest locked: message', await p.x(`return !!x.children.getByName('toast')`));
    await p.screenshot({ path: OUT + 'fest.png' });
  },
  dance: async (open) => {
    // A pet that hops on the sofa during Fest goes along when the sofa is moved.
    const p = await open('Clubhouse', 0, (s) => {
      if (!s.team.trophies.length) s.team.trophies.push({ place: 1, date: '2026-12-01' });
      s.furniture.push({ uid: 'cs', def: 'club_sofa', x: 360, y: 930 });
    });
    const got = await p.x(
      `const sofa=x.items().find(o=>o.getData('def')==='club_sofa');
       const pet=x.items().find(o=>o.getData('id')==='pet:p1');
       pet.setPosition(sofa.x,sofa.y-sofa.getData('rect').height*0.1);x.sortByDepth();
       return {on:x.isOn(pet,sofa),rel:[pet.x-sofa.x,pet.y-sofa.y],sofa:[sofa.x,sofa.y]}`,
    );
    ok('fest: the pet lies on the sofa', got.on);
    await p.tap(616, 204, 900);
    // The party looks at the team: back to the sofa.
    const at = await p.x(
      `const o=x.items().find(o=>o.getData('def')==='club_sofa');x.lookTo(o.x);return[o.x+90-x.cameras.main.scrollX,o.y+30]`,
    );
    await p.drag(at[0], at[1], at[0] + 60, at[1] + 40);
    await p.waitForTimeout(400);
    await p.screenshot({ path: OUT + 'dance.png' });
    await p.tap(616, 204, 500);
    const end = await p.x(
      `const sofa=x.items().find(o=>o.getData('def')==='club_sofa');
       const pet=x.items().find(o=>o.getData('id')==='pet:p1');
       return {on:x.isOn(pet,sofa),rel:[pet.x-sofa.x,pet.y-sofa.y],sofa:[sofa.x,sofa.y]}`,
    );
    ok(
      'fest: it goes along with the sofa',
      end.on &&
        end.sofa[0] > got.sofa[0] + 20 &&
        got.rel.every((v, i) => Math.abs(v - end.rel[i]) < 3),
      JSON.stringify([got, at, end]),
    );
  },
  onsofa: async (open) => {
    // Alone on the sofa it cannot go further back: the button says so and it stays on the seat.
    const p = await open('Home');
    const order = () =>
      p.x(
        `const d=(id)=>x.items().find(o=>o.getData('def')===id).depth;return d('plush_teddy')>d('sofa')`,
      );
    await p.x(`x.select(x.items().find(o=>o.getData('def')==='plush_teddy'))`);
    await p.tap(263, 1360, 400);
    ok('home: Bakom says when it is last', await p.x(`return !!x.children.getByName('toast')`));
    ok('home: the toy stays on the sofa', await order());
  },
  home: async (open) => {
    // On the floor in front of the sofa.
    const p = await open(
      'Home',
      0,
      (s) => (s.furniture.find((f) => f.def === 'plush_teddy').y = 1170),
    );
    const f = async () => (await p.save()).furniture.find((f) => f.def === 'plush_teddy');
    const pos = await p.x(
      `const o=x.items().find(o=>o.getData('def')==='plush_teddy');const r=o.getData('rect');return[o.x+(r.centerX-o.width/2)*0.64,o.y+(r.centerY-o.height/2)*0.64]`,
    );
    await p.tap(...pos);
    ok('home: tap selects', (await p.x('return x.selected?.getData("def")')) === 'plush_teddy');
    await p.screenshot({ path: OUT + 'edit.png' });
    await p.tap(263, 1360, 400);
    const z0 = (await f()).z;
    ok('home: Bakom goes one step back', z0 !== undefined, z0);
    await p.tap(98, 1360, 300);
    await p.tap(98, 1360, 300);
    const y1 = (await f()).y,
      z1 = (await f()).z;
    await p.drag(pos[0], pos[1], pos[0] + 60, pos[1] - 150);
    const g = await f();
    ok(
      'home: a chosen layer follows the drag',
      g.y < y1 - 100 && Math.abs(g.z - z1 - (g.y - y1)) < 2,
      `z ${z1}->${g.z} y ${y1}->${g.y}`,
    );
    for (let k = 0; k < 4; k++) await p.tap(98, 1360, 250);
    await p.tap(640, 1360, 400);
    ok('home: Klar lets go', !(await p.x('return !!x.selected')));
    const q = await p.x(
      `const o=x.items().find(o=>o.getData('def')==='plush_teddy');const r=o.getData('rect');return[o.x+(r.centerX-o.width/2)*0.64,o.y+(r.centerY-o.height/2)*0.64]`,
    );
    await p.drag(q[0], q[1], 620, 70, 200);
    ok('home: dropped on Lådan is put away', (await f()).stored === true);
    await p.tap(616, 79);
    ok('home: Lådan opens', (await p.panels()) === 1);
    await p.screenshot({ path: OUT + 'box.png' });
    await p.goBack().catch(() => {});
    await p.waitForTimeout(500);
    ok(
      'phone back closes the pop-up first',
      (await p.panels()) === 0 && (await p.scene()) === 'Home',
    );
    await p.tap(616, 79);
    await p.tap(360, 1240);
    ok('tap outside closes', (await p.panels()) === 0);
    await p.tap(616, 79);
    await p.close();
    ok('✕ closes', (await p.panels()) === 0);
    const at = (d) =>
      p.x(
        `const o=x.items().find(o=>o.getData('def')==='${d}');const r=x.drawnRect(o);return[r.centerX,r.centerY,r.bottom,o.y]`,
      );
    let l = await at('lamp');
    await p.drag(l[0], l[1], l[0] - 300, 1500);
    l = await at('lamp');
    ok('home: a piece stands right at the bottom of the screen', 1280 + p.oy - l[2] < 16, l[2]);
    await p.screenshot({ path: OUT + 'low.png' });
    const saved = (await p.save()).furniture.find((f) => f.def === 'lamp').y;
    await p.tap(l[0], l[1]);
    ok('home: its card is out of the way', (await p.x('return x.bar.list[0].y')) < 400);
    await p.screenshot({ path: OUT + 'lowcard.png' });
    await p.tap(640, 209, 400);
    ok('home: Klar on the upper card', !(await p.x('return !!x.selected')));
    await p.x('x.scene.restart()');
    await p.settle('Home');
    const l2 = await at('lamp');
    ok('home: it stands there next time too', Math.abs(l2[3] - l[3]) < 2, saved);
    await p.tap(75, 75, 1500);
    ok('house: arrow goes to the menu', (await p.scene()) === 'MainMenu');
  },
  team: async (open) => {
    const p = await open('AvatarEditor');
    await p.tap(621, 75);
    ok('name pop-up', (await p.panels()) === 1);
    const r = await p.evaluate(() => {
      const i = document.querySelector('input').getBoundingClientRect();
      return [i.left, i.right, innerWidth];
    });
    ok('name field centred', Math.abs((r[0] + r[1]) / 2 - r[2] / 2) < 4, r.map(Math.round));
    await p.close();
    ok('✕ adds nobody', (await p.save()).gymnasts.length === 3 && (await p.panels()) === 0);
    await p.tap(621, 75);
    await p.keyboard.press('Control+A');
    await p.keyboard.type('Doris');
    await p.tap(360, 730);
    ok(
      'Klar adds her',
      (await p.save()).gymnasts.at(-1).name === 'Doris',
      JSON.stringify([
        (await p.save()).gymnasts.map((g) => g.name),
        await p.panels(),
        await p.evaluate(() => document.querySelector('input')?.value),
      ]),
    );
    // Everyone's head down the left side; a tap chooses her.
    const heads = () => p.x('return x.side.content.list.length');
    ok('team: a head for everyone', (await heads()) === 4, await heads());
    const head = (i) => p.x(`const t=x.side.content.list[${i}];return[t.x,x.side.content.y+t.y]`);
    await p.tap(...(await head(1)));
    ok('team: a tap on a head chooses her', (await p.save()).activeGymnastId === 'g2');
    // Doris has braids and was just shown whole.
    const whole = await p.x(
      `return Object.keys(x.textures.list).filter((k) => /^hair_(?!ponytail|braids)/.test(k)).join()`,
    );
    ok('team: the others are small pictures only', !whole, whole);
    const look = () => p.x('return x.occasion');
    const before = await look();
    await p.drag(520, 600, 320, 600);
    ok(
      'team: a drag on her changes nothing',
      (await look()) === before && (await p.scene()) === 'AvatarEditor',
    );
    await p.tap(360, 1045 + (await p.x('return Math.max(0, -x.cameras.main.scrollY - 40)')));
    ok('team: a tap on Träning does', (await look()) === 'traning', await look());
    await p.tap(...(await head(2)));
    ok('team: the next girl is shown in it too', (await look()) === 'traning', await look());
    await p.tap(...(await head(1)));
    await p.tap(436, 600, 1500);
    ok('team: a tap on her opens Garderob', (await p.scene()) === 'Wardrobe', await p.scene());
    ok('team: ...on that look', (await p.x('return x.occasion+x.gymnast.id')) === 'traningg2');
    await p.go('Wardrobe', { gymnastId: 'g2' });
    await p.go('AvatarEditor');
    ok('team: Lag shows the look she last dressed', (await look()) === 'vardag', await look());
    await p.tap(360, 1045 + (await p.x('return Math.max(0, -x.cameras.main.scrollY - 40)')));
    const was = await look();
    await p.go('MainMenu');
    await p.go('AvatarEditor');
    ok(
      'team: ...and starts on Vardag from the menu',
      was + (await look()) === 'traningvardag',
      was,
    );
    await p.tap(360, 1045 + (await p.x('return Math.max(0, -x.cameras.main.scrollY - 40)')));
    await p.x('x.saveNew({...window.__save.activeGymnast(),id:"new",name:"Nina",looks:undefined})');
    ok('team: ...and for a new girl', (await look()) === 'vardag', await look());
  },
  // From Garderob to Butiken for more of the same kind, and back to everything as it was.
  // The arrow always leads to the menu in the end, however she has walked.
  back: async (open) => {
    const p = await open('MainMenu', {}, (s) => {
      s.medals = 100;
    });
    const out = async () => {
      const way = [];
      while (way.length < 12 && (await p.scene()) !== 'MainMenu') {
        way.push(await p.scene());
        await p.x('x.goBack()');
        await p.waitForTimeout(900);
      }
      return way;
    };
    await p.press('Hus', 1500);
    await p.settle('Home');
    const girl = await p.x(
      `const o=x.items().find(o=>o.getData('id')==='gymnast:g1');return [o.x-x.cameras.main.scrollX,o.y]`,
    );
    await p.tap(...girl);
    await p.press('Klä om Alma', 1500);
    await p.settle('AvatarEditor');
    await p.press('Garderob', 1500);
    await p.settle('Wardrobe');
    await p.press('Butik', 1500);
    await p.settle('Shop');
    await p.press('Möbler');
    await p.press('Gosekanin');
    await p.tap(360, 1095, 1200);
    await p.press('Gå dit', 1500);
    await p.settle('Home');
    await p.close();
    const way = await out();
    ok(
      'back: Hus, Klä om, Garderob, Butik, Gå dit and home again',
      way.join() === 'Home,Shop,Wardrobe,AvatarEditor',
      way.join(),
    );
    // The other way round: from Butiken to Garderob and to Butiken again.
    await p.press('Butik', 1500);
    await p.settle('Shop');
    await p.x(`x.goTo({ id: 'shoes_boots', kind: 'clothes' })`);
    await p.settle('Wardrobe');
    await p.press('Butik', 1500);
    await p.settle('Shop');
    const second = await out();
    ok(
      'back: Butik, Ta på, Butik and home again',
      second.join() === 'Shop,Wardrobe',
      second.join(),
    );
    // Lag, Garderob, Butik, Gå dit, Klä om: first to the room she just left.
    await p.press('Lag', 1500);
    await p.settle('AvatarEditor');
    await p.press('Garderob', 1500);
    await p.settle('Wardrobe');
    await p.press('Butik', 1500);
    await p.settle('Shop');
    await p.x(`x.goTo({ id: 'plush_bunny', kind: 'furniture' })`);
    await p.settle('Home');
    await p.close();
    await p.tap(...girl);
    await p.press('Klä om Alma', 1500);
    await p.settle('AvatarEditor');
    const third = await out();
    ok(
      'back: from Klä om to the room, and all the way home',
      third.join() === 'AvatarEditor,Home,Shop,Wardrobe',
      third.join(),
    );
    // Any walk at all: only the way back is worked out, the places are not opened.
    const lost = await p.x(`const s=x.scene.manager.getScene('Home');
      const up=(k)=>x.registry.get('from.'+k);
      const places=['Home','Clubhouse','AvatarEditor','Wardrobe','Shop','Gym','Pets','Gift'];
      let n=0;
      for(let i=0;i<400;i++){
        places.forEach(k=>x.registry.remove('from.'+k));
        let here='Home';
        for(let j=0;j<14;j++){
          const to=places[Math.floor(Math.random()*places.length)];
          if(to===here)continue;
          if(Math.random()<0.2&&up(here)!==to)s.leadBack(to,up(here));
          else s.leadBack(to,here);
          here=to;
        }
        let steps=0;
        for(let k=here;k&&steps<20;k=up(k))steps++;
        if(steps>=20)n++;
      }
      return n`);
    ok('back: 400 random walks all lead to the menu', lost === 0, lost);
  },
  trip: async (open) => {
    const p = await open('Wardrobe', { gymnastId: 'g2', occasion: 'fest' }, (s) => {
      s.medals = 100;
    });
    const state = () =>
      p.x(`return [x.gymnast.id, x.occasion, x.tab, x.past.length, x.future.length].join()`);
    const row = (l) =>
      p.x(
        `const t=x.side.content.list[x.tabs().findIndex(t=>t.label==='${l}')];return x.side.content.y+t.y`,
      );
    const cell = (i) =>
      p.x(`const t=x.list.content.list.at(${i});return[t.x,x.list.content.y+t.y]`);
    ok('trip: Garderob opens on Dräkter', (await p.x('return x.tab')) === 'Dräkter');
    await p.tap(82, await row('Tröjor'));
    await p.tap(...(await cell(1)));
    await p.tap(...(await cell(2)));
    await p.tap(631, 405); // Ångra
    const left = await state();
    ok('trip: what she leaves', left === 'g2,fest,Tröjor,1,1', left);
    await p.tap(...(await cell(-1)), 1500);
    await p.settle('Shop');
    ok('trip: the last tile leads to Butiken', (await p.scene()) === 'Shop', await p.scene());
    ok(
      'trip: ...at Kläder, Plagg',
      (await p.x('return x.tab+x.group')) === 'clothes3',
      await p.x('return x.tab+x.group'),
    );
    const names = () =>
      p.x(
        `return x.list.content.list.slice(0,3).map(t=>t.list.find(o=>o.type==='Container'&&o.list[0]?.text)?.list[0].text).join()`,
      );
    ok('trip: ...with the tops first', /tröja|blus|linne/i.test(await names()), await names());
    await p.screenshot({ path: OUT + 'trip.png' });
    // Out to the gym for medals, and the way back is still there.
    await p.x(`x.visit('Gym')`);
    await p.settle('Gym');
    await p.tap(75, 75, 1500);
    await p.settle('Shop');
    await p.tap(75, 75, 1500);
    await p.settle('Wardrobe');
    ok('trip: back returns to all of it', (await state()) === left, await state());
    await p.tap(631, 405);
    ok('trip: Ångra still works', (await state()) === 'g2,fest,Tröjor,0,2', await state());
    await p.tap(631, 521);
    await p.tap(...(await cell(-1)), 1500);
    await p.settle('Shop');
    await p.tap(...(await p.x(`const t=x.list.content.list[0];return[t.x,x.list.content.y+t.y]`)));
    // Her clothes may have to be fetched first.
    let tries = false;
    for (let i = 0; i < 20 && !tries; i++) {
      tries = await p.x(`const v=[];const walk=(o)=>{if(o.layers)v.push(o);o.list?.forEach(walk)};
        x.children.list.forEach(walk);return !!v[0]?.layers.some(l=>l.key==='hair_ponytail')`);
      if (!tries) await p.waitForTimeout(300);
    }
    ok('trip: she tries it on, the same girl in the same look', tries);
    await p.screenshot({ path: OUT + 'trip-try.png' });
    await p.tap(360, 1095, 900);
    await p.tap(205, 1105, 1500);
    await p.settle('Wardrobe');
    const got = await p.save();
    const [g1, g2] = got.gymnasts;
    const top = g2.looks.fest?.tops?.item;
    ok('trip: Ta på dresses her in that look', got.owned.includes(top), top);
    ok('trip: ...and nobody else', !g1.looks.fest && !g2.looks.vardag?.tops);
    ok('trip: one more thing to undo', (await state()) === 'g2,fest,Tröjor,2,0', await state());
    await p.screenshot({ path: OUT + 'trip-back.png' });
    await p.tap(75, 75, 1500);
    ok('trip: then back to Lag', (await p.scene()) === 'AvatarEditor', await p.scene());
    // From the menu Butiken is just Butiken.
    await p.x(`x.scene.start('MainMenu')`);
    await p.settle('MainMenu');
    await p.x(`x.scene.start('Shop')`);
    await p.settle('Shop');
    await p.tap(75, 75, 1500);
    ok('trip: from the menu back leads to the menu', (await p.scene()) === 'MainMenu');
    // Butik, Ta på, Butik, back and back: not round and round.
    await p.x(`x.scene.start('Shop')`);
    await p.settle('Shop');
    await p.x(`x.goTo({ id: 'shoes_boots', kind: 'clothes' })`);
    await p.settle('Wardrobe');
    await p.x('x.toShop()');
    await p.settle('Shop');
    for (const key of ['Wardrobe', 'MainMenu']) {
      await p.tap(75, 75, 1500);
      ok('trip: back, step by step, to ' + key, (await p.scene()) === key, await p.scene());
    }
    // Nothing left to buy of the kind: no tile.
    const q = await open('Wardrobe', { gymnastId: 'g1' }, (s) => {
      s.owned = ['bag_heart', 'bag_bunny'];
    });
    ok('trip: no Butik when she has every bag', !(await q.x(`return x.isMoreInShop(['acc_bag'])`)));
    ok('trip: Butik when she has not', await q.x(`return x.isMoreInShop(['shoes'])`));
  },
  // Före and Nu: she taps the one she wants, the button or the girl.
  before: async (open) => {
    const p = await open('Wardrobe', { gymnastId: 'g2' });
    const top = async () => (await p.save()).gymnasts[1].looks?.vardag?.tops;
    const card = () => p.x('return x.before.visible');
    ok('before: no Före until something has changed', !(await card()));
    await p.tap(631, 238, 500);
    ok('before: ...and nothing to tap there', !(await p.x('return x.comparing')));
    const wear = (id) =>
      p.x(`x.tab='Tröjor';x.renderPanel();x.wear(x.items.find(i=>i.id==='${id}'))`);
    await wear('tshirt_basic');
    ok('before: then Före shows', await card());
    const both = async () => {
      await p.tap(631, 238, 900);
      return p.x('return x.comparing');
    };
    ok('before: a tap shows both', await both());
    await p.screenshot({ path: OUT + 'before.png' });
    const apart =
      await p.x(`const box=(o)=>[o.x-o.width/2,o.y-o.height/2,o.x+o.width/2,o.y+o.height/2];
      const all=x.panel.list.filter(o=>o.input&&(o.type==='Zone'||o.type==='Container')).map(box);
      let n=0;
      all.forEach((a,i)=>all.slice(i+1).forEach(b=>{
        if(Math.min(a[2],b[2])>Math.max(a[0],b[0])&&Math.min(a[3],b[3])>Math.max(a[1],b[1]))n++}));
      return all.length+','+n`);
    ok('before: no two touch areas overlap', apart === '4,0', apart);
    await p.tap(581, 500);
    ok('before: the girl under Nu keeps it', !!(await top()) && !(await p.x('return x.comparing')));
    await both();
    await p.tap(303, 500);
    ok('before: the girl under Före puts the old look on', !(await top()));
    ok('before: ...and Före is gone again', !(await card()));
    await p.tap(631, 405);
    ok('before: Ångra takes that back', !!(await top()) && (await card()));
    await both();
    await p.tap(581, 190);
    ok('before: the button Nu keeps it', !!(await top()));
    await both();
    await p.tap(303, 190);
    ok('before: the button Före does as the girl', !(await top()));
    // A colour she picks after that does not reach the old look.
    await p.x(`x.setTint('onepiece', 0xffd84d)`);
    ok(
      'before: the old look keeps its colour',
      (await card()) &&
        (await p.x(`return JSON.stringify(x.startLook)`)).includes(String(0x5aa9ff)),
    );
    await both();
    await p.tap(303, 190);
    const suit = (await p.save()).gymnasts[1];
    ok(
      'before: ...and comes back with it',
      (suit.looks.vardag ?? suit.outfit).onepiece.tint === 0x5aa9ff,
    );
  },
  // The phone may throw the app out between two routines: the day goes on where it was.
  teamday: async (open) => {
    const p = await open('MainMenu');
    await p.go('Floor', { gymnastId: 'g1', team: true, returnTo: 'TeamCompetition' });
    await p.x('x.total=12;x.maxTotal=15;x.finish()'); // her card is up, she has not tapped Klar
    ok('tävlingsdag: the card says who is next', (await p.said()).includes('Nu kör Bea!'));
    await p.reload();
    await p.waitForFunction(() => window.__game?.scene?.isActive('MainMenu'), null, {
      timeout: 60000,
    });
    await p.go('TeamCompetition', {});
    const done = await p.x(
      `return JSON.parse(localStorage['aleaspel.teamday']).results.map(o=>o.stars)`,
    );
    ok('tävlingsdag: a reload keeps what is done', String(done) === '12', String(done));
  },
  // A tap on the piece the finger is just showing puts it back where it stood.
  finger: async (open) => {
    const p = await open('MainMenu');
    await toScene(p, 'Gym', {});
    // The piece the finger chose: the one that moves.
    const spots = () => p.x(`return x.items().map(o=>[o.x,o.y,o.getData('id')])`);
    await p.waitForFunction(() => window.__game.scene.isActive('Gym'), null, { timeout: 60000 });
    const homes = await spots();
    let at = 0;
    const spot = async () => (await spots())[at];
    let now = homes[0];
    for (let i = 0; i < 80 && Math.abs(now[0] - homes[at][0]) < 60; i++) {
      await p.waitForTimeout(60);
      const all = await spots();
      at = Math.max(
        0,
        all.findIndex((o, k) => Math.abs(o[0] - homes[k][0]) >= 60),
      );
      now = all[at];
    }
    const home = homes[at];
    ok('gym: the finger moves it', Math.abs(now[0] - home[0]) >= 60, now);
    p.oy = await p.x('return -x.cameras.main.scrollY');
    await p.tap(now[0], now[1], 500);
    ok('gym: a tap on it opens the choices', (await p.panels()) === 1);
    ok('gym: and it stands where it stood', String(await spot()) === String(home), await spot());
  },
  pets: async (open) => {
    const p = await open('Pets');
    await p.press('Borsta', 1000);
    ok('pets: Borsta', (await p.x('return x.mode')) === 'brush');
    await p.goBack().catch(() => {});
    await p.waitForTimeout(500);
    ok(
      'pets: back from brushing stays with the pet',
      (await p.scene()) === 'Pets' && (await p.x('return x.mode')) === 'idle',
    );
    await p.press('Mata');
    await p.tap(120, 410, 300);
    for (let k = 0; k < 100 && (await p.x('return x.busy')); k++) await p.waitForTimeout(300);
    ok(
      'pets: feeding works',
      (await p.save()).pets[0].needs.food > 45,
      (await p.save()).pets[0].needs.food,
    );
    await p.screenshot({ path: OUT + 'pets.png' });
  },
  // Trick: the arrows are tapped in turn. Boll: a plain tap throws it, and never while the pet runs.
  petgames: async (open) => {
    const p = await open('Pets');
    await p.x(`x.startGame({id:'trick',kind:'pattern',name:'Trick'})`);
    await p.waitForTimeout(400);
    const back = async () => {
      for (let i = 0; i < 40 && (await p.x('return x.mode')) !== 'idle'; i++)
        await p.waitForTimeout(300);
    };
    const hops = () =>
      p.x(`return x.layer.list.filter(o=>o.list?.some(c=>c.texture?.key==='icon_check')).length`);
    await p.tap(516, 920);
    ok('trick: not the last arrow first', (await hops()) === 0, await hops());
    for (const px of [204, 360]) await p.tap(px, 920);
    ok('trick: two arrows, two ticks', (await hops()) === 2, await hops());
    await p.tap(516, 920);
    await p.waitForTimeout(700);
    ok('trick: no hint over its last jump', !(await p.said()).includes('Tryck på pilarna!'));
    await back();
    ok('trick: the third ends it', (await p.x('return x.mode')) === 'idle');
    await p.x(`x.startGame({id:'ball',kind:'ball',name:'Boll'})`);
    await p.waitForTimeout(400);
    const ball = () =>
      p.x(`const b=x.layer.list.find(o=>o.texture?.key==='icon_pet_ball');return b&&[b.x,b.y]`);
    const from = await ball();
    await p.tap(...from, 600);
    const over = await ball();
    ok('boll: a tap rolls it over', Math.abs(over[0] - from[0]) > 200, [from, over]);
    await p.tap(...over, 1800);
    // A slow machine may have measured while it rolled the last bit.
    const still = await ball();
    ok('boll: not while the pet runs', Math.abs(still[0] - over[0]) < 30, still);
    for (let i = 0; i < 2; i++) await p.tap(...(await ball()), 2600);
    await back();
    ok('boll: three throws end it', (await p.x('return x.mode')) === 'idle');
    // Back in the middle of a throw: the pet's run must not go on without the game.
    for (const [kind, x, y] of [
      ['ball', ...from],
      ['frisbee', 360, 700],
    ])
      for (const wait of [150, 600, 1100]) {
        await p.x(`x.startGame({id:'${kind}',kind:'${kind}',name:'${kind}'})`);
        await p.waitForTimeout(300);
        await p.tap(x, y, wait);
        await p.tap(75, 75, 2500);
        const frames = 'return x.game.loop.frame';
        const n = await p.x(frames);
        await p.waitForTimeout(600);
        const lives = (await p.x(frames)) > n && (await p.x('return x.mode')) === 'idle';
        ok(`${kind}: back ${wait} ms after a throw, the game goes on`, lives);
      }
    await p.x(`x.startGame({id:'hide',kind:'hide',name:'Kurragömma'})`);
    await p.waitForTimeout(400);
    for (const px of [160, 360, 560])
      if (!(await p.x('return x.pet.visible'))) await p.tap(px, 670);
    const seen = await p.x('return x.pet.visible');
    ok(
      'kurragömma: no hint when it is found',
      seen && !(await p.said()).join().includes('gömmer sig'),
    );
    await back();
    await p.x(`x.startGame({id:'jump',kind:'tapfast',name:'Hopplek'})`);
    await p.waitForTimeout(5500);
    ok('hopplek: waits for her', (await p.x('return x.mode')) === 'game');
    const tall = await p.x('return x.pet.scaleY');
    for (let i = 0; i < 5; i++) await p.x(`x.pet.emit('pointerdown', {})`);
    await p.waitForTimeout(400);
    ok('hopplek: quick taps do not flatten it', (await p.x('return x.pet.scaleY')) === tall);
  },
  // A menu left open shows the next presents when they come.
  overnight: async (open) => {
    const p = await open('MainMenu', {}, (s) => {
      s.gifts = { claimed: new Date().toLocaleDateString('sv') };
    });
    const badge = () =>
      p.x(`return x.children.list.filter((o) => o.text && o.y === 45).map((o) => +o.text)[0] || 0`);
    const n = await badge();
    await p.evaluate(() => {
      const now = Date.now.bind(Date);
      const Real = Date;
      const days = 2 * 24 * 3600e3;
      window.Date = class extends Real {
        constructor(...a) {
          super(...(a.length ? a : [now() + days]));
        }
        static now() {
          return now() + days;
        }
      };
    });
    // The game's own clock is slow on a slow machine.
    for (let i = 0; i < 60 && (await badge()) === n; i++) await p.waitForTimeout(500);
    ok('menu: the next presents show by themselves', (await badge()) > n, [n, await badge()]);
  },
  // Kör! and STOPP! are at the same place: the second of two quick taps does not stop the first round.
  doublestart: async (open) => {
    const p = await open('TimingGame', { gymnastId: 'g1', gameId: 'timing' });
    const go = await p.x(`let r; const walk = (o) => { for (const c of o.list || []) {
      if (c.text === 'Kör!') { const m = c.getWorldTransformMatrix(); r = [m.tx, m.ty]; } walk(c); } };
      walk(x.children); return r;`);
    await p.mouse.click(...p.at(...go));
    await p.waitForTimeout(120);
    await p.mouse.click(...p.at(...go));
    await p.waitForTimeout(700);
    const said = await p.said();
    const still = said.includes('1 / 5') && !said.some((s) => /Nästan|Bra|Perfekt/.test(s));
    ok('pricka rätt: two quick taps on Kör! do not end the first round', still, said);
  },
  // The hand that shows the first pattern really draws it.
  hand: async (open) => {
    const p = await open('Floor', { gymnastId: 'g1', practice: true });
    await p.press('Kör!', 200);
    const xs = [];
    for (let i = 0; i < 40 && xs.length < 12; i++) {
      const x = await p.x('return x.teacher?.active ? x.teacher.x : 0');
      if (x) xs.push(x);
      await p.waitForTimeout(150);
    }
    const way = Math.max(...xs) - Math.min(...xs);
    ok('fristående: the hand draws the pattern', way > 100, way);
  },
  lines: async (open) => {
    // Fristående: she may lift her finger between the lines, and draw a house with a floor.
    const p = await open('MainMenu');
    const heart = [
      [360, 560],
      [300, 500],
      [230, 540],
      [235, 640],
      [300, 730],
      [360, 790],
    ];
    const right = heart.map(([x, y]) => [720 - x, y]);
    const house = [
      [230, 800],
      [230, 620],
      [360, 490],
      [490, 620],
      [490, 800],
      [230, 800],
    ];
    const triangle = [
      [360, 500],
      [500, 780],
      [220, 780],
      [360, 500],
    ];
    const sides = [
      [
        [360, 500],
        [500, 780],
      ],
      [
        [220, 780],
        [500, 780],
      ],
      [
        [360, 500],
        [220, 780],
      ],
    ];
    const box = [
      [240, 620],
      [480, 620],
      [480, 800],
      [240, 800],
      [240, 620],
    ];
    const roof = [
      [235, 625],
      [360, 490],
      [485, 625],
    ];
    const wide = [
      [170, 625],
      [360, 470],
      [550, 625],
      [170, 625],
    ];
    const roofless = [
      [240, 625],
      [240, 800],
      [480, 625],
      [480, 800],
    ];
    const ring = (y) =>
      Array.from({ length: 25 }, (_, i) => [
        360 + 75 * Math.sin((i / 12) * Math.PI),
        y - 75 * Math.cos((i / 12) * Math.PI),
      ]);
    const star = (inner) =>
      Array.from({ length: 11 }, (_, i) => {
        const a = (i * Math.PI) / 5;
        const r = i % 2 ? inner : 130;
        return [360 + r * Math.sin(a), 640 - r * Math.cos(a)];
      });
    const [edge, plump] = [star(65), star(80)];
    const round = Array.from({ length: 73 }, (_, i) => {
      const a = (i * Math.PI) / 18;
      return [360 + (120 + (i % 3)) * Math.sin(a), 640 - 120 * Math.cos(a)];
    });
    const square = [
      [250, 530],
      [470, 530],
      [470, 750],
      [250, 750],
      [250, 530],
    ];
    const down = [0, 1, 2, 3, 4].map((i) => [250 + 55 * i, i % 2 ? 740 : 560]);
    for (const [what, shape, lines, wrong] of [
      ['a star drawn round its edge', 'star', [edge]],
      ['a plump star', 'star', [plump]],
      ['round and round', 'circle', [round]],
      ['a house with a wide roof', 'house', [box, wide]],
      ['a ring is no star', 'star', [ring(600)], true],
      ['a square is no star', 'star', [square], true],
      ['a zigzag from the top', 'zigzag', [down]],
      ['a box and then its roof', 'house', [box, roof]],
      ['a box alone is no house', 'house', [box], true],
      ['a ring is no house', 'house', [ring(600)], true],
      ['two walls are no house', 'house', [roofless.slice(0, 2), roofless.slice(2)], true],
      ['walls, then the roof', 'house', [roofless.slice(0, 2), roofless.slice(2), roof]],
      ['an 8 of two rings', 'infinity', [ring(560), ring(710)]],
      ['a heart in two halves', 'heart', [heart, right]],
      ['a triangle side by side', 'triangle', sides],
      ['a house with a floor', 'house', [house]],
      ['a wrong line, then the right one', 'triangle', [heart, triangle]],
    ]) {
      await p.go('Floor', { gymnastId: 'g1', practice: true });
      // The hand of the machine is slow, so the clock for lifting stands still between the lines.
      await p.x(
        `const show=Object.getPrototypeOf(x).playRound.bind(x);x.playRound=()=>{x.move={...x.move,shape:'${shape}'};show()}`,
      );
      await p.begin();
      await p.waitForFunction(() => window.__game.scene.getScene('Floor').accepting, null, {
        timeout: 20000,
      });
      // From inside the game: a slow browser drops moves, and with them the corners of the drawing.
      await p.x(`const c=x.game.canvas,r=c.getBoundingClientRect(),cam=x.cameras.main;
        const send=(type,px,py,buttons)=>c.dispatchEvent(new MouseEvent(type,{bubbles:true,button:0,buttons,
          clientX:r.left+px*r.width/c.width,clientY:r.top+(py-cam.scrollY)*r.height/c.height}));
        for(const line of ${JSON.stringify(lines)}){
          send('mousemove',...line[0],0);send('mousedown',...line[0],1);
          for(let i=1;i<line.length;i++)for(let k=1;k<=5;k++)
            send('mousemove',...[0,1].map(d=>line[i-1][d]+(line[i][d]-line[i-1][d])*k/5),1);
          send('mouseup',...line.at(-1),0)}`);
      await p.waitForFunction(() => window.__game.scene.getScene('Floor').evaluated, null, {
        timeout: 20000,
      });
      const total = await p.x('return x.total');
      ok(`lines: ${what}`, wrong ? total === 0 : total >= 2, total);
    }
  },
  sky: async (open) => {
    const p = await open('Sky');
    await p.begin();
    for (let i = 0; i < 40 && !(await p.said()).includes('2 / 5'); i++) await p.waitForTimeout(500);
    ok('stjärnhopp: told to tap', (await p.said()).includes('Tryck på'));
    for (let i = 0; i < 4; i++) {
      await p
        .waitForFunction(
          () => {
            const s = window.__game.scene.getScene('Sky');
            const r = s.children.list.find((o) => o.type === 'Arc');
            const h = s.children.list.find((o) => o.type === 'Container' && o.play);
            return r && h && Math.abs(h.y - 110 - r.y) < 40;
          },
          null,
          { timeout: 9000 },
        )
        .catch(() => {});
      await p.tap(360, 1150, 1500);
    }
    // The last jump lands and the card comes; a loaded machine needs longer.
    for (let i = 0; i < 24 && !(await p.panels()); i++) await p.waitForTimeout(500);
    await p.waitForTimeout(800);
    await p.screenshot({ path: OUT + 'skyend.png' });
    ok('stjärnhopp: result card', (await p.panels()) === 1);
    await p.press('Klar', 1200);
    ok('stjärnhopp: Klar goes back', (await p.scene()) === 'MainMenu', await p.scene());
  },
  gym: async (open) => {
    const p = await open('Gym');
    const find = (id) =>
      p.x(
        `const o=x.items().find(o=>o.getData('id')==='${id}');return[o.x-x.cameras.main.scrollX,o.y-20]`,
      );
    const from = await find('eq_beam');
    await p.drag(...from, from[0] - 60, from[1] + 160);
    ok('gym: a drag moves the beam and opens nothing', !(await p.panels()));
    ok('gym: its new place is saved', !!(await p.save()).gym.equipment.eq_beam);
    await p.tap(...(await find('eq_beam')));
    ok('gym: a tap opens the choices', (await p.panels()) === 1);
    await p.close(); // ✕
    await p.tap(...(await find('eq_beam')), 0);
    await p.tap(360, 740, 1500); // a quick second tap, where Tävla has just appeared
    ok('gym: a double tap goes no further', (await p.scene()) === 'Gym', await p.scene());
    ok('gym: ...than the choices', (await p.panels()) === 1);
    await p.tap(360, 916, 1800);
    ok('gym: Träna starts the beam', (await p.scene()) === 'Beam', await p.scene());
    ok('gym: ...as practice', await p.x('return x.practice'));
    await p.goBack().catch(() => {});
    await p.waitForTimeout(1500);
    ok('gym: phone back returns', (await p.scene()) === 'Gym');
    const beamX = (await find('eq_beam'))[0];
    ok('gym: ...at the beam she played on', Math.abs(beamX - 360) < 200, beamX);
    await p.x('x.cameras.main.scrollX = 0');
    await p.tap(...(await find('eq_trampoline')));
    await p.tap(360, 740, 1800);
    ok('gym: Tävla starts the trampoline', (await p.scene()) === 'Trampoline', await p.scene());
    ok('gym: ...for medals', !(await p.x('return x.practice')));
    await p.close(1500); // ✕ on the start card
    await p.tap(...(await find('eq_trampoline')));
    await p.tap(360, 1092, 1800);
    ok('gym: Stjärnhopp on the trampoline', (await p.scene()) === 'Sky', await p.scene());
    await p.close(1500); // ✕ on the start card
    ok('gym: and back', (await p.scene()) === 'Gym');
    await p.tap(533, 204);
    ok('gym: Uppvärmning opens', (await p.panels()) === 1);
    await p.tap(300, 550, 1800);
    ok('gym: the whole row starts a game', (await p.scene()) === 'OrderGame', await p.scene());
    await p.close(1500);
    await p.tap(187, 204, 1500);
    ok('gym: Tävlingsdag', (await p.scene()) === 'TeamCompetition', await p.scene());
    await p.tap(75, 75, 1500);
    ok('gym: back from Tävlingsdag', (await p.scene()) === 'Gym');
    await p.tap(75, 75, 1500);
    ok('gym: the arrow leads to the menu', (await p.scene()) === 'MainMenu');
  },
  menu: async (open) => {
    const p = await open('MainMenu');
    await p.drag(157, 420, 360, 900);
    ok('menu: sliding off a house opens nothing', (await p.scene()) === 'MainMenu');
    for (const [x, y, scene] of [
      [190, 430, 'Home'],
      [530, 600, 'Gym'],
      [185, 840, 'Pets'],
      [220, 1161, 'AvatarEditor'],
      [500, 1161, 'Shop'],
    ]) {
      await p.tap(x, y, 300);
      await p.settle(scene); // until it has loaded
      ok('menu: tap opens ' + scene, (await p.scene()) === scene, await p.scene());
      await p.tap(75, 75, 1500);
      await p.settle('MainMenu');
    }
  },
  makeup: async (open) => {
    const p = await open('Makeup', { gymnastId: 'g1' });
    await p.x(`x.apply(x.tool.layer,{...x.layers.get(x.tool.layer),amount:0.8})`);
    ok(
      'makeup: it is kept at once',
      JSON.stringify((await p.save()).gymnasts[0]).includes('"amount":0.8'),
    );
    // Strength is five dots; Sudda takes it off, and then none of them is ringed.
    const low = await p.x('return x.lower');
    const amount = () => p.x('return x.layers.get(x.tool.layer).amount');
    await p.tap(360, 1088 + low);
    ok('makeup: the third dot', (await amount()) === 0.6, await amount());
    await p.tap(360, 1216 + low);
    ok('makeup: Sudda takes it off', (await amount()) === 0);
    await p.tap(130, 1216 + low);
    await p.tap(130, 1216 + low);
    ok('makeup: Ångra twice', (await amount()) === 0.8, await amount());
    // Rubbing still counts between the two cheeks, on the lower face of a tall phone.
    const z = await p.x('const z=x.zone(x.tool.layer);return[z.left,z.right,z.centerY]');
    await p.drag(z[0] + 20, z[2], z[1] - 20, z[2]);
    ok('makeup: rubbing makes it stronger', (await amount()) === 1, await amount());
    await p.x(`x.apply(x.tool.layer,{...x.layers.get(x.tool.layer),amount:0.8})`);
    await p.tap(75, 75, 1500);
    const g = (await p.save()).gymnasts[0];
    ok(
      'makeup: the arrow keeps what she painted',
      JSON.stringify(g).includes('"amount":0.8'),
      await p.scene(),
    );
    await p.screenshot({ path: OUT + 'face.png' });
  },
  cheer: async (open) => {
    // The next round waits for her cheer, also the longest one.
    const p = await open('Trampoline', { gymnastId: 'g1', practice: true });
    await p.begin();
    await p.waitForTimeout(900);
    // The game's timers run slower than its moves on a slow machine: here they keep real time.
    await p.x(`window.__log=[];
      x.react=()=>{window.__log.push('cheer');
        return x.landed().then(()=>x.view.play('salute')).then(()=>void window.__log.push('done'))};
      const next=x.nextRound.bind(x);
      x.nextRound=()=>{if(window.__log.length)window.__log.push('next');next()};
      const later=x.time.delayedCall.bind(x.time);
      x.time.delayedCall=(ms,run,...a)=>window.__log.includes('cheer')?setTimeout(run,ms):later(ms,run,...a)`);
    await p.waitForFunction(() => window.__log.includes('next'), null, { timeout: 40000 });
    const log = await p.evaluate(() => window.__log.join());
    ok('cheer: the next round comes after it', log.startsWith('cheer,done,next'), log);
  },
  // Underställ: the grey suit is there only while she wears nothing else, and her own choice stays.
  undersuit: async (open) => {
    const p = await open('Wardrobe', { gymnastId: 'g1' }, (s) => {
      s.gymnasts[0].looks = {};
      s.gymnasts[0].outfit = {};
    });
    const wears = () =>
      p.x(
        `return x.view.layers.filter((l) => l.layer === 'undersuit').map((l) => [l.key, l.tint])[0]`,
      );
    const wear = async (id) => {
      await p.x(`x.wear(${id ? `x.items.find((i) => i.id === '${id}')` : 'null'}); return 1`);
      // Until it is on her (a slow machine takes its time to fetch it).
      if (id) await p.until(`x.view.layers.some((l) => l.key.split('@')[0] === '${id}')`);
      await p.waitForTimeout(400);
      return wears();
    };
    const tab = (label) => p.x(`x.tab = '${label}'; x.renderPanel(); return 1`);
    ok('undersuit: nothing on, the grey suit', (await wears())?.[0] === 'under_full');
    await tab('Tröjor');
    const tee = await wear('tshirt_basic');
    ok('undersuit: a top takes it away', tee?.[0] === 'under_vest_low', tee);
    await tab('Dräkter');
    await wear('leotard_basic');
    await tab('Tröjor');
    ok('undersuit: nothing under a leotard', (await wear(null)) === undefined);
    await tab('Underställ');
    ok('undersuit: her own choice', (await wear('under_sleeves'))?.[0] === 'under_sleeves');
    await p.x('x.setTint("undersuit", 0x5aa9ff); return 1');
    await p.waitForTimeout(300);
    const [, tint] = await wears();
    const kept = (await p.save()).gymnasts[0].looks.vardag.undersuit;
    ok('undersuit: in her colour, and saved', tint === 0x5aa9ff && kept?.tint === tint, kept);
    ok('undersuit: taken off again', (await wear(null)) === undefined);
  },
  strands: async (open) => {
    // Coloured strands: found under a finger in every style, once more the same colour takes one away,
    // each style keeps its own, and they show where she is.
    const p = await open('Wardrobe', { gymnastId: 'g1', mode: 'face', tab: 'Frisyr' }, (s) => {
      delete s.gymnasts[0].outfit.hair_front;
    });
    const saved = async () => (await p.save()).gymnasts[0].strands ?? {};
    const styles = await p.x(
      `return x.items.filter((i) => i.category === 'hair_front').map((i) => i.id)`,
    );
    // Where on the screen a strand is widest under a finger.
    const spot = (n) =>
      p.x(`const f = x.finder.find, k = (640 / 1536) * x.view.scale; let best = [0];
        for (let i = 0; i < f.seen.length; i++) { if (f.seen[i] !== ${n}) continue;
          const px = i % 664, py = (i - px) / 664, X = x.view.x + (px + 180 - 512) * k, Y = x.view.y + (py + 30 - 768) * k;
          if (X < 180 || X > 545 || Y < 140 || Y > 700) continue;
          let r = 1; while (r < 14 && f.seen[i - r] === ${n} && f.seen[i + r] === ${n} && f.seen[i - r * 664] === ${n} && f.seen[i + r * 664] === ${n}) r++;
          if (r > best[0]) best = [r, X, Y] }
        return best`);
    await p.press('Färg');
    await p.press('Slingor', 100);
    await p.until('x.strands');
    const [, x, y] = await spot(1);
    await p.tap(x, y);
    const first = await saved();
    ok(
      'strands: one tap colours one, also in the hair she came with',
      first.hair_bun?.[1] === 0xff69ad,
      first,
    );
    const drawn = () => p.x(`return x.view.layers.filter((l) => /@strands/.test(l.key)).length`);
    ok('strands: it shows on her', (await drawn()) > 0);
    await p.tap(x, y);
    ok(
      'strands: the same colour once more takes it away',
      !(await saved()).hair_bun && !(await drawn()),
    );
    await p.press('Ångra');
    ok('strands: Ångra brings it back', (await saved()).hair_bun?.[1] === 0xff69ad);
    // Before and now: nothing of the strands lies over the two of her.
    await p.press('Före');
    const zone = await p.x(`return x.panel.list.some((o) => o.type === 'Zone' && o.x === 362)`);
    ok('strands: free to choose in Före', !zone);
    await p.press('Före');
    ok('strands: Före takes the strands away again', !(await saved()).hair_bun, await saved());
    await p.press('Ångra');
    ok('strands: ... and Ångra gives them back', (await saved()).hair_bun?.[1] === 0xff69ad);
    // The phone's back while she holds one: it is not coloured.
    await p.x(`x.held = { finger: 1, n: 2 }; x.goBack(); x.dropStrand(); return 1`);
    ok('strands: back does not colour one', Object.keys((await saved()).hair_bun).join() === '1');
    for (const style of styles) {
      await p.x(
        `if (x.palette) x.goBack(); x.wear(x.items.find((i) => i.id === '${style}')); return 1`,
      );
      await p.waitForTimeout(700);
      await p.press('Färg', 300);
      await p.press('Slingor', 100);
      await p.until(`x.strands && x.finder.style === '${style}'`);
      const numbers = await p.x('return x.finder.find.numbers');
      const lost = [];
      for (const n of numbers) {
        const [r, sx, sy] = await spot(n);
        const hit =
          r &&
          (await p.x(
            `x.held = { finger: 1 }; x.hold({ id: 1, x: ${sx}, worldY: ${sy} }); const n = x.held.n; x.dropStrand(); return n`,
          ));
        if (hit !== n || r < 3) lost.push([n, r, hit]);
      }
      ok(
        `strands: ${style} has ${numbers.length}, all of them can be reached`,
        numbers.length >= 7 && !lost.length,
        lost,
      );
    }
    ok(
      'strands: each style keeps its own',
      Object.keys(await saved()).join() === 'hair_bun',
      await saved(),
    );
  },
  // Closer to her hair: two fingers or the button; then one finger moves the picture, a tap colours.
  strandzoom: async (open) => {
    const p = await open('Wardrobe', { gymnastId: 'g1', mode: 'face', tab: 'Frisyr' });
    await p.press('Färg');
    await p.press('Slingor', 100);
    await p.until('x.strands');
    const saved = async () => (await p.save()).gymnasts[0].strands ?? {};
    // Fingers from `from` to `to`, all at once.
    const fingers = (from, to) =>
      p.x(`const area = () => x.panel.list.find((o) => o.type === 'Zone' && o.x === 362);
        const on = ${JSON.stringify(from)}.map(([px, py], i) => {
          const f = { id: i + 1, x: px, y: py, worldX: px, worldY: py, downX: px, downY: py, isDown: true };
          area().emit('pointerdown', f); return f });
        for (let k = 1; k <= 8; k++) ${JSON.stringify(to)}.forEach(([px, py], i) => {
          const f = on[i]; f.x = f.worldX = f.downX + (px - f.downX) * k / 8; f.y = f.worldY = f.downY + (py - f.downY) * k / 8;
          x.input.emit('pointermove', f) });
        for (const f of on) { f.isDown = false; x.input.emit('pointerup', f) }
        return [x.near.scale, x.near.x, x.near.y, x.fingers.size, !!x.grip, !!x.held]`);
    const apart = await fingers(
      [
        [330, 400],
        [390, 400],
      ],
      [
        [270, 400],
        [450, 400],
      ],
    );
    ok('strandzoom: two fingers apart come closer', apart[0] > 2.5, apart);
    ok('strandzoom: ... and colour nothing', !Object.keys(await saved()).length, await saved());
    ok('strandzoom: every finger is let go', !apart[3] && !apart[4] && !apart[5], apart);
    const moved = await fingers([[300, 300]], [[450, 360]]);
    ok('strandzoom: one finger moves it', moved[1] < apart[1] - 20 && moved[0] === apart[0], moved);
    ok('strandzoom: ... and colours nothing', !Object.keys(await saved()).length, await saved());
    await fingers([[200, 600]], [[540, 140]]);
    const far = await fingers([[200, 200]], [[540, 690]]);
    ok('strandzoom: she never gets lost', far[1] >= 260 && far[2] >= 110, far);
    const back = await fingers(
      [
        [200, 400],
        [520, 400],
      ],
      [
        [340, 400],
        [380, 400],
      ],
    );
    ok('strandzoom: together again shows all of it', back.slice(0, 3).join() === '1,512,268', back);
    await fingers(
      [
        [330, 400],
        [390, 400],
      ],
      [
        [327, 400],
        [393, 400],
      ],
    );
    ok('strandzoom: hardly closer is not closer', (await p.x('return x.near.scale')) === 1);
    // One finger on her hair, the other on the list beside it.
    await p.x(`const area = x.panel.list.find((o) => o.type === 'Zone' && o.x === 362);
      const f = { id: 1, x: 300, y: 300, worldX: 300, worldY: 300, downX: 300, downY: 300, isDown: true };
      area.emit('pointerdown', f); x.input.emit('pointerdown', f);
      x.input.emit('pointerdown', { ...f, id: 2, x: 80, worldX: 80 });
      f.isDown = false; x.input.emit('pointerup', f)`);
    ok('strandzoom: a finger beside it colours nothing', !Object.keys(await saved()).length);
    await p.press('Zooma');
    ok('strandzoom: Zooma', (await p.x('return x.near.scale')) === 2);
    const spot = await p.x(`const f = x.finder.find, k = (640 / 1536) * x.view.scale;
      for (let i = 0; i < f.seen.length; i++) { const px = i % 664, py = (i - px) / 664;
        const X = x.view.x + (px + 180 - 512) * k, Y = x.view.y + (py + 30 - 768) * k;
        if (f.seen[i] && f.seen[i] === f.seen[i + 8] && f.seen[i] === f.seen[i - 8] && X > 190 && X < 530 && Y > 200 && Y < 600)
          return [X, Y, f.seen[i]] }`);
    await p.tap(spot[0], spot[1]);
    const mine = Object.values(await saved())[0] ?? {};
    ok(
      'strandzoom: a tap colours the one under it',
      Object.keys(mine).join() === `${spot[2]}`,
      mine,
    );
    ok('strandzoom: ... and she stays as close', (await p.x('return x.near.scale')) === 2);
    await p.press('Hela');
    ok('strandzoom: Hela', (await p.x('return x.near.scale')) === 1);
  },
  late: async (open) => {
    // Fristående: she waits on the mat for the pattern, bends her knees, and does the move from the
    // moment she takes off.
    for (const turn of ['', 'salto_back', 'cartwheel']) {
      const name = turn || 'tuck';
      const p = await open('Floor', { gymnastId: 'g1', practice: true });
      await p.x(`x.pickMove=()=>({id:'t',name:'',shape:'heart',difficulty:1,pose:'${turn ? 'flip' : 'tuck'}'${turn && `,turn:'${turn}'`}});
        window.__did=[];const play=x.view.play.bind(x.view);
        x.view.play=(id,fit)=>{if(!window.__end)window.__did.push([id,x.view.y]);return play(id,fit)};
        const round=x.playRound.bind(x);x.playRound=()=>{round();x.time.delayedCall(2900,()=>{x.evaluated=true;x.award(3);x.onPattern(3)})};
        const done=x.roundDone.bind(x);x.roundDone=()=>{window.__end=1;done()};
        window.__plain=0;x.game.events.on('postrender',()=>{
          if(!window.__end&&window.__did.at(-1)?.[0]==='takeoff'&&!x.view.rig.root.visible)window.__plain++})`);
      await p.begin();
      // A whole round of a cartwheel takes 25 seconds at 8 frames a second.
      await p.waitForFunction(() => window.__end, null, { timeout: 90000 });
      const did = (await p.evaluate(() => window.__did)).filter(
        ([id]) => !/^(ready|pose_skip)$/.test(id),
      );
      const bent = did.findIndex(([id]) => id === 'takeoff');
      const moves = did.filter(([id]) => !/^(takeoff|stick)$/.test(id)); // her knees
      const [id, y] = moves[0] ?? [];
      const right = id === (turn || 'pose_tuck') && y > 830;
      ok(`late: she does the ${name} once`, moves.length === 1 && right, did);
      ok(`late: ... out of her knees`, bent === 0, did);
      const plain = await p.evaluate(() => window.__plain);
      ok(`late: ... with her arms up as she takes off`, plain === 0, plain);
      await p.rest();
    }
  },
  looks: async (open) => {
    // A colour in one look stays in that look, also when the look has just begun as a copy.
    const p = await open('Wardrobe', { gymnastId: 'g1', occasion: 'fest' }, (s) => {
      const g = s.gymnasts[0];
      g.looks = { vardag: { onepiece: { item: 'leotard_basic', tint: 0xff4f9a } } };
    });
    await p.x(`x.setTint('onepiece', 0xffd84d)`);
    const { looks } = (await p.save()).gymnasts[0];
    ok('looks: Fest is yellow', looks.fest?.onepiece?.tint === 0xffd84d, JSON.stringify(looks));
    ok('looks: Vardag is not', looks.vardag.onepiece.tint === 0xff4f9a, looks.vardag.onepiece.tint);
  },
  full: async (open) => {
    // A full team still has "+ Ny", which says why; a cabinet with many cups scrolls to the last.
    const fill = (s) => {
      while (s.gymnasts.length < 8)
        s.gymnasts.push({ ...structuredClone(s.gymnasts[0]), id: 'g' + (s.gymnasts.length + 1) });
      s.team.trophies = Array.from({ length: 22 }, (_, i) => ({
        place: 1 + (i % 3),
        date: '2026-11-' + String(i + 1).padStart(2, '0'),
      }));
    };
    const p = await open('AvatarEditor', {}, fill);
    await p.tap(621, 75, 600);
    ok('full: + Ny says the team is full', await p.x(`return !!x.children.getByName('toast')`));
    ok('full: ...and adds nobody', (await p.save()).gymnasts.length === 8);
    ok('full: a head for all eight', (await p.x('return x.side.content.list.length')) === 8);
    ok('full: heads take hardly any memory', (await memory(p)) < 120, (await memory(p)) + ' MB');
    const q = await open('Clubhouse', {}, fill);
    await q.x(`x.furnitureAction({ action: 'trophies' }).run()`);
    await q.waitForTimeout(400);
    const cups = `x.children.list.find(o=>o.type==='Container'&&o.mask&&o.list.length===44)`;
    ok('full: every cup is in the cabinet', await q.x(`return !!${cups}`));
    const y = await q.x(`return ${cups}.y`);
    await q.drag(360, 900, 360, 500);
    ok('full: ...and it scrolls', (await q.x(`return ${cups}.y`)) < y - 100);
  },
  bowl: async (open) => {
    // Brushing right after feeding: the bowl is gone, the food counts, and for that pet only.
    const p = await open('Pets', {}, (s) => s.pets.forEach((q) => (q.needs.food = 20)));
    const before = (await p.save()).pets.map((q) => q.needs.food);
    await p.x(`x.feed({id:'carrot',icon:''})`);
    await p.waitForTimeout(100);
    await p.tap(360, 1085, 4000);
    const seen = `[...x.layer.list,...x.children.list].some(o=>o.list?.some?.(i=>i.texture?.key==='pet_bowl'&&i.displayWidth>150))`;
    ok('bowl: gone when she brushes', !(await p.x(`return ${seen}`)));
    const after = (await p.save()).pets.map((q) => q.needs.food);
    ok('bowl: one pet has eaten', after.filter((v, i) => v > before[i] + 5).length === 1, after);
    // In the middle of the meal too, and when she leaves Djuren.
    for (const name of ['brushes', 'leaves']) {
      const q = await open('Pets', {}, (s) => s.pets.forEach((r) => (r.needs.food = 20)));
      const old = (await q.save()).pets.map((r) => r.needs.food);
      await q.x(`x.feed({id:'carrot',icon:''})`);
      await q.waitForFunction(() => window.__game.scene.getScene('Pets').pet?.isReacting, null, {
        polling: 'raf',
      });
      if (name === 'brushes') await q.tap(360, 1085, 1500);
      else await q.x(`x.scene.start('MainMenu')`);
      await q.waitForTimeout(800);
      const now = (await q.save()).pets.map((r) => r.needs.food);
      ok(
        `bowl: it counts when she ${name} while the pet eats`,
        now.filter((v, i) => v > old[i] + 5).length === 1,
        now,
      );
      await q.context().close();
    }
  },
  presents: async (open) => {
    // At Christmas the presents hold Christmas things she does not have, and the day's number ends.
    const p = await open('Gift', {}, (s) => {
      s.gifts = { claimed: '' };
      s.owned = [];
      s.furniture = [];
    });
    const n = await p.x(
      `return +(x.children.getByName('say').list.find(o=>o.text)?.text||'').match(/\\d+/)?.[0]||1`,
    );
    const { medals } = await p.save();
    const got = [];
    for (let i = 0; i < n; i++) {
      const old = await p.save();
      // Three taps, more if it turns into silver or gold.
      for (let k = 0; k < 30 && (await p.save()).medals === old.medals; k++)
        await p.tap(360, 640, 250);
      const now = await p.save();
      got.push(...now.owned.filter((o) => !old.owned.includes(o)));
      got.push(...now.furniture.slice(old.furniture.length).map((f) => f.def));
      await p.x(`x.scene.start('Gift')`);
      await p.waitForTimeout(500);
    }
    ok(`presents: ${n} presents, ${got.length} things`, got.length >= n, got);
    ok('presents: medals too', (await p.save()).medals > medals);
    for (let k = 0; k < 3; k++) await p.tap(360, 640, 250);
    const all = async () => (await p.save()).furniture.length + (await p.save()).owned.length;
    ok('presents: then no more today', (await all()) === got.length);
  },
  found: async (open) => {
    // From a present to the thing: it lies first with NY!, and back leads to the next present.
    const start = async (heap, change) => {
      const p = await open('MainMenu', {}, change);
      await p.evaluate((h) => localStorage.setItem('aleaspel.presents', JSON.stringify(h)), heap);
      return p;
    };
    const p = await start([], (s) => {
      s.gifts = { claimed: '' };
      s.owned = [];
      s.furniture = [];
    });
    const news = () => p.evaluate(() => JSON.parse(localStorage.getItem('aleaspel.new') ?? '[]'));
    const ribbons = () =>
      p.x(
        `const f=(l)=>l.flatMap(o=>[o,...f(o.list||[])]);return f(x.children.list).filter(o=>o.text==='NY!').length`,
      );
    // On a slow machine the next place may still be loading.
    const settled = async (page) => {
      await page.waitForFunction(
        () => window.__game.scene.getScenes(true)[0]?.children.list.length > 3,
        null,
        { polling: 'raf' },
      );
      await page.waitForTimeout(500);
      return page.scene();
    };
    let went = {};
    for (let i = 0; i < 9 && !(went.Wardrobe && went.Home); i++) {
      await p.x(`x.scene.start('Gift')`);
      await p.waitForTimeout(300);
      await settled(p);
      const old = await p.save();
      for (let k = 0; k < 30 && (await p.save()).medals === old.medals; k++)
        await p.tap(360, 640, 250);
      // Still drumming where the pictures are: she stays.
      await p.evaluate(() => {
        window.beats = [performance.now()];
        window.addEventListener('mousedown', (e) => window.beats.push(e.timeStamp), true);
      });
      for (let k = 0; k < 9; k++) await p.tap(360, 420, 100);
      const beats = await p.evaluate(() => window.beats);
      const slowest = Math.max(...beats.slice(1).map((b, k) => b - beats[k]));
      // A test machine that pauses that long between two taps is not drumming.
      if (slowest < 850)
        ok('found: drumming on does not send her away', (await p.scene()) === 'Gift', slowest);
      else await p.x(`x.scene.start('Gift')`);
      if (slowest >= 850) continue;
      await p.waitForTimeout(1500);
      const now = await p.save();
      const n = now.owned.length + now.furniture.length - old.owned.length - old.furniture.length;
      const fresh = (await news())[0];
      // One thing has a button; of several the middle or the last picture leads there.
      if (n === 1) await p.tap(195, 1170, 1800);
      else await p.tap(n === 2 ? 480 : 610, 410, 1800);
      const at = await settled(p);
      ok(`found: ${n} thing(s), ${fresh} leads to ${at}`, at !== 'Gift' && at !== 'MainMenu', at);
      if (at === 'Home')
        await p.waitForFunction(() =>
          window.__game.scene.getScenes(true)[0].children.list.some((o) => o.depth === 60000),
        );
      if (at === 'Home') ok('found: Låda is open and says NY!', (await ribbons()) >= 1);
      if (at === 'Wardrobe') ok('found: she wears it', !(await news()).includes(fresh));
      if (await p.panels()) await p.x('x.goBack()');
      await p.x('x.goBack()');
      await p.waitForTimeout(400);
      const back = await settled(p);
      ok('found: back leads to the presents', back === 'Gift', back);
      went[at] = true;
    }
    // The girl on the meadow is a door to her clothes, the grass is not.
    const m = await open('MainMenu');
    await m.tap(250, 1010, 1200);
    ok('found: a tap on the grass, she walks', (await m.scene()) === 'MainMenu');
    await m.tap(250, 1010, 900);
    ok('found: again at the same spot, nothing opens', (await m.scene()) === 'MainMenu');
    await m.waitForTimeout(2500);
    await m.tap(185, 1045, 2500);
    await m.tap(185, 960, 1200);
    ok('found: the sign Djur works behind her', (await settled(m)) === 'Pets', await m.scene());
    await m.x(`x.scene.start('MainMenu')`);
    await m.waitForTimeout(1200);
    await m.tap(400, 900, 80);
    await m.tap(400, 900, 1500);
    ok(
      'found: a tap on her, or two, opens Lag',
      (await settled(m)) === 'AvatarEditor',
      await m.scene(),
    );
  },
  twice: async (open) => {
    // A quick double tap in the menu opens one place, not what lies under the finger there.
    for (const [x, y, key] of [
      [205, 1190, 'AvatarEditor'],
      [75, 75, 'Gift'],
      [500, 655, 'Gym'],
    ]) {
      const p = await open('MainMenu');
      // The second tap comes from inside the game, in the frame after the new place has opened.
      await p.evaluate(
        ([key, cx, cy]) => {
          const { __game: game } = window;
          const second = () => {
            if (!game.scene.isActive(key)) return;
            game.events.off('poststep', second);
            const o = { bubbles: true, button: 0, clientX: cx, clientY: cy };
            game.canvas.dispatchEvent(new MouseEvent('mousedown', { ...o, buttons: 1 }));
            game.canvas.dispatchEvent(new MouseEvent('mouseup', { ...o, buttons: 0 }));
            window.tappedTwice = true;
          };
          game.events.on('poststep', second);
        },
        [key, ...p.at(x, y)],
      );
      await p.tap(x, y, 0);
      await p.waitForFunction(() => window.tappedTwice, null, { polling: 'raf' });
      await p.waitForTimeout(1200);
      // On a slow machine the next place may still be loading.
      await p.waitForFunction(
        () => window.__game.scene.getScenes(true).some((s) => s.children?.list.length > 3),
        null,
        { polling: 'raf' },
      );
      ok(
        'twice: one tap too many leaves her in ' + key,
        (await p.scene()) === key,
        await p.scene(),
      );
      ok('twice: ...with nothing open', !(await p.panels()));
      await p.context().close();
    }
  },
  wardrobe: async (open) => {
    const p = await open(
      'Wardrobe',
      { gymnastId: 'g1' },
      (s) =>
        (s.owned = [
          'shoes_boots',
          'bag_bunny',
          'top_sailor',
          'top_bow',
          'top_sport',
          'skirt_tutu',
          'pants_denim',
          'pants_jogger',
          'shorts_ruffle',
          'jacket_cloud',
        ]),
    );
    const worn = async () => {
      const g = (await p.save()).gymnasts[0];
      return g.looks.vardag ?? g.outfit;
    };
    const row = (l) =>
      p.x(
        `const t=x.side.content.list[x.tabs().findIndex(t=>t.label==='${l}')];return x.side.content.y+t.y`,
      );
    const cell = (i) => p.x(`const t=x.list.content.list[${i}];return[t.x,x.list.content.y+t.y]`);
    await p.tap(82, await row('Tröjor'));
    ok('ward: side list opens Tröjor', (await p.x('return x.tab')) === 'Tröjor');
    await p.tap(...(await cell(1)), 1200);
    const w = await worn();
    ok(
      'ward: tap on a thing puts it on, no colour of its own',
      !!w.tops && w.tops.tint === undefined,
      JSON.stringify(w.tops),
    );
    // Her new clothes are fetched first: on the live site that takes a moment.
    const drawn = () => p.x(`return x.view.layers.some(l=>l.layer==='tops'&&l.tint!==0xffffff)`);
    for (let k = 0; k < 40 && !(await drawn()); k++) await p.waitForTimeout(200);
    ok('ward: drawn on her', await drawn());
    await p.tap(631, 637);
    ok('ward: Färg', await p.x('return x.palette'));
    await p.tap(...(await cell(0)), 900);
    const col = (await worn()).tops.tint;
    ok('ward: colour saved', col > 0, col);
    await p.tap(631, 637);
    await p.tap(...(await cell(0)), 600);
    ok('ward: ✕ takes it off', !(await worn()).tops);
    await p.tap(...(await cell(1)), 900);
    ok('ward: it keeps her colour when it comes back', (await worn()).tops?.tint === col);
    await p.tap(631, 238, 900);
    ok('ward: Före shows both', await p.x('return x.comparing&&!!x.beforeView'));
    await p.tap(631, 190, 500);
    ok('ward: Nu ends it', await p.x('return !x.comparing&&!x.beforeView'));
    await p.tap(631, 405, 700);
    ok('ward: undo', !(await worn()).tops);
    await p.tap(631, 521, 700);
    ok('ward: redo', (await worn()).tops?.tint === col);
    await p.tap(82, await row('Skor'));
    const s0 = await p.x('return x.side.offset');
    await p.drag(440, 1000, 440, 820);
    ok(
      'ward: dragging the things leaves the side list',
      (await p.x('return x.side.offset')) === s0,
    );
    for (const l of ['Byxor', 'Dräkter', 'Jackor', 'Hattar', 'Strumpor'])
      for (let i = 1; i < 6; i++) {
        if (await p.x(`return x.tab!=='${l}'`)) await p.tap(82, await row(l), 250);
        // The last one may be the way to Butiken.
        if (
          await p.x(
            `return x.list.content.list.length-x.isMoreInShop(x.currentTab().categories)>${i}`,
          )
        )
          await p.tap(...(await cell(i)), 350);
      }
    await p.waitForTimeout(800);
    const mb = await memory(p);
    ok('ward: memory after trying on everything', mb < 230, mb + ' MB');
    ok(
      'ward: she wears all of it',
      await p.x(`return Object.keys(x.look()).every(k=>x.view.layers.some(l=>l.layer===k))`),
    );
    await p.screenshot({ path: OUT + 'ward.png' });
    await p.goBack().catch(() => {});
    await p.waitForTimeout(1200);
    ok('ward: back to Mitt lag', (await p.scene()) === 'AvatarEditor');
  },
  // A slow network and a quick child: what she still wears was thrown out of memory, and the game
  // stopped for good.
  slow: async (open) => {
    const p = await open('MainMenu');
    await p.context().route(/wardrobe\/hair/, async (r) => {
      await new Promise((done) => setTimeout(done, 1500));
      await r.continue().catch(() => {});
    });
    await p.go('Wardrobe', { gymnastId: 'g1' });
    const hair = await p.evaluate(() => {
      const { json } = window.__game.cache;
      return json
        .getKeys()
        .flatMap((k) => json.get(k).assets ?? [])
        .filter((a) => a.category === 'hair_front')
        .map((a) => a.id);
    });
    for (const [i, id] of hair.entries()) {
      await p.x(`x.save((g) => { g.outfit.hair_front = { item: '${id}' }; })`);
      await p.waitForTimeout(i ? 350 : 5000);
    }
    await p.waitForTimeout(4000);
    const frame = () => p.evaluate(() => window.__game.loop.frame);
    const before = await frame();
    await p.waitForTimeout(1500);
    ok('slow network: many hairstyles in a hurry, the game goes on', (await frame()) > before);
    const last = hair[hair.length - 1];
    ok(
      'slow network: she wears the last one',
      await p.x(`return x.view.layers.some((l) => l.key === '${last}')`),
    );
  },
  // Everyone stays where she puts them, and nothing hangs in the air on the wall.
  spots: async (open) => {
    const p = await open('Clubhouse', 0, (s) =>
      s.furniture.push(
        ...[
          ['teddy', 'plush_teddy', 1700, 1300],
          ['mirror', 'mirror', 1000, 900],
          ['mat', 'rug', 900, 1200],
        ].map(([uid, def, x, y]) => ({ uid, def, x, y })),
      ),
    );
    const at = (id) =>
      p.x(`const o=x.items().find(o=>o.getData('id')===${JSON.stringify(id)});
        return[o.x-x.cameras.main.scrollX,o.y]`);
    const all = () =>
      p.x(`return Object.fromEntries(x.items().filter(o=>/^(gymnast|pet|furn)/.test(o.getData('id')))
        .map(o=>[o.getData('id'),[Math.round(o.x),Math.round(o.y)]]))`);
    const same = (a, b, ids = Object.keys(a)) =>
      ids.every((id) => b[id] && Math.hypot(a[id][0] - b[id][0], a[id][1] - b[id][1]) < 3);
    const reload = async (scene) => {
      await p.reload();
      await p.waitForFunction(() => window.__game?.scene?.isActive('MainMenu'), null, {
        timeout: 60000,
      });
      await p.waitForTimeout(800);
      await p.go(scene);
    };
    const move = async (id, x, y) => {
      await p.x(`const o=x.items().find(o=>o.getData('id')===${JSON.stringify(id)});x.lookTo(o.x)`);
      await p.waitForTimeout(600);
      await p.drag(...(await at(id)), x, y);
      await p.x('x.deselect()'); // the card about it goes away
    };
    await move('gymnast:g1', 180, 850);
    await move('gymnast:g3', 600, 1000);
    const put = await all();
    await p.screenshot({ path: OUT + 'spots-1.png' });
    await p.tap(...(await at('gymnast:g3')));
    await p.press('Klä om Cleo', 1500);
    await p.tap(75, 75, 1800);
    const girls = ['gymnast:g1', 'gymnast:g2', 'gymnast:g3'];
    ok('spots: all girls where they stood after Klä om', same(put, await all(), girls), [
      JSON.stringify(put),
      JSON.stringify(await all()),
    ]);
    await reload('Clubhouse');
    ok('spots: ...and when the game starts again', same(put, await all(), girls));
    // Let go high up on the wall: down to the floor, all of them.
    const low = () => p.x('return x.floorRow');
    const foot = (id) =>
      p.x(`return x.footOf(x.items().find(o=>o.getData('id')===${JSON.stringify(id)}))`);
    for (const id of ['gymnast:g1', 'pet:p1']) {
      await move(id, 330, 420);
      await p.waitForTimeout(500);
      ok(`spots: ${id} let go on the wall comes down`, (await foot(id)) >= (await low()));
    }
    await p.screenshot({ path: OUT + 'spots-2.png' });
    // Touched again while she still falls: down at once, not left hanging.
    await p.x(`const o=x.items().find(o=>o.getData('id')==='gymnast:g1');x.lookTo(o.x);
      o.y=420;x.letDown([o]);`);
    await p.waitForTimeout(60);
    await p.tap(...(await at('gymnast:g1')));
    ok(
      'spots: tapped in the air she stands on the floor',
      (await foot('gymnast:g1')) >= (await low()),
    );
    await p.x('x.deselect()');
    // Far apart they dance together, and walk back to where they were.
    const apart = await all();
    const wide = (o) => {
      const xs = girls.map((id) => o[id][0]);
      return Math.max(...xs) - Math.min(...xs);
    };
    await p.x(`x.toggleParty()`);
    await p.waitForTimeout(1500);
    await p.x('x.landAll()'); // on a slow machine they are still on their way
    const party = await all();
    // In a hurry: on, off, on, off.
    for (let i = 0; i < 4; i++) {
      await p.x(`x.toggleParty()`);
      await p.waitForTimeout(90);
    }
    await p.screenshot({ path: OUT + 'spots-fest.png' });
    await p.x(`x.toggleParty()`);
    await p.waitForTimeout(1500);
    const who = await p.x(`return x.gymnasts.map((find, i) => {
      const o = find().parentContainer;
      return o.getData('id') === 'gymnast:' + x.team[i].id;
    })`);
    ok('spots: after Fest each is still herself', who.every(Boolean), who);
    const hair = await p.x(`return x.gymnasts.map((find) => [find().parentContainer.getData('id'),
      find().layers.map((l) => l.key).join()])`);
    const own = { 'gymnast:g2': 'hair_ponytail', 'gymnast:g3': 'hair_wavy' };
    ok(
      'spots: ...with her own hair',
      hair.every(([id, art]) => !own[id] || art.includes(own[id])),
      JSON.stringify(hair),
    );
    ok('spots: at Fest they are together', wide(apart) > 520 && wide(party) < 520, [
      wide(apart),
      wide(party),
    ]);
    ok('spots: after Fest back where they stood', same(apart, await all(), girls));
    const fallen = await all();
    await reload('Clubhouse');
    ok('spots: saved where they landed', same(fallen, await all(), girls));

    await p.go('Home');
    const sill = await p.x('return x.sills.row');
    // Over the window: on its sill. Between the windows: on the floor.
    await move('furn:teddy', 460, 455);
    await p.waitForTimeout(500);
    ok('spots: the teddy sits on the sill', Math.abs((await foot('furn:teddy')) - sill) < 3, [
      await foot('furn:teddy'),
      sill,
    ]);
    await move('gymnast:g3', 300, 560);
    await p.waitForTimeout(500);
    ok('spots: she does not stand on it', (await foot('gymnast:g3')) >= (await low()));
    await p.screenshot({ path: OUT + 'spots-3.png' });
    const home = await all();
    await reload('Home');
    ok('spots: Mitt rum as she left it', same(home, await all()), [
      JSON.stringify(home),
      JSON.stringify(await all()),
    ]);
  },
  // An S as it is written, a line after the time is out, a wrong colour and a second try.
  answers: async (open) => {
    const p = await open('Floor', { gymnastId: 'g1' }, (v) => (v.gymnasts[0].levels.floor = 2));
    await p.x(`const pick=x.pickMove.bind(x);x.pickMove=()=>{for(let i=0;i<200;i++){x.seen=[];
      const m=pick();if(m.shape==='s')return m}return pick()}`);
    await p.begin();
    await p.waitForFunction(() => {
      const x = window.__game.scene.getScene('Floor');
      return x.live && x.accepting;
    });
    ok('answers: the move is an S', (await p.x('return x.move.shape')) === 's');
    const bow = (cy, from, to) =>
      Array.from({ length: 10 }, (_, i) => {
        const a = ((from + ((to - from) * i) / 9) * Math.PI) / 180;
        return [360 + 80 * Math.cos(a), cy + 80 * Math.sin(a)];
      });
    const s = [...bow(560, -20, -270), ...bow(720, -90, 160)];
    await p.mouse.move(...p.at(...s[0]));
    await p.mouse.down();
    for (const q of s) await p.mouse.move(...p.at(...q));
    await p.x('x.closeWindow()'); // the time is out while her finger is down
    const drawn = () => p.x('return x.trail.commandBuffer.length');
    const [got, before] = [await p.x('return x.total'), await drawn()];
    for (let i = 0; i < 6; i++) await p.mouse.move(...p.at(360, 800 + i * 30));
    ok('answers: a school S is right', got === 3, got);
    ok('answers: no line after the time is out', (await drawn()) <= before);
    await p.mouse.up();

    const q = await open('ColorMemory', { gymnastId: 'g1', gameId: 'colors' });
    ok('answers: the first time', (await q.said()).join().includes('Första gången!'));
    await q.begin();
    const pads = `x.layer.list.filter(o=>o.type==='Rectangle'&&o.input)`;
    const said = async () => (await q.said()).join();
    for (let i = 0; i < 100 && !(await said()).includes('Din tur!'); i++)
      await q.waitForTimeout(100);
    // The same pad every time: it is wrong sooner or later.
    const [pad] = await q.x(`return ${pads}.map(o=>[o.x,o.y])`);
    for (let i = 0; i < 80 && !(await said()).includes('Det var'); i++)
      await q.tap(...(i % 2 ? pad : [pad[0] + 260, pad[1]]), 60);
    let lit = [];
    for (let i = 0; i < 12; i++) {
      lit.push(await q.x(`return ${pads}.filter(o=>o.alpha>0.5).length`));
      await q.waitForTimeout(40);
    }
    ok('answers: a wrong colour lights only the right one', Math.max(...lit) === 1, lit);

    const r = await open('ColorMemory', { gymnastId: 'g1', gameId: 'colors' }, (v) => {
      v.gymnasts[0].bests.colors = 0;
    });
    const card = (await r.said()).join();
    ok(
      'answers: not the first time after 0 stars',
      card.includes('Rekord 0') && !card.includes('Första'),
    );
  },
  // Things out of Lådan each get a place of their own, and stay there.
  unpack: async (open) => {
    const things = [
      'julgran',
      'advent',
      'julklappar',
      'julgran_rosa',
      'julstjarna',
      'julstjarna_rod',
    ];
    const p = await open('Home', {}, (v) =>
      things.forEach((def, i) =>
        v.furniture.push({ uid: `box${i}`, def, x: 300, y: 600, stored: true }),
      ),
    );
    const out = () =>
      p.x(`return x.items().filter(o=>o.getData('id').startsWith('furn:box'))
        .map(o=>{const r=x.drawnRect(o);return[r.x,r.y,r.width,r.height]})`);
    for (const [i, def] of things.entries()) {
      await p.x(`x.unstore('box${i}', x.roomDefs().find(f=>f.id==='${def}'))`);
      await p.waitForTimeout(400);
    }
    await p.x('x.select(undefined)');
    const all = await out();
    const worst = Math.max(
      ...all.flatMap((a, i) =>
        all.slice(i + 1).map((b) => {
          const w = Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0]);
          const h = Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1]);
          return (Math.max(0, w) * Math.max(0, h)) / Math.min(a[2] * a[3], b[2] * b[3]);
        }),
      ),
    );
    await p.screenshot({ path: OUT + 'unpack.png' });
    ok('unpack: six things, none behind another', all.length === 6 && worst < 0.25, worst);
    ok(
      'unpack: all of them in sight',
      all.every((r) => r[0] >= 0 && r[0] + r[2] <= 720),
    );
    await p.reload();
    await p.waitForFunction(() => window.__game?.scene?.isActive('MainMenu'));
    await p.evaluate(() => window.__game.scene.getScenes(true)[0].scene.start('Home'));
    await p.waitForFunction(() => window.__game.scene.getScene('Home')?.items?.().length > 6);
    const near = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < 2);
    const again = await out();
    ok(
      'unpack: ...and there the next day',
      again.length === 6 && all.every((r, i) => near(r, again[i])),
    );

    // Hats and glasses hide brows and hair, so they are off while she works on the face.
    const dressed = (v) => {
      v.gymnasts[0].looks = {
        vardag: {
          onepiece: { item: 'leotard_basic' },
          acc_head: { item: 'hat_tomte' },
          acc_face: { item: 'glasses_round' },
        },
      };
    };
    const onHer = (q) =>
      q.x(`return x.view.layers.map((l) => l.key).filter((k) => /^(hat|glasses)_/.test(k)).length`);
    const wait = async (q, want) => {
      for (let i = 0; i < 40 && (await onHer(q)) !== want; i++) await q.waitForTimeout(100);
      return (await onHer(q)) === want;
    };
    const g = await open('Wardrobe', { occasion: 'vardag' }, dressed);
    ok('face: hat and glasses are on in Garderob', await wait(g, 2), await onHer(g));
    const q = await open('Wardrobe', { mode: 'face', occasion: 'vardag' }, dressed);
    await q.waitForTimeout(500);
    ok('face: ...off in Ansikte', (await onHer(q)) === 0);
    await q.press('Frisyr');
    const { vardag } = (await q.save()).gymnasts[0].looks;
    ok('face: ...and still hers', !!vardag.acc_head && !!vardag.acc_face);
    const small = `x.children.list.filter((o) => o.type === 'RenderTexture').length`;
    await q.press('Ögon');
    await q.press('Hela');
    ok('face: ...on again when she looks at all of her', await wait(q, 2), await onHer(q));
    await q.press('Zooma');
    ok('face: ...and off close up', await wait(q, 0), await onHer(q));
    ok('face: one small picture of before', (await q.x(`return ${small}`)) === 1);
  },
  // A thumb that holds the phone does not take part, whether it was there first or comes later.
  thumb: async (open) => {
    // The finger moves once per frame, and a busy machine draws few.
    const slow = { timeout: 90000 };
    const p = await open('Floor', { gymnastId: 'g1' });
    await p.x(`const pick=x.pickMove.bind(x);x.pickMove=()=>{for(let i=0;i<300;i++){x.seen=[];
      const m=pick();if(m.shape==='circle')return m}return pick()}`);
    await p.begin();
    // When the thumb comes (point of the circle), and how far it slides before it lies still.
    for (const [comes, slides] of [
      [-1, 90],
      [12, 20],
      [1, 20],
    ]) {
      await p.waitForFunction(
        () => {
          const x = window.__game.scene.getScene('Floor');
          return x.live && x.accepting && !x.evaluated;
        },
        null,
        slow,
      );
      const best = await p.x(`
        const thumb={}, finger={}, at=(i)=>[360+150*Math.sin(i/24*6.28),640-150*Math.cos(i/24*6.28)];
        const send=(p,type,a,b)=>{p.x=a;p.worldY=b;p.isDown=type!=='pointerup';x.input.emit(type,p)};
        const rest=()=>{send(thumb,'pointerdown',30,1100);
          for(let k=0;k<=10;k++)send(thumb,'pointermove',30+k*${slides}/10,1100)};
        if(${comes}<0) rest();
        send(finger,'pointerdown',...at(0));
        for(let i=1;i<=24;i++){
          if(i===${comes}) rest();
          if(thumb.isDown) send(thumb,'pointermove',30+${slides}+(i%5),1100+(i%3)*4);
          send(finger,'pointermove',...at(i));
        }
        if(${comes}===12) send(thumb,'pointerup',30,1100);
        send(finger,'pointerup',...at(24));
        return x.best`);
      ok(`thumb: a circle is right, thumb at ${comes}, slides ${slides}`, best > 0.9, best);
      await p.waitForFunction(() => window.__game.scene.getScene('Floor').evaluated, null, slow);
    }

    for (const first of [true, false]) {
      const q = await open('Bars', { gymnastId: 'g1' });
      await q.begin();
      await q.waitForFunction(() => window.__game.scene.getScene('Bars').spinning, null, slow);
      await q.x(`
        x.tasks=['lap','lap','lap'];x.begin();
        const thumb={x:30,worldY:1200}, finger={isDown:true};
        const at=(i)=>{finger.x=360+250*Math.sin(-i/30*6.28);finger.worldY=655+250*Math.cos(-i/30*6.28)};
        const lay=()=>{thumb.isDown=true;x.input.emit('pointerdown',thumb)};
        if(${first})lay();at(0);x.input.emit('pointerdown',finger);
        let i=0;x.events.on('update',()=>{if(!${first}&&i===2)lay();
          if(thumb.isDown){thumb.x=30+i%9;x.input.emit('pointermove',thumb)}
          at(++i);x.input.emit('pointermove',finger)})`);
      await q.waitForFunction(() => !window.__game.scene.getScene('Bars').spinning, null, slow);
      const laps = await q.x('return x.turned');
      ok(
        `thumb: three times around, thumb ${first ? 'first' : 'later'}`,
        Math.abs(laps) > 1070,
        laps,
      );
      await q.evaluate(() => window.__game.loop.stop()); // it does not take the next one's time
    }

    const r = await open('Pets');
    await r.x('x.feed({id:"fish",icon:"x"});x.feed({id:"apple",icon:"x"})');
    ok('pets: a second bowl says why not', (await r.said()).join().includes('äter redan'));
    await r.screenshot({ path: OUT + 'pets-busy.png' });
  },
  // ...nor in the pets' games.
  petthumb: async (open) => {
    const fun = async (q) => (await q.save()).pets[0].needs.fun;
    const game = async (id, kind) => {
      const q = await open('Pets');
      q.before = await fun(q);
      await q.x(`x.startGame({id:'${id}',kind:'${kind}',name:'${id}'})`);
      await q.waitForTimeout(400);
      return q;
    };
    const won = async (q) => {
      // 12 seconds of the game's own clock, which is slower than ours on a busy machine.
      const until = (await q.x('return x.time.now')) + 12000;
      while ((await fun(q)) === q.before && (await q.x('return x.time.now')) < until)
        await q.waitForTimeout(200);
      const yes = (await fun(q)) !== q.before;
      await q.evaluate(() => window.__game.loop.stop()); // it does not take the next one's time
      return yes;
    };
    const w = await game('balance', 'hold');
    await w.x(`const f={isDown:true},thumb={isDown:true};x.pet.emit('pointerdown',f);
      x.input.emit('pointerdown',thumb);thumb.isDown=false;x.input.emit('pointerup',thumb)`);
    ok('pets: Balans goes on when a thumb lifts', await won(w));
    const v = await game('belly', 'rub');
    await v.x(`const f={isDown:true},thumb={isDown:true,x:20,worldY:1100};let i=0;
      x.events.on('update',()=>{i++;f.x=360+60*Math.cos(i);f.worldY=600+60*Math.sin(i);
        x.input.emit('pointermove',f);thumb.x=20+i%7;x.input.emit('pointermove',thumb)})`);
    ok('pets: Magkli counts with a trembling thumb', await won(v));
    // The word goes before the bubble shows, after food as after brushing and games.
    const both = `const b=x.bubble, w=x.children.getByName('toast');return [!!w,!!b?.visible]`;
    const e = await open('Pets', {}, (s) => (s.pets[0].needs.clean = 5));
    await e.x('x.feed({id:"apple",icon:"x"})');
    const seen = [];
    for (let k = 0; k < 90 && !(seen.length && !seen.at(-1)[0] && seen.some((s) => s[0])); k++) {
      seen.push(await e.x(both));
      await e.waitForTimeout(100);
    }
    ok('pets: a word came', seen.some((s) => s[0]) && !seen.at(-1)[0], seen.length);
    ok('pets: never over the bubble', !seen.some((s) => s[0] && s[1]));
    ok('pets: ...which then comes back', (await e.x(both))[1]);
  },
  // One finger rests in a list: the other scrolls it, and nothing under them is pressed.
  listthumb: async (open) => {
    const p = await open('Shop');
    await p.waitForTimeout(400);
    // [finger, x, y] in turn; a finger not seen before comes down, y undefined lifts it.
    const slide = (steps) =>
      p.x(`const list=x.list,down=x.__f??=[{},{}];list.offset=300;const at=[];
        for(const [i,px,y] of ${JSON.stringify(steps)}){const f=down[i];
          const type=y===null?'pointerup':f.isDown?'pointermove':'pointerdown';
          Object.assign(f,{id:i,isDown:y!==null,velocity:{y:0},downTime:f.downTime??1,moveTime:0,upTime:900});
          if(y!==null)Object.assign(f,{x:px,worldX:px,y,worldY:y});
          x.input.emit(type,f,[]);at.push(Math.round(list.offset))}
        return at`);
    const line = (i, px, from, to) =>
      Array.from({ length: 11 }, (_, k) => [i, px, from + ((to - from) * k) / 10]);
    const past = async (thumb) => {
      const at = await slide([...thumb, ...line(1, 300, 900, 600), [0, 690, null], [1, 300, null]]);
      return at.at(-1) - 300;
    };
    const still = await past([[0, 690, 900]]);
    ok('list: a finger scrolls past a resting thumb', still === 300, still);
    const slid = await past(line(0, 690, 900, 880));
    ok('list: ...and past one that slid a little', slid > 250 && slid < 330, slid);
    const jump = await slide([
      [0, 690, 900],
      [1, 300, 900],
      ...line(0, 690, 900, 650).flatMap((a, k) => [a, line(1, 300, 900, 650)[k]]),
      [0, 690, null],
      [1, 300, 648],
      [1, 300, null],
    ]);
    ok(
      'list: no jump when one of two lifts',
      Math.abs(jump.at(-1) - jump.at(-4)) < 5,
      jump.slice(-5),
    );
    const together = await slide([
      [0, 690, 900],
      [1, 300, 900],
      ...line(0, 690, 900, 740).flatMap((s, k) => [s, line(1, 300, 900, 732)[k]]),
      [0, 690, null],
      [1, 300, null],
    ]);
    const twice = together.at(-1) - 300;
    ok('list: two together move it once', twice > 150 && twice < 185, twice);
    ok('list: nothing opens', !(await p.x('return x.children.list.some((o)=>o.depth===60000)')));
  },
  // A thumb that has slid and lies still: a tap with the other hand works.
  thumbtap: async (open) => {
    const p = await open('Shop');
    await p.waitForTimeout(400);
    await p.x(`const t={id:9,isDown:true,x:690,worldX:690,velocity:{y:0},downTime:1};
      for(const y of [900,890,880]){t.y=t.worldY=y;x.input.emit(y===900?'pointerdown':'pointermove',t,[])}`);
    await p.waitForTimeout(400);
    await p.tap(180, 800, 1200);
    ok(
      'list: a tap works beside a thumb',
      await p.x('return x.children.list.some((o)=>o.depth===60000)'),
    );
  },
  // A room follows one finger: a thumb on the floor does not throw it about, a pinch does not shake it.
  roomthumb: async (open) => {
    const p = await open('Home');
    await p.waitForTimeout(400);
    const slide = (steps) =>
      p.x(`const c=x.cameras.main,f=x.__f??=[{},{}];c.scrollX=300;const at=[];
        for(const [i,px] of ${JSON.stringify(steps)}){const q=f[i];
          const type=px===null?'pointerup':q.isDown?'pointermove':'pointerdown';
          Object.assign(q,{id:i,isDown:px!==null,velocity:{x:0,y:0},downTime:q.downTime??1,moveTime:0,upTime:900});
          if(px!==null)Object.assign(q,{x:px,worldX:px+c.scrollX,y:1230,worldY:1230});
          x.input.emit(type,q,[]);at.push(Math.round(c.scrollX))}
        return at`);
    const line = (i, from, to) =>
      Array.from({ length: 11 }, (_, k) => [i, from + ((to - from) * k) / 10]);
    const up = [
      [0, null],
      [1, null],
    ];
    const rest = await slide([[0, 60], ...line(1, 620, 420), [0, 62], [0, 60], ...up]);
    ok('room: a resting thumb does not throw it', rest.at(-1) === 500, rest.slice(-5));
    const hands = await slide([
      ...line(0, 600, 400),
      [1, 620],
      [0, null],
      ...line(1, 620, 520),
      up[1],
    ]);
    ok('room: hand over hand goes on', hands.at(-1) === 600, hands.at(-1));
    const a = line(0, 150, 290);
    const pinch = await slide([...a.flatMap((s, k) => [s, line(1, 570, 430)[k]]), ...up]);
    const jump = Math.max(...pinch.slice(1).map((v, k) => Math.abs(v - pinch[k])));
    ok('room: a pinch does not shake it', jump < 40, pinch);
  },
  // A quick flick rolls on the way it went, also after a tap high up on the screen.
  flickway: async (open) => {
    const p = await open('Shop');
    await p.waitForTimeout(400);
    // The same finger as the game sees it: its own steps, and Phaser's velocity still pointing down.
    const speed =
      await p.x(`const list=x.list,f={id:9,x:360,worldX:360,velocity:{y:30},downTime:5000};
      const send=(type,y,t)=>{Object.assign(f,{y,worldY:y,isDown:type!=='pointerup'});
        if(type==='pointermove')f.moveTime=t;if(type==='pointerup')f.upTime=t;x.input.emit(type,f,[])};
      list.offset=300;send('pointerdown',1000,5000);
      for(let i=1;i<=6;i++)send('pointermove',1000-i*33,5000+i*16);
      send('pointerup',802,5100);return list.speed`);
    await p.waitForTimeout(900);
    const end = await p.x('return x.list.offset');
    ok('list: a flick rolls on the way it went', speed < -1.5 && end > 560, [speed, end]);
    // Up, and then back down before it lets go: it does not go on up.
    const back =
      await p.x(`const list=x.list,f={id:9,x:360,worldX:360,velocity:{y:0},downTime:9000};
      const send=(type,y,t)=>{Object.assign(f,{y,worldY:y,isDown:type!=='pointerup'});
        if(type==='pointermove')f.moveTime=t;if(type==='pointerup')f.upTime=t;x.input.emit(type,f,[])};
      list.offset=300;send('pointerdown',1000,9000);
      [960,920,880,840,855,870,880].forEach((y,i)=>send('pointermove',y,9016+i*16));
      send('pointerup',880,9116);return list.speed`);
    ok('list: a flick that turns back goes back', back > 0, back);
  },
  // The phone put away in the middle of a round costs no star.
  putaway: async (open) => {
    const p = await open('OrderGame', { gymnastId: 'g1', gameId: 'numbers' });
    await p.press('Kör!', 900);
    const away = (hidden) =>
      p.x(`Object.defineProperty(document,'hidden',{configurable:true,get:()=>${hidden}});
        x.game.events.emit(${hidden}?'hidden':'visible')`);
    const press = (from, to) =>
      p.x(`const n=(c)=>Number(c.list[1].text);
        x.layer.list.filter((c)=>c.input?.enabled&&c.list?.[1]?.text).sort((a,b)=>n(a)-n(b))
          .slice(${from},${to}).forEach((c)=>c.emit('pointerdown',{downTime:performance.now()}))`);
    const count = await p.x(
      'return x.layer.list.filter((c)=>c.input?.enabled&&c.list?.[1]?.text).length',
    );
    await press(0, 1);
    await away(true);
    await p.waitForTimeout(12000);
    await away(false);
    await press(0, count);
    await p.waitForTimeout(300);
    ok('games: the phone put away costs no star', (await p.x('return x.total')) === 3);
  },
  // While a list rolls after a flick, the buttons beside it work.
  rolling: async (open) => {
    const p = await open('Shop');
    await p.waitForTimeout(400);
    const roll = `for(let i=0;i<400;i++)setTimeout(()=>{x.list.offset=300;x.list.speed=-1},i*20)`;
    await p.x(roll);
    await p.tap(75, 75, 1500);
    ok('list: the arrow works while it rolls', (await p.scene()) === 'MainMenu', await p.scene());
  },
  // A quick second tap where a pop-up just closed is not for what lies behind it.
  closetwice: async (open) => {
    const p = await open('Clubhouse');
    await p.waitForTimeout(500);
    await p.press('Låda', 900);
    await p.x(`let at;const walk=(o)=>{for(const c of o.list||[]){if(c.name==='close'){
        const m=c.getWorldTransformMatrix();at=[m.tx,m.ty]}walk(c)}};walk(x.children);
      const c=x.game.canvas,q=c.getBoundingClientRect(),m=x.cameras.main;
      const send=(type,buttons)=>c.dispatchEvent(new MouseEvent(type,{bubbles:true,button:0,buttons,
        clientX:q.left+at[0]*q.width/m.width,clientY:q.top+(at[1]-m.scrollY)*q.height/m.height}));
      send('mousemove',0);
      ['mousedown','mouseup','mousedown','mouseup'].forEach((e,i)=>
        setTimeout(()=>send(e,1-(i%2)),i*70))`);
    await p.waitForTimeout(1200);
    ok('closetwice: the pop-up is closed', !(await p.panels()));
    ok('closetwice: the party did not start', !(await p.x('return x.party')), await p.said());
  },
  // The second of two quick taps on Hopplek is not its first pat.
  hoptwice: async (open) => {
    const p = await open('Pets');
    await p.press('Leka', 900);
    await p.x(`let at;const walk=(o)=>{for(const c of o.list||[]){if(c.text==='Hopplek'){
        const m=c.getWorldTransformMatrix();at=[m.tx,m.ty]}walk(c)}};walk(x.children);
      const c=x.game.canvas,q=c.getBoundingClientRect(),m=x.cameras.main;
      const send=(type,buttons)=>c.dispatchEvent(new MouseEvent(type,{bubbles:true,button:0,buttons,
        clientX:q.left+at[0]*q.width/m.width,clientY:q.top+(at[1]-m.scrollY)*q.height/m.height}));
      send('mousemove',0);
      ['mousedown','mouseup','mousedown','mouseup'].forEach((e,i)=>
        setTimeout(()=>send(e,1-(i%2)),[0,50,220,270][i]))`);
    await p.waitForTimeout(1500);
    const said = await p.said();
    ok('hoptwice: no pat yet', said.includes('0 / 6'), said);
  },
  // Out of Frisbee while the disc is on its way home: its words do not stay with the pet.
  frisbeeleft: async (open) => {
    const p = await open('Pets');
    await p.press('Leka', 900);
    await p.press('Frisbee', 1200);
    await p.x(`window.__left=0;let away=false;x.events.on('update',()=>{
      if(Math.abs(x.pet.x-360)>2)away=true;
      if(away&&!window.__left&&Math.abs(x.pet.x-360)<1)
        window.__left=setTimeout(()=>x.goBack(),60)})`);
    await p.tap(500, 500, 100);
    await p.waitForFunction(() => window.__left, null, { timeout: 30000 });
    await p.waitForTimeout(1500);
    const said = await p.said();
    ok(
      'pets: the words of a game go with it',
      !said.some((t) => t.startsWith('Tryck för att')),
      said,
    );
  },
  // The phone's back button puts away the card of a piece of furniture before it leaves the room.
  backcard: async (open) => {
    const p = await open('Home');
    await p.x("x.select(x.items().find((o)=>o.getData('id')))");
    await p.goBack().catch(() => {});
    await p.waitForTimeout(900);
    ok(
      'back: the card goes first',
      (await p.scene()) === 'Home' && !(await p.x('return x.selected')),
    );
    await p.goBack().catch(() => {});
    await p.waitForTimeout(1500);
    ok('back: ...and then she leaves', (await p.scene()) === 'MainMenu', await p.scene());
  },
  // The style she taps is the pet's at once: closing the card in any way keeps it.
  petstyle: async (open) => {
    const p = await open('Pets', {}, (s) => {
      delete s.pets[0].pattern;
      delete s.pets[0].accessory;
    });
    const look = async () => {
      const { pattern, accessory } = (await p.save()).pets[0];
      return [pattern, accessory];
    };
    await p.press('Stil', 1500);
    await p.press('Mönster', 600);
    await p.tap(284, 882, 500);
    const [pattern] = await look();
    ok('petstyle: a pattern is on at once', !!pattern, pattern);
    await p.goBack().catch(() => {});
    await p.waitForTimeout(700);
    const seen = await p.x(
      `const r=[];const w=(o)=>{for(const c of o.list||[]){if(c.texture)r.push(c.texture.key);w(c)}};
       w(x.pet);return r`,
    );
    ok(
      'petstyle: kept after the back button, and seen',
      (await look())[0] === pattern && seen.some((key) => key.includes(pattern)),
      seen,
    );
    await p.press('Stil', 1200);
    await p.press('Pynt', 600);
    await p.tap(284, 882, 500);
    await p.tap(630, 222, 700); // ✕
    ok(
      'petstyle: kept after ✕',
      !!(await look())[1] && (await look())[0] === pattern,
      await look(),
    );
    await p.press('Stil', 1200);
    await p.press('Mönster', 600);
    await p.tap(132, 882, 500);
    await p.press('Klar', 700);
    ok('petstyle: plain again with Klar', !(await look())[0], await look());
  },
  // What went wrong is said or shown at once: a tap too early on the trampoline, the wrong foot.
  tooearly: async (open) => {
    const p = await open('Trampoline', { gymnastId: 'g1', practice: true });
    await p.begin();
    await p.x(`window.__said=[];const say=x.say.bind(x);x.say=(m)=>{window.__said.push(m);say(m)}`);
    await p.tapWhen(
      `const l=x.landAt===undefined?0:x.landAt-x.clock;return l>x.good*1.2&&l<x.good*2&&[360,700]`,
    );
    await p
      .waitForFunction(() => window.__said.filter(Boolean).length > 4, null, { timeout: 30000 })
      .catch(() => {});
    const all = (await p.evaluate(() => window.__said)).filter(Boolean);
    const said = all.filter((m, i) => m !== all[i - 1]).slice(0, 3);
    ok(
      'tooearly: said at once, then what to do again',
      said.join() === 'Tryck när hon landar!,Lite för tidigt!,Tryck när hon landar!',
      said,
    );
    // Slow taps, on her way up: too late, never too early, and the next landing is still there to take.
    await p.rest();
    const r = await open('Trampoline', { gymnastId: 'g1', practice: true });
    await r.begin();
    await r.x(`window.__said=[];const say=x.say.bind(x);x.say=(m)=>{window.__said.push(m);say(m)}`);
    // The first picture drawn when it is too late: a busy machine may not draw a second one in time.
    await r.tapWhen(`return x.late&&[360,700]`);
    await r
      .waitForFunction(() => window.__said.includes('Lite för sent!'), null, { timeout: 90000 })
      .catch(() => {});
    await r.waitForTimeout(2500);
    const slow = await r.evaluate(() => window.__said);
    ok(
      'tooearly: a slow tap is too late, not too early',
      slow.includes('Lite för sent!') && !slow.includes('Lite för tidigt!'),
      slow,
    );
    await r.rest();
    const q = await open('Vault', { gymnastId: 'g1', practice: true });
    await q.begin();
    await q.waitForFunction(() => window.__game.scene.getScene('Vault').mode === 'run', null, {
      timeout: 20000,
    });
    await q.tap(180, 1175, 200);
    const calls = () => q.x('return !!x.pads.pulse');
    ok('tooearly: the right foot stands still', !(await calls()));
    await q.tap(180, 1175, 200);
    ok('tooearly: until she takes the wrong one', await calls());
  },
  // Many pets: no two on the same spot, each with a name of its own, and the first one a tap away.
  manypets: async (open) => {
    const p = await open('Clubhouse', undefined, (s) => {
      const b = s.pets[0];
      s.pets = Array.from({ length: 16 }, (_, i) => ({ ...b, id: `p${i}`, name: `Djur ${i}` }));
      s.clubhouse.pets = {};
    });
    const at = await p.x(
      `return x.placeables().filter((o)=>o.id.startsWith('pet:')).map((o)=>[o.x,o.y])`,
    );
    const gaps = at.flatMap((a, i) =>
      at.slice(i + 1).map((b) => Math.hypot(a[0] - b[0], a[1] - b[1])),
    );
    ok('manypets: none on top of another', Math.min(...gaps) > 90, Math.round(Math.min(...gaps)));
    await p.rest();
    const q = await open('Clubhouse', undefined, (s) => {
      s.pets = [];
    });
    await q.press('Hämta ett djur', 2500);
    ok('manypets: the first one is one tap away', (await q.said()).includes('Välj ett djur'));
    await q.rest();
    const r = await open('Wardrobe', { gymnastId: 'g1' });
    await r.x('x.palette=true;x.renderPanel()');
    await r.x('x.goBack()');
    await r.waitForTimeout(500);
    ok(
      'manypets: back closes the colours, not the wardrobe',
      (await r.scene()) === 'Wardrobe' && !(await r.x('return x.palette')),
    );
  },
  // She keeps clear of the signs at the top of the menu, and her name stays on the screen.
  menuwalk: async (open) => {
    const p = await open('MainMenu');
    for (const [x, y] of [
      [610, 300],
      [712, 330],
      [712, 900],
      [8, 900],
    ]) {
      await p.tap(x, y, 1500);
      const at =
        await p.x(`const v=x.children.list.find((o)=>o.type==='Container'&&typeof o.play==='function');
        const n=x.children.list.filter((o)=>o.type==='Container').find((o)=>o.list.some((t)=>t.text==='Alma'));
        const b=n.getBounds();return{y:v.y,x:v.x,left:b.left,right:b.right}`);
      ok(
        `menuwalk: ${x},${y}`,
        at.y >= 300 && at.left >= 6 && at.right <= 714 && (at.y > 440 || at.x <= 425),
        at,
      );
    }
  },
  // Barr: each trick on the track can be done with a finger, and beside the track nothing counts.
  barr: async (open) => {
    for (const level of [1, 5]) {
      const p = await open('Bars', { gymnastId: 'g1' }, (s) => {
        for (const g of s.gymnasts) g.levels = { ...g.levels, bars: level };
      });
      await p.begin();
      await p.mouse.move(...p.at(360, 895));
      await p.mouse.down();
      await p.waitForFunction(() => window.__game.scene.getScene('Bars').spinning, null, {
        timeout: 20000,
      });
      // A finger that lies still on the track since before the round is on the track.
      await p.waitForTimeout(1200);
      const lies = await p.x('return [x.off, [...x.hands.values()].map((f) => f.angle)]');
      ok(`barr: a still finger is on the track, level ${level}`, !lies[0] && lies[1][0] > 60, lies);
      await p.mouse.up();
      // From the bottom the top is as far both ways: she goes the way of the arrows.
      const ways = await p.x(`return (async()=>{const out=[];x.limit=x.left=1e6;
        for(const side of [1,-1]){x.tasks=['lap','lap','hold'];x.did=1;x.turned=x.wanted=x.from=0;x.side=side;x.begin();
          const f={id:9,isDown:true,x:360,worldY:415};x.input.emit('pointerdown',f);
          await new Promise((r)=>x.time.delayedCall(1200,r));out.push(x.turned*side>0);x.input.emit('pointerup',f);x.did=0}
        return out})()`);
      ok(
        `barr: up to a finger at the top the way of the arrows, level ${level}`,
        ways.every(Boolean),
      );
      const did = await p.x(`return (async()=>{
        x.limit=x.left=1e6;const f={id:1};
        const put=(type,r=240)=>{f.x=360+Math.cos(a)*r;f.worldY=655+Math.sin(a)*r;x.input.emit(type,f)};
        const up=()=>{f.isDown=false;x.input.emit('pointerup',f)};
        const tick=(run)=>new Promise((done)=>{const u=(t,ms)=>{if(run(Math.min(50,ms))){x.events.off('update',u);done()}};x.events.on('update',u)});
        let a=Math.PI/2,ms=0;f.isDown=true;put('pointerdown');
        await tick((d)=>{ms+=d;a+=x.side*0.005*d;put('pointermove',240-x.half-40);return ms>2500});
        const out=[['beside',Math.round(x.gone)]];up();
        for(const task of ['lap','turn','two','hold','catch','off']){
          x.tasks=[task,task,task];x.did=0;x.from=x.turned=x.wanted=0;x.begin();
          a=Math.PI/2;f.isDown=true;put('pointerdown');ms=0;
          await tick((d)=>{ms+=d;if(x.did||ms>15000)return true;
            if(x.flying){if(!f.isDown&&x.view.y<0){f.isDown=true;put('pointerdown')}return}
            if(!f.isDown)return;
            const at=((x.gone%360)+360)%360;
            if(task==='hold'&&Math.abs(at-180)<10)return;
            if((task==='catch'||task==='off')&&x.green&&at>110){up();return}
            a+=x.side*0.005*d;put('pointermove')});
          out.push([task,x.did]);up()}
        return out})()`);
      ok(`barr: beside the track nothing counts, level ${level}`, did[0][1] < 90, did[0][1]);
      for (const [task, n] of did.slice(1))
        ok(`barr: ${task} can be done, level ${level}`, n === 1);
      // Every shape can be followed both ways, on its middle, with nothing lost at its corners.
      const shapes = await p.x(`return (async()=>{
        const f={id:1};let a;const put=(type)=>{const s=x.spot(a);f.x=s.x;f.worldY=s.y;x.input.emit(type,f)};
        const tick=(run)=>new Promise((done)=>{const u=(t,ms)=>{if(run(Math.min(50,ms))){x.events.off('update',u);done()}};x.events.on('update',u)});
        const all=x.tracks;const out=[];
        for(const one of all)for(const side of [1,-1]){x.tracks=[one];x.tasks=['lap','hold','lap'];x.did=0;x.side=side;x.from=x.turned=x.wanted=0;x.flying=false;x.begin();
          a=90;f.isDown=true;put('pointerdown');let ms=0,off=0;
          await tick((d)=>{ms+=d;if(x.did>1||ms>15000)return true;off=Math.max(off,x.off?1:0);
            if(x.did&&Math.abs((((x.gone%360)+360)%360)-180)<8)return;
            a+=x.side*0.28*d;put('pointermove')});
          out.push([one.id,side,x.did,off]);f.isDown=false;x.did=0;x.input.emit('pointerup',f)}
        x.tracks=all;return out})()`);
      for (const [id, side, n, off] of shapes)
        ok(`barr: ${id}, way ${side}, level ${level}`, n === 2 && !off, [n, off]);
      ok('barr: six shapes, round first', shapes.length === 12 && shapes[0][0] === 'circle');
    }
  },
  // A cartwheel, a roll ...: what she stands on, hand or foot, stays on its spot; she comes back to
  // her place, and the round ends once.
  tumble: async (open) => {
    for (const [scene, go] of [
      ['Floor', 'x.tumbling()'],
      ['Beam', 'x.round=2;x.view.x=x.stationX(2);x.perform(3)'],
    ])
      for (const turn of ['cartwheel', 'round_off', 'handspring', 'roll']) {
        const p = await open(scene, { gymnastId: 'g2', practice: true });
        const r = await p.x(`return x.view.prepareRig().then(()=>new Promise((done)=>{
          const v=x.view;let ends=0;x.roundDone=()=>{ends++};x.move={id:'t',shape:'heart',pose:'flip',turn:'${turn}'};
          const [x0,y0]=${scene === 'Beam' ? '[x.stationX(2),x.standY(x.stationX(2))]' : '[360,v.y]'};
          let hi=0,left=v.x,right=v.x;const t0=Date.now();
          const look=()=>{hi=Math.max(hi,Math.abs(v.spinner.angle));left=Math.min(left,v.x);right=Math.max(right,v.x);
            if(!ends&&Date.now()-t0<20000)return;x.events.off('postupdate',look);
            setTimeout(()=>done([ends,Math.round(v.x-x0),Math.round(v.y-y0),Math.round(hi),Math.round(left),Math.round(right)]),300)};
          x.events.on('postupdate',look);x.gotStars=3;${go}}))`);
        const [ends, dx, dy, hi, left, right] = r;
        ok(
          `tumble: ${turn}, ${scene}`,
          ends === 1 && !dx && !dy && hi > 80 && left >= 60 && right <= 660 && right - left > 300,
          r,
        );
        await p.rest();
      }
  },
  // Things in another colour have it in their own picture, not from the phone's colour filter.
  colours: async (open) => {
    const p = await open('Gift');
    for (const kind of ['silver', 'gold']) {
      const [key, r, g, b] = await p.x(`x.way=['plain','${kind}'];x.busy=true;x.turn();
        return new Promise((done)=>x.time.delayedCall(900,()=>{
          const key=x.boxArt.texture.key;const {width:w,height:h}=x.boxArt.texture.getSourceImage();
          const sum=[0,0,0];let n=0;
          for(let i=0;i<400;i++){const c=x.textures.getPixel(Math.floor((i%20+0.5)*w/20),Math.floor((Math.floor(i/20)+0.5)*h/20),key);
            if(c&&c.alpha>200){n++;sum[0]+=c.red;sum[1]+=c.green;sum[2]+=c.blue}}
          done([key,...sum.map((v)=>Math.round(v/n))])}))`);
      const right = kind === 'silver' ? Math.abs(r - b) < 40 : r > b + 60;
      ok(`colours: the ${kind} present`, key.includes('@hue-') && r > 120 && right, [r, g, b]);
    }
  },
  // After the handstand she goes on the way of the arrows, wherever near the top she stopped.
  ontop: async (open) => {
    const p = await open('Bars', { gymnastId: 'g1' });
    await p.begin();
    await p.waitForFunction(() => window.__game.scene.getScene('Bars').spinning, null, {
      timeout: 20000,
    });
    const went = await p.x(`return (async()=>{
      x.limit=x.left=1e6;const f={id:1};const said=[];const say=x.say.bind(x);
      x.say=(t)=>{said.push(t);say(t)};let a;
      const put=(type)=>{f.x=360+Math.cos(a)*240;f.worldY=655+Math.sin(a)*240;x.input.emit(type,f)};
      const tick=(run)=>new Promise((done)=>{const u=(t,ms)=>{if(run(Math.min(50,ms))){x.events.off('update',u);done()}};x.events.on('update',u)});
      const out=[];
      for(const way of [1,-1])for(const stop of [170,190])for(const task of ['lap','turn','two']){
        x.tasks=['lap','hold',task,'lap'];x.did=1;x.side=way;x.from=x.turned=x.wanted=0;x.begin();
        a=Math.PI/2;f.isDown=true;put('pointerdown');let ms=0,at=0;said.length=0;
        await tick((d)=>{ms+=d;
          if(x.did===2&&!at)at=x.gone;
          if(x.did>2||ms>15000)return true;
          if(x.did===1&&x.turned*way>=stop-2)return;
          a+=x.side*0.004*d;put('pointermove')});
        f.isDown=false;x.did=1;x.input.emit('pointerup',f);
        out.push([way,stop,task,Math.round(at),ms<15000,!said.includes('Åt andra hållet!')])}
      return out})()`);
    for (const [way, stop, task, at, done, right] of went)
      ok(`ontop: ${task} after ${stop * way} degrees`, done && right && at > 100, [at, right]);
  },
  // Let go in the door of Djurhus a pet stands in front of it, not hidden behind it.
  indoor: async (open) => {
    for (const [where, y] of [
      ['in the middle', 900],
      ['at the bottom', 5000],
    ]) {
      const p = await open('Clubhouse', undefined, (s) => {
        s.furniture = s.furniture.filter((f) => !f.def.startsWith('club_'));
        s.furniture.push({ uid: 'dh', def: 'club_pethouse', x: 300, y });
        s.clubhouse.pets = {};
      });
      const at = await p.x(`x.landAll();const h=x.items().find((o)=>o.getData('id')==='furn:dh');
        const b=x.items().find((o)=>o.getData('id').startsWith('pet:'));
        x.clampInto(b,x.unitX(h.x)-14,x.unitY(h.y)+30);x.sortByDepth();
        const from=[b.x-x.cameras.main.scrollX,b.y];const id=b.getData('id');b.setPosition(b.x,b.y-160);x.sortByDepth();
        return {id,from:[from[0],from[1]-160],to:from}`);
      await p.drag(...at.from, ...at.to);
      await p.waitForTimeout(700);
      const got = await p.x(`x.landAll();const h=x.items().find((o)=>o.getData('id')==='furn:dh');
        const b=x.items().find((o)=>o.getData('id')===${JSON.stringify(at.id)});
        return {front:b.depth>h.depth,hidden:x.hidden(b,x.drawnRect(b),[h]),x:b.x,y:b.y}`);
      ok(`indoor: ${where} she is seen`, got.front || got.hidden < 0.2, got);
      await p.screenshot({ path: OUT + `indoor-${y}.png` });
      // The same after a while away.
      await p.x(`x.scene.restart()`);
      await p.settle('Clubhouse');
      const later = await p.x(`const h=x.items().find((o)=>o.getData('id')==='furn:dh');
        const b=x.items().find((o)=>o.getData('id')===${JSON.stringify(at.id)});
        return {front:b.depth>h.depth,hidden:x.hidden(b,x.drawnRect(b),[h]),x:b.x,y:b.y}`);
      ok(`indoor: ${where} also later`, later.front || later.hidden < 0.2, later);
    }
  },
  // Every leg stands on the floor, against the wall and out of Lådan, with a shadow of its own.
  legs: async (open) => {
    const defs = ['club_sofa', 'club_pethouse', 'club_table', 'club_trophies', 'club_board'];
    const p = await open('Clubhouse', undefined, (s) => {
      s.furniture = defs.map((def, i) => ({ uid: def, def, x: 200 + i * 300, y: 200 }));
      s.furniture.push({ uid: 'new', def: 'club_sofa_mint', x: 0, y: 0, stored: true });
    });
    await p.press('Låda', 900);
    await p.press('Mintsoffa', 1200);
    const got =
      await p.x(`x.landAll();return x.items().filter((o)=>/^furn:/.test(o.getData('id'))).map((o)=>{
      const s=o.list.find((i)=>i.texture&&i.texture.key.startsWith('soft-shadow:'));
      return [o.getData('def'),!!s,Math.round(x.footOf(o)-o.getData('ground')),Math.round(o.getData('ground')-x.floorRow)]})`);
    await p.screenshot({ path: OUT + 'legs.png' });
    for (const [def, shadow, above, deep] of got)
      ok(`legs: ${def}`, shadow && above >= -1 && deep >= 10, [shadow, above, deep]);
    ok('legs: all six are there', got.length === 6, got.length);
  },
  // Behind one thing and behind the next one, and a table behind the board: seen, and nothing lies on it.
  indeep: async (open) => {
    const drop = async (scene, things, last) => {
      const p = await open(scene, undefined, (s) => {
        s.furniture = things.map(([def, x, y]) => ({ uid: def, def, x, y }));
        s.clubhouse.pets = {};
      });
      const got =
        await p.x(`x.landAll();const o=x.items().find((i)=>i.getData('id')==='furn:${last}');
        x.letDown([o]);x.landAll();
        const others=x.items().filter((i)=>i!==o&&!i.getData('flat'));
        return {gone:x.outOfSight(o,others,0.6),on:others.filter((i)=>x.carrier(i)===o).map((i)=>i.getData('id'))}`);
      await p.screenshot({ path: OUT + `indeep-${last}.png` });
      ok(`indeep: ${last} is seen`, !got.gone && !got.on.length, got);
    };
    await drop(
      'Home',
      [
        ['mirror', 560, 960],
        ['plant', 540, 960],
        ['plush_teddy', 545, 985],
      ],
      'plush_teddy',
    );
    await drop(
      'Clubhouse',
      [
        ['club_board', 330, 800],
        ['club_table', 330, 790],
      ],
      'club_table',
    );
  },
  // Let go low on a bed, a sofa or a shelf: up on it, on a plank, or down on the floor, never on its front.
  front: async (open) => {
    const p = await open('Home', undefined, (s) => {
      s.furniture = [
        'bed',
        'sofa',
        'bookshelf',
        'trophy_shelf',
        'plush_teddy',
        'plant',
        'plush_toybox',
      ].map((def, i) => ({
        uid: def,
        def,
        x: 260 + i * 330,
        y: 860,
      }));
    });
    const drop = (who, on, at) =>
      p.x(`x.landAll();const its=x.items();const f=its.find((i)=>i.getData('id')==='furn:${on}');
        const w=its.find((i)=>i.getData('id').startsWith('${who}'));const r=x.drawnRect(f);
        const foot=()=>x.drawnY(x.footOf(w));
        w.setPosition(r.centerX,w.y+r.y+r.height*${at}-foot()).setData('z',undefined);x.sortByDepth();
        x.letDown([w]);x.landAll();return Math.round((foot()-r.y)/r.height*100)`);
    for (const [who, on, at, to] of [
      ['furn:plush_teddy', 'bed', 0.5, 50],
      ['furn:plush_teddy', 'bed', 0.85, 67],
      ['furn:plush_teddy', 'bed', 0.96, 101],
      ['gymnast:', 'bed', 0.9, 101],
      ['furn:plush_teddy', 'sofa', 0.8, 66],
      ['furn:plush_teddy', 'bookshelf', 0.62, 48],
      ['furn:plush_teddy', 'bookshelf', 0.7, 82],
      ['gymnast:', 'bookshelf', 0.6, 101],
      ['furn:plush_teddy', 'trophy_shelf', 0.3, 52],
      ['furn:plant', 'trophy_shelf', 0.6, 52],
    ]) {
      const got = await drop(who, on, at);
      ok(`front: ${who} let go at ${at} of ${on}`, Math.abs(got - to) < 2, got);
    }
    // The toy box stands low on the bed: who is let go before it stays there when something else is moved.
    await drop('furn:plush_toybox', 'bed', 0.82);
    const girl = await drop('gymnast:', 'bed', 0.9);
    await drop('furn:plant', 'sofa', 0.6);
    const later =
      await p.x(`const its=x.items();const r=x.drawnRect(its.find((i)=>i.getData('id')==='furn:bed'));
      const w=its.find((i)=>i.getData('id').startsWith('gymnast:'));
      return Math.round((x.drawnY(x.footOf(w))-r.y)/r.height*100)`);
    ok('front: before the toy box on the bed', girl > 100 && later === girl, [girl, later]);
  },
  // Let go on the middle of a plant or a big friend: seen in front of it, on a table as on the floor.
  infront: async (open) => {
    const p = await open('Home', undefined, (s) => {
      s.furniture = ['table', 'bed', 'bookshelf', 'plant', 'plush_whale'].map((def, i) => ({
        uid: def,
        def,
        x: 260 + i * 330,
        y: 860,
      }));
    });
    for (const on of ['table', 'bed', 'bookshelf', '']) {
      const got = await p.x(`x.landAll();const its=x.items();
        const [f,plant,toy]=['${on}','plant','plush_whale'].map((id)=>its.find((i)=>i.getData('id')==='furn:'+id));
        const put=(o,cx,cy)=>{const r=x.drawnRect(o);o.setPosition(o.x+cx-r.centerX,o.y+cy-r.centerY).setData('z',undefined);
          x.sortByDepth();x.letDown([o]);x.landAll()};
        const r=f?x.drawnRect(f):{centerX:900,centerY:x.drawnY(1150)};
        put(plant,r.centerX,r.centerY-60);const q=x.drawnRect(plant);put(toy,q.centerX,q.centerY);
        const others=its.filter((i)=>i!==toy);
        const seen=()=>!x.outOfSight(toy,others,0.35);
        return {seen:seen(),on:x.carrier(toy)===x.carrier(plant)}`);
      ok(`infront: the whale before the plant on ${on || 'the floor'}`, got.seen && got.on, got);
    }
    await p.rest();
    const q = await open('Clubhouse', undefined, (s) => {
      s.pets = [
        { ...s.pets[0], id: 'p1', species: 'pony', name: 'Stella' },
        { ...s.pets[0], id: 'p2', species: 'hamster', name: 'Kex' },
      ];
      s.clubhouse.pets = { 'pet:p1': { x: 500, y: 1100 }, 'pet:p2': { x: 200, y: 1300 } };
    });
    const got = await q.x(`x.landAll();const its=x.items();
      const [pony,kex]=['p1','p2'].map((id)=>its.find((i)=>i.getData('id')==='pet:'+id));
      const r=x.drawnRect(pony),k=x.drawnRect(kex);
      kex.setPosition(kex.x+r.centerX-k.centerX,kex.y+r.centerY-k.centerY).setData('z',undefined);
      x.sortByDepth();x.letDown([kex]);x.landAll();
      return !x.outOfSight(kex,its.filter((i)=>i!==kex),0.35)`);
    ok('infront: a hamster before the pony', got);
    // Low down at the edge, with the pony a step in front of the girl: each of them is seen.
    for (const [who, onto] of [
      ['pet:p2', 'gymnast:g1'],
      ['gymnast:g2', 'gymnast:g1'],
      ['pet:p1', 'pet:p2'],
      ['gymnast:g1', 'pet:p2'],
    ]) {
      const all =
        await q.x(`x.landAll();const its=x.items();const g=(id)=>its.find((i)=>i.getData('id')===id);
        const put=(o,px,py)=>{x.clampInto(o,px,py);o.setData('z',undefined);x.sortByDepth()};
        const [who,onto]=[g('${who}'),g('${onto}')];
        its.filter((i)=>/^(gym|pet)/.test(i.getData('id'))).forEach((o,i)=>put(o,900+i*130,1000));put(onto,500,1500);
        if('${onto}'==='gymnast:g1')put(g('pet:p1'),500,1530);
        const a=x.drawnRect(onto),b=x.drawnRect(who);
        put(who,x.unitX(who.x+a.centerX-b.centerX),x.unitY(who.y+a.centerY-b.centerY));
        x.letDown([who]);x.landAll();
        return [who,onto].map((o)=>!x.outOfSight(o,its.filter((i)=>i!==o),0.7))`);
      ok(`infront: ${who} on ${onto} at the edge`, all.every(Boolean), all);
    }
    await q.rest();
    // A girl stands behind the sofa: a cat let go on her does not go down behind it.
    const c = await open('Clubhouse', undefined, (s) => {
      s.furniture = [{ uid: 'sofa', def: 'club_sofa', x: 600, y: 1000 }];
      s.pets = [{ ...s.pets[0], id: 'p1', species: 'cat', name: 'Morris' }];
      s.clubhouse.pets = { g1: { x: 600, y: 830 }, p1: { x: 1200, y: 1200 } };
    });
    const cat =
      await c.x(`x.landAll();const its=x.items();const g=(id)=>its.find((i)=>i.getData('id')===id);
      const [girl,cat]=[g('gymnast:g1'),g('pet:p1')];const a=x.drawnRect(girl),b=x.drawnRect(cat);
      cat.setPosition(cat.x+a.centerX-b.centerX,cat.y+a.centerY-b.centerY-20).setData('z',undefined);
      x.sortByDepth();x.letDown([cat]);x.landAll();
      return [cat,girl].map((o)=>!x.outOfSight(o,its.filter((i)=>i!==o),0.7))`);
    ok('infront: a cat on a girl behind the sofa', cat.every(Boolean), cat);
    await c.rest();
    const w = await open('Home', undefined, (s) => {
      s.furniture = ['sofa', 'plush_whale'].map((def, i) => ({
        uid: def,
        def,
        x: 500 + i * 600,
        y: 1000,
      }));
      s.room = { x: 500, y: 850 };
    });
    const whale = await w.x(`x.landAll();const its=x.items();const [girl]=x.figures();
      const toy=its.find((i)=>i.getData('id')==='furn:plush_whale');const sofa=x.drawnRect(its.find((i)=>i.getData('id')==='furn:sofa'));
      girl.setPosition(girl.x+sofa.centerX-x.drawnRect(girl).centerX,girl.y+sofa.y+30-x.drawnRect(girl).bottom);x.sortByDepth();x.letDown([girl]);x.landAll();
      const a=x.drawnRect(girl),b=x.drawnRect(toy);
      toy.setPosition(toy.x+a.centerX-b.centerX,toy.y+a.centerY-b.centerY).setData('z',undefined);x.sortByDepth();x.letDown([toy]);x.landAll();
      return {layer:toy.getData('z')??null,on:x.carrier(toy)?.getData('def')??null,seen:!x.outOfSight(toy,its.filter((i)=>i!==toy),0.7)}`);
    ok(
      'infront: a whale on a girl behind the sofa',
      whale.seen && (whale.on || whale.layer === null),
      whale,
    );
    // The heap on the table is as it was when the table is moved.
    const h = await open('Home', undefined, (s) => {
      s.furniture = ['table', 'plant', 'plush_whale', 'plush_teddy', 'plush_cat'].map((def, i) => ({
        uid: def,
        def,
        x: 260 + i * 330,
        y: 860,
      }));
    });
    const heap =
      await h.x(`x.landAll();const its=x.items();const g=(id)=>its.find((i)=>i.getData('id')==='furn:'+id);
      const table=g('table'),r=x.drawnRect(table);const list=['plant','plush_whale','plush_teddy','plush_cat'].map(g);
      for(const o of list){const q=x.drawnRect(o);o.setPosition(o.x+r.centerX-q.centerX,o.y+r.centerY-60-q.centerY).setData('z',undefined);
        x.sortByDepth();x.letDown([o]);x.landAll()}
      const order=()=>{x.sortByDepth();return list.slice().sort((a,b)=>a.depth-b.depth).map((o)=>o.getData('def')).join()};
      const was=order();const all=[table,...list.filter((o)=>x.isOn(o,table))];
      all.forEach((o)=>o.setPosition(o.x+90,o.y+40));x.shiftLayer(all,40);x.letDown(all);x.landAll();return [was,order(),all.length]`);
    ok('infront: the heap on a moved table', heap[0] === heap[1] && heap[2] === 5, heap);
  },
  // A tree put in front of a girl or a pet: they step aside. A toy on a table that stands on the bed lies
  // on the table.
  aside: async (open) => {
    const p = await open('Clubhouse', undefined, (s) => {
      s.furniture = [{ uid: 'tree', def: 'julgran_lag', x: 900, y: 900 }];
    });
    for (const who of ['gymnast', 'pet']) {
      const got = await p.x(`x.landAll();const its=x.items();
        const o=its.find((i)=>i.getData('id')==='furn:tree');
        const who=its.find((i)=>i.getData('id').startsWith('${who}:'));
        o.setPosition(who.x,who.y+x.drawnY(x.footOf(who)+30)-x.drawnY(x.footOf(o))-(who.y-o.y)).setData('z',undefined);
        x.sortByDepth();const others=its.filter((i)=>i!==who&&!i.getData('flat'));
        const before=x.outOfSight(who,others,0.6);
        x.letDown([o]);x.landAll();return {before,after:x.outOfSight(who,others,0.6)}`);
      ok(`aside: the ${who} is seen`, got.before && !got.after, got);
    }
    // Friends may stand close: nobody walks away from the other.
    const close = await p.x(`const [a,b]=x.items().filter((i)=>/^gym/.test(i.getData('id')));
      const f=x.items().find((i)=>i.getData('id')==='furn:tree');f.setPosition(200,f.y);
      x.items().filter((i)=>/^pet/.test(i.getData('id'))).forEach((o)=>o.setPosition(200,o.y));
      a.setPosition(700,a.y);b.setPosition(745,a.y+5);const same=(o,x)=>Math.abs(o.x-x)<2;
      const down=()=>{x.letDown([b]);x.landAll();return same(a,700)&&same(b,745)};const one=down();
      b.setPosition(745,a.y-5);return [one,down()]`);
    ok('aside: friends stand close', close.every(Boolean), close);
    // Let go in front of the legs of a table: up on it, or down on the floor. A girl in front of the table
    // on the bed is in front of the toy on it too.
    const t = await open('Home', undefined, (s) => {
      s.furniture = [
        ['bed', 300, 900],
        ['table', 900, 900],
        ['plush_teddy', 600, 1100],
      ].map(([def, x, y]) => ({ uid: def, def, x, y }));
    });
    const legs =
      await t.x(`x.landAll();const f=(d)=>x.items().find((i)=>i.getData('id')==='furn:'+d);
      const t=f('table'),b=f('plush_teddy');const foot=()=>x.drawnY(x.footOf(b));
      const at=(s)=>{const r=x.drawnRect(t);b.setPosition(r.centerX+20,b.y+r.y+r.height*s-foot());
        x.letDown([b]);x.landAll();return [(foot()-r.y)/r.height,x.carrier(b)===t]};
      const got=[at(0.3),at(0.6),at(0.95)];
      const r=x.drawnRect(t);b.setPosition(r.centerX,b.y+r.y+r.height*0.6-foot());x.letDown([t]);
      x.landAll();got.push([(foot()-x.drawnRect(t).y)/r.height,x.carrier(b)===t]);
      const bed=x.drawnRect(f('bed'));t.setPosition(bed.centerX,t.y+bed.centerY-x.drawnRect(t).centerY);at(0.3);
      const g=x.items().find((i)=>/^gym/.test(i.getData('id')));
      g.setPosition(t.x,g.y+x.drawnRect(t).bottom+8-x.drawnY(x.footOf(g)));x.sortByDepth();
      return [...got,[x.carrier(g)===f('bed'),x.carrier(b)===t,g.depth>b.depth&&b.depth>t.depth]]`);
    ok(
      'aside: nothing hangs in front of a table',
      legs[0][1] &&
        legs[1][1] &&
        legs[1][0] < 0.43 &&
        legs[2][0] > 1 &&
        !legs[2][1] &&
        legs[3][0] < 0.43,
      legs,
    );
    ok('aside: she is in front of the toy on the table', legs[4].every(Boolean), legs[4]);
    const q = await open('Home', undefined, (s) => {
      s.furniture = [
        ['bed', 300, 900],
        ['table', 300, 880],
        ['plush_teddy', 300, 780],
      ].map(([def, x, y]) => ({ uid: def, def, x, y }));
    });
    const on = await q.x(`x.landAll();const f=(d)=>x.items().find((i)=>i.getData('id')==='furn:'+d);
      const t=f('table'),b=f('plush_teddy'),r=x.drawnRect(t);
      b.setPosition(r.centerX,b.y+r.y+r.height*0.25-x.drawnY(x.footOf(b)));x.letDown([b]);x.landAll();
      x.sortByDepth();
      return [x.carrier(t)?.getData('id'),x.carrier(b)?.getData('id'),b.depth>t.depth]`);
    ok('aside: the toy is on the table on the bed', on.join() === 'furn:bed,furn:table,true', on);
  },
  // Her first pet: back in the room she sees it, name and all.
  firstpet: async (open) => {
    const p = await open('Clubhouse', undefined, (s) => {
      s.pets = [];
      s.clubhouse.pets = {};
      s.activeGymnastId = 'g3';
    });
    await p.press('Hämta ett djur', 1500);
    await p.settle('Pets');
    await p.press('Kanin', 900);
    await p.press('Klar', 900);
    await p.keyboard.press('Enter');
    await p.waitForTimeout(900);
    await p.press('Klar', 1500).catch(() => {});
    await p.tap(70, 70, 1500);
    await p.settle('Clubhouse');
    const at = await p.x(`x.landAll();const o=x.items().find((i)=>/^pet/.test(i.getData('id')));
      return o&&[Math.round(o.x-x.cameras.main.scrollX),x.cameras.main.scrollX]`);
    ok('firstpet: she sees all of it', at && at[0] > 110 && at[0] < 610, at);
  },
  // A new colour for what lies under a T-shirt: she is told where it is.
  undercolour: async (open) => {
    const p = await open('Wardrobe', { gymnastId: 'g1' }, (s) => {
      s.gymnasts[0].outfit = {
        onepiece: { item: 'leotard_basic', tint: 0xff4f7b },
        tops: { item: 'tshirt_basic', tint: 0xffd84d },
      };
    });
    // In a look she never dressed before, the same again is nothing to undo.
    await p.x("x.occasion='fest';x.setTint('onepiece',x.look().onepiece?.tint)");
    ok('undercolour: nothing to undo', (await p.x('return x.past.length')) === 0);
    await p.x("x.occasion='vardag';x.setTint('onepiece',0x5aa9ff)");
    ok('undercolour: says where it is', (await p.said()).includes('Under tröjan!'), await p.said());
  },
  // Barr: the words fit what she does, and no star comes by itself.
  barwords: async (open) => {
    const p = await open('Bars', { gymnastId: 'g1' });
    await p.begin();
    await p.waitForFunction(() => window.__game.scene.getScene('Bars').spinning, null, {
      timeout: 20000,
    });
    // Turned back in every trick, and lifted beside the track.
    const words = await p.x(`return (async()=>{
      x.limit=x.left=1e6;const said=[];const say=x.say.bind(x);x.say=(t)=>{said.push(t);say(t)};const out={};
      const f={id:1};let a;const put=(type,r=240)=>{f.x=360+Math.cos(a)*r;f.worldY=655+Math.sin(a)*r;x.input.emit(type,f)};
      const tick=(run)=>new Promise((done)=>{const u=(t,ms)=>{if(run(Math.min(50,ms))){x.events.off('update',u);done()}};x.events.on('update',u)});
      const start=(task)=>{x.tasks=['lap',task,'lap','lap'];x.did=1;x.side=1;x.from=x.turned=x.wanted=0;x.begin();
        said.length=0;a=Math.PI/2;f.isDown=true;put('pointerdown')};
      const go=(deg)=>{let left=Math.abs(deg);return tick((d)=>{const by=Math.min(left,0.2*d);left-=by;a+=Math.sign(deg)*by*Math.PI/180;put('pointermove');return left<=0||x.did>1})};
      const up=()=>{f.isDown=false;x.input.emit('pointerup',f)};
      const rest=(ms)=>new Promise((r)=>x.time.delayedCall(ms,r));
      // Until she hangs still, however slow the machine is.
      const hang=()=>new Promise((r)=>{let n=0;const u=()=>{const at=((x.turned%360)+360)%360;if(Math.min(at,360-at)<0.5||++n>3000){x.events.off('update',u);r()}};x.events.on('update',u)});
      for(const task of ['lap','turn','two','catch','off']){start(task);await go(-200*x.side);out['back '+task]=said.join();up();await rest(1500)}
      start('two');await go(400);await go(-300);out.second=said.join();said.length=0;await go(520);out.right=said.join();out.done=x.did;up();await rest(1500);
      start('catch');x.greenAt=120;await go(-90);said.length=0;up();out.early=said.join();await rest(1500);
      start('catch');x.greenAt=140;await go(70);said.length=0;put('pointermove',400);await rest(60);up();await rest(100);out.slip=said.at(-1);
      start('lap');await go(-100);await go(200);out.little=said.join();up();await rest(1500);
      const top=(task,at)=>{x.tasks=['lap','hold',task,'lap'];x.did=1;x.side=1;x.from=0;x.turned=x.wanted=at;x.begin();x.next();a=Math.PI/2+at*Math.PI/180;f.isDown=true;put('pointerdown')};
      const stars=()=>x.did-2;const far=(deg)=>{let left=Math.abs(deg);const d0=x.did;return tick((d)=>{const by=Math.min(left,0.2*d);left-=by;a+=Math.sign(deg)*by*Math.PI/180;put('pointermove');return left<=0||x.did>d0})};
      top('turn',146);await far(-14);up();await hang();out.free1=stars();
      top('lap',172);await far(28);put('pointermove',420);await rest(100);put('pointermove');await far(190);out.slipped=stars();up();await rest(1500);
      start('two');await go(400);await go(-245);await go(20);up();await hang();out.free2=x.did-1;
      start('lap');await go(240);up();await hang();out.swing=x.did-1;
      start('lap');for(let i=0;i<4;i++){await go(-120);up();await rest(700);a=Math.PI/2;f.isDown=true;put('pointerdown')}await go(365);out.after=x.did-1;up();
      return out})()`);
    for (const task of ['lap', 'turn', 'two', 'catch', 'off'])
      ok(
        `barwords: turned back in ${task}`,
        words[`back ${task}`].endsWith('Åt andra hållet!'),
        words,
      );
    ok('barwords: the second lap the wrong way', words.second.endsWith('Åt andra hållet!'), words);
    ok(
      'barwords: and right again it can be done',
      words.done === 2 && /Ett varv till/.test(words.right),
    );
    ok('barwords: lifted on the wrong way', words.early === 'Åt andra hållet!', words.early);
    ok('barwords: slipped off as it lifted', words.slip === 'Lite för tidigt!', words.slip);
    ok('barwords: a little back is nothing', !words.little.includes('hållet!'), words.little);
    ok(
      'barwords: no star for swinging down, and one for a lap she has done',
      !words.free1 && !words.free2 && words.slipped === 1 && words.swing === 1 && words.after === 1,
      [words.free1, words.free2, words.slipped, words.swing, words.after],
    );
    // Lifted there and the bar taken again on the way down: no false word, no star for nothing.
    const again = await p.x(`return (async()=>{
      x.limit=x.left=1e6;const said=[];const say=x.say.bind(x);x.say=(t)=>{said.push(t);say(t)};const out=[];
      const f={id:1,x:360,worldY:895};const wait=(ms)=>new Promise((r)=>x.time.delayedCall(ms,r));
      for(const way of [1,-1])for(const stop of [165,195])for(const task of ['lap','turn'])for(const ms of [60,300]){
        x.tasks=['lap','hold',task,'lap'];x.did=1;x.side=way;x.from=0;x.turned=x.wanted=stop*way;x.begin();
        x.next();said.length=0;await wait(ms);f.isDown=true;x.input.emit('pointerdown',f);await wait(60);
        f.isDown=false;x.input.emit('pointerup',f);await wait(1500);
        out.push([way*stop,task,ms,x.did===2&&!said.join().includes('hållet!'),said.join()]);x.did=1}
      return out})()`);
    const bad = again.filter((r) => !r[3]);
    ok('barwords: let go and taken again', !bad.length, bad);
    // Lifted on top she swings down, and nothing is done by itself or said.
    const swung = await p.x(`return (async()=>{
      x.limit=x.left=1e6;const said=[];const say=x.say.bind(x);x.say=(t)=>{said.push(t);say(t)};const out=[];const hang=()=>new Promise((r)=>{let n=0;const u=()=>{const at=((x.turned%360)+360)%360;if(Math.min(at,360-at)<0.5||++n>3000){x.events.off('update',u);r()}};x.events.on('update',u)});
      for(const way of [1,-1])for(const stop of [165,195])for(const task of ['lap','turn','off']){
        x.tasks=['lap','hold',task,'lap'];x.did=1;x.side=way;x.from=0;x.turned=x.wanted=stop*way;x.begin();
        x.next();said.length=0;await hang();
        out.push([way*stop,task,x.did,Math.round(x.gone),said.join()]);x.did=1}
      return out})()`);
    for (const [stop, task, did, gone, said] of swung)
      ok(
        `barwords: let go at ${stop} before ${task}`,
        did === 2 &&
          Math.abs(Math.round(gone / 360) * 360 - gone) < 15 &&
          gone < 100 &&
          !said.includes('hållet!'),
        [did, gone, said],
      );
  },
  // In Garderob a top goes under the jacket, and she is told.
  under: async (open) => {
    const p = await open('Wardrobe', { gymnastId: 'g1', occasion: 'vardag' }, (s) => {
      s.gymnasts.find((g) => g.id === 'g1').looks.vardag = {
        outerwear: { item: 'jacket_track' },
      };
    });
    await p.press('Tröjor');
    await p.x(`x.wear(x.items.find((i)=>i.id==='tshirt_basic'))`);
    await p.waitForTimeout(400);
    ok(
      'under: told that it is under the jacket',
      (await p.said()).join().includes('Under jackan!'),
    );
    const { tops, outerwear } = (await p.save()).gymnasts.find((g) => g.id === 'g1').looks.vardag;
    ok('under: both are on', !!tops && !!outerwear);
    await p.screenshot({ path: OUT + 'under-1.png' });
    await p.waitForTimeout(2600);
    await p.press('Dräkter');
    await p.x(`x.wear(x.items.find((i)=>i.id==='leotard_sleeveless'))`);
    await p.waitForTimeout(400);
    ok('under: a leotard too', (await p.said()).join().includes('Under jackan!'));
    await p.waitForTimeout(2600);
    await p.x(`x.wear(x.items.find((i)=>i.id==='dress_basic'))`);
    await p.waitForTimeout(400);
    ok(
      'under: no word for a dress, its skirt shows',
      !(await p.said()).join().includes('Under jackan'),
    );
  },
  // The window gets lower (split screen, a browser bar): the card and what stands far down come along.
  lowroom: async (open) => {
    const p = await open('Home', 0, (s) => {
      s.gymnasts[1].name = 'Stjärn🦄🦄🦄';
    });
    const lower = (height) =>
      p.setViewportSize({ width: 412, height }).then(() => p.waitForTimeout(1200));
    const edge = () => p.x('return x.cameras.main.scrollY+x.cameras.main.height');
    await lower(915);
    await p.settle('Home');
    // Her card lies under the title when she stands far down, a piece higher up has it at the bottom.
    const pick = (far) =>
      p.x(`const o=x.items().find((i)=>i.getData('id')===x.opensAt());
      if(${far}){x.clampInto(o,x.unitX(o.x),9999);x.letDown([o])}
      x.select(${far}?o:x.items().filter((i)=>/^furn/.test(i.getData('id'))).sort((a,b)=>a.y-b.y)[0])`);
    const card = () => p.x('return x.bar.getBounds().bottom');
    await pick(false);
    ok('lowroom: the card is on the screen', (await card()) <= (await edge()));
    await lower(720);
    const low = [await card(), await edge()];
    ok('lowroom: also when the window gets lower', low[0] <= low[1], low.map(Math.round));
    await p.screenshot({ path: OUT + 'lowroom-0.png' });
    await lower(915);
    await pick(true);
    await lower(720);
    const foot = await p.x('return x.drawnRect(x.selected).bottom');
    ok('lowroom: and so does she', foot <= (await edge()), [foot, await edge()].map(Math.round));
    await p.screenshot({ path: OUT + 'lowroom-1.png' });
    await p.go('AvatarEditor');
    const names = await p.said();
    ok(
      'lowroom: no name is cut inside an emoji',
      names.every((n) => n.isWellFormed()),
      names,
    );
    // At Fest and tall again: she still sits on the sofa, and nothing is saved in another place.
    await p.rest();
    const q = await open('Clubhouse', 0, (s) => {
      s.furniture = [
        { uid: 'sofa', def: 'club_sofa', x: 700, y: 1480 },
        { uid: 'plant', def: 'club_table', x: 1300, y: 1000 },
      ];
      s.clubhouse.pets = {
        g1: { x: 300, y: 1000 },
        g2: { x: 700, y: 1370 },
        g3: { x: 1500, y: 1450 },
      };
      s.team.trophies = [{ place: 1 }];
    });
    const size = async (height) => {
      await q.setViewportSize({ width: 412, height });
      await q.waitForTimeout(1200);
      await q.settle('Clubhouse');
    };
    const kept = async () => {
      const s = await q.save();
      return JSON.stringify([s.clubhouse.pets.g2, s.clubhouse.pets.g3, s.furniture[0]]);
    };
    const sits = () =>
      q.x(`const o=(id)=>x.items().find((i)=>i.getData('id')===id);
        return x.carrier(o('gymnast:g2'))===o('furn:sofa')&&x.drawnRect(o('gymnast:g3')).bottom<=x.cameras.main.scrollY+x.cameras.main.height`);
    await size(915);
    const first = await kept();
    ok('lowroom: she sits on the sofa', await sits());
    await q.press('Fest', 1200);
    await size(720);
    await q.press('Stoppa', 1500);
    ok('lowroom: also after Fest in a lower window', await sits());
    await size(915);
    await q.x(`const o=x.items().find((i)=>i.getData('id')==='furn:plant');o.x+=40;x.letDown([o])`);
    ok('lowroom: nothing else is saved anew', first === (await kept()), [first, await kept()]);
    await q.rest();
    await p.wake();
    // The quick games: she stands on the floor there is, also when the window gets lower.
    for (const scene of ['OrderGame', 'TimingGame', 'ColorMemory']) {
      await lower(915);
      await p.go(scene, { gymnastId: 'g1' });
      const stands = () =>
        p.x(`const m=x.view.feet.getWorldTransformMatrix();
        return [m.ty,x.cameras.main.scrollY+x.cameras.main.height]`);
      await lower(720);
      const at = await stands();
      ok(`lowroom: also with the start card in ${scene}`, at[0] < at[1], at.map(Math.round));
      await lower(915);
      await p.settle(scene);
      await p.begin();
      await lower(720);
      const feet = await stands();
      ok(`lowroom: her feet are seen in ${scene}`, feet[0] < feet[1], feet.map(Math.round));
      await p.screenshot({ path: OUT + `lowroom-${scene}.png` });
    }
    // The number of cups is above what she put on the shelf.
    await p.rest();
    const r = await open('Home', 0, (s) => {
      s.furniture = [{ uid: 'cups', def: 'trophy_shelf', x: 450, y: 700 }];
      s.team.trophies = [{ place: 1 }];
    });
    await r.tap(600, 1100); // the finger that shows how lets go of the shelf
    const clear = await r.x(`const [cups]=x.items().filter((i)=>i.getByName('sign'));
      const [bear]=x.items().filter((i)=>/^gymnast/.test(i.getData('id')));
      bear.setPosition(cups.x,cups.y-90);x.letDown([bear]);
      return [x.carrier(bear)===cups,cups.getByName('sign').getBounds().bottom,x.drawnRect(bear).top]`);
    ok('lowroom: the number of cups is seen', clear[0] && clear[1] <= clear[2] + 2, clear);
    await r.screenshot({ path: OUT + 'lowroom-cups.png' });
  },

  // Small things a child would notice: the end of the gym, a pet let go behind a sofa, who sat on a
  // sofa that was moved at Fest, a word when the dress comes off, a word under a pop-up.
  smallfix: async (open) => {
    const g = await open('Gym', 0, (s) => {
      s.owned = [];
      s.gym.equipment = {};
    });
    ok(
      'smallfix: no empty gym to look at',
      !(await g.x('return x.arrows[1].visible')) && (await g.x('return x.maxScroll()')) === 0,
    );
    await g.rest();
    const p = await open('Clubhouse', 0, (s) => {
      s.furniture = [{ uid: 'sofa', def: 'club_sofa', x: 400, y: 1000 }];
      s.clubhouse.pets = {
        g1: { x: 1500, y: 860 },
        g2: { x: 400, y: 900 },
        g3: { x: 1300, y: 860 },
        p1: { x: 1000, y: 1400 },
      };
      s.team.trophies = [{ place: 1 }];
    });
    await p.tap(360, 1240); // the finger that shows how lets go of the sofa
    const on = (id) =>
      p.x(`const o=(id)=>x.items().find((i)=>i.getData('id')===id);
        return x.carrier(o('${id}'))===o('furn:sofa')`);
    await p.x(`const o=(id)=>x.items().find((i)=>i.getData('id')===id);
      const r=x.drawnRect(o('furn:sofa'));const pet=o('pet:p1');
      pet.setPosition(r.centerX+60,r.top+20);x.letDown([pet])`);
    await p.waitForTimeout(700); // it slides down
    await p.x('x.landAll()'); // on a slow machine too
    ok('smallfix: a pet let go behind the sofa sits on it', await on('pet:p1'));
    ok('smallfix: a girl is on it too', await on('gymnast:g2'));
    // The same with the sofa at the wall, where it falls to the floor first.
    await p.rest();
    const q = await open('Home', 0, (s) => {
      s.furniture = [
        { uid: 'sofa', def: 'sofa', x: 400, y: 870 },
        { uid: 'bear', def: 'plush_teddy', x: 250, y: 1350 },
      ];
    });
    await q.x(`const o=(id)=>x.items().find((i)=>i.getData('id')===id);const r=x.drawnRect(o('furn:sofa'));
      const bear=o('furn:bear');bear.setPosition(r.centerX,r.top+10-bear.getData('foot')*x.lens.scale);
      x.letDown([bear])`);
    await q.waitForTimeout(700);
    await q.x('x.landAll()');
    ok(
      'smallfix: also with the sofa at the wall',
      await q.x(`const o=(id)=>x.items().find((i)=>i.getData('id')===id);
        return x.carrier(o('furn:bear'))===o('furn:sofa')`),
    );
    await q.rest();
    await p.wake();
    await p.x('x.lookTo(0)');
    await p.press('Fest', 1500);
    await p.x('x.lookTo(0)');
    const [x, y] = await p.x(`const r=x.drawnRect(x.items().find((i)=>
      i.getData('id')==='furn:sofa'));return [r.left+25-x.cameras.main.scrollX,r.centerY+20]`);
    await p.drag(x, y, x + 150, y + 200);
    const moved = (await p.save()).furniture[0];
    ok('smallfix: the sofa is moved at Fest', moved.x > 450, moved);
    await p.press('Stoppa', 1500);
    ok('smallfix: she goes back to it', await on('gymnast:g2'));
    await p.screenshot({ path: OUT + 'smallfix-fest.png' });
    await p.rest();
    const w = await open('Wardrobe', { gymnastId: 'g1', occasion: 'vardag' }, (s) => {
      s.owned.push('dress_basic', 'skirt_tutu');
      s.gymnasts.find((o) => o.id === 'g1').looks.vardag = { onepiece: { item: 'dress_basic' } };
    });
    await w.x(`x.tab='Byxor';x.renderPanel();x.wear(x.items.find((i)=>i.id==='skirt_tutu'))`);
    await w.waitForTimeout(400);
    ok(
      'smallfix: a word when the dress comes off',
      (await w.said()).includes('Klänningen åkte av!'),
    );
    await w.rest();
    // A word that is still on the screen does not shine over a pop-up.
    const h = await open('Pets', 0, (s) => s.pets.forEach((q) => (q.needs.food = 5)));
    await h.tap(360, 560, 100);
    ok('smallfix: no bubble in its ears', !(await h.x('return x.bubble?.visible')));
    await h.waitForTimeout(2500);
    ok('smallfix: it still wants something', await h.x('return x.bubble?.visible'));
    await h.x(`x.say('Hej!')`);
    await h.press('Stil');
    ok('smallfix: no word over the pop-up', !(await h.said()).includes('Hej!'));
    // But the warning that the phone is full does.
    await h.press('Klar');
    await h.x('x.notSaved()');
    await h.press('Stil');
    ok(
      'smallfix: a warning stays over it',
      (await h.said()).some((s) => s.startsWith('Det går inte att spara')),
    );
  },
  // Fest: a tall piece beside the active one. Nobody dances behind it.
  behind: async (open) => {
    const p = await open('Clubhouse', 0, (s) => {
      s.furniture = [{ uid: 'b', def: 'club_trophies', x: 420, y: 960 }];
      s.clubhouse.pets = {
        g3: { x: 1700, y: 860 },
        g2: { x: 1500, y: 860 },
        g1: { x: 270, y: 860 },
      };
      s.team.trophies = s.team.trophies.length ? s.team.trophies : [{ place: 1 }];
    });
    await p.press('Fest', 2500);
    const [board, ...girls] =
      await p.x(`const r=(id)=>x.items().filter((o)=>o.getData('id').startsWith(id));
      const b=x.drawnRect(r('furn:')[0]);return [[b.left,b.right],...r('gymnast:').map((o)=>[Math.round(o.x),Math.round(x.footOf(o))])]`);
    ok(
      'behind: nobody dances behind the cup shelf',
      girls.length === 3 && girls.every(([x]) => x < board[0] || x > board[1]),
      [board, girls],
    );
    await p.screenshot({ path: OUT + 'behind-1.png' });
    // She who stands to the left comes to the left: they do not walk through each other.
    const q = await open('Clubhouse', 0, (s) => {
      s.furniture = [];
      s.clubhouse.pets = { g3: { x: 95, y: 860 }, g2: { x: 1150, y: 860 }, g1: { x: 600, y: 860 } };
      s.team.trophies = s.team.trophies.length ? s.team.trophies : [{ place: 1 }];
    });
    const order = () =>
      q.x(`return x.items().filter((o)=>/^gymnast/.test(o.getData('id'))).sort((a,b)=>a.x-b.x)
        .map((o)=>o.getData('id')).join()`);
    const before = await order();
    await q.press('Fest', 2500);
    ok('behind: the same order at Fest', before === (await order()), [before, await order()]);
  },
  // What she just got shows on her, colours survive the way to Butiken, and in Pynt she picks what
  // the colours are for.
  newshows: async (open) => {
    const p = await open('Wardrobe', { gymnastId: 'g1', occasion: 'vardag' }, (s) => {
      s.medals = 60;
      s.owned = [
        ...s.owned.filter((i) => i !== 'top_jul'),
        'necklace_heart',
        'bracelet_beads',
        'socks_frill',
      ];
      s.gymnasts.find((g) => g.id === 'g1').looks.vardag = {
        outerwear: { item: 'jacket_track' },
        tops: { item: 'tshirt_basic' },
        acc_neck: { item: 'necklace_heart' },
        acc_wrist: { item: 'bracelet_beads' },
      };
    });
    const look = async () => (await p.save()).gymnasts.find((g) => g.id === 'g1').looks.vardag;
    await p.press('Tröjor');
    await p.press('Färg');
    await p.tap(290, 775);
    await p.press('Klar');
    const { tint } = (await look()).tops;
    ok('newshows: the shirt gets a colour', tint !== undefined, tint);
    await p.press('Butik', 2000);
    await p.press('Jultröja', 1500);
    const worn = () =>
      p.x(`let l;const w=(o)=>{for(const c of o.list||[]){if(c.layers)l=c;else w(c)}};
      w(x.children);return (l?.layers??[]).map((i)=>i.key).filter((k)=>/^(jacket|top)_/.test(k))`);
    // On a slow machine her clothes come a moment later.
    let tried = [];
    const since = Date.now();
    while (!tried.length && Date.now() - since < 20000) {
      await p.waitForTimeout(200);
      tried = await worn();
    }
    console.log(`     newshows: her clothes came after ${Date.now() - since} ms`);
    ok('newshows: tried on without the jacket over it', tried.join() === 'top_jul', tried);
    await p.press('Köp för 6 medaljer', 1500);
    await p.press('Ta på', 2500);
    const on = await look();
    ok('newshows: Ta på, no jacket over it', on.tops.item === 'top_jul' && !on.outerwear, on);
    await p.tap(631, 405);
    const back = await look();
    ok('newshows: Ångra brings the jacket back', !!back.outerwear && back.tops.tint === tint, back);
    await p.press('Pynt');
    await p.press('Färg');
    await p.tap(357, 790);
    await p.tap(290, 960);
    const pynt = await look();
    ok(
      'newshows: the colour is for the thing she picked',
      pynt.acc_wrist.tint !== undefined && pynt.acc_neck.tint === undefined,
      pynt,
    );
    // A scarf without colours is on too: Färg is about the bracelet. New socks show without the boots.
    await p.x(`const o=x.gymnast.looks.vardag;o.acc_neck={item:'scarf_jul'};
      o.shoes={item:'shoes_boots'};x.focusLayer='acc_neck';x.palette=false;x.renderPanel()`);
    ok('newshows: Färg with a scarf on', (await p.said()).includes('Färg'));
    await p.go('Wardrobe', { gymnastId: 'g1', occasion: 'vardag', wear: 'socks_frill' });
    const feet = await look();
    ok('newshows: new socks without the boots', feet.socks && !feet.shoes, feet);
  },
  // Two friends side by side stay so, also the one who was never moved; the same trick never comes
  // twice in a row; and what stands low follows the height of the screen.
  sidebyside: async (open) => {
    const p = await open('Clubhouse', 0, (s) => (s.clubhouse.pets = {}));
    const girls = () =>
      p.x(`return Object.fromEntries(x.items().filter(o=>/^gymnast/.test(o.getData('id')))
        .map(o=>[o.getData('id').split(':')[1],[Math.round(o.x),Math.round(o.y)]]))`);
    const { g3 } = await girls();
    await p.x(`const o=x.items().find(o=>o.getData('id')==='gymnast:g2');x.lookTo(${g3[0]})`);
    await p.waitForTimeout(700);
    const [x, y, to] = await p.x(`const o=x.items().find(o=>o.getData('id')==='gymnast:g2');
      return[o.x-x.cameras.main.scrollX,o.y,${g3[0]}-x.cameras.main.scrollX]`);
    await p.drag(x, y, to - 45, g3[1]);
    const put = await girls();
    ok('sidebyside: put close beside her', Math.abs(put.g2[0] - put.g3[0]) < 110, put);
    await p.go('Home');
    await p.go('Clubhouse');
    const again = await girls();
    ok('sidebyside: both stand there next time', String(put.g3) === String(again.g3), again);
    // A big team: nobody gets the place of one who is away.
    await p.rest();
    const big = await open('Clubhouse', 0, (s) => {
      s.clubhouse.pets = {};
      for (let i = s.gymnasts.length; i < 8; i++)
        s.gymnasts.push({ ...structuredClone(s.gymnasts[0]), id: `t${i}`, name: `T${i}` });
    });
    const turn = async (id) => {
      await big.x(`const o=x.items().find(o=>/^gymnast/.test(o.getData('id'))&&!o.getData('id').endsWith('${id}'));
        x.savePosition(o.getData('id'),{x:o.x/x.lens.scale-40,y:900})`);
      await big.go('AvatarEditor');
      await big.evaluate((id) => {
        const s = JSON.parse(localStorage['aleaspel.save']);
        s.activeGymnastId = id;
        localStorage['aleaspel.save'] = JSON.stringify(s);
      }, id);
      await big.reload();
      await big.waitForFunction(() => window.__game?.scene?.isActive('MainMenu'), null, {
        timeout: 60000,
      });
      await big.go('Clubhouse');
      return big.x(`const o=x.items().filter(o=>/^gymnast/.test(o.getData('id')));
        return Math.min(...o.flatMap((a,i)=>o.slice(i+1).map(b=>Math.hypot(a.x-b.x,a.y-b.y))))`);
    };
    const near = [];
    for (const id of ['t5', 'g3', 't6', 'g1', 't7', 'g2', 't4', 'g3']) near.push(await turn(id));
    ok(
      'sidebyside: a big team, nobody on top of another',
      Math.min(...near) > 40,
      near.map(Math.round),
    );
    // Put on the empty floor where one stood who was away: both are seen when she is back.
    await big.rest();
    const full = await open('Clubhouse', 0, (s) => {
      const at = { x: 1170, y: 850 };
      s.clubhouse.pets = { g2: { x: 790, y: 900 }, g3: at, g1: at };
      s.gymnasts.push({ ...structuredClone(s.gymnasts[0]), id: 't4', name: 'T4' });
    });
    const seen = () =>
      full.x(`const o=x.items().filter(o=>/^gymnast/.test(o.getData('id')));
        const near=Math.min(...o.flatMap((a,i)=>o.slice(i+1).map(b=>Math.hypot(a.x-b.x,a.y-b.y))));
        return Math.round(near)`);
    const apart = await seen();
    ok('sidebyside: the one who comes back is seen', apart > 60, apart);
    // The one who gave way stays there when the other is moved.
    const spots = () =>
      full.x(`return Object.fromEntries(x.items().filter(o=>/^gymnast/.test(o.getData('id')))
        .map(o=>[o.getData('id').split(':')[1],[Math.round(o.x),Math.round(o.y)].join()]))`);
    const gave = (await spots()).g3;
    await full.x(`x.savePosition('gymnast:g1',{x:500,y:900})`);
    await full.go('Home');
    await full.go('Clubhouse');
    const kept = (await spots()).g3;
    ok('sidebyside: the one who gave way stays there', gave === kept, [gave, kept]);
    await full.screenshot({ path: OUT + 'sidebyside-1.png' });
    await full.rest();
    await p.wake();
    await p.go('Vault', { gymnastId: 'g1' });
    const twice =
      await p.x(`x.level=1;x.seen=[];const m=[];for(let i=0;i<40;i++)m.push(x.pickMove().id);
      return m.filter((id,i)=>id===m[i-1]).length`);
    ok('sidebyside: never the same jump twice in a row', twice === 0, twice);
    await p.setViewportSize({ width: 412, height: 732 });
    await p.waitForTimeout(900);
    for (const [scene, low] of [
      ['Vault', 'x.pads.pads[0].getBounds().bottom'],
      ['Beam', 'x.pads.pads[0].getBounds().bottom'],
      ['Pets', 'Math.max(...x.layer.list.filter(o=>o.input).map(o=>o.getBounds().bottom))'],
      [
        'TeamCompetition',
        'Math.max(...x.children.list.filter(o=>o.input).map(o=>o.getBounds().bottom))',
      ],
    ]) {
      await p.setViewportSize({ width: 412, height: 915 });
      await p.waitForTimeout(700);
      await p.go(scene, { gymnastId: 'g1' });
      await p.setViewportSize({ width: 412, height: 732 });
      await p.waitForTimeout(1200);
      await p.settle(scene);
      if (['Vault', 'Beam'].includes(scene)) await p.begin(); // behind the start card they wait
      await p.waitForTimeout(700);
      const at = await p.x(`return [${low}, x.cameras.main.scrollY+x.cameras.main.height]`);
      ok(`sidebyside: ${scene} follows a lower screen`, at[0] <= at[1], at.map(Math.round));
    }
    // Lower while a pop-up is open: the list behind it can still be scrolled afterwards.
    await p.setViewportSize({ width: 412, height: 915 });
    await p.waitForTimeout(700);
    await p.go('Shop');
    await p.press('Kläder', 900);
    await p.press('Jultröja', 1000);
    await p.setViewportSize({ width: 412, height: 700 });
    await p.waitForTimeout(700);
    await p.x('x.goBack()');
    await p.waitForTimeout(700);
    await p.drag(360, 1000, 360, 600);
    const far = await p.x('return x.list.offset');
    ok('sidebyside: the list in Butiken scrolls after that', far > 200, far);
  },
  // The dusk at Fest is never over anyone, also not on a sofa she has put behind a flat thing.
  dusk: async (open) => {
    const p = await open('Clubhouse', 0, (s) => {
      s.furniture.push({ uid: 'dusk', def: 'club_petbed', x: 300, y: 1010 });
      s.furniture.push({ uid: 'dusk2', def: 'club_sofa', x: 260, y: 950 });
    });
    const n = await p.x(`const sofa=x.items().find(o=>/sofa/.test(o.getData('def')||''));
      const b=x.items().find(o=>o.getData('id')==='furn:dusk');const g=x.items().find(o=>o.getData('id')==='gymnast:g1');
      if(!sofa||!b||!g)return 0;b.setPosition(sofa.x+60,sofa.y+50);g.setPosition(sofa.x,sofa.y-sofa.displayHeight*0.4);
      x.letDown([b]);x.letDown([g]);x.landAll();x.sortByDepth();x.layer(sofa,-1);return sofa.depth<9999?1:2`);
    ok('dusk: the sofa is behind the basket', n === 1, n);
    await p.press('Fest');
    await p.waitForTimeout(900);
    const dark = await p.x(`const d=x.party.getData('lights').depth;
      return x.items().filter(o=>o.depth<=d).map(o=>o.getData('id'))`);
    ok('dusk: nobody and nothing in the room is dark', !dark.length, dark);
    await p.screenshot({ path: OUT + 'dusk.png' });
    await p.press('Stoppa');
  },
  // Many quick changes in Garderob: pictures of an older look are let go, and nobody says the net is gone.
  quickundo: async (open) => {
    const p = await open(
      'Wardrobe',
      { gymnastId: 'g1', occasion: 'vardag', mode: 'clothes' },
      (s) => {
        s.owned = JSON.parse(readFileSync('public/assets/manifest.json', 'utf8'))
          .assets.filter((a) => a.file.startsWith('wardrobe/'))
          .map((a) => a.id);
      },
    );
    const said = await p.x(`return (async()=>{
      const wait=(ms)=>new Promise((r)=>setTimeout(r,ms));const out=new Set();const all=x.items;
      const some=all.filter((i)=>/^(dress|leotard|tshirt|top|jacket|shoes|jeans|leggings|skirt|boots|hoodie|sweater)_/.test(i.id)).slice(0,24);
      const look=()=>x.children.list.forEach((o)=>(o.list||[]).forEach((t)=>t.text&&/internet/.test(t.text)&&out.add(t.text)));
      for(let k=0;k<3;k++)for(const i of some){x.wear(i);await wait(40);look()}
      for(let i=0;i<20;i++){await wait(150);look()}
      return [some.length,[...out]]})()`);
    ok('quickundo: the net is there', said[0] > 10 && !said[1].length, said);
  },
  // Gymnasts do not go in the box: let go there she lands where all of her is seen.
  overbox: async (open) => {
    const p = await open('Clubhouse', 0, (s) => (s.clubhouse.pets = {}));
    await p.tap(360, 1240);
    const [x, y] = await p.x(`const o=x.items().find(o=>o.getData('id')==='gymnast:g1');
      x.lookTo(o.x);return[o.x-x.cameras.main.scrollX,o.y]`);
    await p.waitForTimeout(500);
    await p.drag(x, y, 610, 90);
    await p.waitForTimeout(700);
    const [right, arrow] = await p.x(`const o=x.items().find(o=>o.getData('id')==='gymnast:g1');
      const a=x.arrows.filter(a=>a.visible).map(a=>a.x-55);
      return[x.drawnRect(o).right-x.cameras.main.scrollX,Math.max(...a)]`);
    ok('overbox: she lands beside the arrow', right <= arrow, [right, arrow].map(Math.round));
    await p.screenshot({ path: OUT + 'overbox.png' });
  },
  // Leggings go under a leotard on its own, and over it when a top or a jacket hides the rest of it.
  leggings: async (open) => {
    const look = (more) => (s) =>
      (s.gymnasts[0].looks = {
        vardag: {
          onepiece: { item: 'leotard_basic' },
          bottoms: { item: 'leggings_basic' },
          ...more,
        },
      });
    const over = async (more) => {
      const p = await open('Wardrobe', { gymnastId: 'g1', occasion: 'vardag' }, look(more));
      await p.waitForTimeout(1000);
      const order = await p.x(`const r=[];const w=(o)=>{for(const c of o.list||[]){
        const k=c.texture?.key;if(k&&c.displayHeight>500)r.push(k.split('@')[0]);w(c)}};w(x.children);return r`);
      await p.rest();
      return order.lastIndexOf('leggings_basic') > order.lastIndexOf('leotard_basic');
    };
    ok('leggings: under a leotard on its own', !(await over({})));
    ok('leggings: over it with a T-shirt', await over({ tops: { item: 'tshirt_basic' } }));
    ok('leggings: over it with a jacket', await over({ outerwear: { item: 'jacket_track' } }));
  },
  // Two thumbs that lift together on two doors: she goes to one place, not to both at once.
  twodoors: async () => {
    const context = await browser.newContext({
      viewport: { width: 412, height: 915 },
      hasTouch: true,
      isMobile: true,
    });
    await context.addInitScript((v) => {
      localStorage['aleaspel.save'] ??= v;
    }, JSON.stringify(oldSave()));
    const page = await context.newPage();
    await page.goto(`${url}?debug`);
    await ready(page, 'MainMenu');
    await page.waitForTimeout(800);
    const fingers = await context.newCDPSession(page);
    const send = (type, spots) =>
      fingers.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: spots.map(([x, y], id) => ({ x: x * SCALE, y: y * SCALE, id })),
      });
    const places = () =>
      page.evaluate(() => window.__game.scene.getScenes(true).map((s) => s.scene.key));
    const both = async (rule, ...words) => {
      // Where the words are, or the back arrow, on the screen in design units.
      const spots = await inScene(
        page,
        `const cam=x.cameras.main;return ${JSON.stringify(words)}.map((w)=>{let r=[75,75];
        const walk=(o)=>{for(const c of o.list||[]){if(c.text===w){const m=c.getWorldTransformMatrix();r=[m.tx,m.ty]}walk(c)}};
        walk(x.children);return[r[0],r[1]-cam.scrollY]})`,
      );
      for (const together of [true, false]) {
        const from = (await places())[0];
        await send('touchStart', spots);
        await page.waitForTimeout(120);
        if (!together) await send('touchEnd', [spots[0]]);
        await send('touchEnd', []);
        await page.waitForTimeout(2500);
        const at = await places();
        ok(`twodoors: ${rule}`, at.length === 1 && at[0] !== from, at.join());
        await toScene(page, from);
        await page.waitForTimeout(900);
      }
    };
    await both('two places in the menu', 'Gym', 'Hus');
    await toScene(page, 'Home');
    await page.waitForTimeout(900);
    await both('back and the room next door', '', 'Lagrum');
    await context.close();
  },
  // A phone on its side in the browser: a sign, and the game waits.
  sideways: async () => {
    const context = await browser.newContext({
      viewport: { width: 412, height: 915 },
      hasTouch: true,
      isMobile: true,
    });
    const page = await context.newPage();
    await page.goto(`${url}?debug`);
    await ready(page, 'MainMenu');
    const now = async (width, height) => {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(700);
      return page.evaluate(() =>
        [window.__game.isPaused, getComputedStyle(document.getElementById('turn')).display].join(),
      );
    };
    ok('sideways: a sign, and the game waits', (await now(915, 412)) === 'true,flex');
    ok('sideways: goes on when it stands again', (await now(412, 915)) === 'false,none');
    // Upright, but the page is low (a keyboard, half the screen): no sign.
    await page.evaluate(() =>
      Object.defineProperty(screen.orientation, 'type', { get: () => 'portrait-primary' }),
    );
    ok('sideways: not for a low page on an upright phone', (await now(412, 400)) === 'false,none');
    await context.close();
  },
  // Lip colour takes the shape of an open mouth by itself; those shapes are nothing to choose. And
  // the brim of the sun hat is drawn behind her, never over her face.
  lipshape: async (open) => {
    const dress = (s) => {
      s.gymnasts[0].outfit.mouth = { item: 'mouth_open' };
      const look = ((s.gymnasts[0].looks ??= {}).vardag ??= {});
      look.acc_head = { item: 'hat_sun', tint: 0xffd84d };
      look.lips = { item: 'lips_gloss', tint: 0xc02060 };
    };
    const p = await open('Makeup', { gymnastId: 'g1' }, dress);
    await p.press('Läppar', 700);
    const keys = `const r=[];const w=(o)=>{for(const c of o.list||[]){if(c.texture)r.push(c.texture.key);w(c)}};`;
    const seen = await p.x(`${keys}w(x.children);return r`);
    const shapes = (list) => [...new Set(list.filter((k) => /^thumb.*lips_/.test(k)))];
    ok('lipshape: no choice that changes nothing', !shapes(seen).length, shapes(seen));
    ok(
      'lipshape: the colour goes round her open mouth',
      seen.some((k) => k.includes('lips_on_open')),
      seen.filter((k) => k.includes('lips')),
    );
    const closed = await open('Makeup', { gymnastId: 'g1' });
    await closed.press('Läppar', 700);
    const two = shapes(await closed.x(`${keys}w(x.children);return r`));
    ok('lipshape: gloss and heart on a closed mouth', two.length === 2, two);
    const q = await open('Wardrobe', { gymnastId: 'g1' }, dress);
    const her = await q.x(`${keys}w(x.view);return r`);
    const at = (id) => her.findIndex((k) => k.includes(id));
    ok('lipshape: the sun hat behind her', at('hat_sun') === 0 && at('hat_sun_front') > 1, her);
  },
  // Djur opens with the pet she looked at last, also after a visit from a room.
  samepet: async (open) => {
    const p = await open('Pets', {}, (s) => {
      s.pets = ['cat', 'dog', 'rabbit'].map((species, i) => ({
        ...s.pets[0],
        id: 'q' + i,
        species,
      }));
    });
    await p.go('Pets', { petId: 'q1' });
    ok('pets: opens with the one from the room', (await p.x('return x.index')) === 1);
    await p.x('x.index = 2');
    await p.go('MainMenu');
    await p.x("x.scene.start('Pets')");
    await p.settle('Pets');
    ok('pets: ...and then with the one she left', (await p.x('return x.index')) === 2);
  },
  // Off to win medals for something far down in Butiken, and back to the same place.
  shopplace: async (open) => {
    const p = await open('Shop', {}, (s) => (s.medals = 0));
    await p.waitForTimeout(400);
    await p.x('x.list.offset = 700');
    await p.tap(180, 800, 900);
    await p.press('Vinn medaljer', 200);
    await p.settle('Gym');
    await p.x('x.goBack()');
    await p.settle('Shop');
    ok('shop: back at the same place', (await p.x('return x.list.offset')) === 700);
    // The same after a trip to where a thing she has is.
    await p.go('Shop');
    await p.x(`x.list.offset=400;x.goTo({id:'plant',kind:'furniture'})`);
    await p.waitForTimeout(1500);
    await p.x('x.goBack()');
    await p.settle('Shop');
    ok('shop: the same after Gå dit', (await p.x('return x.list.offset')) === 400);
    await p.x(`x.list.offset=400;x.goTo({id:'plant',kind:'furniture'})`);
    await p.waitForTimeout(1500);
    await p.go('MainMenu');
    await p.go('Shop');
    ok('shop: from the menu it starts at the top', (await p.x('return x.list.offset')) === 0);
  },
  // The phone refuses to save: she is told at once and in the menu, and it is saved when it can be.
  fullphone: async (open) => {
    const p = await open('Home');
    await p.evaluate(() => {
      Storage.prototype.setItem0 = Storage.prototype.setItem;
      Storage.prototype.setItem = () => {
        throw new Error('full');
      };
      window.__save.update((d) => (d.medals += 7));
    });
    const told = async () => (await p.said()).some((s) => s.includes('går inte att spara'));
    ok('full phone: she is told', await told());
    await p.x('x.goBack()');
    await p.settle('MainMenu');
    ok('full phone: ...and in the menu', await told());
    await p.evaluate(() => (Storage.prototype.setItem = Storage.prototype.setItem0));
    await p.x(`x.scene.start('Shop')`);
    await p.settle('Shop');
    const kept = await p.evaluate(() => window.__save.get().medals);
    ok('full phone: saved in the next place', (await p.save()).medals === kept, kept);
    await p.x('x.goBack()');
    await p.settle('MainMenu');
    ok('full phone: ...and no more words', !(await told()));
    // Djur saves while it opens.
    await p.evaluate(() => {
      Storage.prototype.setItem = () => {
        throw new Error('full');
      };
    });
    await p.x(`x.scene.start('Pets')`);
    await p.settle('Pets');
    ok('full phone: told when Djur opens', await told());
  },
  // Two fingers on a button: the first to lift presses it, once.
  twofingers: async (open) => {
    const p = await open('Home');
    for (const first of [1, 2]) {
      const n = await p.x(`let n=0;const b=x.__b=x.children.list.length;
        const find=(o)=>(o.list||[]).flatMap((c)=>[c,...find(c)]);
        const c=find(x.children).find((o)=>o.text==='Låda');let q=c;while(q&&!q.input)q=q.parentContainer;
        const open0=x.openStorage;
        const P=(id)=>({id,downTime:performance.now()+1e4,wasCanceled:false,event:{}});const a=P(1),z=P(2);
        const before=q.listenerCount('pointerup');
        q.emit('pointerdown',a);q.emit('pointerdown',z);
        const one=${first}===1?a:z, two=${first}===1?z:a;
        const was=x.children.list.length;q.emit('pointerup',one);const mid=x.children.list.length;
        q.emit('pointerup',two);return [mid>was,x.children.list.length===mid,before]`);
      ok(`two fingers: finger ${first} first presses once`, n[0] && n[1], n);
      await p.x('x.goBack()');
      await p.waitForTimeout(500);
    }
  },
  // The Christmas pile is gone after the last day: said the days before.
  lastday: async (open) => {
    for (const [day, says] of [
      ['2027-01-02', 'Tryck på paketet!'],
      ['2027-01-05', 'Öppna senast 6 januari!'],
    ]) {
      const p = await open('MainMenu', {}, (s) => (s.gifts = { claimed: day }));
      await p.clock.setFixedTime(new Date(`${day}T12:00:00`));
      await p.x(`x.scene.start('Gift')`);
      await p.settle('Gift');
      const said = (await p.said()).filter((s) => s.includes('paket') || s.includes('Öppna'));
      ok(`presents: ${day}`, said.join(' ').includes(says), said);
    }
  },
  // Klä om during the party opens the party clothes, and the room opens where the active girl is.
  dressparty: async (open) => {
    const p = await open('Clubhouse', {}, (s) => (s.activeGymnastId = 'g2'));
    await p.waitForTimeout(500);
    const seen = await p.x(`const o=x.items().find((i)=>i.getData('id')==='gymnast:g2');
      return o.x-x.cameras.main.scrollX`);
    ok('room: opens where she is', seen > 90 && seen < 645, seen);
    await p.x('x.toggleParty()');
    ok('party: Klä om is for Fest', (await p.x('return x.look')) === 'fest');
    await p.x('x.toggleParty()');
    ok('party: ...and Vardag after it', (await p.x('return x.look')) === 'vardag');
  },
  // She leaves the party just as the dancer is made ready for a pose: the game once froze for good.
  party: async (start) => {
    const p = await start('Clubhouse');
    for (let i = 0; i < 3; i++) {
      await p.go('Clubhouse');
      await p.x(`x.toggleParty();
        const t = performance.now();
        const wait = setInterval(() => {
          const v = x.gymnasts[0]?.();
          if (!(v?.rigReady && !v.rig) && performance.now() - t < 6000) return;
          clearInterval(wait);
          window.__left = !v?.rig;
          x.scene.start('MainMenu');
        }, 1);`);
      await p.waitForFunction(() => window.__left !== undefined, null, { timeout: 15000 });
      await p.waitForTimeout(2500);
      const answer = await Promise.race([
        p.scene(),
        new Promise((done) => setTimeout(() => done('frozen'), 8000)),
      ]);
      ok('party: leaving it in the middle does not stop the game', answer === 'MainMenu', answer);
      if (answer === 'frozen') process.exit(1); // the page can not even be closed
      ok('party: left while the pose was made', await p.evaluate(() => window.__left));
      await p.evaluate(() => delete window.__left);
    }
  },
};

const jobs = Object.entries(TESTS).filter(([name]) => only.test(name));
await inParallel(jobs, 2, async ([name, test]) => {
  const job = {};
  try {
    await test((...a) => start(job, ...a));
  } catch (e) {
    ok('script ' + name, false, e.message.split('\n')[0]);
  }
  await job.close?.();
});
await browser.close();
stop();
console.log(failed ? failed + ' FAILED' : 'ALL OK');
process.exitCode = failed ? 1 : 0;
