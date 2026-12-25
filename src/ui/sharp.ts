import Phaser from 'phaser';
import { GAME_WIDTH } from '../config';

// The game counts in 720 units across the screen, and Phaser gives the canvas as many pixels. A
// phone has up to twice as many, so it stretched the picture and all became a little soft. Here the
// canvas gets the phone's own pixels, while the game goes on counting in units: only what goes to
// the screen itself (not to a picture in memory) is scaled, and texts are written larger to match.
// More is hardly seen and costs battery; a phone with little memory keeps the old way.
const { deviceMemory = 8 } = navigator as Navigator & { deviceMemory?: number };
const MOST = deviceMemory < 4 ? 1 : 1.5;
let scale = 1;

export function sharpen(game: Phaser.Game): void {
  const { renderer, canvas } = game;
  if (!(renderer instanceof Phaser.Renderer.WebGL.WebGLRenderer)) return;
  const { gl } = renderer;
  let toScreen = true;
  // The last areas asked for, in units: they are set anew when the drawing moves between the screen
  // and a picture in memory, because Phaser lets them stand.
  const again: (() => void)[] = [];
  for (const name of ['viewport', 'scissor'] as const) {
    const run = gl[name].bind(gl);
    let area = [0, 0, renderer.width, renderer.height];
    const set = () => {
      const k = toScreen ? scale : 1;
      const [x, y, w, h] = area;
      // Edge by edge, so that neighbours still meet.
      const [left, low] = [Math.round(x * k), Math.round(y * k)];
      run(left, low, Math.round((x + w) * k) - left, Math.round((y + h) * k) - low);
    };
    gl[name] = (...asked) => {
      area = asked;
      set();
    };
    again.push(set);
  }
  const bind = gl.bindFramebuffer.bind(gl);
  gl.bindFramebuffer = (target, buffer) => {
    bind(target, buffer);
    if (toScreen === !buffer) return;
    toScreen = !buffer;
    for (const set of again) set();
  };
  Object.defineProperty(gl, 'drawingBufferHeight', { get: () => renderer.height });

  const fit = () => {
    const pixels = canvas.getBoundingClientRect().width * window.devicePixelRatio;
    scale = Phaser.Math.Clamp(pixels / GAME_WIDTH, 1, MOST) || 1;
    const [w, h] = [renderer.width, renderer.height].map((n) => Math.round(n * scale));
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    renderer.resetViewport();
    gl.scissor(0, 0, renderer.width, renderer.height); // Phaser sets it again only when it changes
  };
  game.scale.on(Phaser.Scale.Events.RESIZE, fit);
  fit();
}

const factory = Phaser.GameObjects.GameObjectFactory.prototype;
const write = factory.text;
factory.text = function (x, y, text, style) {
  return write.call(this, x, y, text, { resolution: scale, ...style });
};
