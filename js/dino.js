// Sculpts each species as a smooth volume (signed distance field), turns it into a skinned mesh and builds the hide shader.
import * as THREE from 'three';
import { clamp, lerp, smooth, rng, tick } from './util.js';
import { G, patch } from './gfx.js';
import { SPECIES } from './species.js';

// ---------- shape evaluation ----------
function expand(st, ghost0) { // Catmull-Rom resample of stations -> segments
  const n = st.length, sub = 4, out = [], P = i => st[clamp(i, 0, n - 1)];
  for (let i = 0; i < n - 1; i++) for (let k = 0; k < sub; k++) { const t = k / sub, a = i === 0 && ghost0 ? ghost0 : P(i - 1), b = P(i), c = P(i + 1), d = P(i + 2); out.push([0, 1, 2, 3, 4].map(q => .5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t)).concat(i + t)); }
  out.push(st[n - 1].slice(0, 5).concat(n - 1));
  const S = []; for (let i = 0; i < out.length - 1; i++) { const a = out[i], b = out[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], L = Math.hypot(dx, dy, dz) || 1e-6, d = [dx / L, dy / L, dz / L]; let s = Math.abs(d[2]) > .8 ? [1, 0, 0] : [0, 0, 1]; const k = s[0] * d[0] + s[1] * d[1] + s[2] * d[2]; s = s.map((v, q) => v - d[q] * k); const l = Math.hypot(...s); s = s.map(v => v / l); const u = [s[1] * d[2] - s[2] * d[1], s[2] * d[0] - s[0] * d[2], s[0] * d[1] - s[1] * d[0]]; S.push(new Float64Array([a[0], a[1], a[2], ...d, ...s, ...u, L, Math.max(.004, a[3]), Math.max(.004, b[3]), Math.max(.004, a[4]), Math.max(.004, b[4]), a[5], b[5]])); }
  return S;
}
let hitU = 0;
function segD(S, x, y, z) { // min distance to a chain; writes the station parameter to hitU
  let best = 1e9; for (let i = 0; i < S.length; i++) { const q = S[i], px = x - q[0], py = y - q[1], pz = z - q[2]; let t = (px * q[3] + py * q[4] + pz * q[5]) / q[12]; t = t < 0 ? 0 : t > 1 ? 1 : t; const L = q[12] * t, rx = px - q[3] * L, ry = py - q[4] * L, rz = pz - q[5] * L, w = rx * q[3] + ry * q[4] + rz * q[5], s = rx * q[6] + ry * q[7] + rz * q[8], u = rx * q[9] + ry * q[10] + rz * q[11], ru = q[13] + (q[14] - q[13]) * t, rs = q[15] + (q[16] - q[15]) * t, m = ru < rs ? ru : rs, a = u / ru, b = s / rs, c = w / m, k0 = Math.sqrt(a * a + b * b + c * c); let d; if (k0 < 1e-4) d = -m; else { const a1 = a / ru, b1 = b / rs, c1 = c / m; d = k0 * (k0 - 1) / Math.sqrt(a1 * a1 + b1 * b1 + c1 * c1); if (d < -m) d = -m; } if (d < best) { best = d; hitU = q[17] + (q[18] - q[17]) * t; } }
  return best;
}
function ellD(e, x, y, z) { const px = x - e.e[0], py = y - e.e[1], pz = z - e.e[2], c = e.c0, s = e.s0, lx = px * c + py * s, ly = -px * s + py * c, r = e.r, a = lx / r[0], b = ly / r[1], d = pz / r[2], k0 = Math.sqrt(a * a + b * b + d * d); if (k0 < 1e-4) return -Math.min(...r); const a1 = a / r[0], b1 = b / r[1], d1 = d / r[2]; return Math.max(-Math.min(r[0], r[1], r[2]), k0 * (k0 - 1) / Math.sqrt(a1 * a1 + b1 * b1 + d1 * d1)); }
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * .25; };

/** Build rig description, shape list and distance function for a species */
function shape(sp) {
  const bones = [], bi = {}, addBone = (n, x, y, z, parent) => { bi[n] = bones.length; bones.push({ n, p: [x, y, z], parent }); return n; };
  const parts = [];
  const chain = (st, o) => { const joints = [[o.bone || null, -1]]; const isM = o.mirror; let prev = o.parent; st.forEach((q, i) => { if (q[5]) { if (isM) { for (const s of ['R', 'L']) { const par = prev === o.parent ? prev : prev + s; addBone(q[5] + s, q[0], q[1], s === 'R' ? q[2] : -q[2], par); } } else addBone(q[5], q[0], q[1], q[2], prev); joints.push([q[5], i]); prev = q[5]; } }); if (!o.bone) joints.shift(); parts.push({ S: expand(st, o.ghost), joints, k: o.k || .05, mirror: isM, accent: o.accent || 0, grp: o.grp || 0, n: st.length - 1 }); return prev; };
  addBone('root', 0, 0, 0, null); bi.root = 0;
  const F = sp.front, T = sp.tail, last = chain(F, { parent: 'root', k: sp.k, ghost: T[1] });
  chain(T, { parent: 'pelvis', bone: 'pelvis', k: sp.k * .3, ghost: F[1] });
  addBone('head', sp.head[0], sp.head[1], 0, last); addBone('jaw', sp.jawJoint[0], sp.jawJoint[1], 0, 'head');
  chain(sp.skull, { bone: 'head', k: sp.k * .35, grp: 1 });
  for (const e of sp.extra || []) { if (e.c) chain(e.c, { bone: e.bone, k: e.k, accent: e.accent }); else parts.push({ ...e, c0: Math.cos(e.rot || 0), s0: Math.sin(e.rot || 0), joints: [[e.bone, 0]], accent: e.accent || 0, mirror: 0 }); }
  chain(sp.hind.s, sp.hind); if (sp.fore) chain(sp.fore.s, sp.fore); if (sp.arm) chain(sp.arm.s, sp.arm);
  const toe = (leg, tp, bone, len) => { const f = leg.s[leg.s.length - 1], z0 = f[2], y0 = f[1], x0 = f[0]; if (leg.toes === 'pad') { parts.push({ S: expand([[x0 - tp[1] * .35, Math.max(tp[1] * .95, y0 * .8), z0, tp[1] * 1.05, tp[2] * 1.15], [x0 + tp[0] * .55, tp[1] * .72, z0, tp[1] * .8, tp[2] * 1.15]]), joints: [[bone, 0]], mirror: 1, k: tp[1] * .8, accent: 0, n: 1 }); return; } const a = leg.toes === 'raptor' ? [.02, .34] : [-.42, 0, .42]; for (const q of a) parts.push({ S: expand([[x0, y0 * .75, z0, tp[1], tp[1]], [x0 + Math.cos(q) * tp[0] * .5, tp[1] * .95, z0 + Math.sin(q) * tp[0] * .5, tp[1] * .85, tp[1] * .8], [x0 + Math.cos(q) * tp[0], tp[2] * .95, z0 + Math.sin(q) * tp[0], tp[2], tp[2]]]), joints: [[bone, 0]], mirror: 1, k: tp[1] * .5, accent: 0, n: 2 }); };
  toe(sp.hind, sp.toe, 'hToe'); if (sp.fore) toe(sp.fore, sp.ftoe, 'fToe');
  const jawI = parts.length; chain(sp.jaw, { bone: 'jaw', k: sp.k * .06, grp: 2 });
  const dents = (sp.dents || []).map(e => ({ ...e, c0: 1, s0: 0 }));
  for (const p of parts) { // bounds for culling
    let a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9]; if (p.e) { const m = Math.max(...p.r); a = p.e.map(v => v - m); b = p.e.map(v => v + m); } else for (const q of p.S) for (const [t, r] of [[0, Math.max(q[13], q[15])], [q[12], Math.max(q[14], q[16])]]) for (let i = 0; i < 3; i++) { const v = q[i] + q[3 + i] * t; a[i] = Math.min(a[i], v - r); b[i] = Math.max(b[i], v + r); } p.a = a; p.b = b; }
  const box = p => 0, dist = (x, y, z) => { z = Math.abs(z); let d = 1e3; for (let i = 0; i < parts.length; i++) { const p = parts[i], dx = Math.max(p.a[0] - x, 0, x - p.b[0]), dy = Math.max(p.a[1] - y, 0, y - p.b[1]), dz = Math.max(p.a[2] - z, 0, z - p.b[2]), bb = Math.sqrt(dx * dx + dy * dy + dz * dz); if (bb > d + p.k) continue; d = smin(d, p.e ? ellD(p, x, y, z) : segD(p.S, x, y, z), p.k); } for (const e of dents) { const q = -ellD(e, x, y, z), h = Math.max(e.k - Math.abs(d - q), 0) / e.k; d = Math.max(d, q) + h * h * e.k * .25; } return d; };
  return { bones, bi, parts, dist, jawI };
}

// ---------- surface nets on a non-uniform grid ----------
function mesh(sp, sh, mul) {
  const { parts, dist, bi } = sh, fine = sp.fine * mul, step = sp.step * mul; let a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9]; for (const p of parts) for (let i = 0; i < 3; i++) { a[i] = Math.min(a[i], p.a[i]); b[i] = Math.max(b[i], p.b[i]); }
  const hd = parts.filter(p => p.grp || p.joints[0][0] === 'head'), hx0 = Math.min(...hd.map(p => p.a[0])), hx1 = Math.max(...hd.map(p => p.b[0])), hy0 = Math.min(...hd.map(p => p.a[1])), hy1 = Math.max(...hd.map(p => p.b[1])), footH = sp.hind.s[5][1] * 1.3, legT = Math.min(...sp.hind.s.map(q => Math.min(q[3], q[4]))) * .75;
  const lines = (lo, hi, f) => { const o = []; let v = lo - step; while (v < hi + step) { o.push(v); v += f(v); } o.push(v); return o; };
  const X = lines(a[0], b[0], v => v > hx0 && v < hx1 ? fine : v < a[0] + sp.len * .18 ? Math.min(step, step * .9) : step), Y = lines(Math.min(a[1], 0) - step * .2, b[1], v => v > hy0 && v < hy1 ? lerp(fine, step, sp.gait === 'fly' ? .2 : .35) : v < footH ? Math.min(step, Math.max(fine, legT * .9)) : step);
  const zh = []; { let v = 0; const zf = Math.max(...hd.filter(p => p.grp).map(p => p.b[2])); while (v < b[2] + step) { zh.push(v); v += v < zf ? fine : v > 1.2 && sp.gait === 'fly' ? step * 1.6 : Math.min(step, legT * 1.6); } zh.push(v); } const Z = [...zh.slice(1).reverse().map(v => -v), ...zh], z0 = zh.length - 1;
  const nx = X.length, ny = Y.length, nz = Z.length, nzh = zh.length, D = new Float32Array(nx * ny * nzh).fill(1);
  // skip empty and solid blocks
  const BL = 4; for (let i = 0; i < nx; i += BL) for (let j = 0; j < ny; j += BL) for (let k = 0; k < nzh; k += BL) { const i1 = Math.min(nx - 1, i + BL), j1 = Math.min(ny - 1, j + BL), k1 = Math.min(nzh - 1, k + BL), r = Math.hypot(X[i1] - X[i], Y[j1] - Y[j], zh[k1] - zh[k]) / 2, d = dist((X[i] + X[i1]) / 2, (Y[j] + Y[j1]) / 2, (zh[k] + zh[k1]) / 2), sk = Math.abs(d) > r * 1.35 + .02; for (let q = i; q < Math.min(nx, i + BL); q++) for (let w = j; w < Math.min(ny, j + BL); w++) for (let e = k; e < Math.min(nzh, k + BL); e++) D[(q * ny + w) * nzh + e] = sk ? d : dist(X[q], Y[w], zh[e]); }
  const V = (i, j, k) => D[(i * ny + j) * nzh + Math.abs(k - z0)], P = [], I = [], id = new Int32Array(nx * ny * nz).fill(-1), at = (i, j, k) => (i * ny + j) * nz + k;
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let i = 0; i < nx - 1; i++) for (let j = 0; j < ny - 1; j++) for (let k = 0; k < nz - 1; k++) { const c = [V(i, j, k), V(i + 1, j, k), V(i, j + 1, k), V(i + 1, j + 1, k), V(i, j, k + 1), V(i + 1, j, k + 1), V(i, j + 1, k + 1), V(i + 1, j + 1, k + 1)]; let m = 0; for (let q = 0; q < 8; q++) if (c[q] < 0) m++; if (m === 0 || m === 8) continue; let x = 0, y = 0, z = 0, n = 0; for (const [p, q] of E) if ((c[p] < 0) !== (c[q] < 0)) { const t = c[p] / (c[p] - c[q]); x += lerp(p & 1, q & 1, t); y += lerp(p >> 1 & 1, q >> 1 & 1, t); z += lerp(p >> 2, q >> 2, t); n++; } id[at(i, j, k)] = P.length / 3; P.push(lerp(X[i], X[i + 1], x / n), lerp(Y[j], Y[j + 1], y / n), lerp(Z[k], Z[k + 1], z / n)); }
  const quad = (a, b, c, d, f) => f ? I.push(a, b, c, a, c, d) : I.push(a, c, b, a, d, c);
  for (let i = 1; i < nx - 1; i++) for (let j = 1; j < ny - 1; j++) for (let k = 1; k < nz - 1; k++) { const s = V(i, j, k) < 0; if (s !== V(i + 1, j, k) < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], s); if (s !== V(i, j + 1, k) < 0) quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], s); if (s !== V(i, j, k + 1) < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], s); }
  // normals, occlusion, skin weights
  const n = P.length / 3, Nn = new Float32Array(n * 3), SI = new Uint16Array(n * 4), SW = new Float32Array(n * 4), A = new Float32Array(n * 4), h = fine * .6, ref = sp.hip;
  for (let v = 0; v < n; v++) {
    let x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2], gx, gy, gz, l;
    for (let it = 0; it < 2; it++) { gx = dist(x + h, y, z) - dist(x - h, y, z); gy = dist(x, y + h, z) - dist(x, y - h, z); gz = Math.abs(z) < 1e-4 ? 0 : dist(x, y, z + h) - dist(x, y, z - h); l = Math.hypot(gx, gy, gz) || 1; gx /= l; gy /= l; gz /= l; if (it) break; const d = clamp(dist(x, y, z), -fine, fine) * .85; x -= gx * d; y -= gy * d; z -= gz * d; }
    P[v * 3] = x; P[v * 3 + 1] = y; P[v * 3 + 2] = z; Nn[v * 3] = gx; Nn[v * 3 + 1] = gy; Nn[v * 3 + 2] = gz;
    const r1 = ref * .05, r2 = ref * .16, o1 = dist(x + gx * r1, y + gy * r1, z + gz * r1) / r1, o2 = dist(x + gx * r2, y + gy * r2, z + gz * r2) / r2; const ao = clamp(.25 + .4 * clamp(o1) + .4 * clamp(o2), .2, 1);
    const az = Math.abs(z), side = z >= 0 ? 'R' : 'L', acc = {}; let dm = 1e9; const cand = []; let ac = 0, acw = 0, mouth = 0;
    for (const p of parts) { const d = p.e ? ellD(p, x, y, az) : segD(p.S, x, y, az); cand.push([d, hitU, p]); if (d < dm) dm = d; }
    for (const [d, u, p] of cand) { const bl = Math.max(p.k * .9, ref * .012), w = Math.pow(clamp(1 - (d - dm) / bl), 2); if (w <= 0) continue; ac += p.accent * w; acw += w; const J = p.joints, sfx = q => q + (p.mirror ? side : ''); let j = 0; while (j < J.length - 1 && u >= J[j + 1][1]) j++; const put = (q, c) => { if (q === null || c <= 0) return; const m = bi[sfx(q)] ?? bi[q]; acc[m] = (acc[m] || 0) + c * w; };
      const s0 = J[j][1], s1 = j < J.length - 1 ? J[j + 1][1] : p.n + 1; let t = 1; const hw = j > 0 ? Math.min(s1 - s0, Math.max(.5, s0 - Math.max(0, J[j - 1][1]))) * .42 : .001, hw2 = j < J.length - 1 ? Math.min(s1 - s0, 1) * .42 : 0; if (j > 0 && u < s0 + hw) { t = .5 + .5 * smooth(0, 1, (u - s0) / hw); put(J[j - 1][0], 1 - t); } else if (hw2 && u > s1 - hw2) { t = .5 + .5 * smooth(0, 1, (s1 - u) / hw2); put(J[j + 1][0], 1 - t); } put(J[j][0], t); }
    const top = Object.entries(acc).sort((p, q) => q[1] - p[1]).slice(0, 4), sum = top.reduce((s, q) => s + q[1], 0) || 1; top.forEach((q, i) => { SI[v * 4 + i] = +q[0]; SW[v * 4 + i] = q[1] / sum; });
    if (x > sp.jawJoint[0] - .02 * ref) { const f = (x - sp.jawJoint[0]) / (sp.skull.at(-1)[0] - sp.jawJoint[0]), my = lerp(sp.jawJoint[1], (sp.skull.at(-1)[1] - sp.skull.at(-1)[3] + sp.jaw.at(-1)[1] + sp.jaw.at(-1)[3]) / 2, f), isJ = (acc[bi.jaw] || 0) / sum > .5; const wd = lerp(sp.jaw[0][4], sp.jaw.at(-1)[4], f); mouth = smooth(0, .05, f) * smooth(.15, .6, isJ ? gy : -gy) * smooth(.98, .70, az / wd) * smooth(1.25, .85, Math.abs(y - my) / (ref * (.02 + .09 * f))); }
    A[v * 4] = 0; A[v * 4 + 1] = ao * lerp(1, .7, mouth); A[v * 4 + 2] = acw ? clamp(ac / acw) : 0; A[v * 4 + 3] = mouth;
  }
  return { P, I, N: Nn, SI, SW, A };
}

// ---------- teeth, claws, horns, armour, eyes, feathers, wings ----------
function details(sp, sh, lod) {
  const { bi, dist, parts } = sh, P = [], N = [], I = [], SI = [], SW = [], A = [], r = rng(8);
  const vtx = (p, n, m, ao, ac, u, w) => { P.push(...p); N.push(...n); A.push(m, ao, ac, u); const e = Object.entries(w).slice(0, 4), s = e.reduce((q, t) => q + t[1], 0); for (let i = 0; i < 4; i++) { SI.push(e[i] ? +e[i][0] : 0); SW.push(e[i] ? e[i][1] / s : 0); } return P.length / 3 - 1; };
  const wt = (x, y, z) => { // borrow weights from the body at that point
    const az = Math.abs(z), side = z >= 0 ? 'R' : 'L'; let bd = 1e9, bu = 0, bp; for (const p of parts) { const d = p.e ? ellD(p, x, y, az) : segD(p.S, x, y, az); if (d < bd) { bd = d; bu = hitU; bp = p; } } let j = 0; const J = bp.joints; while (j < J.length - 1 && bu >= J[j + 1][1]) j++; const nm = q => bi[q + (bp.mirror ? side : '')] ?? bi[q], o = { [nm(J[j][0])]: 1 }; if (j > 0 && bu < J[j][1] + .35) { const t = .5 + .5 * (bu - J[j][1]) / .35; o[nm(J[j][0])] = t; o[nm(J[j - 1][0])] = 1 - t; } return o; };
  const horn = (pts, sides, m, w, ac = 0) => { let prev = -1; const c = pts.length; pts.forEach((q, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(c - 1, i + 1)], d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), s = new THREE.Vector3(Math.abs(d.x) > .8 ? 0 : 1, 0, Math.abs(d.x) > .8 ? 1 : 0).cross(d).normalize(), t = new THREE.Vector3().crossVectors(d, s), base = P.length / 3; for (let k = 0; k <= sides; k++) { const an = k / sides * 6.2832, x = s.x * Math.cos(an) + t.x * Math.sin(an), y = s.y * Math.cos(an) + t.y * Math.sin(an), z = s.z * Math.cos(an) + t.z * Math.sin(an); vtx([q[0] + x * q[3], q[1] + y * q[3], q[2] + z * q[3]], [x, y, z], m, 1, ac, i / (c - 1), w); } if (prev >= 0) for (let k = 0; k < sides; k++) I.push(prev + k, prev + k + 1, base + k, prev + k + 1, base + k + 1, base + k); prev = base; }); };
  const mir = f => { f(1); f(-1); };
  const surf = (x, y, z, dx, dy, dz, max) => { let t = 0; for (let i = 0; i < 40 && t < max; i++) { const d = dist(x + dx * t, y + dy * t, z + dz * t); if (d < .002 * sp.hip) return t; t += Math.max(d * .7, .002); } return -1; };
  // eyes
  { const [x, y, z, rad] = sp.eyeAt, sg = lod > 1 ? 6 : 14; mir(s => { let sz = z; const t = surf(x, y, z + sp.hip * .25, 0, 0, -1, sp.hip * .5); if (t > 0) sz = z + sp.hip * .25 - t - rad * .42; const base = P.length / 3; for (let j = 0; j <= sg; j++) for (let i = 0; i <= sg; i++) { const a = i / sg * 6.2832, b = j / sg * 3.1416, n = [Math.sin(b) * Math.cos(a), Math.sin(b) * Math.sin(a), Math.cos(b)]; vtx([x + n[0] * rad, y + n[1] * rad, s * (sz + n[2] * rad)], [n[0], n[1], n[2] * s], 2, 1, Math.min(1, Math.hypot(n[0], n[1]) + (n[2] < 0 ? 2 : 0)), Math.atan2(n[1], n[0]), { [bi.head]: 1 }); } for (let j = 0; j < sg; j++) for (let i = 0; i < sg; i++) { const q = base + j * (sg + 1) + i, w = q + sg + 1; s > 0 ? I.push(q, w, q + 1, q + 1, w, w + 1) : I.push(q, q + 1, w, q + 1, w + 1, w); } }); }
  // teeth along both jaws
  if (sp.teeth && lod < 2) { const T = sp.teeth, row = (st, bone, dir) => { for (let i = 0; i < T.n; i++) mir(s => { const f = .30 + .68 * i / (T.n - 1), u = f * (st.length - 1), k = Math.min(st.length - 2, u | 0), t = u - k, q = [0, 1, 2, 3, 4].map(v => lerp(st[k][v], st[k + 1][v], t)), l = T.len * (.7 + .5 * Math.sin(f * 4.2)) * (.8 + r() * .4) * (dir > 0 ? .75 : 1), zz = s * (q[4] * (i === T.n - 1 ? .35 : .78)), yb = q[1] + dir * q[3] * .72, w = { [bi[bone]]: 1 }; horn([[q[0], yb - dir * l * .1, zz, T.w], [q[0] - l * .05, yb + dir * l * .5, zz * 1.02, T.w * .72], [q[0] - l * .22, yb + dir * l, zz, T.w * .08]], 5, 1, w); }); }; row(sp.skull.slice(1), 'head', -1); row(sp.jaw, 'jaw', 1); }
  // tongue
  if (lod < 2) { const j = sp.jaw, a = j[0], b = j[1], c = j[j.length - 1], m = q => q[1] + q[3] * .75; horn([[a[0], m(a) - .02 * sp.hip, 0, a[4] * .5], [b[0], m(b), 0, b[4] * .5], [lerp(b[0], c[0], .75), m(c) + .01 * sp.hip, 0, c[4] * .4], [lerp(b[0], c[0], .9), m(c), 0, c[4] * .05]], 7, 3, { [bi.jaw]: 1 }); }
  // claws and toenails
  const claws = (leg, tp, bone) => { const f = leg.s.at(-1); mir(s => { if (leg.toes === 'pad') { for (const q of [-.6, 0, .6]) { const x = f[0] + tp[0] * .55 + tp[1] * (.72 - Math.abs(q) * .25), z = f[2] + q * tp[2] * 1.15; horn([[x - tp[1] * .25, tp[1] * .55, s * z, tp[1] * .42], [x + tp[1] * .12, tp[1] * .28, s * z, tp[1] * .36], [x + tp[1] * .22, tp[1] * .04, s * z, tp[1] * .22]], 6, 1, { [bi[bone + (s > 0 ? 'R' : 'L')]]: 1 }, .35); } } else { const a = leg.toes === 'raptor' ? [.02, .34] : [-.42, 0, .42], c = sp.claws || .05; for (const q of a) { const x = f[0] + Math.cos(q) * tp[0], z = f[2] + Math.sin(q) * tp[0]; horn([[x - c * .2, tp[2] * 1.1, s * z, tp[2] * .85], [x + c * .5, tp[2] * 1.2, s * (z + Math.sin(q) * c * .5), tp[2] * .55], [x + c, tp[2] * .15, s * (z + Math.sin(q) * c), .002]], 6, 1, { [bi[bone + (s > 0 ? 'R' : 'L')]]: 1 }); } if (leg.toes === 'raptor') { const x = f[0] + .05, z = f[2] - .05; horn([[x - .03, .09, s * z, .03], [x + .04, .17, s * z, .028], [x + .11, .19, s * z, .02], [x + .165, .13, s * z, .012], [x + .175, .07, s * z, .001]], 6, 1, { [bi[bone + (s > 0 ? 'R' : 'L')]]: 1 }); } } }); };
  claws(sp.hind, sp.toe, 'hToe'); if (sp.fore) claws(sp.fore, sp.ftoe, 'fToe');
  if (sp.arm && sp.gait === 'biped' && sp.claws) { const e = sp.arm.s.at(-1), c = sp.claws * .7; mir(s => { for (const q of [-1, 1]) horn([[e[0] - c * .2, e[1], s * (e[2] + q * e[4] * .6), e[4] * .55], [e[0] + c * .5, e[1] - c * .2, s * (e[2] + q * e[4] * .9), e[4] * .4], [e[0] + c * .8, e[1] - c * .8, s * (e[2] + q * e[4]), .002]], 5, 1, { [bi[(e[5] || 'aHa') + (s > 0 ? 'R' : 'L')]]: 1 }); }); }
  for (const h of sp.horns || []) { const one = h[0][2] === 0; for (const s of one ? [1] : [1, -1]) { const e = expand(h.map(q => [q[0], q[1], q[2], q[3], q[3]])), pts = e.map(q => [q[0], q[1], q[2] * s, q[13]]); pts.push([...h.at(-1).slice(0, 2), h.at(-1)[2] * s, h.at(-1)[3]]); horn(pts, lod > 1 ? 5 : 10, 1, { [bi.head]: 1 }, .15); } }
  if (sp.beak === 'mesh') { const a = sp.skull.at(-2), b = sp.skull.at(-1), j = sp.jaw.at(-1); const m = (p, q, t) => [lerp(p[0], q[0], t), lerp(p[1], q[1], t), 0, 0]; const u = m(a, b, .45); horn([[u[0], u[1], 0, lerp(a[4], b[4], .45) * .9], [b[0] - .01 * sp.hip, b[1] - .005 * sp.hip, 0, b[4] * 1.35], [b[0] + b[3] * .75, b[1] - b[3] * .9, 0, b[4] * .5]], 9, 1, { [bi.head]: 1 }, .7); horn([[j[0] - j[3] * 1.4, j[1], 0, j[4] * .85], [j[0] + j[3] * .5, j[1] + j[3] * .1, 0, j[4] * .8], [j[0] + j[3] * 1.3, j[1] + j[3] * .7, 0, j[4] * .2]], 9, 1, { [bi.jaw]: 1 }, .7); }
  if (sp.frill) { const e = sp.extra[0], c = Math.cos(e.rot), sn = Math.sin(e.rot), n = 19; for (let i = 0; i < n; i++) { const a = lerp(-.62, Math.PI + .62, i / (n - 1)), y = Math.sin(a) * e.r[1], z = Math.cos(a) * e.r[2], X = e.e[0] - sn * y, Y = e.e[1] + c * y, d = [-sn * Math.sin(a), c * Math.sin(a), Math.cos(a)]; horn([[X - d[0] * .08, Y - d[1] * .08, z - d[2] * .08, .115], [X + d[0] * .06, Y + d[1] * .06, z + d[2] * .06, .085], [X + d[0] * .17, Y + d[1] * .17, z + d[2] * .17, .015]], 6, 1, { [bi.head]: 1 }, .4); } }
  // dorsal scutes
  if (sp.ridge && lod < 2) { const R = sp.ridge, x0 = sp.tail.at(-2)[0], x1 = sp.front.at(-2)[0]; for (let i = 0; i < R.n; i++) { const x = lerp(x0, x1, i / (R.n - 1)), t = surf(x, sp.hip * 4, 0, 0, -1, 0, sp.hip * 5); if (t < 0) continue; const y = sp.hip * 4 - t, h = R.h * (.55 + .6 * Math.sin(i / (R.n - 1) * 3.1)) * (.85 + r() * .3); horn([[x, y - h * .4, 0, h * .55], [x - h * .15, y + h * .35, 0, h * .3], [x - h * .5, y + h, 0, h * .04]], 5, 4, wt(x, y, 0), .55); } }
  if (sp.armor) { for (let i = 0; i < 17; i++) { const x = -3.1 + i * .33, on = x > -.8; for (let q = 0; q <= (on ? 3 : 1); q++) mir(s => { const a = on ? .22 + q * .36 : .45 + q * .5, dy = Math.cos(a), dz = Math.sin(a) * s, X = x + (q % 2) * .16; if (X > 2.35) return; const c0 = [X, X < -.8 ? 1.05 + (X + 3.1) * .1 : 1.05, 0], t = surf(c0[0], c0[1] + dy * 2.4, dz * 2.4, 0, -dy, -dz, 2.4); if (t < 0) return; const k = 2.4 - t, S = (on ? .165 : .12) * (q === 3 ? 1.0 : 1), at = v => [c0[0] - v * .25, c0[1] + dy * (k + v), dz * (k + v)]; const hh = q === 3 ? .30 : .12; horn([[...at(-.06), S], [...at(hh * .35), S * .72], [...at(hh), S * .10]], lod > 1 ? 5 : 8, 4, wt(...at(-.05)), .5); }); } }
  // feathers: flat blades with a midrib
  const blade = (o, d, len, w, up, wgt, ac, sh2) => { const sx = [d[1] * up[2] - d[2] * up[1], d[2] * up[0] - d[0] * up[2], d[0] * up[1] - d[1] * up[0]], l = Math.hypot(...sx) || 1; for (let q = 0; q < 3; q++) sx[q] /= l; let pr = null; const K = [[0, .25], [.25, .85], [.7, 1], [.93, .65], [1, .08]]; for (const [t, ww] of K) { const c = [0, 1, 2].map(q => o[q] + d[q] * len * t - up[q] * len * .10 * t * t), row = [-1, 0, 1].map(e => vtx([0, 1, 2].map(q => c[q] + sx[q] * e * w * ww * .5 + up[q] * (e === 0 ? w * .06 : 0)), [0, 1, 2].map(q => up[q] + sx[q] * e * .35), 5, sh2 * lerp(.6, 1, t), ac, t, wgt)); if (pr) for (const e of [0, 1]) I.push(pr[e], pr[e + 1], row[e], pr[e + 1], row[e + 1], row[e]); pr = row; } };
  if (sp.wing) { const a = sp.arm.s; mir(s => { const S = s > 0 ? 'R' : 'L'; for (let L = 0; L < 2; L++) for (let i = 0; i < 13; i++) { const f = i / 12, u = f * 2, seg = u < 1 ? [a[1], a[2], u, 'aFo'] : [a[2], a[3], u - 1, 'aHa'], o = [lerp(seg[0][0], seg[1][0], seg[2]), lerp(seg[0][1], seg[1][1], seg[2]) - .01 + L * .015, s * lerp(seg[0][2], seg[1][2], seg[2])], an = lerp(-.55, -.05, f) + 0, d = [-Math.cos(.35 + (1 - f) * .2), -.28 - .25 * f, s * (.42 + .1 * f)], l = Math.hypot(...d); blade(o, d.map(v => v / l), (L ? .26 : .56) * (.75 + .35 * Math.sin(f * 2.6)), .085, [.1, 1, s * .5].map(v => v / 1.12), { [bi[seg[3] + S]]: 1 }, L ? .3 : .75, L ? 1 : .8); } });
    for (let i = 0; i < 26; i++) mir(s => { const f = i / 25, x = lerp(-1.1, -3.02, f), y = lerp(1.635, 1.77, f), o = [x, y, 0], d = [-.80, .0, s * lerp(.42, .34, f)], l = Math.hypot(...d); blade(o, d.map(v => v / l), lerp(.22, .52, Math.sin(f * 2.4)), .075, [0, 1, 0], wt(x, y, 0), f > .5 ? .9 : .45, .9); });
    for (let i = 0; i < 9; i++) { const x = lerp(1.60, 1.40, i / 8), t = surf(x, 3.2, 0, 0, -1, 0, 2); if (t > 0) blade([x, 3.2 - t - .01, 0], [-.9, .42, (i % 2 - .5) * .15], .15, .035, [.42, .9, 0], { [bi.head]: 1 }, .9, 1); } }
  if (sp.gait === 'fly') { // wing membranes
    const W = sp.arm.s, ns = 30, nc = 8, bn = ['wUp', 'wFo', 'wF1', 'wF2']; mir(s => { const S = s > 0 ? 'R' : 'L', g = []; for (let i = 0; i <= ns; i++) { const u = i / ns * 4, k = Math.min(3, u | 0), t = u - k, L = [0, 1, 2].map(q => lerp(W[k][q], W[k + 1][q], t)), zt = L[2] / 5.1, tr = [lerp(-.55, W[4][0], Math.pow(zt, .75)) + Math.sin(zt * Math.PI) * .20, lerp(1.98, 2.27, Math.min(1, zt * 2.5)), Math.max(.12, L[2])]; const row = []; for (let c = 0; c <= nc; c++) { const f = c / nc, p = [lerp(L[0], tr[0], f), lerp(L[1], tr[1], f) + Math.sin(f * 3.14) * .05 * (1 - zt), lerp(L[2], tr[2], f)]; const w = {}, add = (b, v) => { if (v > .01) w[bi[b]] = (w[bi[b]] || 0) + v; }, bdy = clamp(1 - (p[2] - .12) / .75) * smooth(.1, .7, f); const nb = 1 - bdy; if (t < .3 && k > 0) { const q = .5 + t / .6; add(bn[k] + S, q * nb); add(bn[k - 1] + S, (1 - q) * nb); } else if (t > .7 && k < 3) { const q = .5 + (1 - t) / .6; add(bn[k] + S, q * nb); add(bn[k + 1] + S, (1 - q) * nb); } else add(bn[k] + S, nb); add('pelvis', bdy); row.push(vtx([p[0], p[1], p[2] * s], [0, 1, 0], 6, 1, zt, f, w)); } g.push(row); } for (let i = 0; i < ns; i++) for (let c = 0; c < nc; c++) { const a = g[i][c], b = g[i + 1][c], d = g[i][c + 1], e = g[i + 1][c + 1]; s > 0 ? I.push(a, d, b, b, d, e) : I.push(a, b, d, b, e, d); }
      const pp = [[.95, 2.35, .16], [W[0][0], W[0][1], W[0][2]], [W[1][0], W[1][1], W[1][2]], [W[2][0], W[2][1], W[2][2]]], ii = [vtx([pp[0][0], pp[0][1], s * pp[0][2]], [0, 1, 0], 6, 1, .1, .2, { [bi.chest]: 1 }), vtx([pp[1][0], pp[1][1], s * pp[1][2]], [0, 1, 0], 6, 1, .1, .5, { [bi['wUp' + S]]: 1 }), vtx([pp[2][0], pp[2][1], s * pp[2][2]], [0, 1, 0], 6, 1, .2, .5, { [bi['wFo' + S]]: 1, [bi['wUp' + S]]: 1 }), vtx([pp[3][0], pp[3][1], s * pp[3][2]], [0, 1, 0], 6, 1, .4, .2, { [bi['wFo' + S]]: 1 })]; I.push(ii[0], ii[1], ii[2], ii[0], ii[2], ii[3]); }); }
  return { P, N, I, SI, SW, A };
}
function toGeo(a, b) {
  const na = a.P.length / 3, nb = b.P.length / 3, g = new THREE.BufferGeometry(), cat = (T, x, y) => { const o = new T(x.length + y.length); o.set(x); o.set(y, x.length); return o; };
  g.setAttribute('position', new THREE.BufferAttribute(cat(Float32Array, a.P, b.P), 3)); g.setAttribute('normal', new THREE.BufferAttribute(cat(Float32Array, a.N, b.N), 3)); g.setAttribute('skinIndex', new THREE.BufferAttribute(cat(Uint16Array, a.SI, b.SI), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(cat(Float32Array, a.SW, b.SW), 4)); g.setAttribute('aT', new THREE.BufferAttribute(cat(Float32Array, a.A, b.A), 4));
  const I = new Uint32Array(a.I.length + b.I.length); I.set(a.I); for (let i = 0; i < b.I.length; i++) I[a.I.length + i] = b.I[i] + na; g.setIndex(new THREE.BufferAttribute(I, 1)); g.userData.body = a.I.length; return g;
}

// ---------- hide shader ----------
export function hideMaterial(sp, tex, tier, shell = 0) {
  const c = sp.col, u = { tS: { value: tex.skin }, cBack: { value: new THREE.Vector3(...c.back) }, cBase: { value: new THREE.Vector3(...c.base) }, cBelly: { value: new THREE.Vector3(...c.belly) }, cMark: { value: new THREE.Vector3(...c.mark) }, cAcc: { value: new THREE.Vector3(...c.accent) }, cEye: { value: new THREE.Vector3(...sp.eye) }, uP: { value: new THREE.Vector4(c.pat, c.freq, c.amt, c.scale) }, uQ: { value: new THREE.Vector4(sp.hip, sp.feather || 0, sp.slit, sp.bill || (sp.beak ? lerp(sp.skull.at(-2)[0], sp.skull.at(-1)[0], .30) : 99)) }, uBill: { value: sp.skull.at(-1)[0] }, uMud: { value: 0 }, uFx: { value: new THREE.Vector4() }, uVar: { value: 0 } };
  const m = new THREE.MeshStandardMaterial({ roughness: .7, side: sp.gait === 'fly' || sp.wing ? THREE.DoubleSide : THREE.FrontSide }); m.defines = { STANDARD: '', RIMSKIN: sp.feather ? '1.6' : '.8', DETAIL: tier.detail }; if (shell) { m.defines.SHELL = shell.toFixed(3); }
  patch(m, { bias: '3.0', id: 'hide' + sp.voice + shell + tier.detail, u, vp: 'attribute vec4 aT; varying vec4 vT; varying vec3 vR,vRN;', v: [['#include <begin_vertex>', `vec3 transformed=position; vT=aT; vR=position; vRN=normal;${shell ? ` transformed+=normal*SHELL*${(sp.hip * .032).toFixed(4)}*(aT.x<0.5?1.0:0.0)*smoothstep(${(sp.hip * .28).toFixed(3)},${(sp.hip * .6).toFixed(3)},position.y); transformed.x-=SHELL*SHELL*${(sp.hip * .03).toFixed(4)};` : ''}`]],
    fp: /* glsl */`varying vec4 vT; varying vec3 vR,vRN; uniform sampler2D tS; uniform vec3 cBack,cBase,cBelly,cMark,cAcc,cEye; uniform vec4 uP,uQ; uniform float uMud,uVar; uniform vec4 uFx; uniform float uBill; float gSp,gBk; float gRo,gH; vec3 gTr;
     vec4 tri(sampler2D t,vec3 p,vec3 w){ return texture2D(t,p.zy)*w.x+texture2D(t,p.xz)*w.y+texture2D(t,p.xy)*w.z; }
     float hidH(vec3 p,vec3 w){ vec4 a=tri(tS,p,w); vec4 f=tri(tS,p*vec3(0.42,0.17,0.42)+0.31,w); return a.r*0.50-a.g*0.20+a.a*0.28-f.g*0.85+f.a*0.35; }`,
    f: [['#include <map_fragment>', /* glsl */`
      float mt=floor(vT.x+0.5); vec3 rn=normalize(vRN); vec3 tw=pow(abs(rn),vec3(4.0)); tw/=tw.x+tw.y+tw.z; float H=uQ.x; vec3 p=vR; gH=0.0; gTr=vec3(0.0); gSp=1.0; gBk=0.0;
      float n1=tri(uNoise,p*uP.y*0.09+uVar,tw).r, n2=tri(uNoise,p*uP.y*0.31+uVar*3.0,tw).g; vec4 sk=tri(tS,p*uP.w,tw);
      float up=rn.y*0.5+0.5; float hh=clamp((p.y/H-0.55)*1.1,0.0,1.4); float bk=smoothstep(0.52,0.98,up+(n1-0.5)*0.5)*smoothstep(0.25,0.7,hh); float bl=smoothstep(0.50,0.12,up+(n1-0.5)*0.25);
      vec3 c=mix(cBase,cBack,bk*0.9); c=mix(c,cBelly,bl*0.85); float mk;
      if(uP.x<0.5){ float s=sin(p.x*uP.y*3.2+(n1-0.5)*7.0+abs(p.z)*uP.y*0.8); mk=smoothstep(0.15,0.75,s)*smoothstep(0.10,0.55,up+(n2-0.5)*0.3); }
      else if(uP.x<1.5){ mk=smoothstep(0.50,0.66,n1*0.6+n2*0.4+up*0.10); }
      else { mk=smoothstep(0.30,0.16,tri(uNoise,p*uP.y*0.13,tw).a)*smoothstep(0.35,0.6,up); }
      c=mix(c,cMark,mk*uP.z*(1.0-bl*0.8)); c=mix(c,cAcc*(0.55+0.9*n2),smoothstep(0.25,0.85,vT.z)*(uP.x>0.5&&uP.x<1.5?0.75-0.45*mk:0.85)*(mt<0.5?1.0:0.0));
      float leg=smoothstep(0.42,0.10,p.y/H); c=mix(c,cBack*0.85,leg*0.55);
      gRo=0.82-sk.r*0.12;
      #if DETAIL==1
        c*=0.82+0.30*sk.r-0.12*sk.g+0.12*(sk.b-0.5);
      #else
        c*=0.92;
      #endif
      if(uQ.y>0.0&&mt<0.5){ float st=texture2D(tS,vec2(p.x*0.55*uP.w,(abs(p.z)>p.y*0.0+0.0?p.y+p.z*rn.y:p.y)*3.2*uP.w)).a; float fe=uQ.y*smoothstep(0.22,0.5,p.y/H)*(p.x>uQ.w?0.0:1.0); c=mix(c,c*(0.55+1.0*st)*1.15,fe); gRo=mix(gRo,0.92,fe); }
      if(mt<0.5&&uQ.w<90.0){ float bl_=uBill-uQ.w; gBk=smoothstep(-0.22,0.12,(p.x-uQ.w)/bl_+(n2-0.5)*0.30); float st=texture2D(tS,vec2(p.x*0.35,p.y*2.6+p.z*1.7)*uP.w).a; vec3 kb=mix(vec3(.36,.27,.17),vec3(.12,.085,.06),smoothstep(0.0,1.0,(p.x-uQ.w)/bl_))*(0.62+0.75*st); if(uQ.y>0.0) kb=mix(vec3(.52,.36,.17),vec3(.20,.12,.08),smoothstep(3.3,4.8,p.x))*(0.7+0.6*st); c=mix(c,kb,gBk); gRo=mix(gRo,0.68,gBk); gSp=mix(1.0,0.55,gBk); }
      if(mt<0.5&&vT.w>0.01){ vec3 mc=mix(vec3(.20,.055,.05),vec3(.33,.11,.10),n2)*(0.75+0.4*sk.a); c=mix(c,mc,vT.w); gRo=mix(gRo,0.80,vT.w); gSp*=mix(1.0,0.22,vT.w); }
      if(mt>0.5&&mt<1.5){ c=mix(vec3(.115,.085,.060),vec3(.60,.53,.40),mix(smoothstep(0.0,0.55,vT.w),0.1,step(0.3,vT.z)))*(0.8+0.35*n2); float gn=texture2D(tS,vec2(vT.w*0.30,atan(rn.z,rn.y)*0.55)).a; if(vT.z>0.1) c*=0.70+0.62*gn; else c*=vec3(1.0,.95,.83); gRo=vT.z>0.1?0.72:0.58; gSp=0.5; }
      else if(mt>1.5&&mt<2.5){ float r=vT.z; float an=vT.w; vec2 q=vec2(cos(an),sin(an))*r; float pu=uQ.z>0.5?length(q*vec2(2.6,1.0)):length(q)*1.35; float fi=0.72+0.5*fract(sin(floor(an*22.0)*12.98)*437.5); c=cEye*fi*mix(1.0,0.45,smoothstep(0.35,0.72,r)); c=mix(c,vec3(.004),smoothstep(0.52,0.46,pu)); c=mix(c,vec3(.02,.012,.01),smoothstep(0.70,0.78,r)); gRo=0.07; gTr=cEye*0.10*smoothstep(0.75,0.6,r)*smoothstep(0.46,0.6,pu)*(1.0+uNight*6.0); }
      else if(mt>2.5&&mt<3.5){ c=vec3(.31,.105,.095)*(0.6+0.5*n2)*mix(0.45,1.0,smoothstep(0.0,0.7,vT.w)); gRo=0.82; gSp=0.18; }
      else if(mt>3.5&&mt<4.5){ c=mix(cBack,cBase*1.35,vT.w)*(0.75+0.5*n2); gRo=0.62; }
      else if(mt>4.5&&mt<5.5){ float bar=smoothstep(0.35,0.65,sin(vT.w*17.0)*0.5+0.5); c=mix(cBase*1.1,cMark,bar*0.75); c=mix(c,cAcc,vT.z*smoothstep(0.35,0.95,vT.w)*0.9); c*=0.75+0.35*sin(vT.w*140.0)*0.3; gRo=0.6; }
      else if(mt>5.5){ float ve=smoothstep(0.55,0.85,texture2D(tS,vec2(vT.z*3.0,vT.w*0.8)).g); c=mix(cBase*1.25,cBack*1.3,smoothstep(0.55,1.0,vT.z)+0.25*n2)*(1.0-0.35*ve)*0.55; gSp=0.4; c=mix(c,cMark,smoothstep(0.80,0.98,vT.w)*0.6); gRo=0.62; gTr=vec3(1.0,.42,.22)*0.0; }
      float mud=max(uMud*smoothstep(0.55,0.05,p.y/H+(n1-0.5)*0.35),0.0); c=mix(c,vec3(.085,.062,.042),mud*0.85*(mt<0.5?1.0:0.5)); gRo=mix(gRo,0.85,mud);
      c*=1.0-uWet*0.35; gRo=mix(gRo,0.34,uWet*0.7*(mt<0.5?1.0:0.4));
      #ifdef SHELL
        vec2 fu=(tw.y>0.5?p.xz:p.xy)*uP.w*vec2(1.6,4.2); float fz=texture2D(tS,fu).a*0.6+texture2D(tS,fu*2.3).a*0.4; if(mt>0.5||p.y/H<0.36||p.x>${(sp.jawJoint[0] + (sp.skull.at(-1)[0] - sp.jawJoint[0]) * .22).toFixed(3)}||fz<0.40+SHELL*0.26) discard; c*=0.60+0.42*SHELL;
      #endif
      if(uFx.x>0.01){ float ig=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(0.06711056,0.00583715)))); if(ig<uFx.x*0.72) discard; c=mix(c,vec3(.10,.15,.05),uFx.x*0.6); }
      if(uFx.y>0.01){ float pu_=0.6+0.4*sin(uTime*7.0+p.x*2.0/H); gTr+=vec3(3.2,.55,.12)*uFx.y*pu_*(mt>1.5&&mt<2.5?1.2:(smoothstep(0.62,0.98,sk.g)*0.34+mk*0.05)*(mt>4.5?0.25:1.0)); }
      diffuseColor.rgb=max(c,vec3(0.003));`],
    ['#include <roughnessmap_fragment>', 'float roughnessFactor=gRo;'],
    ['#include <normal_fragment_maps>', `
      #if DETAIL==1
      if(mt<0.5||mt>3.5){ vec3 q=p*uP.w; float e0=hidH(q,tw); vec3 dx=dFdx(q),dy=dFdy(q); float amp=${(0.075).toFixed(3)}/uP.w*(uQ.y>0.0?0.35:1.0)*(mt>4.5?0.0:1.0)*(1.0-0.85*gBk)*(mt<0.5?1.0-0.75*vT.w:1.0); vec2 dH=vec2(hidH(q+dx,tw)-e0,hidH(q+dy,tw)-e0)*amp; vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition); vec3 R1=cross(sy,normal),R2=cross(normal,sx); float dt=dot(sx,R1)*faceDirection; vec3 gr=sign(dt)*(dH.x*R1+dH.y*R2); float fd=smoothstep(90.0,20.0,length(vViewPosition)); normal=normalize(mix(normal,normalize(abs(dt)*normal-gr*0.55),fd)); }
      #endif`],
    ['#include <aomap_fragment>', `reflectedLight.indirectDiffuse*=vT.y*1.35; reflectedLight.directDiffuse*=mix(1.0,vT.y,0.5); reflectedLight.directSpecular*=vT.y*gSp; reflectedLight.indirectSpecular*=vT.y*gSp;
      #if DETAIL==1
        vec3 wN_=inverseTransformDirection(normal,viewMatrix),wV_=normalize(cameraPosition-vWPos); reflectedLight.indirectSpecular+=skyRef(wV_,wN_,mt>1.5&&mt<2.5?0.05:max(roughnessFactor-0.12,0.05),mt>1.5&&mt<2.5?0.06:0.035)*vT.y*gSp*(mt>1.5&&mt<2.5?1.2:1.6);
      #endif
      if(mt>5.5){ reflectedLight.directDiffuse+=uSunCol*diffuseColor.rgb*vec3(1.0,.55,.35)*0.10*max(dot(-normalize(vViewPosition),(viewMatrix*vec4(uSunDir,0.0)).xyz),0.0); }`],
    ['#include <emissivemap_fragment>', 'totalEmissiveRadiance+=gTr;']] });
  m.userData.u = u; return m;
}
export class DinoKind {
  constructor(id, tex, tier) { this.id = id; this.sp = SPECIES[id]; this.sh = shape(this.sp); this.mat = hideMaterial(this.sp, tex, tier); this.tex = tex; this.tier = tier; this.g = []; }
  build(l) { const mul = [1, 1.7, 3.6][l]; return this.g[l] ||= toGeo(mesh(this.sp, this.sh, mul), details(this.sp, this.sh, l)); }
  geo(l) { for (let k = l; k < 3; k++) if (this.g[k]) return this.g[k]; for (let k = l; k >= 0; k--) if (this.g[k]) return this.g[k]; return this.build(l); }
}
