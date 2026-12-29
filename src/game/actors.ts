import * as THREE from 'three';
import { Gorilla, LOOKS } from './gorilla';
import type { Look } from './gorilla';
import type { Game } from './game';
import type { Loot, Prey } from './game';

const flat = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

/** Shared walking: follow a cell route, turn smoothly, slide off walls. */
export class Walker {
  readonly pos = new THREE.Vector3();
  readonly ape: Gorilla;
  protected vel = new THREE.Vector3();
  private route: THREE.Vector3[] = [];
  private routeAge = 9;
  private goal = new THREE.Vector3(1e6, 0, 0);
  yaw = Math.random() * 6.28;

  constructor(protected g: Game, look: Look, private radius: number) {
    this.ape = new Gorilla(look);
    g.scene.add(this.ape.root);
  }

  /** Walk toward a point; true once there, null when no route exists. */
  protected go(to: THREE.Vector3, speed: number, dt: number, avoidHub = false): boolean | null {
    const w = this.g.world;
    this.routeAge += dt;
    if (flat(to, this.goal) > 1.4 || this.routeAge > 1.2) {
      const r = w.path(this.pos, to, avoidHub);
      if (!r) { this.halt(dt); return null; }
      this.route = r; this.goal.copy(to); this.routeAge = 0;
    }
    while (this.route.length && flat(this.pos, this.route[0]) < 0.9) this.route.shift();
    const next = this.route.length > 1 || (this.route.length === 1 && flat(this.pos, to) > 3) ? this.route[0] : to;
    const d = flat(this.pos, next), end = next === to;
    if (end && d < 0.5) { this.halt(dt); return true; }
    const k = Math.min(1, dt * 7);
    this.vel.x += ((next.x - this.pos.x) / d * speed - this.vel.x) * k;
    this.vel.z += ((next.z - this.pos.z) / d * speed - this.vel.z) * k;
    this.move(dt);
    return false;
  }
  protected halt(dt: number) { this.vel.multiplyScalar(Math.max(0, 1 - dt * 10)); this.move(dt); }
  private move(dt: number) {
    this.pos.addScaledVector(this.vel, dt);
    this.g.world.pushCircle(this.pos, this.radius, 0, false);
    if (this.vel.lengthSq() > 0.05) this.face(Math.atan2(this.vel.x, this.vel.z), dt, 8);
  }
  face(yaw: number, dt: number, rate = 6) {
    const d = Math.atan2(Math.sin(yaw - this.yaw), Math.cos(yaw - this.yaw));
    this.yaw += d * Math.min(1, dt * rate);
  }
  protected animate(dt: number) {
    const step = this.ape.update(dt, this.vel.length());
    this.ape.root.position.copy(this.pos);
    this.ape.root.rotation.y = this.yaw;
    return step;
  }
  /** Where the host says this ape is, when somebody else runs the world. */
  readonly net = { x: 0, z: 0, yaw: 0, set: false };
  protected glide(dt: number) {
    const n = this.net, d = Math.hypot(n.x - this.pos.x, n.z - this.pos.z), k = d > 6 ? 1 : Math.min(1, dt * 9), ox = this.pos.x, oz = this.pos.z;
    this.pos.x += (n.x - ox) * k; this.pos.z += (n.z - oz) * k;
    const s = Math.min(8, Math.hypot(this.pos.x - ox, this.pos.z - oz) / dt);
    this.vel.set(k === 1 || s < 0.08 ? 0 : s, 0, 0);
    this.face(n.yaw, dt, 10);
    return this.animate(dt);
  }
  place(p: THREE.Vector3) { this.pos.copy(p); this.vel.set(0, 0, 0); this.route = []; this.routeAge = 9; }
}

export type MonsterKind = 'echo' | 'redeye' | 'statue';
export const MONSTER_NAMES: Record<MonsterKind, string> = { echo: 'Echo', redeye: 'Red-Eye', statue: 'Old Stone' };

export class Monster extends Walker {
  state: 'roam' | 'search' | 'chase' | 'stun' = 'roam';
  private target = new THREE.Vector3();
  private timer = 0;
  private growl = 2 + Math.random() * 5;
  private lost = 0;
  private alertGap = 0;
  private prey: Prey;

  constructor(g: Game, readonly kind: MonsterKind) {
    super(g, LOOKS[kind], 0.75);
    this.prey = g.preys()[0];
    this.place(g.world.randomSpot(24, Math.random));
    this.newRoam();
  }
  private newRoam() {
    this.state = 'roam';
    // Wander toward the player's side of the map half the time, so nobody is ever fully alone.
    let best = this.g.world.randomSpot(9, Math.random);
    const all = this.g.preys(), who = all[Math.floor(Math.random() * all.length)].pos;
    if (Math.random() < 0.5) for (let i = 0; i < 6; i++) {
      const p = this.g.world.randomSpot(9, Math.random);
      if (Math.abs(flat(p, who) - 10) < Math.abs(flat(best, who) - 10)) best = p;
    }
    this.target.copy(best);
  }
  hear(p: THREE.Vector3, radius: number, dt = 1) {
    if (this.kind === 'statue' || this.state === 'stun' || this.state === 'chase' && this.kind === 'redeye') return;
    const reach = this.kind === 'echo' ? radius : radius * 0.45;
    if (flat(p, this.pos) > reach || dt <= 0) return;
    if (this.state === 'roam' && this.alertGap <= 0) { this.alertGap = 6; this.g.sfxAt(this.kind === 'echo' ? 'roar' : 'growl', this.pos, 0.8, 30); }
    this.target.copy(p);
    this.state = 'search';
    this.timer = 3.5;
  }
  stun(t: number) { this.state = 'stun'; this.timer = t; this.g.sfxAt('growl', this.pos, 1, 25); }
  scatter(t: number) { this.place(this.g.world.randomSpot(20, Math.random)); this.state = 'stun'; this.timer = t; }

  update(dt: number) {
    const g = this.g, all = g.preys();
    if (this.state !== 'chase' || !this.prey.vulnerable || !all.includes(this.prey)) {
      const open = all.filter(q => q.vulnerable);
      this.prey = (open.length ? open : all).reduce((a, b) => flat(a.pos, this.pos) <= flat(b.pos, this.pos) ? a : b);
    }
    const prey = this.prey, p = prey.pos, dark = g.blackout, boost = (dark ? 1.18 : 1) * (g.night === 1 ? 0.88 : 1) * (1 + Math.min(g.night - 1, 8) * 0.02);
    const d = Math.hypot(flat(p, this.pos), Math.max(0, p.y - 1.9) * 1.6);
    const reachable = prey.vulnerable;
    this.timer -= dt; this.alertGap -= dt;
    this.ape.pose = 'walk';
    let frozen = false;

    if (this.state === 'stun') {
      this.halt(dt);
      this.ape.lookYaw = Math.sin(g.time * 9) * 0.5;
      if (this.timer <= 0) { this.ape.lookYaw = 0; this.newRoam(); }
    } else if (this.kind === 'statue') {
      frozen = all.some(q => q.sees(this.pos, 1.3));
      if (frozen) this.vel.set(0, 0, 0);
      else if (reachable) {
        const near = Math.hypot(p.x - this.pos.x, p.z - this.pos.z) < 34;
        if (near) { if (this.go(p, 3.4 * boost, dt, !dark) === null) this.wander(dt, 1.6, dark); }
        else this.wander(dt, 2, dark);
      } else this.wander(dt, 1.6, dark);
    } else {
      if (this.kind === 'redeye') this.look(dt, d, reachable);
      if (this.state === 'chase') {
        if (!reachable) { this.newRoam(); }
        else if (this.go(p, 4.75 * boost, dt, !dark) === null) this.newRoam();
        this.ape.pose = d < 3 ? 'grab' : 'walk';
      } else if (this.state === 'search') {
        const r = this.go(this.target, (this.kind === 'echo' ? 4.9 : 3.4) * boost, dt, !dark);
        if (r === null) this.newRoam();
        else if (r) { this.yaw += Math.sin(g.time * 2.4) * dt * 2.6; if (this.timer <= 0) this.newRoam(); }
        else this.timer = Math.max(this.timer, 2.5);
        if (this.kind === 'echo' && d < 3 && prey.noiseLevel > 0.2) this.ape.pose = 'grab';
      } else this.wander(dt, 1.9 * boost, dark);
    }

    // Echo only grabs what it bumps into or can hear; the others grab on contact.
    const reach = this.kind === 'echo' ? (prey.noiseLevel > 0.2 ? 2.0 : 1.15) : 1.75;
    if (!frozen && this.state !== 'stun' && reachable && d < reach && g.world.sees(this.pos, p)) g.caught(this, prey);
    if (!frozen || this.state === 'stun') {
      if (this.animate(dt)) g.sfxAt(this.kind === 'statue' ? 'stone' : 'step', this.pos, this.kind === 'statue' ? 0.8 : 1, 17);
    }
    this.growl -= dt;
    if (this.growl < 0 && this.kind !== 'statue') { this.growl = 4 + Math.random() * 7; g.sfxAt('growl', this.pos, 0.6, 18); }
  }
  /** Guests only draw the monster; the host decides what it does. */
  follow(dt: number, state: number) {
    this.state = (['roam', 'search', 'chase', 'stun'] as const)[state] ?? 'roam';
    this.ape.lookYaw = this.state === 'stun' ? Math.sin(this.g.time * 9) * 0.5 : 0;
    this.ape.pose = this.state === 'chase' && flat(this.pos, this.g.pos) < 3 ? 'grab' : 'walk';
    if (this.kind === 'statue' && this.state !== 'stun' && Math.hypot(this.net.x - this.pos.x, this.net.z - this.pos.z) < 0.03) return;
    if (this.glide(dt)) this.g.sfxAt(this.kind === 'statue' ? 'stone' : 'step', this.pos, 0.9, 17);
    if ((this.growl -= dt) < 0 && this.kind !== 'statue') { this.growl = 4 + Math.random() * 7; this.g.sfxAt('growl', this.pos, 0.6, 18); }
  }
  get stateIndex() { return ['roam', 'search', 'chase', 'stun'].indexOf(this.state); }
  private wander(dt: number, speed: number, dark: boolean) {
    if (this.go(this.target, speed, dt, !dark) !== false) this.newRoam();
  }
  private look(dt: number, d: number, reachable: boolean) {
    const g = this.g, prey = this.prey, p = prey.pos;
    const bearing = Math.atan2(p.x - this.pos.x, p.z - this.pos.z) - this.yaw;
    const inFront = Math.cos(bearing) > 0.35 || d < 2.2;
    const range = (prey.crouching ? 6 : 11) + (prey.lightOn ? 4 : 0);
    const seen = reachable && !prey.hidden && inFront && d < range && g.world.sees(this.pos, p);
    if (seen) {
      if (this.state !== 'chase') { g.sfxAt('roar', this.pos, 1, 40); g.tell(prey, 'Red-Eye sees you. Run, then hide under a desk.'); }
      this.state = 'chase'; this.lost = 0; this.target.copy(p);
    } else if (this.state === 'chase') {
      this.lost += dt;
      if (this.lost > 2.6 || (prey.hidden && d > 2.5)) { this.state = 'search'; this.timer = 4; this.target.set(p.x + (Math.random() - 0.5) * 6, 0, p.z + (Math.random() - 0.5) * 6); if (g.world.isSolid(g.world.cx(this.target.x), g.world.cx(this.target.z))) this.target.set(this.pos.x, 0, this.pos.z); }
    }
  }
}

/** Your crew. They loot on their own, and run home when something is close. */
export class Mate extends Walker {
  carrying: Loot | null = null;
  down = 0;
  private state: 'idle' | 'seek' | 'home' | 'flee' = 'idle';
  private wait = 2 + Math.random() * 6;
  private want: Loot | null = null;
  private away = new THREE.Vector3();

  constructor(g: Game, look: Look, readonly name: string, readonly index: number) {
    super(g, look, 0.5);
    this.place(new THREE.Vector3((index % 2 ? 1 : -1) * (2 + Math.floor(index / 2) * 1.5), 0, -1.5 + Math.floor(index / 2) * 1.6));
  }
  follow(dt: number, shown: boolean, carry: boolean) {
    this.ape.root.visible = shown;
    this.ape.pose = carry ? 'carry' : 'walk';
    if (this.glide(dt)) this.g.sfxAt('step', this.pos, 0.35, 12);
  }
  knock() {
    if (this.down > 0) return;
    this.g.sfxAt('whoop', this.pos, 1, 40);
    this.drop();
    this.down = 8;
    this.ape.root.visible = false;
    this.place(new THREE.Vector3((Math.random() - 0.5) * 6, 0, 2));
  }
  private drop() {
    if (this.want) this.want.claimed = false;
    if (this.carrying) { this.carrying.release(this.pos); this.carrying = null; }
    this.want = null;
  }
  update(dt: number, threats: THREE.Vector3[]) {
    const g = this.g;
    if (this.down > 0) {
      this.down -= dt;
      if (this.down <= 0) { this.ape.root.visible = true; this.state = 'idle'; this.wait = 1.5; }
      return;
    }
    const hunted = g.mode === 'monster', safe = g.world.inHub(this.pos);
    const threat = threats.find(t => flat(t, this.pos) < (hunted ? 7.5 : 7) && g.world.sees(t, this.pos));
    if (threat && !safe && this.state !== 'flee') {
      this.state = 'flee'; this.wait = 3;
      g.sfxAt('whoop', this.pos, 0.9, 30);
      this.away.copy(this.escape(threat));
    }
    const run = hunted ? 4.2 : 3.9;
    this.ape.pose = this.carrying ? 'carry' : 'walk';
    if (this.state === 'flee') {
      this.wait -= dt;
      const r = this.go(this.away, run, dt);
      if (r !== false || this.wait <= 0) {
        if (threat && !safe) { this.away.copy(this.escape(threat)); this.wait = 1.5; }
        else this.state = this.carrying ? 'home' : 'idle';
      }
    } else if (this.state === 'idle') {
      this.halt(dt);
      this.ape.pose = safe && this.wait > 1 ? 'sit' : this.ape.pose;
      if ((this.wait -= dt) <= 0) {
        this.want = g.pickLootFor(this.pos);
        if (this.want) { this.want.claimed = true; this.state = 'seek'; } else this.wait = 3;
      }
    } else if (this.state === 'seek') {
      if (!this.want || this.want.gone) { this.want = null; this.state = 'idle'; this.wait = 0.5; }
      else if (this.go(this.want.pos, hunted ? 2.8 : 2.5, dt) !== false) {
        this.want.take(); this.carrying = this.want; this.want = null; this.state = 'home';
      }
    } else if (this.go(g.world.crusher, hunted ? 2.7 : 2.5, dt) !== false) {
      if (this.carrying) { g.bank(this.carrying.value, this.name); this.carrying = null; }
      this.state = 'idle'; this.wait = hunted ? 2 + Math.random() * 3 : 16 + Math.random() * 12;
    }
    if (this.animate(dt)) g.sfxAt('step', this.pos, 0.35, 12);
    this.carrying?.follow(this.ape.root, this.ape.look.scale);
  }
  private escape(t: THREE.Vector3) {
    const home = new THREE.Vector3((Math.random() - 0.5) * 4, 0, 0);
    const way = this.g.world.path(this.pos, home);
    if (way?.[0] && flat(way[0], t) >= flat(this.pos, t)) return home;
    let best = home, bd = -1;
    for (let i = 0; i < 12; i++) {
      const p = this.g.world.randomSpot(8, Math.random), w = this.g.world.path(this.pos, p);
      if (!w?.length || w.length > 14) continue;
      const s = flat(w[0], t) * 3 + flat(p, t);
      if (s > bd) { bd = s; best = p; }
    }
    return best;
  }
}
