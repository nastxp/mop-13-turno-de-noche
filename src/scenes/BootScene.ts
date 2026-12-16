import Phaser from 'phaser';
import { generateAllTextures } from '../gfx/sprites';
import { playerLook } from '../data/crew';
import { saves } from '../systems/SaveManager';
import { ui } from '../ui/UI';

/** Genera todo el pixel art antes de mostrar la portada. */
export class BootScene extends Phaser.Scene {
  constructor() { super('Boot'); }

  create() {
    const look = saves.data.look;
    generateAllTextures(this, playerLook(look.uniform, look.hat));
    this.registry.set('lookKey', JSON.stringify(look));
    ui.refreshIcons();
    ui.showMenu();
    this.scene.stop();
    let frames = 0;
    const hide = () => { if (++frames < 3) return; document.getElementById('boot')?.remove(); this.game.events.off(Phaser.Core.Events.POST_RENDER, hide); };
    this.game.events.on(Phaser.Core.Events.POST_RENDER, hide);
  }
}
