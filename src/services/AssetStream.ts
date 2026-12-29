import Phaser from 'phaser';
import { ASSET_MANIFEST_KEY, type AssetEntry, type AssetManifest } from '../data/assets';
import { giftEvent } from '../data/events';
import { FURNITURE, type FurnitureDef } from '../data/furniture';
import { GYM_EQUIPMENT, equipmentArtId } from '../data/gymEquipment';
import { HELLOS } from '../data/hellos';
import { MEADOW_PLACES, MENU_ROW } from '../data/menu';
import { PAIR_ART } from '../data/minigames';
import { PET_SPECIES } from '../data/pets';
import { SHOP_TABS, shopItems } from '../data/shop';
import { BALD_BASE_ID } from '../data/hair';
import { DEFAULT_OCCASION, headLook, dressedIn } from '../data/occasions';
import { BASE_BODY_ID, isPart, itemArt, strandArt } from '../data/wardrobe';
import { layerFile } from '../ui/layerPixels';
import { TeamDays } from './TeamDay';
import { localDate, SaveService, type Gymnast } from './SaveService';

// Art loading. Preload waits for the core (the main menu and the gymnasts); every other scene
// loads only what it draws (SCENE_ART) before it shows. Once the main menu is up, the rest of the
// manifest is fetched in the background, a few files at a time, so later scenes load from memory.

const AUDIO_EXT = /\.(mp3|ogg|wav|m4a)$/i;
const assetUrl = (a: AssetEntry) => {
  const v = __ART_VERSIONS__[a.file];
  return `assets/${layerFile(a.id) ?? (v ? `${a.file}?v=${v}` : a.file)}`;
};

// The small picture of a wardrobe layer (made by scripts/art/thumbs.mjs): what lists show.
export const thumbId = (id: string) => `thumb_${id}`;
const isLayer = (a: AssetEntry) => a.file.startsWith('wardrobe/');
// The pictures that fill the memory: they are let go when they are not on the screen, and loaded again.
const isBig = (a: AssetEntry) => isLayer(a) || /^(pets|strands)\//.test(a.file);
// Rooms and furniture stay, so the way back is quick, until there is this much (bytes) in all.
const isRoom = (a: AssetEntry) => /^(furniture|backdrops)\//.test(a.file);
const ROOMY = 60e6;

let rows: { from: AssetEntry[]; all: AssetEntry[] } | undefined;
function manifestOf(scene: Phaser.Scene): AssetEntry[] {
  const from = (scene.cache.json.get(ASSET_MANIFEST_KEY) as AssetManifest | undefined)?.assets;
  if (!from) return [];
  if (rows?.from !== from) {
    const small = from.filter(isLayer).map((a) => ({
      ...a,
      id: thumbId(a.id),
      file: `thumbs/${a.id}.webp`,
    }));
    rows = { from, all: [...from, ...small] };
  }
  return rows.all;
}

// Her body and everything she wears in one look.
export function gymnastArt(g: Gymnast, occasion: string): string[] {
  const worn = Object.values(dressedIn(g, occasion)).flatMap((w) => [
    ...itemArt(w.item),
    ...strandArt(w.item, w.strands),
  ]);
  return [...new Set([BASE_BODY_ID, ...worn])];
}
// Her head as a small picture (ui/headView.ts): the body and small pictures, never whole layers.
export function headArt(g: Gymnast, occasion = DEFAULT_OCCASION): string[] {
  const look = Object.values(headLook(g, occasion));
  const parts = look.flatMap((w) => itemArt(w.item));
  return [
    BASE_BODY_ID,
    ...parts.map((id) => (id === BALD_BASE_ID ? id : thumbId(id))),
    ...look.flatMap((w) => strandArt(w.item, w.strands)),
  ];
}
// Every hairstyle she has given strands: Garderob shows them all in small.
export const allStrands = (g: Gymnast): string[] =>
  Object.entries(g.strands ?? {}).flatMap(([style, strands]) => strandArt(style, strands));
// Places where she wears her training clothes.
const TRAINING = new Set([
  'Sky',
  'Trampoline',
  'Beam',
  'Bars',
  'Vault',
  'Floor',
  'OrderGame',
  'TimingGame',
  'ColorMemory',
]);
// The gymnast a scene shows: the one it was started with, else the active one.
function shownArt(scene: Phaser.Scene): string[] {
  const data = (scene.sys.settings.data ?? {}) as { gymnastId?: string; occasion?: string };
  const everyday = TRAINING.has(scene.scene.key) ? 'traning' : DEFAULT_OCCASION;
  const gymnast =
    SaveService.get().gymnasts.find((g) => g.id === data.gymnastId) ?? SaveService.activeGymnast();
  const strands = scene.scene.key === 'Wardrobe' ? allStrands(gymnast) : [];
  return [...gymnastArt(gymnast, data.occasion ?? everyday), ...strands];
}

// Who is in Lagrummet: three have room to stand and dance. The active gymnast (she comes first), then those
// she put somewhere, the last one first, then the ones after her in the team.
export function teamInRoom(): Gymnast[] {
  const { gymnasts, clubhouse } = SaveService.get();
  const active = SaveService.activeGymnast();
  const first = Math.max(0, gymnasts.indexOf(active));
  const placed = Object.keys(clubhouse.pets).reverse();
  const put = placed.flatMap((id) => gymnasts.filter((g) => g.id === id));
  const next = [...gymnasts.slice(first), ...gymnasts.slice(0, first)];
  return [...new Set([active, ...put, ...next])].slice(0, 3);
}
const ROOM_TAB_ICONS = ['icon_my_room', 'icon_team_room'];
const furnitureArt = (f: FurnitureDef) => f.art ?? `furn_${f.id}`;
const TROPHIES = ['trophy_gold', 'trophy_silver', 'trophy_bronze'];
// Small pictures used all over (ui/IconText, ui/effects): part of the core.
const SIGNS = ['icon_medal', 'icon_star', 'icon_heart', 'icon_pencil', 'icon_check', 'icon_party'];
const ROOM_FUN = [
  'icon_storage',
  'icon_party',
  'icon_menu_pets',
  'food_cookie',
  'food_apple',
  'icon_hand',
  ...TROPHIES,
];

// Furniture of one room that the save owns (placed or stored).
function ownedFurniture(room: NonNullable<FurnitureDef['room']>): string[] {
  const owned = new Set(SaveService.get().furniture.map((p) => p.def));
  return FURNITURE.filter((f) => (f.room ?? 'house') === room && owned.has(f.id)).map(furnitureArt);
}

// Fur and face of every pet species the team has (all species when it has none: adoption).
export function petArt(species?: string[]): string[] {
  const pets = species ?? SaveService.get().pets.map((p) => p.species);
  const list = pets.length ? pets : PET_SPECIES.map((s) => s.id);
  const looks = species
    ? []
    : SaveService.get().pets.flatMap((p) =>
        [p.pattern, p.accessory].flatMap((id) => (id ? [`pet_${p.species}_${id}`] : [])),
      );
  return [...list.flatMap((s) => [`pet_${s}_fur`, `pet_${s}_face`]), ...looks];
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
  'icon_menu_gift',
  ...SIGNS,
  ...[...MEADOW_PLACES, ...MENU_ROW].map((p) => p.art),
);
const GAME_ICONS = join(prefixed('icon_game_'), ids('equip_mat'));
const GYM_HALL = ids('bg_gym_hall');
const PAIRS = ids(...PAIR_ART);

// A phone throws out an app that takes much memory as soon as she looks at another one. So a layer is
// loaded without its empty parts (ui/layerPixels.ts) and when it is worn (`ensureArt`), lists show
// small pictures, and what a scene does not need is let go (`letGoOfLayers`).
const CLOSET: Pick = (all) => all.filter((a) => a.file.startsWith('thumbs/')).map((a) => a.id);
const MAKEUP = new Set(['eyeshadow', 'blush', 'lips', 'facepaint']);

// What each scene draws. The gymnast it shows (master + worn items) is added for every scene. A scene
// that is missing here loads everything but the wardrobe, so a new scene never lacks its art.
const SCENE_ART: Record<string, Pick> = {
  MainMenu: MENU,
  AvatarEditor: join(ids('bg_welcome', 'icon_tab_clothes'), () =>
    SaveService.get().gymnasts.flatMap((g) => headArt(g)),
  ),
  MoveLab: ids(),
  Home: join(ids('bg_house_room', ...ROOM_TAB_ICONS, ...ROOM_FUN), () => ownedFurniture('house')),
  Garden: join(ids('bg_trampoline_field', ...ROOM_FUN), inFolder('exterior'), () =>
    ownedFurniture('garden'),
  ),
  Clubhouse: join(
    ids('bg_team_room', ...ROOM_TAB_ICONS, ...ROOM_FUN),
    () => ownedFurniture('clubhouse'),
    () => (SaveService.get().pets.length ? petArt() : []),
    () => teamInRoom().flatMap((g) => gymnastArt(g, DEFAULT_OCCASION)),
  ),
  Gym: join(
    ids('bg_gym_hall', 'icon_hand', 'icon_train', 'icon_compete', 'icon_warmup', 'trophy_gold'),
    GAME_ICONS,
    () => GYM_EQUIPMENT.map(equipmentArtId),
  ),
  Pets: join(
    ids('bg_pet_room', 'pet_bowl', 'pet_brush', 'pet_brush_side', 'icon_back', 'icon_menu_pets'),
    inFolder('food', 'toys'),
    prefixed('icon_pet_'),
    () => petArt(),
  ),
  Shop: join(ids('bg_shop', ...SHOP_TABS.map((t) => t.icon)), (all) =>
    shopItems({ version: 0, assets: all }).flatMap((item) => {
      const def = FURNITURE.find((f) => f.id === item.id);
      return item.art ?? (def ? furnitureArt(def) : thumbId(item.id));
    }),
  ),
  Wardrobe: join(ids('bg_dressing_room', 'ui_tile', 'icon_menu_shop', BALD_BASE_ID), CLOSET),
  // Small pictures of every shape, and whole only the first of each kind (what she rubs on).
  Makeup: join(ids('bg_dressing_room', 'ui_tile'), (all) => {
    const paint = all.filter((a) => isLayer(a) && MAKEUP.has(a.category) && !isPart(a.id));
    const first = paint.filter((a) => paint.find((b) => b.category === a.category) === a);
    return [...paint.map((a) => thumbId(a.id)), ...first.flatMap((a) => itemArt(a.id))];
  }),
  Gift: join(ids('bg_welcome', 'ui_gift', 'ui_gift_open'), () =>
    (giftEvent(localDate())?.gifts?.around ?? []).map((a) => a.art),
  ),
  Friends: ids('bg_welcome', 'icon_menu_team', 'icon_plus', ...HELLOS.map((h) => h.art)),
  Friend: ids('bg_welcome', 'icon_my_room', ...HELLOS.map((h) => h.art)),
  TeamCompetition: join(GYM_HALL, GAME_ICONS, ids(...TROPHIES), prefixed('badge_'), () => {
    const next = TeamDays.next();
    return next ? gymnastArt(next, 'tavling') : [];
  }),
  Sky: ids('bg_trampoline_field', 'equip_trampoline'),
  Trampoline: join(GYM_HALL, ids('equip_trampoline', 'icon_star')),
  Beam: join(GYM_HALL, ids('equip_beam', 'equip_mat')),
  Bars: join(GYM_HALL, ids('equip_mat', 'icon_hand', 'icon_star')),
  Vault: join(GYM_HALL, ids('equip_vault', 'equip_mat')),
  Floor: join(GYM_HALL, ids('equip_mat', 'icon_hand')),
  OrderGame: join(GYM_HALL, PAIRS),
  TimingGame: GYM_HALL,
  ColorMemory: GYM_HALL,
};

function sceneIds(key: string, all: AssetEntry[], worn: string[]): Set<string> {
  const pick = SCENE_ART[key];
  const list = pick
    ? pick(all)
    : all
        .filter((a) => !a.file.startsWith('wardrobe/') && !AUDIO_EXT.test(a.file))
        .map((a) => a.id);
  return new Set([...list, ...worn]);
}

// Core art that Preload waits for: the main menu and the gymnasts.
export function coreAssets(scene: Phaser.Scene): AssetEntry[] {
  const all = manifestOf(scene);
  const want = sceneIds('MainMenu', all, gymnastArt(SaveService.activeGymnast(), DEFAULT_OCCASION));
  return all.filter((a) => want.has(a.id));
}

// The art this scene draws that is not loaded yet.
export function missingAssets(scene: Phaser.Scene, extra: Iterable<string> = []): AssetEntry[] {
  const all = manifestOf(scene);
  const want = sceneIds(scene.scene.key, all, shownArt(scene));
  for (const id of extra) want.add(id);
  return all.filter((a) => want.has(a.id) && !scene.textures.exists(a.id));
}

// Every picture that is on a screen now, by manifest id. Drawing one that is gone stops the game.
function drawnIds(game: Phaser.Game, whole = false): Set<string> {
  const ids = new Set<string>();
  const walk = (list: Phaser.GameObjects.GameObject[]) => {
    for (const o of list) {
      if (o instanceof Phaser.GameObjects.Container) walk(o.list);
      else if (o instanceof Phaser.GameObjects.Image)
        ids.add(whole ? o.texture.key : o.texture.key.split('@')[0]);
    }
  };
  for (const s of game.scene.getScenes(false)) if (s.children) walk(s.children.list);
  return ids;
}

// Takes clothes and pets out of memory, oldest first, with the parts cut from clothes for the moves.
// `keep`: what must stay. `spare`: how many others may stay, for clothes she just looked at.
export function letGoOfLayers(scene: Phaser.Scene, keep?: Iterable<string>, spare = 0): void {
  const all = manifestOf(scene);
  const stay = new Set(keep ?? sceneIds(scene.scene.key, all, shownArt(scene)));
  // While something new is on its way she still wears the old.
  for (const id of drawnIds(scene.game)) stay.add(id);
  const layers = new Set(all.filter(isBig).map((a) => a.id));
  const keys = Object.keys(scene.textures.list);
  const loose = keys.filter((k) => layers.has(k) && !stay.has(k));
  const gone = new Set(loose.slice(0, Math.max(0, loose.length - spare)));
  // What was worn under a jacket is a copy of its own for each jacket (`vestTexture`): only for those worn.
  const vestOf = (k: string) => /@vest-([^@]+)/.exec(k)?.[1];
  // So is every set of coloured strands (`strandsTexture`).
  const strandsOf = (k: string) => /^[^@]+@strands-[^@]+/.exec(k)?.[0];
  const shown = new Set([...drawnIds(scene.game, true)].map(strandsOf));
  for (const k of keys) {
    const jacket = vestOf(k);
    const strands = strandsOf(k);
    const old = (jacket && !stay.has(jacket)) || (strands && !shown.has(strands));
    if (gone.has(k.split('@')[0]) || old) scene.textures.remove(k);
  }
  const held = Object.values(scene.textures.list as Record<string, Phaser.Textures.Texture>)
    .flatMap((t) => t.source)
    .reduce((sum, s) => sum + s.width * s.height * 4, 0);
  if (held < ROOMY) return;
  // With those in another colour (`applyHue`).
  const rooms = new Set(all.filter(isRoom).map((a) => a.id));
  for (const k of keys) {
    const id = k.split('@')[0];
    if (rooms.has(id) && !stay.has(id) && scene.textures.exists(k)) scene.textures.remove(k);
  }
}

// Välj stil shows every pattern and accessory of one animal, so meanwhile those of the others are let go.
// Without `species` it is closed: that animal's go too, and what the scene needs comes back.
export function letGoOfPetLooks(scene: Phaser.Scene, species?: string): void {
  const all = manifestOf(scene);
  const needs = [...sceneIds(scene.scene.key, all, shownArt(scene))];
  const look = /^pet_[a-z]+_(?!fur|face)/;
  const hers = all.map((a) => a.id).filter((id) => id.startsWith(`pet_${species}_`));
  letGoOfLayers(scene, species ? [...needs.filter((id) => !look.test(id)), ...hers] : needs);
  if (!species) ensureArt(scene, needs, () => {});
}

// Files fetched ahead (manifest id -> object URL); the scene loaders read them from memory.
const prefetched = new Map<string, string>();
const loaders = new Set<Phaser.Loader.LoaderPlugin>();

// A picture that a closed scene was still unpacking may come after the next scene fetched it too: the one
// that is there stays.
const images = Phaser.Loader.FileTypes.ImageFile.prototype;
const addToCache = images.addToCache;
images.addToCache = function (this: Phaser.Loader.FileTypes.ImageFile) {
  if (!this.loader.textureManager.exists(this.key)) addToCache.call(this);
};

export function queueAssets(scene: Phaser.Scene, assets: AssetEntry[]): void {
  loaders.add(scene.load);
  const { list, inflight, queue } = scene.load;
  const coming = new Set(
    [list, inflight, queue].flatMap((s) => s.entries).map((f) => String(f.key)),
  );
  for (const a of assets) {
    if (coming.has(a.id)) continue; // on its way already
    const blob = prefetched.get(a.id);
    const url = blob ?? assetUrl(a);
    const audio = AUDIO_EXT.test(a.file);
    if (audio) scene.load.audio(a.id, url);
    else scene.load.image(a.id, url);
    // A big picture is let go and loaded again, so its file (a tenth of its size on screen) stays.
    if (blob && !isBig(a) && !isRoom(a))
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

// So that the game also starts without network: what was fetched before the service worker was there (the
// whole first visit) goes through it once more, from the browser's own memory. One at a time.
async function keepArt(all: AssetEntry[]): Promise<void> {
  if (!('serviceWorker' in navigator) || !('caches' in window)) return;
  try {
    const { serviceWorker } = navigator;
    await serviceWorker.ready;
    // On the first visit it takes over the page a moment later.
    if (!serviceWorker.controller)
      await new Promise((go) => {
        serviceWorker.addEventListener('controllerchange', go, { once: true });
        setTimeout(go, 10000);
      });
    if (!serviceWorker.controller) return;
    const kept = await (await caches.open('alea-art-v2')).keys();
    const has = new Set(kept.map((r) => r.url));
    for (const a of all) {
      const url = new URL(assetUrl(a), document.baseURI).href;
      if (!has.has(url)) await fetch(url, { priority: 'low' } as RequestInit);
    }
  } catch {
    // No network any more, or no room: next visit.
  }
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
  // What the menu shows is kept first: without it the next start without network is black.
  void keepArt(manifestOf(scene).filter((a) => textures.exists(a.id)));
  let running = 0;
  const busy = () => [...loaders].some((l) => l.isLoading());
  const pump = (): void => {
    if (!running && !queue.length) void keepArt(manifestOf(scene));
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
