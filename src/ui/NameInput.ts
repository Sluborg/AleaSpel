import Phaser from 'phaser';
import { FONT, GAME_WIDTH } from '../config';
import theme from './theme.json';
import { createButton } from './Button';
import { openPanel, PANEL_DEPTH } from './Panel';

const MAX_LENGTH = 16;

// Pop-up with a text field for naming. Klar calls onDone with the trimmed name (an empty field
// keeps the name that was there); closing the pop-up changes nothing.
export function openNameInput(
  scene: Phaser.Scene,
  current: string,
  onDone: (name: string) => void,
  options: { title?: string; onCancel?: () => void } = {},
): void {
  const panel = openPanel(scene, options.title ?? 'Vad heter hon?', {
    top: 350,
    bottom: 830,
    onClose: options.onCancel,
  });

  const input = document.createElement('input');
  input.type = 'text';
  input.value = current;
  input.maxLength = MAX_LENGTH;
  input.enterKeyHint = 'done';
  input.autocomplete = 'off';
  Object.assign(input.style, {
    width: '560px',
    height: theme.touch + 'px',
    fontSize: theme.type.title + 'px',
    fontFamily: FONT,
    padding: '0 ' + theme.space.inset + 'px',
    border: '4px solid ' + theme.line,
    color: theme.plum,
    background: theme.paper,
    outline: 'none',
    fontWeight: 'bold',
    borderRadius: theme.inputRadius + 'px',
    boxSizing: 'border-box',
    userSelect: 'text',
    webkitUserSelect: 'text',
    textAlign: 'center',
  });
  // Not inside the panel: DOM elements sit above the canvas on their own.
  // In a box of its own: Phaser measures the outermost element, and an input reports itself without
  // its border and padding, which put the field off centre.
  const box = document.createElement('div');
  box.append(input);
  const dom = scene.add
    .dom(GAME_WIDTH / 2, 565, box)
    .setScrollFactor(0, 1)
    .setDepth(PANEL_DEPTH + 1);
  panel.onDestroy(() => dom.destroy());

  const confirm = () => {
    const name = input.value.trim().slice(0, MAX_LENGTH) || current;
    panel.close();
    onDone(name);
  };
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') confirm();
  });
  // A tap in the field is for changing a letter: unmark, so the phone puts the cursor there.
  input.addEventListener('pointerdown', () => {
    const end = input.value.length;
    if (input.selectionStart === 0 && input.selectionEnd === end) input.setSelectionRange(end, end);
  });
  panel.add(createButton(scene, GAME_WIDTH / 2, 730, 'Klar', confirm));
  // In the same moment as her tap, so the keyboard opens at once and no letter is lost; once more
  // for browsers that move focus back to the canvas after the tap.
  // The name is marked, so what she types takes its place.
  input.focus();
  input.select();
  setTimeout(() => {
    if (!input.isConnected || document.activeElement === input) return;
    input.focus();
    input.select();
  }, 50);
}
