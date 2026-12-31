import * as THREE from 'three';

export const PHONE = matchMedia('(pointer: coarse)').matches;

/** Light worked out once per map, shared by every material. */
export const baked = {
  map: { value: null as THREE.DataTexture | null },
  scale: { value: 1 / 60 },
  tint: { value: new THREE.Color(1, 1, 1) },
};

export const NOISE = `
  float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
  float vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
    return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
    mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
  /* Tilt the normal along the slope of a height value, for detail too fine to model. */
  vec3 dent(vec3 n,vec3 p,float h,float k){vec3 dx=dFdx(p),dy=dFdy(p);vec3 a=cross(dy,n),b=cross(n,dx);float d=dot(dx,a);
    vec3 g=sign(d)*(dFdx(h)*a+dFdy(h)*b);return normalize(abs(d)*n-k*g);}`;

type Shader = Parameters<THREE.Material['onBeforeCompile']>[0];

/**
 * floor and ceil read the baked map directly, wall reads baked light stored on its corners, and
 * probe lets loose objects and apes pick up the light of the spot they stand in.
 */
export function useBakedLight(s: Shader, mode: 'floor' | 'ceil' | 'wall' | 'probe') {
  s.uniforms.uLM = baked.map; s.uniforms.uLMScale = baked.scale; s.uniforms.uTint = baked.tint;
  s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vWorldP;${mode === 'wall' ? 'attribute vec3 bake;varying vec3 vBake;' : ''}`)
    .replace('#include <project_vertex>', `#include <project_vertex>\nvWorldP=(modelMatrix*vec4(transformed,1.)).xyz;${mode === 'wall' ? 'vBake=bake;' : ''}`);
  const probe = 'texture2D(uLM,vWorldP.xz*uLMScale+.5).rgb';
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWorldP;uniform sampler2D uLM;uniform float uLMScale;uniform vec3 uTint;${mode === 'wall' ? 'varying vec3 vBake;' : ''}`)
    .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
      ${mode === 'probe' ? `irradiance*=.22+.92*${probe};` : `irradiance=uTint*${mode === 'floor' ? (PHONE ? '2.75' : '2.05') : '2.75'}*${mode === 'wall' ? 'vBake' : mode === 'floor' ? probe : `(.42+.5*${probe})`};`}`);
}

interface Source { x: number; z: number }
interface Block { minX: number; maxX: number; minZ: number; maxZ: number; top: number; bottom: number }

/** Works out how much light from the ceiling panels reaches each spot, with soft shadows and bounce. */
const len2 = (x: number, y: number) => Math.sqrt(x * x + y * y);

export class Bake {
  private size: number;
  private span: number;
  private direct: Float32Array;
  private bounce: Float32Array;
  private near: Source[][];

  constructor(private n: number, private cell: number, private height: number, private solid: (x: number, z: number) => boolean, lamps: Source[], blocks: Block[]) {
    const per = PHONE ? 6 : 12, N = this.size = n * per, span = this.span = n * cell, px = span / N;
    this.direct = new Float32Array(N * N);
    this.bounce = new Float32Array(N * N);
    // Which lamps matter to which cell
    this.near = Array.from({ length: n * n }, (_, i) => {
      const x = ((i % n) + 0.5) * cell - span / 2, z = (Math.floor(i / n) + 0.5) * cell - span / 2;
      return lamps.filter(l => len2(l.x - x, l.z - z) < 9.5);
    });
    const open = new Uint8Array(N * N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      if (solid(Math.floor(i / per), Math.floor(j / per))) continue;
      open[j * N + i] = 1;
      this.direct[j * N + i] = this.reach((i + 0.5) * px - span / 2, 0, (j + 0.5) * px - span / 2, 0, 1, 0);
    }
    // Bounce: light spreads through open floor for a few steps, never through walls.
    let a = this.direct.slice(), b = new Float32Array(N * N);
    const step = Math.max(1, Math.round(per / 6));
    for (let pass = 0; pass < 14; pass++) {
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const k = j * N + i;
        if (!open[k]) continue;
        let t = a[k], c = 1;
        for (const [dx, dz] of [[step, 0], [-step, 0], [0, step], [0, -step]]) {
          const q = (j + dz) * N + i + dx;
          if (i + dx >= 0 && j + dz >= 0 && i + dx < N && j + dz < N && open[q]) { t += a[q]; c++; }
        }
        b[k] = t / c;
      }
      [a, b] = [b, a];
    }
    this.bounce = a;
    // Corners and furniture block some of the sky of panels above.
    const shade = new Float32Array(N * N).fill(1);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      if (!open[j * N + i]) continue;
      const x = (i + 0.5) * px, z = (j + 0.5) * px, cx = Math.floor(x / cell), cz = Math.floor(z / cell);
      let d = 9;
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) if (solid(cx + dx, cz + dz))
        d = Math.min(d, len2(Math.max((cx + dx) * cell - x, x - (cx + dx + 1) * cell, 0), Math.max((cz + dz) * cell - z, z - (cz + dz + 1) * cell, 0)));
      shade[j * N + i] = 0.62 + 0.38 * Math.min(1, d / 0.8) ** 0.7;
    }
    for (const q of blocks) {
      const soft = 0.55, i0 = Math.max(0, Math.floor((q.minX - soft + span / 2) / px)), i1 = Math.min(N - 1, Math.ceil((q.maxX + soft + span / 2) / px));
      const j0 = Math.max(0, Math.floor((q.minZ - soft + span / 2) / px)), j1 = Math.min(N - 1, Math.ceil((q.maxZ + soft + span / 2) / px));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const x = (i + 0.5) * px - span / 2, z = (j + 0.5) * px - span / 2;
        const d = len2(Math.max(q.minX - x, x - q.maxX, 0), Math.max(q.minZ - z, z - q.maxZ, 0));
        shade[j * N + i] *= d > 0 ? 0.5 + 0.5 * Math.min(1, d / soft) ** 0.6 : q.bottom > 0 ? 0.42 : 0.5;
      }
    }
    // Pack, letting open pixels bleed a little under the walls so edges stay clean.
    const data = new Uint16Array(N * N * 4), half = THREE.DataUtils.toHalfFloat;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      let k = j * N + i;
      if (!open[k]) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
        const q = (j + dz) * N + i + dx;
        if (i + dx >= 0 && j + dz >= 0 && i + dx < N && j + dz < N && open[q]) { k = q; break; }
      }
      const c = this.color(this.direct[k], this.bounce[k], shade[k]), o = (j * N + i) * 4;
      data[o] = half(c[0]); data[o + 1] = half(c[1]); data[o + 2] = half(c[2]); data[o + 3] = half(1);
    }
    const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat, THREE.HalfFloatType);
    t.minFilter = t.magFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    baked.map.value?.dispose();
    baked.map.value = t;
    baked.scale.value = 1 / span;
  }

  /** Panels are cool white; what comes back off the walls and carpet has gone yellow. */
  private color(direct: number, bounce: number, shade: number): [number, number, number] {
    const b = (bounce * 0.55 + 0.24) * shade, d = direct * 0.62 * (0.4 + 0.6 * shade);
    return [d + b, d * 0.95 + b * 0.89, d * 0.82 + b * 0.62];
  }

  private reach(x: number, y: number, z: number, nx: number, ny: number, nz: number) {
    const cx = Math.floor((x + this.span / 2) / this.cell), cz = Math.floor((z + this.span / 2) / this.cell);
    const list = this.near[Math.max(0, Math.min(this.n - 1, cz)) * this.n + Math.max(0, Math.min(this.n - 1, cx))];
    let e = 0;
    const spots = PHONE ? [[-0.4, 0], [0.4, 0]] : [[-0.55, -0.25], [0.55, -0.25], [-0.55, 0.25], [0.55, 0.25]];
    for (const l of list) for (const [ox, oz] of spots) {
      const dx = l.x + ox - x, dy = this.height - y, dz = l.z + oz - z, d2 = dx * dx + dy * dy + dz * dz, d = Math.sqrt(d2);
      const facing = (dx * nx + dy * ny + dz * nz) / d;
      if (facing <= 0 || d > 9.5) continue;
      const g = facing * (dy / d) / d2;
      if (g < 0.0006 || !this.clear(x, z, l.x + ox, l.z + oz)) continue;
      e += g / spots.length;
    }
    return e * 11;
  }
  private clear(ax: number, az: number, bx: number, bz: number) {
    const k = Math.ceil(len2(bx - ax, bz - az) / 0.35), h = this.span / 2;
    for (let i = 1; i < k; i++) if (this.solid(Math.floor((ax + (bx - ax) * i / k + h) / this.cell), Math.floor((az + (bz - az) * i / k + h) / this.cell))) return false;
    return true;
  }
  /** Light arriving on a wall at this point. */
  wall(x: number, y: number, z: number, nx: number, nz: number): [number, number, number] {
    const px = x + nx * 0.12, pz = z + nz * 0.12, N = this.size, q = (v: number) => Math.max(0, Math.min(N - 1, Math.floor((v + this.span / 2) / this.span * N)));
    const edge = Math.min(1, y / 0.7) * 0.22 + Math.min(1, (this.height - y) / 0.5) * 0.18 + 0.6;
    return this.color(this.reach(px, y, pz, nx, 0, nz) * 1.25, this.bounce[q(pz) * N + q(px)], edge);
  }
}

/** Film look for computers: fine grain and a gentle lens falloff. */
export const FilmShader = {
  uniforms: { tDiffuse: { value: null }, time: { value: 0 } },
  vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `varying vec2 vUv;uniform sampler2D tDiffuse;uniform float time;
    float r(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
    void main(){vec2 c=vUv-.5;float e=dot(c,c);vec2 o=c*e*.006;
      vec3 k=vec3(texture2D(tDiffuse,vUv+o).r,texture2D(tDiffuse,vUv).g,texture2D(tDiffuse,vUv-o).b);
      k*=1.-e*.42;float l=dot(k,vec3(.3,.59,.11));
      k+=(r(gl_FragCoord.xy+fract(time)*vec2(317.,191.))-.5)*.045*(1.15-l);
      gl_FragColor=vec4(k,1.);}`,
};
