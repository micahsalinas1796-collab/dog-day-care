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

interface Box { minX: number; maxX: number; minZ: number; maxZ: number; top: number }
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
  const wallMap = paint(512, (g, r) => {
    g.fillStyle = '#8b8d80'; g.fillRect(0, 0, 512, 512);
    grime(g, r, 160, '52,58,48', 0.16, 70);
    grime(g, r, 100, '190,188,165', 0.1, 50);
    g.fillStyle = '#2f6a62'; g.fillRect(0, 318, 512, 194);
    g.fillStyle = '#d6a63c'; g.fillRect(0, 308, 512, 10);
    grime(g, r, 90, '25,34,28', 0.3, 45);
    for (let i = 0; i < 45; i++) { // chipped paint showing concrete
      g.fillStyle = `rgba(140,140,125,${0.4 + r() * 0.5})`;
      g.beginPath();
      const x = r() * 512, y = 300 + r() * 200;
      for (let k = 0; k < 7; k++) g.lineTo(x + (r() - 0.5) * 40, y + (r() - 0.5) * 26);
      g.fill();
    }
    for (let i = 0; i < 34; i++) { // water streaks
      const x = r() * 512, l = 80 + r() * 380, q = g.createLinearGradient(0, 0, 0, l);
      q.addColorStop(0, 'rgba(20,26,20,.5)'); q.addColorStop(1, 'rgba(20,26,20,0)');
      g.fillStyle = q; g.fillRect(x, 0, 2 + r() * 12, l);
    }
    g.strokeStyle = 'rgba(15,20,16,.75)'; g.lineWidth = 4;
    g.strokeRect(0, 0, 512, 512);
    for (const [x, y] of [[40, 40], [472, 40], [40, 270], [472, 270]]) {
      g.fillStyle = '#33372f'; g.beginPath(); g.arc(x, y, 8, 0, 7); g.fill();
    }
    const up = g.createLinearGradient(0, 512, 0, 380);
    up.addColorStop(0, 'rgba(6,10,8,.85)'); up.addColorStop(1, 'rgba(6,10,8,0)');
    g.fillStyle = up; g.fillRect(0, 380, 512, 132);
    const dn = g.createLinearGradient(0, 0, 0, 120);
    dn.addColorStop(0, 'rgba(6,10,8,.75)'); dn.addColorStop(1, 'rgba(6,10,8,0)');
    g.fillStyle = dn; g.fillRect(0, 0, 512, 120);
  });
  const floorMap = paint(512, (g, r) => {
    g.fillStyle = '#6c6f63'; g.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
      const v = 88 + r() * 30;
      g.fillStyle = `rgb(${v},${v + 4},${v - 8})`; g.fillRect(x * 128 + 2, y * 128 + 2, 124, 124);
    }
    grime(g, r, 200, '30,36,28', 0.22, 60);
    grime(g, r, 40, '62,92,44', 0.4, 45);
  });
  const floorRough = paint(512, (g, r) => {
    g.fillStyle = '#e2e2e2'; g.fillRect(0, 0, 512, 512);
    grime(g, r, 26, '30,30,30', 0.85, 90);
  }, false);
  return {
    wall: new THREE.MeshStandardMaterial({ map: wallMap, bumpMap: wallMap, bumpScale: 1.5, roughness: 0.85 }),
    floor: new THREE.MeshStandardMaterial({ map: floorMap, roughnessMap: floorRough, roughness: 1, vertexColors: true }),
    ceil: new THREE.MeshStandardMaterial({ map: floorMap, color: 0x59605a, roughness: 1 }),
    prop: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0.15 }),
    leaf: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7, side: THREE.DoubleSide }),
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
  readonly bushes: THREE.Vector3[] = [];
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

  constructor(night: number, private rnd: Rng) {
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
    for (let z = c - 2; z <= c + 2; z++) for (let x = c - 2; x <= c + 2; x++) open(x, z);
    // A ring corridor joins every side, so monsters that avoid the hub can still reach the whole map.
    for (let k = -4; k <= 4; k++) { open(c + k, c - 4); open(c + k, c + 4); open(c - 4, c + k); open(c + 4, c + k); }
    // East and west doors always exist; the crusher and elevator own the other two walls.
    open(c + 3, c); open(c - 3, c);
    for (let k = -2; k <= 2; k++) { this.solid[this.id(c + k, c + 3)] = 1; this.solid[this.id(c + k, c - 3)] = 1; }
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
      else if (crates) for (const b of this.boxes.get(this.id(x, z)) ?? []) if (b.top > feet + 0.3) test(b.minX, b.maxX, b.minZ, b.maxZ);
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
        const qx = Math.max(b.minX, Math.min(p.x, b.maxX)), qy = Math.min(p.y, b.top), qz = Math.max(b.minZ, Math.min(p.z, b.maxZ));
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
  hiddenAt(p: THREE.Vector3) { return this.bushes.some(b => Math.hypot(b.x - p.x, b.z - p.z) < 1.25); }

  // ---- meshes -------------------------------------------------------------
  private addBox(x: number, z: number, hw: number, hd: number, top: number) {
    const k = this.id(this.cx(x), this.cx(z));
    const list = this.boxes.get(k) ?? [];
    list.push({ minX: x - hw, maxX: x + hw, minZ: z - hd, maxZ: z + hd, top });
    this.boxes.set(k, list);
  }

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
    const leaves: { m: THREE.Matrix4; c: THREE.Color }[] = [];
    const box = new THREE.BoxGeometry(1, 1, 1), cyl = new THREE.CylinderGeometry(1, 1, 1, 12);
    const put = (g: THREE.BufferGeometry, col: THREE.ColorRepresentation, sx: number, sy: number, sz: number, mat: THREE.Matrix4, glow = false) =>
      (glow ? glows : props).push(tint(g, col, mat.multiply(new THREE.Matrix4().makeScale(sx, sy, sz))));
    const leafAt = (x: number, y: number, z: number, s: number, rx: number, ry: number, warm = 0) => {
      const col = new THREE.Color().setHSL(0.27 + rnd() * 0.08 - warm, 0.5, 0.14 + rnd() * 0.16);
      leaves.push({ m: at(x, y, z, ry, rx).multiply(new THREE.Matrix4().makeScale(s, s, s)), c: col });
    };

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
        return 0.35 + 0.65 * Math.min(1, d / 1.1);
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
        if (rnd() < 0.2) { // vines pouring down the wall
          const vx = ox + tx * (rnd() - 0.5) * 1.4 - dx * 0.07, vz = oz + tz * (rnd() - 0.5) * 1.4 - dz * 0.07, len = 1 + rnd() * 2.2;
          put(cyl, 0x2c3a1c, 0.018, len, 0.018, at(vx, HEIGHT - len / 2, vz));
          for (let y = 0; y < len; y += 0.17) leafAt(vx + (rnd() - 0.5) * 0.3, HEIGHT - y, vz + (rnd() - 0.5) * 0.3, 0.16 + rnd() * 0.14, 0.8 + rnd(), rnd() * 6.3);
        }
      }
      // Ceiling pipes follow the straight corridors.
      const ew = !this.isSolid(x + 1, z) || !this.isSolid(x - 1, z), ns = !this.isSolid(x, z + 1) || !this.isSolid(x, z - 1);
      if (ew !== ns) for (const [o, r, col] of [[-1.15, 0.11, 0x7a4a2c], [-0.88, 0.06, 0x55605c]])
        put(cyl, col, r, CELL, r, ew ? at(wx, HEIGHT - 0.2, wz + o, 0, 0, Math.PI / 2) : at(wx + o, HEIGHT - 0.2, wz, 0, Math.PI / 2));
      const hub = this.hubCell(x, z);
      if (!hub && (x + z * 3) % 5 === 0 && rnd() < 0.8) {
        const color = new THREE.Color(rnd() < 0.7 ? 0xffb04a : 0x5fe0c4);
        this.lamps.push({ pos: new THREE.Vector3(wx, HEIGHT - 0.35, wz), color, flicker: rnd() < 0.35 ? rnd() * 10 + 1 : 0 });
        put(box, 0x24282a, 0.9, 0.1, 0.3, at(wx, HEIGHT - 0.06, wz));
        put(box, color, 0.75, 0.05, 0.16, at(wx, HEIGHT - 0.13, wz), true);
      }
    }

    // Crates, barrels and hiding bushes.
    const bush = (x: number, z: number) => {
      this.bushes.push(new THREE.Vector3(x, 0, z));
      for (let i = 0; i < 62; i++) {
        const a = rnd() * 6.3, d = 0.25 + rnd() * 0.8;
        leafAt(x + Math.cos(a) * d, 0.1 + rnd() * 1.05, z + Math.sin(a) * d, 0.4 + rnd() * 0.4, -0.5 - rnd() * 0.8, -a + Math.PI / 2, 0.02);
      }
    };
    for (const r of this.rooms) {
      for (let i = 0; i < r.w * r.h * 0.28; i++) {
        const x = r.x + Math.floor(rnd() * r.w), z = r.z + Math.floor(rnd() * r.h), k = this.id(x, z);
        if (this.blocked[k] || !this.connectedWithout(k)) continue;
        this.blocked[k] = 1;
        const p = this.center(x, z), h = 0.9 + rnd() * 0.9, w = 0.75 + rnd() * 0.25;
        this.addBox(p.x, p.z, w, w, h);
        put(box, 0x6b4a2a, w * 2, h, w * 2, at(p.x, h / 2, p.z));
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) put(box, 0x3a2a1a, 0.12, h + 0.03, 0.12, at(p.x + sx * (w - 0.03), h / 2, p.z + sz * (w - 0.03)));
        for (const y of [0.08, h - 0.05]) { put(box, 0x4c351f, w * 2 + 0.06, 0.13, w * 2 + 0.06, at(p.x, y, p.z)); }
      }
      const bx = this.center(r.x + (rnd() < 0.5 ? 0 : r.w - 1), r.z + (rnd() < 0.5 ? 0 : r.h - 1));
      if (!this.blocked[this.id(this.cx(bx.x), this.cx(bx.z))]) bush(bx.x, bx.z);
    }
    for (let i = 0; i < n * 0.6; i++) {
      const p = this.randomSpot(10);
      if (!this.bushes.some(b => b.distanceTo(p) < 6)) bush(p.x + (rnd() - 0.5), p.z + (rnd() - 0.5));
    }

    this.buildHub(put, leafAt, box, cyl);

    const mk = (p: number[], nn: number[], u: number[] | null, col: number[] | null, mat: THREE.Material) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(nn, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(u ?? p.flatMap((_, i) => i % 3 === 0 ? [p[i] / 3, p[i + 2] / 3] : []), 2));
      if (col) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      const mesh = new THREE.Mesh(g, mat);
      mesh.receiveShadow = true;
      this.group.add(mesh);
      return mesh;
    };
    mk(wp, wn, wu, null, m.wall).castShadow = true;
    mk(fp, fn, fu, fc, m.floor);
    mk(cp, cn, null, null, m.ceil);
    const pm = new THREE.Mesh(mergeGeometries(props), m.prop);
    pm.castShadow = pm.receiveShadow = true;
    this.group.add(pm, new THREE.Mesh(mergeGeometries(glows), m.glow));

    const lg = new THREE.BufferGeometry(); // one folded leaf
    lg.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, -0.28, 0.45, 0.08, 0, 0.5, -0.03, 0.28, 0.45, 0.08, 0, 1.05, 0.2], 3));
    lg.setIndex([0, 2, 1, 0, 3, 2, 1, 2, 4, 2, 3, 4]);
    lg.computeVertexNormals();
    const lm = new THREE.InstancedMesh(lg, m.leaf, leaves.length);
    leaves.forEach((l, i) => { lm.setMatrixAt(i, l.m); lm.setColorAt(i, l.c); });
    lm.castShadow = true;
    lm.frustumCulled = false;
    this.group.add(lm);
  }

  private buildHub(
    put: (g: THREE.BufferGeometry, col: THREE.ColorRepresentation, sx: number, sy: number, sz: number, mat: THREE.Matrix4, glow?: boolean) => void,
    leafAt: (x: number, y: number, z: number, s: number, rx: number, ry: number, warm?: number) => void,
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
      d.castShadow = true;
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

    for (const [a, b] of [[-5.5, -5.5], [5.5, -5.5], [-5.5, 5.5], [5.5, 5.5]])
      for (let i = 0; i < 26; i++) leafAt(a + (rnd01(i, a) - 0.5) * 1.3, rnd01(i, b) * 0.4, b + (rnd01(i, a + b) - 0.5) * 1.3, 0.4 + rnd01(i, 3) * 0.6, -0.4 - rnd01(i, 4) * 0.8, i);
    for (const [a, b] of [[-4.5, 0], [4.5, 0], [0, -2.2], [0, 3.2]]) {
      this.lamps.push({ pos: new THREE.Vector3(a, HEIGHT - 0.35, b), color: new THREE.Color(0xffc987), flicker: 0 });
      put(box, 0x24282a, 1.5, 0.1, 0.4, at(a, HEIGHT - 0.06, b));
      put(box, 0xffdca8, 1.3, 0.05, 0.24, at(a, HEIGHT - 0.13, b), true);
    }
    this.group.add(sign('GOLD IN HERE', this.crusher.x, 3.1, k + 1.03, 0), sign('WAY OUT', 0, 3.2, e - 0.15, Math.PI));
    const notes = ['NO LOUD VOICES', 'IT CAN HEAR YOU', "DON'T LOOK AWAY", 'HIDE IN THE LEAVES'];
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

const rnd01 = (a: number, b: number) => { const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return s - Math.floor(s); };

function sign(text: string, x: number, y: number, z: number, ry: number) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 112;
  const g = c.getContext('2d')!;
  g.fillStyle = '#d9a02b'; g.fillRect(0, 0, 512, 112);
  g.strokeStyle = '#191a14'; g.lineWidth = 8; g.strokeRect(10, 10, 492, 92);
  g.fillStyle = '#191a14'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '400 54px "Saira Stencil One", Impact, sans-serif';
  g.fillText(text, 256, 60, 460);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.48), new THREE.MeshStandardMaterial({ map: t, roughness: 0.8 }));
  m.position.set(x, y, z);
  m.rotation.y = ry;
  m.userData.sign = true;
  return m;
}
