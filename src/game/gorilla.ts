import * as THREE from 'three';

/**
 * Gorillas are sculpted, not modelled: each body part is a handful of blended blobs turned into
 * one smooth skin with surface nets, then posed every frame with two-bone IK.
 */
type V3 = [number, number, number];
/** Paint channel: 0 fur, 1 skin, 2 silver, 3 black. */
type Blob = { a: V3; b?: V3; r: V3 | number; r2?: number; paint?: 0 | 1 | 2 | 3 };

function blobDist(s: Blob, x: number, y: number, z: number) {
  if (s.b) {
    const [ax, ay, az] = s.a, dx = s.b[0] - ax, dy = s.b[1] - ay, dz = s.b[2] - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy + (z - az) * dz) / (dx * dx + dy * dy + dz * dz)));
    const r = s.r as number;
    return Math.hypot(x - ax - dx * t, y - ay - dy * t, z - az - dz * t) - (r + ((s.r2 ?? r) - r) * t);
  }
  const [rx, ry, rz] = s.r as V3, px = x - s.a[0], py = y - s.a[1], pz = z - s.a[2];
  const k0 = Math.hypot(px / rx, py / ry, pz / rz), k1 = Math.hypot(px / rx / rx, py / ry / ry, pz / rz / rz);
  return k1 < 1e-6 ? -Math.min(rx, ry, rz) : k0 * (k0 - 1) / k1;
}

function sculpt(blobs: Blob[], step: number, k = 0.05): THREE.BufferGeometry {
  const f = (x: number, y: number, z: number) => {
    let d = 1e3;
    for (const b of blobs) {
      const e = blobDist(b, x, y, z), h = Math.max(k - Math.abs(d - e), 0) / k;
      d = Math.min(d, e) - h * h * k * 0.25;
    }
    return d;
  };
  const lo = [1e3, 1e3, 1e3], hi = [-1e3, -1e3, -1e3];
  for (const b of blobs) for (const p of b.b ? [b.a, b.b] : [b.a]) for (let i = 0; i < 3; i++) {
    const r = typeof b.r === 'number' ? Math.max(b.r, b.r2 ?? 0) : b.r[i];
    lo[i] = Math.min(lo[i], p[i] - r - step * 2); hi[i] = Math.max(hi[i], p[i] + r + step * 2);
  }
  const n = lo.map((l, i) => Math.ceil((hi[i] - l) / step) + 1), id = (x: number, y: number, z: number) => x + n[0] * (y + n[1] * z);
  const v = new Float32Array(n[0] * n[1] * n[2]);
  for (let z = 0; z < n[2]; z++) for (let y = 0; y < n[1]; y++) for (let x = 0; x < n[0]; x++) v[id(x, y, z)] = f(lo[0] + x * step, lo[1] + y * step, lo[2] + z * step);
  const vert = new Int32Array(v.length).fill(-1), pos: number[] = [], nor: number[] = [], paint: number[] = [], idx: number[] = [];
  for (let z = 0; z < n[2] - 1; z++) for (let y = 0; y < n[1] - 1; y++) for (let x = 0; x < n[0] - 1; x++) {
    let cx = 0, cy = 0, cz = 0, c = 0;
    const edge = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) => {
      const a = v[id(x + x0, y + y0, z + z0)], b = v[id(x + x1, y + y1, z + z1)];
      if (a < 0 === b < 0) return;
      const t = a / (a - b);
      cx += x0 + (x1 - x0) * t; cy += y0 + (y1 - y0) * t; cz += z0 + (z1 - z0) * t; c++;
    };
    for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) { edge(0, a, b, 1, a, b); edge(a, 0, b, a, 1, b); edge(a, b, 0, a, b, 1); }
    if (!c) continue;
    const px = lo[0] + (x + cx / c) * step, py = lo[1] + (y + cy / c) * step, pz = lo[2] + (z + cz / c) * step, e = 0.006;
    vert[id(x, y, z)] = pos.length / 3;
    pos.push(px, py, pz);
    const g = new THREE.Vector3(f(px + e, py, pz) - f(px - e, py, pz), f(px, py + e, pz) - f(px, py - e, pz), f(px, py, pz + e) - f(px, py, pz - e)).normalize();
    nor.push(g.x, g.y, g.z);
    const w = [0, 0, 0, 0];
    for (const b of blobs) w[b.paint ?? 0] += Math.exp(-Math.max(-0.02, blobDist(b, px, py, pz)) * 110);
    const sum = w[0] + w[1] + w[2] + w[3];
    paint.push(w[1] / sum, w[2] / sum, w[3] / sum);
  }
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) =>
    flip ? idx.push(a, c, b, a, d, c) : idx.push(a, b, c, a, c, d);
  for (let z = 1; z < n[2] - 1; z++) for (let y = 1; y < n[1] - 1; y++) for (let x = 1; x < n[0] - 1; x++) {
    const s = v[id(x, y, z)] < 0;
    if (s !== v[id(x + 1, y, z)] < 0) quad(vert[id(x, y - 1, z - 1)], vert[id(x, y, z - 1)], vert[id(x, y, z)], vert[id(x, y - 1, z)], !s);
    if (s !== v[id(x, y + 1, z)] < 0) quad(vert[id(x - 1, y, z - 1)], vert[id(x - 1, y, z)], vert[id(x, y, z)], vert[id(x, y, z - 1)], !s);
    if (s !== v[id(x, y, z + 1)] < 0) quad(vert[id(x - 1, y - 1, z)], vert[id(x, y - 1, z)], vert[id(x, y, z)], vert[id(x - 1, y, z)], !s);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('paint', new THREE.Float32BufferAttribute(paint, 3));
  g.setIndex(idx);
  return g;
}

const both = (f: (s: number) => Blob[]) => [...f(-1), ...f(1)];
const UPPER = 0.52, FORE = 0.5, THIGH = 0.37, SHIN = 0.36;

let parts: ReturnType<typeof sculptAll> | null = null;
const getParts = () => (parts ??= sculptAll());
function sculptAll() {
  const face = (maw: boolean): Blob[] => [
    { a: [0, 0.16, 0.06], r: [0.17, 0.17, 0.2] },
    { a: [0, 0.27, -0.03], r: [0.095, 0.13, 0.17] },
    { a: [0, 0.235, 0.12], r: [0.13, 0.07, 0.1] },
    { a: [0, 0.0, -0.06], r: [0.21, 0.2, 0.18] },
    ...both(s => [
      { a: [s * 0.15, 0.05, 0.1], r: [0.07, 0.13, 0.1] },
      { a: [s * 0.185, 0.17, 0.06], r: [0.028, 0.048, 0.034], paint: 1 },
      { a: [s * 0.036, 0.075, 0.355], r: [0.042, 0.032, 0.034], paint: 1 },
      { a: [s * 0.032, 0.07, 0.39], r: [0.016, 0.013, 0.012], paint: 3 },
    ]),
    { a: [-0.09, 0.2, 0.225], b: [0.09, 0.2, 0.225], r: 0.036, paint: 1 },
    { a: [0, 0.12, 0.2], r: [0.125, 0.12, 0.1], paint: 1 },
    { a: [0, 0.03, 0.27], r: [0.12, 0.07, 0.1], paint: 1 },
    maw
      ? { a: [0, -0.16, 0.2], r: [0.11, 0.045, 0.13], paint: 1 }
      : { a: [0, -0.045, 0.23], r: [0.112, 0.06, 0.115], paint: 1 },
    maw
      ? { a: [0, -0.06, 0.2], r: [0.1, 0.09, 0.1], paint: 3 }
      : { a: [-0.07, -0.012, 0.348], b: [0.07, -0.012, 0.348], r: 0.008, paint: 3 },
  ];
  return {
    torso: sculpt([
      { a: [0, 0, 0], r: [0.26, 0.24, 0.27] },
      { a: [0, 0.1, 0.24], r: [0.34, 0.32, 0.36] },
      { a: [0, 0.34, 0.46], r: [0.41, 0.35, 0.34] },
      { a: [0, 0.56, 0.5], r: [0.25, 0.17, 0.22] },
      { a: [0, 0.34, 0.12], r: [0.28, 0.19, 0.3], paint: 2 },
      ...both(s => [
        { a: [s * 0.38, 0.44, 0.54], r: [0.2, 0.2, 0.2] },
        { a: [s * 0.15, 0.2, 0.72], r: [0.17, 0.15, 0.1], paint: 1 },
      ]),
    ], 0.042, 0.12),
    head: sculpt(face(false), 0.015, 0.06),
    screamHead: sculpt(face(true), 0.015, 0.05),
    upper: sculpt([
      { a: [0, 0, 0], b: [0, -UPPER, 0], r: 0.13, r2: 0.105 },
      { a: [0, -0.18, 0.04], r: [0.13, 0.17, 0.12] },
    ], 0.034),
    fore: sculpt([
      { a: [0, 0, 0], b: [0, -FORE, 0], r: 0.11, r2: 0.08 },
      { a: [0, -0.17, -0.02], r: [0.135, 0.2, 0.13] },
    ], 0.032),
    hand: sculpt([
      { a: [0, 0, 0], r: [0.08, 0.06, 0.07] },
      { a: [0, -0.09, 0], r: [0.1, 0.09, 0.055], paint: 1 },
      ...[-0.075, -0.025, 0.025, 0.075].flatMap((x): Blob[] => [
        { a: [x, -0.14, 0.01], b: [x * 1.1, -0.215, 0.035], r: 0.028, r2: 0.025, paint: 1 },
        { a: [x * 1.1, -0.215, 0.035], b: [x * 1.05, -0.225, 0.1], r: 0.025, r2: 0.021, paint: 1 },
      ]),
      { a: [0.08, -0.06, 0.03], b: [0.105, -0.13, 0.09], r: 0.028, r2: 0.022, paint: 1 },
    ], 0.014, 0.022),
    thigh: sculpt([{ a: [0, 0, 0], b: [0, -THIGH, 0], r: 0.165, r2: 0.11 }], 0.036),
    shin: sculpt([{ a: [0, 0, 0], b: [0, -SHIN, 0], r: 0.115, r2: 0.07 }], 0.03),
    foot: sculpt([
      { a: [0, 0, 0], r: [0.075, 0.07, 0.08] },
      { a: [0, -0.03, 0.09], r: [0.085, 0.042, 0.15], paint: 1 },
      ...[-0.05, 0, 0.05].map((x): Blob => ({ a: [x, -0.035, 0.18], b: [x, -0.04, 0.25], r: 0.026, paint: 1 })),
    ], 0.02, 0.03),
    banana: sculpt([
      { a: [-0.17, 0.09, 0], b: [-0.1, 0.015, 0], r: 0.022, r2: 0.045 },
      { a: [-0.1, 0.015, 0], b: [0, -0.015, 0], r: 0.045, r2: 0.052 },
      { a: [0, -0.015, 0], b: [0.1, 0.015, 0], r: 0.052, r2: 0.045 },
      { a: [0.1, 0.015, 0], b: [0.18, 0.1, 0], r: 0.045, r2: 0.014 },
    ], 0.014, 0.03),
  };
}

export const lootGeometry = {
  banana: () => getParts().banana,
  idol: () => getParts().head,
};

export interface Look { fur: number; skin: number; silver: number; eyes: number | null; scream?: boolean; stone?: boolean; scale: number }
export const LOOKS = {
  player: { fur: 0x2b2a30, skin: 0x2c2524, silver: 0x7d868c, eyes: 0x9a6a2c, scale: 1 },
  tank: { fur: 0x33241c, skin: 0x33251f, silver: 0x8d6840, eyes: 0x9a6a2c, scale: 1.08 },
  kibo: { fur: 0x23303a, skin: 0x2b2b31, silver: 0x638b98, eyes: 0x9a6a2c, scale: 0.9 },
  moss: { fur: 0x2f3324, skin: 0x302a22, silver: 0x868b60, eyes: 0x9a6a2c, scale: 0.96 },
  echo: { fur: 0x77726a, skin: 0x6b433f, silver: 0x8f8a80, eyes: null, scream: true, scale: 1.35 },
  redeye: { fur: 0x100d10, skin: 0x2a1413, silver: 0x4d1712, eyes: 0xff1a08, scream: true, scale: 1.42 },
  statue: { fur: 0x3c423c, skin: 0x4d534b, silver: 0x3d6130, eyes: 0x9dffb0, stone: true, scale: 1.5 },
} satisfies Record<string, Look>;

/** Fur shading: streaky strand noise plus a faint rim so dark apes still read against dark halls. */
function skinMaterial(stone = false) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: stone ? 0.95 : 0.82 });
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 paint;varying vec3 vObj;varying float vFur;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj=position;vFur=1.-paint.x-paint.z;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vObj;varying float vFur;
      float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
      float vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
        mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      float strand=vn(vObj*${stone ? 'vec3(24.)' : 'vec3(95.,17.,95.)'});float clump=vn(vObj*vec3(26.,8.,26.)+7.);
      diffuseColor.rgb*=mix(.85+.3*clump,.35+.95*strand*(.5+clump),clamp(vFur,0.,1.));`)
      .replace('#include <opaque_fragment>', `float rim=pow(1.-saturate(dot(normal,normalize(vViewPosition))),3.);
      outgoingLight+=diffuseColor.rgb*rim*.55;
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => stone ? 'stone' : 'fur';
  return m;
}
let furMat: THREE.Material, stoneMat: THREE.Material;
const teethMat = new THREE.MeshStandardMaterial({ color: 0xa39877, roughness: 0.5 });
const toothGeo = new THREE.ConeGeometry(0.013, 0.05, 6);
const eyeGeo = new THREE.SphereGeometry(0.024, 12, 10);

function painted(g: THREE.BufferGeometry, look: Look) {
  const p = g.attributes.paint, out = new Float32Array(p.count * 3);
  const fur = new THREE.Color(look.fur), skin = new THREE.Color(look.skin), silver = new THREE.Color(look.silver), black = new THREE.Color(0x080606), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const a = p.getX(i), b = p.getY(i), d = p.getZ(i), e = 1 - a - b - d;
    c.setRGB(fur.r * e + skin.r * a + silver.r * b + black.r * d, fur.g * e + skin.g * a + silver.g * b + black.g * d, fur.b * e + skin.b * a + silver.b * b + black.b * d, THREE.LinearSRGBColorSpace);
    c.toArray(out, i * 3);
  }
  const q = new THREE.BufferGeometry();
  q.setAttribute('position', g.attributes.position);
  q.setAttribute('normal', g.attributes.normal);
  q.setAttribute('paint', p);
  q.setIndex(g.index);
  q.setAttribute('color', new THREE.BufferAttribute(out, 3));
  return q;
}
const cache = new Map<string, THREE.BufferGeometry>();
type PartName = Exclude<keyof ReturnType<typeof sculptAll>, 'banana'>;
function part(name: PartName, look: Look) {
  furMat ??= skinMaterial(); stoneMat ??= skinMaterial(true);
  const key = `${name}:${look.fur}`;
  if (!cache.has(key)) cache.set(key, painted(getParts()[name], look));
  const m = new THREE.Mesh(cache.get(key), look.stone ? stoneMat : furMat);
  m.castShadow = true;
  return m;
}

const DOWN = new THREE.Vector3(0, -1, 0), tmp = new THREE.Vector3(), dir = new THREE.Vector3(), knee = new THREE.Vector3(), side = new THREE.Vector3();

export class Limb {
  constructor(readonly upper: THREE.Mesh, readonly lower: THREE.Mesh, readonly end: THREE.Mesh, private l1: number, private l2: number) {}
  addTo(g: THREE.Object3D) { g.add(this.upper, this.lower, this.end); }
  solve(root: THREE.Vector3, target: THREE.Vector3, pole: THREE.Vector3) {
    dir.subVectors(target, root);
    const d = Math.min(Math.max(dir.length(), 0.15), this.l1 + this.l2 - 0.002);
    dir.normalize();
    const a = (this.l1 * this.l1 - this.l2 * this.l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, this.l1 * this.l1 - a * a));
    side.copy(pole).addScaledVector(dir, -pole.dot(dir)).normalize();
    knee.copy(root).addScaledVector(dir, a).addScaledVector(side, h);
    this.end.position.copy(root).addScaledVector(dir, d);
    this.upper.position.copy(root);
    this.upper.quaternion.setFromUnitVectors(DOWN, tmp.subVectors(knee, root).normalize());
    this.lower.position.copy(knee);
    this.lower.quaternion.setFromUnitVectors(DOWN, tmp.subVectors(this.end.position, knee).normalize());
  }
}

export function makeArm(look: Look, s: number) {
  const hand = part('hand', look);
  if (s > 0) hand.scale.x = -1;
  return new Limb(part('upper', look), part('fore', look), hand, UPPER, FORE);
}

export type Pose = 'walk' | 'beat' | 'grab' | 'carry' | 'sit';

export class Gorilla {
  readonly root = new THREE.Group();
  readonly head = new THREE.Group();
  pose: Pose = 'walk';
  lookYaw = 0;
  private body = new THREE.Group();
  private arms: Limb[];
  private legs: Limb[];
  private phase = Math.random();
  private time = Math.random() * 10;
  private blend = 0;
  private shown: Pose = 'walk';
  private steps = 0;
  private v = new THREE.Vector3();
  private t = new THREE.Vector3();
  private p = new THREE.Vector3();

  constructor(readonly look: Look) {
    this.body.add(part('torso', look));
    this.head.position.set(0, 0.62, 0.72);
    this.head.add(part(look.scream ? 'screamHead' : 'head', look));
    if (look.eyes !== null) for (const s of [-1, 1]) {
      const glow = look.scream || look.stone;
      const eye = new THREE.Mesh(eyeGeo, glow
        ? new THREE.MeshBasicMaterial({ color: new THREE.Color(look.eyes).multiplyScalar(look.scream ? 3 : 1.4) })
        : new THREE.MeshStandardMaterial({ color: look.eyes, roughness: 0.15, emissive: look.eyes, emissiveIntensity: 0.25 }));
      eye.position.set(s * 0.058, 0.152, 0.283);
      this.head.add(eye);
      if (!glow) {
        const pupil = new THREE.Mesh(eyeGeo, new THREE.MeshBasicMaterial({ color: 0x080504 }));
        pupil.scale.setScalar(0.55); pupil.position.set(s * 0.057, 0.152, 0.297);
        this.head.add(pupil);
      }
    }
    if (look.scream) for (let i = 0; i < 9; i++) {
      const x = (i - 4) * 0.021, fang = Math.abs(i - 4) === 3 ? 1.9 : 1, z = 0.335 - x * x * 5;
      const top = new THREE.Mesh(toothGeo, teethMat), bot = new THREE.Mesh(toothGeo, teethMat);
      top.position.set(x, -0.035 - fang * 0.012, z); top.rotation.x = Math.PI; top.scale.y = fang;
      bot.position.set(x * 0.95, -0.112 + fang * 0.01, z - 0.03); bot.scale.y = fang * 0.9;
      this.head.add(top, bot);
    }
    this.body.add(this.head);
    this.root.add(this.body);
    this.arms = [-1, 1].map(s => makeArm(look, s));
    this.legs = [-1, 1].map(() => new Limb(part('thigh', look), part('shin', look), part('foot', look), THIGH, SHIN));
    for (const l of [...this.arms, ...this.legs]) l.addTo(this.root);
    this.root.scale.setScalar(look.scale);
    this.update(0, 0);
  }

  /** Advance the pose. Returns true on the frame a knuckle lands, for footstep sounds. */
  update(dt: number, speed: number): boolean {
    this.time += dt;
    const s = speed / this.look.scale, stride = Math.min(0.42, s * 0.13);
    this.phase += dt * (s > 0.05 ? 0.55 + s * 0.42 : 0);
    if (this.pose !== 'walk') this.shown = this.pose;
    this.blend += ((this.pose === 'walk' ? 0 : 1) - this.blend) * Math.min(1, dt * 9);
    const up = this.shown === 'beat' || this.shown === 'grab' ? this.blend : this.shown === 'sit' ? this.blend * 0.75 : 0;
    const gallop = Math.max(0, Math.min(1, (s - 3) / 2)), breathe = Math.sin(this.time * 1.7) * 0.012;
    const bob = Math.sin(this.phase * Math.PI * 4) * 0.03 * Math.min(1, s) + Math.sin(this.phase * Math.PI * 2) * 0.07 * gallop;
    this.body.position.set(0, 0.6 + bob + breathe + up * 0.06 - (this.shown === 'sit' ? this.blend * 0.3 : 0), -0.32);
    this.body.rotation.set(-up * (this.shown === 'grab' ? 0.2 : 0.75) + Math.sin(this.phase * Math.PI * 2 + 1) * 0.1 * gallop, 0, Math.sin(this.phase * Math.PI * 2) * 0.05 * Math.min(1, s));
    this.head.rotation.set(up * (this.shown === 'grab' ? 0.55 : 0.65) + breathe * 2 - bob * 0.6, this.lookYaw, Math.sin(this.time * 0.6) * 0.05);

    for (let i = 0; i < 2; i++) {
      const sx = i ? 1 : -1;
      this.v.set(sx * 0.4, 0.44, 0.56).applyEuler(this.body.rotation).add(this.body.position);
      this.foot(this.phase + i * (0.5 - gallop * 0.36), stride, this.t.set(sx * 0.43, 0.22, 0.42));
      if (this.blend > 0.01) {
        if (this.shown === 'beat') {
          const hit = Math.sin(this.time * 26 + i * Math.PI) * 0.5 + 0.5;
          this.p.set(sx * (0.17 + hit * 0.14), 1.02, 0.42 + hit * 0.34);
        } else if (this.shown === 'grab') this.p.set(sx * 0.3, 1.45 + Math.sin(this.time * 17 + i) * 0.07, 0.92);
        else if (this.shown === 'sit') this.p.set(sx * 0.3, 0.5, 0.35);
        else this.p.set(sx * 0.12, 0.72, 0.66);
        this.t.lerp(this.p, this.shown === 'carry' && !i ? 0 : this.blend);
      }
      this.arms[i].solve(this.v, this.t, this.p.set(sx * 0.7, 0.05, -1));
      const fist = this.shown === 'grab' ? -this.blend * 1.9 : this.shown === 'beat' ? this.blend * 1.6 : 0;
      this.arms[i].end.rotation.set(fist, 0, 0);

      this.v.set(sx * 0.17, -0.02, 0.02).applyEuler(this.body.rotation).add(this.body.position);
      this.foot(this.phase + 0.25 + i * (0.5 - gallop * 0.36), stride, this.t.set(sx * 0.22, 0.08, -0.26));
      this.legs[i].solve(this.v, this.t, this.p.set(sx * 0.35, 0.1, 1));
    }
    const n = Math.floor(this.phase * 2), step = n !== this.steps && s > 0.3;
    this.steps = n;
    return step;
  }

  private foot(phase: number, stride: number, out: THREE.Vector3) {
    const u = phase - Math.floor(phase);
    if (u < 0.6) out.z += stride * (1 - u / 0.3);
    else { const q = (u - 0.6) / 0.4; out.z += stride * (2 * q - 1); out.y += Math.sin(q * Math.PI) * stride * 0.55; }
  }
}
