import Phaser from 'phaser';
import { registerSW } from 'virtual:pwa-register';
import { COLORS, GAME_HEIGHT, GAME_WIDTH, measureBleed, view } from './config';
import { AvatarEditorScene } from './scenes/AvatarEditorScene';
import { BootScene } from './scenes/BootScene';
import { ClubhouseScene } from './scenes/ClubhouseScene';
import { FriendScene } from './scenes/FriendScene';
import { FriendsScene } from './scenes/FriendsScene';
import { GardenScene } from './scenes/GardenScene';
import { GiftScene } from './scenes/GiftScene';
import { GymScene } from './scenes/GymScene';
import { HomeScene } from './scenes/HomeScene';
import { SkyScene } from './scenes/SkyScene';
import { MainMenuScene } from './scenes/MainMenuScene';
import { TeamCompetitionScene } from './scenes/TeamCompetitionScene';
import { ColorMemoryScene } from './scenes/minigames/ColorMemoryScene';
import { OrderGameScene } from './scenes/minigames/OrderGameScene';
import { TimingGameScene } from './scenes/minigames/TimingGameScene';
import { PetsScene } from './scenes/PetsScene';
import { WardrobeScene } from './scenes/WardrobeScene';
import { ShopScene } from './scenes/ShopScene';
import { MoveLabScene } from './scenes/MoveLabScene';
import { MakeupScene } from './scenes/MakeupScene';
import { BarsScene } from './scenes/minigames/BarsScene';
import { BeamScene } from './scenes/minigames/BeamScene';
import { TrampolineScene } from './scenes/minigames/TrampolineScene';
import { FloorScene } from './scenes/minigames/FloorScene';
import { VaultScene } from './scenes/minigames/VaultScene';
import { PreloadScene } from './scenes/PreloadScene';
import { TUNES } from './data/music';
import { GymnastView } from './ui/GymnastView';
import { SaveService } from './services/SaveService';
import { sharpen } from './ui/sharp';
import { renderTune, Sound } from './services/Sound';
import { listenForBack } from './services/Back';
import { fitCamera } from './ui/fit';

// Auto-update: a new deploy is fetched while she plays, and the page reloads with it in the main menu,
// never in the middle of a game or a name.
let newer = false;
const useNewer = () => {
  // Not while the phone refuses her save: it would be gone.
  if (
    newer &&
    !SaveService.full &&
    game.scene.isActive('MainMenu') &&
    !game.input.activePointer?.isDown
  )
    location.reload();
};
setInterval(useNewer, 1000);
registerSW({
  immediate: true,
  onNeedReload() {
    newer = true;
    useNewer();
  },
  onRegisteredSW(_url, registration) {
    if (registration) setInterval(() => registration.update(), 60 * 60 * 1000);
  },
});

// Block pinch zoom, double-tap zoom and page scroll.
const prevent = (e: Event) => e.preventDefault();
document.addEventListener('gesturestart', prevent);
document.addEventListener('touchmove', (e) => e.touches.length > 1 && e.preventDefault(), {
  passive: false,
});
document.addEventListener('dblclick', prevent);

// Portrait phones: the canvas has the screen's shape to within a pixel, so CSS stretches it over the
// last one. Wide windows keep their side bands.
function fillScreen(): void {
  const ratio = (GAME_HEIGHT + 2 * view.bleed) / GAME_WIDTH;
  const gap = Math.abs(window.innerHeight - window.innerWidth * ratio);
  document.getElementById('game')?.classList.toggle('fills', gap < 3);
}

view.bleed = measureBleed();
fillScreen();
const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  backgroundColor: COLORS.background,
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: GAME_WIDTH,
    height: GAME_HEIGHT + 2 * view.bleed,
  },
  // Icons, furniture and pets are drawn much smaller than their files: without steps in between the
  // edges get jagged and fur gets speckled.
  render: { mipmapFilter: 'LINEAR_MIPMAP_LINEAR' },
  // A picture that did not come (no network): nothing, not Phaser's black and green box.
  images: {
    missing:
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR4nGNgAAIAAAUAAXpeqz8AAAAASUVORK5CYII=',
  },
  input: { activePointers: 2 },
  dom: { createContainer: true },
  scene: [
    BootScene,
    PreloadScene,

    MainMenuScene,
    SkyScene,
    AvatarEditorScene,
    HomeScene,
    GardenScene,
    GiftScene,
    ClubhouseScene,
    GymScene,
    TeamCompetitionScene,
    OrderGameScene,
    TimingGameScene,
    ColorMemoryScene,
    PetsScene,
    WardrobeScene,
    TrampolineScene,
    FloorScene,
    BeamScene,
    BarsScene,
    VaultScene,
    ShopScene,
    MoveLabScene,
    MakeupScene,
    FriendsScene,
    FriendScene,
  ],
});

listenForBack(game);
game.events.once(Phaser.Core.Events.READY, () => {
  sharpen(game);
  game.scene.getScene('MainMenu').events.on(Phaser.Scenes.Events.CREATE, useNewer);
});

// The game is open in two windows (the app and a tab), and something was saved in the other one: this one
// is behind. It saves nothing more, and starts over with the new save when she comes back to it.
window.addEventListener('storage', (e) => SaveService.savedElsewhere(e.key, e.newValue));
const catchUp = () => SaveService.behind && !document.hidden && location.reload();
document.addEventListener('visibilitychange', catchUp);
window.addEventListener('focus', catchUp);
window.addEventListener('pointerdown', catchUp, true);

// She has made room on the phone and is back.
document.addEventListener('visibilitychange', () => !document.hidden && SaveService.retry());

// Test hook: with ?debug in the URL the game object is reachable from the browser console and
// from the headless test runner. Never used by game code.
if (new URLSearchParams(location.search).has('debug')) {
  Object.assign(window, {
    __game: game,
    __save: SaveService,
    __GymnastView: GymnastView, // for scale in check:rooms
    __sound: { Sound, renderTune, TUNES },
  });
}

// On its side the phone shows a sign instead of the game (index.html, #turn), and the game waits. Not when
// only the page is low: a keyboard for her name, or half the screen.
const low = matchMedia('(orientation: landscape) and (max-height: 480px) and (pointer: coarse)');
let lying = false;
const waitForTurn = () => {
  const now =
    low.matches &&
    !(document.activeElement instanceof HTMLInputElement) &&
    (screen.orientation?.type ?? 'landscape').startsWith('landscape');
  if (now === lying) return;
  lying = now;
  document.getElementById('turn')?.classList.toggle('on', now);
  if (!game.isBooted) return;
  if (now) game.pause();
  else game.resume();
};
low.addEventListener('change', waitForTurn);
screen.orientation?.addEventListener?.('change', waitForTurn);
document.addEventListener('focusin', waitForTurn);
document.addEventListener('focusout', () => setTimeout(waitForTurn)); // the focus has moved then
waitForTurn();
game.events.once(Phaser.Core.Events.READY, () => lying && game.pause());

// Follow the screen: rotation, a split screen or the browser bar changing the height.
let resizeTimer: number | undefined;
window.addEventListener('resize', () => {
  window.clearTimeout(resizeTimer);
  resizeTimer = window.setTimeout(() => {
    const bleed = measureBleed();
    if (bleed === view.bleed) {
      fillScreen();
      game.scale.refresh();
      return;
    }
    view.bleed = bleed;
    fillScreen();
    game.scale.setGameSize(GAME_WIDTH, GAME_HEIGHT + 2 * bleed);
    for (const scene of game.scene.getScenes(true)) fitCamera(scene);
  }, 150);
});
