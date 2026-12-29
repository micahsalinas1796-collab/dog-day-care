import * as THREE from 'three';
import { audio } from '../audio/audio';
import { setPlayerColor } from './gorilla';

type Skin = 'plain' | 'gold' | 'rainbow';
interface Me { rgb: [number, number, number]; skin: Skin; codes: string[]; name: string }
const KEY = 'willa.me';

/** Codes people can type into the lobby computer. */
const CODES: Record<string, { says: string; skin?: Skin }> = {
  WILLA: { says: 'GOLD FUR UNLOCKED', skin: 'gold' },
  NOCLIP: { says: 'RAINBOW FUR UNLOCKED', skin: 'rainbow' },
  LEVEL0: { says: '+500 GOLD EVERY NEW RUN' },
};

export const me: Me = { rgb: [2, 2, 3], skin: 'plain', codes: [], name: '' };
try { Object.assign(me, JSON.parse(localStorage.getItem(KEY) ?? '{}')); } catch { /* start fresh */ }
export const store = () => { try { localStorage.setItem(KEY, JSON.stringify(me)); } catch { /* optional */ } };
export const hasCode = (c: string) => me.codes.includes(c);
/** The colour other players should see: fur hex and whether it is rainbow. */
export const myFur = { hex: 0, rainbow: false };
export function applyMe() {
  // 0 to 9 per channel, lifted a little so black fur still shows its strands.
  const c = new THREE.Color().setRGB(...me.rgb.map(v => 0.05 + v / 9 * 0.9) as [number, number, number], THREE.SRGBColorSpace);
  myFur.hex = me.skin === 'gold' ? 0xf0a512 : c.getHex(); myFur.rainbow = me.skin === 'rainbow';
  setPlayerColor(myFur.hex, myFur.rainbow);
}

const ROWS: [string, number][][] = [
  [...'1234567890'].map((k): [string, number] => [k, 1]).concat([['DEL', 1.35]]),
  [...'QWERTYUIOP'].map((k): [string, number] => [k, 1]),
  [...'ASDFGHJKL'].map((k): [string, number] => [k, 1]).concat([['ENTER', 2]]),
  [...'ZXCVBNM'].map((k): [string, number] => [k, 1]).concat([['COLOR', 2], ['CODE', 1.8]]),
];
const PITCH = 0.128;

/** The lobby computer: a chunky keyboard you can click, tap, type on, or poke in VR. */
export class Computer {
  readonly group = new THREE.Group();
  tab: 'COLOR' | 'CODE' = 'COLOR';
  private keys: { name: string; mesh: THREE.Mesh; down: number; poked: boolean }[] = [];
  private g: CanvasRenderingContext2D;
  private tex: THREE.CanvasTexture;
  private channel = 0;
  private typed = '';
  private message = '';
  private ray = new THREE.Raycaster();
  private v = new THREE.Vector3();
  private board = new THREE.Group();
  private blink = 0;

  constructor(x: number, z: number) {
    const wood = new THREE.MeshStandardMaterial({ color: 0x8a5f38, roughness: 0.6 }), beige = new THREE.MeshStandardMaterial({ color: 0xd9d0b2, roughness: 0.6 });
    const add = (m: THREE.Material, w: number, h: number, d: number, px: number, py: number, pz: number, to: THREE.Object3D = this.group) => {
      const q = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); q.position.set(px, py, pz); to.add(q); return q;
    };
    add(wood, 2.1, 0.07, 1.05, 0, 0.62, 0);
    for (const s of [-1, 1]) add(wood, 0.08, 0.6, 0.95, s * 0.98, 0.3, 0);
    add(beige, 0.98, 0.66, 0.5, -0.46, 1.12, -0.24);
    add(beige, 0.5, 0.14, 0.4, -0.46, 0.72, -0.24);
    const c = document.createElement('canvas'); c.width = 640; c.height = 420;
    this.g = c.getContext('2d')!;
    this.tex = new THREE.CanvasTexture(c); this.tex.colorSpace = THREE.SRGBColorSpace;
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.56), new THREE.MeshBasicMaterial({ map: this.tex, toneMapped: false }));
    scr.position.set(-0.46, 1.13, 0.013);
    this.group.add(scr);

    this.board.position.set(0, 0.72, 0.3); this.board.rotation.x = 0.42;
    this.group.add(this.board);
    add(beige, 1.62, 0.06, 0.62, 0, -0.045, 0, this.board);
    const dark = new THREE.MeshStandardMaterial({ color: 0x3a3630, roughness: 0.55 }), red = new THREE.MeshStandardMaterial({ color: 0xa82a1b, roughness: 0.55 });
    ROWS.forEach((row, r) => {
      let w = row.reduce((a, k) => a + k[1], 0) * PITCH, x0 = -w / 2;
      for (const [name, size] of row) {
        w = size * PITCH - 0.014;
        const key = add(name.length > 1 ? red : dark, w, 0.05, PITCH - 0.014, x0 + size * PITCH / 2, 0.015, (r - 1.5) * PITCH, this.board);
        const lc = document.createElement('canvas'); lc.width = Math.round(64 * size); lc.height = 64;
        const lg = lc.getContext('2d')!;
        lg.fillStyle = '#fff'; lg.textAlign = 'center'; lg.textBaseline = 'middle'; lg.font = `600 ${name.length > 1 ? 38 : 50}px "Barlow Condensed", sans-serif`;
        lg.fillText(name, lc.width / 2, 34);
        const lt = new THREE.CanvasTexture(lc); lt.colorSpace = THREE.SRGBColorSpace;
        const label = new THREE.Mesh(new THREE.PlaneGeometry(w, PITCH - 0.014).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: lt, transparent: true, toneMapped: false }));
        label.position.y = 0.027;
        key.add(label);
        this.keys.push({ name, mesh: key, down: 0, poked: false });
        x0 += size * PITCH;
      }
    });
    this.group.position.set(x, 0, z);
    this.draw();
  }

  press(name: string) {
    const k = this.keys.find(q => q.name === name);
    if (!k) return;
    k.down = 1;
    audio.play('key');
    if (name === 'COLOR' || name === 'CODE') { this.tab = name; this.message = ''; }
    else if (this.tab === 'COLOR') {
      const ch = 'RGB'.indexOf(name);
      if (ch >= 0) this.channel = ch;
      else if (/^\d$/.test(name)) { me.rgb[this.channel] = +name; me.skin = 'plain'; store(); applyMe(); }
      else if (name === 'ENTER') this.channel = (this.channel + 1) % 3;
    } else if (name === 'DEL') this.typed = this.typed.slice(0, -1);
    else if (name === 'ENTER') this.redeem();
    else if (this.typed.length < 12) { this.typed += name; this.message = ''; }
    this.draw();
  }
  private redeem() {
    const c = CODES[this.typed];
    if (!this.typed) return;
    if (!c) { this.message = 'WRONG CODE'; audio.play('deny'); }
    else {
      this.message = c.says; audio.play('chime');
      if (!me.codes.includes(this.typed)) me.codes.push(this.typed);
      if (c.skin) me.skin = c.skin;
      store(); applyMe();
    }
    this.typed = '';
  }

  /** Which key is under this screen point, if any. */
  pick(ndc: THREE.Vector2, cam: THREE.Camera): string | null {
    this.ray.setFromCamera(ndc, cam);
    const hit = this.ray.intersectObjects(this.keys.map(k => k.mesh), false)[0];
    return this.keys.find(k => k.mesh === hit?.object)?.name ?? null;
  }
  touched(ndc: THREE.Vector2, cam: THREE.Camera) { this.ray.setFromCamera(ndc, cam); const h = this.ray.intersectObject(this.group, true)[0]; return !!h && h.distance < 9; }

  /** VR: a fingertip inside a key presses it once, until it leaves. */
  poke(tips: THREE.Vector3[]): boolean {
    let any = false;
    for (const k of this.keys) {
      const inside = tips.some(t => { const p = k.mesh.worldToLocal(this.v.copy(t)), b = (k.mesh.geometry as THREE.BoxGeometry).parameters; return Math.abs(p.x) < b.width / 2 && Math.abs(p.z) < b.depth / 2 && p.y < 0.05 && p.y > -0.12; });
      if (inside && !k.poked) { this.press(k.name); any = true; }
      k.poked = inside;
    }
    return any;
  }

  update(dt: number) {
    for (const k of this.keys) { k.down = Math.max(0, k.down - dt * 7); k.mesh.position.y = 0.015 - k.down * 0.022; }
    const b = this.blink; this.blink += dt * 1.6;
    if (Math.floor(b) !== Math.floor(this.blink)) this.draw();
  }

  private draw() {
    const g = this.g, f = (n: number) => { g.font = `600 ${n}px "Barlow Condensed", sans-serif`; }, on = Math.floor(this.blink) % 2 === 0;
    g.fillStyle = '#102a4c'; g.fillRect(0, 0, 640, 420);
    g.textAlign = 'left';
    ['COLOR', 'CODE'].forEach((t, i) => {
      const a = this.tab === t;
      g.fillStyle = a ? '#fff3c4' : '#1f4374'; g.fillRect(24 + i * 150, 20, 138, 56);
      g.fillStyle = a ? '#102a4c' : '#fff3c4'; f(40); g.fillText(t, 44 + i * 150, 62);
    });
    if (this.tab === 'COLOR') {
      ['RED', 'GREEN', 'BLUE'].forEach((t, i) => {
        const y = 116 + i * 74, a = this.channel === i;
        if (a) { g.fillStyle = '#1f4374'; g.fillRect(24, y - 8, 592, 66); }
        g.fillStyle = '#fff3c4'; f(46); g.fillText(t, 40, y + 42); g.fillText(String(me.rgb[i]), 190, y + 42);
        for (let k = 0; k < 9; k++) { g.fillStyle = k < me.rgb[i] ? ['#ff5a48', '#58d06a', '#5aa6ff'][i] : '#0b1d36'; g.fillRect(238 + k * 41, y + 6, 35, 38); }
      });
      g.fillStyle = '#fff3c4'; f(32); g.fillText('Press R, G or B, then a number 0 to 9', 40, 390);
    } else {
      f(38); g.fillStyle = '#fff3c4'; g.fillText('Type a code, then press ENTER', 40, 140);
      g.fillStyle = '#0b1d36'; g.fillRect(40, 170, 560, 90);
      g.fillStyle = '#fff3c4'; f(68); g.fillText(this.typed + (on ? '_' : ''), 60, 238);
      g.fillStyle = this.message === 'WRONG CODE' ? '#ff8d7e' : '#8df0a0'; f(44); g.fillText(this.message, 40, 340);
    }
    this.tex.needsUpdate = true;
  }

  dispose() {
    this.group.removeFromParent();
    this.group.traverse(o => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); const m = o.material as THREE.MeshBasicMaterial; m.map?.dispose(); m.dispose(); } });
  }
}
