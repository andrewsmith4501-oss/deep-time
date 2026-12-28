// World generation: heightmap, erosion, rivers, biomes, terrain chunks and water.
import * as THREE from 'three';
import { clamp, lerp, smooth, rng, noise, fbm, ridged, tick } from './util.js';
import { G, patch, COMMON, HEIGHT_GLSL, DEF } from './gfx.js';

export const SIZE = 2560, N = 1024, CELL = SIZE / N, HALF = SIZE / 2;
export const LANDMARKS = [
  { id: 'lake', name: 'Mirror Lake', x: -60, z: 235, r: 150 },
  { id: 'ember', name: 'Mount Ember', x: 640, z: -500, r: 170 },
  { id: 'gorge', name: 'Thunder Gorge', x: 225, z: -640, r: 90 },
  { id: 'drowned', name: 'The Drowned Forest', x: 390, z: 730, r: 130 },
  { id: 'badlands', name: 'Painted Badlands', x: 820, z: 420, r: 160 },
  { id: 'seaway', name: 'Seaway Shore', x: -800, z: -160, r: 130 },
  { id: 'grove', name: 'Giants\u2019 Grove', x: -380, z: -540, r: 130 },
  { id: 'bones', name: 'The Bone Field', x: -290, z: 720, r: 80 },
  { id: 'prairie', name: 'Fern Prairie', x: 430, z: -140, r: 130 },
];
const RIVERS = [
  { w: 13, d: 3.2, p: [[420, -1010], [330, -900], [270, -790], [215, -660], [240, -540], [165, -440], [205, -320], [90, -210], [70, -90], [-20, 20], [-60, 130]] },
  { w: 17, d: 3.6, p: [[-60, 150], [-190, 250], [-330, 215], [-430, 300], [-560, 285], [-680, 380], [-820, 350], [-1040, 420]] },
  { w: 9, d: 2.4, p: [[930, 120], [800, 60], [690, 95], [560, 20], [430, 90], [300, 60], [170, 130], [20, 150]] },
  { w: 10, d: 2.2, p: [[430, 830], [380, 690], [270, 610], [250, 500], [130, 430], [70, 320], [-20, 220]] },
];
const VOL = [770, -650];

export class World {
  constructor() { this.h = new Float32Array(N * N); this.biome = new Uint8Array(N * N * 4); this.canopyD = 0; }

  async generate(progress) {
    const h = this.h, riv = new Float32Array(N * N).fill(1e9), rivW = new Float32Array(N * N);
    // rivers: sample smooth curves and stamp distance
    for (const R of RIVERS) {
      const c = new THREE.CatmullRomCurve3(R.p.map(p => new THREE.Vector3(p[0], 0, p[1]))), pts = c.getSpacedPoints(220);
      const rad = Math.ceil(130 / CELL);
      for (const p of pts) {
        const ci = Math.round((p.x + HALF) / CELL), cj = Math.round((p.z + HALF) / CELL);
        for (let j = Math.max(0, cj - rad); j <= Math.min(N - 1, cj + rad); j++) for (let i = Math.max(0, ci - rad); i <= Math.min(N - 1, ci + rad); i++) {
          const dx = i * CELL - HALF - p.x, dz = j * CELL - HALF - p.z, d = Math.sqrt(dx * dx + dz * dz) / R.w, k = j * N + i; if (d < riv[k]) { riv[k] = d; rivW[k] = R.d; }
        }
      }
      await tick();
    }
    this.riv = riv;
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) { const x = i * CELL - HALF, z = j * CELL - HALF; h[j * N + i] = this.raw(x, z, riv[j * N + i], rivW[j * N + i]); }
      if (j % 64 === 63) { progress(0.05 + 0.4 * j / N); await tick(); }
    }
    await this.erode(70000, p => progress(0.45 + 0.35 * p));
    // carve the rivers again so erosion never dams them
    for (let k = 0; k < N * N; k++) if (riv[k] < 1.35) h[k] = Math.min(h[k], lerp(-rivW[k], 0.7, smooth(0.35, 1.35, riv[k])));
    this.makeArenas(); await tick(); this.derive(); progress(0.95); await tick();
  }

  raw(x, z, rd, rdeep) {
    const n1 = fbm(x * .0016 + 3, z * .0016, 4), n2 = fbm(x * .006, z * .006 + 7, 4);
    const edge = Math.min(HALF - Math.abs(x), HALF - Math.abs(z));
    const coastX = -870 + noise(z * .0021, 4.2) * 110 + noise(z * .008, 1.2) * 26;
    const coast = smooth(-70, 150, x - coastX), out = smooth(8, 175, edge + n2 * 60);
    let y = 7 + n1 * 11 + n2 * 5 + 16 * smooth(-500, 900, x) + 9 * smooth(200, -900, z);
    // mountains around north, east and south
    const eR = Math.min(HALF - x, z + HALF, (HALF - z) * 1.12) + n1 * 130, mw = smooth(520, 190, eR) * smooth(-840, -420, x);
    if (mw > 0) { const r = ridged(x * .0026 + 9, z * .0026, 6); y += mw * (26 + r * 215 + n2 * 12); }
    // hills
    y += smooth(.1, .75, noise(x * .0023 + 40, z * .0023 - 12)) * (14 + ridged(x * .006, z * .006, 4) * 30) * (1 - mw);
    // open prairie
    const pd = smooth(330, 190, Math.hypot(x - 430, (z + 140) * 1.1) + n2 * 60); if (pd > 0) y = lerp(y, 14 + n1 * 7 + n2 * 3.5, pd);
    // volcano
    const vx = x - VOL[0], vz = z - VOL[1], vd = Math.hypot(vx, vz), va = Math.atan2(vz, vx);
    if (vd < 520) { const g = ridged(Math.cos(va) * 2.2 + vd * .001, Math.sin(va) * 2.2, 4), c = Math.pow(1 - clamp(vd / 520), 1.75) * 330, rim = 52; let v = c + g * 26 * smooth(40, 130, vd) * smooth(520, 260, vd); if (vd < rim) v = lerp(218, v, smooth(rim - 26, rim, vd)); y = lerp(y, y * .4 + v, smooth(520, 380, vd)); }
    // badlands: terraced mesas
    const bd = Math.hypot(x - 820, (z - 420) * 1.15), bw = smooth(330, 210, bd + n2 * 70);
    if (bw > 0) { const r = ridged(x * .0052 + 5, z * .0052 + 2, 5) * .8 + fbm(x * .004, z * .004, 3) * .55; let t = clamp(r) * 58, s = 9, q = t / s, f = q - Math.floor(q); t = (Math.floor(q) + smooth(.55, .95, f)) * s; y = lerp(y, 13 + t, bw); }
    // swamp
    const sd = Math.hypot((x - 390) * .85, z - 730), sw = smooth(250, 130, sd + n2 * 60);
    if (sw > 0) y = lerp(y, .35 + fbm(x * .022, z * .022, 3) * 2.4, sw);
    // lake
    const ld = Math.hypot((x + 60) * .9, z - 140) + n2 * 46 + n1 * 30; y = lerp(y, -9 + ld * .03, smooth(235, 150, ld)); y = lerp(y, Math.min(y, 2.5 + n2 * 2), smooth(330, 235, ld));
    // small ponds
    const pn = noise(x * .0048 - 60, z * .0048 + 22); const pk = smooth(30, 17, y) * smooth(520, 640, vd) * smooth(.3, .05, mw) * (1 - bw); if (pn > .5 && pk > 0) { y = lerp(y, Math.min(y, 2.2 + n2 * 2), smooth(.5, .74, pn) * pk); y = lerp(y, -1.9, smooth(.80, .90, pn) * smooth(.75, 1, pk)); }
    // river valley and gorge
    if (rd < 13) { const gorge = smooth(-380, -520, z) * smooth(60, 160, x) * smooth(460, 380, x); const wide = lerp(9, 2.6, gorge); y = lerp(Math.min(y, 1.1 + n2 * 1.1), y, Math.pow(smooth(1.1, wide, rd), lerp(.8, .55, gorge))); y = lerp(-rdeep, y, smooth(.35, 1.25, rd)); }
    // sea shelf
    y = lerp(-13 + n2 * 3, y, coast); if (coast < 1 && coast > .3) y = lerp(y, Math.min(y, 2 + (coast - .45) * 26), smooth(1, .7, coast));
    return lerp(-16, y, out);
  }

  async erode(n, progress) {
    const h = this.h, r = rng(91), M = N - 4;
    for (let d = 0; d < n; d++) {
      let x = 3 + r() * (M - 3), y = 3 + r() * (M - 3), dx = 0, dy = 0, sp = 1, w = 1, sed = 0;
      for (let s = 0; s < 34; s++) {
        const i = x | 0, j = y | 0, u = x - i, v = y - j, k = j * N + i, a = h[k], b = h[k + 1], c = h[k + N], e = h[k + N + 1];
        const gx = (b - a) * (1 - v) + (e - c) * v, gy = (c - a) * (1 - u) + (e - b) * u, y0 = a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + e * u * v;
        dx = dx * .08 - gx * .92; dy = dy * .08 - gy * .92; const l = Math.hypot(dx, dy); if (l < 1e-6) break; dx /= l; dy /= l;
        const nx = x + dx, ny = y + dy; if (nx < 2 || ny < 2 || nx > M || ny > M) break;
        const i2 = nx | 0, j2 = ny | 0, u2 = nx - i2, v2 = ny - j2, k2 = j2 * N + i2, y1 = h[k2] * (1 - u2) * (1 - v2) + h[k2 + 1] * u2 * (1 - v2) + h[k2 + N] * (1 - u2) * v2 + h[k2 + N + 1] * u2 * v2, dh = y1 - y0;
        if (y0 < .5) break;
        const cap = Math.max(-dh, .03) * sp * w * 3.2;
        if (sed > cap || dh > 0) { const q = dh > 0 ? Math.min(dh, sed) : (sed - cap) * .3; sed -= q; h[k] += q * (1 - u) * (1 - v); h[k + 1] += q * u * (1 - v); h[k + N] += q * (1 - u) * v; h[k + N + 1] += q * u * v; }
        else { const q = Math.min((cap - sed) * .3, -dh) * .125; sed += q * 8; h[k] -= q * 1.6; h[k + 1] -= q; h[k - 1] -= q; h[k + N] -= q; h[k - N] -= q; h[k + N + 1] -= q * .6; h[k - N - 1] -= q * .6; h[k + N - 1] -= q * .6; h[k - N + 1] -= q * .6; }
        sp = Math.sqrt(Math.max(0, sp * sp - dh * 1.2)); sp = Math.min(sp, 4); w *= .97; x = nx; y = ny;
      }
      if (d % 7000 === 6999) { progress(d / n); await tick(); }
    }
  }

  /** choose a level clearing for each landmark's quest and smooth the ground there */
  makeArenas() {
    this.arenas = {}; const R0 = { lake: 150, ember: 150, gorge: 85, drowned: 60, badlands: 120, seaway: 120, grove: 90, bones: 0, prairie: 90 }, r = rng(17), h = this.h; for (const l of LANDMARKS) {
      let b = null, bs = 1e9; for (let i = 0; i < 420; i++) { const a = r() * 6.2832, d = Math.sqrt(r()) * R0[l.id], x = l.x + Math.cos(a) * d + (l.id === 'bones' ? 34 : 0), z = l.z + Math.sin(a) * d - (l.id === 'bones' ? 26 : 0), y = this.height(x, z), lo = l.id === 'drowned' ? -.5 : 1.6; let s = y < lo ? (lo - y) * 12 : 0; for (let k = 0; k < 12; k++) for (const q of [9, 20, 30]) { const A = k / 12 * 6.2832, X = x + Math.cos(A) * q, Z = z + Math.sin(A) * q, H = this.height(X, Z); s += Math.abs(H - y) * .5 + (H < -.6 ? 1.2 : 0) + (this.riv[this.idx(X, Z)] < 2 ? 3 : 0); } s += d * .02; if (s < bs) { bs = s; b = [x, z]; } if (!R0[l.id]) break; }
      const [x, z] = b; let m = 0, n = 0; for (let k = 0; k < 16; k++) for (const q of [0, 8, 16, 24]) { m += this.height(x + Math.cos(k * .3927) * q, z + Math.sin(k * .3927) * q); n++; } m = Math.max(m / n, l.id === 'drowned' ? 1.3 : 1.9); this.arenas[l.id] = { x, z }; const c = Math.ceil(48 / CELL), ci = Math.round((x + HALF) / CELL), cj = Math.round((z + HALF) / CELL); for (let j = -c; j <= c; j++) for (let i = -c; i <= c; i++) { const k = clamp(cj + j, 0, N - 1) * N + clamp(ci + i, 0, N - 1), d = Math.hypot(i, j) * CELL; h[k] = lerp(h[k], m + (h[k] - m) * .06, smooth(46, 24, d)); }
    }
  }
  inArena(x, z, R = 25) { for (const k in this.arenas) { const a = this.arenas[k]; if (Math.hypot(x - a.x, z - a.z) < R) return true; } return false; }

  derive() {
    const h = this.h, nrm = this.nrm = new Float32Array(N * N * 2), ao = new Float32Array(N * N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k = j * N + i, gx = (h[j * N + Math.min(i + 1, N - 1)] - h[j * N + Math.max(i - 1, 0)]) / (2 * CELL), gz = (h[Math.min(j + 1, N - 1) * N + i] - h[Math.max(j - 1, 0) * N + i]) / (2 * CELL), l = 1 / Math.sqrt(1 + gx * gx + gz * gz);
      nrm[k * 2] = -gx * l; nrm[k * 2 + 1] = -gz * l;
    }
    // ambient occlusion from two blurred copies of the terrain
    const blur = (src, R) => { const a = new Float32Array(N * N), b = new Float32Array(N * N), w = 1 / (2 * R + 1), C = v => v < 0 ? 0 : v > N - 1 ? N - 1 : v;
      for (let j = 0; j < N; j++) { let s = 0; for (let i = -R; i <= R; i++) s += src[j * N + C(i)]; for (let i = 0; i < N; i++) { a[j * N + i] = s * w; s += src[j * N + C(i + R + 1)] - src[j * N + C(i - R)]; } }
      for (let i = 0; i < N; i++) { let s = 0; for (let j = -R; j <= R; j++) s += a[C(j) * N + i]; for (let j = 0; j < N; j++) { b[j * N + i] = s * w; s += a[C(j + R + 1) * N + i] - a[C(j - R) * N + i]; } } return b; };
    const b1 = blur(h, 4), b2 = blur(h, 16);
    for (let k = 0; k < N * N; k++) ao[k] = clamp(1 - Math.max(0, b1[k] - h[k]) * .085 - Math.max(0, b2[k] - h[k]) * .022, .28, 1);
    // biome: r lushness, g canopy shade (filled by flora), b wet, a ash ; badlands go in the normal texture
    const B = this.biome, half = new Uint16Array(N * N * 4), H = THREE.DataUtils.toHalfFloat;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k = j * N + i, x = i * CELL - HALF, z = j * CELL - HALF, y = h[k], ny = Math.sqrt(Math.max(0, 1 - nrm[k * 2] ** 2 - nrm[k * 2 + 1] ** 2)), n = noise(x * .011, z * .011) * .5 + noise(x * .035, z * .035) * .25;
      const vd = Math.hypot(x - VOL[0], z - VOL[1]), ash = smooth(500, 330, vd + n * 90), bad = smooth(320, 225, Math.hypot(x - 820, (z - 420) * 1.15) + n * 60), sw = smooth(250, 150, Math.hypot((x - 390) * .85, z - 730) + n * 40);
      const beach = smooth(3.6, 1.6, y + n * .8) * smooth(-560, -700, x), wet = Math.max(smooth(1.5, .3, y + n * .5), sw * .85 * smooth(3, 1, y));
      let l = smooth(.78, .9, ny + n * .06) * smooth(.15, 1.1, y) * (1 - beach) * (1 - ash) * (1 - bad * .93) * smooth(150, 95, y + n * 25); l *= .62 + .5 * smooth(-.45, .15, n);
      B[k * 4] = clamp(l) * 255; B[k * 4 + 1] = 0; B[k * 4 + 2] = clamp(wet) * 255; B[k * 4 + 3] = ash * 255;
      half[k * 4] = H(nrm[k * 2]); half[k * 4 + 1] = H(nrm[k * 2 + 1]); half[k * 4 + 2] = H(bad); half[k * 4 + 3] = H(ao[k]);
    }
    const ht = new THREE.DataTexture(h, N, N, THREE.RedFormat, THREE.FloatType); ht.needsUpdate = true; G.uHeight.value = ht;
    const nt = new THREE.DataTexture(half, N, N, THREE.RGBAFormat, THREE.HalfFloatType); nt.magFilter = THREE.LinearFilter; nt.minFilter = THREE.LinearMipmapLinearFilter; nt.generateMipmaps = true; nt.anisotropy = 4; nt.needsUpdate = true; G.uNorm.value = nt;
    const bt = this.biomeTex = new THREE.DataTexture(B, N, N, THREE.RGBAFormat); bt.magFilter = THREE.LinearFilter; bt.minFilter = THREE.LinearMipmapLinearFilter; bt.generateMipmaps = true; bt.needsUpdate = true; G.uBiome.value = bt;
  }

  height(x, z) {
    const u = clamp((x + HALF) / CELL, 0, N - 1.001), v = clamp((z + HALF) / CELL, 0, N - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * N + i, h = this.h;
    return (h[k] * (1 - a) + h[k + 1] * a) * (1 - b) + (h[k + N] * (1 - a) + h[k + N + 1] * a) * b;
  }
  idx(x, z) { return clamp(Math.round((z + HALF) / CELL), 0, N - 1) * N + clamp(Math.round((x + HALF) / CELL), 0, N - 1); }
  normal(x, z, out) { const k = this.idx(x, z) * 2, a = this.nrm[k], b = this.nrm[k + 1]; return out.set(a, Math.sqrt(Math.max(.01, 1 - a * a - b * b)), b); }
  bio(x, z, c) { return this.biome[this.idx(x, z) * 4 + c] / 255; }
  isSea(x, z) { return x < -720 || Math.min(HALF - Math.abs(x), HALF - Math.abs(z)) < 190; }
  surface(x, z) { const y = this.height(x, z); if (y < -.15) return 'water'; if (this.bio(x, z, 2) > .5) return 'mud'; if (y < 3.2 && x < -600) return 'sand'; if (this.bio(x, z, 3) > .4 || this.bio(x, z, 0) < .22) return 'rock'; return 'soft'; }

  buildTerrain(scene, tex, tier) {
    const mat = this.mat = patch(new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 }), { bias: '4.5',
      u: { tA: { value: tex.albedo }, tN: { value: tex.normal } },
      v: [['#include <beginnormal_vertex>', 'vec3 objectNormal=vec3(0.0,1.0,0.0);']],
      fp: HEIGHT_GLSL + /* glsl */`
      uniform highp sampler2DArray tA,tN; uniform sampler2D uNorm; vec4 gAlb; vec4 gNr; vec3 gN; vec3 gLava; vec3 gRk;
      void lay(int l,vec2 u,vec2 dx,vec2 dy,float w,inout vec4 a,inout vec4 n){ if(w<0.012) return; vec4 c=textureGrad(tA,vec3(u,float(l)),dx,dy); c.rgb*=c.rgb; vec4 m=textureGrad(tN,vec3(u,float(l)),dx,dy);
      #if DETAIL==1
        vec2 u2=mat2(.8,.6,-.6,.8)*u*0.23; vec4 c2=textureGrad(tA,vec3(u2,float(l)),dx*0.23,dy*0.23); c.rgb=mix(c.rgb,c2.rgb*c2.rgb,0.45); m.w*=mix(1.0,c2.a+0.5,0.3);
      #endif
        float k=w*(0.25+c.a); a+=vec4(c.rgb,1.0)*k; n+=m*k; }`,
      f: [['#include <map_fragment>', /* glsl */`
        vec2 wu=wUv(vWPos.xz); vec4 nt=texture2D(uNorm,wu), bi=texture2D(uBiome,wu); gN=normalize(vec3(nt.x,sqrt(max(0.02,1.0-nt.x*nt.x-nt.y*nt.y)),nt.y));
        float mac=texture2D(uNoise,vWPos.xz*0.0031).r, mic=texture2D(uNoise,vWPos.xz*0.021).g, y=vWPos.y; float sl=1.0-gN.y+(mic-0.5)*0.10;
        float cliff=smoothstep(0.20,0.33,sl), can=bi.g, seaB=smoothstep(-560.0,-690.0,vWPos.x)*smoothstep(4.4,2.4,y+(mic-0.5)*2.0), und=smoothstep(0.35,-0.25,y);
        float wA=bi.a*(1.0-cliff*0.35), wB=nt.z*(1.0-wA), rest=(1.0-wA)*(1.0-wB); float wS=rest*max(seaB,und*smoothstep(-500.0,-700.0,vWPos.x))*(1.0-cliff); float wM=(rest-wS)*clamp(max(bi.b,und),0.0,1.0)*(1.0-cliff); float lu=(rest-wS-wM); float wR=lu*max(cliff,smoothstep(120.0,165.0,y+mic*40.0)); lu-=wR; float gr=smoothstep(0.18,0.62,bi.r*1.05+(mic-0.5)*0.9-can*0.55); float wG=lu*gr,wL=lu*(1.0-gr);
        vec2 p=vWPos.xz*0.17; vec2 dx=dFdx(p),dy=dFdy(p); vec4 a=vec4(0.0),n=vec4(0.0);
        lay(0,p,dx,dy,wG,a,n); lay(1,p*1.1,dx*1.1,dy*1.1,wL,a,n); lay(3,p*0.8,dx*0.8,dy*0.8,wS,a,n); lay(4,p,dx,dy,wM,a,n); lay(5,p*0.7,dx*0.7,dy*0.7,wA,a,n);
        float steep=wR+wB; vec3 tint=vec3(1.0);
        if(steep>0.012){ vec3 bw=pow(abs(gN),vec3(4.0)); bw/=bw.x+bw.y+bw.z; vec2 qx=vWPos.zy*0.11,qz=vWPos.xy*0.11,qy=vWPos.xz*0.11; lay(2,qy,dFdx(qy),dFdy(qy),wR*bw.y,a,n); lay(6,qy,dFdx(qy),dFdy(qy),wB*bw.y,a,n);
          vec4 a1=vec4(0.0),n1=vec4(0.0); lay(2,qx,dFdx(qx),dFdy(qx),wR*bw.x,a1,n1); lay(6,qx,dFdx(qx),dFdy(qx),wB*bw.x,a1,n1); lay(2,qz,dFdx(qz),dFdy(qz),wR*bw.z,a1,n1); lay(6,qz,dFdx(qz),dFdy(qz),wB*bw.z,a1,n1); a+=a1; n+=n1; }
        a.rgb/=max(a.a,1e-4); n/=max(a.a,1e-4); gNr=n; vec3 c=a.rgb; gRk=vec3(0.0); float rkH=0.5;
      #if DETAIL==1
        if(steep>0.08){ vec2 rdx=vec2(length(dFdx(vWPos))*0.7,0.0),rdy=vec2(0.0,length(dFdy(vWPos))*0.7); vec3 bw=abs(gN); bw.y*=0.35; bw=pow(bw,vec3(3.0)); bw/=bw.x+bw.y+bw.z; vec2 w1=vec2(0.0); float hs_=0.0; for(int k=0;k<2;k++){ float sc=k==0?0.0105:0.041; vec2 e=vec2(1.5/512.0,0.0); vec3 P=vWPos*sc; vec2 A=vec2(P.z,P.y*0.62)+float(k)*0.37,B_=vec2(P.x,P.y*0.62)+0.21,C_=P.xz;
          #define RK(u) (textureGrad(uNoise,u,rdx*sc,rdy*sc).b*0.65+textureGrad(uNoise,(u)*1.9+0.3,rdx*sc*1.9,rdy*sc*1.9).g*0.35)
          float a0=0.0,b0=0.0,c0=0.0; float g=k==0?6.0:3.2; if(bw.x>0.08){ a0=RK(A); gRk.zy-=vec2(RK(A+e.xy)-a0,RK(A+e.yx)-a0)*g*bw.x; } if(bw.z>0.08){ b0=RK(B_); gRk.xy-=vec2(RK(B_+e.xy)-b0,RK(B_+e.yx)-b0)*g*bw.z; } if(bw.y>0.08){ c0=RK(C_); gRk.xz-=vec2(RK(C_+e.xy)-c0,RK(C_+e.yx)-c0)*g*bw.y; } hs_+=(a0*bw.x+b0*bw.z+c0*bw.y)*(k==0?0.6:0.4); }
          gRk*=min(steep,1.0)*(1.0-smoothstep(900.0,2400.0,distance(vWPos,cameraPosition))*0.6); rkH=hs_; c*=mix(1.0,0.48+1.35*hs_,min(steep,1.0)); }
      #endif
        // strata in the badlands and on cliffs
        float st=y+mac*5.0+mic*1.2; vec3 band=mix(vec3(1.12,.86,.72),vec3(.92,.98,1.05),step(0.5,fract(st*0.085))); band=mix(band,vec3(1.35,1.18,.98),smoothstep(0.36,0.42,fract(st*0.21))*smoothstep(0.58,0.52,fract(st*0.21))); band=mix(band,vec3(.62,.40,.38),step(0.86,fract(st*0.137))); c*=mix(vec3(1.0),band,wB); float rs=texture2D(uNoise,vec2(st*0.021,mac*0.5)).r; c*=mix(1.0,0.62+0.80*rs,wR); c*=mix(vec3(1.0),mix(vec3(1.10,1.0,.86),vec3(.90,.97,1.06),mac),wR);
        // colour drift
        c*=mix(vec3(1.0),mix(vec3(.80,.92,.78),vec3(1.24,1.10,.80),smoothstep(0.3,0.72,mac)),wG); c*=0.82+0.36*mic; c*=mix(1.0,0.50,can*(wG+wL)); 
        { float vb=length(vWPos.xz-vec2(${VOL[0]}.0,${VOL[1]}.0)); c*=mix(vec3(.40,.37,.36),vec3(1.0),max(smoothstep(380.0,640.0,vb),wB)); }
        float snow=smoothstep(168.0,192.0,y+mic*34.0-sl*70.0)*(1.0-bi.a); c=mix(c,vec3(.80,.84,.90),snow);
        float damp_=max(smoothstep(1.1,0.0,y+mic*0.5)*0.55,uWet*0.42*(1.0-cliff*0.4)); c*=1.0-damp_*0.55; gNr.z=mix(gNr.z,0.28,damp_*0.85); gNr.w*=nt.w*(1.0-can*0.42);
        float vd=length(vWPos.xz-vec2(${VOL[0]}.0,${VOL[1]}.0)); gLava=vec3(0.0); if(vd<330.0){ float cr=1.0-abs(2.0*texture2D(uNoise,vWPos.xz*0.0062+vec2(0.0,uTime*0.0004)).r-1.0); float an=atan(vWPos.z-(${VOL[1]}.0),vWPos.x-${VOL[0]}.0); float fl=smoothstep(0.93,1.0,sin(an*3.0+sin(vd*0.03)*0.35+mac*1.5))*smoothstep(330.0,120.0,vd)*smoothstep(35.0,55.0,vd); float pool=smoothstep(33.0,25.0,vd); float k=max(max(fl*0.95,smoothstep(0.88,0.99,cr)*bi.a*smoothstep(260.0,60.0,vd)),pool); float crust=texture2D(uNoise,vWPos.xz*0.028+uTime*vec2(0.002,0.001)).r; k*=smoothstep(0.62-pool*0.2,0.40,crust+0.12*mic); vec2 lf_=vWPos.xz+vec2(texture2D(uNoise,vWPos.xz*0.03).g,texture2D(uNoise,vWPos.xz*0.03+0.5).g)*7.0+uTime*vec2(0.10,0.05)*(0.3+pool); float pa=texture2D(uNoise,lf_*0.016).a,pb=texture2D(uNoise,lf_*0.047+0.3).a,gr_=texture2D(uNoise,lf_*0.19).g; float seam=smoothstep(0.52,0.72,pa+gr_*0.12),fine=smoothstep(0.52,0.74,pb+gr_*0.12); float heat=clamp(seam*0.85+fine*0.35+pool*0.10,0.0,1.0)*smoothstep(0.35,0.95,k); float pulse=0.85+0.25*sin(uTime*0.8+mac*20.0);
          gLava=mix(vec3(.10,.010,.002),mix(vec3(2.2,.26,.02),vec3(6.0,2.1,.35),heat*heat),heat)*k*pulse*(0.12+1.1*heat); c=mix(c,vec3(.030,.026,.026)*(0.5+1.3*gr_)*(1.2-heat),smoothstep(0.1,0.5,k)); gNr.z=mix(gNr.z,0.42,k*0.7); { float wide=smoothstep(0.55,1.0,sin(an*3.0+sin(vd*0.03)*0.35+mac*1.5))*smoothstep(330.0,120.0,vd)*smoothstep(25.0,55.0,vd)+smoothstep(75.0,28.0,vd); c*=1.0+0.25*bi.a; gLava+=c*vec3(3.4,.80,.14)*wide*wide*0.075*pulse*(0.4+gNr.w*0.6)*(0.8+0.5*uNight); } }
        diffuseColor.rgb=c;`],
      ['#include <roughnessmap_fragment>', 'float roughnessFactor=gNr.z;'],
      ['#include <normal_fragment_maps>', `vec2 dn=(gNr.xy*2.0-1.0)*1.15; vec3 T=normalize(cross(vec3(0.0,0.0,1.0),gN)); T=normalize(vec3(gN.y,-gN.x,0.0)); vec3 Bt=cross(T,gN); vec3 wn=normalize(gN+T*dn.x+Bt*dn.y+gRk*1.5); normal=normalize((viewMatrix*vec4(wn,0.0)).xyz);`],
      ['#include <aomap_fragment>', `reflectedLight.indirectDiffuse*=gNr.w; reflectedLight.directDiffuse*=mix(1.0,gNr.w,0.35); reflectedLight.indirectSpecular*=gNr.w; reflectedLight.directSpecular*=gNr.w;
      #if DETAIL==1
        vec3 vw_=normalize(cameraPosition-vWPos); reflectedLight.indirectSpecular+=skyRef(vw_,normalize(mix(gN,wn,0.55)),gNr.z,0.03)*gNr.w*(1.0-bi.g*0.7)*2.2;
        if(vWPos.y<0.25){ vec2 cq=vWPos.xz*0.085; float c1=texture2D(uNoise,cq+vec2(uTime*0.011,uTime*0.007)).a,c2=texture2D(uNoise,cq*1.31-vec2(uTime*0.009,-uTime*0.012)+0.37).a; float cs=pow(clamp(min(c1,c2)*1.9,0.0,1.0),2.6); reflectedLight.directDiffuse*=1.0+cs*4.2*smoothstep(0.1,-0.5,vWPos.y)*smoothstep(-7.0,-1.0,vWPos.y); }
      #endif`],
      ['#include <emissivemap_fragment>', 'totalEmissiveRadiance+=gLava;']],
    });
    mat.defines = { ...mat.defines, DETAIL: tier.detail };
    const CH = 16, S = 64; this.chunks = [];
    const idxCache = {}, mkIdx = n => { if (idxCache[n]) return idxCache[n]; const a = [], w = n + 1; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * w + i; if ((i + j) & 1) a.push(k, k + w, k + 1, k + 1, k + w, k + w + 1); else a.push(k, k + w, k + w + 1, k, k + w + 1, k + 1); }
      const b = w * w, ring = []; for (let i = 0; i < n; i++) ring.push(i); for (let i = 0; i < n; i++) ring.push(i * w + n); for (let i = n; i > 0; i--) ring.push(n * w + i); for (let i = n; i > 0; i--) ring.push(i * w); const m = ring.length; for (let i = 0; i < m; i++) { const p = ring[i], q = ring[(i + 1) % m]; a.push(p, q, b + i, q, b + (i + 1) % m, b + i); } return idxCache[n] = { ring, attr: new THREE.BufferAttribute(new Uint16Array(a), 1) }; };
    for (let cj = 0; cj < CH; cj++) for (let ci = 0; ci < CH; ci++) {
      const lods = [], x0 = ci * S * CELL - HALF, z0 = cj * S * CELL - HALF; let lo = 1e9, hi = -1e9;
      for (const st of [1, 2, 4, 8]) {
        const n = S / st, w = n + 1, { ring, attr } = mkIdx(n), P = new Float32Array((w * w + ring.length) * 3);
        for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) { const gi = Math.min(ci * S + i * st, N - 1), gj = Math.min(cj * S + j * st, N - 1), y = this.h[gj * N + gi], k = (j * w + i) * 3; P[k] = i * st * CELL; P[k + 1] = y; P[k + 2] = j * st * CELL; if (y < lo) lo = y; if (y > hi) hi = y; }
        ring.forEach((q, i) => { const k = (w * w + i) * 3; P[k] = P[q * 3]; P[k + 1] = P[q * 3 + 1] - st * 2.2; P[k + 2] = P[q * 3 + 2]; });
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setIndex(attr); lods.push(g);
      }
      const m = new THREE.Mesh(lods[2], mat); m.position.set(x0, 0, z0); m.receiveShadow = true; m.castShadow = false; m.matrixAutoUpdate = false; m.updateMatrix();
      const s = new THREE.Sphere(new THREE.Vector3(80, (lo + hi) / 2, 80), Math.hypot(114, (hi - lo) / 2 + 8)); lods.forEach(g => g.boundingSphere = s); m.userData = { lods, cx: x0 + 80, cz: z0 + 80 }; scene.add(m); this.chunks.push(m);
    }
  }
  updateTerrain(cam, k) { for (const c of this.chunks) { const u = c.userData, d = Math.hypot(cam.x - u.cx, cam.z - u.cz) / k; const l = d < 210 ? 0 : d < 430 ? 1 : d < 800 ? 2 : 3; if (c.geometry !== u.lods[l]) c.geometry = u.lods[l]; c.castShadow = d < 260; } }

  buildWater(scene, tex, tier) {
    // radial grid that follows the camera
    const P = [], I = [], seg = 96, rings = 70; P.push(0, 0, 0);
    for (let r = 1; r <= rings; r++) { const R = r * .7 + Math.pow(r / rings, 5) * 5200; for (let s = 0; s < seg; s++) { const a = s / seg * Math.PI * 2; P.push(Math.cos(a) * R, 0, Math.sin(a) * R); } }
    for (let s = 0; s < seg; s++) I.push(0, 1 + (s + 1) % seg, 1 + s);
    for (let r = 0; r < rings - 1; r++) for (let s = 0; s < seg; s++) { const a = 1 + r * seg + s, b = 1 + r * seg + (s + 1) % seg; I.push(a, b, a + seg, b, b + seg, a + seg); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I);
    this.reflU = { tR: { value: null }, uRefl: { value: 0 }, uVP: { value: new THREE.Matrix4() } };
    const m = new THREE.ShaderMaterial({ transparent: true, fog: false, defines: { ...DEF.d }, uniforms: { ...G, tW: { value: tex.waves }, ...this.reflU },
      vertexShader: `precision highp sampler2D; uniform float uTime; uniform vec4 uWorld; varying vec3 vW;
        void main(){ vec3 p=(modelMatrix*vec4(position,1.0)).xyz; float sea=smoothstep(-640.0,-900.0,p.x)+smoothstep(1120.0,1260.0,max(abs(p.x),abs(p.z))); sea=min(sea,1.0); float d=length(position.xz); float k=sea*smoothstep(900.0,100.0,d);
          p.y+=k*(sin(p.x*0.09+uTime*0.9)*0.28+sin(p.x*0.051+p.z*0.07+uTime*0.7)*0.24+sin(p.z*0.16-p.x*0.05+uTime*1.3)*0.10); vW=p; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.0); }`,
      fragmentShader: COMMON + HEIGHT_GLSL + /* glsl */`varying vec3 vW; uniform sampler2D tW,tR; uniform float uRefl; uniform mat4 uVP;
        void main(){ vec3 V=vW-cameraPosition; float dist=length(V); V/=dist; bool below=cameraPosition.y<vW.y;
          float gd=max(abs(vW.x),abs(vW.z)); float bed=gd<uWorld.w-3.0?hAt(vW.xz):-16.0; float dep=vW.y-bed; float sea=clamp(smoothstep(-640.0,-880.0,vW.x)+step(uWorld.w-160.0,gd),0.0,1.0);
          vec2 p=vW.xz; vec2 fl=vec2(-0.25,0.12)*uTime*(1.0-sea*0.4); vec2 n=(texture2D(tW,p*0.05+fl*0.05).rg-0.5)+(texture2D(tW,p*0.013-fl.yx*0.022+0.3).rg-0.5)*(0.6+sea)+(texture2D(tW,p*0.17+fl.yx*0.12).rg-0.5)*0.6*smoothstep(90.0,10.0,dist);
          float rain=uWet*step(0.01,uFog.z); n*=(0.30+0.42*sea+rain*0.25)*mix(1.0,0.4,smoothstep(100.0,900.0,dist)); vec3 N=normalize(vec3(-n.x,1.0,-n.y)); if(below)N=-N;
          vec2 pq=p-uPlayer.xz; float pd=length(pq),pw=max(uPlayer.w,0.3),wake=uPlayer.y<1.2?smoothstep(pw*9.0,pw*0.8,pd)*smoothstep(pw*0.5,pw*1.1,pd):0.0; if(!below&&wake>0.0){ vec2 dr=pq/max(pd,0.01); float w1=cos(pd*4.2/sqrt(pw)-uTime*5.0),w2=cos(pd*7.9/sqrt(pw)-uTime*7.3+1.0); N=normalize(N+vec3(dr.x,0.0,dr.y)*(w1*0.13+w2*0.06)*wake*(0.25+uFog.w)); }
          float ph=0.0,brk=0.0; if(sea>0.01&&dep<6.0){ float ws=texture2D(uNoise,p*0.011).r; ph=fract(dep*0.42+uTime*0.13+ws*1.3); brk=sea*smoothstep(3.4,1.6,dep)*smoothstep(0.02,0.35,dep); float fr=smoothstep(0.90,1.0,ph); vec2 up_=vec2(hAt(p+vec2(1.5,0.0))-bed,hAt(p+vec2(0.0,1.5))-bed); up_/=max(length(up_),0.01); if(!below) N=normalize(N+vec3(up_.x,0.0,up_.y)*brk*(fr*1.1-smoothstep(0.75,0.92,ph)*(1.0-fr)*0.5)); }
          float f=0.02+0.98*pow(1.0-max(dot(-V,N),0.0),5.0); vec3 R=reflect(V,N); R.y=abs(R.y)+0.01; R=normalize(R);
          vec3 sky=skyBase(R); vec2 cp=R.xz/(R.y+0.10)*0.115+uCloud.yz; float cn=texture2D(uNoise,cp).r*0.7+texture2D(uNoise,cp*2.7+0.3).r*0.3; sky=mix(sky,(uHor*0.75+uSunCol*0.12),smoothstep(1.0-uCloud.x,1.25-uCloud.x,cn)*0.8*smoothstep(0.02,0.2,R.y));
          if(uRefl>0.5&&!below){ vec4 q=uVP*vec4(vW,1.0); vec2 u=q.xy/q.w*0.5+0.5+N.xz*vec2(0.10,0.16); vec4 r=texture2D(tR,clamp(u,0.002,0.998)); sky=mix(sky,r.rgb,0.94); } if(!below) sky*=mix(1.0,0.55,uFog.z);
          else if(uRefl<0.5&&!below){ sky*=mix(0.5,1.0,smoothstep(0.0,0.22,R.y+sea)); }
          float cs=cloudShadow(vW)*farShadow(vW,1.0); if(uFog.z>0.05&&dist<70.0&&!below){ vec2 rq=vW.xz*1.6; vec2 rn=vec2(0.0); for(int i=0;i<2;i++){ vec2 g=floor(rq)+float(i)*37.0,f=fract(rq)-0.5; float h=h21(g); float t=fract(uTime*(0.9+h*0.5)+h*7.0); vec2 o=f-(vec2(h21(g+3.1),h21(g+7.7))-0.5)*0.6; float r=length(o); rn+=o/max(r,0.02)*sin((r-t*0.45)*38.0)*smoothstep(0.10,0.0,abs(r-t*0.45))*(1.0-t); rq=rq*1.7+5.3; } N=normalize(N+vec3(rn.x,0.0,rn.y)*0.45*uFog.z*smoothstep(70.0,15.0,dist)); f=0.02+0.98*pow(1.0-max(dot(-V,N),0.0),5.0); } float ndl=max(dot(uSunDir,vec3(0,1,0)),0.0);
          float wet=texture2D(uBiome,wUv(vW.xz)).b*step(gd,uWorld.w-4.0); float swamp=smoothstep(200.0,120.0,length((vW.xz-vec2(390.0,730.0))*vec2(.85,1.0)));
          vec3 deep=mix(mix(vec3(.012,.050,.050),vec3(.008,.055,.085),sea),vec3(.030,.036,.014),swamp); vec3 lightIn=uSunCol*ndl*cs*0.35+mix(uZen,uHor,0.4)*1.1; float path=max(dep,0.0)/max(-V.y,0.18);
          vec3 body=deep*lightIn*(1.0+smoothstep(4.0,0.0,dep)*1.3); float al=1.0-exp(-path*mix(mix(0.42,0.26,sea),1.2,swamp)); if(below){ al=0.55; body=uHor*0.5; }
          // foam
          vec2 fp_=p+n*1.4; float l1=texture2D(uNoise,fp_*0.055+uTime*0.004).a,l2=texture2D(uNoise,fp_*0.021-uTime*0.003+0.4).a,l3=texture2D(uNoise,fp_*0.16+uTime*0.01).g; float lace=clamp(max(l1*1.35,l2*1.15)*0.85+l3*0.30-0.05,0.0,1.0); float ft=texture2D(uNoise,p*0.06-uTime*0.01).r;
          float cov_=smoothstep(0.35,0.0,dep)*mix(0.34,0.62,sea)+brk*max(smoothstep(0.80,1.0,ph)*1.0,smoothstep(0.62,0.0,ph)*0.62); cov_+=sea*smoothstep(0.60,0.80,ft)*0.40*smoothstep(3.0,9.0,dep);
          if(uPlayer.y<1.0&&dep>0.1) cov_+=smoothstep(pw*2.4,pw*0.6,pd)*(0.10+0.34*uFog.w)*smoothstep(0.35,0.75,l3+0.05);
          float foam=smoothstep(1.05-cov_,1.50-cov_,lace+0.12)*step(0.02,cov_);
          foam=clamp(foam,0.0,1.0);
          vec3 H=normalize(uSunDir-V); float sp=pow(max(dot(N,H),0.0),mix(900.0,260.0,smoothstep(20.0,500.0,dist))); vec3 spec=uSunCol*sp*cs*mix(5.0,1.8,smoothstep(20.0,500.0,dist))*(0.3+0.7*f)*(1.0-uCloud.x*0.5);
          f=min(f,0.92)*smoothstep(0.0,0.12,dep); vec3 c=mix(body,sky,f); c=mix(c,(uSunCol*ndl*cs*0.30+mix(uZen,uHor,0.6)*0.8)*0.85,foam*0.8)+spec; al=max(max(al,f),max(foam*0.85,min(1.0,sp*2.0))); al*=smoothstep(-0.02,0.10,dep);
          c=applyFog(c,vW); gl_FragColor=vec4(c,al); }` });
    m.side = THREE.DoubleSide; this.water = new THREE.Mesh(g, m); this.water.frustumCulled = false; this.water.renderOrder = 10; scene.add(this.water);
    this.reflT = tier.refl ? new THREE.WebGLRenderTarget(tier.refl, tier.refl, { type: THREE.HalfFloatType }) : null; this.reflCam = new THREE.PerspectiveCamera();
  }
  /** Mirror render for lakes, rivers and sea. hide = objects left out of the reflection. */
  renderReflection(r, scene, cam, hide) {
    if (!this.reflT) { this.reflU.uRefl.value = 0; return; }
    const c = this.reflCam, d = _v.set(0, 0, -1).applyQuaternion(cam.quaternion); if (cam.position.y < .3) return;
    c.projectionMatrix.copy(cam.projectionMatrix); c.position.copy(cam.position); c.position.y *= -1; _t.copy(c.position); _t.x += d.x; _t.y -= d.y; _t.z += d.z; c.up.set(0, 1, 0); c.lookAt(_t); c.near = cam.near; c.far = cam.far; c.updateMatrixWorld(); c.matrixWorldInverse.copy(c.matrixWorld).invert();
    this.reflU.uVP.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
    // oblique near plane at the water line
    const pl = _p.set(_v.set(0, 1, 0), .12).applyMatrix4(c.matrixWorldInverse), q = _q4, P = c.projectionMatrix, e = P.elements, cl = _c4.set(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant);
    q.x = (Math.sign(cl.x) + e[8]) / e[0]; q.y = (Math.sign(cl.y) + e[9]) / e[5]; q.z = -1; q.w = (1 + e[10]) / e[14]; cl.multiplyScalar(2 / cl.dot(q)); e[2] = cl.x; e[6] = cl.y; e[10] = cl.z + 1; e[14] = cl.w; c.projectionMatrixInverse.copy(P).invert();
    const vis = hide.map(o => o.visible); hide.forEach(o => o.visible = false); this.water.visible = false; const au = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false;
    r.setRenderTarget(this.reflT); r.clear(); r.render(scene, c); r.shadowMap.autoUpdate = au; this.water.visible = true; hide.forEach((o, i) => o.visible = vis[i]);
    this.reflU.tR.value = this.reflT.texture; this.reflU.uRefl.value = 1;
  }
}
const _v = new THREE.Vector3(), _t = new THREE.Vector3(), _p = new THREE.Plane(), _q4 = new THREE.Vector4(), _c4 = new THREE.Vector4();
