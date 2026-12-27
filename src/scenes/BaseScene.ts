import { whereIs, type ShopItem } from '../data/shop';
import Phaser from 'phaser';
import { COLORS, FONT, GAME_WIDTH, MIN_TOUCH } from '../config';
import { letGoOfLayers, missingAssets, queueAssets } from '../services/AssetStream';
import { armBack, type CanGoBack } from '../services/Back';
import { SaveService } from '../services/SaveService';
import { Sound } from '../services/Sound';
import { createButton } from '../ui/Button';
import { dusk } from '../ui/dusk';
import { fitCamera } from '../ui/fit';
import { iconText, type IconText } from '../ui/IconText';
import { dismissTopPanel, panelCount } from '../ui/Panel';
import { soundToggle } from '../ui/soundToggle';
import { isTap, settleTaps } from '../ui/tap';
import { toast } from '../ui/toast';

// Registry key: the place she came from when she entered a scene from somewhere else than the menu.
const cameFrom = (key: string) => `from.${key}`;
export const OFFLINE = 'offline';
// The look she works on (Vardag, Träning, Fest), until she is back in the menu.
export const LOOK = 'look';
export const SHOP_PLACE = 'shopPlace'; // how far down the list in Butiken she was when she left it
export const VISITED = 'visited'; // the pet she went to from Lagrummet, on the same walk
let told = false; // that the phone does not take her save
const GUEST_ROOMS = new Set(['Home', 'Clubhouse']);

export abstract class BaseScene extends Phaser.Scene implements CanGoBack {
  private back?: () => void;

  // Runs on every start, before preload and create: centre the design area on tall screens.
  init(): void {
    // A visit to a friend lasts as long as she is in the friend's rooms.
    if (!GUEST_ROOMS.has(this.scene.key)) SaveService.visit(undefined);
    this.leaveOnce();
    fitCamera(this);
    letGoOfLayers(this); // the scene before is gone, and so are its clothes
    Sound.enter(this);
    this.back = undefined;
    this.events.once(Phaser.Scenes.Events.CREATE, () => settleTaps());
    this.input.on('gameobjectup', (p: Phaser.Input.Pointer) => isTap(p) && Sound.tap());
    this.events.once(Phaser.Scenes.Events.CREATE, () => {
      if (!SaveService.retry() && (!told || this.scene.key === 'MainMenu')) this.notSaved();
    });
    SaveService.onFull = () => {
      told = false; // a scene that is still being made says it when it is there
      if (this.scene.isActive()) this.notSaved();
    };
    if (this.scene.key === 'MainMenu') {
      for (const key of Object.keys(this.registry.getAll()))
        if ([LOOK, VISITED, SHOP_PLACE].includes(key) || key.startsWith(cameFrom('')))
          this.registry.remove(key);
      this.events.once(Phaser.Scenes.Events.CREATE, () => {
        soundToggle(this, 654, 186);
        // Set by Preload when a picture did not come.
        if (this.registry.get(OFFLINE)) this.offline();
        this.registry.remove(OFFLINE);
        this.whenOnline();
      });
      return;
    }
    armBack();
    // A short fade instead of a hard cut between places.
    this.events.once(Phaser.Scenes.Events.CREATE, () =>
      this.cameras.main.fadeIn(180, 0x47, 0x32, 0x61),
    );
    // The evening meadow shows only while the scene's own art loads.
    const evening = dusk(this);
    this.events.once(Phaser.Scenes.Events.CREATE, () => evening?.destroy());
  }

  preload(): void {
    // Preload just tried to fetch what the menu needs.
    if (this.scene.key === 'MainMenu' && this.registry.get(OFFLINE)) return;
    const missing = missingAssets(this);
    if (!missing.length) return;
    const label = this.add
      .text(GAME_WIDTH / 2, 640, 'Laddar…', {
        fontFamily: FONT,
        fontSize: '36px',
        color: COLORS.text,
      })
      .setOrigin(0.5);
    const progress = (p: number) => label.setText('Laddar… ' + Math.round(p * 100) + ' %');
    this.load.on('progress', progress);
    this.load.once('complete', () => {
      this.load.off('progress', progress);
      label.destroy();
    });
    let gone = false;
    this.load.once(Phaser.Loader.Events.FILE_LOAD_ERROR, () => (gone = true));
    this.events.once(Phaser.Scenes.Events.CREATE, () => {
      if (gone) this.offline();
    });
    queueAssets(this, missing);
  }

  // She leaves for one place: two thumbs that lift together on two doors would open both, one on top
  // of the other. The first counts, and what the other one pressed is no longer a tap.
  private leaveOnce(): void {
    const { start, restart } = Phaser.Scenes.ScenePlugin.prototype;
    let left = false;
    const first = () => {
      if (left) return false;
      settleTaps();
      return (left = true);
    };
    this.scene.start = (key, data) => (first() ? start.call(this.scene, key, data) : this.scene);
    this.scene.restart = (data) => (first() ? restart.call(this.scene, data) : this.scene);
  }

  // The menu opened without some of its pictures: they come when there is internet again.
  private whenOnline(): void {
    if (!missingAssets(this).length) return;
    const again = () => {
      if (!panelCount(this)) this.scene.restart();
    };
    window.addEventListener('online', again);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () =>
      window.removeEventListener('online', again),
    );
  }

  private offline(): void {
    toast(this, 'Inget internet just nu.\nEn del bilder saknas.');
  }

  // The phone does not take her save: told when it happens, and again in the menu while it lasts.
  private notSaved(): void {
    told = true;
    toast(this, 'Det går inte att spara just nu.\nTelefonen kan vara full!', 330, 5000);
  }

  // The scene's name on a light pill, at the same place everywhere. `x` and `maxWidth` make room
  // for a wide button in the right corner.
  protected addTitle(title: string, x = GAME_WIDTH / 2, maxWidth = 420): IconText {
    return this.addPill(title, x, 79, maxWidth).setDepth(39000);
  }

  protected addPill(text: string, x: number, y: number, maxWidth: number, size = 42): IconText {
    return iconText(this, x, y, text, { size, pill: true, maxWidth }).setScrollFactor(0, 1);
  }

  // How many medals the team has, in the right corner where the main menu shows them too.
  protected addMedals(): IconText {
    return iconText(this, GAME_WIDTH - 20, 79, `🏅 ${SaveService.get().medals}`, {
      size: 36,
      pill: true,
      originX: 1,
      maxWidth: 170,
    });
  }

  // The place she came here from with `visit`.
  protected get origin(): string | undefined {
    return this.registry.get(cameFrom(this.scene.key)) as string | undefined;
  }

  // Go somewhere from inside a place (a door, a pet, Gå dit): its back arrow returns here.
  protected visit(key: string, data?: object): void {
    this.leadBack(key, this.scene.key);
    this.scene.start(key, data);
  }

  // The back arrow in `key` leads to `parent`. A place is on the way back only once: if she has been
  // there before on this walk, the way goes past the old visit. Otherwise the arrow could lead round
  // and round (Hus, Lag, Garderob, Butik, Hus ...) and never to the menu.
  protected leadBack(key: string, parent = 'MainMenu'): void {
    if (parent === key) return;
    const up = (k: string) => this.registry.get(cameFrom(k)) as string | undefined;
    for (let at: string | undefined = parent; at; at = up(at)) {
      if (up(at) !== key) continue;
      this.registry.set(cameFrom(at), up(key) ?? 'MainMenu');
      break;
    }
    this.registry.set(cameFrom(key), parent);
  }

  // To a thing she has got: clothes come on in Garderob, a piece of furniture lies first in Låda.
  protected visitThing(item: Pick<ShopItem, 'id' | 'kind'>): void {
    const { scene } = whereIs(item);
    if (scene === 'Wardrobe')
      this.visit(scene, { gymnastId: SaveService.activeGymnast().id, wear: item.id });
    else this.visit(scene, { show: item.id });
  }

  // To the room next door (the tabs in Huset): the back arrow there leads where this one leads.
  protected swapTo(key: string): void {
    this.leadBack(key, this.origin);
    this.scene.start(key);
  }

  // The phone's back button: a pop-up closes first, then the same as the arrow.
  goBack(): boolean {
    if (dismissTopPanel(this)) return true;
    this.back?.();
    return !!this.back;
  }

  protected setBack(run: () => void): void {
    this.back = run;
  }

  // Always in the upper left. Without a target it goes back to where she came from.
  protected addBackButton(target?: string, data?: object): Phaser.GameObjects.Container {
    this.back ??= () => this.scene.start(target ?? this.origin ?? 'MainMenu', data);
    const pad = 20;
    const button = createButton(
      this,
      pad + MIN_TOUCH / 2,
      pad + MIN_TOUCH / 2,
      '',
      () => this.goBack(),
      { width: MIN_TOUCH },
    );
    // A drawn arrow sits exactly in the middle (the ← glyph's font metrics put it off-centre).
    const arrow = this.add.graphics();
    arrow.fillStyle(0xffffff, 1);
    arrow.fillRoundedRect(-8, -6, 28, 12, 6);
    arrow.fillTriangle(-22, 0, -4, -18, -4, 18);
    button.add(arrow);
    return button.setDepth(1000).setScrollFactor(0, 1);
  }
}
