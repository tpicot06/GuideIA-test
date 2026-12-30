// Fabrication du fichier vidéo sur le téléphone : bande-son, puis encodage.
const RATE = 48000, FPS = 30;
export const VW = 720, VH = 1280;

export const MUSICS = [['aventure', 'Aventure (gr0za)'], ['aucune', 'Juste les bruitages'], ['perso', 'Une musique de mon téléphone…']];
// Bande-son : un vrai morceau (track, en mono) s'il y en a un, et un bruitage à chaque événement du film
export function music(T, events, track = null) {
  const out = new Float32Array(Math.ceil(RATE * T)), hz = m => 440 * 2 ** ((m - 69) / 12), memo = new Map(), PI2 = 2 * Math.PI;
  const wave = (key, d, f) => { if (!memo.has(key)) { const b = new Float32Array(Math.floor(RATE * d)); for (let i = 0; i < b.length; i++) b[i] = f(i / RATE); memo.set(key, b); } return memo.get(key); };
  const add = (t, b, g) => { const o = Math.floor(t * RATE); for (let i = 0; i < b.length && o + i < out.length; i++) out[o + i] += b[i] * g; };
  const pluck = (m, d) => wave(`p${m}/${d}`, d, t => { let v = 0; for (let k = 1; k < 7; k++) v += Math.sin(PI2 * hz(m) * k * t) * Math.exp(-t * (4 + 2.6 * k)) / k ** 1.25; return v * Math.min(1, t * 400) * Math.min(1, (d - t) * 60); });
  if (track) { // reprend au début si le film est plus long, et s'éteint en douceur
    let top = 0; for (const v of track) top = Math.max(top, Math.abs(v)); const g = 0.75 / (top || 1); for (let i = 0; i < out.length; i++) out[i] = track[i % track.length] * g * Math.min(1, (T - i / RATE) / 2);
  }
  for (const [k, t] of events) {
    if (k === 'pop') add(t, wave('pop', 0.11, u => Math.sin(PI2 * (260 * u + 2600 * u * u)) * Math.exp(-u * 24)), 0.4);
    if (!track && k === 'ding') for (const m of [84, 91]) add(t, pluck(m, 0.8), 0.13);
    if (!track && k === 'tada') [72, 76, 79, 84].forEach((m, j) => add(t + j * 0.09, pluck(m, 1.2), 0.22));
  }
  let top = 0; for (let i = 0; i < out.length; i++) { out[i] = Math.tanh(out[i] * 1.1); top = Math.max(top, Math.abs(out[i])); }
  const g = Math.min(3, 0.8 / (top || 1)); for (let i = 0; i < out.length; i++) out[i] *= g;
  return out;
}
// Morceau du téléphone : 4 minutes au plus, en mono
export async function readMusic(file) {
  const O = window.OfflineAudioContext || window.webkitOfflineAudioContext, a = await new O(1, 1, RATE).decodeAudioData(await file.arrayBuffer()), n = Math.min(a.length, RATE * 240), out = new Float32Array(n);
  for (let c = 0; c < a.numberOfChannels; c++) { const d = a.getChannelData(c); for (let i = 0; i < n; i++) out[i] += d[i] / a.numberOfChannels; }
  let end = n; while (end && Math.abs(out[end - 1]) < 0.003) end--; // le silence de fin gênerait la reprise
  if (!end) throw new Error('vide'); return out.subarray(0, end);
}
export function wav(s) { // pour l'écoute d'un extrait
  const v = new DataView(new ArrayBuffer(44 + s.length * 2)), w = (o, t) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); v.setUint32(4, 36 + s.length * 2, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, RATE, true); v.setUint32(28, RATE * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, s.length * 2, true);
  for (let i = 0; i < s.length; i++) v.setInt16(44 + i * 2, s[i] * 32767, true); return new Blob([v], { type: 'audio/wav' });
}

// Son AAC, lu partout : encodeur fourni avec l'application, car celui des téléphones manque ou reste muet
async function aacTrack(sound, signal) {
  const w = new Worker(new URL('./vendor/aac.worker.js', import.meta.url)), wait = new Map(); let id = 0, fail = null;
  const drop = e => { fail = e; for (const p of wait.values()) p.ko(e); wait.clear(); };
  w.onmessage = ({ data: m }) => { const p = wait.get(m.id); wait.delete(m.id); m.success ? p?.ok(m.data) : p?.ko(m.error || new Error('Son illisible.')); };
  w.onerror = e => drop(new Error(e.message || 'Encodeur de son indisponible.'));
  const timer = setTimeout(() => drop(new Error('Encodeur de son trop lent.')), 60000);
  const ask = (type, data, move = []) => new Promise((ok, ko) => { if (fail) return ko(fail); wait.set(++id, { ok, ko }); w.postMessage({ id, command: { type, data } }, move); });
  try {
    const { ctx, frameSize, extradata } = await ask('init', { numberOfChannels: 1, sampleRate: RATE, bitrate: 128000 }), jobs = [];
    for (let i = 0; i < sound.length; i += frameSize) { const d = new Float32Array(frameSize); d.set(sound.subarray(i, i + frameSize)); jobs.push(ask('encode', { ctx, audioData: d.buffer, timestamp: i }, [d.buffer])); }
    jobs.push(ask('flush', { ctx })); const packets = (await Promise.all(jobs)).flatMap(r => r.packets); stopIf(signal);
    if (!packets.length) throw new Error('Son vide.');
    return { packets, meta: { decoderConfig: { codec: 'mp4a.40.2', numberOfChannels: 1, sampleRate: RATE, description: new Uint8Array(extradata) } } };
  } finally { clearTimeout(timer); w.terminate(); }
}

const canEncode = async (E, list) => { if (E) for (const c of list) try { if ((await E.isConfigSupported(c)).supported) return c; } catch {} return null; };
const stopIf = signal => { if (signal?.aborted) throw new DOMException('Annulé', 'AbortError'); };

// Image par image, plus vite que la lecture
async function fast(film, canvas, sound, vcfg, acfg, progress, signal, aac) {
  const { Muxer, ArrayBufferTarget } = await import('./vendor/mp4-muxer.js'), x = canvas.getContext('2d', { alpha: false }), target = new ArrayBufferTarget(); let bad = null;
  const mux = new Muxer({ target, fastStart: 'in-memory', video: { codec: vcfg.codec.startsWith('avc') ? 'avc' : 'vp9', width: VW, height: VH, frameRate: FPS }, ...((aac || acfg) && { audio: { codec: acfg?.codec === 'opus' ? 'opus' : 'aac', numberOfChannels: 1, sampleRate: RATE } }) });
  const v = new VideoEncoder({ output: (c, m) => mux.addVideoChunk(c, m), error: e => bad = e }); let a = null;
  try {
    v.configure(vcfg); const n = Math.floor(film.T * FPS);
    for (let i = 0; i < n; i++) {
      stopIf(signal); if (bad) throw bad;
      film.draw(x, i / FPS, VW / 1080);
      const f = new VideoFrame(canvas, { timestamp: Math.round(i * 1e6 / FPS), duration: Math.round(1e6 / FPS) }); v.encode(f, { keyFrame: i % 60 === 0 }); f.close();
      const t0 = performance.now(); while (v.encodeQueueSize > 3 && !bad) { if (performance.now() - t0 > 15000) throw new Error('Le téléphone ne répond plus.'); await new Promise(r => setTimeout(r, 4)); }
      if (i % 5 === 0) { progress(i / n); await new Promise(r => setTimeout(r)); } // laisse respirer l'écran
    }
    await v.flush();
    if (aac) { const t0 = aac.packets[0].pts; aac.packets.forEach((p, i) => mux.addAudioChunkRaw(new Uint8Array(p.encodedData), 'key', (p.pts - t0) / RATE * 1e6, p.duration / RATE * 1e6, i ? undefined : aac.meta)); }
    else if (acfg) {
      a = new AudioEncoder({ output: (c, m) => mux.addAudioChunk(c, m), error: e => bad = e }); a.configure(acfg);
      for (let i = 0; i < sound.length; i += 4800) { const d = sound.slice(i, i + 4800), q = new AudioData({ format: 'f32-planar', sampleRate: RATE, numberOfFrames: d.length, numberOfChannels: 1, timestamp: Math.round(i / RATE * 1e6), data: d }); a.encode(q); q.close(); }
      await a.flush();
    }
    if (bad) throw bad;
    mux.finalize(); return new Blob([target.buffer], { type: 'video/mp4' });
  } finally { for (const e of [v, a]) if (e && e.state !== 'closed') e.close(); }
}

// Enregistrement en direct : dure le temps du film, pour les téléphones sans encodeur de son
async function live(film, canvas, sound, type, audio, progress, signal) {
  const x = canvas.getContext('2d', { alpha: false }); film.draw(x, 0, VW / 1080);
  await audio.resume(); const stream = canvas.captureStream(FPS), dest = audio.createMediaStreamDestination(), src = audio.createBufferSource(), buf = audio.createBuffer(1, sound.length, RATE);
  buf.copyToChannel(sound, 0); src.buffer = buf; src.connect(dest); stream.addTrack(dest.stream.getAudioTracks()[0]);
  const rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 3e6, audioBitsPerSecond: 128000 }), parts = []; rec.ondataavailable = e => e.data.size && parts.push(e.data);
  try {
    const done = new Promise((ok, ko) => { rec.onstop = ok; rec.onerror = e => ko(e.error || new Error('Enregistrement impossible.')); });
    done.catch(() => {}); rec.start(); src.start(); const t0 = performance.now();
    await new Promise((ok, ko) => { const step = () => { if (signal?.aborted) return ko(new DOMException('Annulé', 'AbortError')); if (document.hidden) return ko(new Error('Gardez GuideIA à l’écran pendant la création de la vidéo.')); const t = (performance.now() - t0) / 1000; film.draw(x, t, VW / 1080); progress(t / film.T); t >= film.T ? ok() : requestAnimationFrame(step); }; step(); });
    rec.stop(); await done; if (!parts.length) throw new Error('Enregistrement vide.'); return new Blob(parts, { type: type.split(';')[0] });
  } finally { if (rec.state !== 'inactive') rec.stop(); stream.getTracks().forEach(t => t.stop()); }
}

// audio : AudioContext créé pendant l'appui sur le bouton (exigé par l'iPhone)
export async function record(film, audio, progress, signal, tune = null) {
  const canvas = document.createElement('canvas'); canvas.width = VW; canvas.height = VH; const sound = music(film.T, film.events, tune);
  const base = /* sous 16 Mo, limite de WhatsApp */ { width: VW, height: VH, bitrate: Math.round(Math.max(8e5, Math.min(2e6, 12.5e6 * 8 / film.T))), framerate: FPS }, vcfg = await canEncode(window.VideoEncoder, ['avc1.4d0028', 'avc1.42001f', 'vp09.00.31.08'].map(codec => ({ codec, ...base })));
  const sounds = l => canEncode(window.AudioEncoder, l.map(codec => ({ codec, sampleRate: RATE, numberOfChannels: 1, bitrate: 128000 }))), track = vcfg && await aacTrack(sound, signal).catch(e => { if (e.name === 'AbortError') throw e; console.warn('Son :', e.message); return null; }), aac = track ? null : await sounds(['mp4a.40.2']);
  const type = window.MediaRecorder && audio && HTMLCanvasElement.prototype.captureStream && ['video/mp4', 'video/webm'].find(t => MediaRecorder.isTypeSupported(t));
  const ways = [vcfg && (track || aac) && (() => fast(film, canvas, sound, vcfg, aac, progress, signal, track)), type === 'video/mp4' && (() => live(film, canvas, sound, type, audio, progress, signal)),
    vcfg && (async () => { film.mute = true; return fast(film, canvas, sound, vcfg, await sounds(['opus']), progress, signal); }), type && type !== 'video/mp4' && (() => live(film, canvas, sound, type, audio, progress, signal))].filter(Boolean);
  let last = new Error('Ce téléphone ne sait pas fabriquer de vidéo.');
  for (const way of ways) try { return await way(); } catch (e) { if (e.name === 'AbortError' || document.hidden) throw e; console.warn('Vidéo, autre méthode :', e.message); last = e; }
  throw last;
}
