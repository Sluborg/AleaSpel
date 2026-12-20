import type Phaser from 'phaser';
import { BLEED } from '../config';

// One texture shared across visits. Drawing on a canvas keeps the paths smooth on small phones.
export function meadow(scene: Phaser.Scene) {
  if (!scene.textures.exists('meadow')) {
    const t = scene.textures.createCanvas('meadow', 720, 1280)!;
    const c = t.context;
    function oval(x: number, y: number, w: number, h: number, color: string) {
      c.fillStyle = color;
      c.beginPath();
      c.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
      c.fill();
    }
    const sky = c.createLinearGradient(0, 0, 0, 350);
    sky.addColorStop(0, '#76d7ff');
    sky.addColorStop(1, '#fffada');
    c.fillStyle = sky;
    c.fillRect(0, 0, 720, 1280);
    for (const [x, y] of [
      [35, 183],
      [620, 175],
      [496, 235],
      [244, 220],
    ]) {
      oval(x, y, 95, 24, '#fffdf4');
      oval(x - 26, y - 15, 44, 37, '#fffdf4');
      oval(x + 28, y - 9, 38, 28, '#fffdf4');
    }
    for (const [x, y] of [
      [80, 367],
      [432, 414],
      [700, 372],
    ])
      oval(x, y, 286, 136, '#81ceae');
    const grass = c.createLinearGradient(0, 255, 0, 1200);
    grass.addColorStop(0, '#ddf590');
    grass.addColorStop(0.52, '#abe580');
    grass.addColorStop(1, '#76d5a3');
    c.fillStyle = grass;
    c.beginPath();
    c.moveTo(0, 316);
    c.bezierCurveTo(320, 210, 470, 380, 720, 289);
    c.lineTo(720, 1280);
    c.lineTo(0, 1280);
    c.fill();
    let seed = 812;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 320; i++) {
      const x = rand() * 720,
        y = 320 + rand() * 820;
      oval(x, y, 5 + rand() * 8, 3, '#5eb96944');
      if (i % 5 === 0) {
        for (let p = 0; p < 5; p++)
          oval(
            x + Math.sin(p * 1.257) * 5,
            y + Math.cos(p * 1.257) * 5,
            4,
            4,
            i % 2 ? '#fffdf2' : '#ffb7cc',
          );
        oval(x, y, 3, 3, '#ffb737');
      }
    }
    c.lineCap = 'round';
    const path = new Path2D(
      'M360 1190 C320 1020 472 947 355 776 S422 564 350 410 M155 480 Q335 580 555 460 M135 820 Q357 690 560 802 M385 962 L545 980',
    );
    for (const [w, color] of [
      [113, '#90cc6f'],
      [101, '#fffcce'],
      [88, '#ffdda0'],
    ] as const) {
      c.lineWidth = w;
      c.strokeStyle = color;
      c.stroke(path);
    }
    c.setLineDash([3, 24]);
    c.lineWidth = 7;
    c.strokeStyle = '#ffefbe';
    c.stroke(path);
    t.refresh();
  }
  scene.add.image(0, 0, 'meadow').setOrigin(0);
  // Tall screens (config BLEED): sky above, grass below.
  scene.add.rectangle(0, 0, 720, BLEED, 0x76d7ff).setOrigin(0, 1);
  scene.add.rectangle(0, 1280, 720, BLEED, 0x76d5a3).setOrigin(0);
}
