// A living animal: rig instance, procedural walking with foot placement, attacks, flight, and wildlife behaviour.
import * as THREE from 'three';
import { clamp, lerp, smooth, damp, angDelta, noise } from './util.js';
import { hideMaterial } from './dino.js';
import { Cover } from './cover.js';

const V3 = THREE.Vector3, M4 = THREE.Matrix4, Q = THREE.Quaternion;
const _v = new V3(), _a = new V3(), _b = new V3(), _c = new V3(), _m = new M4(), _m2 = new M4(), _q = new Q(), _q2 = new Q(), _n = new V3();

/** Per-species constants measured once from the rest pose */
function rigInfo(kind) {
  if (kind.info) return kind.info; const sp = kind.sp, sh = kind.sh, P = n => sh.bones[sh.bi[n]].p, I = kind.info = { legs: [] };
  const leg = (pre, spec, parent, off) => { for (const s of ['R', 'L']) { const h = P(pre + 'Thigh' + s), k = P(pre + 'Shin' + s), a = P(pre + 'Meta' + s), f = P(pre + 'Toe' + s), par = P(parent), L = (p, q) => Math.hypot(q[0] - p[0], q[1] - p[1]), A = (p, q) => Math.atan2(q[1] - p[1], q[0] - p[0]); I.legs.push({ s, pre, parent, off: (off + (s === 'L' ? .5 : 0)) % 1, hip: h.map((v, i) => v - par[i]), L1: L(h, k), L2: L(k, a), L3: L(a, f), a1: A(h, k), a2: A(k, a), a3: A(a, f), foot: f, bend: Math.sign((k[0] - h[0]) * (a[1] - h[1]) - (k[1] - h[1]) * (a[0] - h[0])) || 1, z: f[2] }); } };
  leg('h', sp.hind, 'pelvis', 0); if (sp.fore) leg('f', sp.fore, 'chest', .28);
  I.neck = sh.bones.filter(b => b.n.startsWith('neck')).map(b => b.n); I.tail = sh.bones.filter(b => b.n.startsWith('tail')).map(b => b.n);
  I.spine = sh.bones.filter(b => b.n.startsWith('spine') || b.n === 'chest').map(b => b.n);
  I.mouth = [sp.jaw.at(-1)[0], (sp.jaw.at(-1)[1] + sp.skull.at(-1)[1]) / 2, 0]; { const J = sp.jawJoint, a = sp.skull.at(-1), b = sp.jaw.at(-1); I.closed = Math.atan2(a[1] - a[3] * .8 - J[1], a[0] - J[0]) - Math.atan2(b[1] + b[3] * .8 - J[1], b[0] - J[0]) + .02; }
  const nk = I.neck.length; I.nw = I.neck.map((_, i) => (nk - i) / (nk * (nk + 1) / 2)); I.headDown = sp.gait === 'fly' ? -.75 : sp.graze.head < 0 ? -.4 : -.62;
  // how far the neck must bend for the mouth to touch the ground
  const g = sp.graze, fk = c => { let x = 0, y = P('pelvis')[1], a = -c * g.pelvis * .5, px = P('pelvis'); for (const n of [...I.spine, ...I.neck, 'head']) { const p = P(n), dx = p[0] - px[0], dy = p[1] - px[1]; x += dx * Math.cos(a) - dy * Math.sin(a); y += dx * Math.sin(a) + dy * Math.cos(a); px = p; if (n === 'head') a = I.headDown; else a -= c * (I.neck.includes(n) ? g.neck * 1.5 * I.nw[I.neck.indexOf(n)] : .10); } const dx = I.mouth[0] - px[0], dy = I.mouth[1] - px[1]; return y + dx * Math.sin(a) + dy * Math.cos(a); };
  let best = 0, bv = 1e9; for (let c = 0; c < 2.6; c += .04) { const y = Math.abs(fk(c) - sp.hip * .06); if (y < bv) { bv = y; best = c; } } I.curl = best;
  I.stanceL = I.legs[0].foot[1] ? sp.hip : 1; return I;
}

let UID = 1;
export class Creature {
  constructor(game, kind, x, z, opt = {}) {
    Object.assign(this, { game, kind, sp: kind.sp, I: rigInfo(kind), id: UID++, x, z, h: opt.h ?? Math.random() * 6.28, scale: opt.scale ?? 1, player: !!opt.player, ally: opt.ally, herd: opt.herd });
    if (game.mode !== 'load') game.audio?.need(this.sp.voice); this.den = null; this.y = game.world.height(x, z); this.v = 0; this.vy = 0; this.air = false; this.turn = 0; this.ph = Math.random(); this.seed = Math.random() * 100;
    this.maxHp = this.sp.stat.hp * this.massK(); this.hp = this.maxHp; this.stam = 1; this.dead = false; this.deadT = 0; this.meat = 0;
    this.atkT = -1; this.roarT = -1; this.eat = 0; this.eatT = 0; this.hurtT = 0; this.cd = 0; this.look = 0; this.lookP = 0; this.jaw = 0; this.sleep = 0; this.pitch = 0; this.roll = 0; this.tailY = 0; this.bob = 0; this.fly = false; this.flyK = 0; this.flap = 0; this.fp = 0; this.fr = 0; this.brace = 0; this.swim = 0; this.crouch = 0; this.jumpT = 0; this.mv = 0; this.step = [0, 0, 0, 0]; this.barT = 0; this.deadSide = 1; this.atkSide = 1;
    // rig
    const g = this.g = new THREE.Group(), B = this.B = {}, bones = kind.sh.bones.map(b => { const q = new THREE.Bone(); q.name = b.n; B[b.n] = q; return q; }); kind.sh.bones.forEach((b, i) => { const p = b.parent && kind.sh.bones[kind.sh.bi[b.parent]]; if (p) { B[b.parent].add(bones[i]); bones[i].position.set(b.p[0] - p.p[0], b.p[1] - p.p[1], b.p[2] - p.p[2]); } });
    this.pel = B.pelvis.position.clone(); g.add(B.root); this.sk = new THREE.Skeleton(bones, bones.map((_, i) => new M4().makeTranslation(...kind.sh.bones[i].p.map(v => -v))));
    const mat = opt.mat || kind.mat; this.lod = []; const mk = (l, m) => { const q = new THREE.SkinnedMesh(kind.geo(l), m); q.bind(this.sk, new M4()); q.castShadow = q.receiveShadow = true; q.frustumCulled = false; g.add(q); return q; };
    if (opt.solo) { this.lod = [mk(0, mat)]; if (this.sp.feather && game.tier.detail) for (let i = 1; i <= 6; i++) { const q = mk(0, (kind.shells ||= [])[i] ||= hideMaterial(this.sp, game.tex, game.tier, i / 6)); q.castShadow = false; } } else { this.lod = [mk(1, mat), mk(2, mat)]; }
    g.rotation.order = 'YXZ'; this.setLod(opt.solo ? 0 : 1); game.scene.add(g); this.ai = { st: 'idle', t: Math.random() * 4, tx: x, tz: z, tgt: null, fear: 0 };
  }
  massK() { return Math.pow(this.scale, 1.6); }
  get r() { return this.sp.hip * .42 * this.scale; } get run() { return this.sp.stat.run * lerp(.72, 1, this.scale) * (this.speedK || 1); } get walk() { return this.sp.stat.walk * lerp(.6, 1, this.scale); }
  get power() { return this.sp.stat.bite * this.massK() * (this.biteK || 1) * (this.furyK || 1); } get reach() { return (this.sp.gait === 'fly' ? 4.2 * (this.sp.K || 1) : this.I.mouth[0]) * this.scale; }
  setLod(l) { if (this.cur === l) return; this.cur = l; this.lod.forEach((m, i) => m.visible = i === l); }
  setScale(s) { const f = this.hp / this.maxHp; this.scale = s; this.maxHp = this.sp.stat.hp * this.massK() * (this.hpK || 1); this.hp = f * this.maxHp; }
  dispose() { this.game.scene.remove(this.g); this.sk.dispose(); }
  mouthPos(o = new V3()) { this.B.head.updateWorldMatrix(true, false); const h = this.kind.sh.bones[this.kind.sh.bi.head].p; return o.set(this.I.mouth[0] - h[0], this.I.mouth[1] - h[1], 0).applyMatrix4(this.B.head.matrixWorld); }

  // ---------- actions ----------
  attack() { if (this.cd > 0 || this.dead || this.sleep > .5) return false; this.cd = this.sp.stat.cd; this.atkT = 0; this.hitDone = false; this.atkSide = Math.random() < .5 ? 1 : -1; this.game.audio?.voice(this, 'attack'); return true; }
  roar() { if (this.roarT >= 0 || this.dead) return false; this.roarT = 0; this.game.audio?.voice(this, 'call'); return true; }
  hurt(d, from) {
    if (this.dead) return; if (this.brace > .5) d *= .15; if (this.armorK) d *= this.armorK; this.hp -= d; this.hurtT = 1; this.barT = 6; this.game.onHurt(this, d, from);
    if (this.hp <= 0) this.die(from); else { if (Math.random() < .5) this.game.audio?.voice(this, 'hurt'); if (from && !this.player) { this.ai.fear = 1; this.ai.by = from; if (this.herd) for (const c of this.game.crs) if (c.herd === this.herd && c !== this) { c.ai.fear = Math.max(c.ai.fear, .8); c.ai.by = from; } } }
  }
  die(from) { this.dead = true; this.hp = 0; this.deadT = 0; this.v = 0; this.deadSide = Math.random() < .5 ? 1 : -1; this.meat = this.meatMax = this.sp.mass * this.massK(); this.fly = false; this.game.audio?.voice(this, 'die'); this.game.onDeath(this, from); }

  // ---------- movement ----------
  /** want: desired speed, dir: desired heading (or null) */
  drive(dt, want, dir, turnMul = 1) {
    const w = this.game.world, sp = this.sp; if (this.dead) { this.v = damp(this.v, 0, 4, dt); this.y = damp(this.y, w.height(this.x, this.z), 8, dt); return; }
    const depth = -w.height(this.x, this.z), hip = sp.hip * this.scale; this.swim = smooth(hip * .45, hip * .8, depth); if (this.fly) this.swim = 0; if (this.swim > .1) want = Math.min(want, lerp(want, this.seaborn ? this.run * .85 : this.walk * 1.35, this.swim));
    const acc = want > this.v ? 2.4 : 3.6; this.v = damp(this.v, want, acc * (sp.mass > 5000 ? .6 : 1.1), dt);
    let tr = 0; if (dir !== null && dir !== undefined) { const d = angDelta(this.h, dir), mx = (sp.mass > 20000 ? .55 : sp.mass > 3000 ? 1.35 : 2.9) * lerp(1.25, .85, clamp(this.v / this.run)) * turnMul / Math.sqrt(lerp(.45, 1, this.scale)); tr = clamp(d * 4, -mx, mx); } this.turn = damp(this.turn, tr, 7, dt); this.h += this.turn * dt;
    let nx = this.x + Math.cos(this.h) * this.v * dt, nz = this.z + Math.sin(this.h) * this.v * dt; if (this.kx) { nx += this.kx * dt; nz += this.kz * dt; this.kx *= Math.exp(-4 * dt); this.kz *= Math.exp(-4 * dt); }
    const y0 = w.height(this.x, this.z), y1 = w.height(nx, nz), run = Math.hypot(nx - this.x, nz - this.z) || 1e-5, gr = (y1 - y0) / run;
    if (!this.air && y1 > .2) { const lim = sp.mass < 500 ? 1.35 : 1.05; if (gr > lim) { w.normal(this.x, this.z, _n); const s = Math.hypot(_n.x, _n.z) || 1, ax = -_n.z / s, az = _n.x / s, k = ax * Math.cos(this.h) + az * Math.sin(this.h); nx = this.x + ax * k * this.v * dt * .8; nz = this.z + az * k * this.v * dt * .8; this.v *= 1 - 2 * dt; } else if (gr > .25) this.v *= 1 - clamp(gr - .25) * 1.5 * dt; }
    const lim = 1180; if (Math.abs(nx) > lim) nx = damp(nx, Math.sign(nx) * lim, 3, dt); if (Math.abs(nz) > lim) nz = damp(nz, Math.sign(nz) * lim, 3, dt);
    this.x = nx; this.z = nz; if (this.player || this.near) this.collide();
    const gy = w.height(this.x, this.z), fl = Math.max(gy, this.swim > 0 || depth > hip * .4 ? -hip * .62 : -1e9);
    if (this.air) { this.vy -= 17 * dt; this.y += this.vy * dt; if (this.y <= fl) { this.y = fl; this.air = false; this.game.onLand(this, -this.vy); this.vy = 0; } } else this.y = damp(this.y, fl, 14, dt);
  }
  collide() {
    const f = this.game.flora, r = this.r * .8; if (this.sp.mass * this.massK() < 25000) f.near(this.x, this.z, 5 + r, (k, x, y, z, s, kd, d2) => { const t = f.types[kd].trunk * s; if (t < .1 || f.alive[k] < .5 || this.y > y + f.types[kd].H * s * .8) return; const R = t + r * .7; if (d2 < R * R) { const d = Math.sqrt(d2) || .01; this.x = x + (this.x - x) / d * R; this.z = z + (this.z - z) / d * R; if (this.v > this.run * .6) this.v *= .97; } });
    this.game.cover.solve(this);
    const g = f.rockGrid, ci = Math.floor(this.x / 40), cj = Math.floor(this.z / 40); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const q of g.get((ci + i) + ',' + (cj + j)) || []) { const dx = this.x - q[0], dz = this.z - q[1], R = q[2] * .85 + r * .6, d = Math.hypot(dx, dz); if (d < R && this.y < q[3]) { this.x = q[0] + dx / (d || 1) * R; this.z = q[1] + dz / (d || 1) * R; } }
    for (const c of this.game.crs) { if (c === this || c.dead || Math.abs(c.y - this.y) > 4 * c.scale + 2) continue; const dx = this.x - c.x, dz = this.z - c.z, R = (this.r + c.r) * .95, d2 = dx * dx + dz * dz; if (d2 < R * R) { const d = Math.sqrt(d2) || .1, m = c.sp.mass * c.massK(), k = m / (m + this.sp.mass * this.massK()), p = R - d; this.x += dx / d * p * k; this.z += dz / d * p * k; c.x -= dx / d * p * (1 - k); c.z -= dz / d * p * (1 - k); } }
  }

  // ---------- pose ----------
  pose(dt) {
    const { B, I, sp, scale: s, game } = this, w = game.world, T = game.time + this.seed, hip = sp.hip, run = clamp((this.v - this.walk) / Math.max(1, this.run - this.walk));
    this.cd = Math.max(0, this.cd - dt); this.hurtT = Math.max(0, this.hurtT - dt * 3); this.barT = Math.max(0, this.barT - dt);
    const ch = Math.cos(this.h), sn = Math.sin(this.h), big = sp.mass > 20000, quad = sp.gait === 'quad';
    if (this.atkT >= 0) { const p = this.atkT; this.atkT += dt / (big ? 1.5 : sp.mass > 3000 ? .8 : .42); if (p < .5 && this.atkT >= .5 && !this.hitDone) { this.hitDone = true; game.onStrike(this); } if (this.atkT > 1) this.atkT = -1; }
    if (this.roarT >= 0) { this.roarT += dt / (this.voiceLen || 2.2); if (this.roarT > 1) this.roarT = -1; }
    const A = this.atkT >= 0 ? this.atkT : 0, wind = Math.sin(clamp(A / .4) * Math.PI) * (A > 0 ? 1 : 0), hit = A > 0 ? smooth(.3, .52, A) * smooth(1, .6, A) : 0, R = this.roarT >= 0 ? smooth(0, .15, this.roarT) * smooth(1, .75, this.roarT) : 0;
    this.eatK = damp(this.eatK || 0, this.eat ? 1 : 0, 4, dt); this.slK = damp(this.slK || 0, this.sleep, 1.8, dt); const E = this.eatK * (1 - hit), SL = this.slK, D = this.dead ? smooth(0, 1, (this.deadT += dt / (big ? 1.9 : .9))) : 0;
    // gait clock
    const v = Math.abs(this.v), leg0 = I.legs[0], Lc = lerp(hip * 1.25, hip * (quad ? 2.5 : 3.0), run), duty = lerp(.66, quad ? .46 : .40, run); const tn = Math.abs(this.turn) * hip * s * .45, rate = this.air || this.fly ? 0 : Math.max(v, tn) / (Lc * s); this.ph = (this.ph + rate * dt) % 1; this.mv = damp(this.mv, this.dead ? 0 : clamp(v / (this.walk * .5) + tn * .6), 8, dt); const mv = this.mv * (1 - this.swim * .3), ph = this.ph * Math.PI * 2;
    // body height, slope
    const L = hip * s, hf = w.height(this.x + ch * L * .8, this.z + sn * L * .8), hb = w.height(this.x - ch * L * .5, this.z - sn * L * .5), hr = w.height(this.x - sn * L * .4, this.z + ch * L * .4), hl = w.height(this.x + sn * L * .4, this.z - ch * L * .4); const onG = this.air || this.fly || this.swim > .5 ? 0 : 1;
    this.pitch = damp(this.pitch, onG * Math.atan2(hf - hb, L * 1.3) * (quad ? .85 : .35), 6, dt); this.roll = damp(this.roll, onG * Math.atan2(hr - hl, L * .8) * (quad ? .5 : .2) , 6, dt);
    const breathe = Math.sin(T * 1.6) * .012 * (1 + run), limp = this.hp < this.maxHp * .3 ? Math.max(0, Math.sin(ph)) * .03 : 0;
    const bob = (Math.cos(ph * 2 + .6) * lerp(.012, .035, run) * mv - limp * mv + breathe) * hip - E * hip * sp.graze.pelvis * .14 - SL * hip * .5 - this.crouch * hip * .18 - this.brace * hip * .30 - wind * hip * .05 - this.mv * run * hip * .04;
    // flight blend
    this.flyK = damp(this.flyK, this.fly ? 1 : 0, 5, dt); const F = this.flyK;
    this.g.position.set(this.x, this.y, this.z); this.g.scale.setScalar(s); this.g.rotation.set(0, -this.h, 0);
    const pel = B.pelvis; let py = this.pel.y + bob, pz = 0; if (this.swim > 0) py += Math.sin(T * 1.7) * .03 * hip * this.swim;
    if (D) { py = lerp(py, sp.front[1][4] * .92, D); }
    pel.position.set(this.pel.x + hit * hip * .10, py, Math.sin(ph) * .02 * hip * mv + Math.sin(T * .37) * Math.sin(T * .11) * .03 * hip * (1 - mv) * (1 - D) * (1 - SL));
    let pp = this.pitch - E * I.curl * sp.graze.pelvis * .5 + R * (quad ? .03 : -.05) + (big ? smooth(.05, .42, A) * smooth(.62, .48, A) * .34 * (A > 0) : 0) + this.crouch * -.05 + (this.air ? clamp(this.vy * .03, -.25, .3) : 0) - (this.fly ? 0 : run * .05 * (quad ? 0 : 1)); if (F > .01) pp = lerp(pp, this.fp, F);
    const rr = this.roll + Math.sin(ph) * .035 * mv - this.turn * v * .012 + (F ? this.fr * F : 0) + D * this.deadSide * 1.42; pel.rotation.set(rr, Math.sin(ph) * .05 * mv * (1 - run * .5), pp, 'YXZ');
    // spine, neck, head
    const ly = this.look = damp(this.look, clamp(this.lookY || 0, -1.1, 1.1) * (1 - E), 5, dt), lp = this.lookP = damp(this.lookP, clamp(this.lookPt || 0, -.6, .6), 5, dt); const nS = I.spine.length, nN = I.neck.length, isAnky = !!sp.tailhit;
    I.spine.forEach((n, i) => { const b = B[n]; b.rotation.set(0, -this.turn * .09 - ly * .06 - Math.sin(ph) * .04 * mv + (isAnky ? hit * this.atkSide * -.22 : 0), -E * I.curl * .10 - (isAnky ? 0 : hit * .05) + Math.sin(ph * 2 + i) * .012 * mv + SL * -.03, 'YXZ'); });
    { const deep = damp(this.deep || 0, this.dead ? 0 : clamp(run * 1.2 + (this.player ? 1 - this.stam : 0) * .8), .35, dt), a = this.dead ? 0 : lerp(.013, .030, this.deep = deep), k = 1 + a * (.5 + .5 * Math.sin(this.brP = (this.brP || this.seed) + dt * lerp(1.5, 5.5, deep))); const n = I.spine.length; B[I.spine[0]].scale.set(1, k, k * k); if (n > 1) B[I.spine[1]].scale.set(1, 1 / k, 1 / (k * k)); else if (I.neck[0]) B[I.neck[0]].scale.set(1, 1 / k, 1 / (k * k)); }
    const strike = big || isAnky ? 0 : 1, tri = !!sp.frill; const curl0 = E * I.curl * sp.graze.neck * 1.5, munch = E * Math.sin(T * 5) * .03;
    I.neck.forEach((n, i) => { const b = B[n], u = (i + 1) / nN; b.rotation.set(0, -(ly * .62) / nN - this.turn * .10 + Math.sin(T * .7 + i) * .012, -curl0 * I.nw[i] + munch + strike * (wind * .16 - hit * (tri ? -.05 : .30)) / nN * 1.6 + lp * .4 / nN - R * (i ? .06 : .10) + (big ? Math.sin(T * .5 + i * .8) * .012 - run * .05 : 0) - Math.cos(ph * 2 + .6) * .02 * mv + SL * -(1.15 * sp.graze.neck) / nN - D * .12 - run * mv * .10 / nN * (sp.gait === 'biped' ? 1 : 0) + (F ? F * (i === 0 ? -.35 : i === 1 ? .1 : -.05) : 0), 'YXZ'); });
    B.head.rotation.set(Math.sin(T * .43) * .03 + (R ? Math.sin(T * 26) * .018 * R : 0) + (tri ? 0 : hit * this.atkSide * .18), -ly * .30 + (R ? Math.sin(T * 3) * .05 * R : 0), E * (I.headDown + I.curl * (sp.graze.pelvis * .5 + .10 * nS + sp.graze.neck * 1.5) - this.pitch + pp * .45) + munch * 2 + strike * (wind * -.12 + hit * (tri ? .55 : .22)) - (tri ? wind * .55 : 0) + lp * .55 + R * (quad ? .20 : .30) + Math.cos(ph * 2 + .6) * .03 * mv + SL * sp.graze.head * .5 - pp * .45 * (1 - D) + (F ? F * .18 : 0), 'YXZ');
    // jaw: rest shape is open; rotate up to close
    const jt = R > .02 ? clamp(R * 1.25) : A > 0 && strike && !tri ? smooth(.05, .34, A) * smooth(.56, .46, A) * 1.25 : E > .5 ? .22 + .22 * Math.sin(T * 7) : this.dead ? .35 : this.pant || v > this.run * .8 ? .20 + .06 * Math.sin(T * 9) : .03; this.jaw = damp(this.jaw, jt, 26, dt); B.jaw.rotation.set(0, 0, I.closed * (1 - this.jaw) - .02);
    // tail follows through
    this.tailY = damp(this.tailY, -this.turn * .22, 3.2, dt); const nT = I.tail.length, sw = isAnky ? hit * this.atkSide * .85 - wind * this.atkSide * .5 : 0; I.tail.forEach((n, i) => { const u = (i + 1) / nT; B[n].rotation.set(0, this.tailY * .8 + Math.sin(ph - i * .75) * lerp(.05, .085, run) * mv + Math.sin(T * .8 - i * .6) * .035 * (1 - mv) * (1 - D) + sw * (.55 + u * .4) + this.swim * Math.sin(T * 5 - i * .9) * .16, -pp * .14 + E * .05 + (i === 0 ? .02 : -.004) + Math.cos(ph * 2 - i * .5) * .016 * mv + SL * -.05 + (quad ? -.0 : R * .03) - D * .02 + (isAnky ? hit * .06 : 0) + this.crouch * .03, 'YXZ'); });
    // arms
    if (B.aUpR) for (const q of ['R', 'L']) { const k = q === 'R' ? 1 : -1; B['aUp' + q].rotation.set(0, 0, Math.sin(ph) * k * .10 * mv + hit * .5 + breathe * 2 + (this.air ? .5 : 0)); B['aFo' + q].rotation.set(this.air && sp.wing ? k * .6 : 0, 0, hit * .4 + SL * .3); B['aHa' + q].rotation.set(0, 0, -hit * .3); }
    this.legs(dt, ph, run, duty, Lc, mv, F, D, SL, A, big); if (sp.gait === 'fly') this.wings(dt, F, ph, mv, E, D, T);
    this.g.updateMatrixWorld(true);
  }
  legs(dt, ph, run, duty, Lc, mv, F, D, SL, A, big) {
    const { B, I, sp, game, scale: s } = this, w = game.world, ch = Math.cos(this.h), sn = Math.sin(this.h), hip = sp.hip; const S = Lc * duty * (Math.abs(this.v) > .15 ? 1 : 0), dirS = this.v < 0 ? -1 : 1; B.pelvis.updateMatrix(); let chestM = null;
    for (let li = 0; li < I.legs.length; li++) {
      const q = I.legs[li], fore = q.pre === 'f', T1 = B[q.pre + 'Thigh' + q.s], T2 = B[q.pre + 'Shin' + q.s], T3 = B[q.pre + 'Meta' + q.s], T4 = B[q.pre + 'Toe' + q.s]; let pm = B.pelvis.matrix; if (fore) { if (!chestM) { chestM = _m2.copy(pm); for (const n of I.spine) { B[n].updateMatrix(); chestM.multiply(B[n].matrix); } } pm = chestM; }
      const p = (this.ph + lerp(q.off, fore ? q.off + (run > .6 ? .14 : 0) : q.off, run)) % 1; let fx, lift = 0, sw = 0; if (p < duty) fx = S * (.5 - p / duty); else { const u = (p - duty) / (1 - duty); sw = Math.sin(u * Math.PI); fx = S * (-.5 + smooth(0, 1, u)); lift = sw * hip * lerp(.10, .22, run); }
      const st = p < duty; if (st && !this.step[li] && mv > .3 && !this.air && !this.fly && !this.dead) game.onStep(this, q, li); this.step[li] = st;
      fx *= mv * dirS; lift *= mv; let ex = 0, ey = 0, an = 0; if (this.air) { const k = smooth(-6, 6, this.vy); ex = (q.off > .4 ? .35 : -.35) * hip * .6 * k; ey = hip * .35; an = -.5; } if (this.swim > .3) { ex = Math.sin(ph * .5 + game.time * 4 + q.off * 6.28) * hip * .22 * this.swim; ey = hip * .14; an = -.4 * this.swim; } if (big && fore && A > 0) { ey += hip * .55 * smooth(.05, .4, A) * smooth(.60, .49, A); ex += .3 * ey; } if (F > 0) { ex -= hip * .62 * F; ey += hip * .52 * F; an -= .9 * F; } if (SL && !fore) { ex += hip * .12 * SL; } if (!fore && this.kickT) ey += this.kickT;
      let lx = q.foot[0] + fx + ex; const lz = q.z, gx = this.x + (ch * lx - sn * lz) * s, gz = this.z + (sn * lx + ch * lz) * s; let gy = this.air || this.fly || this.swim > .5 || this.dead ? 0 : clamp((w.height(gx, gz) - this.y) / s, -hip * .35, hip * .4); let ly = q.foot[1] + gy + lift + ey;
      if (D) { lx = lerp(lx, q.foot[0] + (fore ? .15 : .25) * hip * Math.sign(q.off - .4), D); }
      // into the parent bone's frame
      _v.set(lx, ly, lz); if (D > .01) { _v.y = q.foot[1]; _v.y += this.pel.y * 0; _m.copy(pm).invert(); _a.copy(_v).applyMatrix4(_m); const par = fore ? 'chest' : 'pelvis', P = this.kind.sh.bones[this.kind.sh.bi[par]].p; _b.set(_v.x - P[0], q.foot[1] - P[1] + hip * .1, lz); _a.lerp(_b, clamp(D * 1.4)); } else { _m.copy(pm).invert(); _a.copy(_v).applyMatrix4(_m); }
      const m3 = q.a3 + clamp(fx / (q.L3 * (fore ? 3.4 : 2.0)), -.75, .55) * (fore ? .5 : 1) - sw * mv * (fore ? 1.15 : .75) + an; const ax = _a.x - Math.cos(m3) * q.L3 - q.hip[0], ay = _a.y - Math.sin(m3) * q.L3 - q.hip[1]; let d = Math.hypot(ax, ay); const mx = (q.L1 + q.L2) * .995, mn = Math.abs(q.L1 - q.L2) + .02 * hip, dc = clamp(d, mn, mx), base = Math.atan2(ay, ax), c1 = Math.acos(clamp((q.L1 * q.L1 + dc * dc - q.L2 * q.L2) / (2 * q.L1 * dc), -1, 1)); const a1 = base - q.bend * c1, kx = Math.cos(a1) * q.L1, ky = Math.sin(a1) * q.L1, a2 = Math.atan2(Math.sin(base) * dc - ky, Math.cos(base) * dc - kx);
      const w1 = angDelta(q.a1, a1), w2 = angDelta(q.a2, a2), w3 = m3 - q.a3, w4 = -(fore ? this.pitch : B.pelvis.rotation.z) * (1 - F) - sw * mv * .55 + (this.air ? -.5 : 0) - F * .9; const zz = Math.atan2(_a.z - q.hip[2] - (lz - q.hip[2] - (fore ? 0 : 0)), hip) ; T1.rotation.set(clamp(-zz, -.5, .5) * (D ? 0 : 1), 0, w1); T2.rotation.z = w2 - w1; T3.rotation.z = w3 - w2; T4.rotation.z = w4 - w3;
    }
  }
  /** Pterosaur arms: aim each bone from its spread rest pose toward folded or flapping directions */
  wings(dt, F, ph, mv, E, D, T) {
    const B = this.B, I = this.I; this.flapPh = (this.flapPh || 0) + dt * (this.flap > .05 ? 4.2 + this.flap * 5 : 1.1); const fl = Math.sin(this.flapPh), amp = this.flap * .75 + .05, gl = .12;
    const aim = (o, d0, n0, d, n) => { _a.set(...d0).normalize(); _b.set(...n0).addScaledVector(_a, -_a.dot(_b)).normalize(); _c.crossVectors(_a, _b); _m.makeBasis(_a, _b, _c); _q.setFromRotationMatrix(_m); _a.copy(d).normalize(); _b.copy(n).addScaledVector(_a, -_a.dot(_b)).normalize(); _c.crossVectors(_a, _b); _m.makeBasis(_a, _b, _c); return o.setFromRotationMatrix(_m).multiply(_q.invert()); };
    const names = ['wUp', 'wFo', 'wF1', 'wF2'], arm = this.sp.arm.s; for (const s of [1, -1]) { const S = s > 0 ? 'R' : 'L', k = s; let parQ = this._wq ||= new Q(); parQ.identity(); const wk = Math.sin(ph + (s > 0 ? Math.PI : 0)) * mv, up = Math.max(0, Math.cos(ph + (s > 0 ? Math.PI : 0))) * mv;
      for (let i = 0; i < 4; i++) { const r0 = [arm[i + 1][0] - arm[i][0], arm[i + 1][1] - arm[i][1], (arm[i + 1][2] - arm[i][2]) * k], n0 = [0, 1, 0]; // folded pose
        const fd = [[-.35 + wk * .3, -.80, .42 * k], [.28 + wk * .55, -.92 + up * .3, .10 * k], [-.42 - wk * .1, .88, .10 * k], [-.86, .40, -.04 * k]][i], fn = [[.7, 0, .6 * k], [.9, .2, .5 * k], [.6, .4, .6 * k], [.4, .8, .5 * k]][i]; const qa = aim(_w1, r0, n0, _v.set(...fd), _n.set(...fn));
        // spread and flapping
        const lag = i * .55, a = fl * amp * (i === 0 ? 1 : .55) + Math.sin(this.flapPh - lag) * amp * .5 * (i > 0) + gl * (i === 0 ? 1 : i === 1 ? .1 : -.4), L = Math.hypot(r0[0], r0[2]), bk = this.flap * Math.max(0, Math.cos(this.flapPh)) * .35 * (i > 0) + (this.dive || 0) * (.5 + i * .25); const qb = aim(_w2, r0, n0, _v2.set(r0[0] - L * bk, Math.sin(a) * L, r0[2] * Math.cos(a)), _n2.set(0, 1, 0)); qa.slerp(qb, F); if (D) qa.slerp(_q2.identity(), 0);
        const b = B[names[i] + S]; b.quaternion.copy(_w3.copy(parQ).invert().multiply(qa)); parQ.copy(qa); } }
  }

  // ---------- wildlife ----------
  think(dt) {
    const g = this.game, a = this.ai, sp = this.sp, me = this.power * 2 + this.hp; if (this.dead) return; if (this.stun > 0) { this.stun -= dt; a.prey = null; a.threat = null; a.fear *= .9; this.lookY = Math.sin(g.time * 3) * .7; this.lookPt = -.3; this.drive(dt, 0, null); return; } if (this.escort) { this.eat = 0; this.sleep = 0; const L = this.lead, d = L ? Math.hypot(L.x - this.x, L.z - this.z) : 0, k = L ? 2.5 + L.r + this.r : 0; this.lookY = L ? angDelta(this.h, Math.atan2(L.z - this.z, L.x - this.x)) : Math.sin(g.time * .8) * .8; if (!L && Math.random() < dt * .12) g.audio?.voice(this, 'alarm'); this.drive(dt, L && d > k ? Math.min(this.run * 1.25, d > k + 7 ? this.run * 1.25 : Math.max(this.walk * 1.4, L.v)) : 0, L ? Math.atan2(L.z - this.z, L.x - this.x) : null); return; } a.t -= dt; a.scan = (a.scan ?? Math.random()) - dt; const meat = sp.diet === 'meat'; a.fear = Math.max(0, a.fear - dt * .06);
    if (a.scan <= 0) { a.scan = .5 + Math.random() * .5; a.threat = null; let bt = 1e9, bp = 1e9; a.prey = null; for (const c of g.all()) { if (c === this || c.dead) continue; const d = Math.hypot(c.x - this.x, c.z - this.z); if (d > 130) continue; const shut = c.den && !Cover.prototype.reach(this, c.den), siege = shut && a.hunt === c && (a.siege || 0) < 12, vis = siege ? 1 : c.player ? g.stealth * (d > 11 && g.blocked(this, c) ? .3 : 1) : c.den ? .15 : 1, pw = c.power * 2 + c.hp; if (c.sp === sp || (this.ally && (c.player || c.ally))) continue;
        if (c.sp.diet === 'meat' && pw > me * .45 && d < 62 * vis * (c.v > c.walk * 1.4 ? 1.35 : .8) && d < bt && !(c.fly && c.sp.mass < sp.mass * 2)) { if (!(meat && pw < me * 1.25)) { bt = d; a.threat = c; } }
        if (meat && !this.ally && (!shut || siege) && a.hunger > .35 && pw < me * (sp.pack ? 3.2 : 1.6) && !c.fly && d < 95 * vis * (g.isNight ? 1.25 : 1) && d < bp && c.scale * c.sp.hip * 3 > sp.hip * .5) { bp = d; a.prey = c; } }
      if (a.hunt && a.prey !== a.hunt) { if (a.hunt.player && a.called && !a.hunt.dead && !a.prey) a.lost = { x: a.lx, z: a.lz, t: 11 + Math.random() * 5 }; a.hunt = null; a.chase = 0; a.called = 0; } }
    a.tire = Math.max(0, (a.tire || 0) - dt * .8); a.hunger = (a.hunger ?? Math.random()) + dt * .004; let want = 0, dir = this.h; const goto = (x, z) => Math.atan2(z - this.z, x - this.x); this.eat = 0; this.sleep = 0; const foe = a.by && !a.by.dead && a.fear > .15 ? a.by : null;
    const brave = sp.stat.hp * this.massK() > 700 && !meat; // big herbivores stand their ground
    if (this.ally) { const L = g.player, d = Math.hypot(L.x - this.x, L.z - this.z), tg = g.packTarget; if (tg && !tg.dead && Math.hypot(tg.x - this.x, tg.z - this.z) < 80) { const q = Math.hypot(tg.x - this.x, tg.z - this.z); dir = goto(tg.x + Math.cos(this.seed + g.time * .4) * tg.r * 1.1, tg.z + Math.sin(this.seed + g.time * .4) * tg.r * 1.1); want = q > tg.r + this.reach * .9 ? this.run * .95 : 0; if (q < tg.r + this.reach * 1.15 && this.cd <= 0) { this.h = goto(tg.x, tg.z); this.attack(); a.foe = tg; } } else { const o = this.seed % 2 > 1 ? 1 : -1, tx = L.x - Math.cos(L.h) * 5 - Math.sin(L.h) * 5 * o, tz = L.z - Math.sin(L.h) * 5 + Math.cos(L.h) * 5 * o, q = Math.hypot(tx - this.x, tz - this.z); if (q > 70) { this.x = tx; this.z = tz; } want = q > 14 ? this.run : q > 3 ? Math.max(this.walk, Math.min(this.run, L.v * 1.1)) : 0; dir = goto(tx, tz); } }
    else if (foe && (brave || meat) && this.hp > this.maxHp * .25 && !(a.panic && Math.random() < 0)) { const d = Math.hypot(foe.x - this.x, foe.z - this.z); dir = goto(foe.x, foe.z); if (sp.tailhit) dir += Math.PI * (d < this.reach * 1.6 ? 1 : 0); if (foe.fly) { a.fear = 0; } want = d > foe.r + this.reach * .8 ? this.run * .8 : 0; const R = sp.tailhit ? g.tailReach(this) * .82 : this.reach * 1.1; if (d < foe.r + R && Math.abs(angDelta(this.h, dir)) < .7) { if (this.cd <= 0) this.attack(); } if (d > 70) a.fear = 0; }
    else if (a.threat || foe) { const t = a.threat || foe, d = Math.hypot(t.x - this.x, t.z - this.z); if (brave && this.scale > .8 && d > this.reach * 1.2 && !foe) { want = 0; dir = goto(t.x, t.z); if (d < 24 && this.roarT < 0 && Math.random() < dt * .35) this.roar(); if (d < this.reach + t.r + 1.5) { a.by = t; a.fear = 1; } } else { dir = goto(t.x, t.z) + Math.PI + Math.sin(g.time * .7 + this.seed) * .5; a.tire = Math.min(12, (a.tire || 0) + dt * 2); want = this.run * (d < 45 ? lerp(.90, .66, clamp((a.tire - 3) / 8)) : .6); if (this.near && Cover.size(this) < 1.35) { if ((a.bt = (a.bt || 0) - dt) <= 0) { a.bt = 1.3; a.bolt = g.cover.best(this, 55, true, t); } if (a.bolt) { const [wx, wz] = g.cover.way(this, a.bolt), q = Math.hypot(wx - this.x, wz - this.z); a.hideT = 8; if (this.den === a.bolt && q < 1.2) want = 0; else { dir = goto(wx, wz); want = q < 5 ? Math.min(want, this.run * .5) : this.run * .92; } } } if (!a.cried && Math.random() < .5) { a.cried = 1; g.audio?.voice(this, 'alarm'); } } a.st = 'alert'; a.t = 2; }
    else if (this.den && a.hideT > 0) { a.hideT -= dt; want = 0; this.crouch = damp(this.crouch, 1, 3, dt); }
    else if (a.prey && a.prey.den && !a.prey.dead && !g.cover.reach(this, a.prey.den)) { // too big to follow: wait at the door, scratch, roar, give up
      const p = a.prey, s = p.den; a.hunt = p; a.siege = (a.siege || 0) + dt; a.lx = p.x; a.lz = p.z; const ca = Math.cos(s.a), sa = Math.sin(s.a), e = s.k === 'den' ? 1 : Math.sign((this.x - s.x) * ca + (this.z - s.z) * sa) || 1, o = s.k === 'den' ? 5.2 * s.s : s.L, mx = s.x + ca * (o + this.reach * .8) * e, mz = s.z + sa * (o + this.reach * .8) * e, d = Math.hypot(mx - this.x, mz - this.z); if (d > 2.5 + this.r) { dir = goto(mx, mz); want = this.walk * 1.6; } else { dir = goto(p.x, p.z); if (this.roarT < 0 && Math.random() < dt * .16) this.roar(); else if (this.cd <= 0 && Math.random() < dt * .5 && Math.abs(angDelta(this.h, dir)) < .5) this.attack(); } if (a.siege > 12) { a.prey = a.hunt = null; a.hunger = -.1; a.siege = a.chase = a.called = 0; if (p.player) g.escaped(this, 'den'); } }
    else if (a.prey && !a.prey.dead) { const p = a.prey; a.hunt = p; a.siege = 0; a.lost = null; if (!p.player || g.stealth > .1) { a.lx = p.x; a.lz = p.z; } const d = Math.hypot(p.x - this.x, p.z - this.z), R = this.reach + p.r * .8; dir = goto(p.x + Math.cos(p.h) * p.v * .4, p.z + Math.sin(p.h) * p.v * .4); a.chase = (a.chase || 0) + dt; const st = d < 34 || a.chase > 12; want = d > R ? (st ? this.run * .97 : this.walk * 1.5) : this.v * .6; this.crouch = damp(this.crouch, st ? 0 : 1, 3, dt); if (d < R + .5 && Math.abs(angDelta(this.h, goto(p.x, p.z))) < .6 && this.cd <= 0) { this.attack(); a.foe = p; } if (p.player && st && !a.called) { a.called = 1; this.roar(); g.onHunted(this); } if (a.chase > 34) { if (p.player && a.called) g.escaped(this, 'run'); a.prey = a.hunt = null; a.hunger = 0; a.chase = 0; a.called = 0; } }
    else if (a.lost) { const q = a.lost; q.t -= dt; this.crouch = damp(this.crouch, .3, 3, dt); if (!q.at) { dir = goto(q.x, q.z); want = this.walk * 1.8; if (Math.hypot(q.x - this.x, q.z - this.z) < 3 + this.r) q.at = 1; } else { q.n = (q.n || 0) - dt; if (q.n < 0) { q.n = 2 + Math.random() * 1.8; const an = Math.random() * 6.28, R = 4 + Math.random() * 8; q.tx = q.x + Math.cos(an) * R; q.tz = q.z + Math.sin(an) * R; if (Math.random() < .35) g.audio?.voice(this, 'idle'); } if (q.tx !== undefined) { dir = goto(q.tx, q.tz); want = Math.hypot(q.tx - this.x, q.tz - this.z) > 2 + this.r ? this.walk * .8 : 0; } } if (q.t < 0) { a.lost = null; a.hunger = 0; g.escaped(this, 'lost'); } }
    else if (meat && (a.food = a.food && a.food.meat > 0 ? a.food : null) || (meat && a.hunger > .3 && (a.food = g.crs.find(c => c.dead && c.meat > 0 && Math.hypot(c.x - this.x, c.z - this.z) < 90)))) { const f = a.food, d = Math.hypot(f.x - this.x, f.z - this.z); dir = goto(f.x, f.z); if (d > this.reach * .8 + f.r * .5) want = this.walk * 1.4; else { this.eat = 1; f.meat -= dt * sp.mass * .01; a.hunger -= dt * .03; if (a.hunger < 0) a.food = null; } }
    else { this.crouch = damp(this.crouch, 0, 3, dt); a.cried = 0;
      if (a.t <= 0) { const r = Math.random(), lead = this.herd ? g.herdPos(this.herd, this) : null; if (g.isNight && r < .45 && !meat) { a.st = 'sleep'; a.t = 14 + r * 20; } else if (r < .5) { a.st = meat ? 'idle' : 'graze'; a.t = 5 + Math.random() * 9; } else { a.st = 'walk'; a.t = 6 + Math.random() * 9; const an = Math.random() * 6.28, R = 12 + Math.random() * 34; a.tx = (lead ? lead.x : this.x) + Math.cos(an) * R; a.tz = (lead ? lead.z : this.z) + Math.sin(an) * R; if (g.world.height(a.tx, a.tz) < -.4) { a.st = 'graze'; a.t = 4; } } if (Math.random() < .13) g.audio?.voice(this, 'idle'); }
      if (a.st === 'graze') { this.eat = !meat && g.world.height(this.x, this.z) > -.3 ? 1 : 0; } else if (a.st === 'sleep') this.sleep = 1; else if (a.st === 'walk') { const d = Math.hypot(a.tx - this.x, a.tz - this.z); if (d < 3) a.t = 0; dir = goto(a.tx, a.tz); want = this.walk * (d > 45 ? 1.7 : .85); } }
    // steer off steep ground and deep water
    if (want > 0) { const L = 4 + this.v * .9, w = g.world, s = o => { const x = this.x + Math.cos(this.h + o) * L, z = this.z + Math.sin(this.h + o) * L, y = w.height(x, z); return Math.max(0, (y - this.y) / L - .55) * 4 + (y < -sp.hip * .5 * this.scale ? 2 : 0) + (Math.max(Math.abs(x), Math.abs(z)) > 1090 ? 3 : 0); }; if (s(0) > .2) dir = this.h + (s(.7) < s(-.7) ? 1.1 : -1.1); }
    const lk = foe || a.threat || a.prey || (Math.hypot(g.player.x - this.x, g.player.z - this.z) < 26 ? g.player : null); this.lookY = lk ? angDelta(this.h, goto(lk.x, lk.z)) : Math.sin(g.time * .31 + this.seed) * .5 * (noise(g.time * .1, this.seed) > 0 ? 1 : 0); this.lookPt = lk ? clamp((lk.y + lk.sp.hip * lk.scale - this.y - sp.hip * this.scale * 1.3) / 20, -.4, .4) : 0;
    if (a.lost?.at) { this.lookY = Math.sin(g.time * 1.9 + this.seed) * .85; this.lookPt = -.45; }
    this.drive(dt, want, dir);
  }
}
const _w1 = new Q(), _w2 = new Q(), _w3 = new Q(), _v2 = new V3(), _n2 = new V3();
