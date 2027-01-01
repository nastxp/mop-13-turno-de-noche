import Phaser from 'phaser';
import { generateAllTextures } from '../gfx/sprites';
import { playerLook } from '../data/crew';
import { saves } from '../systems/SaveManager';
import { steam } from '../net/Net';
import { ui } from '../ui/UI';

/** Prepara las texturas internas que identifican los objetos de la simulación. */
export class BootScene extends Phaser.Scene {
  constructor() { super('Boot'); }

  create() {
    const look = saves.data.look;
    generateAllTextures(this, playerLook(look.uniform, look.hat));
    this.registry.set('lookKey', JSON.stringify(look));
    ui.showMenu();
    const params = new URLSearchParams(location.search);
    const challenge = params.get('reto');
    if (challenge && !params.has('sala') && !steam?.invited()) ui.showSharedChallenge(challenge);
    this.scene.stop();
    let frames = 0;
    const hide = () => { if (++frames < 3) return; document.getElementById('boot')?.remove(); this.game.events.off(Phaser.Core.Events.POST_RENDER, hide); };
    this.game.events.on(Phaser.Core.Events.POST_RENDER, hide);
  }
}
