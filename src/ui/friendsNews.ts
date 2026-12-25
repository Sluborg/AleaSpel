import type Phaser from 'phaser';
import { FONT } from '../config';
import { Cloud } from '../services/Cloud';
import { paint } from './Button';
import theme from './theme.json';

// On Vänner in the main menu: how many greetings and questions wait for her, or a ! when her team is
// on another phone.
export function friendsNews(scene: Phaser.Scene, x: number, y: number): void {
  const dot = scene.add.circle(x, y, 22, paint(theme.berry));
  const number = scene.add
    .text(x, y, '', { fontFamily: FONT, fontSize: '26px', fontStyle: 'bold', color: '#ffffff' })
    .setOrigin(0.5);
  const draw = () => {
    const news = Cloud.moved ? '!' : Cloud.news ? String(Math.min(Cloud.news, 99)) : '';
    dot.setVisible(!!news);
    number.setText(news);
  };
  draw();
  scene.events.once('shutdown', Cloud.listen(draw));
  void Cloud.look().catch(() => undefined); // without a connection there is no news
}
