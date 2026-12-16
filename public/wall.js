/* TV ops wall. One 1280x720 stage, scaled to the screen.
   ?s=threat | network | site, or a list (the default is all three).
   &every=60 is how many seconds each one stays up.
   "base" canvas = maps and heatmaps, redrawn when data changes.
   "fx" canvas = moving parts at up to 24 fps, kept cheap for slow TV boxes.
   Attack text is written by attackers: it only ever goes in as textContent. */
(() => {
const Q = new URLSearchParams(location.search), ALL = ['threat', 'network', 'site'];
let list = (Q.get('s') || '').split(',').filter(x => ALL.includes(x)); if (!list.length) list = ALL;
const every = Math.max(10, +Q.get('every') || 60), pick = () => list[Math.floor(Date.now() / 1000 / every) % list.length], scene = pick();
setInterval(() => { if (pick() !== scene) location.reload(); }, 1000);
const { at: AT, world: LAND } = window.WORLD;
const $ = (t, c, p, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; if (p) p.append(e); return e; };
const stage = document.getElementById('stage'), ui = document.getElementById('ui');
const K = Math.min(2, Math.max(1, innerWidth / 1280 * (devicePixelRatio || 1)));
const [B, F] = ['base', 'fx'].map(id => { const c = document.getElementById(id); c.width = 1280 * K; c.height = 720 * K; const x = c.getContext('2d'); x.scale(K, K); return x; });
// Pixel shift against burn-in: the whole picture drifts up to 12px sideways and 6px up and down,
// about 1px a minute. It follows the clock, so a reload or recast doesn't restart it. The margins
// in the layout are 16px and 6px: keep them, or the edges get cut off.
const wave = mins => { const p = Math.floor(Date.now() / 60000) % mins / mins; return 4 * Math.abs(p - .5) - 1; };
const fit = () => { const s = Math.min(innerWidth / 1280, innerHeight / 720); stage.style.transform = `translate(${Math.round(12 * s * wave(47))}px,${Math.round(6 * s * wave(29))}px) scale(${s}) translate(-50%,-50%)`; }; fit(); addEventListener('resize', fit); setInterval(fit, 5000);
const HOT = ['#0d1d2b', '#3a2320', '#6b3322', '#a34a26', '#e0652f', '#ff9a52', '#ffd9ae'], COOL = ['#0d1d2b', '#0d3346', '#0f5069', '#12728f', '#19a9cc', '#63cfe6', '#c9f2fb'];
const ramp = (R, f) => R[f <= 0 ? 0 : Math.min(6, 1 + Math.floor(f * 5.999))];
const num = (n, d = 0) => n == null ? '–' : typeof n === 'string' ? n : n.toLocaleString('en-GB', { minimumFractionDigits: d, maximumFractionDigits: d });
const val = i => num(i.v, i.decimals) + (i.v == null ? '' : i.unit || '');
const name = c => (AT[c] || [c])[0], sum = L => L.reduce((s, r) => s + r[1], 0);
let D = null, last = 0, tz; // D = the scene's data from /api/<scene>
const hh = ms => new Date(ms).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: tz });

/* ---------- maps ---------- */
function globe(x0, y0, w) { // Natural Earth projection, 78 degrees north at y0
  const raw = (lon, lat) => { const l = lon * Math.PI / 180, p = lat * Math.PI / 180, p2 = p * p, p4 = p2 * p2; return [l * (0.8707 - 0.131979 * p2 + p4 * (-0.013791 + p4 * (0.003971 * p2 - 0.001529 * p4))), p * (1.007226 + p2 * (0.015085 + p4 * (-0.044475 + 0.028874 * p2 - 0.005916 * p4)))]; };
  const s = w / 5.4707, top = raw(0, 78)[1]; return (lon, lat) => { const [x, y] = raw(lon, lat); return [x0 + w / 2 + x * s, y0 + (top - y) * s]; };
}
function region([a, b, c, d], x, y, w, h) { // fits a lon/lat frame into a rectangle
  const k = Math.cos((b + d) / 2 * Math.PI / 180), s = Math.min(w / ((c - a) * k), h / (d - b)), ox = x + (w - (c - a) * k * s) / 2, oy = y + (h - (d - b) * s) / 2;
  return (lon, lat) => [ox + (lon - a) * k * s, oy + (d - lat) * s];
}
function trace(c, P, a, close) { for (let i = 0; i < a.length; i += 2) { const q = P(a[i], a[i + 1]); i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]); } if (close) c.closePath(); }
function strokeAll(P, L, col, w) { B.beginPath(); for (const a of L || []) trace(B, P, a); B.strokeStyle = col; B.lineWidth = w; B.stroke(); }
function worldMap(P, heat, R) {
  B.clearRect(0, 0, 1280, 720); B.lineJoin = 'round'; B.save(); B.beginPath(); B.rect(0, 72, 1280, 648); B.clip();
  B.strokeStyle = 'rgba(40,96,128,.22)'; B.lineWidth = 1; B.beginPath();
  for (let lo = -180; lo <= 180; lo += 30) for (let la = -50; la <= 78; la += 4) { const q = P(lo, la); la === -50 ? B.moveTo(...q) : B.lineTo(...q); }
  for (let la = -30; la <= 60; la += 30) for (let lo = -180; lo <= 180; lo += 6) { const q = P(lo, la); lo === -180 ? B.moveTo(...q) : B.lineTo(...q); }
  B.stroke(); const mx = Math.max(1, ...Object.values(heat));
  for (const [c, ps] of Object.entries(LAND)) {
    const n = heat[c] || 0, f = n ? Math.max(.02, Math.log(1 + n) / Math.log(1 + mx)) : 0; B.beginPath(); for (const p of ps) trace(B, P, p, true);
    B.fillStyle = n ? ramp(R, f * f) : '#0b1c2a'; B.fill(); B.strokeStyle = n ? 'rgba(255,225,200,.5)' : 'rgba(56,128,164,.55)'; B.lineWidth = .8; B.stroke();
  }
  B.restore();
}
const glow = (col, r) => { const c = document.createElement('canvas'); c.width = c.height = r * 2; const x = c.getContext('2d'), g = x.createRadialGradient(r, r, 0, r, r, r); g.addColorStop(0, '#fff'); g.addColorStop(.2, col); g.addColorStop(1, 'transparent'); x.fillStyle = g; x.fillRect(0, 0, r * 2, r * 2); return c; };
const THEM = '240,116,58', US = '99,207,230', BAD = '255,77,94', gThem = glow(`rgba(${THEM},.85)`, 14), gUs = glow('rgba(25,169,204,.85)', 14), gBig = glow('rgba(25,169,204,.5)', 34);
const spot = (g, p) => F.drawImage(g, p[0] - g.width / 2, p[1] - g.width / 2);
const curve = (a, b, lift) => { const d = Math.hypot(a[0] - b[0], a[1] - b[1]); return [a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - d * lift], b]; };
const along = ([a, c, b], t) => { const u = 1 - t; return [u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]]; };
function comet(q, t, rgb, spr) { for (let i = 0; i < 9; i++) { const t1 = t - i * .035; if (t1 <= 0) break; F.strokeStyle = `rgba(${rgb},${.85 * (1 - i / 9)})`; F.lineWidth = 2.2; F.beginPath(); F.moveTo(...along(q, Math.min(1, t1))); F.lineTo(...along(q, Math.max(0, Math.min(1, t1 - .035)))); F.stroke(); } if (t < 1) spot(spr, along(q, t)); }
function ping(p, t, rgb, r) { F.strokeStyle = `rgba(${rgb},${1 - t})`; F.lineWidth = 2; F.beginPath(); F.arc(p[0], p[1], 3 + t * r, 0, 7); F.stroke(); }
function tag(c, x, y, s, col, size = 17, align = 'left') { c.font = `700 ${size}px Raj`; c.textAlign = align; c.lineWidth = 4; c.strokeStyle = 'rgba(3,8,14,.9)'; c.strokeText(s, x, y); c.fillStyle = col; c.fillText(s, x, y); }
const words = (x, y, s, col, size, al = 'left') => { B.font = `600 ${size}px Raj`; B.textAlign = al; B.fillStyle = col; B.fillText(s, x, y); };

/* ---------- panels ---------- */
const box = (x, y, w, h, clear) => { const p = $('div', 'p', ui); Object.assign(p.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' }); if (clear) p.style.background = 'none'; const t = $('h2', '', p); t.hidden = true; const b = $('div', '', p); b.head = (s, note) => { t.hidden = !s; t.textContent = s ? s + ' ' : ''; if (s && note) $('span', '', t, note); }; return b; };
const none = el => { el.replaceChildren(); $('div', 'none', el, 'Not set up, or no data'); };
const rows = (el, L, cls = '', mx, unit = '') => { if (!L || !L.length) return none(el); el.replaceChildren(); mx = mx || Math.max(1, ...L.map(r => r[1])); for (const [n, v, c] of L) { const r = $('div', 'r', el); $('div', '', r, n); $('em', '', r, num(v) + unit); $('i', '', $('div', 'b ' + (c || cls), r)).style.width = Math.max(1, Math.min(100, 100 * v / mx)) + '%'; } };
const status = (el, L) => { if (!L || !L.length) return none(el); el.replaceChildren(); for (const i of L) { const r = $('div', 's ' + ['', 'w', 'x'][i.lv], el); $('s', '', r, ['✓', '!', '✕'][i.lv]); $('span', '', r, i.label); $('b', '', r, val(i)); } };
const nums = (el, L) => { if (!L || !L.length) return none(el); el.replaceChildren(); el.classList.add('n'); for (const i of L) { const d = $('div', ['', 'w', 'x'][i.lv || 0], el); $('b', '', d, val(i)); d.append(i.label); } };
const bars = (el, b, title) => { el.classList.add('c'); el.head((b && b.title) || title, b && b.note); rows(el, b && b.rows.map(r => [r[0], r[1], ['u', 'w', 'x'][r[2]]]), 'u', b && b.max, (b && b.unit) || ''); };
function heatmap(x, y, w, labW, rh, names, grid, R, cols, right) {
  const cw = (w - labW - (right ? 58 : 0)) / cols.length;
  names.forEach((l, i) => { words(x, y + i * rh + rh * .74, l, '#dbe8f1', 17); grid[i].forEach((f, j) => { B.fillStyle = f == null ? '#09131d' : ramp(R, f); B.fillRect(x + labW + j * cw, y + i * rh, cw - 2, rh - 2); }); if (right) words(x + w, y + i * rh + rh * .74, right[i], '#dbe8f1', 17, 'right'); });
  cols.forEach((c, j) => { if (c) words(x + labW + j * cw, y + names.length * rh + 15, c, '#93abbd', 15); });
}
const shade = (x, y, w, h) => { B.fillStyle = 'rgba(4,12,21,.86)'; B.fillRect(x, y, w, h); };

/* ---------- header ---------- */
const title = $('h1', '', ui, { threat: 'Global threat map', network: 'Network operations', site: 'Website live' }[scene]);
const sub = $('div', '', ui); sub.id = 'sub'; const badge = $('div', '', ui, 'SAMPLE DATA'); badge.id = 'badge'; badge.hidden = true;
const clk = $('div', '', ui); clk.id = 'clk'; const clkT = $('span', '', clk), clkS = $('small', '', clk); $('i', '', clkS); const clkN = $('span', '', clkS);
const say = parts => { sub.replaceChildren(); parts.forEach((p, i) => { if (i) sub.append('   ·   '); for (const [j, s] of p.entries()) $(j % 2 ? 'b' : 'span', '', sub, s); }); };
setInterval(() => { clkT.textContent = new Date().toLocaleTimeString('en-GB', { timeZone: tz }); const old = last && Date.now() - last > 200000; clk.className = old ? 'old' : '';
  clkN.textContent = !last ? 'CONNECTING' : old ? 'NO NEW DATA SINCE ' + hh(last) : new Date().toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: tz }); }, 500);
const homeAt = () => D.home || { name: 'HOME', lon: -.12, lat: 51.5 };

const scenes = {};
/* ---------- threat ---------- */
scenes.threat = () => {
  const P = globe(132, 78, 1016), hp = box(16, 506, 772, 206, true), left = box(16, 78, 226, 418), right = box(1038, 78, 226, 418), log = box(804, 506, 460, 206); log.className = 'log';
  let W = [], tot = 1, H = null, evs = [], ei = 0, arcs = [], hits = [], call = null;
  return { draw() {
    const h = homeAt(); H = P(h.lon, h.lat); const c = (D.countries && D.countries.rows) || []; W = c.filter(r => AT[r[0]]); tot = W.reduce((s, r) => s + Math.sqrt(r[1]), 0);
    worldMap(P, Object.fromEntries(c), HOT); shade(16, 506, 772, 206);
    left.replaceChildren(); $('div', 'big', left, num(sum(c))); $('div', '', left, D.total || 'attacks in 24 hours').style.cssText = 'font:600 17px/18px Raj;color:#93abbd;margin-bottom:8px'; $('h2', '', left, 'From where'); rows($('div', '', left), c.slice(0, 8).map(r => [name(r[0]), r[1]]));
    right.replaceChildren(); $('h2', '', right, (D.targets && D.targets.title) || 'What they go for'); rows($('div', '', right), D.targets && D.targets.rows.slice(0, 5)); $('h2', '', right, (D.words && D.words.title) || 'Passwords tried').style.marginTop = '13px'; rows($('div', '', right), D.words && D.words.rows.slice(0, 5));
    say([['', num(c.length), ' countries'], ...(D.headline || []).map(i => ['', val(i), ' ' + i.label])]);
    hp.head((D.hours && D.hours.title) || 'When they attack', 'each square is one hour, brighter is more'); const hr = D.hours;
    if (hr && hr.rows.length) { const m = Object.fromEntries(hr.rows), top = c.map(r => r[0]).filter(k => m[k]).slice(0, 7), mx = Math.max(1, ...top.flatMap(k => m[k])); heatmap(28, 538, 748, 112, 22, top.map(name), top.map(k => m[k].map(n => n ? Math.max(.01, Math.sqrt(n / mx)) : 0)), HOT, hr.times.map((x, i) => i % 3 ? '' : hh(x))); } else none(hp);
    tag(B, H[0] - 14, H[1] - 14, h.name || 'HOME', '#fff', 17, 'right');
    log.head('Latest attempts'); const seen = new Set(); evs = (D.log || []).sort((a, b) => b.t - a.t).filter(e => !seen.has(e.c + e.text) && seen.add(e.c + e.text)).reverse();
    if (!evs.length) none(log); else if (!log.querySelector('u')) { log.replaceChildren(); ei = Math.max(0, evs.length - 24); for (let i = 0; i < 8; i++) this.beat(true); } else ei = Math.max(0, evs.length - 16);
  }, tick(now, dt) {
    if (!H) return; const hc = D.home && D.home.country;
    if (W.length && Math.random() < dt * 9) { let r = Math.random() * tot, k = W[0]; for (const w of W) { r -= Math.sqrt(w[1]); if (r <= 0) { k = w; break; } } const g = AT[k[0]], j = () => (Math.random() - .5) * 3; if (k[0] !== hc) arcs.push({ q: curve(P(g[1] + j(), g[2] + j()), H, .28), t: 0, v: .55 + Math.random() * .3 }); }
    spot(gBig, H); ping(H, now / 1800 % 1, US, 26);
    arcs = arcs.filter(a => { a.t += dt * a.v; if (a.t > 1 && !a.p) { a.p = 1; hits.push(0); } if (a.t > 1.3) return false; comet(a.q, a.t, THEM, gThem); return true; });
    hits = hits.map(t => t + dt * 2.2).filter(t => t < 1); hits.forEach(t => ping(H, t, THEM, 12));
    if (call) { const t = (now - call.at) / 2400, r = call.p[0] > 900; if (t < 1) { ping(call.p, t * 2 % 1, '255,217,174', 18); tag(F, call.p[0] + (r ? -12 : 12), call.p[1] - 10, call.n, '#ffd9ae', 19, r ? 'right' : 'left'); } }
  }, beat(quiet) {
    if (!evs.length) return; if (ei >= evs.length) ei = Math.max(0, evs.length - 24); const e = evs[ei++], r = $('div'); r.append(hh(e.t) + ' '); $('u', '', r, name(e.c)); r.append(' ' + e.text); log.prepend(r); while (log.children.length > 8) log.lastChild.remove();
    const g = AT[e.c]; if (g && !quiet && H && e.c !== (D.home && D.home.country)) { const p = P(g[1], g[2]); call = { p, n: name(e.c), at: performance.now() }; arcs.push({ q: curve(p, H, .28), t: 0, v: .6 }); }
  } };
};

/* ---------- network ---------- */
scenes.network = () => {
  const hp = box(490, 498, 424, 214, true), st = box(930, 78, 334, 204), nu = box(930, 290, 334, 136), sp = box(930, 434, 334, 178), zo = box(930, 620, 334, 92), strip = box(490, 424, 424, 66);
  let geo = null, links = [], dots = [];
  const clip = (x, y, w, h, fn) => { B.save(); B.beginPath(); B.rect(x, y, w, h); B.clip(); fn(); B.restore(); };
  const land = (P, g, fine) => { B.beginPath(); for (const a of geo.near) trace(B, P, a, true); B.fillStyle = '#08151f'; B.fill(); B.strokeStyle = 'rgba(56,128,164,.35)'; B.lineWidth = 1; B.stroke(); strokeAll(P, g.inner, fine ? 'rgba(25,169,204,.5)' : 'rgba(25,169,204,.3)', fine ? 1 : .8); strokeAll(P, g.coast, 'rgba(25,169,204,.24)', 5); strokeAll(P, g.coast, '#63cfe6', 1.3); };
  return { async prepare() { if (!geo) { const r = await fetch(`geo/countries/${encodeURIComponent((D.country || 'GB').toUpperCase())}.json`); if (!r.ok) throw new Error('no map for country ' + D.country); geo = await r.json(); } }, draw() {
    const h = homeAt(), z = D.zoom || {}, km = z.km || Math.max(60, Math.min(220, (geo.frame[3] - geo.frame[1]) * 6)), fr = geo.frame, cx = z.lon != null ? z.lon : h.lon, cy = z.lat != null ? z.lat : h.lat, k = Math.cos(cy * Math.PI / 180);
    // Britain ships with a detailed London; anywhere else the zoom is cut from the country map.
    const lon = geo.zoom && z.lon == null && z.km == null && h.lon > geo.zoom.frame[0] && h.lon < geo.zoom.frame[2] && h.lat > geo.zoom.frame[1] && h.lat < geo.zoom.frame[3], zw = km / 111.3 / k / 2, zh = km * .77 / 111.3 / 2, zf = lon ? geo.zoom.frame : [cx - zw, cy - zh, cx + zw, cy + zh];
    const P = region(fr, 20, 80, 456, 628), L = region(zf, 496, 84, 412, 326), inFrame = (f, s) => s.lon >= f[0] && s.lon <= f[2] && s.lat >= f[1] && s.lat <= f[3];
    B.clearRect(0, 0, 1280, 720); B.lineJoin = 'round'; B.strokeStyle = 'rgba(40,96,128,.2)'; B.lineWidth = 1; B.beginPath(); for (let x = 20; x < 480; x += 46) { B.moveTo(x, 78); B.lineTo(x, 712); } for (let y = 78; y < 713; y += 46) { B.moveTo(20, y); B.lineTo(480, y); } B.stroke();
    clip(16, 74, 466, 640, () => land(P, geo));
    const a = P(zf[0], zf[3]), b = P(zf[2], zf[1]); B.strokeStyle = '#fff'; B.lineWidth = 1.5; B.strokeRect(a[0] - 2, a[1] - 2, b[0] - a[0] + 4, b[1] - a[1] + 4); B.strokeStyle = 'rgba(255,255,255,.35)'; B.beginPath(); B.moveTo(b[0] + 2, a[1] - 2); B.lineTo(490, 78); B.moveTo(b[0] + 2, b[1] + 2); B.lineTo(490, 416); B.stroke();
    B.fillStyle = 'rgba(4,14,24,.96)'; B.fillRect(490, 78, 424, 338);
    clip(490, 78, 424, 338, () => { if (!lon) { B.strokeStyle = 'rgba(40,96,128,.3)'; B.lineWidth = 1; B.beginPath(); for (let x = 490; x < 914; x += 42) { B.moveTo(x, 78); B.lineTo(x, 416); } for (let y = 78; y < 416; y += 42) { B.moveTo(490, y); B.lineTo(914, y); } B.stroke(); } land(L, lon ? geo.zoom : geo, true); });
    B.strokeStyle = 'rgba(255,255,255,.45)'; B.lineWidth = 1.5; B.strokeRect(490, 78, 424, 338); if (z.name || lon) tag(B, 902, 102, z.name || 'LONDON', '#7fd3e8', 19, 'right');
    links = []; dots = []; const hb = P(h.lon, h.lat), hi = L(h.lon, h.lat);
    const say2 = s => s.up == null ? [s.note || '', '#93cfe0'] : s.up >= 1 ? [s.ms != null ? `Link up, ${num(s.ms, s.ms < 10 ? 1 : 0)} ms` : 'Link up', '#57d79a'] : ['LINK DOWN', '#ff6d7b'];
    const put = (p, s, x0, x1) => { const from = x0 > 400 ? hi : hb, r = s !== h && p[0] < from[0] ? p[0] - x0 > 150 : p[0] > x0 + (x1 - x0) * .68, al = r ? 'right' : 'left', dx = r ? -16 : 16, [t, col] = say2(s); tag(B, p[0] + dx, p[1] - 2, s.name || '', '#fff', 20, al); if (t) tag(B, p[0] + dx, p[1] + 16, t, col, 17, al); };
    if (!h.name) h.name = 'HOME'; put(hi, h, 490, 914); dots.push([hb, true, 20], [hi, true, 30]);
    let off = 0;
    for (const s of D.sites || []) { const ok = s.up == null || s.up >= 1;
      if (inFrame(zf, s)) { const p = L(s.lon, s.lat); links.push([curve(hi, p, .2), ok]); dots.push([p, ok, 18]); put(p, s, 490, 914); }
      else if (inFrame(fr, s)) { const p = P(s.lon, s.lat); links.push([curve(hb, p, .12), ok]); dots.push([p, ok, 14]); put(p, s, 16, 482); }
      else { // off this map: the line leaves the frame in roughly the right direction
        const ang = Math.atan2(-(s.lat - h.lat), (s.lon - h.lon) * k), ex = Math.max(30, Math.min(468, hb[0] + Math.cos(ang) * 900)), ey = Math.max(130 + off, Math.min(684, hb[1] + Math.sin(ang) * 900)); off += 70; links.push([curve(hb, [ex, ey], .12), ok]); put([ex > 240 ? ex - 46 : ex + 46, ey < 400 ? ey + 30 : ey + 2], s, 16, 482); } }
    st.head(); status(st, D.status); nu.head('On the network'); nums(nu, D.numbers); bars(sp, D.bars, 'Space used'); nums(strip, D.strip);
    zo.head((D.zones && D.zones.title) || 'Devices by zone'); nums(zo, D.zones && D.zones.rows.slice(0, 6).map(r => ({ label: r[0], v: r[1] }))); zo.style.cssText = 'grid-template-columns:repeat(6,auto);justify-content:space-between';
    const H = D.heatmap; hp.head((H && H.title) || 'How hard the servers worked', (H && H.note) || '24 hours'); hp.replaceChildren();
    if (H && H.rows.length) { const last = r => r[1].filter(x => x != null).at(-1) || 0, R = [...H.rows].sort((a, b) => last(b) - last(a)).slice(0, 6), mx = H.max || Math.max(1, ...R.flatMap(r => r[1].map(x => x || 0))); heatmap(502, 530, 400, 92, 25, R.map(r => r[0].slice(0, 12)), R.map(r => r[1].map(v => v == null ? null : Math.max(.01, v / mx))), COOL, H.times.map((t, i) => i % 12 ? '' : hh(t)), R.map(r => num(last(r)) + (H.unit || ''))); } else none(hp);
    const down = [...(D.failing || []), ...(D.sites || []).filter(s => s.up != null && s.up < 1).map(s => s.name)], red = (D.status || []).filter(i => i.lv === 2).length;
    say(down.length ? [['Not answering: ', down.slice(0, 3).join(', ') + (down.length > 3 ? ' and more' : '')]] : red ? [['', String(red), red > 1 ? ' things need fixing' : ' thing needs fixing']] : [['', 'Everything is answering']]);
  }, tick(now) {
    for (const [q, ok] of links) { F.strokeStyle = ok ? `rgba(${US},.55)` : `rgba(${BAD},.8)`; F.lineWidth = 2; F.beginPath(); F.moveTo(...q[0]); F.quadraticCurveTo(...q[1], ...q[2]); F.stroke(); const n = Math.hypot(q[0][0] - q[2][0], q[0][1] - q[2][1]) > 150 ? 3 : 1; if (ok) for (let i = 0; i < n; i++) comet(q, (now / (n * 1400) + i / n) % 1, US, gUs); }
    dots.forEach(([p, ok, r], i) => { spot(r > 18 ? gBig : gUs, p); ping(p, (now / 1800 + i * .3) % 1, ok ? US : BAD, r); });
  } };
};

/* ---------- site ---------- */
scenes.site = () => {
  const P = globe(210, 78, 860), hp = box(16, 448, 520, 264, true), vi = box(16, 78, 226, 362), bl = box(1038, 78, 226, 362), st = box(552, 448, 356, 264), nu = box(924, 448, 340, 96), pg = box(924, 552, 340, 160);
  let V = [], A = [], H = null, arcs = [];
  return { draw() {
    const h = homeAt(); H = P(h.lon, h.lat); V = (D.visitors && D.visitors.rows) || []; A = (D.blocked && D.blocked.rows) || [];
    worldMap(P, Object.fromEntries(V), COOL); shade(16, 448, 520, 264); tag(B, H[0] - 14, H[1] - 14, h.name || 'HOME', '#fff', 17, 'right');
    vi.head((D.visitors && D.visitors.title) || 'Visitors', D.visitors && D.visitors.note); rows(vi, V.slice(0, 10).map(r => [name(r[0]), r[1]]), 'u'); bl.head((D.blocked && D.blocked.title) || 'Attacks blocked', D.blocked && D.blocked.note); rows(bl, A.slice(0, 10).map(r => [name(r[0]), r[1]]));
    const w = D.week; hp.head((w && w.title) || 'When people visit', (w && w.note) || '7 days'); hp.replaceChildren();
    if (w && w.rows.length) { // hourly counts folded into days
      const day = t => new Date(t).toLocaleDateString('en-GB', { weekday: 'short', timeZone: tz }), days = [], g = {}; let mx = 1;
      w.times.forEach((t, i) => { const key = new Date(t).toLocaleDateString('en-CA', { timeZone: tz }), hr = +hh(t).slice(0, 2), v = w.rows.reduce((s, r) => s + (r[1][i] || 0), 0); if (!g[key]) { g[key] = Array(24).fill(null); days.push([key, day(t)]); } g[key][hr] = v; mx = Math.max(mx, v); });
      const L = days.slice(-7); heatmap(28, 482, 496, 58, 29, L.map((d, i) => i === L.length - 1 ? 'Today' : d[1]), L.map(d => g[d[0]].map(v => v == null ? null : v / mx)), COOL, [...Array(24)].map((_, i) => i % 4 ? '' : String(i).padStart(2, '0') + ':00'));
    } else none(hp);
    status(st, D.status); st.style.paddingTop = '22px'; for (const c of st.children) c.style.lineHeight = '34px'; nu.head('Last 24 hours'); nums(nu, D.numbers); bars(pg, D.bars && { ...D.bars, rows: D.bars.rows.slice(0, 4) }, 'Busiest pages');
    const red = (D.status || []).filter(i => i.lv === 2).length; say([['', num(sum(V)), ' visits from '].concat(num(V.length), ' countries'), ['', num(sum(A)), ' attacks blocked'], red ? ['', String(red), red > 1 ? ' things to fix' : ' thing to fix'] : ['', 'all healthy']]);
  }, tick(now, dt) {
    if (!H) return; const go = (L, bad) => { if (!L.length) return; const k = L[Math.floor(Math.random() ** 1.6 * L.length)], g = AT[k[0]]; if (g && k[0] !== (D.home && D.home.country)) arcs.push({ q: curve(P(g[1], g[2]), H, bad ? .3 : .18), t: 0, bad }); };
    if (Math.random() < dt * 2.2) go(V); if (Math.random() < dt * 2.2) go(A, true);
    spot(gBig, H); ping(H, now / 1800 % 1, US, 24); arcs = arcs.filter(a => { a.t += dt * .55; if (a.t > (a.bad ? .93 : 1.3)) return false; comet(a.q, a.t, a.bad ? THEM : US, a.bad ? gThem : gUs); return true; });
  } };
};

/* ---------- run ---------- */
const sc = scenes[scene]();
async function load() {
  try { const r = await fetch('api/' + scene); if (!r.ok) throw new Error('server answered ' + r.status); D = await r.json(); last = Date.now(); tz = D.timezone; if (D.title) title.textContent = D.title; badge.hidden = !D.sample && !D.configError; badge.textContent = D.configError ? 'CONFIG ERROR, SEE /check' : 'SAMPLE DATA'; if (sc.prepare) await sc.prepare(); sc.draw(); }
  catch (e) { console.error(e); if (!last) say([[String(e.message || e)]]); }
}
Promise.all(['700 20px Raj', '600 17px Raj', '16px Mono'].map(f => document.fonts.load(f))).then(load, load); setInterval(load, 60000);
if (sc.beat) setInterval(() => D && sc.beat(), 1600);
let prev = 0; requestAnimationFrame(function loop(now) { requestAnimationFrame(loop); if (now - prev < 40) return; const dt = Math.min(.1, (now - prev) / 1000); prev = now; F.clearRect(0, 0, 1280, 720); if (D) sc.tick(now, dt); });
})();
