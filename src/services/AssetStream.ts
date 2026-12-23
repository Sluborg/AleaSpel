import Phaser from 'phaser';
import { ASSET_MANIFEST_KEY, type AssetEntry, type AssetManifest } from '../data/assets';
import { FURNITURE, type FurnitureDef } from '../data/furniture';
import { GYM_EQUIPMENT, equipmentArtId } from '../data/gymEquipment';
import { MENU_ENTRIES } from '../data/menu';
import { PAIR_ART } from '../data/minigames';
import { PET_SPECIES } from '../data/pets';
import { shopItems } from '../data/shop';
import { itemArt } from '../data/wardrobe';
import { SaveService } from './SaveService';

// Art loading. Preload waits for the core (the main menu and the gymnasts); every other scene
// loads only what it draws (SCENE_ART) before it shows. Once the main menu is up, the rest of the
// manifest is fetched in the background, a few files at a time, so later scenes load from memory.

const AUDIO_EXT = /\.(mp3|ogg|wav|m4a)$/i;
export const assetUrl = (a: AssetEntry) => `assets/${a.file}`;

function manifestOf(scene: Phaser.Scene): AssetEntry[] {
  return (scene.cache.json.get(ASSET_MANIFEST_KEY) as AssetManifest | undefined)?.assets ?? [];
}

function wornIds(): string[] {
  const ids = new Set<string>(['base_body', 'leotard_basic']); // master + a new gymnast's leotard
  for (const g of SaveService.get().gymnasts) {
    for (const look of [g.outfit, ...Object.values(g.looks ?? {})])
      for (const w of Object.values(look)) for (const id of itemArt(w.item)) ids.add(id);
  }
  return [...ids];
}

const furnitureArt = (f: FurnitureDef) => f.art ?? `furn_${f.id}`;
const TROPHIES = ['trophy_gold', 'trophy_silver', 'trophy_bronze'];
// Small pictures used all over (ui/IconText, ui/effects): part of the core.
const SIGNS = ['icon_medal', 'icon_star', 'icon_heart', 'icon_pencil', 'icon_check', 'icon_party'];
const ROOM_FUN = ['icon_menu_pets', 'food_cookie', 'food_apple', 'icon_hand', ...TROPHIES];

// Furniture of one room that the save owns (placed or stored).
function ownedFurniture(room: NonNullable<FurnitureDef['room']>): string[] {
  const owned = new Set(SaveService.get().furniture.map((p) => p.def));
  return FURNITURE.filter((f) => (f.room ?? 'house') === room && owned.has(f.id)).map(furnitureArt);
}

// Fur and face of every pet species the team has (all species when it has none: adoption).
export function petArt(species?: string[]): string[] {
  const pets = species ?? SaveService.get().pets.map((p) => p.species);
  const list = pets.length ? pets : PET_SPECIES.map((s) => s.id);
  return list.flatMap((s) => [`pet_${s}_fur`, `pet_${s}_face`]);
}

type Pick = (all: AssetEntry[]) => string[];
const ids =
  (...list: string[]): Pick =>
  () =>
    list;
const prefixed =
  (...prefixes: string[]): Pick =>
  (all) =>
    all.filter((a) => prefixes.some((p) => a.id.startsWith(p))).map((a) => a.id);
const inFolder =
  (...folders: string[]): Pick =>
  (all) =>
    all.filter((a) => folders.some((f) => a.file.startsWith(f + '/'))).map((a) => a.id);
const join =
  (...picks: Pick[]): Pick =>
  (all) =>
    picks.flatMap((p) => p(all));

// The main menu (Preload waits for it): the meadow, the logo and the places on the map.
const MENU: Pick = ids(
  'menu_meadow',
  'logo_aleaspel',
  'garden_pond',
  'garden_pethouse',
  'equip_beam',
  'equip_trampoline',
  'icon_menu_gift',
  ...SIGNS,
  ...MENU_ENTRIES.map((e) => e.art),
);
const GAME_ICONS = prefixed('icon_game_');
const GYM_HALL = ids('bg_gym_hall');
const PAIRS = ids(...PAIR_ART);
const FIELD = ids('bg_trampoline_field');

// The wardrobe without the hairstyles: Garderob loads those when the Hår tab opens.
const CLOSET: Pick = (all) =>
  all
    .filter((a) => a.file.startsWith('wardrobe/') && !a.category.startsWith('hair_'))
    .map((a) => a.id);

// What each scene draws. The gymnasts (master + worn items) are added for every scene. A scene
// that is missing here loads everything but the wardrobe, so a new scene never lacks its art.
const SCENE_ART: Record<string, Pick> = {
  MainMenu: MENU,
  AvatarEditor: ids('bg_welcome'),
  MoveLab: ids(),
  Home: join(ids('bg_house_room', ...ROOM_FUN), () => ownedFurniture('house')),
  Garden: join(ids('bg_trampoline_field', ...ROOM_FUN), inFolder('exterior'), () =>
    ownedFurniture('garden'),
  ),
  Clubhouse: join(
    ids('bg_clubhouse_room', 'ext_door_1', ...ROOM_FUN),
    () => ownedFurniture('clubhouse'),
    () => (SaveService.get().pets.length ? petArt() : []),
  ),
  Gym: join(ids('bg_gym_hall', 'icon_hand'), () => GYM_EQUIPMENT.map(equipmentArtId)),
  Pets: join(
    ids('bg_pet_room', 'pet_bowl', 'pet_brush', 'icon_back', 'icon_menu_pets'),
    inFolder('food', 'toys'),
    prefixed('icon_pet_'),
    () => petArt(),
  ),
  Shop: join(ids('bg_shop'), (all) =>
    shopItems({ version: 0, assets: all }).flatMap((item) => {
      const def = FURNITURE.find((f) => f.id === item.id);
      return item.art ?? (def ? furnitureArt(def) : itemArt(item.id));
    }),
  ),
  Wardrobe: join(ids('ui_tile'), CLOSET),
  Makeup: join(ids('ui_tile'), CLOSET),
  Gift: ids('bg_welcome', 'ui_gift', 'ui_gift_open'),
  MinigameHub: join(GYM_HALL, GAME_ICONS),
  TeamCompetition: join(GYM_HALL, GAME_ICONS, ids(...TROPHIES), prefixed('badge_')),
  Sky: ids('bg_trampoline_field', 'equip_trampoline'),
  Trampoline: join(FIELD, PAIRS, ids('equip_trampoline')),
  Beam: join(GYM_HALL, PAIRS, ids('equip_beam', 'equip_mat')),
  Bars: join(GYM_HALL, PAIRS, ids('equip_mat')),
  Vault: join(GYM_HALL, PAIRS, ids('equip_vault', 'equip_mat')),
  OrderGame: join(GYM_HALL, PAIRS),
  TimingGame: GYM_HALL,
  ColorMemory: GYM_HALL,
};

function sceneIds(key: string, all: AssetEntry[]): Set<string> {
  const pick = SCENE_ART[key];
  const list = pick
    ? pick(all)
    : all
        .filter((a) => !a.file.startsWith('wardrobe/') && !AUDIO_EXT.test(a.file))
        .map((a) => a.id);
  return new Set([...list, ...wornIds()]);
}

// Core art that Preload waits for: the main menu and the gymnasts.
export function coreAssets(scene: Phaser.Scene): AssetEntry[] {
  const all = manifestOf(scene);
  const want = sceneIds('MainMenu', all);
  return all.filter((a) => want.has(a.id));
}

// The art this scene draws that is not loaded yet.
export function missingAssets(scene: Phaser.Scene, extra: Iterable<string> = []): AssetEntry[] {
  const all = manifestOf(scene);
  const want = sceneIds(scene.scene.key, all);
  for (const id of extra) want.add(id);
  return all.filter((a) => want.has(a.id) && !scene.textures.exists(a.id));
}

// Files fetched ahead (manifest id -> object URL); the scene loaders read them from memory.
const prefetched = new Map<string, string>();
const loaders = new Set<Phaser.Loader.LoaderPlugin>();

export function queueAssets(scene: Phaser.Scene, assets: AssetEntry[]): void {
  loaders.add(scene.load);
  for (const a of assets) {
    const blob = prefetched.get(a.id);
    const url = blob ?? assetUrl(a);
    const audio = AUDIO_EXT.test(a.file);
    if (audio) scene.load.audio(a.id, url);
    else scene.load.image(a.id, url);
    if (blob)
      scene.load.once(`filecomplete-${audio ? 'audio' : 'image'}-${a.id}`, () => {
        prefetched.delete(a.id);
        URL.revokeObjectURL(blob);
      });
  }
}

// Loads art a scene needs for something it opens later (a modal, a gift), then calls `done`.
// Calls `done` at once when everything is there; never after the scene has stopped.
export function ensureArt(scene: Phaser.Scene, wanted: Iterable<string>, done: () => void): void {
  const want = new Set(wanted);
  const missing = manifestOf(scene).filter((a) => want.has(a.id) && !scene.textures.exists(a.id));
  if (!missing.length) {
    done();
    return;
  }
  const finish = () => {
    scene.events.off(Phaser.Scenes.Events.SHUTDOWN, cancel);
    done();
  };
  const cancel = () => scene.load.off(Phaser.Loader.Events.COMPLETE, finish);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, cancel);
  scene.load.once(Phaser.Loader.Events.COMPLETE, finish);
  queueAssets(scene, missing);
  scene.load.start();
}

// Background prefetch: after the main menu is up, fetch the rest of the manifest into memory, three
// files at a time and only while no scene is loading, so taps and scene loads come first. Small,
// widely used art first; the wardrobe (only Garderob and Smink) last.
const PREFETCH_PARALLEL = 3;
const ORDER = [
  'backdrops',
  'icons',
  'ui',
  'equipment',
  'furniture',
  'petstuff',
  'food',
  'toys',
  'trophies',
  'exterior',
  'pets',
];
let prefetchStarted = false;

export function startPrefetch(scene: Phaser.Scene): void {
  if (prefetchStarted) return;
  prefetchStarted = true;
  const textures = scene.textures;
  const rank = (a: AssetEntry) => {
    const i = ORDER.indexOf(a.file.split('/')[0]);
    return i < 0 ? ORDER.length : i;
  };
  const queue = manifestOf(scene)
    .filter((a) => !textures.exists(a.id))
    .sort((a, b) => rank(a) - rank(b));
  let running = 0;
  const busy = () => [...loaders].some((l) => l.isLoading());
  const pump = (): void => {
    while (running < PREFETCH_PARALLEL && queue.length) {
      if (busy()) {
        setTimeout(pump, 300);
        return;
      }
      const a = queue.shift()!;
      if (textures.exists(a.id) || prefetched.has(a.id)) continue;
      running++;
      fetch(assetUrl(a), { priority: 'low' } as RequestInit)
        .then((r) => (r.ok ? r.blob() : null))
        .then((blob) => {
          if (blob && !textures.exists(a.id)) prefetched.set(a.id, URL.createObjectURL(blob));
        })
        .catch(() => undefined) // the scene loads it from the network instead
        .finally(() => {
          running--;
          pump();
        });
    }
  };
  // Let the menu settle (first frames, tweens) before the first request.
  setTimeout(pump, 1200);
}
