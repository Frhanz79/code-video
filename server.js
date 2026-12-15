const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn } = require('child_process');
const PORT = +process.env.PORT || 3000;
const HOST = process.env.HOST || '127.0.0.1';
const ROOT = __dirname;
const PUB = path.join(ROOT, 'public');
const OUT = path.join(ROOT, 'output');
const THUMBS = path.join(OUT, 'thumbs');
const MEDIA = path.join(ROOT, 'media');
const MAX_IMAGE = 15 * 1024 * 1024;
const IMG_MIME = { png: 'image/png', jpg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp' };
const isImgId = s => /^img-\d+\.(png|jpg|gif|webp)$/.test(s || '');
const TMP = path.join(ROOT, 'tmp');
const JOBS_FILE = path.join(ROOT, 'jobs.json');
const HOME = os.homedir();
const STORAGE_ROOT = path.join(HOME, 'storage');
const DEFAULT_DEST = path.join(STORAGE_ROOT, 'shared', 'Movies', 'CodeVideo');
const MAX_W = 3840, MAX_H = 2160;
const MAX_AUDIO = 60 * 1024 * 1024;
const GROQ_LIMIT = 25 * 1024 * 1024;
const GROQ_URL = 'https://api.groq.com/openai/v1/audio/transcriptions';
const GROQ_MODEL = 'whisper-large-v3-turbo';
const FFMPEG_THREADS = 4;
const MIN_FREE = 300 * 1024 * 1024;
const TMP_MAX_AGE = 24 * 3600 * 1000;
fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(THUMBS, { recursive: true });
fs.mkdirSync(MEDIA, { recursive: true });
fs.mkdirSync(TMP, { recursive: true });
const QUALITY = {
low: { preset: 'ultrafast', crf: '28' },
medium: { preset: 'veryfast', crf: '23' },
high: { preset: 'medium', crf: '20' },
ultra: { preset: 'slow', crf: '16' },
};
const MIME = {
'.html': 'text/html; charset=utf-8',
'.css': 'text/css; charset=utf-8',
'.js': 'application/javascript; charset=utf-8',
'.md': 'text/markdown; charset=utf-8',
'.json': 'application/json; charset=utf-8',
'.webmanifest': 'application/manifest+json; charset=utf-8',
'.png': 'image/png',
'.svg': 'image/svg+xml',
'.ico': 'image/x-icon',
};
const isVideoFile = f => /^video-\d+\.mp4$/.test(f);
let jobs = [];
try { jobs = JSON.parse(fs.readFileSync(JOBS_FILE, 'utf8')); } catch {}
function saveJobs() {
try { fs.writeFileSync(JOBS_FILE, JSON.stringify(jobs.slice(0, 30), null, 2)); } catch {}
}
jobs.forEach(j => {
if (j.status === 'running') {
j.status = 'error';
j.error = 'Server dimulai ulang saat render';
j.finishedAt = Date.now();
try { fs.rmSync(path.join(OUT, j.name), { force: true }); } catch {}
}
});
saveJobs();
let session = null;
const STALE_MS = 45000;
setInterval(() => {
if (session && Date.now() - session.lastSeen > STALE_MS) {
failSession('Browser tidak mengirim frame (terputus / layar mati / tab crash)');
}
}, 3000);
function failSession(msg) {
if (!session) return;
const s = session;
session = null;
s.job.status = 'error';
s.job.error = msg;
s.job.finishedAt = Date.now();
saveJobs();
try { s.ff.stdin.destroy(); } catch {}
try { s.ff.kill('SIGKILL'); } catch {}
fs.rm(s.out, { force: true }, () => {});
}
function sniffImage(b) {
if (b.length < 12) return null;
if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'png';
if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg';
if (b.toString('latin1', 0, 4) === 'GIF8') return 'gif';
if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return 'webp';
return null;
}
function json(res, code, obj) {
res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' });
res.end(JSON.stringify(obj));
}
function readBody(req, limit = 80 * 1024 * 1024) {
return new Promise((resolve, reject) => {
const chunks = []; let size = 0;
req.on('data', c => {
size += c.length;
if (size > limit) { req.destroy(); return reject(new Error('body terlalu besar')); }
chunks.push(c);
});
req.on('end', () => resolve(Buffer.concat(chunks)));
req.on('error', reject);
});
}
function safeVideoName(raw) {
const name = path.basename(decodeURIComponent(raw || ''));
return isVideoFile(name) ? name : null;
}
function isAllowedDest(p) {
const r = path.resolve(p);
return r === STORAGE_ROOT || r.startsWith(STORAGE_ROOT + path.sep);
}
function getProbe(file) {
return new Promise(resolve => {
const p = spawn('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]);
let out = '';
p.stdout.on('data', d => out += d);
p.on('close', () => resolve(parseFloat(out) || 0));
p.on('error', () => resolve(0));
});
}
async function storeAudio(buf, ext, displayName) {
const id = `audio-${Date.now()}${ext}`;
const file = path.join(TMP, id);
fs.writeFileSync(file, buf);
const dur = await getProbe(file);
if (!dur) { fs.rm(file, () => {}); return null; }
return { id, duration: dur, name: displayName || id };
}
function dirStats(dir, filter) {
let count = 0, bytes = 0;
try {
for (const f of fs.readdirSync(dir)) {
if (filter && !filter(f)) continue;
try {
const st = fs.statSync(path.join(dir, f));
if (st.isFile()) { count++; bytes += st.size; }
} catch {}
}
} catch {}
return { count, bytes };
}
function removeFiles(dir, filter, olderMs = 0) {
let n = 0, b = 0;
const names = [];
let list = [];
try { list = fs.readdirSync(dir); } catch {}
for (const f of list) {
if (filter && !filter(f)) continue;
const fp = path.join(dir, f);
try {
const st = fs.statSync(fp);
if (!st.isFile()) continue;
if (olderMs && Date.now() - st.mtimeMs < olderMs) continue;
fs.unlinkSync(fp);
n++; b += st.size; names.push(f);
} catch {}
}
return { n, b, names };
}
const thumbPath = name => path.join(THUMBS, name.replace(/\.mp4$/, '.jpg'));
function rmThumb(name) { fs.rm(thumbPath(name), { force: true }, () => {}); }
function forgetVideos(names) {
const set = new Set(names);
jobs = jobs.filter(j => !(j.status === 'done' && set.has(j.name)));
saveJobs();
}
function autoCleanup() {
if (session) return;
removeFiles(TMP, null, TMP_MAX_AGE);
try {
for (const f of fs.readdirSync(THUMBS)) {
const v = f.replace(/\.jpg$/, '.mp4');
if (!fs.existsSync(path.join(OUT, v))) fs.rmSync(path.join(THUMBS, f), { force: true });
}
} catch {}
}
autoCleanup();
setInterval(autoCleanup, 3600 * 1000);
function runFfmpeg(args) {
return new Promise(resolve => {
const p = spawn('ffmpeg', args, { stdio: 'ignore' });
p.on('close', c => resolve(c));
p.on('error', () => resolve(-1));
});
}
let thumbChain = Promise.resolve();
function queueThumb(name) {
const job = thumbChain.then(() => genThumb(name));
thumbChain = job.catch(() => {});
return job;
}
async function genThumb(name) {
const src = path.join(OUT, name);
const out = thumbPath(name);
if (fs.existsSync(out)) return out;
if (!fs.existsSync(src)) return null;
for (const ss of ['1', '0']) {
await runFfmpeg(['-y', '-v', 'error', '-threads', '1', '-ss', ss, '-i', src,
'-frames:v', '1', '-vf', 'scale=480:-2', '-q:v', '6', out]);
try { if (fs.existsSync(out) && fs.statSync(out).size > 0) return out; } catch {}
}
return null;
}
function serveVideo(req, res, file) {
let size;
try { size = fs.statSync(file).size; } catch { return json(res, 404, { error: 'not found' }); }
let start = 0, end = size - 1, status = 200;
const range = req.headers.range;
if (range) {
const m = /^bytes=(\d*)-(\d*)$/.exec(range);
if (!m || (m[1] === '' && m[2] === '')) {
res.writeHead(416, { 'Content-Range': `bytes */${size}` });
return res.end();
}
if (m[1] === '') start = Math.max(0, size - parseInt(m[2], 10));
else {
start = parseInt(m[1], 10);
if (m[2] !== '') end = Math.min(end, parseInt(m[2], 10));
}
if (start >= size || end < start) {
res.writeHead(416, { 'Content-Range': `bytes */${size}` });
return res.end();
}
status = 206;
}
const headers = { 'Content-Type': 'video/mp4', 'Accept-Ranges': 'bytes', 'Content-Length': end - start + 1 };
if (status === 206) headers['Content-Range'] = `bytes ${start}-${end}/${size}`;
res.writeHead(status, headers);
const stream = fs.createReadStream(file, { start, end });
stream.on('error', () => res.destroy());
res.on('close', () => stream.destroy());
stream.pipe(res);
}
function readMeminfo() {
const t = fs.readFileSync('/proc/meminfo', 'utf8');
const g = k => { const m = t.match(new RegExp('^' + k + ':\\s+(\\d+)', 'm')); return m ? +m[1] * 1024 : 0; };
const total = g('MemTotal'), avail = g('MemAvailable');
const swapTotal = g('SwapTotal'), swapFree = g('SwapFree');
return { total, avail, used: total - avail, swapTotal, swapUsed: swapTotal - swapFree };
}
function readTemp() {
try {
const dir = '/sys/class/thermal';
const temps = fs.readdirSync(dir).filter(d => d.startsWith('thermal_zone')).map(d => {
try { return +fs.readFileSync(path.join(dir, d, 'temp'), 'utf8') / 1000; } catch { return NaN; }
}).filter(v => v > 0 && v < 150);
return temps.length ? Math.round(Math.max(...temps)) : null;
} catch { return null; }
}
function readRssOf(pid) {
try {
const t = fs.readFileSync(`/proc/${pid}/status`, 'utf8');
const m = t.match(/VmRSS:\s+(\d+)/);
return m ? +m[1] * 1024 : null;
} catch { return null; }
}
function readDisk() {
try {
const s = fs.statfsSync(OUT);
return { free: s.bavail * s.bsize, total: s.blocks * s.bsize };
} catch { return null; }
}
function volStr(v) {
const n = Math.min(2, Math.max(0, +v));
return (isNaN(n) ? 1 : n).toFixed(2);
}
function buildArgs({ width, height, fps, duration, quality, main, sfx }) {
const q = QUALITY[quality] || QUALITY.medium;
const args = [
'-y',
'-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${width}x${height}`, '-r', String(fps),
'-i', '-',
];
const labels = [], filters = [];
let idx = 1;
if (main) {
if (main.loop) args.push('-stream_loop', '-1');
args.push('-i', main.path);
filters.push(`[${idx}:a]volume=${volStr(main.volume ?? 1)}[m]`);
labels.push('[m]'); idx++;
}
if (sfx) {
args.push('-i', sfx.path);
filters.push(`[${idx}:a]volume=${volStr(sfx.volume ?? 1)}[s]`);
labels.push('[s]'); idx++;
}
if (labels.length === 2) filters.push('[m][s]amix=inputs=2:duration=longest:normalize=0[aout]');
else if (labels.length === 1) filters.push(`${labels[0]}anull[aout]`);
if (labels.length) {
args.push('-filter_complex', filters.join(';'), '-map', '0:v', '-map', '[aout]',
'-c:a', 'aac', '-b:a', '160k');
}
args.push(
'-c:v', 'libx264', '-threads', String(FFMPEG_THREADS),
'-preset', q.preset, '-crf', q.crf,
'-profile:v', 'high', '-pix_fmt', 'yuv420p',
'-t', String(duration),
'-movflags', '+faststart'
);
return args;
}
const server = http.createServer(async (req, res) => {
const url = new URL(req.url, `http://${req.headers.host}`);
const p = url.pathname;
if (req.method === 'GET' && p === '/api/config') {
return json(res, 200, { defaultDest: DEFAULT_DEST, storageReady: fs.existsSync(STORAGE_ROOT) });
}
if (req.method === 'GET' && p === '/api/system') {
let ram = null, swap = null;
try {
const m = readMeminfo();
ram = { total: m.total, avail: m.avail, used: m.used, pct: m.total ? Math.round(m.used / m.total * 100) : 0 };
swap = { total: m.swapTotal, used: m.swapUsed };
} catch {}
const ffRss = session ? readRssOf(session.ff.pid) : null;
return json(res, 200, {
ram, swap,
cores: os.cpus().length,
load: os.loadavg().map(v => +v.toFixed(2)),
temp: readTemp(),
node: { rss: process.memoryUsage().rss },
ffmpeg: ffRss,
disk: readDisk(),
uptime: Math.round(os.uptime()),
render: session ? { frames: session.job.frames, total: session.job.total, name: session.job.name } : null,
});
}
if (req.method === 'GET' && p === '/api/storage') {
return json(res, 200, {
videos: dirStats(OUT, isVideoFile),
thumbs: dirStats(THUMBS),
tmp: dirStats(TMP),
jobs: jobs.length,
disk: readDisk(),
busy: !!session,
});
}
if (req.method === 'POST' && p === '/api/cleanup') {
if (session) return json(res, 409, { error: 'Tunggu render selesai dulu' });
let body;
try { body = JSON.parse((await readBody(req)).toString()); }
catch { return json(res, 400, { error: 'JSON tidak valid' }); }
const target = body.target;
if (!['tmp', 'videos', 'thumbs', 'jobs', 'all'].includes(target)) {
return json(res, 400, { error: 'target tidak valid' });
}
const olderDays = Math.max(0, +body.olderThanDays || 0);
let files = 0, bytes = 0;
const add = r => { files += r.n; bytes += r.b; };
if (target === 'tmp' || target === 'all') add(removeFiles(TMP));
if (target === 'videos' || target === 'all') {
const r = removeFiles(OUT, isVideoFile, olderDays * 86400000);
add(r);
r.names.forEach(rmThumb);
forgetVideos(r.names);
}
if (target === 'thumbs' || target === 'all') add(removeFiles(THUMBS));
if (target === 'jobs' || target === 'all') { jobs = []; saveJobs(); }
return json(res, 200, { ok: true, files, bytes });
}
if (req.method === 'GET' && p === '/api/jobs') {
return json(res, 200, { active: session ? session.job.id : null, jobs: jobs.slice(0, 10) });
}
if (req.method === 'DELETE' && p.startsWith('/api/jobs/')) {
const id = p.slice('/api/jobs/'.length);
if (session && session.job.id === id) return json(res, 409, { error: 'render masih berjalan' });
jobs = jobs.filter(j => j.id !== id);
saveJobs();
return json(res, 200, { ok: true });
}
if (req.method === 'GET' && p === '/api/videos') {
const list = fs.readdirSync(OUT)
.filter(isVideoFile)
.map(f => {
const st = fs.statSync(path.join(OUT, f));
return { name: f, size: st.size, mtime: st.mtimeMs };
})
.sort((a, b) => b.mtime - a.mtime);
return json(res, 200, list);
}
if (req.method === 'GET' && p.startsWith('/api/thumb/')) {
const name = safeVideoName(p.slice('/api/thumb/'.length));
if (!name || !fs.existsSync(path.join(OUT, name))) return json(res, 404, { error: 'not found' });
if (session && !fs.existsSync(thumbPath(name))) return json(res, 503, { error: 'render sedang berjalan' });
const jpg = await queueThumb(name);
if (!jpg) return json(res, 404, { error: 'thumbnail gagal dibuat' });
res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=86400' });
return fs.createReadStream(jpg).pipe(res);
}
if (req.method === 'DELETE' && p.startsWith('/api/videos/')) {
const name = safeVideoName(p.slice('/api/videos/'.length));
if (!name) return json(res, 400, { error: 'nama file tidak valid' });
if (session && session.name === name) return json(res, 409, { error: 'video sedang dirender' });
const file = path.join(OUT, name);
if (!fs.existsSync(file)) return json(res, 404, { error: 'file tidak ditemukan' });
fs.unlinkSync(file);
rmThumb(name);
forgetVideos([name]);
return json(res, 200, { ok: true });
}
if (req.method === 'POST' && /^\/api\/videos\/[^/]+\/move$/.test(p)) {
const name = safeVideoName(p.split('/')[3]);
if (!name) return json(res, 400, { error: 'nama file tidak valid' });
if (session && session.name === name) return json(res, 409, { error: 'video sedang dirender' });
const src = path.join(OUT, name);
if (!fs.existsSync(src)) return json(res, 404, { error: 'file tidak ditemukan' });
if (!fs.existsSync(STORAGE_ROOT)) {
return json(res, 400, { error: 'Akses penyimpanan belum aktif. Jalankan "termux-setup-storage" dulu.' });
}
let body;
try { body = JSON.parse((await readBody(req)).toString()); }
catch { return json(res, 400, { error: 'JSON tidak valid' }); }
const destDir = path.resolve(String(body.dest || DEFAULT_DEST).trim());
if (!isAllowedDest(destDir)) return json(res, 400, { error: `Folder tujuan harus berada di ${STORAGE_ROOT}` });
try {
fs.mkdirSync(destDir, { recursive: true });
const target = path.join(destDir, name);
fs.copyFileSync(src, target);
fs.unlinkSync(src);
rmThumb(name);
forgetVideos([name]);
return json(res, 200, { ok: true, path: target });
} catch (e) {
return json(res, 500, { error: e.message });
}
}
if (req.method === 'GET' && p.startsWith('/output/')) {
const name = safeVideoName(p.slice('/output/'.length));
const file = name && path.join(OUT, name);
if (!file || !fs.existsSync(file)) return json(res, 404, { error: 'not found' });
return serveVideo(req, res, file);
}
if (req.method === 'POST' && p === '/api/audio') {
if (session) return json(res, 409, { error: 'render sedang berjalan' });
const type = req.headers['content-type'] || '';
const rawName = decodeURIComponent(req.headers['x-filename'] || '');
if (!type.startsWith('audio/') && !/\.(mp3|wav|m4a|ogg|aac|flac)$/i.test(rawName)) {
return json(res, 400, { error: 'file harus berupa audio' });
}
if (+req.headers['content-length'] > MAX_AUDIO) return json(res, 400, { error: 'maks 60 MB' });
const buf = await readBody(req, MAX_AUDIO);
const ext = (path.extname(rawName) || '.mp3').toLowerCase().replace(/[^.a-z0-9]/g, '');
const info = await storeAudio(buf, ext, rawName);
if (!info) return json(res, 400, { error: 'audio tidak bisa dibaca' });
return json(res, 200, info);
}
if (req.method === 'POST' && p === '/api/audio-url') {
if (session) return json(res, 409, { error: 'render sedang berjalan' });
let body;
try { body = JSON.parse((await readBody(req)).toString()); }
catch { return json(res, 400, { error: 'JSON tidak valid' }); }
let u;
try { u = new URL(String(body.url || '').trim()); }
catch { return json(res, 400, { error: 'tautan tidak valid' }); }
if (u.protocol !== 'https:' && u.protocol !== 'http:') return json(res, 400, { error: 'hanya http/https' });
const isAudioExt = /\.(mp3|wav|m4a|ogg|aac|flac)$/i.test(u.pathname);
let r;
try { r = await fetch(u, { redirect: 'follow' }); }
catch (e) { return json(res, 502, { error: 'tidak bisa mengunduh: ' + e.message }); }
if (!r.ok) return json(res, 400, { error: `gagal mengunduh (HTTP ${r.status})` });
const ctype = r.headers.get('content-type') || '';
if (!ctype.startsWith('audio/') && !isAudioExt) {
return json(res, 400, { error: 'tautan ini bukan file audio langsung' });
}
if (+r.headers.get('content-length') > MAX_AUDIO) return json(res, 400, { error: 'maks 60 MB' });
const buf = Buffer.from(await r.arrayBuffer());
if (buf.length > MAX_AUDIO) return json(res, 400, { error: 'maks 60 MB' });
const rawName = decodeURIComponent(path.basename(u.pathname)) || 'audio';
const ext = (path.extname(u.pathname) || '.mp3').toLowerCase().replace(/[^.a-z0-9]/g, '') || '.mp3';
const info = await storeAudio(buf, ext, rawName);
if (!info) return json(res, 400, { error: 'audio tidak bisa dibaca' });
return json(res, 200, info);
}
if (req.method === 'POST' && p === '/api/tx-upload') {
const rawName = decodeURIComponent(req.headers['x-filename'] || 'audio');
if (!/\.(mp3|wav|m4a|ogg|aac|flac|webm|mp4)$/i.test(rawName) && !(req.headers['content-type'] || '').startsWith('audio/')) {
return json(res, 400, { error: 'file harus berupa audio' });
}
if (+req.headers['content-length'] > GROQ_LIMIT) {
return json(res, 400, { error: 'file terlalu besar untuk Groq (maks 25 MB)' });
}
const buf = await readBody(req, GROQ_LIMIT + 1024);
if (buf.length > GROQ_LIMIT) return json(res, 400, { error: 'file terlalu besar untuk Groq (maks 25 MB)' });
const ext = (path.extname(rawName) || '.mp3').toLowerCase().replace(/[^.a-z0-9]/g, '') || '.mp3';
const id = `tx-${Date.now()}${ext}`;
fs.writeFileSync(path.join(TMP, id), buf);
const dur = await getProbe(path.join(TMP, id));
if (!dur) { fs.rm(path.join(TMP, id), () => {}); return json(res, 400, { error: 'audio tidak bisa dibaca' }); }
return json(res, 200, { id, duration: dur, name: rawName });
}
if (req.method === 'POST' && p === '/api/audio-delete') {
if (session) return json(res, 409, { error: 'render sedang berjalan' });
let body;
try { body = JSON.parse((await readBody(req)).toString()); }
catch { return json(res, 400, { error: 'JSON tidak valid' }); }
if (!/^(audio|tx)-\d+\.[a-z0-9]+$/.test(body.id || '')) {
return json(res, 400, { error: 'id tidak valid' });
}
fs.rm(path.join(TMP, body.id), { force: true }, () => {});
return json(res, 200, { ok: true });
}
if (req.method === 'POST' && p === '/api/transcribe') {
const key = String(req.headers['x-groq-key'] || '').trim();
if (!/^gsk_[A-Za-z0-9]{10,}$/.test(key)) {
return json(res, 400, { error: 'API key Groq belum diisi atau tidak valid' });
}
let body;
try { body = JSON.parse((await readBody(req)).toString()); }
catch { return json(res, 400, { error: 'JSON tidak valid' }); }
if (!/^(audio|tx)-\d+\.[a-z0-9]+$/.test(body.audioId || '')) {
return json(res, 400, { error: 'audio tidak valid' });
}
const file = path.join(TMP, body.audioId);
if (!fs.existsSync(file)) {
return json(res, 404, { error: 'audio tidak ditemukan. Unggah ulang audio-nya.' });
}
if (fs.statSync(file).size > GROQ_LIMIT) return json(res, 400, { error: 'file terlalu besar untuk Groq (maks 25 MB)' });
const buildForm = withWords => {
const fd = new FormData();
fd.append('file', new Blob([fs.readFileSync(file)]), body.audioId);
fd.append('model', GROQ_MODEL);
fd.append('response_format', 'verbose_json');
fd.append('temperature', '0');
if (withWords) {
fd.append('timestamp_granularities[]', 'word');
fd.append('timestamp_granularities[]', 'segment');
}
if (/^[a-z]{2}$/.test(body.language || '')) fd.append('language', body.language);
return fd;
};
const callGroq = withWords => fetch(GROQ_URL, { method: 'POST', headers: { Authorization: `Bearer ${key}` }, body: buildForm(withWords) });
let r, data;
try {
r = await callGroq(true);
data = await r.json().catch(() => ({}));
if (!r.ok && r.status === 400 && /timestamp/i.test((data.error && data.error.message) || '')) {
r = await callGroq(false);
data = await r.json().catch(() => ({}));
}
} catch (e) {
return json(res, 502, { error: 'tidak bisa terhubung ke Groq: ' + e.message });
}
if (!r.ok) return json(res, r.status, { error: (data.error && data.error.message) || 'gagal dari Groq' });
return json(res, 200, {
text: data.text || '',
language: data.language || null,
duration: data.duration || null,
segments: (data.segments || []).map(s => ({ start: s.start, end: s.end, text: s.text })),
words: (data.words || []).map(w => ({ w: w.word, start: w.start, end: w.end })),
});
}
if (req.method === 'POST' && p === '/api/start') {
if (session) return json(res, 409, { error: 'render lain sedang berjalan' });
let body;
try { body = JSON.parse((await readBody(req)).toString()); }
catch { return json(res, 400, { error: 'JSON tidak valid' }); }
const width = Math.round(+body.width);
const height = Math.round(+body.height);
const fps = +body.fps;
const duration = +body.duration;
if (!width || !height || width > MAX_W || height > MAX_H || width % 2 || height % 2) {
return json(res, 400, { error: `Ukuran tidak valid (maks ${MAX_W}x${MAX_H}, harus genap)` });
}
if (!(fps > 0 && fps <= 120)) return json(res, 400, { error: 'FPS tidak valid' });
if (!(duration > 0)) return json(res, 400, { error: 'durasi tidak valid' });
const dk = readDisk();
if (dk && dk.free < MIN_FREE) {
return json(res, 507, { error: 'Penyimpanan hampir penuh. Hapus data di Setelan > Penyimpanan.' });
}
const resolveAudio = (a, label) => {
if (!a) return { ok: true, path: null };
if (!/^(audio|tx)-\d+\.[a-z0-9]+$/.test(a.id || '')) return { ok: false, error: `${label} tidak valid` };
const ap = path.join(TMP, a.id);
if (!fs.existsSync(ap)) return { ok: false, error: `${label} tidak ditemukan di server. Unggah atau buat ulang.` };
return { ok: true, path: ap };
};
const rm = resolveAudio(body.audio, 'Audio utama');
if (!rm.ok) return json(res, 400, { error: rm.error });
const rs = resolveAudio(body.sfx, 'Audio efek suara');
if (!rs.ok) return json(res, 400, { error: rs.error });
const mainA = rm.path ? { path: rm.path, loop: !!body.audio.loop, volume: body.audio.volume } : null;
const sfxA = rs.path ? { path: rs.path, volume: body.sfx.volume } : null;
const audioName = mainA ? (body.audio.name || 'audio') : null;
const now = new Date();
[rm.path, rs.path].filter(Boolean).forEach(f => { try { fs.utimesSync(f, now, now); } catch {} });
const name = `video-${Date.now()}.mp4`;
const out = path.join(OUT, name);
const id = name.replace('.mp4', '');
const args = buildArgs({ width, height, fps, duration, quality: body.quality, main: mainA, sfx: sfxA });
args.push(out);
const ff = spawn('ffmpeg', args, { stdio: ['pipe', 'ignore', 'pipe'] });
let log = '';
ff.stderr.on('data', d => { log = (log + d).slice(-4000); });
ff.stdin.on('error', () => {});
const job = {
id, name, status: 'running',
width, height, fps, duration,
quality: body.quality || 'medium',
audio: audioName,
frames: 0, total: Math.round(duration * fps),
startedAt: Date.now(), finishedAt: null, error: null,
};
jobs.unshift(job);
saveJobs();
session = {
job, ff, name, out,
lastSeen: Date.now(),
getLog: () => log,
frameBytes: width * height * 4,
};
ff.on('close', () => {
if (session && session.ff === ff) failSession('FFmpeg berhenti: ' + log.slice(-200));
});
ff.on('error', err => {
if (session && session.ff === ff) {
failSession(err.code === 'ENOENT'
? 'FFmpeg tidak ditemukan. Jalankan: pkg install ffmpeg'
: 'FFmpeg gagal dijalankan: ' + err.message);
}
});
return json(res, 200, { ok: true, id, frameBytes: session.frameBytes });
}
if (req.method === 'POST' && p === '/api/batch') {
if (!session) return json(res, 400, { error: 'belum start' });
const count = +req.headers['x-frames'] || 1;
const expected = session.frameBytes * count;
if (+req.headers['content-length'] !== expected) {
return json(res, 400, { error: `ukuran batch salah, harusnya ${expected} byte` });
}
const s = session;
s.lastSeen = Date.now();
let received = 0;
req.on('data', chunk => {
received += chunk.length;
if (!s.ff.stdin.write(chunk)) {
req.pause();
s.ff.stdin.once('drain', () => req.resume());
}
});
req.on('end', () => {
if (session !== s) return json(res, 400, { error: 'render dihentikan' });
if (received !== expected) return json(res, 400, { error: 'batch tidak lengkap' });
s.lastSeen = Date.now();
s.job.frames += count;
json(res, 200, { ok: true, frames: s.job.frames });
});
req.on('error', () => {});
return;
}
if (req.method === 'POST' && p === '/api/finish') {
if (!session) return json(res, 400, { error: 'belum start' });
const s = session;
session = null;
s.ff.stdin.end();
const code = await new Promise(r => s.ff.on('close', r));
if (code !== 0) {
s.job.status = 'error'; s.job.error = s.getLog().slice(-300); s.job.finishedAt = Date.now();
saveJobs();
fs.rm(s.out, { force: true }, () => {});
return json(res, 500, { error: s.getLog() });
}
s.job.status = 'done'; s.job.finishedAt = Date.now(); s.job.file = `/output/${s.name}`;
saveJobs();
return json(res, 200, { file: `/output/${s.name}`, name: s.name });
}
if (req.method === 'POST' && p === '/api/abort') {
if (session) failSession('Dibatalkan pengguna');
return json(res, 200, { ok: true });
}
if (req.method === 'GET' && p === '/api/media') {
const list = fs.readdirSync(MEDIA).filter(isImgId).map(f => {
const st = fs.statSync(path.join(MEDIA, f));
return { id: f, size: st.size, mtime: st.mtimeMs };
}).sort((a, b) => b.mtime - a.mtime);
return json(res, 200, list);
}
if (req.method === 'POST' && p === '/api/media') {
if (+req.headers['content-length'] > MAX_IMAGE) return json(res, 400, { error: 'Gambar maksimal 15 MB' });
let buf;
try { buf = await readBody(req, MAX_IMAGE + 1024); }
catch { try { return json(res, 400, { error: 'Gambar terlalu besar (maks 15 MB)' }); } catch { return; } }
if (buf.length > MAX_IMAGE) return json(res, 400, { error: 'Gambar maksimal 15 MB' });
const ext = sniffImage(buf);
if (!ext) return json(res, 400, { error: 'File bukan gambar yang didukung (PNG, JPEG, WebP, GIF)' });
const dk = readDisk();
if (dk && dk.free < MIN_FREE) return json(res, 507, { error: 'Penyimpanan hampir penuh. Hapus data di Setelan > Penyimpanan.' });
const id = `img-${Date.now()}${String(Math.floor(Math.random() * 1000)).padStart(3, '0')}.${ext}`;
fs.writeFileSync(path.join(MEDIA, id), buf);
return json(res, 200, { id, size: buf.length });
}
if (req.method === 'GET' && p.startsWith('/media/')) {
const id = path.basename(decodeURIComponent(p.slice('/media/'.length)));
const file = path.join(MEDIA, id);
if (!isImgId(id) || !fs.existsSync(file)) return json(res, 404, { error: 'not found' });
res.writeHead(200, {
'Content-Type': IMG_MIME[id.split('.').pop()],
'Content-Length': fs.statSync(file).size,
'Cache-Control': 'public, max-age=31536000, immutable',
'X-Content-Type-Options': 'nosniff',
});
return fs.createReadStream(file).pipe(res);
}
if (req.method === 'POST' && p === '/api/media/clear') {
if (session) return json(res, 409, { error: 'Tunggu render selesai dulu' });
let files = 0, bytes = 0;
for (const f of fs.readdirSync(MEDIA).filter(isImgId)) {
try { const st = fs.statSync(path.join(MEDIA, f)); fs.unlinkSync(path.join(MEDIA, f)); files++; bytes += st.size; } catch {}
}
return json(res, 200, { ok: true, files, bytes });
}
if (req.method === 'DELETE' && p.startsWith('/api/media/')) {
if (session) return json(res, 409, { error: 'Tunggu render selesai dulu' });
const id = path.basename(decodeURIComponent(p.slice('/api/media/'.length)));
if (!isImgId(id)) return json(res, 400, { error: 'id tidak valid' });
fs.rmSync(path.join(MEDIA, id), { force: true });
return json(res, 200, { ok: true });
}
if (req.method === 'GET') {
const rel = p === '/' ? 'index.html' : p.slice(1);
const file = path.join(PUB, path.normalize(rel));
if (file.startsWith(PUB + path.sep) && fs.existsSync(file) && fs.statSync(file).isFile()) {
res.writeHead(200, {
'Content-Type': MIME[path.extname(file)] || 'application/octet-stream',
'Cache-Control': 'no-cache',
});
return fs.createReadStream(file).pipe(res);
}
}
json(res, 404, { error: 'not found' });
});
process.on('uncaughtException', err => console.error('uncaught:', err.message));
process.on('unhandledRejection', err => console.error('rejected:', err && err.message));
server.listen(PORT, HOST, () => {
console.log(`Code → Video berjalan di http://localhost:${PORT}`);
console.log('Buka alamat itu di browser HP kamu (Chrome/Firefox).');
if (HOST !== '127.0.0.1' && HOST !== 'localhost') {
console.log(`PERINGATAN: server terbuka untuk jaringan (${HOST}) dan tidak memakai login.`);
}
});
