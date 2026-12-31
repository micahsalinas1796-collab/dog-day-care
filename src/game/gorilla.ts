import * as THREE from 'three';
import { NOISE, PHONE, useBakedLight } from './shading';

/**
 * Gorillas are sculpted, not modelled: each body part is a handful of blended blobs turned into
 * one smooth skin with surface nets, then posed every frame with two-bone IK.
 */
type V3 = [number, number, number];
/** Paint channel: 0 fur, 1 skin, 2 silver, 3 black. */
type Blob = { a: V3; b?: V3; r: V3 | number; r2?: number; paint?: 0 | 1 | 2 | 3 };

/** Much quicker than Math.hypot, and this runs millions of times. */
const len3 = (x: number, y: number, z: number) => Math.sqrt(x * x + y * y + z * z);
function blobDist(s: Blob, x: number, y: number, z: number) {
  if (s.b) {
    const [ax, ay, az] = s.a, dx = s.b[0] - ax, dy = s.b[1] - ay, dz = s.b[2] - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy + (z - az) * dz) / (dx * dx + dy * dy + dz * dz)));
    const r = s.r as number;
    return len3(x - ax - dx * t, y - ay - dy * t, z - az - dz * t) - (r + ((s.r2 ?? r) - r) * t);
  }
  const [rx, ry, rz] = s.r as V3, px = x - s.a[0], py = y - s.a[1], pz = z - s.a[2];
  const k0 = len3(px / rx, py / ry, pz / rz), k1 = len3(px / rx / rx, py / ry / ry, pz / rz / rz);
  return k1 < 1e-6 ? -Math.min(rx, ry, rz) : k0 * (k0 - 1) / k1;
}

let looseness = 1;
function sculpt(blobs: Blob[], step: number, k = 0.05): THREE.BufferGeometry {
  step *= DETAIL * looseness;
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
  // Sample coarse blocks first and only fill in the ones the skin could pass through.
  const B = 4, far = step * B * 1.1;
  for (let z = 0; z < n[2]; z += B) for (let y = 0; y < n[1]; y += B) for (let x = 0; x < n[0]; x += B) {
    const mid = f(lo[0] + (x + 1.5) * step, lo[1] + (y + 1.5) * step, lo[2] + (z + 1.5) * step), skip = Math.abs(mid) > far;
    for (let c = z; c < Math.min(z + B, n[2]); c++) for (let b = y; b < Math.min(y + B, n[1]); b++) for (let a = x; a < Math.min(x + B, n[0]); a++)
      v[id(a, b, c)] = skip ? mid : f(lo[0] + a * step, lo[1] + b * step, lo[2] + c * step);
  }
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
    let px = lo[0] + (x + cx / c) * step, py = lo[1] + (y + cy / c) * step, pz = lo[2] + (z + cz / c) * step;
    const e = 0.006;
    if (looseness > 1) for (let k = 0; k < 3; k++) { // seat the coat just above the skin, or it sinks in between points
      const off = f(px, py, pz) - 0.005, gx = f(px + e, py, pz) - f(px - e, py, pz), gy = f(px, py + e, pz) - f(px, py - e, pz), gz = f(px, py, pz + e) - f(px, py, pz - e), l = len3(gx, gy, gz) || 1;
      px -= gx / l * off; py -= gy / l * off; pz -= gz / l * off;
    }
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

/** Phones get a slightly coarser skin; the fur hides it. */
const DETAIL = PHONE ? 1.35 : 1;
function recipes() {
  const face = (maw: boolean): Blob[] => [
    { a: [0, 0.16, 0.01], r: [0.158, 0.16, 0.185] },
    { a: [0, 0.255, -0.06], r: [0.085, 0.105, 0.15] }, // the bony crest of a grown silverback
    { a: [0, 0.0, -0.11], r: [0.205, 0.23, 0.17] },
    ...both(s => [
      { a: [s * 0.142, 0.05, 0.06], r: [0.06, 0.135, 0.095] },
      { a: [s * 0.17, 0.15, 0.015], r: [0.02, 0.04, 0.028], paint: 1 },
      { a: [s * 0.02, 0.192, 0.214], b: [s * 0.108, 0.186, 0.165], r: 0.03, r2: 0.027, paint: 1 },
      { a: [s * 0.094, 0.085, 0.176], r: [0.036, 0.034, 0.034], paint: 1 },
      { a: [s * 0.06, 0.104, 0.216], b: [s * 0.095, 0.112, 0.194], r: 0.009, paint: 1 }, // bags under the eyes
      { a: [s * 0.044, 0.052, 0.3], r: [0.036, 0.034, 0.034], paint: 1 }, // flared nostrils
      { a: [s * 0.037, 0.042, 0.335], r: [0.019, 0.014, 0.014], paint: 3 },
      { a: [s * 0.07, 0.03, 0.262], b: [s * 0.098, -0.03, 0.215], r: 0.016, paint: 1 },
    ]),
    { a: [0, 0.11, 0.135], r: [0.12, 0.108, 0.08], paint: 1 },
    { a: [0, 0.165, 0.205], b: [0, 0.078, 0.29], r: 0.017, r2: 0.026, paint: 1 },
    { a: [0, 0.0, 0.205], r: [0.108, 0.068, 0.108], paint: 1 },
    ...(maw ? [
      { a: [0, -0.17, 0.17], r: [0.1, 0.038, 0.12], paint: 1 },
      { a: [0, -0.075, 0.18], r: [0.088, 0.085, 0.098], paint: 3 },
    ] as Blob[] : [
      { a: [0, -0.066, 0.192], r: [0.095, 0.042, 0.104], paint: 1 },
      { a: [0, -0.032, 0.306], b: [-0.078, -0.046, 0.25], r: 0.006, paint: 3 },
      { a: [0, -0.032, 0.306], b: [0.078, -0.046, 0.25], r: 0.006, paint: 3 },
    ] as Blob[]),
  ];
  return {
    torso: () => sculpt([
      { a: [0, 0, 0], r: [0.23, 0.22, 0.24] },
      { a: [0, 0.1, 0.2], r: [0.27, 0.24, 0.26] },
      { a: [0, 0.34, 0.42], r: [0.37, 0.32, 0.31] },
      { a: [0, 0.57, 0.44], r: [0.27, 0.16, 0.2] },
      { a: [0, 0.35, 0.1], r: [0.27, 0.19, 0.28], paint: 2 },
      ...both(s => [
        { a: [s * 0.25, 0.3, 0.34], r: [0.2, 0.25, 0.25] },
        { a: [s * 0.39, 0.45, 0.5], r: [0.19, 0.2, 0.19] },
        { a: [s * 0.24, 0.57, 0.46], r: [0.2, 0.13, 0.17] },
        { a: [s * 0.135, 0.28, 0.635], r: [0.17, 0.125, 0.085], paint: 1 },
        { a: [s * 0.07, 0.11, 0.5], r: [0.075, 0.06, 0.05], paint: 1 },
        { a: [s * 0.07, -0.02, 0.43], r: [0.065, 0.05, 0.045], paint: 1 },
      ]),
    ], 0.027, 0.13),
    head: () => sculpt(face(false), 0.0105, 0.028),
    screamHead: () => sculpt(face(true), 0.0105, 0.028),
    upper: () => sculpt([
      { a: [0, 0, 0], b: [0, -UPPER, 0], r: 0.128, r2: 0.092 },
      { a: [0, -0.2, 0.06], r: [0.115, 0.15, 0.1] },
      { a: [0, -0.2, -0.06], r: [0.11, 0.17, 0.09] },
    ], 0.034),
    fore: () => sculpt([
      { a: [0, 0, 0], b: [0, -FORE, 0], r: 0.11, r2: 0.08 },
      { a: [0.02, -0.15, 0], r: [0.14, 0.19, 0.125] },
    ], 0.032),
    hand: () => sculpt([
      { a: [0, 0, 0], r: [0.08, 0.06, 0.07] },
      { a: [0, -0.09, 0], r: [0.1, 0.09, 0.055], paint: 1 },
      ...[-0.075, -0.025, 0.025, 0.075].flatMap((x): Blob[] => [
        { a: [x, -0.14, 0.01], b: [x * 1.1, -0.215, 0.035], r: 0.028, r2: 0.025, paint: 1 },
        { a: [x * 1.1, -0.215, 0.035], b: [x * 1.05, -0.225, 0.1], r: 0.025, r2: 0.021, paint: 1 },
        { a: [x * 1.05, -0.212, 0.119], r: [0.013, 0.008, 0.011], paint: 3 },
      ]),
      { a: [0.08, -0.06, 0.03], b: [0.105, -0.13, 0.09], r: 0.028, r2: 0.022, paint: 1 },
    ], 0.0115, 0.018),
    thigh: () => sculpt([{ a: [0, 0, 0], b: [0, -THIGH, 0], r: 0.165, r2: 0.11 }], 0.036),
    shin: () => sculpt([{ a: [0, 0, 0], b: [0, -SHIN, 0], r: 0.115, r2: 0.07 }], 0.03),
    foot: () => sculpt([
      { a: [0, 0, 0], r: [0.075, 0.07, 0.08] },
      { a: [0, -0.03, 0.09], r: [0.085, 0.042, 0.15], paint: 1 },
      ...[-0.05, 0, 0.05].map((x): Blob => ({ a: [x, -0.035, 0.18], b: [x, -0.04, 0.25], r: 0.026, paint: 1 })),
    ], 0.02, 0.03),
  };
}
const recipe = recipes();
type PartName = keyof typeof recipe;
type Body = PartName | `${PartName}:coat`;
const sculpted = new Map<Body, THREE.BufferGeometry>();
function getPart(name: Body) {
  let g = sculpted.get(name);
  if (!g) {
    const coat = name.endsWith(':coat');
    looseness = coat ? 1.8 : 1;
    g = recipe[(coat ? name.slice(0, -5) : name) as PartName]();
    looseness = 1;
    if (coat) { // the coat only covers furry skin
      const p = g.attributes.paint, old = g.index!.array, keep: number[] = [], bare = (i: number) => p.getX(i) + p.getZ(i) > 0.62;
      for (let i = 0; i < old.length; i += 3) if (!(bare(old[i]) && bare(old[i + 1]) && bare(old[i + 2]))) keep.push(old[i], old[i + 1], old[i + 2]);
      g.setIndex(keep);
    }
    sculpted.set(name, g);
  }
  return g;
}
/** Sculpt everything up front, letting the page breathe between parts. Reports progress from 0 to 1. */
export async function prepareApes(progress: (p: number) => void) {
  const all = Object.keys(recipe) as PartName[];
  for (let i = 0; i < all.length; i++) {
    getPart(all[i]); getPart(`${all[i]}:coat`);
    progress((i + 1) / all.length);
    await new Promise(r => setTimeout(r));
  }
}

export const lootGeometry = {
  idol: () => getPart('head'),
};

export interface Look { fur: number; skin: number; silver: number; eyes: number | null; rainbow?: boolean; scream?: boolean; stone?: boolean; scale: number }
export const LOOKS = {
  player: { fur: 0x3a3a3f, skin: 0x2a2523, silver: 0x3a3a3f, eyes: 0x5e3210, scale: 1 },
  tank: { fur: 0x3b2a20, skin: 0x2b211d, silver: 0x8d6f52, eyes: 0x5e3210, scale: 1.1 },
  kibo: { fur: 0x3a454d, skin: 0x26262a, silver: 0x9aa7ae, eyes: 0x5e3210, scale: 0.92 },
  moss: { fur: 0x4a4a38, skin: 0x28241e, silver: 0x9c9c86, eyes: 0x5e3210, scale: 0.97 },
  echo: { fur: 0xa9a193, skin: 0x6e544d, silver: 0xb9b2a4, eyes: null, scream: true, scale: 1.35 },
  redeye: { fur: 0x17151a, skin: 0x241615, silver: 0x3d2622, eyes: 0xff1a08, scream: true, scale: 1.42 },
  statue: { fur: 0x7d8279, skin: 0x90958a, silver: 0x3d6130, eyes: 0x9dffb0, stone: true, scale: 1.5 },
} satisfies Record<string, Look>;

const SHELLS = PHONE ? 8 : 20;
/** Lowered while playing if the machine cannot keep up. */
export const furQuality = { value: 1 };
/** Shared by every ape painted in the player's colour. */
export const playerFx = { rainbow: { value: 0 }, time: { value: 0 } };

/**
 * Real fur: each body part is drawn many times in one call, every copy a little further out and
 * keeping only the strands that are long enough to reach it.
 */
function skinMaterial(kind: 'fur' | 'stone' | 'player' | 'rainbow') {
  const stone = kind === 'stone';
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: stone ? 0.95 : 0.5, alphaToCoverage: !stone && !PHONE });
  m.onBeforeCompile = s => {
    useBakedLight(s, 'probe');
    s.uniforms.uRainbow = kind === 'player' ? playerFx.rainbow : { value: kind === 'rainbow' ? 1 : 0 };
    s.uniforms.uTime = playerFx.time;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 paint;attribute float layer;varying vec3 vObj;varying float vFur;varying float vLayer;varying float vDark;varying vec3 vComb;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      vObj=position;vFur=clamp(1.-paint.x-paint.z,0.,1.);vDark=paint.z;vLayer=layer;
      // Strands leave the skin, then bend down and back under their own weight.
      vec3 comb=normalize(vec3(sin(position.y*31.)*.22,-1.,-.34)+.25*sin(position.zxy*23.));
      comb-=normal*dot(comb,normal);
      transformed+=(normal*${PHONE ? '.026' : '.036'}*(1.-.35*vLayer)+comb*${PHONE ? '.034' : '.052'}*vLayer)*vLayer*smoothstep(.25,.95,vFur);
      vComb=normalize(normalMatrix*(normal*.45+comb));`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vObj;varying float vFur;varying float vLayer;varying float vDark;varying vec3 vComb;uniform float uRainbow;uniform float uTime;float gSkin;float gStrand;${NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      float furry=smoothstep(.3,.8,vFur);
      ${stone ? '' : `vec3 q=vObj*${PHONE ? '190.' : '205.'};float soft=clamp(length(fwidth(q))*.5,.08,.4);float id=h31(floor(q)+.5),r=length(fract(q)-.5);
      // Throw away the easy misses before doing any real work.
      if(vLayer>0.&&(vFur<.4||r>.8||(.35+.65*id)*1.18<vLayer))discard;`}
      float clump=vn(vObj*vec3(34.,15.,34.)+7.);
      gSkin=1.-furry;gStrand=1.;
      ${stone ? 'diffuseColor.rgb*=.5+.8*vn(vObj*22.)*(.6+clump*.6);' : `
      if(vLayer>0.){
        float len=(.35+.65*id)*(.5+.68*clump),w=mix(.78,.2,vLayer/max(len,.01));
        if(len<vLayer)discard;
        float a=1.-smoothstep(w-soft,w,r);
        if(a<${PHONE ? '.5' : '.06'})discard;
        diffuseColor.a=a;
      }
      vec3 hue=.5+.5*cos(6.283*(vec3(0.,.33,.67)+vObj.y*.9+vObj.x*.4+uTime*.18));
      diffuseColor.rgb=mix(diffuseColor.rgb,hue*hue,uRainbow*furry);
      // Skin: pores, creases and a little blood under the surface. Fur: every strand its own shade, dark at the root.
      vec3 skin=diffuseColor.rgb;if(gSkin>.01)skin*=(.84+.24*vn(vObj*vec3(46.,90.,46.))+.12*vn(vObj*260.));
      gStrand=mix(.2,1.18,pow(vLayer,.72))*(.72+.5*id)*(.82+.36*clump);
      diffuseColor.rgb=mix(skin,diffuseColor.rgb*gStrand+vec3(.018,.012,.007)*vLayer,furry);`}`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor=${stone ? '.92' : 'mix(.78,.5,gSkin)'};roughnessFactor=mix(roughnessFactor,.16,smoothstep(.5,.9,vDark));`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      ${PHONE ? 'if(false)' : ''}{ // fine creases that follow the face
        float c=abs(vn(vObj*vec3(38.,105.,60.)+vn(vObj*30.)*2.)-.5)*2.;
        float rel=(smoothstep(0.,.4,c)*.0011+vn(vObj*330.)*.0004)*gSkin${stone ? '+vn(vObj*70.)*.004' : ''};
        normal=dent(normal,-vViewPosition,rel,1.);
      }`)
      .replace('#include <opaque_fragment>', `${stone ? '' : `
      { // light running along the strands
        vec3 V=normalize(vViewPosition),L=normalize((viewMatrix*vec4(.25,1.,.2,0.)).xyz),T=normalize(vComb),H=normalize(V+L);
        float th=dot(T,H),sh=pow(max(0.,1.-th*th),34.),wide=pow(max(0.,1.-th*th),7.);
        outgoingLight+=(vec3(1.,.95,.86)*sh*.075+diffuseColor.rgb*wide*.55)*furry*vLayer*(.5+.5*id);
      }`}
      float rim=pow(1.-saturate(dot(normal,normalize(vViewPosition))),4.);
      outgoingLight+=diffuseColor.rgb*rim*.35;
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => kind;
  return m;
}
let mats: Record<'fur' | 'stone' | 'player' | 'rainbow', THREE.Material> | null = null;
const teethMat = new THREE.MeshStandardMaterial({ color: 0xa39877, roughness: 0.5 });
const toothGeo = new THREE.ConeGeometry(0.013, 0.05, 6);
const eyeGeo = new THREE.SphereGeometry(0.0255, 20, 16);

function tintPaint(p: THREE.BufferAttribute, look: Look, out: Float32Array) {
  const fur = new THREE.Color(look.fur), skin = new THREE.Color(look.skin), silver = new THREE.Color(look.silver);
  for (let i = 0; i < p.count; i++) {
    const a = p.getX(i), b = p.getY(i), d = p.getZ(i), e = 1 - a - b - d;
    out[i * 3] = fur.r * e + skin.r * a + silver.r * b + 0.004 * d;
    out[i * 3 + 1] = fur.g * e + skin.g * a + silver.g * b + 0.002 * d;
    out[i * 3 + 2] = fur.b * e + skin.b * a + silver.b * b + 0.002 * d;
  }
}
const cache = new WeakMap<Look, Map<string, THREE.InstancedBufferGeometry>>();
const eyePos = new THREE.Vector3(), partPos = new THREE.Vector3();
function skinOf(name: Body, look: Look) {
  let mine = cache.get(look);
  if (!mine) cache.set(look, mine = new Map());
  let geo = mine.get(name);
  if (!geo) {
    const src = getPart(name), coat = name.endsWith(':coat'), out = new Float32Array(src.attributes.paint.count * 3);
    tintPaint(src.attributes.paint as THREE.BufferAttribute, look, out);
    geo = new THREE.InstancedBufferGeometry();
    for (const k of ['position', 'normal', 'paint']) geo.setAttribute(k, src.attributes[k]);
    geo.setIndex(src.index);
    geo.setAttribute('color', new THREE.BufferAttribute(out, 3));
    geo.setAttribute('layer', new THREE.InstancedBufferAttribute(Float32Array.from({ length: coat ? SHELLS : 1 }, (_, i) => coat ? (i + 1) / SHELLS : 0), 1));
    geo.instanceCount = coat ? SHELLS : 1;
    mine.set(name, geo);
  }
  return geo;
}
function part(name: PartName, look: Look) {
  mats ??= { fur: skinMaterial('fur'), stone: skinMaterial('stone'), player: skinMaterial('player'), rainbow: skinMaterial('rainbow') };
  const mat = look.stone ? mats.stone : look === LOOKS.player ? mats.player : look.rainbow ? mats.rainbow : mats.fur;
  const m = new THREE.Mesh<THREE.BufferGeometry, THREE.Material>(skinOf(name, look), mat);
  m.castShadow = true;
  if (look.stone) return m;
  const g = skinOf(`${name}:coat`, look), coat = new THREE.Mesh<THREE.BufferGeometry, THREE.Material>(g, mat);
  coat.onBeforeRender = (_r, _s, cam) => { // fewer fur layers further away
    const d = eyePos.setFromMatrixPosition(cam.matrixWorld).distanceTo(partPos.setFromMatrixPosition(coat.matrixWorld));
    g.instanceCount = Math.max(2, Math.round(SHELLS * furQuality.value * Math.min(1, 1.3 - d / 11)));
  };
  m.add(coat);
  return m;
}
/** Recolour the player's ape everywhere at once: first-person arms and lobby model. */
export function setPlayerColor(hex: number, rainbow: boolean) {
  const look = LOOKS.player as Look;
  look.fur = hex;
  look.silver = new THREE.Color(hex).lerp(new THREE.Color(0xffffff), 0.16).getHex();
  playerFx.rainbow.value = rainbow ? 1 : 0;
  for (const g of cache.get(look)?.values() ?? []) {
    tintPaint(g.attributes.paint as THREE.BufferAttribute, look, g.attributes.color.array as Float32Array);
    g.attributes.color.needsUpdate = true;
  }
}

let blob: THREE.Mesh | null = null;
function groundShadow() {
  if (!blob) {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d')!, q = g.createRadialGradient(32, 32, 2, 32, 32, 32);
    q.addColorStop(0, 'rgba(30,20,0,.6)'); q.addColorStop(0.55, 'rgba(30,20,0,.34)'); q.addColorStop(1, 'rgba(30,20,0,0)');
    g.fillStyle = q; g.fillRect(0, 0, 64, 64);
    blob = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.9).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
  }
  const m = blob.clone();
  m.position.set(0, 0.012, 0.05);
  return m;
}
const irisGeo = new THREE.SphereGeometry(0.026, 20, 10, 0, 6.3, 0, 0.6).rotateX(Math.PI / 2);
const pupilGeo = new THREE.SphereGeometry(0.0266, 16, 6, 0, 6.3, 0, 0.32).rotateX(Math.PI / 2);
const lidGeo = new THREE.SphereGeometry(0.0282, 18, 10, 0, 6.3, 0, 1.3);
const whiteMat = new THREE.MeshStandardMaterial({ color: 0x4a2c1c, roughness: 0.08, envMapIntensity: 3 });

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
  lookPitch = 0;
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
    this.head.position.set(0, 0.6, 0.66);
    this.head.add(part(look.scream ? 'screamHead' : 'head', look));
    if (look.eyes !== null) for (const s of [-1, 1]) {
      const eye = new THREE.Group();
      if (look.scream || look.stone) eye.add(new THREE.Mesh(eyeGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(look.eyes).multiplyScalar(look.scream ? 2.4 : 1.4) })));
      else eye.add(new THREE.Mesh(eyeGeo, whiteMat), new THREE.Mesh(irisGeo, new THREE.MeshStandardMaterial({ color: look.eyes, roughness: 0.06, envMapIntensity: 3 })), new THREE.Mesh(pupilGeo, new THREE.MeshStandardMaterial({ color: 0x050303, roughness: 0.04, envMapIntensity: 3 })));
      const lid = new THREE.Mesh(lidGeo, new THREE.MeshStandardMaterial({ color: look.skin, roughness: 0.7 }));
      lid.rotation.set(0.5, 0, s * -0.22); // angled in for a hard stare
      eye.add(lid);
      eye.position.set(s * 0.055, 0.139, 0.191);
      this.head.add(eye);
    }
    if (look.scream) for (let i = 0; i < 9; i++) {
      const x = (i - 4) * 0.021, fang = Math.abs(i - 4) === 3 ? 1.9 : 1, z = 0.312 - x * x * 5;
      const top = new THREE.Mesh(toothGeo, teethMat), bot = new THREE.Mesh(toothGeo, teethMat);
      top.position.set(x, -0.055 - fang * 0.012, z); top.rotation.x = Math.PI; top.scale.y = fang;
      bot.position.set(x * 0.95, -0.125 + fang * 0.01, z - 0.03); bot.scale.y = fang * 0.9;
      this.head.add(top, bot);
    }
    this.body.add(this.head);
    this.head.scale.setScalar(1.12);
    this.root.add(this.body, groundShadow());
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
    this.head.rotation.set(up * (this.shown === 'grab' ? 0.55 : 0.65) + breathe * 2 - bob * 0.6 - this.lookPitch, this.lookYaw, Math.sin(this.time * 0.6) * 0.05);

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
