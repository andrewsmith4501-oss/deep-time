// Controllers: PS5 DualSense and DualShock first, Xbox and generic pads too. Reading, menus, rumble and on-screen button names.
import { clamp, lerp } from './util.js';
const $ = id => document.getElementById(id);

// button numbers of the browser's "standard" layout
export const BTN = { cross: 0, circle: 1, square: 2, triangle: 3, l1: 4, r1: 5, l2: 6, r2: 7, create: 8, options: 9, l3: 10, r3: 11, up: 12, down: 13, left: 14, right: 15, ps: 16, touch: 17 };
const NAMES = {
  ps: { jump: '\u2715', ability: '\u25CB', use: '\u25A1', scent: '\u25B3', power: 'L1', attack: 'R2', words: { jump: 'Cross', ability: 'Circle', use: 'Square', scent: 'Triangle', power: 'L1', attack: 'R2 or R1', sprint: 'L2, or click the left stick', sneak: 'Click the right stick', map: 'Touchpad or Create', menu: 'Options' } },
  xbox: { jump: 'A', ability: 'B', use: 'X', scent: 'Y', power: 'LB', attack: 'RT', words: { jump: 'A', ability: 'B', use: 'X', scent: 'Y', power: 'LB', attack: 'RT or RB', sprint: 'LT, or click the left stick', sneak: 'Click the right stick', map: 'View', menu: 'Menu' } },
  keys: { jump: 'Space', ability: 'R', use: 'E', scent: 'Q', power: 'T', attack: 'Click' },
};
const SHAPE = { '\u2715': ['#3d6fc4', 'M6 6 18 18M18 6 6 18'], '\u25CB': ['#c8372d', 'M12 4.500a7.500 7.500 0 1 0 .01 0z'], '\u25A1': ['#b8408f', 'M5.500 5.500h13v13h-13z'], '\u25B3': ['#1f8a5b', 'M12 4.500 20 18.500H4z'] };
const label = t => SHAPE[t] ? `<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="${SHAPE[t][0]}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${SHAPE[t][1]}"/></svg>` : t;
const isPS = id => /054c|dualsense|dualshock|playstation|wireless controller/i.test(id) && !/045e|xbox|xinput/i.test(id);

/** Some browsers hand over Sony pads unmapped. Rearrange those into the standard layout. */
function normal(g) {
  const B = i => ({ pressed: !!g.buttons[i]?.pressed, value: g.buttons[i]?.value ?? (g.buttons[i]?.pressed ? 1 : 0) }); if (g.mapping === 'standard' || !isPS(g.id)) return { a: [g.axes[0] || 0, g.axes[1] || 0, g.axes[2] || 0, g.axes[3] || 0], b: [...Array(18).keys()].map(B) };
  const ax = g.axes, hat = ax[9], b = []; b[0] = B(1); b[1] = B(2); b[2] = B(0); b[3] = B(3); b[4] = B(4); b[5] = B(5); b[6] = B(6); b[7] = B(7); b[8] = B(8); b[9] = B(9); b[10] = B(10); b[11] = B(11); b[16] = B(12); b[17] = B(13);
  const h = hat !== undefined && hat >= -1.01 && hat <= 1.01 ? Math.round((hat + 1) * 3.5) : -1, D = (on, i) => ({ pressed: on || !!g.buttons[i]?.pressed && g.buttons.length > 17, value: +on }); b[12] = D([7, 0, 1].includes(h), 14); b[15] = D([1, 2, 3].includes(h), 17); b[13] = D([3, 4, 5].includes(h), 15); b[14] = D([5, 6, 7].includes(h), 16);
  return { a: [ax[0] || 0, ax[1] || 0, ax[2] || 0, (ax.length > 5 ? ax[5] : ax[3]) || 0], b };
}
/** round dead zone, then a curve that keeps small movements precise */
const stick = (x, y, dead, pow) => { const m = Math.hypot(x, y); if (m < dead) return [0, 0]; const k = Math.pow(Math.min(1, (m - dead) / (.96 - dead)), pow) / m; return [x * k, y * k]; };

export class Pad {
  constructor(game) {
    this.g = game; this.on = false; this.idx = -1; this.prev = []; this.kind = 'ps'; this.dev = null; this.rep = 0; this.rumT = 0; this.blocked = false;
    addEventListener('gamepadconnected', e => { this.id = e.gamepad.id; if (game.mode === 'title' || game.mode === 'play') game.toast('Controller connected', 'Press any button to use it.'); this.status(); });
    addEventListener('gamepaddisconnected', e => { if (e.gamepad.index !== this.idx) return; this.release(); this.idx = -1; this.id = null; this.show(null); if (game.mode === 'play') { game.pause('set'); game.toast('Controller disconnected', 'The game is paused.', 1); } this.status(); });
    for (const t of ['keydown', 'pointerdown']) addEventListener(t, e => { if (e.isTrusted) { if (this.on) this.release(); this.show(null); } }, true);
    try { const p = document.permissionsPolicy || document.featurePolicy; if (p?.allowsFeature && !p.allowsFeature('gamepad')) this.blocked = true; navigator.getGamepads?.(); } catch { this.blocked = true; }
  }
  release() { this.on = false; Object.assign(this.g.in, { mx: 0, my: 0, sprint: false, use: false, jump: false }); }
  /** switch every on-screen button name between keyboard and controller */
  show(kind) { if (this.dev === kind) return; this.dev = kind; document.body.dataset.pad = kind ? 1 : 0; const N = NAMES[kind || 'keys']; for (const e of document.querySelectorAll('[data-act]')) { const t = N[e.dataset.act]; e.innerHTML = label(t); e.classList.toggle('gl', !!SHAPE[t]); e.setAttribute('aria-label', kind ? N.words[e.dataset.act] : t); } this.g.goalUI && this.g.st && this.g.goalUI(); this.controls(); this.status(); }
  name(a) { return this.dev ? NAMES[this.dev].words[a] : NAMES.keys[a]; }
  status() { const e = $('padnow'); if (!e) return; e.textContent = this.blocked ? 'This window does not let pages use controllers. Open the game in its own browser tab instead.' : this.id ? `${/dualsense|0ce6|0df2/i.test(this.id) ? 'DualSense' : isPS(this.id) ? 'PlayStation controller' : /xbox|xinput|045e/i.test(this.id) ? 'Xbox-style controller' : 'Controller'} ${this.on ? 'in use' : 'connected. Press any button to use it'}.` : 'No controller seen yet. Connect it, click the game once, then press any button.'; }
  rumble(strong, weak, ms) { if (!this.on || this.g.noRumble) return; const now = performance.now(); if (now < this.rumT && strong + weak < (this.rumP || 0)) return; this.rumT = now + ms; this.rumP = strong + weak; const v = this.raw?.vibrationActuator; try { if (v?.playEffect) v.playEffect('dual-rumble', { duration: ms, startDelay: 0, strongMagnitude: clamp(strong), weakMagnitude: clamp(weak) }).catch(() => { }); else this.raw?.hapticActuators?.[0]?.pulse?.(clamp(Math.max(strong, weak)), ms); } catch { } }

  poll(dt) {
    let L = []; try { L = [...(navigator.getGamepads?.() || [])].filter(p => p && p.connected && p.buttons.length > 3); } catch { this.blocked = true; } if (!L.length) { if (this.on) this.release(); return; }
    // follow whichever pad was touched last, so phantom devices never win
    const busy = p => p.buttons.some((b, i) => b.pressed && !(p.mapping !== 'standard' && i > 13)) || [0, 1].some(i => Math.abs(p.axes[i] || 0) > .5); let g = L.find(p => p.index === this.idx); if (!this.on || !g || !busy(g)) { const n = L.find(p => p.index !== this.idx && busy(p)); if (n && (!g || !busy(g))) g = n; } if (!g) return; const fresh = g.index !== this.idx; this.raw = g; const act = busy(g); if (!this.on && !act) return;
    if (fresh) { this.idx = g.index; this.prev = []; } this.id = g.id; const kind = this.g.padStyle && this.g.padStyle !== 'auto' ? this.g.padStyle : isPS(g.id) ? 'ps' : 'xbox'; const first = !this.on; this.on = true; if (this.dev !== kind) this.show(kind); if (first) { this.status(); this.hintSound(); }
    const { a, b } = normal(g), P = this.prev, B = i => !!(b[i]?.pressed || b[i]?.value > .35), e = {}; for (let i = 0; i < 18; i++) { const d = B(i); e[i] = d && !P[i]; P[i] = d; } const [mx, my] = stick(a[0], a[1], .14, 1.15), [lx, ly] = stick(a[2], a[3], .10, 1.9), G = this.g, m = G.mode;
    if (Object.values(e).some(Boolean)) G.audio.ok ? G.audio.c.state === 'suspended' && G.audio.c.resume?.() : 0;
    if (m === 'play' && !G.over) this.play(dt, mx, my, lx, ly, B, e); else { Object.assign(G.in, { mx: 0, my: 0, sprint: false, use: false, jump: false }); this.menu(dt, mx, my, ly, B, e); }
  }
  hintSound() { setTimeout(() => { const A = this.g.audio; if (this.on && this.g.mode === 'play' && A.c?.state === 'suspended') this.g.toast('Click once for sound', 'Browsers only start audio after a click or key press.'); }, 1200); }
  play(dt, mx, my, lx, ly, B, e) {
    const G = this.g, I = G.in; I.mx = mx; I.my = -my; const sp = (G.sens || 1); G.yaw += lx * 3.1 * sp * dt; G.cp = clamp(G.cp - ly * 2.1 * sp * (G.inv ? -1 : 1) * dt, -1.25, .7);
    if (e[10]) this.run = !this.run; if (Math.hypot(mx, my) < .15) this.run = false; I.sprint = B(6) || !!this.run; I.use = B(2); I.jump = B(0);
    if (e[0]) G.jump(); if (e[7] || e[5]) G.attack(); if (e[1]) G.ability(); if (e[3]) G.scent(); if (e[4]) G.usePower(); if (e[14]) G.cyclePower(); if (e[11]) G.crouchOn = !G.crouchOn; if (e[13]) G.callKey(true); else if (this.dn && !B(13)) G.callKey(false); this.dn = B(13); if (e[12]) G.rest = !G.rest; if (e[15]) G.nest(); if (e[9]) G.pause('map'); else if (e[8] || e[17]) G.pause('map');
  }
  // ---------- menus ----------
  root() { for (const id of ['choose', 'dead', 'pause']) if (!$(id).hidden) return $(id); return this.g.mode === 'title' ? $('title') : null; }
  items(r) { return [...r.querySelectorAll('button,select,input')].filter(q => q.offsetParent !== null && !q.disabled && !q.closest('[hidden]')); }
  menu(dt, mx, my, ly, B, e) {
    const r = this.root(); if (!r) return; let dx = 0, dy = 0; const hx = B(15) - B(14) || (Math.abs(mx) > .55 ? Math.sign(mx) : 0), hy = B(13) - B(12) || (Math.abs(my) > .55 ? Math.sign(my) : 0); if (hx || hy) { this.rep -= dt; const nw = !this.held; if (nw || this.rep <= 0) { if (hy && (!hx || Math.abs(my) >= Math.abs(mx))) dy = hy; else dx = hx; this.rep = nw ? .38 : .11; } this.held = true; } else this.held = false;
    const L = this.items(r), title = r.id === 'title', sp = title ? L.filter(q => q.dataset.id) : [], cur = L.includes(document.activeElement) && !(title && document.activeElement.dataset.id) ? document.activeElement : null, main = title ? L.filter(q => !q.dataset.id && !/^sp(Prev|Next)/.test(q.id)) : L, def = title ? ($('continue').hidden ? $('play') : $('continue')) : r.querySelector('.solid:not([hidden])') || main[0]; const go = q => { if (!q) return; q.focus({ preventScroll: true }); q.scrollIntoView({ block: 'nearest' }); };
    if (title && dx) { const i = sp.findIndex(q => q.getAttribute('aria-checked') === 'true'); this.g.choose(sp[(i + dx + sp.length) % sp.length].dataset.id, true); go($('continue').hidden ? $('play') : $('continue')); this.rumble(0, .25, 40); return; }
    if (dx && cur?.type === 'range') { const s = (+cur.max - +cur.min) / 20; cur.value = clamp(+cur.value + dx * s, +cur.min, +cur.max); cur.dispatchEvent(new Event('input', { bubbles: true })); return; } if (dx && cur?.tagName === 'SELECT') { cur.selectedIndex = clamp(cur.selectedIndex + dx, 0, cur.options.length - 1); this.sel = cur; return; }
    if (dx || dy) { const set = cur?.closest('.set'); if (!cur) go(def); else if (set && dy && main.filter(q => set.contains(q)).at(dy > 0 ? -1 : 0) !== cur) { const S = main.filter(q => set.contains(q)); go(S[S.indexOf(cur) + dy]); } else { const c = cur.getBoundingClientRect(), cx = c.left + c.width / 2, cy = c.top + c.height / 2; let b = null, bs = 1e9; for (const q of main) { if (q === cur) continue; const t = q.getBoundingClientRect(), x = clamp(cx, t.left, t.right) - cx, y = clamp(cy, t.top, t.bottom) - cy, X = t.left + t.width / 2 - cx, Y = t.top + t.height / 2 - cy, al = dx ? X * dx : Y * dy, of = dx ? Math.abs(y) : Math.abs(x); if (al < 6) continue; const s = al + of * 2.5; if (s < bs) { bs = s; b = q; } } if (this.sel && b) this.sel = null; go(b); } }
    if (e[0]) { const q = cur || def; if (q?.tagName === 'SELECT') { q.dispatchEvent(new Event('change', { bubbles: true })); } else if (q && q.type !== 'range') q.click(); if (this.g.mode === 'play') this.hintSound(); return; }
    if (r.id === 'pause') { if (e[1] || e[9] || e[8] || e[17]) return this.g.resume(); const T = [...r.querySelectorAll('[data-tab]')], i = T.findIndex(q => q.getAttribute('aria-selected') === 'true'); if (e[4] || e[5]) { const t = T[(i + (e[5] ? 1 : -1) + T.length) % T.length]; this.g.tab(t.dataset.tab); go(t); } } else if (title && e[9]) def?.click();
    if (ly && r.scrollHeight > r.clientHeight) r.scrollTop += ly * 900 * dt;
  }
  /** the Controls page lists whatever is in the player's hands */
  controls() {
    const el = $('keylist'); if (!el) return; const p = this.dev, W = p && NAMES[p].words, t = !p && this.g.touchUI, R = (n, k, c, h) => [n, t ? h : p ? c : k].map(String), Z = W || {}; const rows = [R('Move', 'W A S D', 'Left stick', 'Drag on the left side'), R('Look', 'Mouse', 'Right stick', 'Drag on the right side'), R('Sprint', 'Shift', Z.sprint, 'Push the stick past its edge'), R(this.g.kids ? 'Play' : 'Attack', 'Left click or F', Z.attack, this.g.kids ? 'Play' : 'Attack'), R('Eat, drink, touch', 'Hold E', 'Hold ' + Z.use, 'Hold the green button'), R('Ability', 'R or right click', Z.ability, 'Ability'), R('Use power', 'T, or 1 to 7 to pick one', Z.power, 'Power button'), R('Swap power', 'G', 'D-pad left', 'Swap'), R('Jump, flap', 'Space. Hold while flying to climb', Z.jump + '. Hold while flying to climb', 'Jump. Hold while flying to climb'), R('Scent', 'Q', Z.scent, 'Scent'), R('Call', 'V. Hold to be heard across the valley', 'D-pad down. Hold to be heard across the valley', 'Call. Hold to be heard across the valley'), R('Sneak or hide', 'C', Z.sneak, 'Sneak'), R('Rest', 'Z or X', 'D-pad up', 'Rest'), R('Build nest', 'N, once adult', 'D-pad right, once adult', 'Build nest, once adult'), R('Map', 'M', Z.map, 'Menu'), R('Menu', 'Esc', Z.menu, 'Menu'), ['Quests', 'Touch the heart stone in the golden light at each landmark'], ['Flying', 'Quetzalcoatlus steers where you look. Dive for speed, pull up to climb']];
    if (p) rows.push(['In menus', `Stick or D-pad to move, ${p === 'ps' ? 'Cross' : 'A'} to choose, ${p === 'ps' ? 'Circle' : 'B'} to go back, ${p === 'ps' ? 'L1 and R1' : 'LB and RB'} to change tab`]); el.innerHTML = rows.map(r => `<div><b>${r[0]}</b><span>${r[1]}</span></div>`).join('');
  }
}
