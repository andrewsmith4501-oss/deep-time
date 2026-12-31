// What happens when animals collide with intent: holding on, shaking, dragging, recoil, stumbles, knockdowns and falls.
import * as THREE from 'three';
import { clamp, lerp, smooth, angDelta } from './util.js';
const _m = new THREE.Vector3(), mass = c => c.sp.mass * c.massK();

/** A strike has landed. Decide whether the jaws hold on; either way the damage adds up to dm. */
export function land(g, a, t, dm, area, strong) {
  const r = mass(t) / mass(a), flying = c => c.fly || c.sp.gait === 'fly';
  const can = area === 'bite' && a.sp.diet === 'meat' && a.sp.teeth && !flying(a) && !flying(t) && !a.gr && !a.held && !a.air && !t.held && !t.gr && !t.den && !t.dead && a.swim < .5 && t.swim < .5 && r < 3.5 && !(t.brace > .5) && !(t.player && g.time - (g.grabT ?? -99) < 7);
  const want = r < .2 || strong || (a.player && t.hp - dm <= 0) ? 1 : a.player ? .5 : .4;
  if (can && Math.random() < want) {
    if (t.player) { g.grabT = g.time; if (!g.grabTip) { g.grabTip = 1; g.toast('Caught', 'Keep hitting attack to break free.', 1); } }
    a.mouthPos(_m); const c = Math.cos(t.h), s = Math.sin(t.h), dx = _m.x - t.x, dz = _m.z - t.z, L = t.sp.len * t.scale * .32, q = a.gr = { t, u: 0, dur: lerp(.8, 1.4, smooth(40, 5000, mass(a))), dm: dm * .5 / 3, k: 0, ph: 0, carry: r < .09, lx: clamp(dx * c + dz * s, -L, L), lz: clamp(-dx * s + dz * c, -t.r, t.r), w: 1 / (1 + r) };
    t.held = a; t.cm = (t.cm || new THREE.Vector3()).copy(_m); if (!t.player) { t.stum = 0; t.dn = null; } t.hurt(dm * .5, a, { grab: 1 }); if (q.t !== t) return; g.audio.one('tear', at(g, t, .35));
  } else t.hurt(dm, a, { blow: area !== 'bite' || !!a.sp.ram, strong });
}
const at = (g, c, gain) => ({ pos: c.player || c.held?.player ? null : { x: c.x, y: c.y + 1, z: c.z }, gain, ref: 10 });

/** Throw the body around: every hit pushes away from where it came from. */
export function react(c, d, from, o = {}) {
  if (!from || from === c) return; const g = c.game, hv = smooth(40, 5000, mass(c)), an = angDelta(c.h, Math.atan2(from.z - c.z, from.x - c.x)), fx = Math.cos(an), sz = Math.sin(an), rm = clamp(mass(from) / mass(c), 0, 6), f = clamp(d / c.maxHp * 2.2 + rm * .16, .06, 1) * (o.tick ? .5 : 1);
  c.kr = (c.kr || 0) - sz * f * 4.2; c.kyv = (c.kyv || 0) + sz * f * 3.4 * (fx > -.3 ? 1 : -1); c.kp = (c.kp || 0) + fx * f * 1.7; c.hitF = f; c.fallTo = Math.abs(sz) > .15 ? -Math.sign(sz) : c.fallTo || 1;
  if (c.dead || c.held || c.fly || c.air || c.sp.gait === 'fly' || c.swim > .4 || o.tick || o.grab) return;
  const down = !c.player && !c.dn && c.brace < .5 && mass(c) < 26000 && ((o.blow && rm > .35 && f > .30) || (rm > 1.6 && f > .5 && c.v > c.run * .4)) && Math.random() < (o.strong ? .9 : .6);
  if (down) { c.dn = { u: 0, dur: lerp(1.5, 2.7, hv), hit: 0 }; c.deadSide = c.fallTo; c.dv = clamp(c.v / c.run); c.atkT = -1; if (c.gr) release(g, c); }
  else if (!c.stum && f > .22 && c.v > c.run * .35) c.stum = 1;
}

export function release(g, a) {
  const q = a.gr, t = q.t; a.gr = null; if (t.held !== a) return; t.held = null; const s = a.atkSide || 1;
  if (q.carry) { t.air = true; t.vy = 3 + a.sp.hip * a.scale * .5; t.y = Math.max(t.y, t.cm.y - t.sp.hip * t.scale * .85); const v = 3 + a.sp.hip * a.scale * 1.1, h = a.h - s * .9; t.kx = Math.cos(h) * v; t.kz = Math.sin(h) * v; t.tos = 1; g.audio.one('whoosh', at(g, t, .3)); }
  else if (!t.dead) { t.kx = (t.kx || 0) + Math.cos(a.h) * 2.4 * q.w; t.kz = (t.kz || 0) + Math.sin(a.h) * 2.4 * q.w; if (!t.player && q.w > .55 && !t.dn && Math.random() < .55) { t.dn = { u: 0, dur: 1.7, hit: 0 }; t.deadSide = t.fallTo || 1; t.dv = 0; } }
}

/** Every held animal, once a frame. The jaws are the anchor; the heavier of the two gives less ground. */
export function tick(g, dt) {
  const all = [...g.all()]; for (const a of all) {
    const q = a.gr; if (!q) { a.gK = Math.max(0, (a.gK || 0) - dt * 6); continue; } const t = q.t; if (a.dead || t.held !== a || !all.includes(t)) { if (t.held === a) release(g, a); a.gr = null; continue; }
    const hv = a.hv || 0, near = Math.hypot(a.x - g.player.x, a.z - g.player.z) < 70, mine = a.player || t.player; q.u += dt / q.dur; q.ph += dt * 6.283 * lerp(4.4, 2.1, hv) * lerp(1, .75, 1 - q.w); a.gK = smooth(0, .10, q.u) * smooth(1, .88, q.u); a.gs = Math.sin(q.ph) * a.gK;
    a.mouthPos(_m); t.cm.copy(_m); a.v = Math.min(a.v, a.walk * .55); t.v = 0; a.lookY = 0;
    if (q.carry) { t.air = true; t.vy = 0; t.x = _m.x; t.z = _m.z; t.y = g.world.height(_m.x, _m.z); }
    else { const c = Math.cos(t.h), s = Math.sin(t.h), hx = t.x + c * q.lx - s * q.lz, hz = t.z + s * q.lx + c * q.lz, k = Math.min(1, dt * 15), dx = (_m.x - hx) * k, dz = (_m.z - hz) * k; t.x += dx * q.w; t.z += dz * q.w; a.x -= dx * (1 - q.w); a.z -= dz * (1 - q.w); t.h += a.gs * dt * 1.7 * q.w; t.kr = (t.kr || 0) + a.gs * dt * 15 * q.w; t.kyv = (t.kyv || 0) + a.gs * dt * 9 * q.w; }
    if (q.k < 3 && q.u > .22 * (q.k + 1)) { q.k++; if (t.dead) g.onHurt(t, q.dm, a, 1); else t.hurt(q.dm, a, { tick: 1 }); if (near) g.audio.one(q.k === 2 ? 'chew' : 'tear', at(g, t, .30)); if (mine) { g.shake += lerp(.10, .28, hv); g.pad.rumble(.55, .4, 90); } if (near && t.sp.hip * t.scale > .7 && g.world.surface(t.x, t.z) !== 'water') g.fx.dust(t.x, g.world.height(t.x, t.z), t.z, t.sp.hip * t.scale * .35, 4); }
    if (q.u >= 1) release(g, a);
  }
}
export const struggle = p => { const a = p.held; if (!a?.gr) return; a.gr.u += .13; p.kr = (p.kr || 0) + (Math.random() - .5) * 6; p.kyv = (p.kyv || 0) + (Math.random() - .5) * 6; p.game.shake += .12; p.game.pad.rumble(.3, .5, 60); };

/** Topple under gravity: the knees go, the weight tips, it lands and rebounds once. Returns [how far over, legs folding, late parts]. */
export const fallCurve = u => { const f = q => { if (q <= .12) return 0; if (q < .72) { const w = (q - .12) / .6; return w * w * (.75 + .25 * w); } return 1 - .085 * Math.exp(-(q - .72) * 8) * Math.abs(Math.sin((q - .72) * 15)); }; return [f(u), smooth(0, .34, u) * smooth(.85, .5, u), f(u - .13)]; };

/** The moment the body meets the ground. */
export function thump(c) {
  const g = c.game, h = c.sp.hip * c.scale, m = mass(c), d = Math.hypot(c.x - g.cam.position.x, c.z - g.cam.position.z); if (d > 160) return; const gy = g.world.height(c.x, c.z), k = m > 15000 ? 4 : m > 3000 ? 3 : m > 500 ? 2 : m > 60 ? 1 : 0;
  if (gy < -.1) { g.fx.splash(c.x, c.z, clamp(h * .8, .3, 3), 14); g.audio.one('splash', { pos: { x: c.x, y: 0, z: c.z }, gain: .5, ref: 12, rate: clamp(1.3 - h * .15, .6, 1.3) }); }
  else { const L = c.sp.len * c.scale * .28; for (const o of [-1, 0, 1]) { const x = c.x + Math.cos(c.h) * L * o, z = c.z + Math.sin(c.h) * L * o; g.fx.dust(x, g.world.height(x, z), z, clamp(h * .55, .15, 2.6), h > 1 ? 7 : 3); } g.audio.one('fall', { pos: c.player ? null : { x: c.x, y: gy, z: c.z }, gain: [.16, .3, .5, .85, 1.1][k], ref: 12, wet: .15 + k * .06, rate: [1.5, 1.25, 1, .8, .62][k] * (.95 + Math.random() * .1) }); }
  g.shake += clamp(m / 9000, 0, .9) / (1 + d / 16); if (d < 30) g.pad.rumble(clamp(m / 8000), .1, 180);
}
export function feathers(fx, p, s, n, col) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, v = .6 + Math.random() * 2.2; fx.add(p.x, p.y, p.z, { vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: .8 + Math.random() * 1.8, g: 1.1, s: s * (.05 + Math.random() * .05), gs: 0, l: 1.4 + Math.random() * 1.4, a: .8, c: col, dr: 2.6 }); } }
