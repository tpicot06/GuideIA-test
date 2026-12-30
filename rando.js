// Mode Rando, fonctions pures : lecture du GPX, position sur le tracé, date et lieu des photos. Testées par tests.mjs.
import { dist } from './lib.js';
// Un tracé est une liste de points [lat, lon, altitude ou null, mètres depuis le départ, heure ou null]
const P = q => ({ lat: q[0], lon: q[1] });

/* ---------- GPX ---------- */
const plain = s => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]*>/g, '').replace(/&#(x?)([0-9a-f]+);/gi, (m, x, n) => { const c = parseInt(n, x ? 16 : 10); return c <= 0x10ffff ? String.fromCodePoint(c) : ''; }).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&').trim();
export function parseGpx(text) {
  const read = tag => [...text.matchAll(new RegExp(`<${tag}\\b([^>]*?)(?:/>|>([\\s\\S]*?)</${tag}>)`, 'g'))].map(([, a, body = '']) => {
    const n = k => { const m = a.match(new RegExp(`\\b${k}\\s*=\\s*["']([^"']+)["']`)); return m ? Number(m[1]) : NaN; }, in_ = k => body.match(new RegExp(`<${k}>([\\s\\S]*?)</${k}>`))?.[1];
    const ele = parseFloat(in_('ele')), t = Date.parse(in_('time')); return { lat: n('lat'), lon: n('lon'), ele: Number.isFinite(ele) ? ele : null, t: t || null };
  }).filter(p => Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180);
  let pts = read('trkpt'); if (pts.length < 2) pts = read('rtept');
  if (!/<gpx\b/i.test(text) || pts.length < 2) throw new Error('Ce fichier n’est pas un circuit GPX. Dans AllTrails, choisissez le format « GPX Track ».');
  const head = text.replace(/<(trkpt|rtept|wpt)\b[\s\S]*?(\/>|<\/\1>)/g, ''), name = head.match(/<(?:trk|rte)>[\s\S]*?<name>([\s\S]*?)<\/name>/)?.[1] || head.match(/<name>([\s\S]*?)<\/name>/)?.[1] || '';
  return { name: plain(name).slice(0, 90) || 'Ma rando', pts };
}
export const measure = pts => { let m = 0; return pts.map((p, i) => { if (i) m += dist(P(pts[i - 1]), P(p)); return [p[0], p[1], p[2] ?? null, Math.round(m), p[4] ?? null]; }); };
// Tracé allégé (à 4 m près), longueur, dénivelé et point haut
export function makeHike({ name, pts }) {
  const k = Math.cos(pts[0].lat * Math.PI / 180) * 111320, x = pts.map(p => p.lon * k), y = pts.map(p => p.lat * 111320), keep = new Uint8Array(pts.length), todo = [[0, pts.length - 1]];
  let hi = 0; pts.forEach((p, i) => { if ((p.ele ?? -1e9) > (pts[hi].ele ?? -1e9)) hi = i; }); keep[0] = keep[pts.length - 1] = keep[hi] = 1;
  while (todo.length) { // Douglas-Peucker sans récursion : les traces ont des milliers de points
    const [a, b] = todo.pop(), l2 = (x[b] - x[a]) ** 2 + (y[b] - y[a]) ** 2; let m = 0, mi = 0;
    for (let i = a + 1; i < b; i++) { const t = l2 ? Math.max(0, Math.min(1, ((x[i] - x[a]) * (x[b] - x[a]) + (y[i] - y[a]) * (y[b] - y[a])) / l2)) : 0, d = Math.hypot(x[i] - x[a] - t * (x[b] - x[a]), y[i] - y[a] - t * (y[b] - y[a])); if (d > m) { m = d; mi = i; } }
    if (m > 4) { keep[mi] = 1; todo.push([a, mi], [mi, b]); }
  }
  const timed = pts.every((p, i) => p.t && (!i || p.t >= pts[i - 1].t)) && pts.at(-1).t > pts[0].t;
  const line = measure(pts.filter((_, i) => keep[i]).map(p => [+p.lat.toFixed(5), +p.lon.toFixed(5), p.ele == null ? null : Math.round(p.ele), 0, timed ? p.t : null]));
  let ref = null, up = 0, down = 0; for (const { ele } of pts) if (ele != null) { if (ref == null) ref = ele; else if (Math.abs(ele - ref) >= 10) { ele > ref ? up += ele - ref : down += ref - ele; ref = ele; } } // sous 10 m, c'est le bruit du GPS
  const top = pts[hi].ele == null ? null : line.reduce((a, p) => p[2] > a[2] ? p : a);
  return { name, line, len: line.at(-1)[3], up: Math.round(up), down: Math.round(down), top: top && { lat: top[0], lon: top[1], ele: top[2] } };
}
export const reverseLine = line => measure([...line].reverse().map(p => [p[0], p[1], p[2], 0, null]));

/* ---------- Position sur le tracé ---------- */
// Point du tracé à m mètres du départ
export function pointAt(line, m) {
  let i = line.findIndex(p => p[3] >= m); if (i < 0) i = line.length - 1; if (!i) return line[0];
  const a = line[i - 1], b = line[i], k = b[3] > a[3] ? Math.min(1, (m - a[3]) / (b[3] - a[3])) : 1, mix = j => a[j] == null || b[j] == null ? null : a[j] + (b[j] - a[j]) * k;
  return [mix(0), mix(1), mix(2), mix(3), mix(4)];
}
// Où en est-on ? Un aller-retour ou une boucle passe deux fois au même endroit : on choisit le passage qui suit prev,
// et après une longue absence (dt secondes), celui qu'un marcheur a le plus de chances d'avoir atteint
export function locate(line, p, prev = 0, dt = 0) {
  const k = Math.cos(p.lat * Math.PI / 180) * 111320, all = [];
  for (let i = 1; i < line.length; i++) {
    const ax = (line[i - 1][1] - p.lon) * k, ay = (line[i - 1][0] - p.lat) * 111320, bx = (line[i][1] - p.lon) * k, by = (line[i][0] - p.lat) * 111320, l2 = (bx - ax) ** 2 + (by - ay) ** 2;
    const t = l2 ? Math.max(0, Math.min(1, (-ax * (bx - ax) - ay * (by - ay)) / l2)) : 0; all.push({ d: Math.hypot(ax + t * (bx - ax), ay + t * (by - ay)), m: line[i - 1][3] + t * (line[i][3] - line[i - 1][3]) });
  }
  const min = Math.min(...all.map(q => q.d)), runs = []; let on = null; // un passage = une suite de segments proches
  for (const q of all) { if (q.d > min + 60) { on = null; continue; } if (!on || q.m - on.m > 300) runs.push(on = { ...q }); else if (q.d < on.d) Object.assign(on, q); }
  const next = runs.filter(r => r.m >= prev - 300), goal = prev + dt * 0.8;
  if (!next.length) return runs.reduce((a, r) => Math.abs(r.m - prev) < Math.abs(a.m - prev) ? r : a);
  return dt > 1200 ? next.reduce((a, r) => Math.abs(r.m - goal) < Math.abs(a.m - goal) ? r : a) : next[0];
}
const loops = line => dist(P(line[0]), P(line.at(-1))) < 200;
function between(line, a, b) { const on = line.filter(p => p[3] > Math.min(a, b) && p[3] < Math.max(a, b)); return a <= b ? on : on.reverse(); }
// Relie par le sentier les positions relevées quand le téléphone était allumé. track : [[lat, lon, heure, coupure]]
export function fillTrack(track, line) {
  const out = [], L = line.at(-1)[3]; let was = null;
  for (const p of track) {
    const last = track[track.indexOf(p) - 1], dt = last ? (p[2] - last[2]) / 1000 : 0, now = locate(line, P(p), was?.m || 0, dt);
    let gap = p[3] ? 1 : 0;
    if (last && was.d < 200 && now.d < 200 && (p[3] || dist(P(last), P(p)) > 150)) {
      const straight = Math.abs(now.m - was.m), wrap = L - straight; let way = between(line, was.m, now.m), len = straight;
      if (loops(line) && wrap < straight && straight / Math.max(1, dt) > 2.2) { len = wrap; way = now.m > was.m ? [...between(line, was.m, 0), ...between(line, L, now.m)] : [...between(line, was.m, L), ...between(line, 0, now.m)]; } // boucle prise dans l'autre sens
      if (len > 60 && len / Math.max(1, dt) < 4) {
        let q = last, run = 0; const add = way.map(w => { run += dist(P(q), P(w)); q = w; return [w[0], w[1], run]; }), total = run + dist(P(q), P(p)) || 1;
        for (const w of add) out.push([w[0], w[1], Math.round(last[2] + (p[2] - last[2]) * w[2] / total), 0]); gap = 0;
      }
    }
    out.push([p[0], p[1], p[2], gap]); was = now;
  }
  return out;
}
// Tout le tracé, avec des heures : celles de l'enregistrement, sinon déduites de repères { lat, lon, t } (photos, positions)
export function timeLine(line, marks, start) {
  if (line.every(p => p[4])) return { track: line.map(p => [p[0], p[1], p[4], 0]), sure: true };
  const sorted = marks.filter(m => m.lat != null && m.t).sort((a, b) => a.t - b.t);
  const follow = l => { const on = []; for (const p of sorted) { const o = on.at(-1), q = locate(l, p, o?.m || 0, o ? (p.t - o.t) / 1000 : 0); if (q.d < 300 && (!o || (q.m > o.m && p.t > o.t))) on.push({ m: q.m, t: p.t }); } return on; };
  let on = follow(line), l = line; const back = reverseLine(line), other = follow(back); if (other.length > on.length) { on = other; l = back; } // circuit fait dans l'autre sens
  const sure = on.length > 0; if (!sure) on = [{ m: 0, t: start }];
  const at = m => { const i = on.findIndex(a => a.m >= m); if (i > 0) { const a = on[i - 1], b = on[i]; return a.t + (b.t - a.t) * (m - a.m) / (b.m - a.m); } const e = i ? on.at(-1) : on[0]; return e.t + (m - e.m) / 0.9 * 1000; };
  return { track: l.map(p => [p[0], p[1], Math.round(at(p[3])), 0]), sure };
}
// Où était-on à cette heure-là ?
export function whereAt(track, t) {
  if (!track.length || t < track[0][2] - 1200000 || t > track.at(-1)[2] + 1200000) return null;
  const i = track.findIndex(p => p[2] >= t); if (i <= 0) return P(i ? track.at(-1) : track[0]);
  const a = track[i - 1], b = track[i], k = b[2] > a[2] ? (t - a[2]) / (b[2] - a[2]) : 1; return { lat: a[0] + (b[0] - a[0]) * k, lon: a[1] + (b[1] - a[1]) * k };
}

/* ---------- Étapes du parcours ---------- */
const num = n => String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, ' ');
export const fmtKm = m => 'km ' + (m / 1000).toFixed(1).replace('.', ',');
const KINDS = [['natural', 'peak', 'Sommet', 90], ['natural', 'saddle', 'Col', 70], ['mountain_pass', 'yes', 'Col', 70], ['natural', 'water', 'Lac', 80], ['natural', 'glacier', 'Glacier', 75], ['natural', 'cave_entrance', 'Grotte', 55], ['natural', 'arch', 'Arche naturelle', 60], ['natural', 'spring', 'Source', 25], ['waterway', 'waterfall', 'Cascade', 90], ['tourism', 'alpine_hut', 'Refuge', 95], ['tourism', 'wilderness_hut', 'Cabane', 60], ['tourism', 'viewpoint', 'Point de vue', 75]];
export function osmQuery(line) {
  const n = Math.min(60, line.length), pts = Array.from({ length: n }, (_, i) => pointAt(line, line.at(-1)[3] * i / (n - 1))).map(p => p[0].toFixed(4) + ',' + p[1].toFixed(4)).join(','), by = {};
  for (const [k, v] of KINDS) (by[k] ||= []).push(v);
  return `[out:json][timeout:20];(${Object.entries(by).map(([k, v]) => `nwr(around:350,${pts})[name][${k}~"^(${v.join('|')})$"];`).join('')});out tags center 200;`;
}
export function osmPois(d) {
  return (d?.elements || []).flatMap(e => {
    const g = e.tags || {}, kind = KINDS.find(([k, v]) => g[k] === v), lat = e.lat ?? e.center?.lat, lon = e.lon ?? e.center?.lon; if (!kind || !g.name || lat == null) return [];
    const ele = parseFloat(g.ele); return [{ id: `osm-${e.type[0]}${e.id}`, title: g['name:fr'] || g.name, desc: kind[2] + (ele > 0 ? `, ${num(ele)} m` : ''), lat, lon, score: kind[3] }];
  });
}
const same = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\([^)]*\)/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
// Les lieux au bord du sentier, dans l'ordre de marche. on : le point du sentier d'où l'on y accède
export function hikeStops(h, pois, max) {
  const out = [], put = (p, r) => { const q = pointAt(h.line, r.m); return { ...p, m: Math.round(r.m), on: { lat: q[0], lon: q[1] }, reach: Math.round(70 + r.d), why: [fmtKm(r.m), p.desc].filter(Boolean).join(', ') }; };
  for (const p of [...pois].sort((a, b) => b.score - a.score)) {
    if (out.length >= max) break; const r = locate(h.line, p); if (r.d > 400) continue;
    const a = same(p.title); if (out.some(o => { const b = same(o.title), d = dist(o, p); return d < 1500 && a === b || d < 250 && (a.includes(b) || b.includes(a)); })) continue;
    out.push(put(p, r));
  }
  if (h.top && h.up >= 150 && !out.some(o => dist(o.on, h.top) < 150)) out.push(put({ id: `haut-${h.top.lat},${h.top.lon}`, title: 'Point haut du circuit', desc: `${num(h.top.ele)} m`, lat: h.top.lat, lon: h.top.lon, score: 85 }, locate(h.line, h.top)));
  return out.sort((a, b) => a.m - b.m);
}

/* ---------- Photos ---------- */
// Date de prise de vue et position, lues dans les données EXIF (JPEG ou HEIC). Ce qui manque reste null
export function readExif(buf) {
  const none = { t: null, lat: null, lon: null }, b = new Uint8Array(buf), end = Math.min(b.length - 14, b[0] === 0xff && b[1] === 0xd8 ? 262144 : b.length); let o = -1;
  for (let i = 0; i < end; i++) if (b[i] === 69 && b[i + 1] === 120 && b[i + 2] === 105 && b[i + 3] === 102 && !b[i + 4] && !b[i + 5] && (b[i + 6] === 73 && b[i + 7] === 73 && b[i + 8] === 42 || b[i + 6] === 77 && b[i + 7] === 77 && b[i + 9] === 42)) { o = i + 6; break; }
  if (o < 0) return none;
  const v = new DataView(buf, o), le = b[o] === 73, SIZE = [0, 1, 1, 2, 4, 8, 1, 1, 2, 4, 8];
  const dir = at => { // table des champs : numéro, type, nombre, valeur ou adresse
    const f = {}; try { for (let i = 0, n = v.getUint16(at, le); i < n; i++) { const e = at + 2 + i * 12, type = v.getUint16(e + 2, le), count = v.getUint32(e + 4, le); f[v.getUint16(e, le)] = { count, at: (SIZE[type] || 1) * count > 4 ? v.getUint32(e + 8, le) : e + 8 }; } } catch {} return f;
  };
  try {
    const str = f => f ? String.fromCharCode(...new Uint8Array(buf, o + f.at, Math.min(f.count, 64))).replace(/\0.*$/s, '').trim() : '', main = dir(v.getUint32(4, le));
    const ex = main[0x8769] ? dir(v.getUint32(main[0x8769].at, le)) : {}, gps = main[0x8825] ? dir(v.getUint32(main[0x8825].at, le)) : {}, out = { ...none };
    const d = (str(ex[0x9003]) || str(ex[0x9004]) || str(main[0x132])).match(/^(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d):(\d\d)/), z = str(ex[0x9011]).match(/^[+-]\d\d:\d\d$/);
    if (d && +d[1] > 1980) out.t = z ? Date.parse(`${d[1]}-${d[2]}-${d[3]}T${d[4]}:${d[5]}:${d[6]}${z[0]}`) : new Date(+d[1], d[2] - 1, +d[3], +d[4], +d[5], +d[6]).getTime(); // sans fuseau : celui du téléphone
    const deg = (f, r, neg) => { if (!f || f.count < 3) return NaN; const q = i => { const den = v.getUint32(f.at + i * 8 + 4, le); return den ? v.getUint32(f.at + i * 8, le) / den : 0; }; return (q(0) + q(1) / 60 + q(2) / 3600) * (str(r) === neg ? -1 : 1); };
    const lat = deg(gps[2], gps[1], 'S'), lon = deg(gps[4], gps[3], 'W'); if (Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && (lat || lon)) Object.assign(out, { lat, lon });
    if (!out.t) out.t = null; return out;
  } catch { return none; }
}
