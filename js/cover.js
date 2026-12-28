// Places to hide: fern thickets, hollow redwood logs and rock dens. Handles where they stand, how they look and who fits inside.
import * as THREE from 'three';
import { clamp, lerp, smooth, rng, noise, fbm } from './util.js';
import { B, L, CLEAR3 } from './flora.js';
import { HALF } from './world.js';

const CELL = 60, V = (x, y, z) => new THREE.Vector3(x, y, z);
export const COVER_NAME = { thicket: 'Thicket', log: 'Hollow log', den: 'Den' };

export class Cover {
  constructor(scene, world, flora, tier) {
    Object.assign(this, { scene, world, flora, tier }); this.list = []; this.grid = new Map(); this.at = V(1e9, 0, 0); this.place(); this.wear(); this.meshes();
  }
  add(s) { s.id = this.list.length; this.list.push(s); const k = Math.floor(s.x / CELL) + ',' + Math.floor(s.z / CELL); (this.grid.get(k) || this.grid.set(k, []).get(k)).push(s); }
  *near(x, z, R) { const a = Math.floor((x - R) / CELL), b = Math.floor((x + R) / CELL), c = Math.floor((z - R) / CELL), d = Math.floor((z + R) / CELL); for (let i = a; i <= b; i++) for (let j = c; j <= d; j++) for (const s of this.grid.get(i + ',' + j) || []) { const q = Math.hypot(s.x - x, s.z - z); if (q < R) yield [q, s]; } }
  free(x, z, gap) { for (const [q, s] of this.near(x, z, gap + 9)) if (q < gap + s.r) return false; return true; }
  clearOfTrees(x, z, R) { let ok = true; this.flora.near(x, z, R + 2, (k, tx, ty, tz, s, kd, d2) => { const T = this.flora.types[kd]; if (T.H > 3.5 && Math.sqrt(d2) < R + T.trunk * s) ok = false; }); if (ok) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const q of this.flora.rockGrid.get(Math.floor(x / 40) + i + ',' + (Math.floor(z / 40) + j)) || []) if (Math.hypot(q[0] - x, q[1] - z) < R + q[2]) ok = false; return ok; }
  place() {
    const w = this.world, r = rng(91), E = HALF - 175, pt = () => [(r() - .5) * 2 * E, (r() - .5) * 2 * E], ok = (x, z, lo, hi, up, lush) => { const y = w.height(x, z); if (y < lo || y > hi || w.inArena(x, z, 34) || w.bio(x, z, 0) < lush) return false; const k = w.idx(x, z); return Math.sqrt(Math.max(0, 1 - w.nrm[k * 2] ** 2 - w.nrm[k * 2 + 1] ** 2)) > up; };
    let n = 0; for (let i = 0; i < 26000 && n < 135; i++) { const [x, z] = pt(), s = lerp(.8, 1.4, r()); if (!ok(x, z, 1.0, 120, .955, .22) || !this.free(x, z, 95) || !this.clearOfTrees(x, z, 6.4 * s)) continue; let a = r() * 6.283, best = -1; for (let k = 0; k < 10; k++) { const b = k * .628, hx = x + Math.cos(b) * 9 * s, hz = z + Math.sin(b) * 9 * s, d = -Math.abs(w.height(hx, hz) - w.height(x, z)) + r() * .5 - (w.height(hx, hz) < .3 ? 9 : 0) - (this.clearOfTrees(hx, hz, 1.5) ? 0 : 5); if (d > best || !k) { best = d; a = b; } } this.add({ k: 'den', x, z, y: w.height(x, z), a, s, r: 5.3 * s, max: 2.35 * s, v: n % 3 }); n++; }
    n = 0; for (let i = 0; i < 30000 && n < 230; i++) { const [x, z] = pt(), s = lerp(.8, 1.3, r()), H = 7.5 * s; if (!ok(x, z, .8, 100, .94, .42) || !this.free(x, z, 42)) continue; let a = -1; for (let k = 0; k < 8 && a < 0; k++) { const b = r() * 6.283, c = Math.cos(b), q = Math.sin(b), y = w.height(x, z); let bad = 0; for (let t = -1.35; t <= 1.36; t += .27) { const px = x + c * H * t, pz = z + q * H * t; if (Math.abs(w.height(px, pz) - lerp(w.height(x - c * H, z - q * H), w.height(x + c * H, z + q * H), t * .5 + .5)) > .45 || !this.clearOfTrees(px, pz, 1.9 * s)) bad = 1; } if (!bad && Math.abs(w.height(x + c * H, z + q * H) - w.height(x - c * H, z - q * H)) < 4) a = b; } if (a < 0) continue; this.add({ k: 'log', x, z, y: w.height(x, z), a, s, r: H + 1, L: H, R: 1.62 * s, max: 1.22 * s, v: n % 2 }); n++; }
    n = 0; for (let i = 0; i < 40000 && n < 1050; i++) { const [x, z] = pt(), s = lerp(.75, 1.35, r()); if (!ok(x, z, .5, 95, .90, .40) || !this.free(x, z, 17)) continue; const c = noise(x * .012, z * .012); if (r() > .35 + c) continue; this.add({ k: 'thicket', x, z, y: w.height(x, z), s, r: lerp(3.6, 6.2, r()) * s, max: 1.85 * s, seed: i }); n++; }
  }

  /** bare earth where feet have worn the grass away */
  wear() { const w = this.world, N = Math.sqrt(w.biome.length / 4), C = HALF * 2 / N, dab = (x, z, R, v) => { for (let j = Math.floor((z - R + HALF) / C); j <= Math.ceil((z + R + HALF) / C); j++) for (let i = Math.floor((x - R + HALF) / C); i <= Math.ceil((x + R + HALF) / C); i++) { const d = Math.hypot(i * C - HALF - x, j * C - HALF - z), k = (j * N + i) * 4; if (d < R) w.biome[k] = Math.min(w.biome[k], lerp(v, w.biome[k], clamp(d / R) ** 3)); } }; for (const s of this.list) if (s.k === 'den') { dab(s.x, s.z, 4.6 * s.s, 25); dab(s.x + Math.cos(s.a) * 5 * s.s, s.z + Math.sin(s.a) * 5 * s.s, 3, 60); } else if (s.k === 'log') for (let t = -1; t <= 1; t += .2) dab(s.x + Math.cos(s.a) * s.L * t, s.z + Math.sin(s.a) * s.L * t, 2.6, 45); w.biomeTex.needsUpdate = true; }

  // ---------- looks ----------
  meshes() {
    const f = this.flora, t = this.tier, dyn = (g, m, cap, cast = true, dm) => { const q = new THREE.InstancedMesh(g, m, cap); q.count = 0; q.frustumCulled = false; q.castShadow = cast; q.receiveShadow = true; if (dm) q.customDepthMaterial = dm; this.scene.add(q); return q; };
    // tall arching ferns with horsetail spears through them
    const b = new B(71); for (let i = 0; i < 13; i++) { const a = i * 2.39996, q = i / 13; b.strip([Math.cos(a) * .10, .02, Math.sin(a) * .10], V(Math.cos(a), lerp(.9, 3.2, q), Math.sin(a)), 1.25 * (.8 + b.r() * .45), .46, L.fern, 5, 2.0, [0, -.9, 0], .7, .62 + q * .38, 0, .6); }
    for (let i = 0; i < 5; i++) { const a = b.r() * 6.28, d = .15 + b.r() * .4, x = Math.cos(a) * d, z = Math.sin(a) * d; for (const o of [0, 1.57]) b.strip([x, 0, z], V(Math.cos(a + o) * .05, 1, Math.sin(a + o) * .05), 1.15 + b.r() * .5, .30, L.horsetail, 3, .05, [0, -.9, 0], .5, .85, o, .5); }
    const lm = f.leafMat(); if (t.detail) lm.defines.SHEEN = '.05'; lm.defines.FADE = 'clamp((230.0-cd)/22.0,0.0,1.0)*clearView((instanceMatrix*vec4(position,1.0)).xyz,0.18+uPlayer.w*0.5)'; this.fern = dyn(b.geo(), lm, 2600, !!t.detail, f.depthMat());
    const bark = f.leafMat(); if (t.detail) bark.defines.BARK = 1; bark.defines.FADE = 'clamp((300.0-cd)/22.0,0.0,1.0)*clearView((instanceMatrix*vec4(position,1.0)).xyz,0.25+uPlayer.w*0.6)*smoothstep(1.4,5.5,distance((instanceMatrix*vec4(position,1.0)).xyz,cameraPosition))'; this.logs = [0, 1].map(v => dyn(this.logGeo(v), bark, 40, true, f.depthMat())); this.dens = [0, 1, 2].map(v => dyn(denGeo(v, t.detail ? .23 : .34), f.denMat, 24));
  }
  /** a fallen trunk, open at both ends: bark outside, dark heartwood inside, moss and ferns along the top */
  logGeo(v) {
    const b = new B(50 + v), r = b.r, N = 22, S = 26, Lh = 7.5, ph = v * 2.1, rad = (x, a, o) => (o ? 1.62 : 1.30) * (1 + .05 * Math.sin(a * 3 + ph) + .035 * Math.sin(a * 7 + x * .9 + ph) + .05 * Math.sin(x * .55 + ph) + (o ? .05 * Math.sin(a * 13 + Math.sin(x) * .8) : 0) + .012 * x), end = a => .75 * (noise(a * 1.7 + v * 9, 3.1) + .5 * noise(a * 5 + v, 7)), base = .98;
    for (const o of [1, 0]) { let prev = -1; for (let i = 0; i <= N; i++) { const s = this.p0 = b.p.length / 3; for (let k = 0; k <= S; k++) { const a = k / S * 6.2832, u = i / N * 2 - 1, x = u * (Lh + (u > 0 ? end(Math.cos(a) * 2) : end(Math.sin(a) * 2 + 5))), q = rad(x, a, o), y = Math.sin(a), z = Math.cos(a), dk = o ? .72 + .28 * clamp(y * .5 + .7) : lerp(.30, .85, Math.pow(Math.abs(u), 5)); b.v(x, base + y * q, z * q, 0, o ? y : -y, o ? z : -z, k / S * 5, x * .22, L.bark, 0, dk, o ? -1 : -2); } if (prev >= 0) for (let k = 0; k < S; k++) { const A = prev + k, C = s + k; o ? b.i.push(A, A + 1, C, A + 1, C + 1, C) : b.i.push(A, C, A + 1, A + 1, C, C + 1); } prev = s; } }
    const row = S + 1, inn = (N + 1) * row; for (const [i, d] of [[0, -1], [N, 1]]) for (let k = 0; k < S; k++) { const o0 = i * row + k, i0 = inn + i * row + k, q = [o0, o0 + 1, i0, i0 + 1].map(j => b.v(b.p[j * 3], b.p[j * 3 + 1], b.p[j * 3 + 2], d, 0, 0, b.p[j * 3 + 2] * .4, b.p[j * 3 + 1] * .4, L.bark, 0, .95, -3)); d > 0 ? b.i.push(q[0], q[1], q[2], q[1], q[3], q[2]) : b.i.push(q[0], q[2], q[1], q[1], q[2], q[3]); }
    for (let i = 0; i < 26; i++) { const x = lerp(-Lh * .92, Lh * .92, r()), a = 1.57 + (r() - .5) * 1.5, q = rad(x, a, 1), y = base + Math.sin(a) * q, z = Math.cos(a) * q, d = r() * 6.28; b.strip([x, y - .03, z], V(Math.cos(d), .75, Math.sin(d)), .5 + r() * .55, .26, i % 3 ? L.fern : L.moss, 3, 1.9, [x, y - 1, z], .5, .9, 0, .6); }
    for (let i = 0; i < 3; i++) { const x = lerp(-4, 5, r()), a = .5 + r() * 2.1, q = 1.6; b.tube([[x, base + Math.sin(a) * q * .85, Math.cos(a) * q * .85, .20], [x + .4, base + Math.sin(a) * (q + .7), Math.cos(a) * (q + .7), .13], [x + .7, base + Math.sin(a) * (q + 1.3), Math.cos(a) * (q + 1.2), .05]], 7, L.bark, () => 0, .4, () => .9); }
    return b.geo();
  }
  update(p) {
    if ((p.x - this.at.x) ** 2 + (p.z - this.at.z) ** 2 < 100) return; this.at.copy(p); const o = this.o ||= new THREE.Object3D(), w = this.world, R = this.tier.detail ? 235 : 105; let n = 0; const ln = [0, 0], dn = [0, 0, 0], up = V(0, 1, 0), nv = V(0, 1, 0), q0 = new THREE.Quaternion(), put = (m, i) => { o.updateMatrix(); m.setMatrixAt(i, o.matrix); };
    const L_ = [...this.near(p.x, p.z, R + 60)].sort((a, b) => a[0] - b[0]);
    for (const [d, s] of L_) {
      if (s.k === 'den') { const m = this.dens[s.v]; if (dn[s.v] >= 24) continue; o.position.set(s.x, s.y - .35 * s.s, s.z); o.rotation.set(0, -s.a, 0); o.scale.setScalar(s.s); put(m, dn[s.v]++); }
      else if (s.k === 'log') { const m = this.logs[s.v]; if (ln[s.v] >= 40) continue; const c = Math.cos(s.a) * s.L, z = Math.sin(s.a) * s.L, y0 = w.height(s.x - c, s.z - z), y1 = w.height(s.x + c, s.z + z); o.position.set(s.x, (y0 + y1) / 2 - .02, s.z); o.rotation.order = 'YZX'; o.rotation.set(0, -s.a, Math.atan2(y1 - y0, s.L * 2)); o.scale.setScalar(s.s); put(m, ln[s.v]++); o.rotation.order = 'XYZ'; }
      else if (d < R) { const r = rng(s.seed), c = Math.round((d < 110 ? 2.0 : 1.1) * s.r * s.r * (this.tier.detail ? .62 : .24)); for (let i = 0; i < c && n < 2600; i++) { const a = i * 2.39996 + r(), q = Math.sqrt((i + .5) / c) * s.r, x = s.x + Math.cos(a) * q, z = s.z + Math.sin(a) * q, y = w.height(x, z); if (y < -.1) continue; const e = 1 - .38 * Math.pow(q / s.r, 3); w.normal(x, z, nv); o.position.set(x, y - .05, z); o.quaternion.setFromUnitVectors(up, nv.lerp(up, .5).normalize()).multiply(q0.setFromAxisAngle(up, r() * 6.28)); o.scale.set(1.35 * s.s * e * (.8 + r() * .4), 1.75 * s.s * e * (.8 + r() * .45), 1.35 * s.s * e * (.8 + r() * .4)); put(this.fern, n++); } }
    }
    const fin = (m, c) => { m.count = c; m.instanceMatrix.needsUpdate = true; }; fin(this.fern, n); this.logs.forEach((m, i) => fin(m, ln[i])); this.dens.forEach((m, i) => fin(m, dn[i]));
  }

  // ---------- rules ----------
  /** height of an animal's back, the measure for what fits where */
  static size(c) { return c.sp.hip * c.scale; }
  /** keeps bodies out of rock and wood, and notes who is inside; returns the shelter the animal is in */
  /** How high the camera has to be to clear logs, dens and boulders at this spot, eased in from a few metres away. */
  over(x, z, y, skip) {
    let o = -1e9; for (const [, s] of this.near(x, z, 16)) { if (s.k === 'thicket' || s === skip) continue; const ca = Math.cos(s.a), sa = Math.sin(s.a), dx = x - s.x, dz = z - s.z, u = Math.abs(dx * ca + dz * sa), v = Math.abs(-dx * sa + dz * ca); const d = s.k === 'den' ? Math.hypot(u, v) - 4.9 * s.s : Math.max(u - s.L, v - s.R * 1.05), H = s.k === 'den' ? s.y + 4.7 * s.s : s.y + s.R * 2.1; if (d < 2.2) o = Math.max(o, lerp(H + .9, y - .01, smooth(0, 2.2, d))); }
    const g = this.flora?.rockGrid; if (g) { const ci = Math.floor(x / 40), cj = Math.floor(z / 40); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const q of g.get((ci + i) + ',' + (cj + j)) || []) { const d = Math.hypot(x - q[0], z - q[1]) - q[2] * .95; if (d < 1.6 && q[3] < y + 6) o = Math.max(o, lerp(q[3] + .7, y - .01, smooth(0, 1.6, d))); } }
    return o;
  }
  solve(c) {
    const h = Cover.size(c), r = c.r * .8; let inn = null;
    for (const [d, s] of this.near(c.x, c.z, 14 + r)) {
      if (s.k === 'thicket' || c.y > s.y + 4.4 * s.s) continue; const ca = Math.cos(s.a), sa = Math.sin(s.a), dx = c.x - s.x, dz = c.z - s.z; let u = dx * ca + dz * sa, v = -dx * sa + dz * ca; const u0 = u, v0 = v, fits = h <= s.max;
      if (s.k === 'den') { const Ro = 4.9 * s.s, Ri = 3.35 * s.s, w = 1.55 * s.s, q = Math.hypot(u, v); if (q > Ro + r) continue;
        if (fits && u > 1.2 * s.s && Math.abs(v) < w + .5) { v = clamp(v, -Math.max(.15, w - r * .5), Math.max(.15, w - r * .5)); if (q < 4.3 * s.s) inn = s; }
        else if (fits && q < (Ri + Ro) / 2) { const m = Math.max(.3, Ri - r * .7); if (q > m) { u *= m / q; v *= m / q; } inn = s; }
        else { const R = Ro + r * .6; if (q < R) { u *= R / (q || 1); v *= R / (q || 1); } } }
      else { const H = s.L; if (Math.abs(u) > H + (fits ? 0 : r)) continue; if (fits && Math.abs(v) < 1.45 * s.s) { const m = Math.max(.12, .95 * s.s - r * .7); v = clamp(v, -m, m); if (Math.abs(u) < H - .3) inn = s; } else { const R = s.R * 1.02 + r * .55; if (Math.abs(v) < R) { const over = c.sp.mass * c.massK() > 9000 ? .35 : 1; v += (Math.sign(v || 1) * R - v) * over; if (!fits) c.v *= .97; } } }
      if (u !== u0 || v !== v0) { c.x = s.x + u * ca - v * sa; c.z = s.z + u * sa + v * ca; }
    }
    c.den = inn; return inn;
  }
  /** thicket the animal is standing in, if it is low enough to vanish there */
  bush(c, low) { let b = null; for (const [d, s] of this.near(c.x, c.z, 9)) if (s.k === 'thicket' && d < s.r * .96 && Cover.size(c) * (low ? .82 : 1.05) < s.max * (d < s.r * .7 ? 1 : .85)) b = s; return b; }
  usable(c, s) { return Cover.size(c) * (s.k === 'thicket' ? .82 : 1) <= s.max; }
  /** closest place this animal could use; `solid` skips thickets, `from` avoids running toward danger */
  best(c, R, solid, from) { let b = null, bd = 1e9; for (const [d, s] of this.near(c.x, c.z, R)) { if ((solid && s.k === 'thicket') || !this.usable(c, s)) continue; let q = d; if (from) { const t = Math.hypot(s.x - from.x, s.z - from.z); if (t < d * .85) continue; q += Math.max(0, 25 - t); } if (q < bd) { bd = q; b = s; } } return b; }
  /** where to walk to get in: first the mouth, then the middle */
  way(c, s) { if (s.k === 'thicket') return [s.x, s.z]; const ca = Math.cos(s.a), sa = Math.sin(s.a), u = (c.x - s.x) * ca + (c.z - s.z) * sa, v = -(c.x - s.x) * sa + (c.z - s.z) * ca, e = s.k === 'den' ? 6.6 * s.s : (Math.sign(u) || 1) * (s.L + 2.2); if (c.den === s || (Math.abs(v) < 1.1 * s.s && (s.k === 'den' ? u > 2 * s.s : true))) return s.k === 'den' ? [s.x - ca * .4, s.z - sa * .4] : [s.x, s.z]; if (s.k === 'den' && u < 2) { const o = Math.sign(v) || 1; return [s.x + ca * 2 - sa * o * 7.4 * s.s, s.z + sa * 2 + ca * o * 7.4 * s.s]; } return [s.x + ca * e, s.z + sa * e]; }
  /** can something this big reach an animal hiding there? */
  reach(a, s) { return Cover.size(a) <= s.max; }
}

/** boulder den: lumpy outer rock, hollow heart, one tunnel mouth along +x. Naive surface nets over a signed distance field. */
function denGeo(v, h) {
  const r = rng(300 + v * 7), bl = [[0, 1.5, 0, 4.7, 3.5, 4.5]]; for (let i = 0; i < 7; i++) { const a = 1.0 + i * .72 + r() * .3, q = 2.4 + r() * .8, s = 2.1 + r() * 1.1; bl.push([Math.cos(a) * q, .6 + r() * 1.6, Math.sin(a) * q, s, s * (.75 + r() * .3), s]); } for (const z of [-1, 1]) bl.push([3.5, .7, z * 2.75, 1.7, 1.9 + r() * .6, 1.25]); bl.push([3.3, 3.55, r() - .5, 1.9, .95, 2.9]);
  const ell = (x, y, z, e) => { const a = (x - e[0]) / e[3], b = (y - e[1]) / e[4], c = (z - e[2]) / e[5], k = Math.sqrt(a * a + b * b + c * c), g = Math.hypot(a / e[3], b / e[4], c / e[5]) || 1; return k * (k - 1) / g; }, sm = (a, b, k) => { const q = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - q * q * k * .25; };
  const D = (x, y, z) => { let d = 9; for (const e of bl) d = sm(d, ell(x, y, z, e), .45); d += (fbm(x * .55 + v * 5, z * .55 + y * .7, 4) * .55 + Math.abs(noise(x * 1.6 + y, z * 1.6 - y * .8 + v)) * .16); let c = ell(x, y, z, [-.2, .9, 0, 3.45, 2.55, 3.35]); const tx = x - 3, q = Math.hypot(z / 1.55, Math.max(0, y - .4) / 2.35) - 1; c = sm(c, Math.max(q * 1.5, -tx - 1.5), .5); c += noise(x * 1.1, z * 1.1 + y * 1.3) * .12; return Math.max(d, -c); };
  const X0 = -6.6, X1 = 6.6, Y0 = -.9, Y1 = 6.4, nx = Math.ceil((X1 - X0) / h) + 1, ny = Math.ceil((Y1 - Y0) / h) + 1, nz = nx, F = new Float32Array(nx * ny * nz), id = new Int32Array(nx * ny * nz).fill(-1), at = (i, j, k) => (i * ny + j) * nz + k, P = [], I = [], A = [];
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) for (let k = 0; k < nz; k++) F[at(i, j, k)] = D(X0 + i * h, Y0 + j * h, X0 + k * h);
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let i = 0; i < nx - 1; i++) for (let j = 0; j < ny - 1; j++) for (let k = 0; k < nz - 1; k++) { const c = []; let m = 0; for (let q = 0; q < 8; q++) { const f = F[at(i + (q & 1), j + (q >> 1 & 1), k + (q >> 2))]; c.push(f); if (f < 0) m++; } if (!m || m === 8) continue; let x = 0, y = 0, z = 0, n = 0; for (const [p, q] of E) if (c[p] < 0 !== c[q] < 0) { const t = c[p] / (c[p] - c[q]); x += lerp(p & 1, q & 1, t); y += lerp(p >> 1 & 1, q >> 1 & 1, t); z += lerp(p >> 2, q >> 2, t); n++; } id[at(i, j, k)] = P.length / 3; const wx = X0 + (i + x / n) * h, wy = Y0 + (j + y / n) * h, wz = X0 + (k + z / n) * h; P.push(wx, wy, wz); const q = Math.hypot(wx + .2, wz), inside = q < 3.9 && wy < 3.7 && ell(wx, wy, wz, [-.2, .9, 0, 3.9, 2.95, 3.8]) < 0; A.push(inside ? lerp(.36, .85, clamp((wx - .5) / 4)) : 1); }
  const quad = (a, b, c, d, f) => f ? I.push(a, b, c, a, c, d) : I.push(a, c, b, a, d, c); for (let i = 1; i < nx - 1; i++) for (let j = 1; j < ny - 1; j++) for (let k = 1; k < nz - 1; k++) { const s = F[at(i, j, k)] < 0; if (s !== F[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], s); if (s !== F[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], s); if (s !== F[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], s); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aO', new THREE.Float32BufferAttribute(A, 1)); g.setIndex(I); g.computeVertexNormals(); return g;
}
