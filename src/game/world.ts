import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const CELL = 3;
export const HEIGHT = 3.6;

export type Rng = () => number;
export function makeRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Box { minX: number; maxX: number; minZ: number; maxZ: number; top: number; bottom: number }
interface Room { x: number; z: number; w: number; h: number }
export interface Lamp { pos: THREE.Vector3; color: THREE.Color; flicker: number }

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;

/** Paint the wall, floor and ceiling textures once; every map reuses them. */
function paint(size: number, draw: (g: CanvasRenderingContext2D, rnd: Rng) => void, srgb = true) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d')!, makeRng(7));
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function grime(g: CanvasRenderingContext2D, r: Rng, n: number, rgb: string, alpha: number, max: number) {
  for (let i = 0; i < n; i++) {
    const x = r() * 512, y = r() * 512, s = 4 + r() * max;
    // Draw wrapped copies so the texture tiles without a seam.
    for (const ox of [-512, 0, 512]) for (const oy of [-512, 0, 512]) {
      if (x + ox + s < 0 || x + ox - s > 512 || y + oy + s < 0 || y + oy - s > 512) continue;
      const q = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, s);
      q.addColorStop(0, `rgba(${rgb},${alpha})`);
      q.addColorStop(1, `rgba(${rgb},0)`);
      g.fillStyle = q;
      g.fillRect(x + ox - s, y + oy - s, s * 2, s * 2);
    }
  }
}

let mats: ReturnType<typeof makeMaterials> | null = null;
function makeMaterials() {
  const wallMap = paint(512, (g, r) => { // yellowed wallpaper
    g.fillStyle = '#d3bd63'; g.fillRect(0, 0, 512, 512);
    for (let x = 0; x < 512; x += 64) {
      g.fillStyle = 'rgba(158,132,48,.28)'; g.fillRect(x, 0, 32, 512);
      g.strokeStyle = 'rgba(128,104,34,.42)'; g.lineWidth = 3;
      for (let y = -10; y < 512; y += 32) {
        g.beginPath(); g.moveTo(x + 6, y + 18); g.lineTo(x + 16, y + 6); g.lineTo(x + 26, y + 18); g.stroke();
        g.beginPath(); g.arc(x + 48, y + 14, 2.5, 0, 7); g.stroke();
      }
    }
    grime(g, r, 40, '110,84,24', 0.12, 90);
    for (let i = 0; i < 9; i++) { // old water marks from the ceiling
      const x = r() * 512, l = 40 + r() * 130, q = g.createLinearGradient(0, 0, 0, l);
      q.addColorStop(0, 'rgba(106,78,22,.32)'); q.addColorStop(1, 'rgba(106,78,22,0)');
      g.fillStyle = q; g.fillRect(x, 0, 6 + r() * 26, l);
    }
    const up = g.createLinearGradient(0, 486, 0, 400);
    up.addColorStop(0, 'rgba(70,50,10,.4)'); up.addColorStop(1, 'rgba(70,50,10,0)');
    g.fillStyle = up; g.fillRect(0, 400, 512, 86);
    g.fillStyle = '#e9dfb6'; g.fillRect(0, 484, 512, 28);
    g.fillStyle = 'rgba(80,60,20,.55)'; g.fillRect(0, 482, 512, 3);
    g.fillStyle = '#e9dfb6'; g.fillRect(0, 0, 512, 12);
    g.fillStyle = 'rgba(80,60,20,.4)'; g.fillRect(0, 12, 512, 3);
  });
  const floorMap = paint(512, (g, r) => { // damp carpet
    g.fillStyle = '#a8935a'; g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 26000; i++) {
      const v = r();
      g.fillStyle = v < 0.5 ? `rgba(86,68,30,${0.12 + r() * 0.25})` : `rgba(214,196,140,${0.1 + r() * 0.22})`;
      g.fillRect(r() * 512, r() * 512, 2, 3);
    }
    grime(g, r, 22, '82,62,24', 0.24, 80);
  });
  const ceilMap = paint(512, (g, r) => {
    g.fillStyle = '#ded6b4'; g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 5000; i++) { g.fillStyle = `rgba(120,108,72,${r() * 0.35})`; g.fillRect(r() * 512, r() * 512, 2, 2); }
    grime(g, r, 7, '128,96,40', 0.25, 60);
    g.strokeStyle = '#a89d75'; g.lineWidth = 6;
    for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * 128, 0); g.lineTo(i * 128, 512); g.moveTo(0, i * 128); g.lineTo(512, i * 128); g.stroke(); }
  });
  return {
    wall: new THREE.MeshStandardMaterial({ map: wallMap, roughness: 0.92 }),
    floor: new THREE.MeshStandardMaterial({ map: floorMap, bumpMap: floorMap, bumpScale: 1.2, roughness: 1, vertexColors: true }),
    ceil: new THREE.MeshStandardMaterial({ map: ceilMap, roughness: 1, emissive: 0xffffff, emissiveMap: ceilMap, emissiveIntensity: 0.22 }),
    prop: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0.15 }),
    glow: new THREE.MeshBasicMaterial({ vertexColors: true }),
  };
}

function tint(geo: THREE.BufferGeometry, color: THREE.ColorRepresentation, m: THREE.Matrix4) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  g.applyMatrix4(m);
  const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(a, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}
const at = (x: number, y: number, z: number, ry = 0, rx = 0, rz = 0) =>
  new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z);

export class World {
  readonly n: number;
  readonly c: number;
  readonly group = new THREE.Group();
  readonly lamps: Lamp[] = [];
  /** Desks a crouching ape fits under. */
  readonly desks: THREE.Vector3[] = [];
  /** Set while the player crouches, so they can slip under desks. */
  ducking = false;
  readonly rooms: Room[] = [];
  readonly crusher = new THREE.Vector3(0, 0, -4.4);
  readonly elevator = new THREE.Vector3(0, 0, 5.6);
  readonly drums: THREE.Mesh[] = [];
  readonly elevatorLight: THREE.Mesh;
  private solid: Uint8Array;
  private blocked: Uint8Array;
  private boxes = new Map<number, Box[]>();
  private queue: Int32Array;
  private prev: Int32Array;

  constructor(night: number, private rnd: Rng, private lobby = false) {
    this.n = Math.min(19 + Math.floor(night / 2) * 4, 31);
    const n = this.n;
    this.c = (n - 1) / 2;
    this.solid = new Uint8Array(n * n).fill(1);
    this.blocked = new Uint8Array(n * n);
    this.queue = new Int32Array(n * n);
    this.prev = new Int32Array(n * n);
    this.carve();
    this.elevatorLight = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.14, 0.1), new THREE.MeshBasicMaterial({ color: 0xff3018 }));
    this.build();
  }

  // ---- layout -------------------------------------------------------------
  private id(x: number, z: number) { return z * this.n + x; }
  isSolid(x: number, z: number) {
    return x < 0 || z < 0 || x >= this.n || z >= this.n || this.solid[this.id(x, z)] === 1;
  }
  cx(wx: number) { return Math.round(wx / CELL) + this.c; }
  center(x: number, z: number, out = new THREE.Vector3()) {
    return out.set((x - this.c) * CELL, 0, (z - this.c) * CELL);
  }
  inHub(p: { x: number; z: number }) { return Math.abs(p.x) < 7.5 && Math.abs(p.z) < 7.5; }
  private hubCell(x: number, z: number) { return Math.abs(x - this.c) <= 2 && Math.abs(z - this.c) <= 2; }

  private carve() {
    const { n, c, rnd } = this;
    const open = (x: number, z: number) => { this.solid[this.id(x, z)] = 0; };
    // A maze over the odd cells keeps every place reachable...
    const stack = [[1, 1]];
    open(1, 1);
    while (stack.length) {
      const [x, z] = stack[stack.length - 1];
      const opts = DIRS.filter(([dx, dz]) => {
        const a = x + dx * 2, b = z + dz * 2;
        return a > 0 && b > 0 && a < n - 1 && b < n - 1 && this.isSolid(a, b);
      });
      if (!opts.length) { stack.pop(); continue; }
      const [dx, dz] = opts[Math.floor(rnd() * opts.length)];
      open(x + dx, z + dz); open(x + dx * 2, z + dz * 2);
      stack.push([x + dx * 2, z + dz * 2]);
    }
    // ...then dead ends are opened into loops, so there is always a way to run.
    for (let z = 1; z < n; z += 2) for (let x = 1; x < n; x += 2) {
      const walls = DIRS.filter(([dx, dz]) => this.isSolid(x + dx, z + dz));
      if (walls.length < 3 || rnd() < 0.12) continue;
      const ok = walls.filter(([dx, dz]) => x + dx * 2 > 0 && z + dz * 2 > 0 && x + dx * 2 < n - 1 && z + dz * 2 < n - 1);
      if (ok.length) { const [dx, dz] = ok[Math.floor(rnd() * ok.length)]; open(x + dx, z + dz); }
    }
    for (let i = 0; i < n * 2 && this.rooms.length < n / 2.6; i++) {
      const w = rnd() < 0.5 ? 3 : 5, h = rnd() < 0.5 ? 3 : 5;
      const x = 1 + 2 * Math.floor(rnd() * ((n - w) / 2)), z = 1 + 2 * Math.floor(rnd() * ((n - h) / 2));
      if (x < c + 4 && x + w > c - 3 && z < c + 4 && z + h > c - 3) continue;
      if (this.rooms.some(o => x < o.x + o.w + 1 && x + w + 1 > o.x && z < o.z + o.h + 1 && z + h + 1 > o.z)) continue;
      this.rooms.push({ x, z, w, h });
      for (let b = z; b < z + h; b++) for (let a = x; a < x + w; a++) open(a, b);
    }
    // Knock out a share of the leftover walls: long sight lines, odd pillars, too much floor.
    for (let z = 1; z < n - 1; z++) for (let x = 1; x < n - 1; x++) if (this.isSolid(x, z) && rnd() < 0.26) open(x, z);
    for (let z = c - 2; z <= c + 2; z++) for (let x = c - 2; x <= c + 2; x++) open(x, z);
    // A ring corridor joins every side, so monsters that avoid the hub can still reach the whole map.
    for (let k = -4; k <= 4; k++) { open(c + k, c - 4); open(c + k, c + 4); open(c - 4, c + k); open(c + 4, c + k); }
    // East and west doors always exist; the crusher and elevator own the other two walls.
    for (let k = -3; k <= 3; k++) for (const e of [-3, 3]) { this.solid[this.id(c + k, c + e)] = 1; this.solid[this.id(c + e, c + k)] = 1; }
    if (!this.lobby) { open(c + 3, c); open(c - 3, c); }
  }

  /** Breadth-first route between two cells. Monsters pass avoidHub so the lit hub stays safe. */
  path(from: THREE.Vector3, to: { x: number; z: number }, avoidHub = false): THREE.Vector3[] | null {
    const { n, prev, queue } = this;
    const s = this.id(this.cx(from.x), this.cx(from.z)), e = this.id(this.cx(to.x), this.cx(to.z));
    if (s === e) return [];
    prev.fill(-1);
    prev[e] = e;
    let h = 0, t = 0;
    queue[t++] = e; // search backwards so prev[] already points along the route
    while (h < t) {
      const q = queue[h++];
      if (q === s) break;
      const x = q % n, z = (q / n) | 0;
      for (const [dx, dz] of DIRS) {
        const a = x + dx, b = z + dz, k = this.id(a, b);
        if (this.isSolid(a, b) || prev[k] >= 0) continue;
        if (k !== s && (this.blocked[k] || (avoidHub && this.hubCell(a, b)))) continue;
        prev[k] = q; queue[t++] = k;
      }
    }
    if (prev[s] < 0) return null;
    const out: THREE.Vector3[] = [];
    for (let k = s; k !== e;) { k = prev[k]; out.push(this.center(k % n, (k / n) | 0)); }
    return out;
  }

  randomSpot(minHub: number, rnd = this.rnd): THREE.Vector3 {
    let best = new THREE.Vector3(CELL * 4, 0, 0), bestD = 0;
    for (let i = 0; i < 400; i++) {
      const x = 1 + Math.floor(rnd() * (this.n - 2)), z = 1 + Math.floor(rnd() * (this.n - 2));
      if (this.isSolid(x, z) || this.blocked[this.id(x, z)] || this.hubCell(x, z)) continue;
      const p = this.center(x, z), d = Math.hypot(p.x, p.z);
      if (d >= minHub) return p;
      if (d > bestD) { bestD = d; best = p; }
    }
    return best;
  }

  /** Loot goes in rooms first, some of it on top of crates for climbers. */
  lootSpots(count: number): THREE.Vector3[] {
    const spots: THREE.Vector3[] = [], used = new Set<number>();
    for (let i = 0; i < 4000 && spots.length < count; i++) {
      let x: number, z: number;
      if (this.rooms.length && this.rnd() < 0.7) {
        const r = this.rooms[Math.floor(this.rnd() * this.rooms.length)];
        x = r.x + Math.floor(this.rnd() * r.w); z = r.z + Math.floor(this.rnd() * r.h);
      } else { x = 1 + Math.floor(this.rnd() * (this.n - 2)); z = 1 + Math.floor(this.rnd() * (this.n - 2)); }
      const k = this.id(x, z);
      if (this.isSolid(x, z) || this.hubCell(x, z) || used.has(k)) continue;
      used.add(k);
      const p = this.center(x, z);
      if (this.blocked[k]) p.y = this.boxes.get(k)![0].top;
      else { p.x += (this.rnd() - 0.5) * 1.4; p.z += (this.rnd() - 0.5) * 1.4; }
      spots.push(p);
    }
    return spots;
  }

  // ---- collision ----------------------------------------------------------
  /** Push a circle out of walls (and crates taller than its feet). Returns the contact normal or null. */
  pushCircle(p: THREE.Vector3, r: number, feet: number, crates = true): { x: number; z: number } | null {
    let hit: { x: number; z: number } | null = null;
    const gx = this.cx(p.x), gz = this.cx(p.z);
    const test = (a: number, b: number, c: number, d: number) => {
      const qx = Math.max(a, Math.min(p.x, b)), qz = Math.max(c, Math.min(p.z, d));
      let dx = p.x - qx, dz = p.z - qz;
      const l = Math.hypot(dx, dz);
      if (l >= r) return;
      if (l > 1e-5) { dx /= l; dz /= l; p.x = qx + dx * r; p.z = qz + dz * r; }
      else {
        const e = [p.x - a, b - p.x, p.z - c, d - p.z], m = e.indexOf(Math.min(...e));
        dx = m === 0 ? -1 : m === 1 ? 1 : 0; dz = m === 2 ? -1 : m === 3 ? 1 : 0;
        p.x += dx * (e[m] + r); p.z += dz * (e[m] + r);
      }
      hit = { x: dx, z: dz };
    };
    for (let z = gz - 1; z <= gz + 1; z++) for (let x = gx - 1; x <= gx + 1; x++) {
      const wx = (x - this.c) * CELL, wz = (z - this.c) * CELL;
      if (this.isSolid(x, z)) test(wx - 1.5, wx + 1.5, wz - 1.5, wz + 1.5);
      else if (crates) for (const b of this.boxes.get(this.id(x, z)) ?? []) if (b.top > feet + 0.3 && !(b.bottom > 0 && this.ducking)) test(b.minX, b.maxX, b.minZ, b.maxZ);
    }
    return hit;
  }

  groundAt(x: number, z: number, feet: number): number {
    let y = 0;
    const gx = this.cx(x), gz = this.cx(z);
    for (let b = gz - 1; b <= gz + 1; b++) for (let a = gx - 1; a <= gx + 1; a++) {
      if (a < 0 || b < 0 || a >= this.n || b >= this.n) continue;
      for (const k of this.boxes.get(this.id(a, b)) ?? [])
        if (k.top <= feet + 0.35 && x > k.minX - 0.15 && x < k.maxX + 0.15 && z > k.minZ - 0.15 && z < k.maxZ + 0.15) y = Math.max(y, k.top);
    }
    return y;
  }

  /** Full 3D sphere contact, used by VR hands and head. Moves p to the surface; true when it touched. */
  pushSphere(p: THREE.Vector3, r: number): boolean {
    let hit = false;
    if (p.y < r) { p.y = r; hit = true; }
    if (p.y > HEIGHT - r) { p.y = HEIGHT - r; hit = true; }
    const gx = this.cx(p.x), gz = this.cx(p.z);
    for (let z = gz - 1; z <= gz + 1; z++) for (let x = gx - 1; x <= gx + 1; x++) {
      if (x < 0 || z < 0 || x >= this.n || z >= this.n || this.isSolid(x, z)) continue;
      for (const b of this.boxes.get(this.id(x, z)) ?? []) {
        const qx = Math.max(b.minX, Math.min(p.x, b.maxX)), qy = Math.max(b.bottom, Math.min(p.y, b.top)), qz = Math.max(b.minZ, Math.min(p.z, b.maxZ));
        const dx = p.x - qx, dy = p.y - qy, dz = p.z - qz, l = Math.hypot(dx, dy, dz);
        if (l >= r) continue;
        hit = true;
        if (l > 1e-5) p.set(qx + dx / l * r, qy + dy / l * r, qz + dz / l * r);
        else {
          const e = [p.x - b.minX, b.maxX - p.x, p.z - b.minZ, b.maxZ - p.z, b.top - p.y], m = e.indexOf(Math.min(...e));
          if (m === 0) p.x = b.minX - r; else if (m === 1) p.x = b.maxX + r;
          else if (m === 2) p.z = b.minZ - r; else if (m === 3) p.z = b.maxZ + r; else p.y = b.top + r;
        }
      }
    }
    return this.pushCircle(p, r, 0, false) !== null || hit;
  }

  sees(a: THREE.Vector3, b: THREE.Vector3): boolean {
    const dx = b.x - a.x, dz = b.z - a.z, steps = Math.ceil(Math.hypot(dx, dz) / 0.3);
    for (let i = 1; i < steps; i++) if (this.isSolid(this.cx(a.x + dx * i / steps), this.cx(a.z + dz * i / steps))) return false;
    return true;
  }
  hiddenAt(p: THREE.Vector3) { return this.desks.some(b => Math.abs(b.x - p.x) < 1 && Math.abs(b.z - p.z) < 0.8); }

  // ---- meshes -------------------------------------------------------------
  addBox(x: number, z: number, hw: number, hd: number, top: number, bottom = 0) {
    const k = this.id(this.cx(x), this.cx(z));
    const list = this.boxes.get(k) ?? [];
    list.push({ minX: x - hw, maxX: x + hw, minZ: z - hd, maxZ: z + hd, top, bottom });
    this.boxes.set(k, list);
  }

  /** 0 is normal office light, 1 is full red alarm. */
  setAlarm(v: number) { mats!.glow.color.setRGB(1, 1 - v * 0.85, 1 - v * 0.92); }

  private connectedWithout(k: number) {
    const { n } = this, seen = new Uint8Array(n * n), st = [this.id(this.c, this.c)];
    seen[st[0]] = 1;
    let count = 0, total = 0;
    for (let i = 0; i < n * n; i++) if (!this.solid[i] && !this.blocked[i] && i !== k) total++;
    while (st.length) {
      const q = st.pop()!; count++;
      for (const [dx, dz] of DIRS) {
        const j = q + dx + dz * n;
        if (!seen[j] && !this.solid[j] && !this.blocked[j] && j !== k) { seen[j] = 1; st.push(j); }
      }
    }
    return count === total;
  }

  private build() {
    mats ??= makeMaterials();
    const m = mats, { n, c, rnd } = this;
    const wp: number[] = [], wn: number[] = [], wu: number[] = [];
    const fp: number[] = [], fn: number[] = [], fu: number[] = [], fc: number[] = [], cp: number[] = [], cn: number[] = [];
    const props: THREE.BufferGeometry[] = [], glows: THREE.BufferGeometry[] = [];
    const box = new THREE.BoxGeometry(1, 1, 1), cyl = new THREE.CylinderGeometry(1, 1, 1, 12);
    const put = (g: THREE.BufferGeometry, col: THREE.ColorRepresentation, sx: number, sy: number, sz: number, mat: THREE.Matrix4, glow = false) =>
      (glow ? glows : props).push(tint(g, col, mat.multiply(new THREE.Matrix4().makeScale(sx, sy, sz))));
    for (let z = 0; z < n; z++) for (let x = 0; x < n; x++) {
      if (this.isSolid(x, z)) continue;
      const wx = (x - c) * CELL, wz = (z - c) * CELL;
      // Floor: 4x4 quads, darkened next to walls to ground everything.
      const q = 4, s = CELL / q;
      const shade = (px: number, pz: number) => {
        let d = 9;
        for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) if (this.isSolid(x + dx, z + dz)) {
          const ex = Math.max(Math.abs(px - dx * CELL) - 1.5, 0), ez = Math.max(Math.abs(pz - dz * CELL) - 1.5, 0);
          d = Math.min(d, Math.hypot(ex, ez));
        }
        return 0.55 + 0.45 * Math.min(1, d / 0.9);
      };
      for (let j = 0; j < q; j++) for (let i = 0; i < q; i++) {
        const a = -1.5 + i * s, b = -1.5 + j * s;
        for (const [px, pz] of [[a, b], [a, b + s], [a + s, b], [a + s, b], [a, b + s], [a + s, b + s]]) {
          const v = shade(px, pz);
          fp.push(wx + px, 0, wz + pz); fn.push(0, 1, 0); fu.push((wx + px) / 3, (wz + pz) / 3); fc.push(v, v, v);
        }
      }
      for (const [px, pz] of [[-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5], [1.5, -1.5], [1.5, 1.5], [-1.5, 1.5]]) { cp.push(wx + px, HEIGHT, wz + pz); cn.push(0, -1, 0); }
      for (const [dx, dz] of DIRS) {
        if (!this.isSolid(x + dx, z + dz)) continue;
        const ox = wx + dx * 1.5, oz = wz + dz * 1.5, tx = dz * 1.5, tz = -dx * 1.5; // tangent
        const A = [ox + tx, 0, oz + tz], B = [ox - tx, 0, oz - tz], C = [ox - tx, HEIGHT, oz - tz], D = [ox + tx, HEIGHT, oz + tz];
        for (const [v, u, w] of [[A, 0, 0], [B, 1, 0], [C, 1, 1], [A, 0, 0], [C, 1, 1], [D, 0, 1]] as [number[], number, number][]) {
          wp.push(...v); wn.push(-dx, 0, -dz); wu.push(u, w);
        }
      }
      if (rnd() < 0.05 && !this.hubCell(x, z)) { // wall sockets, because of course
        const d = DIRS.find(([dx, dz]) => this.isSolid(x + dx, z + dz));
        if (d) put(box, 0xf1ead0, d[0] ? 0.02 : 0.14, 0.2, d[0] ? 0.14 : 0.02, at(wx + d[0] * 1.49, 0.45, wz + d[1] * 1.49));
      }
      const hub = this.hubCell(x, z);
      if (hub ? Math.abs(x - c) !== 1 && Math.abs(z - c) !== 1 : (x + z) % 2 === 0) {
        const dead = !hub && rnd() < 0.08;
        if (!dead) this.lamps.push({ pos: new THREE.Vector3(wx, HEIGHT - 0.5, wz), color: new THREE.Color(0xfff1c4), flicker: !hub && rnd() < 0.14 ? rnd() * 10 + 1 : 0 });
        put(box, 0xbdb48c, 1.56, 0.05, 0.84, at(wx, HEIGHT - 0.02, wz));
        if (dead) put(box, 0x8d8768, 1.44, 0.05, 0.72, at(wx, HEIGHT - 0.04, wz));
        else put(box, new THREE.Color(1.5, 1.42, 1.16), 1.44, 0.05, 0.72, at(wx, HEIGHT - 0.04, wz), true);
      }
    }

    // Leftover office furniture: boxes and cabinets to climb, desks to hide under.
    const spot = (x: number, z: number) => {
      const k = this.id(x, z);
      if (this.isSolid(x, z) || this.hubCell(x, z) || this.blocked[k] || !this.connectedWithout(k)) return null;
      this.blocked[k] = 1;
      return this.center(x, z);
    };
    const carton = (x: number, y: number, z: number, w: number, h: number, ry: number) => {
      put(box, 0xb98a52, w, h, w, at(x, y + h / 2, z, ry));
      put(box, 0xd9bd84, w * 1.004, h * 1.004, 0.09, at(x, y + h / 2, z, ry));
      put(box, 0x8f6737, w * 1.006, 0.02, w * 1.006, at(x, y + h * 0.98, z, ry));
    };
    const furnish = (x: number, z: number, kind: number) => {
      const p = spot(x, z);
      if (!p) return;
      if (kind < 0.4) {
        this.addBox(p.x, p.z, 1.05, 0.7, 0.98, 0.88);
        this.desks.push(p);
        put(box, 0x8a5f38, 2.1, 0.07, 1.4, at(p.x, 0.945, p.z));
        put(box, 0x5f4a35, 2.0, 0.6, 0.04, at(p.x, 0.62, p.z - 0.62));
        for (const sx of [-1, 1]) put(box, 0x6d533a, 0.06, 0.92, 1.3, at(p.x + sx * 1.0, 0.46, p.z));
        put(box, 0xd8d0b4, 0.5, 0.4, 0.42, at(p.x - 0.45, 1.19, p.z - 0.2, 0.2));
        put(box, 0x2a2f2c, 0.4, 0.29, 0.02, at(p.x - 0.408, 1.2, p.z + 0.012, 0.2));
        put(box, 0xf4efdc, 0.3, 0.02, 0.22, at(p.x + 0.45, 0.99, p.z + 0.2, -0.3));
      } else if (kind < 0.75) {
        const h = 0.7 + rnd() * 0.25;
        this.addBox(p.x, p.z, 0.75, 0.75, h);
        carton(p.x - 0.36, 0, p.z - 0.36, 0.72, h, 0.04); carton(p.x + 0.38, 0, p.z - 0.34, 0.7, h * 0.92, -0.05);
        carton(p.x - 0.34, 0, p.z + 0.38, 0.7, h * 0.96, 0.02); carton(p.x + 0.36, 0, p.z + 0.37, 0.72, h, -0.03);
      } else {
        this.addBox(p.x, p.z, 0.9, 0.38, 1.35);
        for (const o of [-0.6, 0, 0.6]) {
          put(box, 0x77806f, 0.58, 1.35, 0.74, at(p.x + o, 0.675, p.z));
          for (let i = 0; i < 4; i++) for (const f of [-1, 1]) {
            put(box, 0x8d9785, 0.52, 0.29, 0.02, at(p.x + o, 0.19 + i * 0.325, p.z + f * 0.375));
            put(box, 0xd8d8cc, 0.16, 0.03, 0.03, at(p.x + o, 0.24 + i * 0.325, p.z + f * 0.395));
          }
        }
      }
    };
    if (!this.lobby) {
      for (const r of this.rooms) for (let i = 0; i < r.w * r.h * 0.24; i++) furnish(r.x + Math.floor(rnd() * r.w), r.z + Math.floor(rnd() * r.h), rnd());
      for (let i = 0; i < n * 1.6; i++) furnish(1 + Math.floor(rnd() * (n - 2)), 1 + Math.floor(rnd() * (n - 2)), rnd() * 0.8);
    }

    this.buildHub(put, box, cyl);

    const mk = (p: number[], nn: number[], u: number[] | null, col: number[] | null, mat: THREE.Material) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(nn, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(u ?? p.flatMap((_, i) => i % 3 === 0 ? [p[i] / 3, p[i + 2] / 3] : []), 2));
      if (col) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      const mesh = new THREE.Mesh(g, mat);
      this.group.add(mesh);
      return mesh;
    };
    mk(wp, wn, wu, null, m.wall);
    mk(fp, fn, fu, fc, m.floor);
    mk(cp, cn, null, null, m.ceil);
    const pm = new THREE.Mesh(mergeGeometries(props), m.prop);
        this.group.add(pm, new THREE.Mesh(mergeGeometries(glows), m.glow));

  }

  private buildHub(
    put: (g: THREE.BufferGeometry, col: THREE.ColorRepresentation, sx: number, sy: number, sz: number, mat: THREE.Matrix4, glow?: boolean) => void,
    box: THREE.BufferGeometry, cyl: THREE.BufferGeometry,
  ) {
    // The gold crusher
    const { x, z } = this.crusher, k = z - 1.4;
    put(box, 0x8a5a1c, 3.4, 1.0, 2.0, at(x, 0.5, k));
    put(box, 0x2a2f30, 3.6, 0.16, 2.2, at(x, 1.05, k));
    for (const s of [-1, 1]) {
      put(box, 0x3b4344, 0.35, 2.5, 2.0, at(x + s * 1.65, 1.3, k));
      put(cyl, 0xb07a24, 0.42, 0.24, 0.42, at(x + s * 1.9, 1.75, k + 0.35, 0, 0, Math.PI / 2));
      put(cyl, 0x4a5352, 0.16, 1.6, 0.16, at(x + s * 1.65, 2.9, k - 0.5));
    }
    put(box, 0x3b4344, 3.6, 0.35, 2.0, at(x, 2.6, k));
    for (let i = 0; i < 12; i++) put(box, i % 2 ? 0x15181a : 0xe0a526, 0.3, 0.3, 0.03, at(x - 1.65 + i * 0.3, 0.8, k + 1.02));
    put(box, 0xffc24a, 2.8, 0.05, 0.1, at(x, 2.42, k + 0.96), true);
    put(box, 0xff7a1e, 2.7, 0.05, 1.3, at(x, 1.15, k), true);
    for (const s of [0, 1]) {
      const teeth: THREE.BufferGeometry[] = [tint(cyl, 0x80898a, at(0, 0, 0, 0, 0, Math.PI / 2).multiply(new THREE.Matrix4().makeScale(0.26, 2.9, 0.26)))];
      for (let i = 0; i < 27; i++) {
        const a = i * 1.9;
        teeth.push(tint(box, 0xa8b0ae, at(-1.3 + i * 0.1, Math.cos(a) * 0.29, Math.sin(a) * 0.29, 0, a).multiply(new THREE.Matrix4().makeScale(0.12, 0.14, 0.12))));
      }
      const d = new THREE.Mesh(mergeGeometries(teeth), mats!.prop);
      d.position.set(x, 1.55, k - 0.34 + s * 0.68);
      this.drums.push(d);
      this.group.add(d);
    }
    this.addBox(x, k, 1.85, 1.05, 2.8);

    // The elevator
    const e = this.elevator.z + 1.8;
    put(box, 0x59615f, 3.4, 3.0, 0.25, at(0, 1.5, e));
    for (const s of [-1, 1]) {
      put(box, 0x9aa39d, 1.2, 2.5, 0.1, at(s * 0.62, 1.25, e - 0.14));
      put(box, 0x30383a, 0.05, 2.3, 0.05, at(s * 0.08, 1.25, e - 0.2));
      put(box, 0xc78f22, 0.25, 2.9, 0.4, at(s * 1.5, 1.45, e - 0.1));
    }
    this.elevatorLight.position.set(0, 2.75, e - 0.2);
    this.group.add(this.elevatorLight);

    this.group.add(sign(this.lobby ? 'WILLA' : 'GOLD IN HERE', this.crusher.x, 3.1, k + 1.03, 0), sign('WAY OUT', 0, 3.2, e - 0.15, Math.PI));
    const notes = ['NO LOUD VOICES', 'IT CAN HEAR YOU', "DON'T LOOK AWAY", 'HIDE UNDER DESKS'];
    [[-7.44, -4, Math.PI / 2], [7.44, -4, -Math.PI / 2], [-7.44, 4, Math.PI / 2], [7.44, 4, -Math.PI / 2]]
      .forEach(([a, b, r], i) => this.group.add(sign(notes[i], a, 2.2, b, r)));
  }

  dispose() {
    this.group.traverse(o => {
      if (o instanceof THREE.Mesh) o.geometry.dispose();
      if (o instanceof THREE.InstancedMesh) o.dispose();
      if (o.userData.sign) { const q = (o as THREE.Mesh).material as THREE.MeshStandardMaterial; q.map?.dispose(); q.dispose(); }
    });
    this.group.removeFromParent();
  }
}

function sign(text: string, x: number, y: number, z: number, ry: number) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 112;
  const g = c.getContext('2d')!;
  g.fillStyle = '#f3ecd0'; g.fillRect(0, 0, 512, 112);
  g.strokeStyle = '#9c1f14'; g.lineWidth = 8; g.strokeRect(10, 10, 492, 92);
  g.fillStyle = '#9c1f14'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '400 58px Anton, Impact, sans-serif';
  g.fillText(text, 256, 60, 460);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.48), new THREE.MeshStandardMaterial({ map: t, roughness: 0.8 }));
  m.position.set(x, y, z);
  m.rotation.y = ry;
  m.userData.sign = true;
  return m;
}
