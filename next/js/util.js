// Maths, seeded randomness and noise shared by every module.
export const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const angDelta = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const tick = () => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = () => r(); c.port2.postMessage(0); });

// 2D simplex noise, range about -1..1
const perm = new Uint8Array(512), GX = new Float32Array(512), GY = new Float32Array(512);
{ const r = rng(6607), p = [...Array(256).keys()];
  for (let i = 255; i > 0; i--) { const j = (r() * (i + 1)) | 0; [p[i], p[j]] = [p[j], p[i]]; }
  for (let i = 0; i < 512; i++) { perm[i] = p[i & 255]; const a = perm[i] / 256 * Math.PI * 2; GX[i] = Math.cos(a); GY[i] = Math.sin(a); } }
const F2 = 0.5 * (Math.sqrt(3) - 1), G2 = (3 - Math.sqrt(3)) / 6;
export function noise(x, y) {
  const s = (x + y) * F2, i = Math.floor(x + s), j = Math.floor(y + s), t = (i + j) * G2;
  const x0 = x - i + t, y0 = y - j + t, a = x0 > y0 ? 1 : 0, b = 1 - a;
  const x1 = x0 - a + G2, y1 = y0 - b + G2, x2 = x0 - 1 + 2 * G2, y2 = y0 - 1 + 2 * G2, I = i & 255, J = j & 255;
  let n = 0, q = 0.5 - x0 * x0 - y0 * y0, g;
  if (q > 0) { g = perm[I + perm[J]]; q *= q; n += q * q * (GX[g] * x0 + GY[g] * y0); }
  q = 0.5 - x1 * x1 - y1 * y1;
  if (q > 0) { g = perm[I + a + perm[J + b]]; q *= q; n += q * q * (GX[g] * x1 + GY[g] * y1); }
  q = 0.5 - x2 * x2 - y2 * y2;
  if (q > 0) { g = perm[I + 1 + perm[J + 1]]; q *= q; n += q * q * (GX[g] * x2 + GY[g] * y2); }
  return n * 99;
}
export function fbm(x, y, o = 4) { let s = 0, a = 0.5, f = 1; for (let i = 0; i < o; i++) { s += a * noise(x * f + i * 17.3, y * f - i * 9.1); f *= 2.03; a *= 0.5; } return s; }
export function ridged(x, y, o = 5) { let s = 0, a = 0.5, f = 1, w = 1; for (let i = 0; i < o; i++) { let n = 1 - Math.abs(noise(x * f + i * 31.7, y * f + i * 11.9)); n *= n * w; w = clamp(n * 1.8); s += n * a; f *= 2.07; a *= 0.5; } return s; }
