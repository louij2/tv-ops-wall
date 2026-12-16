// Rebuilds public/geo from open data. You only need this to change the maps.
//
//   node tools/build-geo.js <folder> [topojson-client.js topo_lad.json]
//
// <folder> holds these files from github.com/nvkelso/natural-earth-vector/tree/master/geojson
//   ne_110m_admin_0_countries, ne_10m_admin_0_countries, ne_10m_admin_1_states_provinces_lines (.geojson)
// The optional pair adds detailed British district borders (martinjc/UK-GeoJSON).
const fs = require('fs'), path = require('path');
const [, , DIR, TOPO, LAD] = process.argv, OUT = path.join(__dirname, '../public/geo');
const load = f => JSON.parse(fs.readFileSync(path.join(DIR, f + '.geojson'))).features;
const r = (n, d) => Math.round(n * 10 ** d) / 10 ** d;
function dp(p, e) { // Douglas-Peucker line simplification
  if (p.length < 3) return p;
  const keep = new Uint8Array(p.length); keep[0] = keep[p.length - 1] = 1; const st = [[0, p.length - 1]];
  while (st.length) {
    const [a, b] = st.pop(); let m = 0, k = 0; const [x1, y1] = p[a], [x2, y2] = p[b], L = Math.hypot(x2 - x1, y2 - y1);
    for (let i = a + 1; i < b; i++) { const d = L ? Math.abs((x2 - x1) * (y1 - p[i][1]) - (x1 - p[i][0]) * (y2 - y1)) / L : Math.hypot(p[i][0] - x1, p[i][1] - y1); if (d > m) { m = d; k = i; } }
    if (m > e) { keep[k] = 1; st.push([a, k], [k, b]); }
  }
  return p.filter((_, i) => keep[i]);
}
const flat = (p, d) => p.flatMap(q => [r(q[0], d), r(q[1], d)]);
const polys = g => !g ? [] : g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
const lines = g => !g ? [] : g.type === 'LineString' ? [g.coordinates] : g.coordinates;
const box = p => { let a = 999, b = 999, c = -999, d = -999; for (const [x, y] of p) { if (x < a) a = x; if (x > c) c = x; if (y < b) b = y; if (y > d) d = y; } return [a, b, c, d]; };
const hits = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
const code = p => [p.ISO_A2_EH, p.ISO_A2, p.ADM0_A3].find(x => x && x !== '-99');

// The world: low-detail shapes, plus a name and a label point for every country (small ones too).
const wrap = p => { const b = box(p); return b[2] - b[0] > 300 ? p.map(([x, y]) => [x < 0 ? x + 360 : x, y]) : p; }; // date line
const world = {}, at = {}, c10 = load('ne_10m_admin_0_countries');
c10.sort((x, y) => x.properties.LABELRANK - y.properties.LABELRANK);
for (const f of c10) { const p = f.properties, c = code(p); if (!at[c]) at[c] = [p.NAME, r(p.LABEL_X, 1), r(p.LABEL_Y, 1)]; }
for (const f of load('ne_110m_admin_0_countries')) { const c = code(f.properties); if (c === 'AQ') continue; (world[c] = world[c] || []).push(...polys(f.geometry).map(p => flat(wrap(p[0]), 1))); }
Object.assign(at, { US: ['USA', -98, 39], GB: ['UK', -1.5, 53], AE: ['UAE', 54, 24], RU: ['Russia', 60, 57] });
fs.writeFileSync(path.join(OUT, 'world.js'), 'window.WORLD=' + JSON.stringify({ at, world }) + ';\n');

// One detailed file per country, framed on its largest landmass.
const inner = {}; for (const f of load('ne_10m_admin_1_states_provinces_lines')) (inner[f.properties.ADM0_A3] = inner[f.properties.ADM0_A3] || []).push(...lines(f.geometry));
const all = c10.map(f => ({ c: code(f.properties), a3: f.properties.ADM0_A3, ps: polys(f.geometry).map(p => ({ p: p[0], b: box(p[0]) })) }));
const area = f => Math.max(...f.ps.map(q => (q.b[2] - q.b[0]) * (q.b[3] - q.b[1]))), best = {};
for (const f of all) if (!best[f.c] || area(f) > area(best[f.c])) best[f.c] = f; // some territories share a code with their country
for (const f of Object.values(best)) {
  const big = f.ps.reduce((m, q) => (q.b[2] - q.b[0]) * (q.b[3] - q.b[1]) > (m.b[2] - m.b[0]) * (m.b[3] - m.b[1]) ? q : m), [a, b, c, d] = big.b, w = c - a, h = d - b;
  let fr = [a - w * .1, b - h * .1, c + w * .1, d + h * .1];
  const sx = Math.min(5, w * .65), sy = Math.min(5, h * .65);
  for (const q of f.ps) if (q.b[0] > a - sx && q.b[2] < c + sx && q.b[1] > b - sy && q.b[3] < d + sy) fr = [Math.min(fr[0], q.b[0] - w * .03), Math.min(fr[1], q.b[1] - h * .03), Math.max(fr[2], q.b[2] + w * .03), Math.max(fr[3], q.b[3] + h * .03)];
  const mine = f.ps.filter(q => hits(q.b, fr)); // nearby islands stay in the frame, far territories don't
  const size = Math.max(fr[2] - fr[0], fr[3] - fr[1]), e = Math.min(size / 1400, .006), n = size < 2 ? 4 : 3;
  const keep = q => q.b[2] - q.b[0] + q.b[3] - q.b[1] > size / 150;
  const o = { frame: fr.map(x => r(x, 3)), coast: mine.filter(keep).map(q => flat(dp(q.p, e), n)), inner: (inner[f.a3] || []).filter(l => hits(box(l), fr)).map(l => flat(dp(l, e), n)), near: [] };
  for (const g of all) if (g !== f) for (const q of g.ps) if (hits(q.b, fr) && keep(q)) o.near.push(flat(dp(q.p, Math.max(e * 4, size / 900)), 2));
  if (f.c === 'GB' && LAD) {
    const topo = require(path.resolve(TOPO)), lad = JSON.parse(fs.readFileSync(LAD)), O = lad.objects.lad;
    const mesh = (obj, t, tol, dd, min = 0) => topo.mesh(lad, obj, t).coordinates.map(l => dp(l, tol)).filter(l => { const b = box(l); return l.length > 1 && b[2] - b[0] + b[3] - b[1] > min; }).map(l => flat(l, dd));
    const lon = { type: 'GeometryCollection', geometries: O.geometries.filter(g => /^E09/.test(g.id)) }, edge = (a, b) => a === b, mid = (a, b) => a !== b;
    const ni = mine.filter(q => q.b[2] < -5.3 && q.b[1] > 53.9 && q.b[3] < 55.4 && keep(q)).map(q => flat(dp(q.p, .012), 3));
    Object.assign(o, { coast: mesh(O, edge, .012, 3, .09).concat(ni), inner: mesh(O, mid, .012, 3, .02) });
    o.zoom = { frame: [-.515, 51.285, .335, 51.695], coast: mesh(lon, edge, .0008, 4), inner: mesh(lon, mid, .0008, 4) }; // London
  }
  fs.writeFileSync(path.join(OUT, 'countries', f.c + '.json'), JSON.stringify(o));
}
