#!/usr/bin/env node
// tv-ops-wall server. No dependencies: needs only Node 18 or newer.
//   node server.js            reads ./config.json (sample data if there is none)
// It runs the queries in the config and gives the page their results, so the
// page never sees your Prometheus or Loki address or password.
const http = require('http'), fs = require('fs'), path = require('path');
const sample = require('./sample.js');
const ROOT = __dirname, PUB = path.join(ROOT, 'public'), CFG = process.env.CONFIG || path.join(ROOT, 'config.json'), PORT = +process.env.PORT || 8080;
const SCENES = ['threat', 'network', 'site'];

/* ---------- config ---------- */
let cfg = {}, cfgTime = -1, cfgError = '';
function config() { // re-read when the file changes, so edits need no restart
  let t = 0; try { t = fs.statSync(CFG).mtimeMs; } catch (e) {}
  if (t !== cfgTime) {
    cfgTime = t; cache.clear();
    try { cfg = t ? JSON.parse(fs.readFileSync(CFG, 'utf8').replace(/^\s*\/\/.*$/gm, '')) : {}; cfgError = ''; }
    catch (e) { cfgError = 'config.json is not valid: ' + e.message; console.error(cfgError); }
  }
  return cfg;
}

/* ---------- data sources ---------- */
async function get(src, name, url) {
  if (!src || !src.url) throw new Error(`no address set for "${name}" under "sources"`);
  const h = {}; if (src.user) h.authorization = 'Basic ' + Buffer.from(`${src.user}:${src.password || ''}`).toString('base64'); if (src.token) h.authorization = 'Bearer ' + src.token; if (src.org) h['x-scope-orgid'] = String(src.org);
  const r = await fetch(src.url.replace(/\/+$/, '') + url, { headers: h, signal: AbortSignal.timeout(20000) }).catch(e => { throw new Error(`cannot reach ${name} (${(e.cause && e.cause.code) || e.message})`); });
  const t = await r.text(); let j; try { j = JSON.parse(t); } catch (e) { throw new Error(`${name} answered ${r.status}: ${t.slice(0, 160)}`); }
  if (!r.ok || j.status === 'error') throw new Error(`${name} answered ${r.status}: ${String(j.error || j.message || t).slice(0, 160)}`);
  return j;
}
const q = o => '?' + new URLSearchParams(o);
const label = (m, by) => by ? m[by] : Object.entries(m || {}).filter(([k]) => k !== '__name__').map(([, v]) => v)[0];
// One number per name, biggest first: [[name, value], ...]
async function rows(it) {
  let out;
  if (it.prom || it.loki) {
    const j = it.prom ? await get(cfg.sources && cfg.sources.prometheus, 'prometheus', '/api/v1/query' + q({ query: it.prom })) : await get(cfg.sources && cfg.sources.loki, 'loki', '/loki/api/v1/query' + q({ query: it.loki }));
    if (j.data.resultType === 'scalar') out = [['', +j.data.result[1]]];
    else if (j.data.resultType !== 'vector') throw new Error('this query returns log lines or a range, but a number is needed here');
    else out = j.data.result.map(r => [label(r.metric, it.by), +r.value[1]]);
  } else if (it.json) { // any web address that returns JSON
    let d = await get({ url: it.json, ...it }, 'json', ''); for (const k of String(it.items || '').split('.').filter(Boolean)) d = d == null ? d : d[k];
    out = Array.isArray(d) ? d.map(r => [r[it.name || 'name'], +r[it.value || 'value']]) : [['', +(d && typeof d === 'object' ? d[it.value || 'value'] : d)]];
  } else if ('number' in it) out = [['', +it.number]];
  else throw new Error('no query set (use "prom", "loki", "json" or "number")');
  const sum = new Map(); for (const [n, v] of out) if (Number.isFinite(v)) { const k = (it.names && it.names[n]) || n || ''; sum.set(k, (sum.get(k) || 0) + v * (it.scale || 1)); }
  return [...sum].sort((a, b) => b[1] - a[1]);
}
async function range(it, hours, step) { // {times, rows: [[name, [values]]]}
  const end = Math.floor(Date.now() / 1000 / step) * step, p = { query: it.prom || it.loki, start: end - hours * 3600 + step, end, step };
  const j = it.prom ? await get(cfg.sources && cfg.sources.prometheus, 'prometheus', '/api/v1/query_range' + q(p)) : it.loki ? await get(cfg.sources && cfg.sources.loki, 'loki', '/loki/api/v1/query_range' + q(p)) : null;
  if (!j) throw new Error('no query set (use "prom" or "loki")');
  if (j.data.resultType !== 'matrix') throw new Error('this query returns log lines, but numbers over time are needed here');
  const times = []; for (let t = p.start; t <= end; t += step) times.push(t * 1000);
  return { times, rows: j.data.result.map(r => { const m = new Map(r.values.map(([t, v]) => [Math.round(t) * 1000, +v])), n = label(r.metric, it.by); return [(it.names && it.names[n]) || n || '', times.map(t => m.has(t) ? m.get(t) * (it.scale || 1) : null)]; }) };
}
const clean = s => String(s == null ? '' : s).replace(/[^\x20-\x7e -ɏ]/g, ' ').slice(0, 70);
async function logs(it) { // newest lines as [{t, c, text}]
  const now = Date.now(), j = await get(cfg.sources && cfg.sources.loki, 'loki', '/loki/api/v1/query_range' + q({ query: it.loki, start: (now - 864e5) + '000000', end: now + '000000', limit: 40, direction: 'backward' }));
  if (j.data.resultType !== 'streams') throw new Error('this needs a log query, not a count');
  return j.data.result.flatMap(s => s.values.map(([t, line]) => { let f = {}; try { f = JSON.parse(line); } catch (e) {} f = { line, ...(typeof f === 'object' && f), ...s.stream };
    return { t: Number(t.slice(0, 13)), c: f[it.by || 'country'], text: clean(String(it.text || '{line}').replace(/\{([\w.]+)\}/g, (_, k) => f[k] == null ? '?' : f[k])) }; })).filter(e => e.c);
}

/* ---------- scenes ---------- */
const level = (v, it) => v == null ? 1 : it.lowIsBad ? (it.bad != null && v <= it.bad ? 2 : it.warn != null && v <= it.warn ? 1 : 0) : (it.bad != null && v >= it.bad ? 2 : it.warn != null && v >= it.warn ? 1 : 0);
const show = it => ({ label: it.label || '', unit: it.unit || '', decimals: it.decimals || 0 });
async function scene(name) {
  const c = (cfg.scenes && cfg.scenes[name]) || {}, checks = [];
  const top = { scene: name, title: c.title, home: cfg.home, timezone: cfg.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone, configError: cfgError };
  const isSample = c.sample !== false && (c.sample === true || !cfg.scenes || !cfg.scenes[name]);
  if (isSample) return { ...sample(name, cfg, c), ...Object.fromEntries(Object.entries(top).filter(([, v]) => v)), sample: true, checks };
  const run = async (where, it, fn) => { if (!it) return null; try { const r = await fn(it); const n = Array.isArray(r) ? r.length : r && r.rows ? r.rows.length : 1; checks.push({ where, ok: true, note: n ? (Array.isArray(r) && r[0] ? JSON.stringify(r.slice(0, 3)).slice(0, 140) : n + ' rows') : 'works, but returned nothing' }); return r; } catch (e) { checks.push({ where, ok: false, note: e.message }); return null; } };
  const list = (where, it) => run(where, it, rows), one = async (where, it) => { const r = await list(where, it); return r ? (r.length ? r[0][1] : it.empty != null ? it.empty : null) : null; };
  const many = (k, n) => Promise.all((c[k] || []).slice(0, n).map(async (it, i) => { const v = await one(`${k} > ${it.label || i + 1}`, it); return { ...show(it), v, lv: level(v, it) }; }));
  const titled = async k => c[k] ? { title: c[k].title, note: c[k].note, unit: c[k].unit || '', rows: (await list(k, c[k]) || []) } : null;
  const heat = async (k, hours, step) => c[k] ? { title: c[k].title, note: c[k].note, max: c[k].max, unit: c[k].unit || '', ...(await run(k, c[k], it => range(it, hours, step)) || { times: [], rows: [] }) } : null;
  const bars = async k => { const b = await titled(k); if (b) { b.max = c[k].max; b.rows = b.rows.slice(0, 6).map(r => [...r, level(r[1], c[k])]); } return b; };
  let out;
  if (name === 'threat') { const [headline, countries, targets, words, hours, ls] = await Promise.all([many('headline', 3), titled('countries'), titled('targets'), titled('words'), heat('hours', 24, 3600), Promise.all((c.log || []).map((it, i) => run(`log > ${i + 1}`, it, logs)))]); out = { total: c.total, headline, countries, targets, words, hours, log: ls.flatMap(x => x || []) }; }
  if (name === 'network') { const [sites, status, numbers, strip, zones, b, heatmap, failing] = await Promise.all([Promise.all((c.sites || []).map(async s => ({ name: s.name, note: s.note, lon: s.lon, lat: s.lat, up: s.up ? (await one(`sites > ${s.name} > up`, s.up)) : undefined, ms: s.ms ? await one(`sites > ${s.name} > ms`, s.ms) : undefined }))), many('status', 6), many('numbers', 6), many('strip', 3), titled('zones'), bars('bars'), heat('heatmap', 24, 1800), list('failing', c.failing)]); out = { country: c.country, zoom: c.zoom, sites, status, numbers, strip, zones, bars: b, heatmap, failing: failing && failing.map(r => r[0]) }; }
  if (name === 'site') { const [visitors, blocked, week, status, numbers, b] = await Promise.all([titled('visitors'), titled('blocked'), heat('week', 168, 3600), many('status', 6), many('numbers', 3), bars('bars')]); out = { visitors, blocked, week, status, numbers, bars: b }; }
  return { ...out, ...top, checks };
}
const cache = new Map();
function cached(name) { const c = cache.get(name); if (c && Date.now() - c.at < 30000) return c.p; const p = scene(name); cache.set(name, { at: Date.now(), p }); p.catch(() => cache.delete(name)); return p; }

/* ---------- web ---------- */
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
async function check() {
  const parts = []; for (const s of SCENES) { const d = await scene(s); parts.push(`<h2>${s}</h2>` + (d.sample ? '<p class=w>Showing sample data. Set "sample": false in this scene once its queries are ready.</p>' : `<table>${d.checks.map(c => `<tr class=${c.ok ? 'o' : 'x'}><td>${c.ok ? 'OK' : 'FAILED'}<td>${esc(c.where)}<td>${esc(c.note)}`).join('')}</table>`)); }
  return `<!doctype html><meta charset=utf-8><title>Setup check</title><style>body{font:16px/1.5 system-ui;background:#07101a;color:#e8f2fa;max-width:1000px;margin:2em auto;padding:0 1em}td{padding:.25em .8em;vertical-align:top;border-top:1px solid #17344a;word-break:break-word}.o td:first-child{color:#57d79a}.x td:first-child,.x td:last-child,.e{color:#ff8a96}.w{color:#f5b027}h2{text-transform:capitalize}</style><h1>Setup check</h1>${cfgError ? `<p class=e>${esc(cfgError)}</p>` : fs.existsSync(CFG) ? '' : '<p class=w>No config.json yet, so everything is sample data.</p>'}${parts.join('')}`;
}
const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css', json: 'application/json', woff2: 'font/woff2', txt: 'text/plain' };
http.createServer(async (req, res) => {
  const send = (s, t, b) => { res.writeHead(s, { 'content-type': t, 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff' }); res.end(b); };
  try {
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(405, 'text/plain', 'GET only');
    const p = decodeURIComponent(new URL(req.url, 'http://x').pathname); config();
    if (p === '/check') return send(200, TYPES.html, await check());
    const m = /^\/api\/(\w+)$/.exec(p); if (m) { if (!SCENES.includes(m[1])) return send(404, 'text/plain', 'no such scene'); const { checks, ...d } = await cached(m[1]); return send(200, TYPES.json, JSON.stringify(d)); }
    const f = path.join(PUB, path.normalize(p === '/' ? '/index.html' : p)); if (!f.startsWith(PUB + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) return send(404, 'text/plain', 'not found');
    send(200, TYPES[f.split('.').pop()] || 'application/octet-stream', fs.readFileSync(f));
  } catch (e) { console.error(e); send(e instanceof URIError ? 400 : 500, 'text/plain', 'error'); }
}).listen(PORT, () => { config(); console.log(`TV ops wall on http://localhost:${PORT}  (setup check: /check)${cfgTime ? '' : '  No config.json, showing sample data.'}`); });
