import type Phaser from 'phaser';

// The phone's own back button does the same as the arrow in the game: it closes a pop-up or goes
// back one place, instead of leaving the game. While she is anywhere but the main menu one extra
// history entry is kept, so the browser has something to go back from.
export interface CanGoBack {
  goBack(): boolean;
  letGo?(): boolean; // closes something small first, like the card of a piece of furniture
}

const MARK = 'aleaspel';

export function armBack(): void {
  if ((history.state as Record<string, unknown> | null)?.[MARK]) return;
  history.pushState({ [MARK]: true }, '');
}

export function listenForBack(game: Phaser.Game): void {
  window.addEventListener('popstate', () => {
    const scene = game.scene.getScenes(true)[0] as (Phaser.Scene & Partial<CanGoBack>) | undefined;
    // On the menu nothing is left to close: the next press leaves the game, as on any phone.
    if (scene?.letGo?.() || scene?.goBack?.() || scene?.scene.key !== 'MainMenu') armBack();
  });
}
