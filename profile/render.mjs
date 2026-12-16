// Draws every profile card as an animated SVG (light + dark) into profile/cards/, then writes README.md and preview.html.
import { readFileSync, writeFileSync, mkdirSync, existsSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import subsetFont from 'subset-font';
import * as simpleIcons from 'simple-icons';

const dir = new URL('./', import.meta.url);
const root = new URL('../', dir);
const cfg = JSON.parse(readFileSync(new URL('config.json', dir), 'utf8'));
const dataFile = new URL('data/github.json', dir);
const real = existsSync(dataFile) ? JSON.parse(readFileSync(dataFile, 'utf8')) : null;
const data = real || sampleData();
const SAMPLE = !real;

const require = createRequire(import.meta.url);
const fontFile = (w) => readFileSync(require.resolve(`@fontsource/jetbrains-mono/files/jetbrains-mono-latin-${w}-normal.woff2`));
const FONT = { 400: fontFile(400), 700: fontFile(700) };

const LOOP = 12; // seconds per build / hold / clear cycle
const THEMES = {
  light: { bg: '#FBF9FE', border: '#E4DCF2', text: '#1A1426', muted: '#6E6582', sq: ['#EEE9F6', '#D9CCFA', '#B9A3FB', '#8B5CF6', '#5B21B6'] },
  dark: { bg: '#0D0B12', border: '#261F35', text: '#F5F3FA', muted: '#A79FB8', sq: ['#18131F', '#2E1F52', '#4C2F94', '#8B5CF6', '#C4B1FD'] }
};

// ---------- helpers ----------
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const r2 = (n) => Math.round(n * 100) / 100;
const fmt = (n) => (n >= 10000 ? (n / 1000).toFixed(1).replace(/\.0$/, '') + 'k' : n.toLocaleString('en-US'));
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32); }
const d = (t) => `animation-delay:${r2(t)}s`;
const sq = (x, y, s, fill, delay, cls = 'p', rx = s * 0.22) =>
  `<rect class="${cls}" x="${r2(x)}" y="${r2(y)}" width="${r2(s)}" height="${r2(s)}" rx="${r2(rx)}" fill="${fill}" style="${d(delay)}"/>`;
const text = (x, y, s, { size = 16, fill, weight = 400, anchor = 'start', delay = 0, cls = 'f' } = {}) =>
  `<text class="${cls}" x="${r2(x)}" y="${r2(y)}" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}" style="${d(delay)}">${esc(s)}</text>`;

function icon(name) {
  const i = Object.values(simpleIcons).find((x) => x && x.title && x.title.toLowerCase() === name.toLowerCase());
  return i ? { path: i.path, hex: '#' + i.hex } : null;
}
const lum = (hex) => { const n = parseInt(hex.slice(1), 16), c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
// Draws a 24x24 logo, or a simple line icon when simple-icons has none.
function logo(name, x, y, size, th) {
  const s = size / 24, i = icon(name);
  if (i) return `<path transform="translate(${r2(x)} ${r2(y)}) scale(${r2(s)})" d="${i.path}" fill="${contrast(i.hex, th.bg) < 2.2 ? th.text : i.hex}"/>`;
  const line = { linkedin: 'M4 9v11M4 4.5v.5M9 20v-6a3 3 0 0 1 6 0v6M9 11v9M15 20v-6', email: 'M3 6h18v12H3zM3 7l9 6 9-6', instagram: 'M4 4h16v16H4zM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M17 6.5v.5' }[name.toLowerCase()]
    || 'M4 4h16v16H4zM8 9l3 3-3 3M13 15h4'; // terminal box
  return `<path transform="translate(${r2(x)} ${r2(y)}) scale(${r2(s)})" d="${line}" fill="none" stroke="${th.text}" stroke-width="${r2(1.8)}" stroke-linecap="round" stroke-linejoin="round"/>`;
}

// 5x7 pixel font for the header name.
const PIX = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'], B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01111', '10000', '10000', '10000', '10000', '10000', '01111'], D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'], F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01111', '10000', '10000', '10011', '10001', '10001', '01111'], H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['11111', '00100', '00100', '00100', '00100', '00100', '11111'], J: ['00111', '00010', '00010', '00010', '00010', '10010', '01100'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'], L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'], N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'], P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  Q: ['01110', '10001', '10001', '10001', '10101', '10010', '01101'], R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'], T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'], V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '10101', '01010'], X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'], Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000']
};
function pixelWord(word) { // -> { w, h, on: Set("x,y") }
  const on = new Set(); let x = 0;
  for (const ch of word.toUpperCase()) { (PIX[ch] || PIX[' ']).forEach((row, y) => [...row].forEach((b, i) => b === '1' && on.add(`${x + i},${y}`))); x += 6; }
  return { w: Math.max(0, x - 1), h: 7, on };
}

// ---------- card shell ----------
async function card(w, h, body, th, { sample = false, extraCss = '', title = '' } = {}) {
  const content = body + (sample ? text(w - 22, 30, 'Sample data', { size: 12, fill: th.muted, anchor: 'end', cls: '' }) : '');
  const used = (weight) => {
    const re = new RegExp(`<text[^>]*font-weight="${weight}"[^>]*>([^<]*)</text>`, 'g');
    return [...content.matchAll(re)].map((m) => m[1].replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&')).join('');
  };
  let faces = '';
  for (const wgt of [400, 700]) {
    const chars = used(wgt);
    if (!chars) continue;
    const sub = await subsetFont(FONT[wgt], [...new Set(chars)].join(''), { targetFormat: 'woff2' });
    faces += `@font-face{font-family:JB;font-weight:${wgt};src:url(data:font/woff2;base64,${sub.toString('base64')}) format('woff2')}`;
  }
  const css = `${faces}
text{font-family:JB,ui-monospace,SFMono-Regular,Menlo,monospace}
.p{transform-box:fill-box;transform-origin:center;animation:pop ${LOOP}s infinite both}
.f{animation:fade ${LOOP}s infinite both}
.lit{transform-box:fill-box;transform-origin:center;animation:lit ${LOOP}s infinite both}
.drop{animation:drop ${LOOP}s infinite both}
.flip{transform-box:fill-box;transform-origin:center;animation:flip ${LOOP}s infinite both}
@keyframes pop{0%{opacity:0;transform:scale(.2)}4%,82%{opacity:1;transform:scale(1)}88%,100%{opacity:0;transform:scale(.2)}}
@keyframes fade{0%{opacity:0}5%,84%{opacity:1}90%,100%{opacity:0}}
@keyframes lit{0%{opacity:0;transform:scale(.4)}3%{opacity:1;transform:scale(1.25)}6%,80%{opacity:1;transform:scale(1)}86%,100%{opacity:0;transform:scale(1)}}
@keyframes drop{0%{opacity:0;transform:translateY(-36px)}5%,82%{opacity:1;transform:translateY(0)}88%,100%{opacity:0;transform:translateY(0)}}
@keyframes flip{0%{opacity:0;transform:scaleX(0)}4%,82%{opacity:1;transform:scaleX(1)}88%,100%{opacity:0;transform:scaleX(0)}}
${extraCss}
@media (prefers-reduced-motion:reduce){*{animation:none!important;opacity:1!important;transform:none!important;stroke-dashoffset:0!important}}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(title)}"><title>${esc(title)}</title><style>${css}</style><rect x=".5" y=".5" width="${w - 1}" height="${h - 1}" rx="16" fill="${th.bg}" stroke="${th.border}"/>${content}</svg>`;
}
const heading = (s, th, x = 36, y = 52) => text(x, y, s, { size: 15, fill: th.muted, weight: 700 });

// ---------- cards ----------
async function header(th) {
  const W = 1280, H = 420, rand = rng(7);
  let b = '';
  // Left: initials monogram on a 40x40 grid (no photo).
  const mono = pixelWord(cfg.initials), scale = 3, cell = 9.5, gx = 20, gy = 20;
  const ox = Math.floor((40 - mono.w * scale) / 2), oy = Math.floor((40 - mono.h * scale) / 2);
  for (let y = 0; y < 40; y++) for (let x = 0; x < 40; x++) {
    const on = mono.on.has(`${Math.floor((x - ox) / scale)},${Math.floor((y - oy) / scale)}`) && x >= ox && y >= oy;
    const lvl = on ? 2 + Math.min(2, Math.floor(((x - ox) + (y - oy)) / 26)) : 0;
    b += sq(gx + x * cell, gy + y * cell, cell - 1.6, th.sq[lvl], (x + y) * 0.025, 'p', 1.6);
  }
  // Right: random contribution graph, then the name lights up from left to right.
  const name = pixelWord(cfg.headerName.slice(0, 8)), pad = 2, cols = name.w + pad * 2, rows = 7 + pad * 2;
  const nx = 470, ny = 46, c = Math.min(24, Math.floor(770 / cols));
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const lvl = rand() < 0.45 ? 0 : 1 + Math.floor(rand() * 2);
    b += sq(nx + x * c, ny + y * c, c - 4, th.sq[lvl], x * 0.03 + y * 0.02, 'p', 3);
    if (name.on.has(`${x - pad},${y - pad}`)) b += sq(nx + x * c, ny + y * c, c - 4, th.sq[th === THEMES.dark ? 4 : 3], 1.4 + x * 0.06, 'lit', 3);
  }
  const gw = cols * c;
  b += `<defs><linearGradient id="sw" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity="${th === THEMES.dark ? 0.22 : 0.5}"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient><clipPath id="nc"><rect x="${nx}" y="${ny}" width="${gw}" height="${rows * c}"/></clipPath></defs>`;
  b += `<g clip-path="url(#nc)"><rect class="sweep" x="${nx - 160}" y="${ny}" width="160" height="${rows * c}" fill="url(#sw)"/></g>`;
  const ty = ny + rows * c + 52;
  b += text(nx, ty, cfg.role, { size: 24, fill: th.text, weight: 700, delay: 2.2 });
  b += text(nx, ty + 36, cfg.location, { size: 18, fill: th.muted, delay: 2.4 });
  const css = `.sweep{animation:sweep ${LOOP}s infinite both;animation-delay:2.2s}@keyframes sweep{0%{transform:translateX(0)}14%,100%{transform:translateX(${gw + 160}px)}}`;
  return card(W, H, b, th, { extraCss: css, title: `${cfg.fullName}: ${cfg.role}, ${cfg.location}` });
}

async function about(th) {
  const rows = cfg.about, W = 1280, top = 96, gap = 52, H = top + rows.length * gap + 10;
  let b = heading('$ git log --graph --oneline', th);
  const lx = 52, len = (rows.length - 1) * gap;
  b += `<path class="draw" d="M${lx} ${top - 6}v${len}" stroke="${th.sq[3]}" stroke-width="3" stroke-linecap="round" fill="none" stroke-dasharray="${len}" stroke-dashoffset="0"/>`;
  rows.forEach((r, i) => {
    const y = top + i * gap, t = 0.3 + i * 0.45, hash = createHash('sha1').update(r.message).digest('hex').slice(0, 7);
    b += `<circle class="p" cx="${lx}" cy="${y - 6}" r="8" fill="${th.sq[i ? 3 : 4]}" stroke="${th.bg}" stroke-width="3" style="${d(t)}"/>`;
    b += text(80, y, hash, { size: 18, fill: th.sq[3], weight: 700, delay: t + 0.1 });
    let x = 80 + 8 * 10.8 + 10;
    if (i === 0) { b += text(x, y, '(HEAD -> main)', { size: 18, fill: th.sq[th === THEMES.dark ? 4 : 4], weight: 700, delay: t + 0.15 }); x += 15 * 10.8; }
    b += text(x, y, r.message, { size: 18, fill: th.text, delay: t + 0.2 });
    b += text(W - 40, y, r.date, { size: 16, fill: th.muted, anchor: 'end', delay: t + 0.25 });
  });
  const css = `.draw{animation:draw ${LOOP}s infinite both}@keyframes draw{0%{stroke-dashoffset:${len}}${r2((0.3 + rows.length * 0.45) / LOOP * 100)}%,84%{stroke-dashoffset:0}90%,100%{stroke-dashoffset:${len}}}`;
  return card(W, H, b, th, { extraCss: css, title: 'About: ' + rows.map((r) => r.message).join('; ') });
}

async function stack(th) {
  const items = cfg.stack.slice(0, 16), per = 8, t = 140, g = 13, W = 1280, rows = Math.ceil(items.length / per), H = 80 + rows * (t + g) + 20;
  const x0 = (W - (per * t + (per - 1) * g)) / 2;
  let b = heading('Stack', th, x0);
  items.forEach((n, i) => {
    const x = x0 + (i % per) * (t + g), y = 80 + Math.floor(i / per) * (t + g), dl = 0.2 + i * 0.12;
    b += `<g class="flip" style="${d(dl)}"><rect x="${x}" y="${y}" width="${t}" height="${t}" rx="14" fill="${th.sq[0]}" stroke="${th.border}"/>${logo(n, x + t / 2 - 22, y + 30, 44, th)}</g>`;
    b += text(x + t / 2, y + t - 22, n, { size: n.length > 12 ? 12 : 14, fill: th.text, anchor: 'middle', delay: dl + 0.1 });
  });
  return card(W, H, b, th, { title: 'Stack: ' + items.join(', ') });
}

async function stats(th) {
  const W = 630, H = 380, rows = [['Commits', data.commits], ['PRs', data.prs], ['Issues', data.issues], ['Stars', data.stars], ['Repos', data.repos]];
  const max = Math.max(...rows.map((r) => r[1]), 1), bw = 80, gap = 30, x0 = (W - (5 * bw + 4 * gap)) / 2, base = H - 60, bh = 16, bg = 4, top = 10;
  let b = heading('Stats', th);
  rows.forEach(([label, n], i) => {
    const x = x0 + i * (bw + gap), blocks = n ? Math.max(1, Math.round((Math.log10(n + 1) / Math.log10(max + 1)) * top)) : 0;
    for (let k = 0; k < blocks; k++) {
      const lvl = Math.min(4, 1 + Math.floor((k / top) * 4));
      b += `<rect class="drop" x="${x}" y="${base - (k + 1) * (bh + bg)}" width="${bw}" height="${bh}" rx="4" fill="${th.sq[lvl]}" style="${d(i * 0.25 + k * 0.08)}"/>`;
    }
    b += text(x + bw / 2, base - blocks * (bh + bg) - 12, fmt(n), { size: 20, fill: th.text, weight: 700, anchor: 'middle', delay: i * 0.25 + blocks * 0.08 + 0.1 });
    b += text(x + bw / 2, base + 30, label, { size: 15, fill: th.muted, anchor: 'middle', delay: i * 0.25 });
  });
  return card(W, H, b, th, { sample: SAMPLE, title: 'GitHub stats: ' + rows.map((r) => `${r[0]} ${r[1]}`).join(', ') });
}

async function languages(th) {
  const W = 630, H = 380, total = data.languages.reduce((s, l) => s + l.size, 0) || 1;
  let langs = data.languages.slice(0, 5).map((l) => ({ name: l.name, pct: Math.round((l.size / total) * 100) }));
  const rest = 100 - langs.reduce((s, l) => s + l.pct, 0);
  if (rest > 0) langs.push({ name: 'Other', pct: rest });
  if (rest < 0) langs[0].pct += rest;
  const shades = [th.sq[4], th.sq[3], th.sq[2], th.sq[1], th.muted, th.border];
  const cells = langs.flatMap((l, i) => Array(l.pct).fill(i)), s = 24, g = 4, gx = 36, gy = 82;
  let b = heading('Languages', th);
  cells.forEach((li, k) => { b += sq(gx + (k % 10) * (s + g), gy + Math.floor(k / 10) * (s + g), s, shades[li], k * 0.025, 'p', 4); });
  langs.forEach((l, i) => {
    const y = gy + 18 + i * 40;
    b += sq(340, y - 14, 16, shades[i], 0.2 + i * 0.15, 'p', 3);
    b += text(368, y, l.name, { size: 16, fill: th.text, delay: 0.25 + i * 0.15 });
    b += text(W - 36, y, l.pct + '%', { size: 16, fill: th.muted, weight: 700, anchor: 'end', delay: 0.25 + i * 0.15 });
  });
  return card(W, H, b, th, { sample: SAMPLE, title: 'Languages: ' + langs.map((l) => `${l.name} ${l.pct}%`).join(', ') });
}

function streaks(days) {
  let best = { len: 0, start: 0 }, run = 0;
  days.forEach((dd, i) => { run = dd.count > 0 ? run + 1 : 0; if (run > best.len) best = { len: run, start: i - run + 1 }; });
  let end = days.length - 1; if (end >= 0 && days[end].count === 0) end--;
  let cur = 0; for (let i = end; i >= 0 && days[i].count > 0; i--) cur++;
  return { best, cur, curStart: end - cur + 1, end };
}
async function streak(th) {
  const W = 1280, H = 300, days = data.days, c = 16, x0 = 36, y0 = 82, st = streaks(days);
  const firstDow = new Date(days[0].date + 'T00:00:00Z').getUTCDay();
  const pos = (i) => { const k = i + firstDow; return [x0 + Math.floor(k / 7) * c, y0 + (k % 7) * c]; };
  let b = heading('Contributions', th);
  days.forEach((dd, i) => { const [x, y] = pos(i); b += sq(x, y, c - 3, th.sq[dd.level], Math.floor((i + firstDow) / 7) * 0.025, 'p', 2.5); });
  const step = Math.min(0.08, 2.6 / Math.max(1, st.best.len));
  for (let k = 0; k < st.best.len; k++) { const [x, y] = pos(st.best.start + k); b += sq(x, y, c - 3, th === THEMES.dark ? '#FF7AC6' : '#DB2777', 1.6 + k * step, 'lit', 2.5); }
  const fd = (i) => (i >= 0 && days[i] ? new Date(days[i].date + 'T00:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }) : '');
  const sx = 920, rows = [
    ['Total contributions', fmt(data.total), `${fd(0)} - ${fd(days.length - 1)}`],
    ['Current streak', `${st.cur} day${st.cur === 1 ? '' : 's'}`, st.cur ? `${fd(st.curStart)} - ${fd(st.end)}` : 'Start one today'],
    ['Longest streak', `${st.best.len} day${st.best.len === 1 ? '' : 's'}`, st.best.len ? `${fd(st.best.start)} - ${fd(st.best.start + st.best.len - 1)}` : '']
  ];
  rows.forEach(([l, v, dt], i) => {
    const y = 96 + i * 62;
    b += text(sx, y, l, { size: 14, fill: th.muted, delay: 0.4 + i * 0.2 });
    b += text(sx, y + 26, v, { size: 22, fill: i === 2 ? (th === THEMES.dark ? '#FF7AC6' : '#DB2777') : th.text, weight: 700, delay: 0.5 + i * 0.2 });
    b += text(W - 36, y + 26, dt, { size: 13, fill: th.muted, anchor: 'end', delay: 0.5 + i * 0.2 });
  });
  return card(W, H, b, th, { sample: SAMPLE, title: `${data.total} contributions in the last year, longest streak ${st.best.len} days` });
}

async function projectsHead(th) {
  return card(1280, 96, heading('Projects', th, 36, 56) + text(1244, 56, 'click a card to open the repo', { size: 14, fill: th.muted, anchor: 'end', delay: 0.2 }), th, { title: 'Projects' });
}
function wrap(s, max) { const out = ['']; for (const w of s.split(' ')) { const l = out.length - 1; if ((out[l] + ' ' + w).trim().length > max) out.push(w); else out[l] = (out[l] + ' ' + w).trim(); } return out; }
async function project(p, i, th) {
  const W = 630, H = 210;
  let b = '';
  for (let k = 0; k < 4; k++) b += sq(32 + k * 14, 32, 10, th.sq[1 + k], k * 0.08, 'p', 2);
  b += text(32, 84, p.name, { size: 24, fill: th.text, weight: 700, delay: 0.3 });
  wrap(p.description, 52).slice(0, 2).forEach((l, k) => { b += text(32, 116 + k * 24, l, { size: 16, fill: th.muted, delay: 0.45 + k * 0.1 }); });
  b += `<circle class="p" cx="38" cy="176" r="6" fill="${th.sq[3]}" style="${d(0.7)}"/>` + text(52, 181, p.language, { size: 14, fill: th.text, delay: 0.7 });
  let tx = 52 + p.language.length * 8.4 + 22;
  p.tags.slice(0, 3).forEach((t, k) => {
    const w = t.length * 8.4 + 20;
    b += `<rect class="p" x="${r2(tx)}" y="162" width="${r2(w)}" height="26" rx="13" fill="${th.sq[0]}" stroke="${th.border}" style="${d(0.8 + k * 0.1)}"/>` + text(tx + w / 2, 180, t, { size: 14, fill: th.text, anchor: 'middle', delay: 0.85 + k * 0.1 });
    tx += w + 8;
  });
  b += text(W - 32, 84, '->', { size: 20, fill: th.sq[3], weight: 700, anchor: 'end', delay: 0.3 });
  return card(W, H, b, th, { title: `${p.name}: ${p.description}` });
}

const LINKS = [['instagram', 'Instagram'], ['github', 'GitHub'], ['linkedin', 'LinkedIn'], ['email', 'Email']];
async function link(key, label, th, i) {
  const W = 300, H = 90;
  const b = `<g class="flip" style="${d(i * 0.15)}">${logo(key === 'email' ? 'email' : label, 34, 27, 36, th)}</g>` + text(88, 54, label, { size: 20, fill: th.text, weight: 700, delay: i * 0.15 + 0.1 }) + text(W - 30, 54, '->', { size: 18, fill: th.sq[3], weight: 700, anchor: 'end', delay: i * 0.15 + 0.2 });
  return card(W, H, b, th, { title: label });
}

async function footer(th) {
  const W = 1280, H = 200, n = 48, s = 18, g = 4, x0 = 36;
  let b = text(x0, 58, '$ git push origin main', { size: 20, fill: th.text, weight: 700, delay: 0.1 });
  for (let k = 0; k < n; k++) b += sq(x0 + k * (s + g), 86, s, th.sq[1 + Math.floor((k / n) * 4)], 0.6 + k * 0.045, 'p', 3);
  b += text(x0 + n * (s + g) + 14, 101, '100%', { size: 16, fill: th.muted, weight: 700, delay: 0.6 + n * 0.045 });
  b += text(x0, 156, 'Everything up-to-date', { size: 20, fill: th.sq[3], weight: 700, delay: 0.9 + n * 0.045 });
  return card(W, H, b, th, { title: 'git push origin main: Everything up-to-date' });
}

// ---------- sample data ----------
function sampleData() {
  const r = rng(42), days = [], end = new Date(); end.setUTCHours(0, 0, 0, 0);
  for (let i = 364; i >= 0; i--) {
    const dt = new Date(end - i * 864e5), busy = r();
    const count = busy < 0.35 ? 0 : Math.floor(busy * 9);
    days.push({ date: dt.toISOString().slice(0, 10), count, level: count === 0 ? 0 : Math.min(4, 1 + Math.floor(count / 2.5)) });
  }
  return { commits: 642, prs: 58, issues: 23, stars: 12, repos: 6, followers: 10, total: days.reduce((s, x) => s + x.count, 0), days,
    languages: [{ name: 'TypeScript', size: 52 }, { name: 'JavaScript', size: 24 }, { name: 'Python', size: 12 }, { name: 'CSS', size: 7 }, { name: 'HTML', size: 5 }] };
}

// ---------- write everything ----------
const cardsDir = new URL('cards/', dir);
rmSync(cardsDir, { recursive: true, force: true });
mkdirSync(cardsDir, { recursive: true });
const links = LINKS.filter(([k]) => cfg.links[k]);
const jobs = [['header', header], ['about', about], ['stack', stack], ['stats', stats], ['languages', languages], ['streak', streak], ['projects', projectsHead], ['footer', footer],
  ...cfg.projects.slice(0, 4).map((p, i) => [`project-${i + 1}`, (th) => project(p, i, th)]),
  ...links.map(([k, l], i) => [`link-${k}`, (th) => link(k, l, th, i)])];
const alts = {};
for (const [name, fn] of jobs) for (const mode of ['light', 'dark']) {
  const svg = await fn(THEMES[mode]);
  alts[name] = svg.match(/<title>([^<]*)<\/title>/)[1];
  writeFileSync(new URL(`${name}-${mode}.svg`, cardsDir), svg);
}

const pic = (name, width) => `<picture><source media="(prefers-color-scheme: dark)" srcset="profile/cards/${name}-dark.svg"><source media="(prefers-color-scheme: light)" srcset="profile/cards/${name}-light.svg"><img src="profile/cards/${name}-light.svg" width="${width}" alt="${alts[name]}"></picture>`;
const linkHref = (k) => (k === 'email' ? 'mailto:' + cfg.links.email : k === 'instagram' && !/^https?:/.test(cfg.links.instagram) ? 'https://instagram.com/' + cfg.links.instagram.replace(/^@/, '') : cfg.links[k]);
const readme = `<!-- Generated by profile/render.mjs. Edit profile/config.json, not this file. -->
<p align="center">${pic('header', '100%')}</p>
<p align="center">${pic('about', '100%')}</p>
<p align="center">${pic('stack', '100%')}</p>
<p align="center">${pic('stats', '49%')} ${pic('languages', '49%')}</p>
<p align="center">${pic('streak', '100%')}</p>
<p align="center">${pic('projects', '100%')}</p>
<p align="center">${cfg.projects.slice(0, 4).map((p, i) => `<a href="${p.link}">${pic(`project-${i + 1}`, '49%')}</a>`).join(' ')}</p>
<p align="center">${links.map(([k]) => `<a href="${linkHref(k)}">${pic(`link-${k}`, '23%')}</a>`).join(' ')}</p>
<p align="center">${pic('footer', '100%')}</p>
`;
writeFileSync(new URL('README.md', root), readme);

// Local preview at GitHub's README width, light and dark side by side.
const body = (mode) => readme.replace(/<picture>.*?<img src="profile\/cards\/([\w-]+)-light\.svg"([^>]*)><\/picture>/g, (_, n, rest) => `<img src="profile/cards/${n}-${mode}.svg"${rest}>`);
writeFileSync(new URL('preview.html', root), `<!doctype html><meta charset="utf-8"><title>Profile preview</title>
<style>body{margin:0;display:flex;flex-wrap:wrap;gap:24px;padding:24px;background:#888;font-family:system-ui}section{width:830px;padding:24px;border-radius:8px;box-sizing:border-box}section p{margin:0 0 8px}img{vertical-align:top}.light{background:#fff}.dark{background:#0d1117}h2{margin:0 0 12px;font-size:14px;color:#888}</style>
<section class="light"><h2>Light</h2>${body('light')}</section><section class="dark"><h2>Dark</h2>${body('dark')}</section>`);
console.log(`Rendered ${jobs.length * 2} cards${SAMPLE ? ' with sample data' : ''}.`);
