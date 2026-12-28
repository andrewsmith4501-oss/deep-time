// Landmark quests: one challenge at each landmark, each teaching a power that stays in the bloodline.
import * as THREE from 'three';
import { clamp, lerp, damp, smooth, rng, noise, angDelta } from './util.js';
import { G, COMMON, patch } from './gfx.js';
import { Creature } from './creature.js';

export const POWERS = {
  resonance: { name: 'Resonance', active: 1, cd: 22, desc: 'A shockwave call that stuns every animal nearby.' },
  camo: { name: 'Camouflage', active: 1, cd: 35, desc: 'Fade into the ferns for 12 seconds. Hunters lose you.' },
  night: { name: 'Night eyes', desc: 'Always on. You see clearly after dark.' },
  renew: { name: 'Renewal', active: 1, cd: 60, desc: 'Heal almost half your health at once.' },
  fury: { name: 'Old King\u2019s fury', active: 1, cd: 40, desc: 'Hit 80% harder for 10 seconds.' },
  rush: { name: 'Ember rush', active: 1, cd: 12, desc: 'A burning dash that wounds whatever it hits.' },
  sea: { name: 'Seaborn', desc: 'Always on. Swim fast without tiring, and drink from the sea.' },
  wind: { name: 'Second wind', desc: 'Always on. Sprinting costs 40% less stamina.' },
  call: { name: 'Kin call', active: 1, cd: 90, desc: 'One of your own kind fights beside you for 75 seconds.' },
  primal: { name: 'Primal form', active: 1, cd: 120, desc: 'Grow huge, hit harder and heal for 18 seconds.' },
};
export const QUESTS = {
  lake: { title: 'The Singing Stones', power: 'resonance', hint: 'Watch the stones light up, then wake them in the same order.' },
  badlands: { title: 'The Painted Slabs', power: 'camo', hint: 'Pressing a slab flips it and its neighbours. Light all nine.' },
  drowned: { title: 'The Marsh Light', power: 'night', hint: 'Chase the light through the swamp before it fades.' },
  grove: { title: 'The Elders\u2019 Order', power: 'renew', hint: 'Trees count their years in rings. Wake the youngest stone first.' },
  bones: { title: 'The Old King\u2019s Bones', power: 'fury', hint: 'Five bones were scattered. Carry each one back to the heart stone.' },
  ember: { title: 'The Ember Harvest', power: 'rush', hint: 'Gather six embers from the slopes. Watch for falling fire.' },
  seaway: { title: 'The Tide Stones', power: 'sea', hint: 'Turning a stone also turns the next one. Point all four at the heart stone.' },
  gorge: { title: 'The Thunder Run', power: 'wind', hint: 'Run through every light before the storm catches you.' },
  prairie: { title: 'The Lost Hatchling', power: 'call', hint: 'Find the stray hatchling and lead it back to the heart stone.' },
};
export const POWER_IDS = Object.keys(POWERS);

const GOLD = [3.2, 1.9, .45], GREEN = [.5, 2.2, .9], BLUE = [.45, 1.7, 3.2], RED = [3.6, .8, .25];
const HUES = [[3.4, .9, .35], [3.0, 2.0, .35], [.6, 2.6, .8], [.45, 1.6, 3.4], [2.1, .7, 3.2]], TONES = [293.7, 370, 440, 493.9, 587.3];
const V3 = THREE.Vector3, _v = new V3(), TAU = Math.PI * 2, geos = {};
const geo = (k, f) => geos[k] ||= f();
const glowMat = c => patch(new THREE.MeshBasicMaterial({ color: new THREE.Color(...c) }), { id: 'glow' });
let stoneMat; const rockMat = () => stoneMat ||= patch(new THREE.MeshStandardMaterial({ color: 0x77736a, roughness: .88 }), { f: [['#include <map_fragment>', 'float q1=texture2D(uNoise,vWPos.xz*0.13+vWPos.y*0.21).r,q2=texture2D(uNoise,vWPos.xy*0.5+vWPos.z*0.37).g; diffuseColor.rgb*=mix(vec3(.55,.55,.50),vec3(1.15,1.10,1.0),q1)*(0.55+0.9*q2); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.09,.13,.04),smoothstep(0.52,0.72,q1)*0.7); diffuseColor.rgb*=1.0-uWet*0.35;'], ['#include <roughnessmap_fragment>', 'float roughnessFactor=mix(0.88,0.4,uWet);']] });
const monolith = s => geo('m' + s, () => { const g = new THREE.CylinderGeometry(.42, .72, 1, 9, 8), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), k = 1 + noise(Math.cos(a) * 1.3 + s * 7, Math.sin(a) * 1.3 + y * 2.2) * .20 + (Math.abs(Math.cos(a * 2 + s)) - .6) * .15; p.setXYZ(i, x * k, y + (y > .45 ? noise(x * 3 + s, z * 3) * .07 : 0) + .5, z * k * .78); } g.computeVertexNormals(); return g; });
const beamMat = c => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { ...G, col: { value: new THREE.Vector3(...c) }, k: { value: 1 } }, vertexShader: 'varying vec2 u; varying vec3 n_,w_; void main(){ u=uv; vec4 w=modelMatrix*vec4(position,1.0); w_=w.xyz; n_=normalize(mat3(modelMatrix)*vec3(position.x,0.0,position.z)); gl_Position=projectionMatrix*viewMatrix*w; }', fragmentShader: COMMON + 'varying vec2 u; varying vec3 n_,w_; uniform vec3 col; uniform float k; void main(){ vec3 V=normalize(cameraPosition-w_); float e=pow(abs(dot(normalize(vec3(V.x,0.0,V.z)),n_)),4.5); float r=texture2D(uNoise,vec2(u.x*0.5,u.y*1.5-uTime*0.05)).r; float d=length(cameraPosition-w_); gl_FragColor=vec4(col*k*e*pow(max(1.0-u.y,0.0),1.6)*(0.08+0.20*r)*mix(1.0,1.8,uNight)*smoothstep(5.0,26.0,d)*smoothstep(0.0,0.05,u.y),1.0); }' });

/** Quest scenery around one landmark; created when the player comes near. */
class Site {
  constructor(q, id) {
    this.q = q; this.id = id; this.game = q.game; this.w = q.game.world; const a = this.w.arenas[id]; this.x = a.x; this.z = a.z; this.y = this.w.height(a.x, a.z); this.g = new THREE.Group(); this.props = []; this.mode = 'idle'; this.t = 0; this.lit = [];
    q.game.scene.add(this.g); this.heart = this.stone(this.x, this.z, 3.4, 1.5, 0, GOLD); this.heart.heart = 1; const cap = this.glow(geo('gem', () => new THREE.OctahedronGeometry(.42)), GOLD, this.x, this.y + 4.3, this.z); this.cap = cap; this.beam = this.mkBeam(this.x, this.y, this.z, GOLD, 90, 1.5); DEF[id].build?.call(this); this.refresh();
  }
  get done() { return this.q.has(QUESTS[this.id].power); }
  refresh() { const c = this.done ? GREEN : GOLD; this.paint(this.cap, c, 1); this.beam.material.uniforms.col.value.set(...c); this.beam.material.uniforms.k.value = this.done ? .35 : 1; this.setGlow(this.heart, this.done ? .6 : 1, c); }
  mesh(gm, mat, x, y, z) { const m = new THREE.Mesh(gm, mat); m.position.set(x, y, z); this.g.add(m); return m; }
  glow(gm, c, x, y, z) { const m = this.mesh(gm, glowMat(c), x, y, z); m.base = c; m.k = 1; return m; }
  paint(m, c, k = 1) { if (c) m.base = c; m.k = k; m.material.color.setRGB(m.base[0] * k, m.base[1] * k, m.base[2] * k); }
  mkBeam(x, y, z, c, h = 40, r = 1) { const m = new THREE.Mesh(geo('beam', () => new THREE.CylinderGeometry(1, 1, 1, 20, 1, true).translate(0, .5, 0)), beamMat(c)); m.position.set(x, y - 1, z); m.scale.set(r, h, r); m.renderOrder = 23; m.frustumCulled = false; this.g.add(m); return m; }
  stone(x, z, h, w, rings, c) { const y = this.w.height(x, z), m = this.mesh(monolith((this.props.length % 4) + 1), rockMat(), x, y - .25, z); m.scale.set(w, h, w); m.rotation.y = Math.atan2(this.x - x, this.z - z) + (rings ? 0 : .4); m.castShadow = m.receiveShadow = true; const s = { m, x, y, z, h, w, r: [], col: c, k: .25, want: .25, i: this.props.length }; const n = rings || 1; for (let i = 0; i < n; i++) { const f = rings ? (i + 1) / (rings + 1) * .86 + .04 : .62, t = this.glow(geo('ring', () => { const q = new THREE.TorusGeometry(1, .055, 6, 40); q.rotateX(Math.PI / 2); return q; }), c, x, y + h * f, z); const R = lerp(.80, .52, f) * w; t.scale.set(R, 1.1, R * .82); t.rotation.y = m.rotation.y; s.r.push(t); } this.props.push(s); return s; }
  setGlow(s, k, c) { s.want = k; if (c) { s.col = c; for (const r of s.r) r.base = c; } }
  say(a, b, w) { this.game.toast(a, b, w); }
  note(i, v = .22) { const A = this.game.audio; if (A.ok) A.flute(TONES[i], A.c.currentTime + .01, .75, v); }
  thud() { const A = this.game.audio; if (A.ok) { A.tone(98, A.c.currentTime, .7, .12, 'sawtooth', 420, .02, 14); } }
  /** a walkable dry point between r0 and r1 metres from (x,z) */
  dry(x, z, r0, r1, lo = .5, ok) { let best = [x, z], bs = 1e9; for (let i = 0; i < 70; i++) { const a = Math.random() * TAU, R = lerp(r0, r1, Math.sqrt(Math.random())), X = x + Math.cos(a) * R, Z = z + Math.sin(a) * R, y = this.w.height(X, Z); if (y < lo || Math.max(Math.abs(X), Math.abs(Z)) > 1100) continue; this.w.normal(X, Z, _v); let s = (1 - _v.y) * 6; let py = this.w.height(x, z); for (let k = 1; k <= 10; k++) { const h = this.w.height(lerp(x, X, k / 10), lerp(z, Z, k / 10)); s += Math.max(0, Math.abs(h - py) / (R / 10) - .55) * 3 + (h < -1.2 ? 1.5 : 0); py = h; } if (ok) s += ok(X, Z); if (s < bs) { bs = s; best = [X, Z]; } if (s < .5) break; } return best; }
  begin() { const p = this.game.player; this.abort(true); this.mode = 'on'; this.t = 0; this.q.active = this; this.beam.material.uniforms.k.value = .3; DEF[this.id].begin.call(this, p); this.say(QUESTS[this.id].title, QUESTS[this.id].hint); this.game.audio.one('whoosh', { gain: .4, rate: .6, wet: .8 }); }
  abort(quiet) { if (this.mode === 'idle') return; this.mode = 'idle'; DEF[this.id].end?.call(this); this.extra?.forEach(m => this.g.remove(m)); this.extra = []; if (this.q.active === this) this.q.active = null; if (!quiet) this.refresh(); }
  temp(m) { (this.extra ||= []).push(m); return m; }
  fail(why) { this.abort(); this.thud(); this.say('Not this time', why, 1); }
  win() { this.abort(true); this.q.learn(QUESTS[this.id].power); this.refresh(); this.game.shake += .5; for (let i = 0; i < 26; i++) { const a = i / 26 * TAU; this.game.fx.add(this.x + Math.cos(a) * 2, this.y + 1, this.z + Math.sin(a) * 2, { vx: Math.cos(a) * 7, vz: Math.sin(a) * 7, vy: 3 + Math.random() * 4, g: 5, s: .25, l: 1.5, a: .9, k: 1, c: [6, 4, 1], dr: .8 }); } }
  targets() { if (this.done) return []; const L = this.mode === 'on' ? (DEF[this.id].targets?.call(this) || []) : []; return [...L, { x: this.x, z: this.z, y: this.y + 3.6, t: this.mode === 'on' ? DEF[this.id].heart?.call(this) || 'Start again' : 'Begin: ' + QUESTS[this.id].title, b: this.mode === 'on' ? 'Reset' : 'Begin', heart: 1, f: () => { const h = this.mode === 'on' && DEF[this.id].onHeart; if (h && h.call(this)) return; this.begin(); } }]; }
  tick(dt) { this.t += dt; const T = this.game.time; this.cap.rotation.y = T * .8; this.cap.position.y = this.y + 4.3 + Math.sin(T * 1.3) * .15; for (const s of this.props) { s.k = damp(s.k, s.want, 9, dt); const k = s.k * (.9 + .1 * Math.sin(T * 2 + s.i)); for (const r of s.r) this.paint(r, null, k); } if (this.mode === 'on') DEF[this.id].tick?.call(this, dt, this.game.player); }
  dispose() { this.abort(true); this.game.scene.remove(this.g); this.g.traverse(o => { if (o.material && o.material !== stoneMat) o.material.dispose(); }); }
}
const ring = (S, n, R, off = 0) => [...Array(n).keys()].map(i => { const a = i / n * TAU + off; return [S.x + Math.cos(a) * R, S.z + Math.sin(a) * R]; });
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0;[a[i], a[j]] = [a[j], a[i]]; } return a; };
const touchList = (S, L, t, b, f) => L.map(s => ({ x: s.x, z: s.z, y: s.y + (s.h || .4) + .5, t, b, f: () => f.call(S, s) }));

const DEF = {
  lake: { // repeat the melody
    build() { this.st = ring(this, 5, 9.5, .3).map(([x, z], i) => { const s = this.stone(x, z, 2.7 + (i % 2) * .5, 1.05, 0, HUES[i]); s.n = i; return s; }); },
    begin() { this.round = 0; this.next(); }, end() { this.st.forEach(s => this.setGlow(s, .25)); },
    targets() { return this.ph === 'play' ? touchList(this, this.st, 'Wake the stone', 'Touch', s => { s.k = 1.6; this.note(s.n); if (this.seq[this.i] === s.n) { if (++this.i >= this.seq.length) { if (++this.round > 2) return this.win(); this.ph = 'wait'; this.pt = 1.1; this.nxt = 1; } } else { this.thud(); this.st.forEach(q => { q.k = 0; }); this.ph = 'wait'; this.pt = 1.2; this.nxt = 0; this.say('The song breaks', 'Listen once more.', 1); } }) : []; },
    tick(dt) { if (this.ph === 'wait') { if ((this.pt -= dt) < 0) this.nxt ? this.next() : this.show(); } else if (this.ph === 'show') { const k = Math.floor((this.pt += dt) / .72); if (k !== this.sh) { this.sh = k; if (k >= 0 && k < this.seq.length) { this.st[this.seq[k]].k = 2.2; this.note(this.seq[k]); } else if (k >= this.seq.length) { this.ph = 'play'; this.i = 0; } } } },
    text() { return this.ph === 'play' ? `Repeat the song: ${this.i} of ${this.seq.length}` : 'Watch and listen'; },
  },
  badlands: { // lights out
    build() { this.sl = []; const S = 6.2; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const x = this.x + 15 + i * S, z = this.z + j * S, y = this.w.height(x, z), g = geo('slab', () => { const q = new THREE.BoxGeometry(5.5, .5, 5.5, 6, 1, 6), p = q.attributes.position; for (let k = 0; k < p.count; k++) p.setY(k, p.getY(k) + noise(p.getX(k) * .7, p.getZ(k) * .7) * .05); q.computeVertexNormals(); return q; }), m = this.mesh(g, rockMat(), x, y + .02, z); m.receiveShadow = true; const e = this.glow(geo('slabg', () => { const q = new THREE.RingGeometry(1.45, 1.8, 4); q.rotateX(-Math.PI / 2); q.rotateY(Math.PI / 4); return q; }), RED, x, y + .33, z); const d = this.glow(geo('slabd', () => { const q = new THREE.CircleGeometry(.62, 24); q.rotateX(-Math.PI / 2); return q; }), RED, x, y + .33, z); this.sl.push({ x, z, y, m, e, d, on: true, i: i + 1, j: j + 1 }); } this.drawSl(); },
    begin() { this.sl.forEach(s => { s.on = true; }); const n = shuffle([...Array(9).keys()]).slice(0, 3 + (Math.random() * 2 | 0)); n.forEach(k => this.flip(this.sl[k])); this.moves = 0; this.drawSl(); }, end() { this.drawSl(); },
    targets() { return touchList(this, this.sl, 'Press the slab', 'Press', s => { this.flip(s); this.moves++; this.game.audio.play(this.game.audio.ok && this.game.audio.thump(2, 'rock'), { gain: .6 }); this.note(this.sl.filter(q => q.on).length % 5, .12); this.drawSl(); if (this.sl.every(q => q.on)) this.win(); }); },
    text() { return `Light every slab: ${this.sl.filter(s => s.on).length} of 9`; },
  },
  drowned: { // chase a wisp
    begin() { this.n = 0; const o = this.wisp = this.temp(this.glow(geo('orb', () => new THREE.SphereGeometry(.34, 16, 12)), [1.2, 3.2, 1.6], this.x, this.y + 3, this.z)); this.wb = this.temp(this.mkBeam(this.x, this.y, this.z, [.5, 2.4, 1], 30, .7)); this.to = [this.x, this.z]; o.position.set(this.x, this.y + 3, this.z); this.hop(); },
    tick(dt, p) { const o = this.wisp.position, y = Math.max(0, this.w.height(o.x, o.z)) + 1.7 + Math.sin(this.game.time * 2.1) * .4; o.x = damp(o.x, this.to[0], 1.5, dt); o.z = damp(o.z, this.to[1], 1.5, dt); o.y = damp(o.y, y, 4, dt); this.wb.position.set(o.x, o.y - 1.5, o.z); if (Math.random() < dt * 16) this.game.fx.add(o.x, o.y, o.z, { vx: Math.random() - .5, vz: Math.random() - .5, vy: -.3, s: .10, l: 1, a: .8, k: 1, c: [2, 6, 3] }); this.tl -= dt; this.paint(this.wisp, null, .5 + .8 * clamp(this.tl / this.tm)); if (Math.hypot(p.x - o.x, p.z - o.z) < 4 + p.r + p.reach * .3 && this.tm - this.tl > 1) { this.note(this.n % 5); if (++this.n >= 7) return this.win(); this.hop(); } else if (this.tl < 0) this.fail('The light faded. Touch the heart stone to call it back.'); },
    text() { return `Catch the light: ${this.n} of 7, ${Math.ceil(this.tl)} s`; }, mark() { const o = this.wisp.position; return [[o.x, o.y + 1, o.z, 'Light']]; },
  },
  grove: { // count the rings
    build() { const n = shuffle([2, 3, 4, 6, 7]); this.st = ring(this, 5, 10.5, .9).map(([x, z], i) => { const s = this.stone(x, z, 4.4, 1.5, n[i], [1.0, 2.4, .7]); s.n = n[i]; return s; }); },
    begin() { this.i = 0; this.ord = [2, 3, 4, 6, 7]; this.st.forEach(s => { s.on = 0; this.setGlow(s, .35); }); }, end() { this.st.forEach(s => this.setGlow(s, .25)); },
    targets() { return touchList(this, this.st.filter(s => !s.on), 'Wake the elder', 'Touch', s => { if (s.n === this.ord[this.i]) { s.on = 1; s.k = 2.4; this.setGlow(s, 1.5); this.note(this.i); if (++this.i > 4) this.win(); } else { this.thud(); this.i = 0; this.st.forEach(q => { q.on = 0; this.setGlow(q, .35); }); this.say('The elders sleep again', 'Fewer rings means fewer years.', 1); } }); },
    text() { return `Youngest to oldest: ${this.i} of 5 awake`; },
  },
  bones: { // fetch
    begin() { this.n = 0; this.held = null; this.bn = [...Array(5).keys()].map(() => { const [x, z] = this.dry(this.x, this.z, 38, 95), y = this.w.height(x, z), m = this.temp(this.mesh(geo('bone', () => { const a = new THREE.CapsuleGeometry(.13, 1.3, 4, 10), q = [a]; const P = [], N = [], I = []; let o = 0; const add = g => { const p = g.attributes.position, nn = g.attributes.normal, ix = g.index; for (let i = 0; i < p.count; i++) { P.push(p.getX(i), p.getY(i), p.getZ(i)); N.push(nn.getX(i), nn.getY(i), nn.getZ(i)); } for (let i = 0; i < ix.count; i++) I.push(ix.getX(i) + o); o += p.count; }; add(a); for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) add(new THREE.SphereGeometry(.2, 10, 8).translate(sx * .14, sy * .76, 0)); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I); return g; }), this.boneM ||= patch(new THREE.MeshStandardMaterial({ color: 0xe2d6b8, roughness: .6, emissive: 0x6a4a18 }), { id: 'bonem' }), x, y + .5, z)); m.rotation.set(.4, Math.random() * 6, 1.3); m.castShadow = true; return { x, y, z, m, b: this.temp(this.mkBeam(x, y, z, GOLD, 34, .7)) }; }); },
    targets() { return this.held ? [] : touchList(this, this.bn.filter(b => !b.got), 'Pick up the bone', 'Take', b => { b.got = 1; this.held = b; b.b.visible = false; this.game.audio.one('crunch', { gain: .3, rate: 1.4 }); }); },
    heart() { return this.held ? 'Place the bone' : 'Start again'; }, onHeart() { if (!this.held) return false; const b = this.held, a = this.n / 5 * TAU; this.held = null; b.m.position.set(this.x + Math.cos(a) * 2.2, this.y + .35, this.z + Math.sin(a) * 2.2); b.m.rotation.set(Math.PI / 2, 0, a); this.note(this.n); if (++this.n > 4) this.win(); return true; },
    tick(dt, p) { if (this.held) { p.mouthPos(_v); this.held.m.position.copy(_v); this.held.m.rotation.set(Math.PI / 2, 0, -p.h); this.held.m.scale.setScalar(clamp(p.sp.hip * p.scale * .45, .5, 1.6)); } },
    text() { return this.held ? 'Carry the bone to the heart stone' : `Bones returned: ${this.n} of 5`; }, mark() { return this.held ? [[this.x, this.y + 5, this.z, 'Heart stone']] : this.bn.filter(b => !b.got).map(b => [b.x, b.y + 2, b.z, 'Bone']); },
  },
  ember: { // timed gathering under falling rock
    begin(p) { this.n = 0; this.bombs = []; this.bt = 2; let L = 0, x = this.x, z = this.z; this.em = [...Array(6).keys()].map(() => { const [X, Z] = this.dry(x, z, 26, 52, 1, (a, b) => Math.max(0, Math.hypot(a - this.x, b - this.z) - 120) * .1); L += Math.hypot(X - x, Z - z); x = X; z = Z; const y = this.w.height(X, Z); return { x: X, y, z: Z, m: this.temp(this.glow(geo('gem', () => new THREE.OctahedronGeometry(.42)), RED, X, y + 1.2, Z)), b: this.temp(this.mkBeam(X, y, Z, RED, 40, .8)) }; }); this.tl = L / (p.run * .42) + 26; },
    end() { this.bombs?.forEach(b => { this.g.remove(b.m); this.g.remove(b.r); }); this.bombs = []; },
    tick(dt, p) { this.tl -= dt; for (const e of this.em) { if (e.got) continue; e.m.rotation.y += dt * 2; if (Math.hypot(p.x - e.x, p.z - e.z) < 2.6 + p.r + p.reach * .25 && Math.abs(p.y - e.y) < 7) { e.got = 1; e.m.visible = e.b.visible = false; this.note(this.n % 5); if (++this.n > 5) return this.win(); } } if (this.tl < 0) return this.fail('The embers went cold. Touch the heart stone to try again.');
      if ((this.bt -= dt) < 0) { this.bt = 1.5 + Math.random() * 1.6; const a = Math.random() * TAU, R = Math.random() * 9, x = p.x + Math.cos(p.h) * p.v * 1.5 + Math.cos(a) * R, z = p.z + Math.sin(p.h) * p.v * 1.5 + Math.sin(a) * R, y = this.w.height(x, z), r = this.glow(geo('warn', () => { const q = new THREE.RingGeometry(.86, 1, 36); q.rotateX(-Math.PI / 2); return q; }), RED, x, y + .35, z); r.scale.setScalar(4.2); this.w.normal(x, z, _v); r.quaternion.setFromUnitVectors(new V3(0, 1, 0), _v); this.bombs.push({ x, y, z, t: 1.7, r, m: this.glow(geo('bomb', () => new THREE.IcosahedronGeometry(.8, 1)), RED, x, y + 90, z) }); }
      for (let i = this.bombs.length - 1; i >= 0; i--) { const b = this.bombs[i]; b.t -= dt; b.m.position.set(b.x + b.t * 9, b.y + b.t * 48, b.z); b.m.rotation.x += dt * 5; this.paint(b.r, null, .4 + .6 * Math.abs(Math.sin(b.t * 9))); if (Math.random() < dt * 40) this.game.fx.add(b.m.position.x, b.m.position.y, b.m.position.z, { s: .8, gs: 1.2, l: .8, a: .5, c: [2.2, .8, .3] }); if (b.t < 0) { this.g.remove(b.m); this.g.remove(b.r); this.bombs.splice(i, 1); const g = this.game, d = Math.hypot(p.x - b.x, p.z - b.z); g.fx.dust(b.x, b.y, b.z, 2.2, 14, [1.6, .5, .2]); g.audio.one('hit', { pos: b, gain: 1, ref: 18, rate: .6, wet: .6 }); g.shake += .7 / (1 + d / 10); if (d < 4.2 && p.y < b.y + 5) { g.cause = 'Burned on Mount Ember.'; p.hurt(p.maxHp * .14); } } } },
    text() { return `Embers: ${this.n} of 6, ${Math.max(0, Math.ceil(this.tl))} s`; }, mark() { return this.em.filter(e => !e.got).map(e => [e.x, e.y + 2, e.z, 'Ember']); },
  },
  seaway: { // coupled rotation
    build() { this.st = ring(this, 4, 9.5, Math.PI / 4).map(([x, z], i) => { const s = this.stone(x, z, 2.2, 1.25, 0, BLUE); s.n = i; s.d = 0; s.a = 0; s.in = Math.atan2(this.z - z, this.x - x); s.p = this.glow(geo('arrow', () => { const q = new THREE.ConeGeometry(.42, 1.9, 4); q.rotateZ(-Math.PI / 2); q.translate(.35, 0, 0); return q; }), BLUE, x, s.y + 2.75, z); return s; }); this.turnAll(1); },
    begin() { this.st.forEach(s => { s.d = 0; }); do { this.st.forEach(s => { s.d = 0; }); for (let i = 0; i < 4; i++) for (let k = Math.random() * 4 | 0; k > 0; k--) this.turn(i); } while (this.st.filter(s => s.d % 4).length < 3); }, end() { },
    targets() { return touchList(this, this.st, 'Turn the stone', 'Turn', s => { this.turn(s.n); this.note(s.n, .14); s.k = 1.6; if (this.st.every(q => q.d % 4 === 0)) this.win(); }); },
    tick(dt) { this.turnAll(1 - Math.exp(-8 * dt)); }, text() { return `Stones facing the heart: ${this.st.filter(s => s.d % 4 === 0).length} of 4`; },
  },
  gorge: { // checkpoint race
    begin(p) { this.n = 0; let x = this.x, z = this.z, L = 0, h = Math.random() * TAU; this.cp = [...Array(9).keys()].map(i => { const [X, Z] = this.dry(x, z, 26, 40, .4, (a, b) => Math.abs(angDelta(h, Math.atan2(b - z, a - x))) * .55 + Math.max(0, Math.hypot(a - this.x, b - this.z) - 190) * .05); h = Math.atan2(Z - z, X - x); L += Math.hypot(X - x, Z - z); x = X; z = Z; const y = this.w.height(X, Z), m = this.temp(this.glow(geo('gate', () => new THREE.TorusGeometry(2.6, .1, 8, 44)), BLUE, X, y + 2.4, Z)); m.rotation.y = -h + Math.PI / 2; return { x: X, y, z: Z, m, b: this.temp(this.mkBeam(X, y, Z, BLUE, 46, .9)) }; }); this.tl = L / (p.run * .50) + 11; this.upd(); },
    tick(dt, p) { this.tl -= dt; const c = this.cp[this.n]; if (Math.hypot(p.x - c.x, p.z - c.z) < 3.4 + p.r + p.reach * .25 && Math.abs(p.y - c.y) < 9) { this.note(this.n % 5); if (++this.n > 8) return this.win(); this.upd(); } if (this.tl < 0) { G.uFlash.value = 1; this.game.audio.one('thunder', { gain: .8 }); this.fail('The storm caught you. Touch the heart stone to run again.'); } },
    text() { return `Lights: ${this.n} of 9, ${Math.max(0, this.tl).toFixed(1)} s`; }, mark() { const c = this.cp[this.n]; return c ? [[c.x, c.y + 5.4, c.z, 'Next light']] : []; },
  },
  prairie: { // escort
    begin(p) { const g = this.game, [x, z] = this.dry(this.x, this.z, 80, 115), id = p.sp === g.kinds.para.sp ? 'trike' : 'para', c = this.kid = new Creature(g, g.kinds[id], x, z, { scale: id === 'trike' ? .24 : .26 }); c.escort = 1; c.maxHp = c.hp = Math.max(130, c.maxHp * 2); g.crs.push(c); this.met = 0; this.amb = 0; },
    end() { const c = this.kid; if (c) { c.escort = 0; if (!c.dead && this.q.has('call') === false) c.ai.fear = 0; this.kid = null; } this.foes = null; },
    tick(dt, p) { const c = this.kid, g = this.game; if (c.dead || !g.crs.includes(c)) return this.fail('The hatchling was lost. Touch the heart stone to try again.'); const d = Math.hypot(c.x - p.x, c.z - p.z), dh = Math.hypot(c.x - this.x, c.z - this.z); if (!this.met && d < 9 + p.reach) { this.met = 1; c.lead = p; g.audio.voice(c, 'call'); this.say('It trusts you', 'Lead it home. Stay close.'); } c.lead = this.met && d < 60 ? p : null; if (this.met && !this.amb && dh < 62) { this.amb = 1; const [x, z] = this.dry(c.x, c.z, 34, 44), n = p.scale > .8 && p.sp.stat.hp > 300 ? 2 : 1; for (let i = 0; i < n; i++) { const r = new Creature(g, g.kinds.raptor, x + i * 3, z, { scale: clamp(.42 + p.scale * .25, .45, .7), herd: 'amb' }); r.ai.hunger = 1; r.ai.prey = c; g.crs.push(r); } this.say('Raptors', 'They are after the hatchling. Drive them off.', 1); g.audio.sting('hunted'); } if (this.met && (dh < 10 || dh < 19 && Math.hypot(p.x - this.x, p.z - this.z) < 14)) { g.audio.voice(c, 'call'); this.win(); } },
    text() { return !this.met ? 'Find the lost hatchling' : `Lead it home: ${Math.round(Math.hypot(this.kid.x - this.x, this.kid.z - this.z))} m`; }, mark() { const c = this.kid; return c ? [[c.x, c.y + 2, c.z, 'Hatchling'], ...(this.met ? [[this.x, this.y + 5, this.z, 'Home']] : [])] : []; },
  },
};
Object.assign(Site.prototype, {
  next() { this.seq = [...Array(3 + this.round)].map(() => Math.random() * 5 | 0); this.show(); }, show() { this.ph = 'show'; this.pt = -.9; this.sh = -9; this.i = 0; },
  flip(s) { for (const q of this.sl) if (Math.abs(q.i - s.i) + Math.abs(q.j - s.j) < 2) q.on = !q.on; }, drawSl() { for (const s of this.sl) for (const m of [s.e, s.d]) this.paint(m, s.on ? GOLD : [.5, .10, .05], s.on ? 1 : .6); },
  hop() { const p = this.game.player; this.to = this.dry(this.to[0], this.to[1], 24, 46, -.5, (a, b) => Math.max(0, Math.hypot(a - this.x, b - this.z) - 120) * .1); const d = Math.hypot(this.to[0] - p.x, this.to[1] - p.z); this.tm = this.tl = d / (p.walk * 1.1 + p.run * .16) + 9; },
  upd() { this.cp.forEach((c, i) => { c.m.visible = c.b.visible = i >= this.n && i < this.n + 3; this.paint(c.m, i === this.n ? GOLD : BLUE, i === this.n ? 1.2 : .4); c.b.material.uniforms.col.value.set(...(i === this.n ? GOLD : BLUE)); c.b.material.uniforms.k.value = i === this.n ? 1.2 : .4; }); },
  turn(i) { this.st[i].d++; this.st[(i + 1) % 4].d++; }, turnAll(k) { for (const s of this.st) { s.a = lerp(s.a, s.d, k); s.p.rotation.y = -(s.in + s.a * Math.PI / 2); this.paint(s.p, s.d % 4 === 0 ? GOLD : BLUE, 1); } },
});

export class Quests {
  constructor(game) { this.game = game; this.sites = {}; this.active = null; const m = this.ptr = new THREE.Mesh(new THREE.OctahedronGeometry(.28), glowMat([4, 3.6, 2.2])); m.scale.y = 1.6; m.visible = false; game.scene.add(m); }
  has(k) { return !!this.game.st?.skills.includes(k); }
  reset() { for (const k in this.sites) this.sites[k].dispose(); this.sites = {}; this.active = null; this.ptr.visible = false; }
  learn(k) { const g = this.game, s = g.st; if (this.has(k)) return; s.skills.push(k); g.audio.sting('nest'); const P = POWERS[k]; g.toast(P.name, P.desc); if (P.active) { if (!s.slot) g.toast('New power ready', g.touchUI ? 'Tap the Power button to use it.' : `Press ${g.pad.name('power')} to use it.`); s.slot = k; } g.goal('quest'); if (s.skills.length >= 5) g.goal('five'); if (s.skills.length === 9 && !this.has('primal')) { s.skills.push('primal'); s.slot = 'primal'; g.toast('Primal form', 'You have learned all nine. ' + POWERS.primal.desc); g.goal('primal'); } g.st.g = Math.min(1, g.st.g + .05); g.saveNow(); g.powerUI(); }
  update(dt) {
    const g = this.game, p = g.player, A = g.world.arenas; for (const id in A) { const d = Math.hypot(p.x - A[id].x, p.z - A[id].z), s = this.sites[id]; if (!s && d < 330) this.sites[id] = new Site(this, id); else if (s && d > 390) { if (this.active === s) s.fail('You left the challenge behind.'); s.dispose(); delete this.sites[id]; } } for (const k in this.sites) this.sites[k].tick(dt);
  }
  /** nearest thing the player can touch */
  context() { const p = this.game.player; this.ptr.visible = false; if (p.fly || p.dead) return null; const r = Math.min(p.reach * .75, 7), fx = p.x + Math.cos(p.h) * r, fz = p.z + Math.sin(p.h) * r; let b = null, bd = 3.9 + p.r * .5; for (const k in this.sites) { const s = this.sites[k]; if (Math.hypot(p.x - s.x, p.z - s.z) > 140) continue; if (this.active && this.active !== s) continue; for (const t of s.targets()) { const d = Math.min(Math.hypot(t.x - fx, t.z - fz), Math.hypot(t.x - p.x, t.z - p.z) + .8) + (t.heart && this.active ? .8 : 0); if (d < bd) { bd = d; b = t; } } } if (!b) return null; this.ptr.visible = true; this.ptr.position.set(b.x, b.y + .9 + Math.sin(this.game.time * 4) * .12, b.z); this.ptr.rotation.y = this.game.time * 2; return { k: 'quest', t: b.t, b: b.b, o: b, f: b.f }; }
  text() { const a = this.active; return a ? DEF[a.id].text.call(a) : null; }
  marks() { const a = this.active; return a && DEF[a.id].mark ? DEF[a.id].mark.call(a) : []; }
}
