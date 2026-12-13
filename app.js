(() => {
'use strict';

/* ================= helpers ================= */
const $ = s => document.querySelector(s);
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const TAU = Math.PI * 2;
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
const ease = t => { t = clamp(t); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
let seed = 1;
const rand = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const rnd = (a, b) => a + rand() * (b - a);
const hash = (x, y) => { const s = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453; return s - Math.floor(s); };
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const norm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const basis = d => { const up = Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]; const u = norm(cross(up, d)); return { u, v: cross(d, u), d }; };
const bez = (a, c, b, t) => { const u = 1 - t; return [u*u*a[0] + 2*u*t*c[0] + t*t*b[0], u*u*a[1] + 2*u*t*c[1] + t*t*b[1], u*u*a[2] + 2*u*t*c[2] + t*t*b[2]]; };

/* ================= colors: [light mode, dark mode] per tier (lit, mid, shade) ================= */
const TIERS = {
  pk:  [['#ee6fa0','#ffd0e2'],['#d23f7a','#ff8fbc'],['#962052','#c2457c']],
  co:  [['#f2876a','#ffc9b8'],['#d9533f','#ff8c72'],['#a2352a','#c24b3c']],
  wh:  [['#b9a0ab','#fff6f9'],['#977a88','#f2c9d7'],['#6f5562','#a8889a']],
  li:  [['#ad82d6','#e6ccff'],['#8654bd','#bf8cf0'],['#552f80','#7a4fb0']],
  tr:  [['#ec4a52','#ff8a86'],['#c3202f','#f0414e'],['#7a111e','#9c1d2a']],
  ty:  [['#e2a800','#fff09a'],['#bd8300','#ffd02e'],['#855800','#c48a00']],
  tp:  [['#e45ea1','#ffb0dc'],['#bb357d','#f05aa8'],['#771b52','#9a2668']],
  tpu: [['#9266d6','#c9a8ff'],['#6a3cb3','#9466f0'],['#431f77','#5a3a9e']],
  ao:  [['#ef8331','#ffc08a'],['#cc5c15','#ff8a3d'],['#86310e','#9e3a16']],
  al:  [['#aa64dc','#e9b5ff'],['#853fc0','#b46cf0'],['#4f2179','#5b2a8a']],
  ab:  [['#587ae6','#b9c8ff'],['#3753c4','#6f8cff'],['#20317a','#3346a8']],
  dw:  [['#a8999f','#ffffff'],['#857680','#e8dde3'],['#5f525a','#9b8f96']],
  bb:  [['#a094ab','#ffffff'],['#7c718a','#e4dcef'],['#b9b2c4','#7f7889']],
  lf:  [['#4a9a3a','#9be07a'],['#327a31','#5fae55'],['#8fbf86','#2f5f36']],
  st:  [['#3d8a38','#7ccc6a'],['#2d6c2d','#4f9a4a'],['#9ec596','#2c5a33']],
  rb:  [['#d6336c','#ff6f9b'],['#a61e52','#e04a7c'],['#e39ab6','#8e2a50']],
  yl:  [['#d6a000','#ffe066'],['#b58300','#ffc933'],['#8a6200','#c99a00']]
};
const SINGLE = { sp: ['#d0709a','#ffd6e6'], spB: ['#6f86d6','#a8c8ff'], spY: ['#c99a10','#ffe9a0'], hrt: ['#e0306a','#ff5c8a'] };
const SWATCH = k => TIERS[k][1][1];
const NAMES = [null], PAL = {}, ONE = {};
const reg = c => { NAMES.push(c); return NAMES.length - 1; };
const SHADE = new Uint8Array(256);
for (const k in TIERS) { PAL[k] = TIERS[k].map(reg); for (const i of PAL[k]) SHADE[i] = PAL[k][2]; }
for (const k in SINGLE) ONE[k] = reg(SINGLE[k]);
const css = document.createElement('style');
css.textContent = NAMES.map((c, i) => c ? `.c${i}{color:light-dark(${c[0]},${c[1]})}` : '').join('');
document.head.appendChild(css);
const LEAF = PAL.lf, STEM = PAL.st;

/* ================= grid + camera ================= */
class Grid {
  constructor(w, h) { this.w = w; this.h = h; const n = w * h; this.ch = new Array(n).fill(' '); this.co = new Uint8Array(n); this.z = new Float32Array(n); }
  clear() { this.ch.fill(' '); this.co.fill(0); this.z.fill(1e9); }
  html() {
    const E = { '<': '&lt;', '>': '&gt;', '&': '&amp;' }; let o = '';
    for (let y = 0; y < this.h; y++) {
      let cur = -1, buf = '';
      for (let x = 0; x < this.w; x++) {
        const i = y * this.w + x, c = this.ch[i], k = c === ' ' ? 0 : this.co[i];
        if (k !== cur) { if (buf) o += cur > 0 ? `<span class="c${cur}">${buf}</span>` : buf; buf = ''; cur = k; }
        buf += E[c] || c;
      }
      if (buf) o += cur > 0 ? `<span class="c${cur}">${buf}</span>` : buf;
      o += '\n';
    }
    return o;
  }
}
const makeCam = (w, dist, F, cyS, R, pitch) => ({ cx: w / 2, cyS, dist, F, R, pitch, cy_: 1, sy_: 0, cp: 1, sp: 0 });
const aim = (c, yaw) => { c.cy_ = Math.cos(yaw); c.sy_ = Math.sin(yaw); c.cp = Math.cos(c.pitch); c.sp = Math.sin(c.pitch); };
const LV = norm([-0.45, 0.6, -0.66]);
const T = new Float64Array(3);
function project(c, x, y, z) {
  const x1 = x * c.cy_ - z * c.sy_, z1 = x * c.sy_ + z * c.cy_;
  const y2 = y * c.cp - z1 * c.sp, z2 = y * c.sp + z1 * c.cp;
  const zz = z2 + c.dist, k = c.F / zz;
  T[0] = c.cx + x1 * k; T[1] = c.cyS - y2 * k * 0.5; T[2] = zz;
}
function put(S, ch, k) {
  const g = S.g, sx = Math.round(T[0]), sy = Math.round(T[1]);
  if (sx < 0 || sy < 0 || sx >= g.w || sy >= g.h) return;
  const i = sy * g.w + sx;
  if (T[2] >= g.z[i]) return;
  g.z[i] = T[2]; g.ch[i] = ch; g.co[i] = k;
}
const fog = c => clamp(1.25 - (T[2] - c.dist + c.R) / (2 * c.R), 0.45, 1);
const RAMP = ['.', ',', ':', ';', '-', '~', '=', '+', '*', 'o', 'O', '0', '#', '%', '@'];
function plot(S, x, y, z, nx, ny, nz, pal, ch, dim) {
  const c = S.cam; project(c, x, y, z);
  const x1 = nx * c.cy_ - nz * c.sy_, z1 = nx * c.sy_ + nz * c.cy_;
  const y2 = ny * c.cp - z1 * c.sp, z2 = ny * c.sp + z1 * c.cp;
  const l = Math.hypot(x1, y2, z2) || 1, d = (x1 * LV[0] + y2 * LV[1] + z2 * LV[2]) / l;
  const br = (0.18 + 0.82 * Math.abs(d)) * fog(c) * (dim || 1);
  put(S, ch || RAMP[Math.min(14, Math.floor(Math.pow(br, 0.6) * 15))], pal[br > 0.64 ? 0 : br > 0.38 ? 1 : 2]);
}
const dirChar = (dx, dy) => { const a = Math.atan2(Math.abs(dx), Math.abs(dy)); if (a < 0.4) return '|'; if (a > 1.17) return '-'; return (dx > 0) === (dy > 0) ? '\\' : '/'; };
function curve(S, fn, t1, n, pal, ch) {
  let px = null, py = 0;
  for (let i = 0; i <= n; i++) {
    const p = fn(t1 * i / n); project(S.cam, p[0], p[1], p[2]);
    const sx = T[0], sy = T[1];
    if (px !== null) { const f = fog(S.cam); put(S, ch || dirChar(sx - px, (sy - py) * 2), pal[f > 0.78 ? 0 : f > 0.55 ? 1 : 2]); }
    px = sx; py = sy;
  }
}

/* petals around an axis: o = {n,len,wd,alpha,curl,th0,pal,cup,pointed,fx} */
function petals(S, H, B, o) {
  const SS = Math.max(3, Math.ceil(o.len * S.dens)), WS = Math.max(1, Math.ceil(o.wd * S.dens * 0.8)), step = o.len / SS;
  const span = o.pointed ? 0.9 : 0.78;
  for (let k = 0; k < o.n; k++) {
    const th = o.th0 + k * TAU / o.n, c = Math.cos(th), s = Math.sin(th);
    const rx = B.u[0]*c + B.v[0]*s, ry = B.u[1]*c + B.v[1]*s, rz = B.u[2]*c + B.v[2]*s;
    const tx = -B.u[0]*s + B.v[0]*c, ty = -B.u[1]*s + B.v[1]*c, tz = -B.u[2]*s + B.v[2]*c;
    let px = H[0], py = H[1], pz = H[2];
    for (let i = 1; i <= SS; i++) {
      const sf = i / SS, a = o.alpha + o.curl * sf * sf, sa = Math.sin(a), ca = Math.cos(a);
      px += (rx*sa + B.d[0]*ca) * step; py += (ry*sa + B.d[1]*ca) * step; pz += (rz*sa + B.d[2]*ca) * step;
      const qx = rx*ca - B.d[0]*sa, qy = ry*ca - B.d[1]*sa, qz = rz*ca - B.d[2]*sa;
      const wdt = o.wd * Math.sin(Math.PI * (0.1 + span * sf));
      for (let j = -WS; j <= WS; j++) {
        const wf = j / WS, w = wf * wdt, cup = wf * wf * wdt * (o.cup || 0.3);
        let ch = 0, pal = o.pal;
        if (o.fx) { const r = o.fx(k, sf, wf); if (r) { ch = r[0]; pal = r[1]; } }
        plot(S, px + tx*w - qx*cup, py + ty*w - qy*cup, pz + tz*w - qz*cup, qx - tx*wf*0.6, qy - ty*wf*0.6, qz - tz*wf*0.6, pal, ch, (Math.abs(wf) > 0.82 || sf > 0.93 ? 0.8 : 1) * (0.9 + 0.1 * sf));
      }
    }
  }
}
const leaf = (S, base, dir, len, rot, pal) => petals(S, base, basis(dir), { n: 1, len, wd: len * 0.26, alpha: 0, curl: 0.35, th0: rot, pal: pal || LEAF, cup: 0.25, pointed: 1 });

/* ================= flowers ================= */
// a thin curved filament with a little anther at the tip
function stamen(S, base, dir, bend, len, pal, tip) {
  const end = add(base, mul(dir, len)), mid = add(add(base, mul(dir, len * 0.5)), mul(bend, len * 0.3));
  curve(S, t => bez(base, mid, end, t), 1, Math.max(4, Math.ceil(len * S.dens)), pal);
  plot(S, end[0], end[1], end[2], dir[0], dir[1], dir[2], tip, 'o');
}
const ring = (B, th, tilt) => norm(add(mul(B.d, Math.cos(tilt)), mul(add(mul(B.u, Math.cos(th)), mul(B.v, Math.sin(th))), Math.sin(tilt))));
const DRAW = {
  peony(S, f, b, sp) {
    const s = f.size, P = f.pal, open = lerp(0.55, 1, b), cnt = [5, 7, 9, 12];
    petals(S, f.H, f.B, { n: 5, len: 2.2*s, wd: 0.9*s, alpha: lerp(1.1, 1.9, b), curl: 0.3, th0: sp * 0.5, pal: LEAF, cup: 0.2 });
    petals(S, f.H, f.B, { n: 4, len: 1.1 * s * open, wd: 0.8 * s, alpha: lerp(0.04, 0.16, b), curl: 0.2 * b, th0: sp * 1.4, pal: [P[2], P[2], P[2]], cup: 0.5 });
    for (let L = 0; L < 4; L++) {
      const len = (1.5 + L * 1.3) * s * open;
      petals(S, f.H, f.B, { n: cnt[L], len, wd: len * 0.6, alpha: lerp(0.08 + L*0.06, 0.25 + L*0.38, b), curl: 0.45 * b, th0: sp * (1 + L * 0.25) + L * 0.9, pal: L < 2 ? [P[1], P[2], P[2]] : P, cup: 0.4 });
    }
    const c = add(f.H, mul(f.B.d, 0.6 * s)); plot(S, c[0], c[1], c[2], f.B.d[0], f.B.d[1], f.B.d[2], P, '@');
  },
  tulip(S, f, b, sp) {
    const s = f.size, len = 6 * s * lerp(0.85, 1, b);
    const P = b < 0.12 ? LEAF : b < 0.3 ? [f.pal[0], LEAF[1], f.pal[2]] : f.pal;
    petals(S, f.H, f.B, { n: 3, len, wd: len * 0.5, alpha: lerp(0.04, 0.45, b), curl: 0.4 * b * b, th0: sp, pal: P, pointed: 1, cup: 0.45 });
    petals(S, f.H, f.B, { n: 3, len: len * 0.96, wd: len * 0.5, alpha: lerp(0.1, 0.55, b), curl: 0.45 * b * b, th0: sp + Math.PI / 3, pal: P, pointed: 1, cup: 0.45 });
    if (b > 0.45) { const dk = [f.pal[2], f.pal[2], f.pal[2]]; for (let k = 0; k < 6; k++) stamen(S, add(f.H, mul(f.B.d, 0.5 * s)), ring(f.B, sp + k * TAU / 6, 0.28), f.B.d, 2.3 * s * ease((b - 0.45) / 0.4), dk, dk); }
  },
  alstro(S, f, b, sp) {
    const s = f.size, B = f.B;
    f.flo.forEach((fl, j) => {
      const az = fl.az + sp * 0.3, side = add(mul(B.u, Math.cos(az)), mul(B.v, Math.sin(az)));
      const fd = norm(add(mul(B.d, Math.cos(fl.tilt)), mul(side, Math.sin(fl.tilt))));
      const base = add(f.H, mul(fd, fl.r * s));
      curve(S, t => add(f.H, mul(fd, fl.r * s * t)), 1, 6, STEM);
      const bj = fl.bud ? 0.05 : ease((b - fl.dl) / (1 - fl.dl)), FB = basis(fd), len = 3.2 * s * fl.sz * lerp(0.5, 1, bj);
      const P = bj < 0.1 ? [f.pal[1], LEAF[0], LEAF[1]] : f.pal, streak = [f.pal[2], f.pal[2], f.pal[2]];
      petals(S, base, FB, { n: 3, len, wd: len * 0.45, alpha: lerp(0.06, 1.0, bj), curl: 0.6 * bj, th0: sp + j, pal: P, cup: 0.35 });
      petals(S, base, FB, { n: 3, len: len * 0.9, wd: len * 0.32, alpha: lerp(0.04, 0.85, bj), curl: 0.5 * bj, th0: sp + j + Math.PI / 3, pal: P, cup: 0.3,
        fx: bj > 0.3 ? (k, sf, wf) => sf > 0.18 && sf < 0.62 && Math.sin(wf * 7 + k) > 0.2 ? [':', streak] : null : null });
      if (bj > 0.3) { const t = add(base, mul(fd, 0.35 * s)); plot(S, t[0], t[1], t[2], fd[0], fd[1], fd[2], PAL.yl, 'o'); }
      if (bj > 0.55) for (let k = 0; k < 3; k++) stamen(S, base, ring(FB, sp + k * 2.1 + j, 0.32), [0, 1, 0], 2.6 * s * fl.sz * ease((bj - 0.55) / 0.35), [f.pal[1], f.pal[2], f.pal[2]], PAL.yl);
    });
  },
  daisy(S, f, b, sp) {
    const s = f.size, B = f.B;
    petals(S, f.H, B, { n: 16, len: 3.3 * s * lerp(0.4, 1, b), wd: 0.42 * s, alpha: lerp(0.15, 1.45, b), curl: -0.2 * b, th0: sp, pal: b < 0.15 ? LEAF : f.pal, cup: 0.2 });
    const R = 1.1 * s;
    for (let i = 0; i <= 5; i++) for (let j = 0; j < 12; j++) {
      const rr = R * i / 5, th = j * TAU / 12 + i, h = 0.4 * s * (1 - (rr / R) ** 2);
      const p = add(add(f.H, add(mul(B.u, Math.cos(th) * rr), mul(B.v, Math.sin(th) * rr))), mul(B.d, h));
      plot(S, p[0], p[1], p[2], B.d[0] + B.u[0]*Math.cos(th)*rr/R, B.d[1] + B.u[1]*Math.cos(th)*rr/R, B.d[2] + B.u[2]*Math.cos(th)*rr/R, PAL.yl);
    }
  }
};
const RAD = { peony: 7, tulip: 5, alstro: 7, daisy: 5 };
const FLO = () => [
  { az: 0, tilt: 0.55, r: 2.4, sz: 1, dl: 0 }, { az: 2.1, tilt: 0.6, r: 2.4, sz: 0.95, dl: 0.12 },
  { az: 4.2, tilt: 0.5, r: 2.2, sz: 0.9, dl: 0.24 }, { az: 1.0 + rand(), tilt: 0.95, r: 2.6, sz: 0.5, dl: 0, bud: 1 }];
const SIZE = { peony: 1.2, tulip: 1.1, alstro: 1.1, daisy: 1.05 };

/* ================= bouquet presets ================= */
const PRESETS = {
  classic:    { name: 'Classic mix', types: ['peony', 'tulip', 'alstro'], pals: { peony: ['pk', 'wh', 'co'], tulip: ['tr', 'tp', 'ty'], alstro: ['ao', 'al', 'pk'] }, bb: 5, green: 4 },
  peony:      { name: 'Peony cloud', types: ['peony'], pals: { peony: ['pk', 'wh', 'co', 'pk'] }, bb: 8, green: 3 },
  tulip:      { name: 'Tulip garden', types: ['tulip'], pals: { tulip: ['tr', 'ty', 'tp', 'tpu'] }, bb: 0, green: 6 },
  alstro:     { name: 'Alstroemeria', types: ['alstro'], pals: { alstro: ['ao', 'al', 'ab', 'pk'] }, bb: 3, green: 4 },
  sunset:     { name: 'Sunset', types: ['tulip', 'alstro', 'peony'], pals: { tulip: ['ty', 'tr'], alstro: ['ao'], peony: ['co'] }, bb: 3, green: 4 },
  midnight:   { name: 'Midnight', types: ['alstro', 'tulip', 'peony'], pals: { alstro: ['ab', 'al'], tulip: ['tpu'], peony: ['li'] }, bb: 5, green: 4 },
  blush:      { name: 'Blush & white', types: ['peony', 'tulip'], pals: { peony: ['wh', 'pk'], tulip: ['tp', 'wh'] }, bb: 10, green: 3 },
  wild:       { name: 'Wildflowers', types: ['daisy', 'alstro', 'daisy', 'tulip'], pals: { daisy: ['dw'], alstro: ['al', 'ao', 'ab'], tulip: ['ty'] }, bb: 6, green: 6 },
  breath:     { name: "Baby's breath", types: [], pals: {}, bb: 0, green: 3 }
};
const swatchOf = p => {
  const ks = [...new Set(Object.values(p.pals).flat())].slice(0, 3);
  if (!ks.length) return 'radial-gradient(circle,#fff 30%,#d9d2e3 70%)';
  const n = ks.length; return `linear-gradient(90deg,${ks.map((k, i) => `${SWATCH(k)} ${i / n * 100}% ${(i + 1) / n * 100}%`).join(',')})`;
};

/* ================= scene building ================= */
const A = [0, -20, 0];
function stemOf(dir, L) { const tip = add(A, mul(dir, L)); return { tip, C: add(add(A, [0, L * 0.45, 0]), mul(dir, L * 0.08)) }; }
function dirAt(psi, phi) { return norm([Math.sin(psi) * Math.cos(phi), Math.cos(psi), Math.sin(psi) * Math.sin(phi)]); }
function leavesFor(dir, n, lo, hi) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const out2 = norm([dir[0] + rnd(-0.6, 0.6), rnd(-0.1, 0.5), dir[2] + rnd(-0.6, 0.6)]);
    out.push({ t: rnd(lo, hi), dir: out2, len: rnd(4, 7), rot: rnd(0, TAU) });
  }
  return out;
}
function makeSpray(dir, L, delay) {
  const { tip, C } = stemOf(dir, L), br = [];
  const nb = 4 + Math.floor(rand() * 3);
  for (let i = 0; i <= nb; i++) {
    const t0 = i === nb ? 1 : rnd(0.68, 0.95), from = bez(A, C, tip, t0);
    const bd = norm(add(dir, [rnd(-1, 1), rnd(0, 0.9), rnd(-1, 1)])), end = add(from, mul(bd, i === nb ? 0.5 : rnd(2.5, 5)));
    const fl = [], nf = 7 + Math.floor(rand() * 8);
    for (let j = 0; j < nf; j++) fl.push(add(end, [rnd(-1.7, 1.7), rnd(-0.8, 1.5), rnd(-1.7, 1.7)]));
    br.push({ from, end, fl });
  }
  return { kind: 'spray', dir, tip, H: tip, C, br, delay, leaves: [] };
}
function build(scn, preset, count, sd) {
  seed = sd; rand(); rand();
  const p = PRESETS[preset], items = [];
  const nf = p.types.length ? count : 0, nbb = p.types.length ? p.bb : count + 6;
  const order = [...Array(nf).keys()].sort(() => rand() - 0.5);
  for (let i = 0; i < nf; i++) {
    const psi = nf === 1 ? 0 : 0.82 * Math.sqrt((i + 0.5) / nf), phi = i * 2.39996 + rnd(-0.3, 0.3);
    const dir = dirAt(psi, phi), L = 31 - psi * 6 + rnd(-3, 3), { tip, C } = stemOf(dir, L);
    const type = p.types[(i + Math.floor(rand() * 3)) % p.types.length];
    const pk = p.pals[type][Math.floor(rand() * p.pals[type].length)];
    const d = norm(add(dir, [0, 0.3, 0]));
    items.push({ kind: 'flower', type, dir, H: tip, C, d, B: basis(d), pal: PAL[pk], size: SIZE[type] * rnd(0.9, 1.08),
      delay: 0.6 + order[i] * 0.42, spin0: rnd(0, TAU), leaves: leavesFor(dir, rand() < 0.5 ? 1 : 2, 0.35, 0.6), flo: type === 'alstro' ? FLO() : null });
  }
  for (let i = 0; i < p.green; i++) {
    const dir = dirAt(rnd(0.7, 0.98), i * TAU / p.green + rnd(-0.4, 0.4)), L = rnd(22, 28), { tip, C } = stemOf(dir, L);
    const lv = []; for (let j = 0; j < 5; j++) lv.push({ t: 0.5 + j * 0.11, dir: norm(add(dir, [rnd(-0.7, 0.7), rnd(-0.2, 0.4), rnd(-0.7, 0.7)])), len: rnd(3.5, 5.5), rot: rnd(0, TAU) });
    items.push({ kind: 'green', dir, H: tip, C, delay: rnd(0, 0.5), leaves: lv });
  }
  for (let i = 0; i < nbb; i++) {
    const psi = rnd(0.15, 0.92), dir = dirAt(psi, rnd(0, TAU));
    items.push(makeSpray(dir, rnd(26, 33) - psi * 3, rnd(0.3, 1.2) + i * 0.08));
  }
  scn.items = items;
  scn.Tend = Math.max(0, ...items.map(it => it.delay)) + GROW + BLOOM;
}

/* ================= rendering ================= */
const GROW = 1.6, BLOOM = 4.2;
function drawLeaves(S, it, grow) {
  const A = S.A;
  for (const l of it.leaves) {
    if (grow < l.t) continue;
    const base = bez(A, it.C, it.H, l.t), len = l.len * ease((grow - l.t) / 0.3);
    if (len > 0.5) leaf(S, base, l.dir, len, l.rot);
  }
}
function renderItems(S, T0, clock) {
  const A = S.A;
  for (const it of S.items) {
    const lt = T0 - it.delay, grow = ease(lt / GROW), b = ease((lt - GROW) / BLOOM);
    it.b = b; it.grow = grow;
    if (grow <= 0) continue;
    curve(S, t => bez(A, it.C, it.H, t), grow, Math.ceil(70 * grow), STEM);
    drawLeaves(S, it, grow);
    if (grow < 0.97) continue;
    if (it.kind === 'flower') {
      const sp = it.spin0 + (1 - b) * Math.PI * 1.8 + (reduce ? 0 : Math.sin(clock * 0.5 + it.spin0) * 0.08);
      DRAW[it.type](S, it, b, sp);
    } else if (it.kind === 'green') {
      leaf(S, it.H, norm(add(it.dir, [0, 0.4, 0])), 4.5, it.delay * 9);
    } else if (it.kind === 'spray') {
      it.br.forEach((br, i) => {
        curve(S, t => add(br.from, mul(add(br.end, mul(br.from, -1)), t)), 1, 8, STEM);
        br.fl.forEach((q, j) => {
          const v = (j / br.fl.length) * 0.75;
          if (b <= v) return;
          if (j % 2 === 0) curve(S, t => add(br.end, mul(add(q, mul(br.end, -1)), t)), 1, 3, STEM);
          const op = clamp((b - v) * 4);
          plot(S, q[0], q[1], q[2], 0.3, 1, -0.4, PAL.bb, op < 0.5 ? '.' : (hash(i, j) > 0.45 ? 'o' : '*'));
        });
      });
    }
  }
}
function ribbon(S) {
  const r = 2.3, y = -14;
  for (let i = 0; i < 48; i++) { const a = i / 48 * TAU, x = Math.cos(a) * r, z = Math.sin(a) * r; plot(S, x, y, z, x, 0, z, PAL.rb, '='); }
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 24; i++) { const a = i / 24 * TAU; plot(S, sx * 1.5 + Math.cos(a) * 1.3, y + 0.4 + Math.sin(a) * 1.1, r + 0.3, sx * Math.cos(a), Math.sin(a), 0.6, PAL.rb); }
    curve(S, t => [sx * t * 1.4, y - t * 3.4, r + 0.3 + t * 0.4], 1, 8, PAL.rb);
  }
  project(S.cam, 0, y, r + 0.4); put(S, '@', PAL.rb[1]);
}
function sparkles(S, clock) {
  const g = S.g, cols = [ONE.sp, ONE.spB, ONE.spY];
  for (let i = 0; i < 16; i++) {
    const cyc = clock * 0.3 + i * 0.618, n = Math.floor(cyc), ph = cyc - n;
    const x = Math.floor(hash(i, n) * g.w), y = Math.floor(hash(n, i + 7) * g.h * 0.9);
    const c = ph < 0.15 ? '.' : ph < 0.3 ? '+' : ph < 0.42 ? '*' : ph < 0.55 ? '+' : ph < 0.7 ? '.' : '';
    const j = y * g.w + x;
    if (c && g.ch[j] === ' ') { g.ch[j] = c; g.co[j] = cols[i % 3]; }
  }
  for (let i = 0; i < 3; i++) {
    const cyc = clock * 0.15 + i * 0.37, n = Math.floor(cyc), ph = cyc - n;
    const x = Math.floor(hash(i + 40, n) * (g.w - 2)), y = Math.floor(hash(n, i + 40) * g.h);
    const j = y * g.w + x;
    if (ph > 0.1 && ph < 0.6 && g.ch[j] === ' ' && g.ch[j + 1] === ' ') { g.ch[j] = '<'; g.ch[j + 1] = '3'; g.co[j] = g.co[j + 1] = ONE.hrt; }
  }
}

/* ================= main scene ================= */
let W = 124, H = 46;
const main = { A, g: new Grid(W, H), cam: makeCam(W, 80, 168, 22.5, 32, -0.14), dens: 2.6, items: [], Tend: 10 };
// fewer, larger characters on narrow screens so phones stay readable
function setRes() {
  const aw = $('#art').clientWidth, ph = aw < 520;
  const nw = ph ? 92 : aw < 760 ? 112 : aw < 1100 ? 140 : 168;
  const nh = ph ? 37 : Math.round(nw * 46 / 124);
  if (nw === W && nh === H) return;
  W = nw; H = nh; const k = W / 124;
  main.g = new Grid(W, H);
  main.cam = makeCam(W, 80, 168 * k * (ph ? 1.1 : 1), ph ? 15.5 : 22.5 * H / 46, 32, -0.14);
  main.dens = 2.6 * k + 0.3;
}
const pre = $('#bq');
const state = { preset: 'classic', count: 9, speed: 1, turn: !reduce, theme: 'dark', seed: 1 + Math.floor(Math.random() * 2e9) };
let T0 = 0, clock = 0, yaw = 0.5, playing = !reduce;

try { Object.assign(state, JSON.parse(localStorage.getItem('bouquet-v2') || '{}')); } catch (e) {}
const qs = new URLSearchParams(location.search);
if (qs.get('bouquet') === 'favorites') state.preset = 'classic';
else if (PRESETS[qs.get('bouquet')]) state.preset = qs.get('bouquet');
if (+qs.get('stems') >= 3 && +qs.get('stems') <= 14) state.count = +qs.get('stems');
if (+qs.get('seed') > 0) state.seed = Math.floor(+qs.get('seed')) % 2147483646 + 1;
if (!PRESETS[state.preset]) state.preset = 'classic';
const save = () => { try { localStorage.setItem('bouquet-v2', JSON.stringify(state)); } catch (e) {} };

// darken anything sitting just behind something nearer, so overlapping petals and flowers separate
function contactShade(g) {
  const { w, h, z, co, ch } = g;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x; if (ch[i] === ' ') continue;
    const zi = z[i] - 2.2;
    if ((x > 0 && z[i - 1] < zi) || (x < w - 1 && z[i + 1] < zi) || (y > 0 && z[i - w] < zi) || (y < h - 1 && z[i + w] < zi)) { if (SHADE[co[i]]) co[i] = SHADE[co[i]]; }
  }
}
function renderMain() {
  aim(main.cam, yaw); main.g.clear();
  renderItems(main, T0, clock);
  contactShade(main.g);
  ribbon(main);
  for (const it of main.items) if (it.kind === 'flower') { project(main.cam, it.H[0], it.H[1], it.H[2]); it.sx = T[0]; it.sy = T[1]; }
  if (!reduce && main.items.some(it => it.b > 0.3)) sparkles(main, clock);
  pre.innerHTML = main.g.html();
}

/* ================= mini scenes ================= */
const MW = 44, MH = 24;
const INFO = { peony: 'Peony', tulip: 'Tulip', alstro: 'Alstroemeria', daisy: 'Daisy', bb: "Baby's breath" };
function makeMini(el, type, palKey, i) {
  const S = { g: new Grid(MW, MH), cam: makeCam(MW, 30, 58, 10.5, 12, -0.45), dens: 2.4, items: [], Tend: 0, el, off: i * 1.4, A: [0, -12, 0] };
  seed = 77 + i; rand();
  const dir = norm([0.1, 1, 0.05]);
  if (type === 'bb') {
    const sp = makeSpray(dir, 13, 0), shift = q => add(q, [0, 8, 0]);
    sp.tip = sp.H = shift(sp.tip); sp.C = shift(sp.C); sp.br.forEach(b => { b.from = shift(b.from); b.end = shift(b.end); b.fl = b.fl.map(shift); });
    S.items = [sp];
  } else {
    const d = norm([0.25, 1, 0.15]);
    S.items = [{ kind: 'flower', type, dir, H: [0, 1.5, 0], C: [0, -4, 0], d, B: basis(d), pal: PAL[palKey], size: type === 'peony' ? 1.0 : 1.15, delay: 0, spin0: 0.6,
      leaves: [{ t: 0.35, dir: norm([1, 0.3, 0.2]), len: 5, rot: 1 }, { t: 0.5, dir: norm([-1, 0.4, -0.2]), len: 4.5, rot: 2 }], flo: type === 'alstro' ? FLO() : null }];
  }
  return S;
}
let minis = [];
function buildCards() {
  const p = PRESETS[state.preset];
  const list = [...new Set(p.types)].map(t => [t, p.pals[t][0]]);
  if (p.bb > 0 || !p.types.length) list.push(['bb', 'bb']);
  const box = $('#cards');
  box.innerHTML = list.map(([t]) => `<article class="card box"><div class="mini"><pre class="ascii" aria-hidden="true"></pre></div><h3>${INFO[t]}</h3></article>`).join('');
  minis = [...box.querySelectorAll('pre')].map((el, i) => makeMini(el, list[i][0], list[i][1], i));
  fit();
}
function renderMinis() {
  const per = GROW + BLOOM + 4;
  for (const S of minis) {
    aim(S.cam, reduce ? 0.6 : clock * 0.35 + S.off);
    S.g.clear();
    const lt = reduce ? per : (clock + S.off) % per;
    renderItems(S, lt, clock);
    S.el.innerHTML = S.g.html();
  }
}

/* ================= sizing ================= */
let ratio = 0.6;
function measure() {
  const s = document.createElement('pre');
  s.style.cssText = 'position:absolute;visibility:hidden;font-size:100px;font-weight:600;margin:0';
  s.className = 'ascii'; s.textContent = 'M'.repeat(10);
  document.body.appendChild(s); ratio = s.getBoundingClientRect().width / 1000 || 0.6; s.remove();
}
function fit() {
  setRes();
  const row = $('.artrow'), sides = [...row.querySelectorAll('.side')].reduce((n, b) => n + b.offsetWidth, 0);
  const aw = row.clientWidth - (sides ? sides + 2 * (parseFloat(getComputedStyle(row).columnGap) || 0) : 0), byW = aw / (W * ratio), byH = (innerHeight * (aw < 520 ? 0.6 : 0.62)) / (H * 1.2);
  pre.style.fontSize = Math.max(4, Math.min(byW, byH, 15)).toFixed(2) + 'px';
  for (const S of minis) { const w = S.el.parentElement.clientWidth; S.el.style.fontSize = Math.max(5, Math.min(w / (MW * ratio), 12)).toFixed(2) + 'px'; }
}
const ro = new ResizeObserver(fit); ro.observe($('#art')); ro.observe(document.body);
measure(); fit();
if (document.fonts) document.fonts.ready.then(() => { measure(); fit(); });

/* ================= controls ================= */
const playBtn = $('#play'), scrub = $('#scrub'), scrubOut = $('#scrubOut'), turnBtn = $('#turn');
const setPlaying = p => { playing = p; playBtn.textContent = p ? 'Pause' : 'Play'; };
const setTurn = t => { state.turn = t; turnBtn.setAttribute('aria-pressed', t); turnBtn.textContent = t ? 'Turning' : 'Still'; };
function restart(newSeed) {
  if (newSeed) state.seed = 1 + Math.floor(Math.random() * 2e9);
  build(main, state.preset, state.count, state.seed);
  T0 = reduce ? main.Tend : 0; setPlaying(!reduce); save();
}

$('#presets').innerHTML = Object.entries(PRESETS).map(([k, p]) =>
  `<input type="radio" name="preset" id="p-${k}" value="${k}"><label for="p-${k}"><i style="background:${swatchOf(p)}"></i>${p.name.replace('&', '&amp;')}</label>`).join('');
const KEYS = Object.keys(PRESETS);
function showPreset() {
  document.querySelectorAll('input[name=preset]').forEach(r => r.checked = r.value === state.preset);
  const p = PRESETS[state.preset], o = $('#pName');
  o.textContent = ''; const i = document.createElement('i'); i.style.background = swatchOf(p);
  o.append(i, document.createTextNode(p.name));
  buildCards();
}
let swapT = 0;
function choose(k) {
  state.preset = k; showPreset();
  const o = $('#pName'); o.classList.remove('pop'); void o.offsetWidth; o.classList.add('pop');
  pre.classList.add('fade'); clearTimeout(swapT);
  swapT = setTimeout(() => { restart(true); pre.classList.remove('fade'); }, reduce ? 0 : 180);
}
document.querySelectorAll('input[name=preset]').forEach(r => r.addEventListener('change', () => choose(r.value)));
$('#prevP').addEventListener('click', () => choose(KEYS[(KEYS.indexOf(state.preset) + KEYS.length - 1) % KEYS.length]));
$('#nextP').addEventListener('click', () => choose(KEYS[(KEYS.indexOf(state.preset) + 1) % KEYS.length]));
showPreset();
document.addEventListener('keydown', e => {
  const t = e.target;
  if ((t instanceof Element && t.closest('input, [contenteditable], textarea')) || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === 'ArrowLeft') $('#prevP').click();
  if (e.key === 'ArrowRight') $('#nextP').click();
});
const count = $('#count');
count.value = state.count; $('#countOut').textContent = state.count;
count.addEventListener('input', () => { state.count = +count.value; fill(count); $('#countOut').textContent = state.count; restart(false); });
document.querySelectorAll('input[name=speed]').forEach(r => {
  r.checked = +r.value === state.speed;
  r.addEventListener('change', () => { state.speed = +r.value; save(); });
});
const SUN = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4.5"/><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8"/></svg>';
const MOON = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>';
const themeBtn = $('#themeBtn');
function applyTheme() {
  const dark = state.theme !== 'light';
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  themeBtn.innerHTML = dark ? SUN : MOON;
  themeBtn.setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode');
  document.querySelector('meta[name=theme-color]').content = dark ? '#0c0910' : '#fdf0f3';
}
themeBtn.addEventListener('click', () => { state.theme = state.theme === 'light' ? 'dark' : 'light'; applyTheme(); save(); });
applyTheme();
playBtn.addEventListener('click', () => { if (!playing && T0 >= main.Tend) T0 = 0; setPlaying(!playing); });
$('#replay').addEventListener('click', () => { T0 = 0; setPlaying(true); });
$('#shuffle').addEventListener('click', () => restart(true));
turnBtn.addEventListener('click', () => { setTurn(!state.turn); save(); });
scrub.addEventListener('input', () => { T0 = scrub.value / 1000 * main.Tend; setPlaying(false); });

pre.addEventListener('click', () => $('#nextP').click());


$('#copy').addEventListener('click', async () => {
  const u = new URL(location.href);
  u.search = new URLSearchParams({ bouquet: state.preset, stems: state.count, seed: state.seed }).toString();
  const out = $('#copyOut');
  try { await navigator.clipboard.writeText(u.toString()); out.textContent = 'Link copied'; }
  catch (e) { out.textContent = u.toString(); }
});

/* ================= loop ================= */
build(main, state.preset, state.count, state.seed);
if (reduce) T0 = main.Tend;
setTurn(state.turn && !reduce);
// render as often as the device keeps up with: 60fps, falling back to 45 or 30 on slow phones
let last = performance.now(), acc = 0, cost = 6;
const vis = { main: true, cards: true };
const io = new IntersectionObserver(es => { for (const e of es) vis[e.target === pre ? 'main' : 'cards'] = e.isIntersecting; });
io.observe(pre); io.observe($('#cards'));
const fill = el => el.style.setProperty('--p', ((el.value - el.min) / (el.max - el.min) * 100) + '%');
fill(count);
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now; acc += dt;
  if (playing) T0 += dt * state.speed;
  clock += dt;
  if (state.turn) yaw += dt * 0.22 * state.speed;
  const gap = cost > 14 ? 1 / 30 : cost > 9 ? 1 / 45 : 1 / 60;
  if (acc >= gap - 0.004) {
    const t0 = performance.now();
    if (vis.main) renderMain();
    if (vis.cards) renderMinis();
    cost = cost * 0.9 + (performance.now() - t0) * 0.1;
    const f = clamp(T0 / main.Tend);
    scrub.value = Math.round(f * 1000); fill(scrub); scrubOut.textContent = Math.round(f * 100) + '%';
    acc = 0;
  }
  requestAnimationFrame(frame);
}
renderMain(); renderMinis();
requestAnimationFrame(frame);
})();
