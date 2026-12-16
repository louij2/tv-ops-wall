// Made-up numbers for trying the wall before anything is connected. The page marks them "SAMPLE DATA".
module.exports = (name, cfg, c) => {
  const now = Date.now(), h = 3600000, rnd = s => { const x = Math.sin(s * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  const hour = Math.floor(now / h) * h, times = [...Array(24)].map((_, i) => hour - (23 - i) * h), hod = t => new Date(t).getUTCHours();
  const C = [['FR', 31240], ['US', 22910], ['NL', 14480], ['CN', 11030], ['DE', 8120], ['IN', 5240], ['BR', 4380], ['RU', 3910], ['VN', 2260], ['KR', 1840], ['ID', 1330], ['SG', 960], ['ZA', 420], ['AU', 260], ['AR', 190], ['EG', 120], ['CA', 95], ['MX', 80], ['TR', 60], ['ES', 45]];
  if (name === 'threat') return {
    total: 'hits on our decoy server in 24 hours', headline: [{ label: 'attackers now blocked', v: 2417 }, { label: 'website attacks stopped', v: 1186 }],
    countries: { rows: C }, targets: { rows: [['Remote desktop', 44100], ['Screen sharing', 24300], ['Website', 18200], ['Server login', 9800], ['Database', 640]] }, words: { rows: [['123456', 212], ['admin', 148], ['password', 121], ['root', 97], ['qwerty', 63]] },
    hours: { times, rows: C.slice(0, 7).map(([k, n], i) => [k, times.map(t => Math.round(n / 24 * (rnd(t / h + i * 31) ** 3 * 3 + .12)))]) },
    log: [...Array(30)].map((_, i) => { const k = C[Math.floor(rnd(i + 3) ** 2 * 18)][0], u = ['root', 'admin', 'ubuntu', 'test', 'pi'][i % 5], p = ['123456', 'admin', 'letmein', 'qwerty', 'raspberry'][(i * 3) % 5]; return { t: now - i * 47000 - rnd(i) * 30000, c: k, text: [`tried login ${u} / ${p}`, 'knocked on remote desktop', 'web probe /.env', 'knocked on screen sharing', 'web probe /wp-login.php'][Math.floor(rnd(i * 7) * 5)] }; }) };
  if (name === 'network') {
    const servers = ['Server', 'Storage', 'Router', 'Media', 'Pi'], base = [.55, .3, .18, .12, .05], slots = [...Array(48)].map((_, i) => Math.floor(now / 1800000) * 1800000 - (47 - i) * 1800000);
    return { country: c.country || 'GB', zoom: c.zoom, sites: (c.sites || [{ name: 'OFFICE', lon: -2.24, lat: 53.48 }, { name: 'STUDIO', lon: 0.03, lat: 51.54 }, { name: 'FRANKFURT', note: 'Offsite backup', lon: 8.68, lat: 50.11 }]).map((s, i) => ({ name: s.name, note: s.note, lon: s.lon, lat: s.lat, up: 1, ms: [9, 4, 14][i % 3] })),
      status: [['Alerts firing', 2, 1], ['Sites failing', 0, 0], ['Monitors down', 0, 0], ['Databases down', 0, 0], ['Bad disks', 0, 0], ['Servers offline', 0, 0]].map(([label, v, lv]) => ({ label, v, lv })),
      numbers: [['Devices', 41], ['On Wi-Fi', 26], ['Unknown', 1], ['Download', 912, ' Mb'], ['Server CPU', 58, '°C'], ['Updates due', 7]].map(([label, v, unit]) => ({ label, v, unit, lv: 0 })),
      strip: [['Internet', 'UP'], ['Delay', 6.2, ' ms', 1], ['Private network', 12, ' on']].map(([label, v, unit, decimals]) => ({ label, v, unit, decimals, lv: 0 })),
      bars: { title: 'Space used', unit: '%', max: 100, rows: [['Storage', 82, 1], ['Media', 67, 0], ['Server', 41, 0], ['Router', 18, 0]] }, zones: { title: 'Devices by zone', rows: [['Main', 24], ['Smart home', 9], ['TVs', 4], ['Guests', 3], ['Work', 1]] },
      heatmap: { title: 'How hard the servers worked', note: '24 hours', max: 100, unit: '%', times: slots, rows: servers.map((s, i) => [s, slots.map(t => Math.min(99, 100 * (base[i] * (.6 + .5 * rnd(t / 1800000 + i * 17)) + (hod(t) === 2 + i ? .4 : 0))))]) } };
  }
  const week = [...Array(168)].map((_, i) => hour - (167 - i) * h);
  return { visitors: { title: 'Visitors', note: '30 days', rows: [['GB', 612], ['US', 344], ['DE', 168], ['FR', 121], ['IN', 97], ['NL', 64], ['CA', 51], ['AU', 38], ['BR', 22], ['JP', 17]] }, blocked: { title: 'Attacks blocked', note: '24 h', rows: [['US', 344], ['DE', 178], ['NL', 140], ['IN', 75], ['FI', 60], ['CN', 25], ['SG', 21], ['FR', 15]] },
    week: { title: 'When people visit', note: '7 days', times: week, rows: [['', week.map(t => Math.round(Math.max(0, Math.sin((hod(t) - 6) / 24 * 2 * Math.PI)) * 60 * (.5 + rnd(t / h)) + rnd(t / h + 5) * 6))]] },
    status: [['Failed orders', 0, '', 0], ['Last backup', 4, ' h ago', 0], ['Open errors', 1, '', 1], ['Requests failing', .2, '%', 0, 1], ['Page speed', 214, ' ms', 0], ['Requests a minute', 38, '', 0]].map(([label, v, unit, lv, decimals]) => ({ label, v, unit, lv, decimals })),
    numbers: [{ label: 'Orders', v: 14 }, { label: 'Sign-ups', v: 9 }, { label: 'Visitors', v: 231 }], bars: { title: 'Busiest pages', note: '24 h', rows: [['home', 812, 0], ['pricing', 344, 0], ['help', 187, 0], ['blog', 96, 0]] } };
};
