import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { FilmShader, PHONE } from './shading';
import { World, HEIGHT, makeRng } from './world';
import { Gorilla, LOOKS, lootGeometry, makeArm, playerFx, furQuality } from './gorilla';
import type { Limb, Look } from './gorilla';
import { Mate, Monster, MONSTER_NAMES } from './actors';
import type { MonsterKind } from './actors';
import { Computer, applyMe, hasCode, me, myFur } from './computer';
import { Net, cleanName, num } from './net';
import type { Json, OpenGame } from './net';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { audio } from '../audio/audio';
import type { Sfx } from '../audio/audio';

export type Phase = 'title' | 'play' | 'pause' | 'shop' | 'over';
export type Mode = 'heist' | 'monster';
export type UpgradeId = 'pack' | 'speed' | 'quiet' | 'chest' | 'can' | 'heart';

export const UPGRADES: { id: UpgradeId; name: string; text: string; cost: number; max: number }[] = [
  { id: 'pack', name: 'Bigger hands', text: 'Carry one more piece of gold', cost: 300, max: 3 },
  { id: 'speed', name: 'Leg day', text: 'Move 8% faster and sprint for longer', cost: 350, max: 3 },
  { id: 'quiet', name: 'Soft knuckles', text: 'Your steps carry 20% less far', cost: 300, max: 3 },
  { id: 'chest', name: 'Barrel chest', text: 'Chest beat recharges faster and stuns longer', cost: 400, max: 3 },
  { id: 'can', name: 'Six-pack', text: 'Two more cans to throw each night', cost: 200, max: 3 },
  { id: 'heart', name: 'Patch up', text: 'Win back one lost life', cost: 500, max: 99 },
];

export interface Save { night: number; gold: number; lives: number; up: Record<UpgradeId, number> }
const freshSave = (): Save => ({ night: 1, gold: 0, lives: 3, up: { pack: 0, speed: 0, quiet: 0, chest: 0, can: 0, heart: 0 } });
const RUN = 'willa.run', BEST = 'willa.best';
function read<T>(k: string): T | null { try { return JSON.parse(localStorage.getItem(k) ?? 'null') as T | null; } catch { return null; } }
function write(k: string, v: unknown) { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage is optional */ } }
{ // Carry over a run saved under the game's first name.
  const old = read<Save & { up: { banana?: number } }>('silverback.run');
  if (old && !read(RUN)) { old.up.can = old.up.banana ?? 0; delete old.up.banana; write(RUN, old); write(BEST, read('silverback.best')); }
  write('silverback.run', null);
}

export interface Hud {
  phase: Phase; mode: Mode; night: number; best: number; gold: number; banked: number; quota: number; lives: number; time: number;
  carrying: number; pack: number; stamina: number; noise: number; beat: number; cans: number; home: number; homeDist: number;
  prompt: string; danger: number; hidden: boolean; blackout: boolean; crouch: boolean; light: boolean; up: Record<UpgradeId, number>;
  catches: number; won: boolean; reason: string; hurt: number; canContinue: number; vr: boolean; newThreat: string; atComputer: boolean;
  menu: boolean; net: { status: Net['status']; busy: boolean; error: string; code: string; host: boolean; players: string[]; games: OpenGame[] };
}
/** Anyone a monster can hunt: you, or a friend in your game. */
export interface Prey {
  readonly pos: THREE.Vector3; readonly crouching: boolean; readonly hidden: boolean; readonly lightOn: boolean; readonly noiseLevel: number;
  readonly vulnerable: boolean; sees(p: THREE.Vector3, h: number): boolean;
}
export type Tone = 'good' | 'bad' | 'info';

export class Loot {
  readonly pos = new THREE.Vector3();
  claimed = false;
  gone = false;
  id = 0;
  /** Which friend is holding this, as the host knows it. */
  owner = '';
  moved = false;
  touched = -9;
  constructor(readonly mesh: THREE.Object3D, readonly value: number, readonly heavy: boolean, readonly name: string, p: THREE.Vector3) { this.pos.copy(p); this.rest(); }
  private rest() { this.mesh.position.copy(this.pos); this.mesh.position.y += 0.3; this.mesh.visible = true; }
  take() { this.gone = true; this.claimed = false; this.mesh.visible = false; }
  release(p: THREE.Vector3) { this.pos.set(p.x, 0, p.z); this.moved = true; this.owner = ''; this.gone = false; this.claimed = false; this.rest(); }
  putBack() { this.gone = false; this.rest(); }
  follow(root: THREE.Object3D, s: number) {
    this.mesh.visible = true;
    this.mesh.position.set(0, 0.75 * s, 0.75 * s).applyAxisAngle(THREE.Object3D.DEFAULT_UP, root.rotation.y).add(root.position);
  }
}

const RED = new THREE.Color(0xff6a4a), RED_LOW = new THREE.Color(0x6b1c10);
/** Another player's ape. */
class Friend implements Prey {
  readonly pos = new THREE.Vector3();
  readonly to = new THREE.Vector3();
  ape: Gorilla | null = null;
  name = ''; fur = ''; yaw = 0; pitch = 0; toYaw = 0;
  crouching = false; hidden = false; lightOn = false; open = false; beating = false; carrying = false;
  noiseLevel = 0; round = -1; grace = 0; fresh = true; gap = 0;
  private tag: THREE.Sprite | null = null;
  constructor(private g: Game, readonly peer: string) {}
  get vulnerable() { return this.open && this.grace <= 0 && this.round === this.g.roundTag && (this.g.blackout || !this.g.world.inHub(this.pos)); }
  sees(p: THREE.Vector3, h: number) {
    const c = Math.cos(this.pitch);
    return this.round === this.g.roundTag && this.g.inView(this.pos, new THREE.Vector3(-Math.sin(this.yaw) * c, Math.sin(this.pitch), -Math.cos(this.yaw) * c), p, h, 0.68);
  }
  dress(name: string, hex: number, rainbow: boolean) {
    const key = `${name}|${hex}|${rainbow}`;
    if (key === this.fur) return;
    this.fur = key; this.name = name;
    this.remove();
    const look: Look = { ...LOOKS.player, fur: hex, silver: new THREE.Color(hex).lerp(new THREE.Color(0xffffff), 0.16).getHex(), rainbow };
    this.ape = new Gorilla(look);
    const c = document.createElement('canvas'); c.width = 320; c.height = 72;
    const q = c.getContext('2d')!;
    q.font = '600 46px "Barlow Condensed", sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle';
    const w = Math.min(310, q.measureText(name).width + 36);
    q.fillStyle = 'rgba(43,34,12,.85)'; q.fillRect(160 - w / 2, 4, w, 62);
    q.fillStyle = '#fff8dd'; q.fillText(name, 160, 38, 290);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    this.tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, toneMapped: false, fog: false }));
    this.tag.scale.set(1.1, 0.25, 1); this.tag.position.y = 1.95;
    this.ape.root.add(this.tag);
    this.g.scene.add(this.ape.root);
  }
  update(dt: number) {
    this.grace -= dt;
    const jump = this.fresh || this.pos.distanceTo(this.to) > 6, k = jump ? 1 : Math.min(1, dt * 11), ox = this.pos.x, oz = this.pos.z;
    this.fresh = false;
    this.pos.lerp(this.to, k);
    this.yaw += Math.atan2(Math.sin(this.toYaw - this.yaw), Math.cos(this.toYaw - this.yaw)) * k;
    if (!this.ape) return;
    const r = this.ape.root;
    r.visible = this.round === this.g.roundTag;
    if (!r.visible) return;
    r.position.set(this.pos.x, Math.max(0, this.pos.y - (this.crouching ? 0.66 : 1.2)), this.pos.z);
    r.rotation.y = this.yaw + Math.PI;
    r.scale.y += ((this.crouching ? 0.66 : 1) - r.scale.y) * k;
    this.ape.lookPitch = Math.max(-0.6, Math.min(0.7, this.pitch));
    this.ape.pose = this.beating ? 'beat' : this.carrying ? 'carry' : 'walk';
    const s = jump ? 0 : Math.hypot(this.pos.x - ox, this.pos.z - oz) / dt;
    if (this.ape.update(dt, s < 0.15 ? 0 : Math.min(7, s))) this.g.sfxAt('step', this.pos, this.crouching ? 0.1 : 0.5, 14);
  }
  remove() {
    this.ape?.root.removeFromParent(); this.ape = null;
    if (this.tag) { this.tag.material.map?.dispose(); this.tag.material.dispose(); this.tag = null; }
  }
}

const UP = new THREE.Vector3(0, 1, 0);
const ARM_POLE = [new THREE.Vector3(-1, -0.6, 0.4), new THREE.Vector3(1, -0.6, 0.4)];

export class Game {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(78, 1, 0.05, 70);
  readonly renderer: THREE.WebGLRenderer;
  world!: World;
  phase: Phase = 'title';
  mode: Mode = 'heist';
  time = 0;
  /** Player head position in the world. */
  readonly pos = new THREE.Vector3(0, 1.2, 2);
  noiseLevel = 0;
  crouching = false;
  hidden = false;
  lightOn = false;
  blackout = false;
  readonly touch = { x: 0, y: 0, sprint: false, climb: false };

  private save = freshSave();
  private rig = new THREE.Group();
  private composer: EffectComposer | null = null;
  private film = new ShaderPass(FilmShader);
  private torch = new THREE.SpotLight(0xffe2b0, 14, 28, 0.62, 0.6, 0.95);
  private hemi = new THREE.HemisphereLight(0xfff4d2, 0xb39a5c, 2);
  private sun = new THREE.DirectionalLight(0xfff3da, 1.5);
  private pool: THREE.PointLight[] = [];
  private probeIn = 0;
  private resizeNext = false;
  private room: THREE.WebGLRenderTarget | null = null;
  private dust: THREE.Points;
  private goldMat: THREE.MeshStandardMaterial;
  private gemMat: THREE.MeshStandardMaterial;
  private monsters: Monster[] = [];
  private mates: Mate[] = [];
  private loot: Loot[] = [];
  private held: Loot[] = [];
  private thrown: { mesh: THREE.Mesh; v: THREE.Vector3; life: number; landed: boolean }[] = [];
  private poser: Gorilla | null = null;
  private arms: Limb[];
  private armRoot = new THREE.Group();
  private handAt = [new THREE.Vector3(), new THREE.Vector3()];

  private yaw = Math.PI; // the camera looks along -z at yaw 0
  private pitch = 0;
  private vel = new THREE.Vector3();
  private grounded = true;
  private stride = 0;
  private stamina = 1;
  private winded = false;
  private climbing = false;
  private keys = new Set<string>();
  private reachT = 0;
  private beatT = 0;
  private beatCd = 0;
  private cans = 3;
  private banked = 0;
  private quota = 0;
  private left = 0;
  private catches = 0;
  private grace = 0;
  private scare: { m: Monster; t: number } | null = null;
  private won = false;
  private reason = '';
  private hurt = 0;
  private heart = 0;
  private drip = 3;
  private danger = 0;
  private prompt = '';
  private last = 0;
  private hudT = 0;
  private slow = 0;
  private frames = 0;
  private dpr = 1;
  private warned = 0;
  private alarm = 0;
  private computer: Computer | null = null;
  private atComputer = false;
  private isTouch = matchMedia('(pointer: coarse)').matches;

  // VR
  private xrHands: { grip: THREE.XRGripSpace; stuck: THREE.Vector3; touching: boolean; prevTrig: boolean; prevGrip: boolean; prevStick: number; src: XRInputSource | null }[] = [];
  private panel: { mesh: THREE.Mesh; g: CanvasRenderingContext2D; tex: THREE.CanvasTexture; last: string };
  private wrist: { mesh: THREE.Mesh; g: CanvasRenderingContext2D; tex: THREE.CanvasTexture; last: string };
  private menuIndex = 0;
  private lastToast = '';
  private toastT = 0;
  private xrBeat = 0;

  constructor(private host: HTMLElement, private onHud: (h: Hud) => void, private onToast: (t: string, tone: Tone) => void, private onBroken: () => void) {
    const r = this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.0;
    r.xr.enabled = true;
    r.xr.setReferenceSpaceType('local-floor');
    r.xr.setFoveation(1);
    host.appendChild(r.domElement);
    this.scene.background = new THREE.Color(0xb8a970);
    this.scene.fog = new THREE.FogExp2(0xb8a970, 0.02);
    r.shadowMap.enabled = !PHONE;
    r.shadowMap.type = THREE.PCFShadowMap;
    const pm = new THREE.PMREMGenerator(r);
    this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.4;
    pm.dispose();
    this.goldMat = new THREE.MeshStandardMaterial({ color: 0xe8a02c, metalness: 1, roughness: 0.27, emissive: 0xff8a00, emissiveIntensity: 0.05, envMap: this.scene.environment, envMapIntensity: 1.1 });
    this.gemMat = new THREE.MeshStandardMaterial({ color: 0x7ff5e4, metalness: 0.2, roughness: 0.05, emissive: 0x18c9b0, emissiveIntensity: 0.25, flatShading: true, envMap: this.scene.environment, envMapIntensity: 2 });

    if (!PHONE) { // soft shadows under everything that moves
      this.sun.castShadow = true;
      this.sun.shadow.mapSize.set(2048, 2048);
      const q = this.sun.shadow.camera; q.left = q.bottom = -8; q.right = q.top = 8; q.near = 5.95; q.far = 11; // starts below the ceiling lights
      this.sun.shadow.radius = 7; this.sun.shadow.bias = -0.002; this.sun.shadow.normalBias = 0.03;
    }
    this.scene.add(this.sun, this.sun.target);
    this.torch.position.set(0.25, 0.22, 0.1);
    this.torch.target.position.set(0, -0.12, -4);
    this.camera.add(this.torch, this.torch.target);
    this.camera.rotation.order = 'YXZ';
    this.rig.add(this.camera);
    this.scene.add(this.rig, this.hemi, this.armRoot);
    for (let i = 0; i < (this.isTouch ? 1 : 2); i++) { const l = new THREE.PointLight(0xffffff, 0, 11, 1.7); this.pool.push(l); this.scene.add(l); }

    this.arms = [-1, 1].map(s => makeArm(LOOKS.player, s));
    for (const a of this.arms) { a.addTo(this.armRoot); for (const m of [a.upper, a.lower, a.end]) m.traverse(o => { o.frustumCulled = false; }); a.upper.visible = false; }

    const dp = new Float32Array(260 * 3).map(() => Math.random() * 14 - 7);
    const dg = new THREE.BufferGeometry();
    dg.setAttribute('position', new THREE.BufferAttribute(dp, 3));
    this.dust = new THREE.Points(dg, new THREE.PointsMaterial({ color: 0xfffbe6, size: 0.008, transparent: true, opacity: 0.35, depthWrite: false }));
    this.dust.frustumCulled = false;
    this.scene.add(this.dust);

    const screen = (w: number, h: number, pw: number, ph: number) => {
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), new THREE.MeshBasicMaterial({ map: tex, transparent: true, fog: false, toneMapped: false, depthTest: false }));
      mesh.renderOrder = 10; mesh.visible = false;
      return { mesh, g: c.getContext('2d')!, tex, last: '' };
    };
    this.panel = screen(1024, 768, 1.5, 1.125);
    this.wrist = screen(512, 320, 0.2, 0.125);
    this.scene.add(this.panel.mesh);
    for (let i = 0; i < 2; i++) {
      const grip = r.xr.getControllerGrip(i) as THREE.XRGripSpace;
      const h = { grip, stuck: new THREE.Vector3(), touching: false, prevTrig: true, prevGrip: true, prevStick: 0, src: null as XRInputSource | null };
      grip.addEventListener('connected', e => { h.src = (e as unknown as { data: XRInputSource }).data; });
      grip.addEventListener('disconnected', () => { h.src = null; });
      this.rig.add(grip);
      this.xrHands.push(h);
    }

    if (!this.isTouch) {
      this.composer = new EffectComposer(r, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }));
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.composer.addPass(new UnrealBloomPass(new THREE.Vector2(256, 256), 0.3, 0.55, 1.15));
      this.composer.addPass(new OutputPass());
      this.composer.addPass(this.film);
    }
    const g = this;
    this.self = {
      pos: this.pos,
      get crouching() { return g.crouching; }, get hidden() { return g.hidden; }, get lightOn() { return g.lightOn; }, get noiseLevel() { return g.noiseLevel; },
      get vulnerable() { return g.vulnerable(); }, sees: (p, h) => g.canSee(p, h),
    };
    this.preyList = [this.self];
    this.net.onLost = why => { this.dropFriends(); this.showTitle(); this.toast(why, 'bad'); };
    this.dpr = Math.min(devicePixelRatio, this.isTouch ? 1.25 : 1.75);
    this.resize();
    this.bind();
    this.showTitle();
    this.listen(r.domElement, 'webglcontextlost', () => this.onBroken());
    // Let the graphics driver build the shaders in the background before the first frame.
    const warm = Promise.race([r.compileAsync(this.scene, this.camera).catch(() => {}), new Promise(k => setTimeout(k, 4000))]);
    this.ready = warm.then(() => { if (!this.gone) r.setAnimationLoop(t => this.frame(t)); });
  }

  // ---- lifecycle ----------------------------------------------------------
  // Co-op
  readonly net = new Net();
  /** Showing the main menu rather than walking the lobby. */
  menu = true;
  private seed = 0;
  private round = 0;
  private friends = new Map<string, Friend>();
  private preyList: Prey[] = [];
  private self!: Prey;
  private noiseOut = 0;
  private sendT = 0;
  private hostGone = 0;
  private pending: { t: number; m: Monster; f: Friend }[] = [];
  private hostMates: number[][] = [];
  private hostStates: number[] = [];
  /** Players only see each other in the same place: 0 is the lobby, otherwise the round. */
  get roundTag() { return this.phase === 'title' ? 0 : this.round; }
  /** The night keeps running behind the pause screen when friends are in it. */
  get live() { return this.phase === 'play' || (this.phase === 'pause' && this.net.active); }
  preys(): Prey[] { return this.preyList; }

  private cleanups: (() => void)[] = [];
  private listen<T extends Event>(t: EventTarget, n: string, f: (e: T) => void) {
    t.addEventListener(n, f as EventListener);
    this.cleanups.push(() => t.removeEventListener(n, f as EventListener));
  }
  /** Settles once the first frame is about to draw. */
  ready: Promise<void> = Promise.resolve();
  private gone = false;
  dispose() {
    this.gone = true;
    this.renderer.setAnimationLoop(null);
    this.net.leave();
    this.cleanups.forEach(f => f());
    this.world.dispose();
    this.composer?.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
  private resize() {
    const w = this.host.clientWidth || innerWidth, h = this.host.clientHeight || innerHeight;
    if (this.renderer.xr.isPresenting) return;
    this.camera.aspect = w / h;
    this.camera.fov = w < h ? 88 : 76;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.setSize(w, h);
    this.composer?.setPixelRatio(this.dpr);
    this.composer?.setSize(w, h);
  }
  private bind() {
    // A host whose tab is in the background keeps the night going for everyone else.
    let slept = performance.now();
    const timer = setInterval(() => {
      const now = performance.now(), gap = Math.min(2, (now - slept) / 1000);
      slept = now;
      if (document.hidden && this.net.active) for (let t = 0; t < gap; t += 0.05) this.tick(0.05);
    }, 250);
    this.cleanups.push(() => clearInterval(timer));
    this.listen(window, 'resize', () => this.resize());
    this.listen<KeyboardEvent>(window, 'keydown', e => {
      if (e.target instanceof HTMLInputElement) return;
      if (e.target instanceof HTMLButtonElement && (e.code === 'Space' || e.code === 'Enter') && this.phase !== 'play') return;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code) && this.phase === 'play') e.preventDefault();
      if (this.phase === 'title' && this.atComputer) {
        const key = e.code === 'Escape' ? null : e.code === 'Backspace' ? 'DEL' : e.code === 'Enter' ? 'ENTER' : /^[a-z0-9]$/i.test(e.key) && !e.ctrlKey && !e.metaKey ? e.key.toUpperCase() : '';
        if (key === null) this.useComputer(null);
        else if (key) { e.preventDefault(); this.computer?.press(key); }
        return;
      }
      if (e.repeat) return;
      this.keys.add(e.code);
      if (e.code === 'Escape' || e.code === 'KeyP') { if (this.phase === 'play') this.pause(); else if (this.phase === 'pause') this.resume(); }
      if (this.phase === 'title' && this.menu) return;
      if (this.phase === 'title' && e.code === 'KeyE') this.use();
      if (this.phase !== 'play') return;
      if (e.code === 'KeyE') this.use();
      if (e.code === 'KeyQ') this.chestBeat();
      if (e.code === 'KeyG') this.throwCan();
      if (e.code === 'KeyF') this.toggleLight();
    });
    this.listen<KeyboardEvent>(window, 'keyup', e => this.keys.delete(e.code));
    this.listen(window, 'blur', () => { this.keys.clear(); if (!this.renderer.xr.isPresenting) this.pause(); });
    this.listen(document, 'visibilitychange', () => { if (document.hidden) this.pause(); });
    const el = this.renderer.domElement;
    let drag = -1, lx = 0, ly = 0, moved = 0;
    this.listen<PointerEvent>(el, 'pointerdown', e => {
      if (this.phase === 'title') {
        if (this.menu) return;
        this.aim.set(e.clientX / el.clientWidth * 2 - 1, 1 - e.clientY / el.clientHeight * 2);
        if (this.atComputer) { const key = this.computer?.pick(this.aim, this.camera); if (key) { audio.start(); this.computer!.press(key); } return; }
      } else if (this.phase !== 'play') return;
      if (document.pointerLockElement === el) { if (this.mode === 'monster' || e.button === 0) this.use(); else this.throwCan(); return; }
      drag = e.pointerId; lx = e.clientX; ly = e.clientY; moved = 0;
      el.setPointerCapture(e.pointerId);
      if (e.pointerType === 'mouse' && this.phase === 'play') this.lock();
    });
    this.listen<PointerEvent>(el, 'pointermove', e => {
      if (this.phase !== 'play' && this.phase !== 'title') return;
      if (document.pointerLockElement === el) this.turn(e.movementX, e.movementY, 0.0021);
      else if (e.pointerId === drag) { const a = e.clientX - lx, b = e.clientY - ly; moved += Math.abs(a) + Math.abs(b); this.turn(a, b, 0.0055); lx = e.clientX; ly = e.clientY; }
    });
    this.listen<PointerEvent>(el, 'pointerup', e => { if (e.pointerId === drag) { drag = -1; if (moved < 8) { if (this.phase === 'play') this.use(); else if (this.phase === 'title' && this.computer?.touched(this.aim, this.camera)) this.useComputer(this.computer.tab); } } });
    this.listen<PointerEvent>(el, 'pointercancel', () => { drag = -1; });
    this.listen(el, 'contextmenu', e => e.preventDefault());
    let wasLocked = false;
    this.listen(document, 'pointerlockchange', () => {
      const on = document.pointerLockElement === el;
      if (wasLocked && !on && this.phase === 'play') this.pause();
      wasLocked = on;
    });
  }
  /** Mouse look needs pointer lock; where a page refuses it, dragging still turns the view. */
  private aim = new THREE.Vector2();
  private lock() {
    if (this.isTouch || this.renderer.xr.isPresenting) return;
    try { Promise.resolve(this.renderer.domElement.requestPointerLock() as unknown as Promise<void>).catch(() => {}); } catch { /* drag to look */ }
  }
  private unlock() { if (document.pointerLockElement) document.exitPointerLock(); }
  private turn(dx: number, dy: number, k: number) {
    if (this.scare) return;
    this.yaw -= dx * k;
    this.pitch = Math.max(-1.4, Math.min(1.4, this.pitch - dy * k));
  }

  // ---- flow ---------------------------------------------------------------
  private setWorld(night: number, lobby = false) {
    this.computer?.dispose(); this.computer = null; this.atComputer = false;
    this.pending = []; this.hostMates = []; this.hostStates = [];
    this.world?.dispose();
    for (const a of [...this.monsters, ...this.mates]) a.ape.root.removeFromParent();
    if (this.poser) { this.poser.root.removeFromParent(); this.poser = null; }
    for (const l of this.loot) l.mesh.removeFromParent();
    for (const b of this.thrown) b.mesh.removeFromParent();
    this.monsters = []; this.mates = []; this.loot = []; this.held = []; this.thrown = [];
    this.world = new World(night, makeRng(this.seed), lobby);
    this.scene.add(this.world.group);
    this.probeIn = 3;
  }
  /** Leave any co-op game and go back to the main menu. */
  quit() { this.net.leave(); this.dropFriends(); this.showTitle(); }
  showTitle(menu = true) {
    this.unlock();
    this.phase = 'title';
    this.blackout = false;
    this.mode = 'heist';
    this.seed = 1;
    this.setWorld(1, true);
    applyMe();
    this.poser = new Gorilla(LOOKS.player);
    this.scene.add(this.poser.root);
    this.computer = new Computer(-4, -4.5);
    this.world.addBox(-4, -4.5, 1.05, 0.52, 1.4);
    this.scene.add(this.computer.group);
    this.pos.set(-0.9 + (menu ? 0 : Math.random() * 2.4), 1.2, 0.6 + (menu ? 0 : Math.random() * 2)); this.yaw = 0.42; this.pitch = -0.02; this.vel.set(0, 0, 0);
    this.stamina = 1; this.held = [];
    this.scare = null; this.hurt = 0; this.danger = 0;
    audio.setDread(0);
    this.setMenu(menu);
    if (this.renderer.xr.isPresenting) this.seatRig();
    this.push();
  }
  /** Switch between the main menu shot and walking around the lobby. */
  setMenu(on: boolean) {
    if (this.phase !== 'title' || !this.poser) return;
    this.menu = on; this.atComputer = false; this.keys.clear();
    if (on) { this.poser.root.position.set(1.1, 0, -1.3); this.poser.root.rotation.y = -0.28; }
    else { this.poser.root.position.set(-3.45, 0, -6.0); this.poser.root.rotation.y = 0.12; }
    this.push();
  }
  /** Walk the player up to the lobby computer on the given screen, or step away from it. */
  useComputer(tab: 'COLOR' | 'CODE' | null) {
    if (this.phase !== 'title' || !this.computer) return;
    audio.start();
    if (this.menu) this.setMenu(false);
    this.atComputer = tab !== null; this.keys.clear(); this.touch.x = this.touch.y = 0;
    if (tab) { this.computer.press(tab); this.pos.set(-4, 1.2, -3.3); this.yaw = 0; this.pitch = -0.1; }
    this.push();
  }
  start(mode: Mode, resume = false) {
    audio.start();
    if (this.net.guest) return;
    this.mode = mode;
    this.save = (resume && read<Save>(RUN)) || freshSave();
    if (!resume && hasCode('LEVEL0')) this.save.gold = 500;
    if (this.net.active) this.save.lives = this.maxLives;
    this.beginNight();
  }
  get night() { return this.save.night; }
  /** Friends share one pool of lives. */
  get maxLives() { return this.net.active ? 5 : 3; }
  private beginNight(seed = (Math.random() * 2 ** 32) >>> 0, round = this.round + 1) {
    this.seed = seed; this.round = round;
    const n = this.mode === 'monster' ? 3 : this.save.night, up = this.save.up;
    this.setWorld(n);
    this.phase = 'play';
    this.blackout = false; this.warned = 0;
    this.banked = 0; this.catches = 0; this.won = false; this.reason = '';
    this.stamina = 1; this.winded = false; this.beatCd = 0; this.beatT = 0; this.grace = 2; this.hurt = 0; this.scare = null;
    this.cans = 3 + up.can * 2;
    this.left = 230 + Math.min(n, 8) * 15;
    this.vel.set(0, 0, 0);
    this.world.elevatorLight.material = new THREE.MeshBasicMaterial({ color: 0xff3018 });
    this.spawnLoot(9 + Math.min(n, 10) * 3);
    const total = this.loot.reduce((a, l) => a + l.value, 0);
    this.quota = this.mode === 'monster' ? 2500 : Math.round(total * Math.min(0.4 + n * 0.015, 0.52) / 50) * 50;
    const crew = [[LOOKS.tank, 'Tank'], [LOOKS.kibo, 'Kibo'], [LOOKS.moss, 'Moss']] as const;
    const count = this.mode === 'monster' ? 6 : this.net.guest ? 0 : this.net.active ? Math.max(0, 2 - this.friends.size) : 2;
    for (let i = 0; i < count; i++) this.mates.push(new Mate(this, crew[i % 3][0], crew[i % 3][1], i));
    if (this.mode === 'monster') {
      this.pos.copy(this.world.randomSpot(16, Math.random)); this.pos.y = 1.5;
      this.toast('You are Red-Eye. Catch 5 apes before they crush 2,500 gold.', 'bad');
    } else {
      this.pos.set(this.net.active ? Math.random() * 5 - 2.5 : 0, 1.2, 3); this.yaw = 0; this.pitch = 0;
      const kinds: MonsterKind[] = n === 1 ? ['echo'] : n === 2 ? ['echo', 'redeye'] : ['echo', 'redeye', 'statue'];
      if (n >= 6) kinds.push('echo');
      if (n >= 9) kinds.push('redeye');
      if (n >= 12) kinds.push('statue');
      this.monsters = kinds.map(k => new Monster(this, k));
      this.persist();
      this.toast(`Night ${n}. Bring back ${this.quota.toLocaleString()} gold.`, 'info');
    }
    if (this.renderer.xr.isPresenting) this.seatRig();
    else this.lock();
    audio.play('click');
    this.push();
  }
  /** Co-op runs belong to the group, so only solo runs are saved. */
  private persist() { if (!this.net.active) write(RUN, this.save); }
  pause() {
    if (this.phase !== 'play') return;
    this.phase = 'pause'; this.keys.clear(); this.touch.x = this.touch.y = 0; this.touch.sprint = this.touch.climb = false;
    this.unlock(); audio.setDread(0); this.push();
  }
  resume() { if (this.phase === 'pause') { this.phase = 'play'; audio.start(); this.lock(); this.push(); } }
  buy(id: UpgradeId): boolean {
    const u = UPGRADES.find(k => k.id === id)!, cost = this.price(id);
    if (this.phase !== 'shop' || this.save.gold < cost || this.save.up[id] >= u.max || (id === 'heart' && this.save.lives >= this.maxLives)) { audio.play('deny'); return false; }
    if (this.net.guest) { this.net.emit('buy', id); return true; }
    this.save.gold -= cost;
    if (id === 'heart') this.save.lives++; else this.save.up[id]++;
    this.persist();
    audio.play('chime'); this.push();
    return true;
  }
  price(id: UpgradeId) { return UPGRADES.find(k => k.id === id)!.cost * (id === 'heart' ? 1 : 1 + this.save.up[id]); }
  nextNight() { if (this.phase === 'shop' && !this.net.guest) this.beginNight(); }
  private escape() {
    this.save.gold += this.banked;
    this.save.night++;
    this.persist();
    if (this.save.night > (read<number>(BEST) ?? 0)) write(BEST, this.save.night);
    this.phase = 'shop'; this.menuIndex = 0;
    this.unlock(); audio.play('win'); audio.setDread(0); this.push();
  }
  private finish(won: boolean, reason: string) {
    this.phase = 'over'; this.won = won; this.reason = reason; this.menuIndex = 0;
    if (this.mode === 'heist' && !this.net.active) write(RUN, null);
    this.unlock(); audio.play(won ? 'win' : 'lose'); audio.setDread(0); this.push();
  }

  private spawnLoot(count: number) {
    const gem = new THREE.OctahedronGeometry(0.17), bar = new RoundedBoxGeometry(0.42, 0.13, 0.19, 3, 0.018);
    { // cast bars are wider at the base
      const p = bar.attributes.position;
      for (let k = 0; k < p.count; k++) { const t = 1 - (p.getY(k) + 0.065) * 1.5; p.setX(k, p.getX(k) * (0.75 + 0.25 * t)); p.setZ(k, p.getZ(k) * (0.55 + 0.45 * t)); }
      bar.computeVertexNormals();
    }
    const stack = mergeGeometries([bar.clone().translate(0, 0, -0.11), bar.clone().translate(0, 0, 0.11), bar.clone().translate(0.01, 0.135, 0)]);
    const rnd = makeRng(this.seed ^ 0x5bd1e995);
    for (const p of this.world.lootSpots(count)) {
      const r = rnd();
      let m: THREE.Object3D, v: number, name: string;
      if (r < 0.52) { m = new THREE.Mesh(bar, this.goldMat); v = 100; name = 'gold bar'; }
      else if (r < 0.76) { m = new THREE.Mesh(stack, this.goldMat); m.scale.setScalar(0.85); v = 150; name = 'stack of gold'; }
      else if (r < 0.92) { m = new THREE.Mesh(gem, this.gemMat); v = 250; name = 'diamond'; }
      else { m = new THREE.Mesh(lootGeometry.idol(), this.goldMat); m.scale.setScalar(0.95); v = 500; name = 'golden ape idol'; }
      m.rotation.y = Math.random() * 6;
      this.scene.add(m);
      const l = new Loot(m, v, v === 500, name, p);
      l.id = this.loot.length;
      this.loot.push(l);
    }
  }
  pickLootFor(p: THREE.Vector3): Loot | null {
    const c = this.loot.filter(l => !l.gone && !l.claimed && l.pos.y < 0.1).sort((a, b) => a.pos.distanceTo(p) - b.pos.distanceTo(p));
    return c[Math.floor(Math.random() * Math.min(5, c.length))] ?? null;
  }
  bank(v: number, who = '') {
    this.banked += v;
    this.sfxAt('bank', this.world.crusher, 0.9, 60);
    if (who) this.toast(`${who} crushed ${v} gold`, this.mode === 'monster' ? 'bad' : 'good');
    if (this.mode === 'monster') { if (this.banked >= this.quota) this.finish(false, 'The crew crushed all the gold they needed.'); }
    else if (this.banked >= this.quota && this.banked - v < this.quota) {
      (this.world.elevatorLight.material as THREE.MeshBasicMaterial).color.set(0x38ff86);
      this.toast('Quota met. Get to the elevator, or stay for more gold.', 'good');
    }
  }

  // ---- helpers the apes use ----------------------------------------------
  toast(t: string, tone: Tone) { this.onToast(t, tone); this.lastToast = t; this.toastT = 4; }
  sfxAt(n: Sfx, p: THREE.Vector3, vol: number, range: number) {
    const dx = p.x - this.pos.x, dz = p.z - this.pos.z, d = Math.hypot(dx, dz);
    const right = Math.cos(this.yaw) * dx - Math.sin(this.yaw) * dz;
    const wall = d < 40 && !this.world.sees(this.pos, p) ? 0.6 : 1;
    audio.play(n, vol * wall * Math.max(0, 1 - d / range) ** 1.6, d > 0.5 ? right / d * 0.85 : 0);
  }
  /** Show a warning to whichever player it is about. */
  tell(q: Prey, text: string) { if (q === this.self) this.toast(text, 'bad'); else if (q instanceof Friend) this.net.emit('say', q.peer, text); }
  noise(p: THREE.Vector3, radius: number) {
    if (this.net.guest) { this.noiseOut = Math.max(this.noiseOut, radius); return; }
    for (const m of this.monsters) m.hear(p, radius);
  }
  vulnerable() { return this.live && this.grace <= 0 && !this.scare && (this.blackout || !this.world.inHub(this.pos)); }
  canSee(p: THREE.Vector3, h: number): boolean {
    return this.inView(this.pos, this.camera.getWorldDirection(this.v2), p, h, this.camera.aspect < 1 ? 0.86 : 0.68);
  }
  inView(eye: THREE.Vector3, look: THREE.Vector3, p: THREE.Vector3, h: number, cone: number): boolean {
    this.v1.set(p.x, h, p.z);
    const d = this.v1.distanceTo(eye);
    if (d > 24 || !this.world.sees(eye, p)) return false;
    return this.v1.sub(eye).normalize().dot(look) > cone || d < 0.6;
  }
  private v1 = new THREE.Vector3();
  private v2 = new THREE.Vector3();
  private v3 = new THREE.Vector3();

  caught(m: Monster, prey: Prey = this.self) {
    if (prey instanceof Friend) {
      prey.grace = 7;
      m.stun(1.6);
      this.pending.push({ t: 1.3, m, f: prey });
      this.net.emit('caught', prey.peer, this.monsters.indexOf(m));
      return;
    }
    if (!this.vulnerable()) return;
    this.scare = { m, t: 0 };
    this.sfxAt('roar', this.pos, 1.2, 10); audio.play('hit', 0.8);
    this.climbing = false; this.vel.set(0, 0, 0);
  }
  private afterCatch(m: Monster) {
    this.scare = null;
    if (this.net.guest && this.held.length) this.net.emit('drop', this.held.map(l => l.id), Math.round(m.pos.x * 10) / 10, Math.round(m.pos.z * 10) / 10);
    for (const l of this.held) { l.release(m.pos); l.touched = this.time; }
    const lost = this.held.length;
    this.held = [];
    this.hurt = 1;
    if (!this.net.guest) {
      this.save.lives--;
      if (this.net.active) { m.scatter(6); this.net.emit('say', '*', `${this.myName} got grabbed. ${this.save.lives} lives left.`); }
      else for (const k of this.monsters) k.scatter(k === m ? 6 : 2);
      if (this.save.lives <= 0) { this.finish(false, `${MONSTER_NAMES[m.kind]} got ${this.net.active ? 'your crew' : 'you'} on night ${this.night}.`); return; }
      this.persist();
    }
    this.pos.set(0, 1.2, 1); this.vel.set(0, 0, 0); this.pitch = 0; this.grace = 4;
    if (this.renderer.xr.isPresenting) this.seatRig();
    this.toast(lost ? 'Dragged home. Your gold is where you dropped it.' : 'Dragged home. Shake it off.', 'bad');
  }

  // ---- player actions -----------------------------------------------------
  get packSize() { return 2 + this.save.up.pack; }
  private nearestLoot(from: THREE.Vector3, r: number) {
    let best: Loot | null = null, bd = r;
    for (const l of this.loot) if (!l.gone) {
      const d = this.v3.copy(l.pos).setY(l.pos.y + 0.3).distanceTo(from);
      if (d < bd) { bd = d; best = l; }
    }
    return best;
  }
  private grab(l: Loot) {
    if (this.held.length >= this.packSize) { this.toast('Hands full. Take it to the crusher.', 'info'); audio.play('deny'); return; }
    l.take(); l.owner = ''; l.touched = this.time; this.held.push(l);
    if (this.net.guest) this.net.emit('take', l.id);
    this.reachT = 0.45;
    audio.play('chime', 0.8);
    this.noise(this.pos, 4);
    this.toast(`Picked up a ${l.name}, worth ${l.value}`, 'good');
  }
  use() {
    if (this.phase === 'title') { if (this.prompt && this.computer) this.useComputer(this.computer.tab); return; }
    if (this.phase !== 'play' || this.scare) return;
    if (this.mode === 'monster') {
      if (this.reachT > 0) return;
      this.reachT = 0.55;
      audio.play('growl', 0.8);
      this.camera.getWorldDirection(this.v2); // lunge
      this.vel.x += this.v2.x * 5; this.vel.z += this.v2.z * 5;
      for (const m of this.mates) if (m.down <= 0 && Math.hypot(m.pos.x - this.pos.x, m.pos.z - this.pos.z) < 2.6 && this.canSee(m.pos, 1)) {
        m.knock(); this.catches++; audio.play('hit');
        this.toast(`Caught ${m.name}. ${Math.max(0, 5 - this.catches)} to go.`, 'good');
        if (this.catches >= 5) this.finish(true, `You caught 5 apes. They crushed only ${this.banked.toLocaleString()} gold.`);
        break;
      }
      return;
    }
    const l = this.nearestLoot(this.pos, 2.5);
    if (l) { this.grab(l); return; }
    if (Math.hypot(this.pos.x - this.world.elevator.x, this.pos.z - this.world.elevator.z) < 2.6) {
      if (this.banked >= this.quota) { if (this.net.guest) this.net.emit('lift'); else this.escape(); }
      else { audio.play('deny'); this.toast(`The elevator needs ${(this.quota - this.banked).toLocaleString()} more gold.`, 'info'); }
      return;
    }
    this.reachT = Math.max(this.reachT, 0.3);
  }
  chestBeat() {
    if (this.phase !== 'play' || this.scare || this.mode === 'monster') return;
    if (this.beatCd > 0) { audio.play('deny'); return; }
    const lv = this.save.up.chest;
    this.beatT = 0.95; this.beatCd = 26 - lv * 5;
    audio.play('beat');
    if (this.net.guest) this.net.emit('beat');
    const n = this.shock(this.pos);
    this.toast(n ? 'Stunned it. Move.' : 'Everything down here heard that.', n ? 'good' : 'bad');
  }
  private shock(at: THREE.Vector3) {
    let n = 0;
    for (const m of this.monsters) if (Math.hypot(m.pos.x - at.x, m.pos.z - at.z) < 7.5 && this.world.sees(at, m.pos)) { if (!this.net.guest) m.stun(3 + this.save.up.chest); n++; }
    this.noise(at, 28);
    return n;
  }
  throwCan(from?: THREE.Vector3, v?: THREE.Vector3) {
    if (this.phase !== 'play' || this.scare || this.mode === 'monster') return;
    if (this.cans <= 0) { audio.play('deny'); this.toast('No cans left tonight.', 'info'); return; }
    this.cans--;
    this.camera.getWorldDirection(this.v2);
    const at = from?.clone() ?? this.pos.clone().addScaledVector(this.v2, 0.5), vel = v?.clone() ?? this.v2.clone().multiplyScalar(12).add(new THREE.Vector3(0, 2.6, 0));
    this.addCan(at, vel);
    this.net.emit('can', ...[...at.toArray(), ...vel.toArray()].map(k => Math.round(k * 100) / 100));
    this.reachT = 0.35;
    audio.play('throw');
  }
  private addCan(at: THREE.Vector3, v: THREE.Vector3) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.19, 14), new THREE.MeshStandardMaterial({ color: 0xc42a1c, roughness: 0.3, metalness: 0.5 }));
    mesh.position.copy(at);
    this.scene.add(mesh);
    this.thrown.push({ mesh, v, life: 9, landed: false });
  }
  toggleLight() { this.lightOn = !this.lightOn; audio.play('click'); }
  toggleCrouch() { this.touchCrouch = !this.touchCrouch; }
  private touchCrouch = false;

  // ---- frame --------------------------------------------------------------
  private frame(t: number) {
    const raw = (t - this.last) / 1000;
    const dt = Math.min(0.05, Math.max(0.001, raw || 0.016));
    this.last = t;
    if (this.resizeNext) { this.resizeNext = false; this.resize(); } // resizing clears the picture, so do it just before drawing
    this.tick(dt);
    if (this.probeIn > 0 && --this.probeIn === 0) this.reflect();
    this.film.uniforms.time.value = this.time % 10;
    if (this.renderer.xr.isPresenting || !this.composer) this.renderer.render(this.scene, this.camera);
    else this.composer.render(dt);
    // Drop resolution on slow machines instead of dropping frames.
    if (this.renderer.xr.isPresenting || raw > 1.5 || ++this.frames < 4) return;
    this.slow += (raw - this.slow) * 0.12;
    if (this.frames > 16 && this.slow > 0.027 && (this.dpr > 0.6 || furQuality.value > 0.4)) {
      this.dpr = Math.max(0.6, this.dpr * 0.78); furQuality.value = Math.max(0.35, furQuality.value * 0.75);
      this.frames = 0; this.slow = 0.016; this.resizeNext = true;
      if (furQuality.value < 0.5) this.sun.castShadow = false;
    }
  }

  /** Photograph the finished room once, so eyes, metal and gold reflect the place they are in. */
  reflect() {
    if (this.renderer.xr.isPresenting) return;
    const cube = new THREE.WebGLCubeRenderTarget(PHONE ? 64 : 128, { type: THREE.HalfFloatType }), eye = new THREE.CubeCamera(0.1, 40, cube);
    const hide = [this.armRoot, this.dust, ...(this.poser ? [this.poser.root] : []), ...[...this.monsters, ...this.mates].map(a => a.ape.root)].filter(o => o.visible);
    hide.forEach(o => { o.visible = false; });
    eye.position.set(0, 1.7, 1);
    eye.update(this.renderer, this.scene);
    hide.forEach(o => { o.visible = true; });
    const pm = new THREE.PMREMGenerator(this.renderer), rt = pm.fromCubemap(cube.texture);
    pm.dispose(); cube.dispose(); this.room?.dispose();
    this.room = rt;
    this.scene.environment = this.goldMat.envMap = this.gemMat.envMap = rt.texture;
  }

  /** One simulation step. Rendering is separate, so tests can drive this directly. */
  tick(dt: number) {
    const xr = this.renderer.xr.isPresenting;
    this.time += dt;
    this.toastT -= dt;
    if (xr) this.readXr(dt);
    if (this.phase === 'title' || this.phase === 'shop' || this.phase === 'over') this.idleScene(dt, xr);
    if (this.net.active) this.netFrame(dt);
    if (this.live) this.play(dt, xr);
    this.lights(dt);
    this.drawHands(dt, xr);
    if (xr) this.drawPanels(); else this.panel.mesh.visible = this.wrist.mesh.visible = false;
    this.hudT -= dt;
    if (this.hudT <= 0) { this.hudT = 0.08; this.push(); }
  }

  private idleScene(dt: number, xr: boolean) {
    this.world.drums.forEach((d, i) => { d.rotation.x += dt * (i ? -1 : 1); });
    if (this.phase !== 'title' || !this.poser || !this.computer) return;
    this.poser.lookYaw = Math.sin(this.time * 0.5) * 0.25;
    this.poser.pose = this.time % 11 > 9.4 ? 'beat' : 'walk';
    this.poser.update(dt, 0);
    this.computer.update(dt);
    const near = Math.hypot(this.pos.x + 4, this.pos.z + 3.4) < 1.9;
    this.prompt = near && !this.atComputer ? 'Use the computer' : '';
    if (xr) { this.moveXr(dt); this.computer.poke(this.xrHands.map(h => h.stuck)); return; }
    if (this.menu) {
      const tall = this.camera.aspect < 1, s = Math.sin(this.time * 0.3) * 0.08;
      this.camera.position.set(tall ? 0.95 + s : -0.15 + s, 1.12, tall ? 2.0 : 1.35);
      this.camera.rotation.set(tall ? -0.42 : -0.03, tall ? 0 : 0.06, 0);
      return;
    }
    if (!this.atComputer) { this.moveDesktop(dt); return; }
    // Frame the whole keyboard, whatever shape the screen is.
    const half = Math.tan(this.camera.fov * Math.PI / 360), d = Math.max(0.8 / (half * this.camera.aspect), 0.78 / half);
    const k = Math.min(1, dt * 7), goal = this.v1.set(-4, 1.12 + d * 0.34, -4.38 + d * 0.95), was = this.v2.setFromEuler(this.camera.rotation);
    this.camera.position.lerp(goal, k);
    this.camera.rotation.set(was.x + (-Math.atan2(goal.y - 0.98, d * 0.95) - was.x) * k, was.y * (1 - k), 0);
  }

  private play(dt: number, xr: boolean) {
    this.left -= dt; this.grace -= dt; this.beatCd -= dt; this.hurt = Math.max(0, this.hurt - dt * 0.7);
    if (this.left < 60 && this.warned === 0) { this.warned = 1; audio.play('alarm', 0.6); this.toast('One minute until the alarm.', 'bad'); }
    if (this.left <= 0 && !this.blackout && !this.net.guest) {
      if (this.mode === 'monster') { this.finish(false, `Time ran out. You caught ${this.catches} of 5.`); return; }
      this.blackout = true; audio.play('alarm');
      this.toast('Alarm! Nowhere is safe now, not even home.', 'bad');
    }
    if (this.scare) {
      this.scareStep(dt, xr);
      if (!this.net.active || !this.live) return; // friends keep playing while one of you gets grabbed
    } else if (xr) this.moveXr(dt); else this.moveDesktop(dt);
    this.hidden = !this.scare && this.crouching && this.world.hiddenAt(this.pos);

    const mic = audio.micLevel();
    if (mic > 0.12) { this.noiseLevel = Math.max(this.noiseLevel, mic); this.noise(this.pos, 5 + mic * 17); }
    this.noiseLevel = Math.max(0, this.noiseLevel - dt * 1.3);

    if (this.net.guest) {
      this.monsters.forEach((m, i) => { if (m !== this.scare?.m && m.net.set) m.follow(dt, this.hostStates[i]); });
      this.mates.forEach((m, i) => { const h = this.hostMates[i]; if (h) m.follow(dt, h[3] > 0, h[3] > 1); });
    } else for (const m of this.monsters) {
      if (m === this.scare?.m) continue;
      m.update(dt);
      if (!this.live) return;
      if (this.scare && !this.net.active) break;
    }
    for (const q of [...this.pending]) if ((q.t -= dt) <= 0) {
      this.pending.splice(this.pending.indexOf(q), 1);
      q.m.scatter(6);
      this.save.lives--;
      const text = `${q.f.name} got grabbed. ${this.save.lives} lives left.`;
      this.toast(text, 'bad'); this.net.emit('say', '*', text);
      if (this.save.lives <= 0) { this.finish(false, `${MONSTER_NAMES[q.m.kind]} got your crew on night ${this.night}.`); return; }
    }
    const threats = this.mode === 'monster' ? [this.pos] : this.monsters.map(m => m.pos);
    if (!this.net.guest) for (const m of this.mates) { m.update(dt, threats); if (!this.live) return; }
    if (this.mode === 'heist' && !this.net.guest) for (const m of this.mates) if (m.down <= 0 && !this.world.inHub(m.pos) && this.monsters.some(k => k.state !== 'stun' && k.kind !== 'statue' && k.pos.distanceTo(m.pos) < 1.3)) {
      m.knock(); this.toast(`${m.name} got grabbed. They'll wake up at home.`, 'bad');
    }

    // Drop everything into the crusher by walking up to it.
    if (this.held.length && Math.hypot(this.pos.x - this.world.crusher.x, this.pos.z - this.world.crusher.z) < 1.9) {
      const v = this.held.reduce((a, l) => a + l.value, 0);
      if (this.net.guest) { this.net.emit('bank', this.held.map(l => l.id)); this.sfxAt('bank', this.world.crusher, 0.9, 60); }
      else this.bank(v);
      this.held = []; this.reachT = 0.5;
      this.toast(`Crushed ${v.toLocaleString()} gold`, 'good');
    }
    this.world.drums.forEach((d, i) => { d.rotation.x += dt * (i ? -2 : 2); });

    for (const l of this.loot) if (l.mesh.visible && !l.gone) { l.mesh.rotation.y += dt * 1.1; l.mesh.position.y = l.pos.y + 0.32 + Math.sin(this.time * 2 + l.pos.x) * 0.05; }
    for (const b of this.thrown) {
      b.life -= dt;
      if (b.landed) continue;
      b.v.y -= 14 * dt;
      b.mesh.position.addScaledVector(b.v, dt); b.mesh.rotation.x += dt * 9; b.mesh.rotation.z += dt * 6;
      this.v1.copy(b.mesh.position);
      if (this.world.pushSphere(b.mesh.position, 0.08)) {
        if (b.mesh.position.y < 0.12 || Math.abs(b.mesh.position.y - this.v1.y) > 0.001) { b.landed = true; this.sfxAt('clank', b.mesh.position, 1, 26); this.noise(b.mesh.position, 20); }
        else { b.v.x *= -0.35; b.v.z *= -0.35; }
      }
    }
    this.thrown = this.thrown.filter(b => b.life > 0 || (b.mesh.removeFromParent(), false));

    // Dread: how close the nearest awake monster is.
    let near = 99;
    for (const m of this.monsters) if (m.state !== 'stun') near = Math.min(near, m.pos.distanceTo(this.pos) * (m.state === 'chase' ? 0.6 : 1));
    this.danger += (Math.max(0, 1 - near / 15) - this.danger) * Math.min(1, dt * 3);
    audio.setDread(this.danger);
    this.heart -= dt * (0.5 + this.danger * 1.7);
    if (this.heart < 0) { this.heart = 1; if (this.danger > 0.25) audio.play('heart', this.danger * 0.9); }
    if ((this.drip -= dt) < 0) { this.drip = 1.5 + Math.random() * 6; audio.play('drip', 0.12 + Math.random() * 0.2, Math.random() * 2 - 1); }

    this.prompt = '';
    if (this.mode === 'heist') {
      const l = this.nearestLoot(this.pos, 2.5);
      if (l) this.prompt = this.held.length >= this.packSize ? 'Hands full' : `Grab the ${l.name}`;
      else if (Math.hypot(this.pos.x - this.world.elevator.x, this.pos.z - this.world.elevator.z) < 2.6) this.prompt = this.banked >= this.quota ? 'Ride the elevator out' : `Elevator needs ${(this.quota - this.banked).toLocaleString()} more gold`;
    } else if (this.mates.some(m => m.down <= 0 && Math.hypot(m.pos.x - this.pos.x, m.pos.z - this.pos.z) < 2.6)) this.prompt = 'Grab';
  }

  // ---- co-op --------------------------------------------------------------
  get myName() { return cleanName(me.name) || 'Ape'; }
  async hostGame() { audio.start(); if (await this.net.hostGame()) { this.round = 0; this.enterLobby(); } this.push(); }
  async joinGame(code: string) { audio.start(); if (await this.net.joinGame(code)) { this.round = 0; this.enterLobby(); } this.push(); }
  private enterLobby() { this.dropFriends(); this.hostGone = 0; this.sendT = 0; this.showTitle(false); }
  private dropFriends() { for (const f of this.friends.values()) f.remove(); this.friends.clear(); this.preyList = [this.self]; }

  private netFrame(dt: number) {
    const here = this.net.others();
    for (const p of here) {
      let f = this.friends.get(p.peer);
      if (!f) { this.friends.set(p.peer, f = new Friend(this, p.peer)); this.net.fresh(p); audio.play('chime', 0.5); }
      const s = p.presence, a = s.p as Json[], c = (Array.isArray(s.c) ? s.c : []) as Json[], b = num(s.f, 0, 255), nz = (Array.isArray(s.z) ? s.z : []) as Json[];
      f.gap = 0;
      f.dress(cleanName(s.n) || 'Ape', Math.floor(num(c[0], 0, 0xffffff, 0x555555)), c[1] === 1);
      f.round = num(s.r, 0, 1e6);
      f.to.set(num(a[0], -60, 60), num(a[1], 0.3, HEIGHT), num(a[2], -60, 60));
      f.toYaw = num(a[3], -1e4, 1e4); f.pitch = num(a[4], -1.5, 1.5);
      f.crouching = !!(b & 1); f.hidden = !!(b & 2); f.lightOn = !!(b & 4); f.open = !!(b & 8); f.beating = !!(b & 16); f.carrying = !!(b & 32);
      f.noiseLevel = num(nz[0], 0, 1);
      if (this.net.host && this.live && nz[1] && f.round === this.round) this.noise(f.pos, num(nz[1], 0, 28));
      for (const e of this.net.fresh(p)) this.onEvent(f, e[1], e.slice(2) as Json[]);
      if (!this.net.active) return;
    }
    for (const [id, f] of this.friends) {
      if (here.some(p => p.peer === id)) { f.update(dt); continue; }
      if ((f.gap += dt) < 3) continue; // ride out short reconnects
      f.remove(); this.friends.delete(id);
      if (this.net.host) for (const l of this.loot) if (l.owner === id) l.release(f.pos);
      this.toast(`${f.name} left`, 'info');
    }
    this.preyList = [this.self, ...this.friends.values()];
    if (this.net.guest) {
      const h = here.find(p => p.peer === this.net.hostPeer)?.presence.h;
      if (h && typeof h === 'object' && !Array.isArray(h)) { this.hostGone = 0; this.followHost(h); }
      else if ((this.hostGone += dt) > 5) { this.net.leave(); this.dropFriends(); this.showTitle(); this.net.error = 'The host left the game.'; this.push(); return; }
    }
    if ((this.sendT -= dt) <= 0) { this.sendT = 0.08; this.sendState(); }
  }

  private sendState() {
    const r = (v: number) => Math.round(v * 100) / 100;
    const flags = (this.crouching ? 1 : 0) | (this.hidden ? 2 : 0) | (this.lightOn ? 4 : 0) | (this.live && this.grace <= 0 && !this.scare ? 8 : 0) | (this.beatT > 0 ? 16 : 0) | (this.held.length ? 32 : 0);
    const out: Record<string, Json> = {
      p: [r(this.pos.x), r(this.pos.y), r(this.pos.z), r(this.yaw), r(this.pitch)], f: flags, r: this.roundTag, n: this.myName,
      c: [myFur.hex, myFur.rainbow ? 1 : 0], z: [r(this.noiseLevel), Math.round(this.noiseOut)],
    };
    this.noiseOut = 0;
    if (this.net.host) {
      const u = this.save.up;
      out.h = {
        ph: this.phase === 'pause' ? 'play' : this.phase, r: this.round, s: this.seed, t: r(this.left), b: this.banked, q: this.quota, a: this.blackout ? 1 : 0, w: this.reason,
        sv: [this.save.night, this.save.gold, this.save.lives, u.pack, u.speed, u.quiet, u.chest, u.can],
        m: this.monsters.map(m => [r(m.pos.x), r(m.pos.z), r(m.yaw), m.stateIndex]),
        k: this.mates.map(m => [r(m.pos.x), r(m.pos.z), r(m.yaw), m.down > 0 ? 0 : m.carrying ? 2 : 1]),
        l: this.loot.map(l => l.gone ? '1' : '0').join(''), d: this.loot.filter(l => l.moved && !l.gone).map(l => [l.id, r(l.pos.x), r(l.pos.z)]),
      };
      this.net.advertise(this.myName, this.friends.size + 1);
    }
    this.net.send(out);
  }

  /** One-off actions from friends. Hosts check them against their own copy of the gold. */
  private onEvent(f: Friend, type: string, a: Json[]) {
    const host = this.net.host, same = f.round === this.round && this.live;
    const mine = (v: Json) => this.loot.filter(l => l.owner === f.peer && Array.isArray(v) && v.includes(l.id));
    if (type === 'can' && same) {
      const n = a.map(v => num(v, -60, 60));
      if (n.length === 6) { this.addCan(new THREE.Vector3(n[0], n[1], n[2]), new THREE.Vector3(n[3], n[4], n[5]).clampLength(0, 16)); this.sfxAt('throw', f.pos, 0.7, 15); }
    } else if (type === 'beat') { this.sfxAt('beat', f.pos, 1, 40); if (host && same) this.shock(f.pos); }
    else if (host && type === 'take' && same) {
      const l = this.loot[num(a[0], 0, 999, -1)];
      if (!l) return;
      if (l.gone || Math.hypot(l.pos.x - f.to.x, l.pos.z - f.to.z) > 5) this.net.emit('deny', f.peer, l.id);
      else { l.take(); l.owner = f.peer; }
    } else if (host && type === 'bank' && same) {
      const got = mine(a[0]);
      for (const l of got) l.owner = '';
      if (got.length) this.bank(got.reduce((t, l) => t + l.value, 0), f.name);
    } else if (host && type === 'drop') for (const l of mine(a[0])) l.release(new THREE.Vector3(num(a[1], -60, 60), 0, num(a[2], -60, 60)));
    else if (host && type === 'buy' && this.phase === 'shop') { if (UPGRADES.some(u => u.id === a[0])) this.buy(a[0] as UpgradeId); }
    else if (host && type === 'lift' && same && this.banked >= this.quota) this.escape();
    else if (f.peer === this.net.hostPeer) {
      const toMe = a[0] === '*' || this.isMe(a[0]);
      if (type === 'say' && toMe) this.toast(String(a[1]).slice(0, 90), 'bad');
      else if (type === 'deny' && toMe) { const l = this.loot[num(a[1], 0, 999, -1)]; if (l && this.held.includes(l)) { this.held.splice(this.held.indexOf(l), 1); this.toast('Someone beat you to it.', 'info'); } }
      else if (type === 'caught' && toMe && this.live && !this.scare) { const m = this.monsters[num(a[1], 0, 20)]; if (m) this.caught(m); }
    }
  }
  private isMe(v: Json) { return v === this.net.myPeer; }

  /** Match the host's phase, clock, monsters and gold. */
  private followHost(h: { [k: string]: Json }) {
    const list = (v: Json) => (Array.isArray(v) ? v : []) as Json[][], sv = (Array.isArray(h.sv) ? h.sv : []) as Json[], round = num(h.r, 0, 1e6);
    const n = (i: number, hi: number) => Math.floor(num(sv[i], 0, hi));
    if (h.ph !== 'title') this.save = { night: Math.max(1, n(0, 999)), gold: n(1, 1e7), lives: n(2, 9), up: { pack: n(3, 3), speed: n(4, 3), quiet: n(5, 3), chest: n(6, 3), can: n(7, 3), heart: 0 } };
    if (h.ph === 'play') {
      if (round !== this.round || !this.live) {
        if (round === this.round && this.phase !== 'title') return;
        this.mode = 'heist';
        this.beginNight(num(h.s, 0, 2 ** 32), round);
      }
      const t = num(h.t, -1e4, 999);
      if (Math.abs(t - this.left) > 0.6) this.left = t;
      this.quota = num(h.q, 0, 1e6);
      const b = num(h.b, 0, 1e6);
      if (b > this.banked) {
        this.sfxAt('bank', this.world.crusher, 0.7, 60);
        if (this.banked < this.quota && b >= this.quota) { (this.world.elevatorLight.material as THREE.MeshBasicMaterial).color.set(0x38ff86); this.toast('Quota met. Get to the elevator, or stay for more gold.', 'good'); }
      }
      this.banked = b;
      if (h.a === 1 && !this.blackout) { this.blackout = true; audio.play('alarm'); this.toast('Alarm! Nowhere is safe now, not even home.', 'bad'); }
      const put = (w: Monster | Mate, v: Json[]) => { w.net.x = num(v[0], -60, 60); w.net.z = num(v[1], -60, 60); w.net.yaw = num(v[2], -1e4, 1e4); w.net.set = true; };
      list(h.m).forEach((v, i) => { if (this.monsters[i] && Array.isArray(v)) { put(this.monsters[i], v); this.hostStates[i] = num(v[3], 0, 3); } });
      const crew = [LOOKS.tank, LOOKS.kibo];
      this.hostMates = list(h.k).slice(0, 2).filter(Array.isArray).map(v => v.map(q => num(q, -1e4, 1e4)));
      this.hostMates.forEach((v, i) => { this.mates[i] ??= new Mate(this, crew[i], ['Tank', 'Kibo'][i], i); put(this.mates[i], v); });
      const gone = typeof h.l === 'string' ? h.l : '';
      for (const l of this.loot) {
        if (this.held.includes(l) || this.time - l.touched < 1.2 || l.id >= gone.length) continue;
        if (gone[l.id] === '1') { if (!l.gone) l.take(); continue; }
        const at = list(h.d).find(v => Array.isArray(v) && v[0] === l.id);
        if (at) { if (l.gone || Math.hypot(l.pos.x - num(at[1], -60, 60), l.pos.z - num(at[2], -60, 60)) > 0.1) l.release(new THREE.Vector3(num(at[1], -60, 60), 0, num(at[2], -60, 60))); }
        else if (l.gone) l.putBack();
      }
    } else if (h.ph === 'shop' && this.phase !== 'shop' && this.phase !== 'title') {
      this.banked = num(h.b, 0, 1e6); this.held = []; this.scare = null; this.hurt = 0;
      this.phase = 'shop'; this.unlock(); audio.play('win'); audio.setDread(0);
    } else if (h.ph === 'over' && this.phase !== 'over' && this.phase !== 'title') {
      this.held = []; this.scare = null;
      this.finish(false, String(h.w ?? '').slice(0, 90));
    } else if (h.ph === 'title' && this.phase !== 'title') this.showTitle(false);
  }

  private scareStep(dt: number, xr: boolean) {
    const s = this.scare!, m = s.m;
    s.t += dt;
    const dx = m.pos.x - this.pos.x, dz = m.pos.z - this.pos.z;
    m.ape.pose = 'grab';
    m.yaw = Math.atan2(-dx, -dz);
    if (!xr) {
      const want = Math.atan2(-dx, -dz), d = Math.atan2(Math.sin(want - this.yaw), Math.cos(want - this.yaw));
      this.yaw += d * Math.min(1, dt * 14);
      this.pitch += (0.26 - this.pitch) * Math.min(1, dt * 12);
      // Hold the monster at arm's length so its face fills the view.
      const l = Math.hypot(dx, dz) || 1, want2 = 2.0;
      m.pos.x = this.pos.x + dx / l * want2; m.pos.z = this.pos.z + dz / l * want2;
      const j = 0.035 * (1 - s.t / 1.3);
      this.camera.position.set(this.pos.x + (Math.random() - 0.5) * j, this.pos.y + (Math.random() - 0.5) * j, this.pos.z + (Math.random() - 0.5) * j);
      this.camera.rotation.set(this.pitch, this.yaw, (Math.random() - 0.5) * j);
    }
    m.ape.update(dt, 0);
    m.ape.root.position.copy(m.pos); m.ape.root.rotation.y = m.yaw;
    this.hurt = Math.max(0, s.t - 0.75) * 2.2;
    if (s.t > 1.25) this.afterCatch(m);
  }

  private moveDesktop(dt: number) {
    const k = this.keys, up = this.save.up, monster = this.mode === 'monster';
    let ix = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0) + this.touch.x;
    let iz = (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) - (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) + this.touch.y;
    const il = Math.hypot(ix, iz);
    if (il > 1) { ix /= il; iz /= il; }
    this.crouching = !monster && (k.has('KeyC') || k.has('ControlLeft') || this.touchCrouch);
    const wantRun = (k.has('ShiftLeft') || k.has('ShiftRight') || this.touch.sprint) && il > 0.3 && !this.crouching;
    if (this.stamina <= 0) this.winded = true;
    if (this.stamina > 0.3) this.winded = false;
    this.world.ducking = this.crouching;
    const run = wantRun && !this.winded && this.grounded;
    const weight = 1 - this.held.reduce((a, l) => a + (l.heavy ? 0.16 : 0.045), 0);
    const speed = (monster ? (run ? 6.3 : 4.5) : this.crouching ? 1.7 : run || (!this.grounded && wantRun) ? 5.9 : 3.5) * weight * (1 + up.speed * 0.08);
    const cs = Math.cos(this.yaw), sn = Math.sin(this.yaw);
    const wx = (ix * cs + iz * sn) * speed, wz = (-ix * sn + iz * cs) * speed;
    const acc = Math.min(1, dt * (this.grounded ? 11 : 3));
    this.vel.x += (wx - this.vel.x) * acc; this.vel.z += (wz - this.vel.z) * acc;

    const tall = monster ? 1.55 : 1.2, eye = this.crouching ? 0.66 : tall;
    this.eye += (eye - this.eye) * Math.min(1, dt * 10);
    let feet = this.pos.y - this.eyeWas;
    this.eyeWas = this.eye;
    this.pos.x += this.vel.x * dt; this.pos.z += this.vel.z * dt;
    const wall = this.world.pushCircle(this.pos, 0.42, feet);
    if (monster && this.world.inHub(this.pos)) { // the hub lights keep the player-monster out
      const ax = Math.abs(this.pos.x), az = Math.abs(this.pos.z);
      if (ax > az) this.pos.x = Math.sign(this.pos.x) * 7.5; else this.pos.z = Math.sign(this.pos.z) * 7.5;
      if (this.toastT < 1) this.toast('The lights in there burn. Wait for them to come out.', 'info');
    }
    const jump = k.has('Space') || this.touch.climb;
    const pushing = wall && (wall.x * wx + wall.z * wz) < -0.4;
    this.climbing = !!(jump && wall && (pushing || this.climbing) && this.stamina > 0 && !this.winded && !monster);
    if (this.climbing) {
      this.vel.y = 2.9 * weight;
      feet += this.vel.y * dt;
      this.grounded = false;
      this.stamina -= dt * 0.24;
      this.climbPhase += dt * 7;
      if (Math.floor(this.climbPhase / Math.PI) !== Math.floor((this.climbPhase - dt * 7) / Math.PI)) { audio.play('step', 0.35); this.noise(this.pos, 5); }
    } else {
      const g = this.world.groundAt(this.pos.x, this.pos.z, feet);
      if (this.grounded && jump && !this.jumpHeld) { this.vel.y = 5.4; this.grounded = false; this.noise(this.pos, 7); }
      this.vel.y -= 14 * dt;
      feet += this.vel.y * dt;
      if (feet <= g && this.vel.y <= 0) {
        if (!this.grounded && this.vel.y < -3) { audio.play('step', 0.9); this.noise(this.pos, 9); this.noiseLevel = Math.max(this.noiseLevel, 0.6); }
        feet = g; this.vel.y = 0; this.grounded = true;
      } else if (feet > g + 0.05) this.grounded = false;
    }
    this.jumpHeld = jump;
    if (feet + this.eye > HEIGHT - 0.25) { feet = HEIGHT - 0.25 - this.eye; this.vel.y = Math.min(this.vel.y, 0); }
    this.pos.y = feet + this.eye;

    const v = Math.hypot(this.vel.x, this.vel.z);
    if (run) this.stamina -= dt / (4.5 + up.speed);
    else if (!this.climbing) this.stamina = Math.min(1, this.stamina + dt * (v < 1 ? 0.3 : 0.17));
    this.stamina = Math.max(0, this.stamina);
    const before = Math.floor(this.stride / 1.5);
    if (this.grounded) this.stride += v * dt;
    if (Math.floor(this.stride / 1.5) !== before) this.footstep(run ? 1 : this.crouching ? 0.05 : 0.4);
    const bob = Math.sin(this.stride / 1.5 * Math.PI) * Math.min(1, v / 3) * (run ? 0.06 : 0.025);
    this.camera.position.set(this.pos.x, this.pos.y + bob, this.pos.z);
    this.camera.rotation.set(this.pitch, this.yaw, -ix * 0.012 + Math.cos(this.stride / 1.5 * Math.PI) * 0.006 * Math.min(1, v));
  }
  private eye = 1.2;
  private eyeWas = 1.2;
  private jumpHeld = false;
  private climbPhase = 0;
  private footstep(loud: number) {
    const q = 0.8 ** this.save.up.quiet;
    audio.play(this.world.hiddenAt(this.pos) ? 'rustle' : 'step', 0.12 + loud * 0.5);
    if (loud > 0.1) { this.noise(this.pos, (loud > 0.8 ? 14 : 6.5) * q); this.noiseLevel = Math.max(this.noiseLevel, loud * 0.75 * q); }
  }

  private lights(dt: number) {
    const src = this.world.lamps.map(l => ({ l, d: l.pos.distanceToSquared(this.phase === 'play' ? this.pos : this.camera.position) })).sort((a, b) => a.d - b.d);
    this.pool.forEach((p, i) => {
      const s = src[i];
      if (!s) { p.intensity = 0; return; }
      const fl = s.l.flicker && Math.sin(this.time * 23 + s.l.flicker * 9) * Math.sin(this.time * 7.3 + s.l.flicker) > 0.55 ? 0.15 : 1;
      if (!p.position.equals(s.l.pos)) { p.position.copy(s.l.pos); p.intensity = 0; }
      const want = this.blackout ? 9 + Math.sin(this.time * 5) * 6 : 6 * fl;
      p.intensity += (want - p.intensity) * Math.min(1, dt * 12);
      if (this.blackout) p.color.set(0xff2a12); else p.color.copy(s.l.color);
    });
    this.torch.intensity = this.lightOn ? 9 : 0;
    const red = this.blackout ? 1 : 0;
    this.alarm += (red - this.alarm) * Math.min(1, dt * 1.5);
    this.hemi.color.set(0xfff4d2).lerp(RED, this.alarm); this.hemi.groundColor.set(0xb39a5c).lerp(RED_LOW, this.alarm);
    this.hemi.intensity = 1.9 - this.alarm * 0.5;
    this.sun.color.set(0xfff3da).lerp(RED, this.alarm);
    const eyeAt = this.camera.getWorldPosition(this.v3), snap = (v: number) => Math.round(v * 4) / 4;
    this.sun.target.position.set(snap(eyeAt.x), 0, snap(eyeAt.z));
    this.sun.position.set(this.sun.target.position.x + 1.1, 9, this.sun.target.position.z + 0.8);
    this.sun.target.updateMatrixWorld();
    (this.scene.background as THREE.Color).set(0xb8a970).lerp(RED_LOW, this.alarm); this.scene.fog!.color.copy(this.scene.background as THREE.Color);
    this.world.setAlarm(this.alarm);
    playerFx.time.value = this.time;
    const a = this.dust.geometry.attributes.position as THREE.BufferAttribute, c = this.camera.getWorldPosition(this.v1);
    for (let i = 0; i < a.count; i++) {
      const w = (v: number, o: number) => o + ((v - o + 7) % 14 + 14) % 14 - 7;
      a.setXYZ(i, w(a.getX(i) + dt * 0.08, c.x), ((a.getY(i) - dt * 0.04) % HEIGHT + HEIGHT) % HEIGHT, w(a.getZ(i) + Math.sin(this.time * 0.3 + i) * dt * 0.05, c.z));
    }
    a.needsUpdate = true;
  }

  /** First-person arms: knuckles swing with your stride, reach on a grab, thump on a chest beat. */
  private drawHands(dt: number, xr: boolean) {
    this.reachT -= dt; this.beatT -= dt;
    this.armRoot.visible = xr || (this.phase === 'play' && !this.scare) || this.phase === 'pause' || (this.phase === 'title' && !this.atComputer && !this.menu);
    if (!this.armRoot.visible) return;
    if (xr) {
      this.armRoot.position.set(0, 0, 0); this.armRoot.quaternion.identity();
      this.camera.getWorldDirection(this.v2).setY(0).normalize();
      const right = this.v3.crossVectors(this.v2, UP).normalize().clone(), head = this.camera.getWorldPosition(new THREE.Vector3());
      this.xrHands.forEach((h, i) => {
        const s = h.src?.handedness === 'left' ? 0 : h.src?.handedness === 'right' ? 1 : i, a = this.arms[s];
        const root = head.clone().addScaledVector(right, s ? 0.24 : -0.24).addScaledVector(UP, -0.28).addScaledVector(this.v2, -0.08);
        a.solve(root, h.stuck, new THREE.Vector3().addScaledVector(right, s ? 0.8 : -0.8).addScaledVector(UP, -1));
        h.grip.getWorldQuaternion(a.end.quaternion).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2 - 0.5, 0, Math.PI)));
      });
      return;
    }
    this.armRoot.position.copy(this.camera.position);
    this.armRoot.quaternion.copy(this.camera.quaternion);
    const v = Math.min(1, Math.hypot(this.vel.x, this.vel.z) / 4), ph = this.stride / 1.5 * Math.PI;
    const reach = Math.max(0, Math.min(1, this.reachT * 4));
    for (let i = 0; i < 2; i++) {
      const s = i ? 1 : -1, sw = Math.sin(ph + (i ? Math.PI : 0)), t = this.v1;
      t.set(s * 0.3, -0.42 + Math.max(0, sw) * 0.13 * v + Math.sin(this.time * 1.6 + i) * 0.006, -0.52 - sw * 0.17 * v);
      let rx = 0.35, rz = 0;
      if (this.climbing) { const c = Math.sin(this.climbPhase + (i ? Math.PI : 0)); t.set(s * 0.26, 0.02 + c * 0.24, -0.5); rx = 2.6; }
      else if (this.beatT > 0) { const b = Math.sin(this.time * 30 + i * Math.PI) * 0.5 + 0.5; t.set(s * (0.13 + b * 0.13), -0.24 - b * 0.02, -0.4 - b * 0.12); rx = 1.7; rz = s * 0.7; }
      else if (reach > 0 && (i === 1 || this.mode === 'monster')) { t.lerp(this.v2.set(s * 0.12, -0.12, -0.85), reach); rx = 0.35 + reach * 1.25; }
      this.handAt[i].lerp(t, Math.min(1, dt * 20));
      const a = this.arms[i];
      a.solve(this.v3.set(s * 0.36, -0.42, 0.22), this.handAt[i], ARM_POLE[i]);
      a.end.rotation.x += (rx - a.end.rotation.x) * Math.min(1, dt * 14);
      a.end.rotation.y = Math.PI; a.end.rotation.z = rz;
    }
  }

  // ---- VR -----------------------------------------------------------------
  async enterVr(): Promise<boolean> {
    try {
      audio.start();
      const s = await navigator.xr!.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'bounded-floor'] });
      await this.renderer.xr.setSession(s);
      s.addEventListener('end', () => { this.rig.position.set(0, 0, 0); this.rig.rotation.y = 0; this.pause(); this.resize(); if (this.phase !== 'play') this.push(); });
      this.seatRig();
      return true;
    } catch { return false; }
  }
  private headLocal = new THREE.Vector3();
  /** Put the headset at the game position; its real-world height does not matter. */
  private seatRig() {
    this.headLocal.copy(this.camera.position).applyAxisAngle(UP, this.rig.rotation.y);
    this.rig.position.copy(this.pos).sub(this.headLocal);
    this.rig.updateMatrixWorld(true);
    for (const h of this.xrHands) h.grip.getWorldPosition(h.stuck);
    this.panelPlaced = false;
  }
  private panelPlaced = false;

  private readXr(dt: number) {
    for (const h of this.xrHands) {
      const gp = h.src?.gamepad;
      if (!gp) continue;
      const trig = !!gp.buttons[0]?.pressed, grip = !!gp.buttons[1]?.pressed, a = !!gp.buttons[4]?.pressed;
      const sx = gp.axes[2] ?? 0, sy = gp.axes[3] ?? 0;
      const press = trig && !h.prevTrig;
      if (this.phase === 'play') {
        if (this.mode === 'monster') { if ((press || (grip && !h.prevGrip))) this.use(); }
        else {
          if (grip) { const l = this.nearestLoot(h.stuck, 0.6); if (l && this.held.length < this.packSize) { this.grab(l); void gp.hapticActuators?.[0]?.pulse?.(0.7, 80); } }
          if (press) {
            if (h.stuck.distanceTo(this.v1.set(0, 1.3, 7)) < 1.5) this.use();
            else this.throwCan(h.stuck.clone(), this.camera.getWorldDirection(new THREE.Vector3()).multiplyScalar(11).add(new THREE.Vector3(0, 2, 0)));
          }
          if (a && h.src!.handedness === 'left' && !this.aHeld) this.toggleLight();
        }
        if (h.src!.handedness === 'left') this.aHeld = a;
      } else {
        const items = this.menuItems();
        if (Math.abs(sy) > 0.6 && h.prevStick === 0) { this.menuIndex = (this.menuIndex + Math.sign(sy) + items.length) % items.length; h.prevStick = 1; audio.play('click', 0.6); }
        if (press) items[this.menuIndex % items.length]?.run();
      }
      if ((this.phase === 'play' || this.phase === 'title') && Math.abs(sx) > 0.7 && h.prevStick === 0) { // snap turn about the head
        const head = this.camera.getWorldPosition(new THREE.Vector3());
        this.rig.rotation.y -= Math.sign(sx) * Math.PI / 6;
        this.rig.updateMatrixWorld(true);
        this.rig.position.add(head.sub(this.camera.getWorldPosition(this.v1)));
        this.rig.updateMatrixWorld(true);
        for (const q of this.xrHands) q.grip.getWorldPosition(q.stuck);
        h.prevStick = 1;
      }
      if (Math.abs(sx) < 0.4 && Math.abs(sy) < 0.4) h.prevStick = 0;
      h.prevTrig = trig; h.prevGrip = grip;
    }
    // Real chest beating: both fists near the chest, moving fast.
    if (this.phase === 'play' && this.mode === 'heist') {
      const head = this.camera.getWorldPosition(this.v1);
      const close = this.xrHands.every(h => { const y = head.y - h.stuck.y; return y > 0.1 && y < 0.7 && Math.hypot(h.stuck.x - head.x, h.stuck.z - head.z) < 0.38; });
      this.xrBeat = close ? Math.min(3, this.xrBeat + this.handSpeed * dt) : Math.max(0, this.xrBeat - dt);
      if (this.xrBeat > 0.8 && this.beatCd <= 0) { this.xrBeat = 0; this.chestBeat(); }
    }
  }
  private aHeld = false;
  private handSpeed = 0;

  /**
   * Arm-swing movement. A hand that touches a surface sticks there, and pulling or pushing it
   * moves the whole body the other way; let go while moving and you keep the momentum.
   */
  private moveXr(dt: number) {
    const w = this.world, R = 0.09;
    this.rig.updateMatrixWorld(true);
    const head = this.camera.getWorldPosition(new THREE.Vector3());
    const push = new THREE.Vector3(), start = this.rig.position.clone();
    let contacts = 0;
    this.handSpeed = 0;
    if (!this.contact) this.vel.y -= 9.8 * dt;
    const fall = this.contact ? new THREE.Vector3() : this.vel.clone().multiplyScalar(dt);
    for (const h of this.xrHands) {
      const want = h.grip.getWorldPosition(new THREE.Vector3()).add(fall);
      const arm = want.clone().sub(head);
      if (arm.length() > 1.25) want.copy(head).add(arm.setLength(1.25));
      if (h.stuck.distanceTo(want) > 1.6) h.stuck.copy(want);
      const move = want.clone().sub(h.stuck), steps = Math.max(1, Math.ceil(move.length() / 0.04)), p = h.stuck.clone();
      this.handSpeed += move.length() / dt / 2;
      let hit = false;
      for (let i = 0; i < steps && !hit; i++) { p.addScaledVector(move, 1 / steps); hit = w.pushSphere(p, R); }
      if (hit) { push.add(p).sub(want); contacts++; if (!h.touching) { this.footstep(Math.min(1, move.length() / dt / 5)); void h.src?.gamepad?.hapticActuators?.[0]?.pulse?.(0.35, 30); } }
      h.touching = hit;
      h.stuck.copy(p);
    }
    if (contacts) push.divideScalar(contacts);
    this.contact = contacts > 0;
    const next = head.clone().add(fall).add(push);
    const steps = Math.max(1, Math.ceil(next.distanceTo(head) / 0.1)), p = head.clone(), dv = next.sub(head).divideScalar(steps);
    let ground = false;
    for (let i = 0; i < steps; i++) {
      p.add(dv);
      w.pushSphere(p, 0.24);
      const floor = w.groundAt(p.x, p.z, p.y - 0.5) + 0.5; // the body hangs half a metre below the head
      if (p.y < floor) { p.y = floor; ground = true; }
    }
    if (this.mode === 'monster' && w.inHub(p)) { if (Math.abs(p.x) > Math.abs(p.z)) p.x = Math.sign(p.x) * 7.5; else p.z = Math.sign(p.z) * 7.5; }
    this.rig.position.add(p.clone().sub(head));
    this.rig.updateMatrixWorld(true);
    const moved = this.rig.position.clone().sub(start).divideScalar(dt);
    if (this.contact) {
      this.vel.lerp(moved, 0.35);
      const cap = 7.5 * (1 + this.save.up.speed * 0.08) * (1 - this.held.reduce((a, l) => a + (l.heavy ? 0.16 : 0.045), 0));
      if (this.vel.length() > cap) this.vel.setLength(cap);
    } else {
      this.vel.y = ground ? 0 : moved.y;
      if (ground) { this.vel.x *= Math.max(0, 1 - dt * 4); this.vel.z *= Math.max(0, 1 - dt * 4); }
    }
    for (const h of this.xrHands) if (!h.touching) h.grip.getWorldPosition(h.stuck);
    this.pos.copy(p);
    const feet = p.y - w.groundAt(p.x, p.z, p.y - 0.4);
    this.crouching = feet < 0.75;
    w.ducking = this.crouching;
    const f = this.camera.getWorldDirection(this.v2);
    this.yaw = Math.atan2(-f.x, -f.z);
  }
  private contact = false;

  private menuItems(): { label: string; run: () => void }[] {
    switch (this.phase) {
      case 'title': {
        const s = read<Save>(RUN);
        return [
          ...(s && s.night > 1 ? [{ label: `Continue night ${s.night}`, run: () => this.start('heist', true) }] : []),
          { label: 'Start the heist', run: () => this.start('heist') },
          { label: 'Be the monster', run: () => this.start('monster') },
        ];
      }
      case 'shop': return [
        { label: `Start night ${this.night}`, run: () => this.nextNight() },
        ...UPGRADES.map(u => ({ label: `${u.name}  ${this.save.up[u.id] >= u.max ? 'maxed' : this.price(u.id)}`, run: () => { this.buy(u.id); } })),
      ];
      case 'pause': return [{ label: 'Keep going', run: () => this.resume() }, { label: 'Quit to menu', run: () => this.quit() }];
      case 'over': return [{ label: 'Go again', run: () => this.start(this.mode) }, { label: 'Title', run: () => { this.showTitle(); } }];
      default: return [];
    }
  }
  private drawPanels() {
    const left = this.xrHands.find(h => h.src?.handedness === 'left') ?? this.xrHands[0];
    const W = this.wrist, P = this.panel, font = (n: number) => `600 ${n}px "Barlow Condensed", sans-serif`;
    if (W.mesh.parent !== left.grip) { left.grip.add(W.mesh); W.mesh.position.set(0, 0.07, 0.09); W.mesh.rotation.set(-1.1, 0, 0); }
    W.mesh.visible = this.phase === 'play';
    const text = this.toastT > 0 ? this.lastToast : '';
    const key = `${this.banked}|${Math.ceil(this.left)}|${this.held.length}|${this.save.lives}|${this.catches}`;
    if (W.mesh.visible && key !== W.last) {
      W.last = key;
      const g = W.g;
      g.clearRect(0, 0, 512, 320); g.fillStyle = 'rgba(43,34,12,.9)'; g.fillRect(0, 0, 512, 320);
      g.fillStyle = '#f6d75a'; g.font = font(78); g.fillText(`${this.banked} / ${this.quota}`, 24, 84);
      g.fillStyle = '#fff8dd'; g.font = font(54);
      g.fillText(this.left > 0 ? `Alarm in ${clock(this.left)}` : 'Alarm!', 24, 160);
      g.fillText(this.mode === 'monster' ? `Caught ${this.catches} / 5` : `Holding ${this.held.length} / ${this.packSize}`, 24, 226);
      if (this.mode === 'heist') g.fillText(`Lives ${this.save.lives}   Cans ${this.cans}`, 24, 292);
      W.tex.needsUpdate = true;
    }
    const menu = this.phase !== 'play';
    P.mesh.visible = menu || !!text;
    if (!P.mesh.visible) { this.panelPlaced = false; return; }
    const head = this.camera.getWorldPosition(new THREE.Vector3()), f = this.camera.getWorldDirection(new THREE.Vector3()).setY(0).normalize();
    const goal = head.clone().addScaledVector(f, 1.6); if (!menu) goal.y -= 0.25;
    if (!this.panelPlaced) { P.mesh.position.copy(goal); this.panelPlaced = true; } else if (!menu || P.mesh.position.distanceTo(goal) > 1) P.mesh.position.lerp(goal, 0.08);
    if (this.phase === 'title') { P.mesh.position.set(3.6, 1.45, -4.6); P.mesh.rotation.set(0, -0.35, 0); } else P.mesh.lookAt(head);
    const items = this.menuItems(), pk = `${this.phase}|${text}|${this.menuIndex}|${items.map(i => i.label)}|${this.save.gold}`;
    if (pk === P.last) return;
    P.last = pk;
    const g = P.g;
    g.clearRect(0, 0, 1024, 768); g.textAlign = 'center';
    if (menu) {
      g.fillStyle = 'rgba(43,34,12,.92)'; g.fillRect(0, 0, 1024, 768);
      g.fillStyle = '#f6d75a'; g.font = '400 84px Anton, Impact, sans-serif';
      g.fillText(this.phase === 'title' ? 'WILLA' : this.phase === 'shop' ? `${this.save.gold} GOLD` : this.phase === 'pause' ? 'PAUSED' : this.won ? 'YOU WIN' : 'CAUGHT', 512, 110);
      g.font = font(34); g.fillStyle = '#e5d9ae';
      g.fillText(this.phase === 'over' ? this.reason : 'Push off floors and walls with your hands. Grip grabs gold, trigger throws a can.', 512, 165, 960);
      items.forEach((it, i) => {
        const on = i === this.menuIndex % items.length, y = 240 + i * 68;
        if (on) { g.fillStyle = '#f6d75a'; g.fillRect(180, y - 44, 664, 60); }
        g.fillStyle = on ? '#2b220c' : '#fff8dd'; g.font = font(46); g.fillText(it.label, 512, y);
      });
      g.font = font(30); g.fillStyle = '#e5d9ae'; g.fillText('Thumbstick to choose, trigger to pick', 512, 745);
    } else {
      g.font = font(48); const w = Math.min(980, g.measureText(text).width + 60);
      g.fillStyle = 'rgba(43,34,12,.8)'; g.fillRect(512 - w / 2, 350, w, 76);
      g.fillStyle = '#fff8dd'; g.fillText(text, 512, 404, 940);
    }
    P.tex.needsUpdate = true;
  }

  // ---- HUD ----------------------------------------------------------------
  private push() {
    const bearing = Math.atan2(-(0 - this.pos.x), -(0 - this.pos.z));
    const s = read<Save>(RUN), n = this.save.night;
    this.onHud({
      phase: this.phase, mode: this.mode, night: n, best: read<number>(BEST) ?? 0, gold: this.save.gold, banked: this.banked, quota: this.quota,
      lives: this.save.lives, time: Math.max(0, this.left), carrying: this.held.length, pack: this.packSize, stamina: this.stamina,
      noise: this.noiseLevel, beat: Math.max(0, this.beatCd) / (26 - this.save.up.chest * 5), cans: this.cans,
      home: Math.atan2(Math.sin(this.yaw - bearing), Math.cos(this.yaw - bearing)), homeDist: Math.round(Math.hypot(this.pos.x, this.pos.z)),
      atComputer: this.atComputer,
      prompt: (this.phase === 'play' || this.phase === 'title') && !this.scare ? this.prompt : '', danger: this.danger, hidden: this.hidden, blackout: this.blackout,
      crouch: this.crouching, light: this.lightOn, up: { ...this.save.up }, catches: this.catches, won: this.won, reason: this.reason, hurt: this.hurt,
      canContinue: s && s.night > 1 ? s.night : 0, vr: this.renderer.xr.isPresenting,
      menu: this.menu, net: {
        status: this.net.status, busy: this.net.busy, error: this.net.error, code: this.net.code, host: this.net.host,
        players: this.net.active ? [`${this.myName} (you)`, ...[...this.friends.values()].map(f => f.name)] : [], games: this.phase === 'title' && this.menu ? this.net.games() : [],
      },
      newThreat: n === 2 ? 'redeye' : n === 3 ? 'statue' : '',
    });
  }
}
export const clock = (s: number) => `${Math.floor(Math.ceil(s) / 60)}:${String(Math.ceil(s) % 60).padStart(2, '0')}`;
