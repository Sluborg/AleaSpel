import Phaser from 'phaser';
import type { GameKind } from '../../data/petActivities';
import { Sound } from '../../services/Sound';
import type { PetView } from '../../ui/PetView';
import { artImage, hasArt } from '../../ui/art';
import { tileShape } from '../../ui/Panel';
import type { Spark } from '../../ui/effects';
import { iconText } from '../../ui/IconText';
import { isTap, onTap } from '../../ui/tap';

// Toy art from the manifest (Visuals), or the placeholder shape when the id is missing.
function toy(
  scene: Phaser.Scene,
  key: string,
  x: number,
  y: number,
  w: number,
  h: number,
  fallback: () => Phaser.GameObjects.Shape,
): Phaser.GameObjects.Image | Phaser.GameObjects.Shape {
  return hasArt(scene, key) ? artImage(scene, x, y, key, w, h) : fallback();
}

// Each pet game is a small interaction. It calls finish() once when done and returns a cleanup.
export interface GameContext {
  scene: Phaser.Scene;
  pet: PetView;
  name: string;
  home: { x: number; y: number };
  floorY: number;
  width: number;
  add: (obj: Phaser.GameObjects.GameObject) => void;
  hint: (text: string) => void;
  sparkle: (x: number, y: number, kind: Spark, count?: number) => void;
  finish: () => void;
}

type Runner = (ctx: GameContext) => () => void;

const text = (scene: Phaser.Scene, x: number, y: number, s: string, size = 44) =>
  iconText(scene, x, y, s, { size, pill: true }).setDepth(45);

// How far she has come, beside the title: lower down it would lie over a pet that jumps or runs.
const count = (ctx: GameContext, s: string) => text(ctx.scene, ctx.width - 96, 79, s, 36);

const hop = (ctx: GameContext, height = 70, onDone?: () => void) =>
  ctx.scene.tweens.add({
    targets: ctx.pet,
    y: ctx.home.y - height,
    duration: 220,
    yoyo: true,
    ease: 'Quad.out',
    onComplete: () => onDone?.(),
  });

const spin = (ctx: GameContext, onDone?: () => void) =>
  ctx.scene.tweens.add({
    targets: ctx.pet,
    angle: 360,
    y: ctx.home.y - 90,
    duration: 700,
    yoyo: false,
    ease: 'Sine.inOut',
    onComplete: () => {
      ctx.pet.setAngle(0);
      ctx.scene.tweens.add({
        targets: ctx.pet,
        y: ctx.home.y,
        duration: 250,
        ease: 'Bounce.out',
        onComplete: () => onDone?.(),
      });
    },
  });

// The last jump of a game: the hint goes first, else her ears would go behind it.
const won = (ctx: GameContext) => {
  ctx.hint('');
  return ctx.finish;
};

// How far aside the pet may run: all of it stays in the picture.
const inside = (ctx: GameContext, x: number) => Phaser.Math.Clamp(x, 215, ctx.width - 215);

// Boll: drag the ball and let go, or just tap it, and the pet runs and jumps for it. Three throws.
const ball: Runner = (ctx) => {
  ctx.hint('Dra bollen och släpp!');
  const b = toy(ctx.scene, 'icon_pet_ball', 150, ctx.floorY - 20, 90, 90, () =>
    ctx.scene.add.circle(150, ctx.floorY - 20, 36, 0xff4f7b).setStrokeStyle(6, 0xffffff),
  ).setDepth(35);
  ctx.add(b);
  b.setInteractive({ draggable: true, useHandCursor: true });
  let throws = 0;
  const counter = count(ctx, '0 / 3');
  ctx.add(counter);
  let from = b.x;
  b.on('dragstart', () => (from = b.x));
  b.on('drag', (_p: Phaser.Input.Pointer, x: number, y: number) => b.setPosition(x, y));
  b.on('dragend', () => {
    ctx.scene.input.setDraggable(b, false); // until the pet is back
    ctx.hint(''); // she knows how now, and the pet jumps up there
    // Let go near the pet: the ball rolls on to that side, so there is always a chase.
    let tx = Phaser.Math.Clamp(b.x, 120, ctx.width - 120);
    if (Math.abs(tx - ctx.pet.x) < 180) tx = b.x >= ctx.pet.x ? ctx.width - 140 : 140;
    // Only tapped: it rolls over to the other side.
    if (Math.abs(b.x - from) < 30) tx = b.x > ctx.width / 2 ? 140 : ctx.width - 140;
    ctx.scene.tweens.add({
      targets: b,
      x: tx,
      y: ctx.floorY - 20,
      angle: b.angle + (tx > b.x ? 360 : -360),
      duration: 450,
      ease: 'Bounce.out',
    });
    // She sees it at once: a "!" and little running hops on the way.
    ctx.sparkle(ctx.pet.x, ctx.home.y - 140, 'star', 1);
    ctx.scene.tweens.add({
      targets: ctx.pet,
      y: ctx.home.y - 25,
      duration: 110,
      yoyo: true,
      repeat: 2,
    });
    ctx.scene.tweens.add({
      targets: ctx.pet,
      x: inside(ctx, tx),
      duration: 650,
      ease: 'Sine.inOut',
      onComplete: () =>
        hop(ctx, 90, () => {
          ctx.sparkle(ctx.pet.x, ctx.home.y - 120, 'star', 2);
          throws++;
          counter.setText(`${throws} / 3`);
          ctx.scene.tweens.add({
            targets: ctx.pet,
            x: ctx.home.x,
            duration: 450,
            delay: 150,
            onComplete: () => {
              if (throws >= 3) ctx.finish();
              else ctx.scene.input.setDraggable(b);
            },
          });
        }),
    });
  });
  return () => {
    counter.destroy();
    b.destroy();
  };
};

// Hopplek: tap the pet quickly 6 times within 4 seconds of the first tap, then it does a big spin
// jump. Too slow: it jumps anyway.
const tapfast: Runner = (ctx) => {
  ctx.hint(`Tryck snabbt på ${ctx.name}!`);
  let taps = 0;
  let done = false;
  const counter = count(ctx, '0 / 6');
  ctx.add(counter);
  let timer: Phaser.Time.TimerEvent | undefined;
  // Down and up again, however quick she is: always from its own height.
  const tall = ctx.pet.scaleY;
  let squash: Phaser.Tweens.Tween | undefined;
  const rise = () => {
    squash?.remove();
    ctx.pet.scaleY = tall;
  };
  const patted = (p: Phaser.Input.Pointer) => {
    if (done || !isTap(p)) return; // the second of two quick taps on Hopplek is no pat
    timer ??= ctx.scene.time.delayedCall(4000, end);
    taps++;
    counter.setText(`${taps} / 6`);
    rise();
    squash = ctx.scene.tweens.add({
      targets: ctx.pet,
      scaleY: tall * 0.9,
      duration: 60,
      yoyo: true,
    });
    if (taps >= 6) end();
  };
  const end = () => {
    if (done) return;
    done = true;
    counter.setText('Hopp!');
    rise();
    spin(ctx, won(ctx));
  };
  ctx.pet.on('pointerdown', patted);
  return () => {
    ctx.pet.off('pointerdown', patted);
    timer?.remove();
    counter.destroy();
  };
};

// Trick: tap the arrow that shines, and the pet hops that way. Three hops, then a spin.
const pattern: Runner = (ctx) => {
  ctx.hint('Tryck på pilarna!');
  const ways = [
    { angle: 90, x: 0, y: -90 }, // up (the painted arrow points left)
    { angle: 180, x: 85, y: -45 },
    { angle: -90, x: 0, y: 40 },
    { angle: 0, x: -85, y: -45 },
  ];
  const seq = [0, 1, 2].map(() => Phaser.Utils.Array.GetRandom(ways));
  let step = 0;
  let pulse: Phaser.Tweens.Tween | undefined;
  const next = () => {
    pulse?.remove();
    pulse = undefined;
    arrows.forEach((a, i) => {
      ctx.scene.tweens.killTweensOf(a);
      a.setScale(1)
        .setAngle(0)
        .setAlpha(i <= step ? 1 : 0.55);
    });
    if (arrows[step])
      pulse = ctx.scene.tweens.add({
        targets: arrows[step],
        scale: 1.1,
        duration: 380,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.inOut',
      });
  };
  const arrows = seq.map((way, i) => {
    const a = ctx.scene.add.container(ctx.width / 2 + (i - 1) * 156, 920, [
      tileShape(ctx.scene, 0, 0, 136, 136, { shadow: true }),
      artImage(ctx.scene, 0, 0, 'icon_back', 90, 90).setAngle(way.angle),
    ]);
    a.setSize(150, 150).setInteractive({ useHandCursor: true });
    a.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (i < step || !isTap(p)) return;
      if (i > step) {
        // Not its turn: it shakes its head, and the right one goes on calling.
        Sound.play('almost');
        ctx.scene.tweens.killTweensOf(a);
        a.setAngle(0);
        ctx.scene.tweens.add({ targets: a, angle: 6, duration: 60, yoyo: true, repeat: 2 });
        return;
      }
      a.add(artImage(ctx.scene, 48, -48, 'icon_check', 54, 54));
      ctx.hint(''); // she knows how now, and it jumps up there
      step++;
      next();
      ctx.scene.tweens.killTweensOf(ctx.pet);
      ctx.pet.setPosition(ctx.home.x, ctx.home.y);
      ctx.scene.tweens.add({
        targets: ctx.pet,
        x: ctx.home.x + way.x,
        y: ctx.home.y + way.y,
        duration: 200,
        yoyo: true,
        ease: 'Quad.out',
        onComplete: () => step === seq.length && i === seq.length - 1 && spin(ctx, won(ctx)),
      });
    });
    ctx.add(a);
    return a;
  });
  next();
  return () => {
    pulse?.remove();
    arrows.forEach((a) => a.destroy());
  };
};

// Balans: hold the finger on the pet for 2.5 seconds while it balances on a plank.
const hold: Runner = (ctx) => {
  ctx.hint(`Håll fingret på ${ctx.name}!`);
  const plank = toy(ctx.scene, 'toy_plank', ctx.home.x, ctx.floorY - 24, 420, 105, () =>
    ctx.scene.add.rectangle(ctx.home.x, ctx.floorY - 10, 380, 26, 0xb07a4a),
  );
  // Fills up around the pet while she holds.
  const ring = ctx.scene.add.graphics();
  ctx.add(ring);
  ctx.add(plank);
  // Under its paws: it stands on the plank.
  const layer = plank.parentContainer as Phaser.GameObjects.Container | null;
  layer?.moveBelow<Phaser.GameObjects.GameObject>(plank, ctx.pet);
  layer?.moveBelow<Phaser.GameObjects.GameObject>(ring, plank);
  ctx.pet.y = ctx.home.y - 38;
  const wobble = ctx.scene.tweens.add({
    targets: ctx.pet,
    angle: { from: -8, to: 8 },
    duration: 500,
    yoyo: true,
    repeat: -1,
    ease: 'Sine.inOut',
  });
  let held = 0; // ms
  let last = ctx.scene.time.now;
  const fingers = new Set<Phaser.Input.Pointer>(); // those that hold the pet
  let finished = false;
  const down = (p: Phaser.Input.Pointer) => fingers.add(p);
  const up = (p: Phaser.Input.Pointer) => fingers.delete(p);
  ctx.pet.on('pointerdown', down);
  ctx.scene.input.on('pointerup', up);
  const tick = ctx.scene.time.addEvent({
    delay: 50,
    loop: true,
    callback: () => {
      if (finished) return;
      const holding = [...fingers].some((p) => p.isDown);
      // By the clock, not by the picture: a slow phone draws fewer of them.
      const ms = Math.min(250, ctx.scene.time.now - last);
      last = ctx.scene.time.now;
      held = holding ? held + ms : Math.max(0, held - ms / 2);
      ring.clear().lineStyle(26, 0xffffff).strokeCircle(ctx.pet.x, ctx.pet.y, 228);
      if (held)
        ring
          .lineStyle(18, 0x5cc36a, 1)
          .beginPath()
          .arc(
            ctx.pet.x,
            ctx.pet.y,
            228,
            -Math.PI / 2,
            -Math.PI / 2 + (Math.PI * 2 * Math.min(held, 2500)) / 2500,
          )
          .strokePath();
      if (held >= 2500) {
        finished = true;
        wobble.stop();
        ctx.pet.setAngle(0);
        hop(ctx, 80, won(ctx));
      }
    },
  });
  return () => {
    ctx.pet.off('pointerdown', down);
    ctx.scene.input.off('pointerup', up);
    tick.remove();
    wobble.stop();
    ctx.pet.setAngle(0);
  };
};

// Magkli: draw circles on the pet's belly.
const rub: Runner = (ctx) => {
  ctx.hint('Rita cirklar på magen!');
  let dist = 0;
  let total = 0;
  // Where each finger was: a thumb that holds the phone does not disturb the one that rubs.
  const was = new Map<Phaser.Input.Pointer, Phaser.Math.Vector2>();
  const move = (p: Phaser.Input.Pointer) => {
    const onBelly =
      Math.abs(p.x - ctx.home.x) < 130 && p.worldY > ctx.home.y - 20 && p.worldY < ctx.home.y + 180;
    if (!p.isDown || !onBelly) return void was.delete(p);
    const last = was.get(p);
    if (last) {
      const d = Phaser.Math.Distance.Between(p.x, p.worldY, last.x, last.y);
      dist += d;
      total += d;
    }
    was.set(p, new Phaser.Math.Vector2(p.x, p.worldY));
    if (dist > 250) {
      dist = 0;
      // Beside the pet: over the belly they rise in front of its eyes.
      const side = p.x < ctx.home.x ? -1 : 1;
      ctx.sparkle(ctx.home.x + side * 185, p.worldY - 40, 'heart', 1);
      ctx.scene.tweens.add({
        targets: ctx.pet,
        angle: { from: -4, to: 4 },
        duration: 80,
        yoyo: true,
        onComplete: () => ctx.pet.setAngle(0),
      });
    }
    if (total > 1000) {
      total = -1e9;
      hop(ctx, 50, won(ctx));
    }
  };
  ctx.scene.input.on('pointermove', move);
  return () => ctx.scene.input.off('pointermove', move);
};

// Kurragömma: the pet hides in one of three boxes. Find it.
const hide: Runner = (ctx) => {
  ctx.hint(`Var gömmer sig ${ctx.name}?`);
  ctx.pet.setVisible(false);
  const right = Phaser.Math.Between(0, 2);
  let found = false;
  let empty: Phaser.GameObjects.GameObject | undefined;
  const boxes = [0, 1, 2].map((i) => {
    const x = ctx.width / 2 + (i - 1) * 200;
    const box = toy(ctx.scene, 'toy_box', x, ctx.floorY - 90, 190, 190, () =>
      ctx.scene.add.rectangle(x, ctx.floorY - 80, 160, 150, 0xc9955e).setStrokeStyle(6, 0x8a5a36),
    ).setDepth(20);
    box.setInteractive({ useHandCursor: true });
    onTap(box, () => {
      if (found) return;
      if (i === right) {
        found = true;
        ctx.hint('');
        empty?.destroy();
        // As small as its box at first: it grows as it jumps out.
        const { scale } = ctx.pet;
        ctx.pet.setPosition(x, ctx.home.y).setScale(scale * 0.55);
        ctx.pet.setVisible(true);
        ctx.scene.tweens.add({ targets: ctx.pet, scale, duration: 350, ease: 'Sine.in' });
        ctx.scene.tweens.add({ targets: box, y: box.y + 200, alpha: 0, duration: 400 });
        // The empty ones make room, else they stand in front of the pet.
        ctx.scene.tweens.add({ targets: boxes.filter((b) => b !== box), alpha: 0, duration: 300 });
        hop(ctx, 100, () =>
          ctx.scene.tweens.add({
            targets: ctx.pet,
            x: ctx.home.x,
            duration: 400,
            onComplete: ctx.finish,
          }),
        );
      } else {
        empty?.destroy();
        const t = (empty = text(ctx.scene, x, ctx.floorY - 200, 'Tomt!', 34));
        ctx.add(t);
        ctx.scene.time.delayedCall(800, () => t.destroy());
        ctx.scene.tweens.add({
          targets: box,
          angle: { from: -6, to: 6 },
          duration: 70,
          yoyo: true,
          repeat: 2,
          onComplete: () => box.setAngle(0),
        });
      }
    });
    ctx.add(box);
    return box;
  });
  return () => {
    boxes.forEach((b) => b.destroy());
    ctx.pet.setVisible(true);
  };
};

// Fånga musen: a toy mouse scurries across the floor, tap it before it escapes. Four catches.
const mouse: Runner = (ctx) => {
  ctx.hint('Tryck på musen!');
  let caught = 0;
  let running: Phaser.Tweens.Tween | null = null;
  const m = toy(ctx.scene, 'icon_pet_mouse', -80, ctx.floorY - 30, 110, 110, () =>
    ctx.scene.add.ellipse(-80, ctx.floorY - 30, 80, 50, 0x9a9a9a),
  ).setDepth(35);
  ctx.add(m);
  // It runs, so a tap close by counts too.
  const { width: w, height: h } = m;
  m.setInteractive({
    hitArea: new Phaser.Geom.Rectangle(-w * 0.4, -h * 0.4, w * 1.8, h * 1.8),
    hitAreaCallback: Phaser.Geom.Rectangle.Contains,
    useHandCursor: true,
  });
  const counter = count(ctx, '0 / 4');
  ctx.add(counter);
  const run = () => {
    const fromLeft = Math.random() < 0.5;
    m.setPosition(fromLeft ? -80 : ctx.width + 80, ctx.floorY - 30 - Phaser.Math.Between(0, 60));
    if (m instanceof Phaser.GameObjects.Image) m.setFlipX(fromLeft);
    running = ctx.scene.tweens.add({
      targets: m,
      x: fromLeft ? ctx.width + 80 : -80,
      duration: Phaser.Math.Between(1300, 1900),
      onComplete: () => {
        // Away it went: the pet looks after it.
        ctx.scene.tweens.add({
          targets: ctx.pet,
          x: ctx.home.x + (fromLeft ? 45 : -45),
          duration: 180,
          yoyo: true,
        });
        ctx.scene.time.delayedCall(400, run);
      },
    });
  };
  m.on('pointerdown', () => {
    if (!running?.isPlaying()) return; // caught already
    running.stop();
    caught++;
    ctx.hint('');
    counter.setText(`${caught} / 4`);
    ctx.sparkle(m.x, m.y - 40, 'star', 2);
    ctx.scene.tweens.add({ targets: ctx.pet, x: inside(ctx, m.x), duration: 250, yoyo: true });
    hop(ctx, 60);
    if (caught >= 4) ctx.scene.time.delayedCall(600, ctx.finish);
    else ctx.scene.time.delayedCall(500, run);
  });
  run();
  return () => {
    running?.stop();
    counter.destroy();
    m.destroy();
  };
};

// Frisbee: tap anywhere to throw. It flies in an arc, comes in from the side to the pet's mouth
// (never across its eyes), and the pet carries it home.
const frisbee: Runner = (ctx) => {
  const { scene, pet } = ctx;
  ctx.hint('Tryck för att kasta!');
  let throws = 0;
  const counter = count(ctx, '0 / 3');
  ctx.add(counter);
  let flying = false;
  const start = { x: 120, y: ctx.floorY - 200 };
  const f = toy(scene, 'icon_pet_frisbee', start.x, start.y, 120, 120, () =>
    scene.add.ellipse(start.x, start.y, 100, 40, 0xff9f40),
  ).setDepth(35);
  ctx.add(f);
  const zone = scene.add.zone(ctx.width / 2, ctx.floorY - 300, ctx.width, 700).setInteractive();
  ctx.add(zone);
  // 0 in her hand, 1 in the pet's mouth: its edge between the lips, the rest below.
  const way = { p: 0 };
  const follow = () => {
    if (!flying) return;
    const m = pet.mouth();
    const q = Math.min(1, way.p / 0.7);
    f.setPosition(
      Phaser.Math.Linear(start.x, m.x, way.p),
      Phaser.Math.Linear(start.y, m.y + 32, q) - 230 * Math.sin(Math.PI * q),
    );
  };
  scene.events.on('postupdate', follow);
  const home = () => {
    flying = false;
    scene.tweens.add({
      targets: f,
      ...start,
      angle: 0,
      duration: 400,
      onComplete: () => {
        way.p = 0;
        if (throws >= 3) return ctx.finish();
        ready = true;
        ctx.hint('Tryck för att kasta!');
      },
    });
  };
  let ready = true;
  zone.on('pointerdown', (p: Phaser.Input.Pointer) => {
    if (!ready || !isTap(p)) return;
    ready = false;
    flying = true;
    ctx.hint('');
    const tx = inside(ctx, Phaser.Math.Between(ctx.width / 2, ctx.width - 120));
    scene.tweens.add({ targets: f, angle: 720, duration: 820 });
    scene.tweens.add({ targets: way, p: 1, duration: 820 });
    scene.tweens.add({
      targets: pet,
      x: tx,
      duration: 550,
      delay: 50,
      onComplete: () =>
        hop(ctx, 140, () => {
          ctx.sparkle(tx, ctx.home.y - 160, 'star', 2);
          throws++;
          counter.setText(`${throws} / 3`);
          scene.tweens.add({
            targets: pet,
            x: ctx.home.x,
            duration: 450,
            delay: 150,
            onComplete: home,
          });
        }),
    });
  });
  return () => {
    scene.events.off('postupdate', follow);
    counter.destroy();
    f.destroy();
    zone.destroy();
  };
};

// Bubblor: soap bubbles float up past the pet; tap them to pop and the pet jumps for joy.
// Six pops; bubbles that float away come back as new ones.
const bubbles: Runner = (ctx) => {
  ctx.hint('Tryck på bubblorna!');
  const goal = 6;
  let popped = 0;
  let blown = 0;
  let done = false;
  const counter = count(ctx, `0 / ${goal}`);
  ctx.add(counter);
  const live = new Set<Phaser.GameObjects.Container>();
  const blow = () => {
    if (done) return;
    const x = Phaser.Math.Between(110, ctx.width - 110);
    const r = Phaser.Math.Between(38, 56);
    const b = ctx.scene.add.container(x, ctx.floorY - 30).setDepth(44);
    // Pink and blue in turn, shiny like the ones on the game's picture.
    const [fill, rim] = blown++ % 2 ? [0xffb8e2, 0xe58ac4] : [0x9fdcff, 0x6fb4ee];
    const g = ctx.scene.add.graphics();
    g.fillStyle(fill, 0.62).fillCircle(0, 0, r);
    g.fillStyle(0xffffff, 0.2).fillCircle(-r * 0.12, -r * 0.14, r * 0.74);
    g.lineStyle(5, rim, 0.95).strokeCircle(0, 0, r);
    g.lineStyle(6, 0xffffff, 0.75)
      .beginPath()
      .arc(0, 0, r * 0.76, 0.35, 1.25)
      .strokePath();
    g.fillStyle(0xffffff, 0.95).fillEllipse(-r * 0.4, -r * 0.42, r * 0.42, r * 0.3);
    g.fillCircle(-r * 0.62, -r * 0.08, r * 0.08);
    b.add(g);
    b.setSize(r * 2 + 30, r * 2 + 30).setInteractive({ useHandCursor: true });
    live.add(b);
    ctx.add(b);
    const rise = ctx.scene.tweens.add({
      targets: b,
      y: 300 + r + 36, // below the counter
      x: x + Phaser.Math.Between(-90, 90),
      duration: Phaser.Math.Between(3200, 4200),
      ease: 'Sine.inOut',
      onComplete: () => {
        live.delete(b);
        b.destroy();
        blow();
      },
    });
    b.on('pointerdown', () => {
      if (done) return;
      rise.stop();
      live.delete(b);
      b.disableInteractive();
      ctx.sparkle(b.x, b.y, 'bubble', 2);
      ctx.scene.tweens.add({
        targets: b,
        scale: 1.5,
        alpha: 0,
        duration: 160,
        onComplete: () => b.destroy(),
      });
      popped++;
      counter.setText(`${popped} / ${goal}`);
      if (popped >= goal) {
        done = true;
        // The others go too: nothing happens when she taps them now.
        for (const other of live)
          ctx.scene.tweens.add({ targets: other, alpha: 0, scale: 1.3, duration: 250 });
        ctx.scene.tweens.killTweensOf(ctx.pet);
        ctx.pet.setPosition(ctx.home.x, ctx.home.y);
        spin(ctx, won(ctx));
      } else {
        // A hop that starts mid-air would yoyo back to mid-air, so wait for the last one.
        if (!ctx.scene.tweens.isTweening(ctx.pet)) hop(ctx, 50);
        ctx.scene.time.delayedCall(300, blow);
      }
    });
  };
  [0, 600, 1200].forEach((t) => ctx.scene.time.delayedCall(t, blow));
  return () => {
    done = true;
    counter.destroy();
    ctx.scene.tweens.killTweensOf([...live]);
    live.forEach((b) => b.destroy());
    live.clear();
  };
};

export const PET_GAME_RUNNERS: Record<GameKind, Runner> = {
  ball,
  tapfast,
  pattern,
  hold,
  rub,
  hide,
  mouse,
  frisbee,
  bubbles,
};
