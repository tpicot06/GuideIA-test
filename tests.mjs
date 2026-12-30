// node tests.mjs
import assert from 'node:assert/strict';
import { dist, toPois, order, pathLen, buildCircuits, nearby, sentences, chunks, speakable, rankVoices, customCircuit, journal, frame, spread, turn, mercator, simplifyTrack, smoothPath, shorten, filmRoute, filmPlan } from './lib.js';
const pg = (pageid, title, description, lat, lon, length = 9000) => ({ pageid, title, description, length, coordinates: [{ lat, lon }] });
const pages = [
  pg(1, 'La Rochelle', 'ville et commune française du département de la Charente-Maritime', 46.16, -1.151, 200000),
  pg(2, 'Tour de la Chaîne', 'tour à La Rochelle', 46.1557, -1.1527, 54000), pg(3, 'Canton de la Rochelle-1', 'canton français', 46.16, -1.15, 22000),
  pg(4, 'Siège de La Rochelle (1573)', 'siège (1573)', 46.16, -1.15), pg(5, 'Rue Saint-Nicolas (La Rochelle)', 'rue à La Rochelle, en France', 46.157, -1.148),
  pg(6, 'Église Saint-Sauveur de La Rochelle', 'église située en Charente-Maritime', 46.158, -1.151, 36000), pg(2, 'Tour de la Chaîne', 'doublon', 46.1557, -1.1527),
  { pageid: 7, title: 'Sans coordonnées' }, pg(8, 'Hôtel de ville de La Rochelle', 'mairie', 46.1597, -1.1513, 72000)];
const walk = toPois(pages, 'pied');
assert.deepEqual(walk.map(p => p.id), [8, 2, 6, 5]);
assert(toPois(pages, 'voiture').some(p => p.id === 1), 'les communes comptent en voiture');
assert(Math.abs(dist({ lat: 46, lon: -1 }, { lat: 47, lon: -1 }) - 111195) < 50);
const line = [3, 0, 4, 1, 2].map(i => ({ id: i, lat: 46 + i / 100, lon: -1 })), o = order(line, { lat: 45.9, lon: -1 });
assert.deepEqual(o.map(p => p.id), [0, 1, 2, 3, 4]); assert(pathLen(o) < pathLen(line)); assert.equal(order(line, null).length, 5);
assert(buildCircuits(walk, null).length >= 1); assert.deepEqual(buildCircuits([], null), []);
const me = { lat: 46.1557, lon: -1.1527, acc: 10 };
assert.equal(nearby(me, walk, new Set(), 'pied').id, 2); assert.equal(nearby(me, walk, new Set([2]), 'pied'), null); assert.equal(nearby(me, walk, new Set([2]), 'voiture').id, 6 );
assert.deepEqual(sentences('Voici M. Dupont. Il arri', false), ['Voici M. Dupont.']); assert.deepEqual(sentences('Un. Deux', true), ['Un.', 'Deux']);
const long = 'Une phrase assez banale pour ce test. '.repeat(12), full = chunks(long, true);
for (let i = 0; i < long.length; i += 7) chunks(long.slice(0, i), false).forEach((c, k) => assert.equal(c, full[k])); // les morceaux déjà lus ne changent pas
assert.equal(full.join(' '), long.trim());
assert.equal(speakable('La tour (en latin turris) date de 1345[2], dit-on.'), 'La tour date de 1345, dit-on.');
const v = (name, lang = 'fr-FR') => ({ name, lang, voiceURI: name });
assert.deepEqual(rankVoices([v('Eddy'), v('Amélie', 'fr-CA'), v('Samantha', 'en-US'), v('Thomas'), v('Audrey (premium)')]).map(x => x.name), ['Audrey (premium)', 'Thomas', 'Amélie', 'Eddy']);
const cc = customCircuit(JSON.stringify({ name: 'Test', intro: '', stops: [{ id: 2, why: 'a' }, { id: 999, why: 'inventé' }, { id: 6, why: 'b' }, { id: 2, why: 'doublon' }] }), walk);
assert.deepEqual(cc.stops.map(p => p.id).sort(), [2, 6]); assert.equal(cc.stops.find(p => p.id === 2).why, 'a');
assert.equal(customCircuit('{"stops":[{"id":999}]}', walk), null); assert.equal(customCircuit('pas du json', walk), null); assert.equal(customCircuit('null', walk), null);
{ // vidéo courte : début et fin gardés ; complète : tout
  const st = Array.from({ length: 12 }, (_, i) => ({ lat: 1, title: i, photos: Array(i % 2 ? 4 : 9) })), c = filmPlan(st, false), f = filmPlan(st, true);
  if (c.list.length !== 7 || c.list[0].title !== 0 || c.list.at(-1).title !== 11 || c.pics !== 14) throw new Error('vidéo courte');
  if (f.list.length !== 12 || f.pics !== 78) throw new Error('vidéo complète : ' + f.pics);
  const p = filmPlan([{ lat: 1, photos: [] }, { photos: [1] }], false); if (p.list.length !== 1 || p.pics !== 0) throw new Error('vidéo sans photo');
}
{ // chemin du film : aller-retour, étape à l'écart, étape ajoutée après coup
  const r = filmRoute([[0, 0], [400, 0], [0, 0]], [{ x: 0, y: 0 }, { x: 400, y: 5 }, { x: 100, y: 90 }, { x: 200, y: 0, late: true }]);
  const got = r.at.map(a => a.n + ':' + Math.round(a.at)).join(); if (got !== '0:0,3:200,1:400,2:790') throw new Error('chemin du film : ' + got);
  if (!r.path.some(p => p[0] === 100 && p[1] === 90)) throw new Error('étape à l’écart non atteinte');
  const one = filmRoute([], [{ x: 5, y: 5 }]); if (one.at[0].at !== 0 || one.path.length !== 1) throw new Error('film à une étape');
}
{ // une photo rattachée à la main va à l'endroit choisi, même si un autre est plus près
  const v = [{ title: 'A', lat: 46.1557, lon: -1.1527, t: 1, text: 'x' }, { title: 'B', lat: 46.1560, lon: -1.1527, t: 2, text: 'y' }];
  const r = journal(v, [{ id: 9, lat: 46.1557, lon: -1.1527, on: 'B' }, { id: 10, lat: 46.1558, lon: -1.1527, on: 'C' }, { id: 11, lat: 46.1558, lon: -1.1527, on: 'C' }]);
  if (r.map(s => s.title + s.photos.length).join() !== 'A0,B1,C2') throw new Error('photos rattachées : ' + r.map(s => s.title + s.photos.length));
}
const js = journal([{ title: 'Tour', lat: 46.1557, lon: -1.1527, t: 100, text: 'x' }, { title: 'Tour', lat: 46.1558, lon: -1.1527, t: 120, text: 'y' }], [{ id: 150, lat: 46.1558, lon: -1.1527 }, { id: 50, lat: 46.17, lon: -1.16 }, { id: 60, lat: 46.17, lon: -1.16 }, { id: 200 }]);
assert.deepEqual(js.map(s => [s.title, s.photos.length]), [['En chemin', 2], ['Tour', 1], ['Sans position', 1]]);
const bx = { x: 100, y: 200, w: 800, h: 900 }, fr = frame([{ lat: 46.15, lon: -1.16 }, { lat: 46.17, lon: -1.14 }], bx);
for (const [a, b] of [[46.15, -1.16], [46.17, -1.14]]) { const [px, py] = fr.at(a, b); assert(px >= 99 && px <= 901 && py >= 199 && py <= 1101); }
const [mx] = mercator(46.15, -1.16, fr.z); assert(Math.abs(mx / 256 * fr.tile + fr.ox - fr.at(46.15, -1.16)[0]) < 0.01, 'tuiles et trajet alignés');
assert.equal(frame([{ lat: 46, lon: -1 }], bx).z, 17);
const sp = spread(Array(8).fill([500, 600]), 200, { x: 24, y: 200, w: 1032, h: 1090 });
sp.forEach((a, i) => sp.forEach((b, j) => assert(i === j || Math.abs(a[0] - b[0]) >= 200 || Math.abs(a[1] - b[1]) >= 200, 'vignettes sans recouvrement')));
assert.equal(turn(359, 1), 361); assert.equal(turn(1, 359), -1); assert.equal(turn(720, 90), 810);
const walkT = []; let sd = 7; const rnd = () => (sd = sd * 16807 % 2147483647) / 2147483647 - 0.5;
for (let i = 0; i <= 40; i++) walkT.push([46.15 + i * 0.0002, -1.15]);
for (let i = 0; i < 60; i++) walkT.push([46.158 + rnd() * 0.0004, -1.15 + rnd() * 0.0006]); // piétinement
for (let i = 1; i <= 40; i++) walkT.push([46.158, -1.15 + i * 0.0003]);
const sl = simplifyTrack(walkT); assert(sl.length >= 3 && sl.length <= 7, 'trajet simplifié : ' + sl.length);
assert(dist(sl[0], { lat: 46.15, lon: -1.15 }) < 1 && dist(sl.at(-1), { lat: 46.158, lon: -1.138 }) < 1);
const st = [{ lat: 46.158, lon: -1.15 }], s2 = simplifyTrack(walkT, st); assert(s2.length <= 5 && s2.some(q => q.stop), 'une étape, un passage : ' + s2.length);
assert.equal(simplifyTrack([]).length, 0); assert.equal(simplifyTrack([[1, 1], [1, 1], [1, 1]]).length >= 1, true); assert.match(smoothPath([[0, 0], [5, 5], [9, 0]]), /^M0\.0 0\.0C.*9\.0 0\.0$/);
assert.deepEqual(shorten('Un début. Une suite.\nL’info insolite : un trésor.'), { text: 'Un début. Une suite.', fun: 'un trésor.' });
const { buildPage } = await import('./souvenir.js');
const page = buildPage({ title: '<b>x', sub: '', intro: '', map: 'data:,', path: '', W: 10, H: 10, steps: [{ title: '"><script>', hour: '', text: '<img>', fun: '', photos: [], thumb: '', anchor: [1, 1], spot: [1, 1], size: 2 }] });
assert(!/<script|<b>x|<p><img>/.test(page), 'textes échappés'); assert(page.includes('href="#etape-1"') && page.includes('id="etape-1"'));
const { pack, unpack } = await import('./backup.js');
const saved = pack({ cfg: { key: 'sk-secret', cost: 1, count: 20 }, trips: [{ id: 1, title: 'Été', track: [], visits: [], photos: [7, 8] }], guides: [{ id: 'g', text: 'x' }], photos: [{ id: 7, blob: new Blob(['abc'], { type: 'image/jpeg' }) }, { id: 8, blob: new Blob(['de'], { type: 'image/jpeg' }) }] });
assert(!(await saved.text()).includes('sk-secret'), 'clé absente de la sauvegarde');
const again = await unpack(saved); assert.equal(await again.photos[0].blob.text() + await again.photos[1].blob.text(), 'abcde'); assert.equal(again.trips[0].title, 'Été'); assert.deepEqual(again.settings, { count: 20 });
await assert.rejects(unpack(saved.slice(0, saved.size - 1)), /incomplet/); await assert.rejects(unpack(new Blob(['bonjour'])), /pas une sauvegarde/);
// ---------- Rando ----------
const R = await import('./rando.js');
const gpx = (pts, name = 'Lac &amp; col') => `<?xml version="1.0"?><gpx version="1.1"><metadata><name>AllTrails</name></metadata><wpt lat="1" lon="1"><name>non</name></wpt><trk><name><![CDATA[${name}]]></name><trkseg>${pts.map(([a, b, e, t]) => `<trkpt lat="${a}" lon='${b}'>${e == null ? '' : `<ele>${e}</ele>`}${t ? `<time>${new Date(t).toISOString()}</time>` : ''}</trkpt>`).join('\n')}</trkseg></trk></gpx>`;
const KM = 1 / 111.195, T0 = Date.UTC(2026, 6, 14, 8); // un kilomètre vers le nord, en degrés
{
  const there = Array.from({ length: 51 }, (_, i) => [45 + i * KM / 10, 6, 1000 + i * 10 + (i % 2) * 3]), back = [...there, ...there.slice(0, -1).reverse()];
  const g = R.parseGpx(gpx(back)); assert.equal(g.name, 'Lac & col'); const h = R.makeHike(g);
  assert(Math.abs(h.len - 10000) < 15, 'longueur ' + h.len); assert(h.up >= 480 && h.up <= 560, 'dénivelé ' + h.up); assert.equal(h.top.ele, 1500); assert(h.line.length < 10, 'tracé allégé');
  assert.equal(R.parseGpx('<gpx><rte><name>R</name><rtept lat="1" lon="2"/><rtept lat="1.1" lon="2"/></rte></gpx>').pts.length, 2);
  assert.throws(() => R.parseGpx('<kml></kml>'), /GPX/); assert.throws(() => R.parseGpx('<gpx></gpx>'), /GPX/);
  const at = km => ({ lat: 45 + km * KM, lon: 6.0002 }), L = (km, prev, dt) => Math.round(R.locate(h.line, at(km), prev, dt).m / 100) / 10;
  assert.equal(L(0, 0), 0); assert.equal(L(3, 2900), 3); assert.equal(L(3, 5000), 7); assert.equal(L(0, 9000), 10); assert.equal(L(3, 2900, 6000), 7, 'longue absence : on est sur le retour');
  // trois ouvertures seulement : le sentier relie, sommet compris
  const f = R.fillTrack([[45, 6, T0, 0], [45 + 5 * KM, 6, T0 + 7200000, 1], [45 + KM, 6, T0 + 12000000, 1]], h.line);
  let len = 0; f.forEach((p, i) => { if (i) { len += dist({ lat: f[i - 1][0], lon: f[i - 1][1] }, { lat: p[0], lon: p[1] }); assert(p[2] >= f[i - 1][2], 'heures croissantes'); } }); assert(Math.abs(len - 9000) < 30, 'trajet relié ' + len); assert(f.every(p => !p[3]));
  const same = R.fillTrack([[45, 6, T0, 0], [45 + 4 * KM, 6, T0 + 4000000, 1], [45 + 4 * KM, 6, T0 + 7000000, 1]], h.line); assert(same.some(p => Math.abs(p[0] - 45 - 5 * KM) < 1e-4), 'même endroit au retour : le sommet a été atteint');
  // loin du sentier : on n'invente rien
  assert.equal(R.fillTrack([[45, 6, T0, 0], [45.02, 6.1, T0 + 3600000, 1]], h.line).length, 2); assert.deepEqual(R.fillTrack([], h.line), []);
}
{ // boucle prise à l'envers
  const sq = []; for (const [a, b] of [[[0, 0], [2, 0]], [[2, 0], [2, 2]], [[2, 2], [0, 2]], [[0, 2], [0, 0]]]) for (let i = 0; i < 20; i++) sq.push([45 + (a[0] + (b[0] - a[0]) * i / 20) * KM, 6 + (a[1] + (b[1] - a[1]) * i / 20) * KM / Math.cos(Math.PI / 4), null]); sq.push([45, 6, null]);
  const h = R.makeHike(R.parseGpx(gpx(sq))); assert.equal(h.top, null); assert(Math.abs(h.len - 8000) < 60, 'boucle ' + h.len);
  const f = R.fillTrack([[45, 6, T0, 0], [45, 6 + KM / Math.cos(Math.PI / 4), T0 + 1200000, 1]], h.line); assert(f.length <= 3, 'à l’envers, pas de tour complet : ' + f.length);
  const e = R.timeLine(h.line, [{ lat: 45, lon: 6 + KM / Math.cos(Math.PI / 4), t: T0 }, { lat: 45 + 2 * KM, lon: 6 + KM / Math.cos(Math.PI / 4), t: T0 + 4000000 }, { lat: 45 + KM, lon: 6, t: T0 + 7000000 }], T0);
  assert(e.sure && e.track[1][1] > 6.01, 'sens déduit des photos');
}
{ // ancienne rando : heures de l'enregistrement, ou déduites des photos
  const h = R.makeHike(R.parseGpx(gpx([[45, 6, 1, T0], [45 + KM, 6.001, 2, T0 + 900000], [45 + 2 * KM, 6, 3, T0 + 3600000]])));
  const a = R.timeLine(h.line, [], 0); assert(a.sure); const w = R.whereAt(a.track, T0 + 450000); assert(Math.abs(w.lat - 45 - KM / 2) < 1e-4, 'photo sans GPS, placée par son heure'); assert.equal(R.whereAt(a.track, T0 + 9e6), null);
  const bare = h.line.map(p => [p[0], p[1], p[2], p[3], null]), b = R.timeLine(bare, [{ lat: 45 + KM * 0.5, lon: 6.0005, t: T0 }, { lat: 45 + KM * 1.5, lon: 6.0005, t: T0 + 2000000 }], 0);
  assert(b.sure && Math.abs(b.track[1][2] - T0 - 1000000) < 20000, 'heure déduite ' + (b.track[1][2] - T0)); assert.equal(R.timeLine(bare, [], T0).sure, false);
  const st = R.hikeStops({ ...h, up: 200, top: { lat: 45 + 2 * KM, lon: 6, ele: 2143 } }, [{ id: 1, title: 'Lac Blanc', desc: '', lat: 45 + KM, lon: 6.003, score: 50 }, { id: 'osm-n1', title: 'Lac blanc', desc: 'Lac', lat: 45 + KM, lon: 6.0031, score: 40 }, { id: 3, title: 'Loin', desc: '', lat: 45 + KM, lon: 6.02, score: 99 }], 20);
  assert.deepEqual(st.map(s => s.title), ['Lac Blanc', 'Point haut du circuit']); assert(st[0].reach > 150 && /^km 1,0/.test(st[0].why)); assert(/2 143 m/.test(st[1].desc));
  assert.equal(nearby({ lat: 45 + KM, lon: 6.0008, acc: 10 }, st, new Set(), 'pied').id, 1, 'annoncé depuis le sentier');
  const o = R.osmPois({ elements: [{ type: 'node', id: 5, lat: 1, lon: 2, tags: { name: 'Pic', natural: 'peak', ele: '2143' } }, { type: 'way', id: 6, center: { lat: 1, lon: 2 }, tags: { name: 'Refuge', tourism: 'alpine_hut' } }, { type: 'node', id: 7, lat: 1, lon: 1, tags: { natural: 'peak' } }] }); assert.deepEqual(o.map(p => p.id + p.desc), ['osm-n5Sommet, 2 143 m', 'osm-w6Refuge']);
  assert.match(R.osmQuery(h.line), /around:350,45\.0000,6\.0000/);
  assert.equal(journal([], [{ id: 1, lat: 45, lon: 6 }, { id: 2, lat: 45.001, lon: 6 }], { near: 200, name: () => 'Km 1' }).map(s => s.title + s.photos.length).join(), 'Km 12');
}
{ // EXIF, petit et gros boutien
  for (const le of [true, false]) {
    const v = new DataView(new ArrayBuffer(400)), s = (o, t) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0))), B = 12, u16 = (o, x) => v.setUint16(B + o, x, le), u32 = (o, x) => v.setUint32(B + o, x, le);
    v.setUint16(0, 0xffd8); s(6, 'Exif\0\0'); s(B, le ? 'II' : 'MM'); u16(2, 42); u32(4, 8);
    const ent = (o, tag, type, n, val) => { u16(o, tag); u16(o + 2, type); u32(o + 4, n); if (typeof val === 'string') s(B + o + 8, val); else u32(o + 8, val); };
    u16(8, 2); ent(10, 0x8769, 4, 1, 50); ent(22, 0x8825, 4, 1, 90);
    u16(50, 2); ent(52, 0x9003, 2, 20, 200); ent(64, 0x9011, 2, 7, 230); s(B + 200, '2025:07:14 10:30:00\0'); s(B + 230, '+02:00\0');
    u16(90, 4); ent(92, 1, 2, 2, 'N\0'); ent(104, 2, 5, 3, 250); ent(116, 3, 2, 2, 'W\0'); ent(128, 4, 5, 3, 280); [[45, 1], [30, 1], [3600, 100]].forEach(([a, b], i) => { u32(250 + i * 8, a); u32(254 + i * 8, b); }); [[6, 1], [15, 1], [0, 1]].forEach(([a, b], i) => { u32(280 + i * 8, a); u32(284 + i * 8, b); });
    const x = R.readExif(v.buffer); assert.equal(x.t, Date.UTC(2025, 6, 14, 8, 30)); assert(Math.abs(x.lat - 45.51) < 1e-9 && x.lon === -6.25, JSON.stringify(x));
  }
  assert.deepEqual(R.readExif(new ArrayBuffer(3)), { t: null, lat: null, lon: null }); assert.deepEqual(R.readExif(new TextEncoder().encode('Exif\0\0II*\0' + 'z'.repeat(40)).buffer), { t: null, lat: null, lon: null });
}
console.log('ok');
