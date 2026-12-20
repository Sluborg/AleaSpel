import Phaser from 'phaser';
import { ASSET_MANIFEST_KEY, type AssetEntry, type AssetManifest } from '../data/assets';
import { SaveService } from './SaveService';

import { FURNITURE } from '../data/furniture';

const AUDIO_EXT = /\.(mp3|ogg|wav|m4a)$/i;
export const assetUrl = (a: AssetEntry) => `assets/${a.file}`;

function manifestOf(scene: Phaser.Scene): AssetEntry[] {
  return (scene.cache.json.get(ASSET_MANIFEST_KEY) as AssetManifest | undefined)?.assets ?? [];
}

function wornIds(): Set<string> {
  const ids = new Set<string>();
  for (const g of SaveService.get().gymnasts) {
    for (const w of Object.values(g.outfit)) ids.add(w.item);
    for (const look of Object.values(g.looks ?? {}))
      for (const w of Object.values(look)) ids.add(w.item);
  }
  return ids;
}

// Core art that Preload waits for.
export function coreAssets(scene: Phaser.Scene): AssetEntry[] {
  const worn = wornIds();
  return manifestOf(scene).filter(
    (a) =>
      a.category === 'base' ||
      a.category === 'ui' ||
      a.category === 'icons' ||
      [
        'garden_tree',
        'garden_bush',
        'garden_pond',
        'garden_pethouse',
        'equip_beam',
        'equip_trampoline',
        'ext_fence',
        'garden_flowers',
      ].includes(a.id) ||
      worn.has(a.id),
  );
}

// Only fetch the chosen destination. Home includes stored pieces, so the drawer opens instantly.
export function missingAssets(scene: Phaser.Scene): AssetEntry[] {
  const key = scene.scene.key;
  const home = new Set(['bg_house_room']);
  if (key === 'Home') {
    const owned = new Set(SaveService.get().furniture.map((p) => p.def));
    for (const f of FURNITURE)
      if ((f.room ?? 'house') === 'house' && owned.has(f.id)) home.add(f.art ?? 'furn_' + f.id);
  }
  return manifestOf(scene).filter((a) => {
    if (AUDIO_EXT.test(a.file) || scene.textures.exists(a.id)) return false;
    switch (key) {
      case 'Home':
        return home.has(a.id);
      case 'Wardrobe':
      case 'Makeup':
        return a.file.startsWith('wardrobe/');
      case 'Garden':
        return a.id === 'bg_trampoline_field' || a.file.startsWith('exterior/');
      case 'Sky':
        return a.id === 'bg_trampoline_field';
      default:
        return true;
    }
  });
}
export function queueAssets(scene: Phaser.Scene, assets: AssetEntry[]): void {
  for (const a of assets) {
    if (AUDIO_EXT.test(a.file)) scene.load.audio(a.id, assetUrl(a));
    else scene.load.image(a.id, assetUrl(a));
  }
}
