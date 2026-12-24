import type Phaser from 'phaser';
import { FONT } from '../config';
import { Cloud } from '../services/Cloud';
import { paint } from './Button';
import theme from './theme.json';

// The number on Vänner in the main menu: greetings and questions that wait for her.
export function friendsNews(scene: Phaser.Scene, x: number, y: number): void {
  const dot = scene.add.circle(x, y, 22, paint(theme.berry));
  const number = scene.add
    .text(x, y, '', { fontFamily: FONT, fontSize: '26px', fontStyle: 'bold', color: '#ffffff' })
    .setOrigin(0.5);
  const draw = () => {
    dot.setVisible(Cloud.news > 0);
    number.setText(Cloud.news ? String(Math.min(Cloud.news, 99)) : '');
  };
  draw();
  scene.events.once('shutdown', Cloud.listen(draw));
  void Cloud.look().catch(() => undefined); // without a connection there is no news
}
