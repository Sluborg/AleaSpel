import Phaser from 'phaser';
import { MASTER_H, MASTER_W, type OutfitId } from './types';

export const SKIRT_BBOX = { x0: 298, y0: 618, x1: 724, y1: 832 };
export const BAG_BBOX = { x0: 432, y0: 396, x1: 660, y1: 762 };

export interface BakedOutfit {
  bodyKey: string;
  skirtKey: string | null;
  bagKey: string | null;
  bakeMs: number;
  vramBytes: number;
  drawCalls: number;
}

const BODY_KEY = 'proto_baked_body';
const SKIRT_KEY = 'proto_baked_skirt';
const BAG_KEY = 'proto_baked_bag';

let scratchCanvas: HTMLCanvasElement | null = null;

/** Draws a tintable grayscale wardrobe PNG multiplied by hex colour onto a reused scratch canvas. */
function tintIntoScratch(
  source: HTMLImageElement | HTMLCanvasElement,
  hexColor: string,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
  dw: number,
  dh: number,
): HTMLCanvasElement {
  scratchCanvas ??= document.createElement('canvas');
  if (scratchCanvas.width !== dw || scratchCanvas.height !== dh) {
    scratchCanvas.width = dw;
    scratchCanvas.height = dh;
  }
  const ctx = scratchCanvas.getContext('2d')!;
  ctx.clearRect(0, 0, dw, dh);
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = hexColor;
  ctx.fillRect(0, 0, dw, dh);
  ctx.globalCompositeOperation = 'multiply';
  ctx.drawImage(source, sx, sy, sw, sh, 0, 0, dw, dh);
  ctx.globalCompositeOperation = 'destination-in';
  ctx.drawImage(source, sx, sy, sw, sh, 0, 0, dw, dh);
  ctx.globalCompositeOperation = 'source-over';
  return scratchCanvas;
}

function getOrCreateCanvasTexture(
  scene: Phaser.Scene,
  key: string,
  w: number,
  h: number,
): Phaser.Textures.CanvasTexture {
  if (scene.textures.exists(key)) {
    const existing = scene.textures.get(key) as Phaser.Textures.CanvasTexture;
    if (existing.width === w && existing.height === h) {
      return existing;
    }
    scene.textures.remove(key);
  }
  return scene.textures.createCanvas(key, w, h)!;
}

/**
 * Composites the selected outfit into 1 (bare) or 3 (dressed) bounded CanvasTextures.
 * Unused overlay textures are explicitly evicted when switching back to bare so VRAM stays flat.
 */
export function bakeOutfit(scene: Phaser.Scene, outfit: OutfitId, res = 0.5): BakedOutfit {
  const t0 = performance.now();
  const bw = Math.round(MASTER_W * res);
  const bh = Math.round(MASTER_H * res);

  const bodyTex = getOrCreateCanvasTexture(scene, BODY_KEY, bw, bh);
  const bCtx = bodyTex.context;
  bCtx.clearRect(0, 0, bw, bh);

  const imgOf = (key: string) =>
    scene.textures.get(key).getSourceImage() as HTMLImageElement | HTMLCanvasElement;

  // 1. Base body master.png
  bCtx.drawImage(imgOf('master'), 0, 0, bw, bh);

  let vramBytes = bw * bh * 4;
  let skirtKey: string | null = null;
  let bagKey: string | null = null;
  let drawCalls = 1;

  if (outfit === 'dressed') {
    // 2. Face layers (full colour, rigid head zone)
    bCtx.drawImage(imgOf('eyes_blue'), 0, 0, bw, bh);
    bCtx.drawImage(imgOf('mouth_smile'), 0, 0, bw, bh);

    // 3. Tight clothing layers baked directly into the unified body mesh texture
    const leotard = tintIntoScratch(
      imgOf('leotard_longsleeve'),
      '#ff5fa8',
      0,
      0,
      MASTER_W,
      MASTER_H,
      bw,
      bh,
    );
    bCtx.drawImage(leotard, 0, 0);

    const shoes = tintIntoScratch(
      imgOf('shoes_ballet'),
      '#ffb3d9',
      0,
      0,
      MASTER_W,
      MASTER_H,
      bw,
      bh,
    );
    bCtx.drawImage(shoes, 0, 0);

    // 4. Cropped skirt_tutu overlay texture (draped mesh weighted across pelvis + thighs)
    const sw = SKIRT_BBOX.x1 - SKIRT_BBOX.x0;
    const sh = SKIRT_BBOX.y1 - SKIRT_BBOX.y0;
    const sdw = Math.round(sw * res);
    const sdh = Math.round(sh * res);
    const skirtTex = getOrCreateCanvasTexture(scene, SKIRT_KEY, sdw, sdh);
    skirtTex.context.clearRect(0, 0, sdw, sdh);
    const skirtCanvas = tintIntoScratch(
      imgOf('skirt_tutu'),
      '#b98cff',
      SKIRT_BBOX.x0,
      SKIRT_BBOX.y0,
      sw,
      sh,
      sdw,
      sdh,
    );
    skirtTex.context.drawImage(skirtCanvas, 0, 0);
    skirtTex.refresh();
    skirtKey = SKIRT_KEY;
    vramBytes += sdw * sdh * 4;
    drawCalls += 1;

    // 5. Cropped bag_heart overlay texture (torso-to-pelvis mesh, never splits on leg moves)
    const gw = BAG_BBOX.x1 - BAG_BBOX.x0;
    const gh = BAG_BBOX.y1 - BAG_BBOX.y0;
    const gdw = Math.round(gw * res);
    const gdh = Math.round(gh * res);
    const bagTex = getOrCreateCanvasTexture(scene, BAG_KEY, gdw, gdh);
    bagTex.context.clearRect(0, 0, gdw, gdh);
    const bagCanvas = tintIntoScratch(
      imgOf('bag_heart'),
      '#ffd166',
      BAG_BBOX.x0,
      BAG_BBOX.y0,
      gw,
      gh,
      gdw,
      gdh,
    );
    bagTex.context.drawImage(bagCanvas, 0, 0);
    bagTex.refresh();
    bagKey = BAG_KEY;
    vramBytes += gdw * gdh * 4;
    drawCalls += 1;
  } else {
    if (scene.textures.exists(SKIRT_KEY)) scene.textures.remove(SKIRT_KEY);
    if (scene.textures.exists(BAG_KEY)) scene.textures.remove(BAG_KEY);
  }

  bodyTex.refresh();
  const bakeMs = performance.now() - t0;

  return {
    bodyKey: BODY_KEY,
    skirtKey,
    bagKey,
    bakeMs,
    vramBytes,
    drawCalls,
  };
}
