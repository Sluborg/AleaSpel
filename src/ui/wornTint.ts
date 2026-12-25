import Phaser from 'phaser';

// The Canvas renderer ignores Phaser's vertex tint. Share the rendered colour between
// the gymnast and the thumbnails and retain only a small number of unused surfaces.
const unused = new Set<string>();
const users = new Map<string, number>();
const release = new WeakMap<Phaser.GameObjects.Image, () => void>();
// `source` in a colour, on an empty canvas of its size.
export function paintTinted(
  c: CanvasRenderingContext2D,
  source: HTMLImageElement | HTMLCanvasElement,
  tint: number,
): void {
  c.fillStyle = '#' + tint.toString(16).padStart(6, '0');
  c.fillRect(0, 0, source.width, source.height);
  c.globalCompositeOperation = 'multiply';
  c.drawImage(source, 0, 0);
  c.globalCompositeOperation = 'destination-in';
  c.drawImage(source, 0, 0);
  c.globalCompositeOperation = 'source-over';
}

export function wornTint(img: Phaser.GameObjects.Image, tint: number) {
  if (img.scene.game.renderer.type === Phaser.WEBGL) {
    img.setTint(tint);
    return;
  }
  const textures = img.scene.textures;
  const key = 'colour/' + img.texture.key + '/' + tint;
  const cleanup = release.get(img);
  if (cleanup) {
    img.off('destroy', cleanup);
    cleanup();
  }
  if (!textures.exists(key)) {
    const source = img.texture.getSourceImage() as HTMLImageElement | HTMLCanvasElement;
    const tex = textures.createCanvas(key, source.width, source.height)!;
    paintTinted(tex.context, source, tint);
    tex.refresh();
  }
  unused.delete(key);
  users.set(key, (users.get(key) ?? 0) + 1);
  img.setTexture(key);
  const free = () => {
    release.delete(img);
    const left = (users.get(key) ?? 1) - 1;
    if (left) {
      users.set(key, left);
      return;
    }
    users.delete(key);
    unused.add(key);
    if (unused.size > 4) {
      const old = unused.values().next().value!;
      unused.delete(old);
      textures.remove(old);
    }
  };
  release.set(img, free);
  img.once('destroy', free);
}
