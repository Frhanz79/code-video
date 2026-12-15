(function () {
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, x) => a + (b - a) * x;
const prog = (t, a, b) => clamp((t - a) / ((b - a) || 1e-9));
const easeIn = p => p * p * p;
const easeOut = p => 1 - Math.pow(1 - p, 3);
const easeInOut = p => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);
const rnd = (i, k = 0) => { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s); };
window.makeHelpers = function (ctx) {
return {
TAU: Math.PI * 2, clamp, lerp, prog, easeIn, easeOut, easeInOut, rnd,
fitImage(img, x, y, w, h, cover) {
if (!img || !img.naturalWidth) return;
const r = (cover ? Math.max : Math.min)(w / img.naturalWidth, h / img.naturalHeight);
const iw = img.naturalWidth * r, ih = img.naturalHeight * r;
ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
ctx.drawImage(img, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih);
ctx.restore();
},
wrapText(text, maxW) {
const words = String(text).split(/\s+/).filter(Boolean);
const lines = [];
let cur = '';
for (const w of words) {
const test = cur ? cur + ' ' + w : w;
if (cur && ctx.measureText(test).width > maxW) { lines.push(cur); cur = w; } else cur = test;
}
if (cur) lines.push(cur);
return lines;
},
};
};
const CAP_KEY = 'codevideo.captions';
let caps = [];
function splitWords(text, start, end) {
const ws = text.split(' ').filter(Boolean);
const weights = ws.map(w => w.length + 1);
const total = weights.reduce((a, b) => a + b, 0) || 1;
let acc = 0;
return ws.map((w, i) => {
const s = start + (end - start) * acc / total;
acc += weights[i];
return { w, start: s, end: start + (end - start) * acc / total };
});
}
function normalize(list) {
return (list || [])
.filter(s => s && isFinite(s.start) && isFinite(s.end) && +s.end > +s.start && String(s.text || '').trim())
.map(s => {
const start = +s.start, end = +s.end;
const text = String(s.text).trim().replace(/\s+/g, ' ');
let words = (s.words || [])
.map(w => ({ w: String(w.w || '').trim(), start: +w.start, end: +w.end }))
.filter(w => w.w && isFinite(w.start) && isFinite(w.end) && w.end >= w.start);
if (!words.length) words = splitWords(text, start, end);
return { start, end, text, words };
})
.sort((a, b) => a.start - b.start);
}
function fromTranscript(d) {
const segs = (d.segments || []).map(s => ({ start: s.start, end: s.end, text: s.text, words: [] }));
if (!segs.length && d.text && d.duration) segs.push({ start: 0, end: d.duration, text: d.text, words: [] });
(d.words || []).forEach(w => {
const mid = (+w.start + +w.end) / 2;
const s = segs.find(x => mid >= x.start && mid <= x.end);
if (s) s.words.push(w);
});
return normalize(segs);
}
function parseSrt(text) {
const toSec = (h, m, s, ms) => (+h) * 3600 + (+m) * 60 + (+s) + (+String(ms).padEnd(3, '0').slice(0, 3)) / 1000;
const out = [];
String(text).replace(/\r/g, '').replace(/^\uFEFF/, '').trim().split(/\n{2,}/).forEach(block => {
const lines = block.split('\n');
const i = lines.findIndex(l => l.includes('-->'));
if (i < 0) return;
const m = lines[i].match(/(\d+):(\d+):(\d+)[,.](\d+)\s*-->\s*(\d+):(\d+):(\d+)[,.](\d+)/);
if (!m) return;
out.push({
start: toSec(m[1], m[2], m[3], m[4]),
end: toSec(m[5], m[6], m[7], m[8]),
text: lines.slice(i + 1).join(' ').replace(/<[^>]+>/g, '').trim(),
});
});
return normalize(out);
}
try { caps = normalize(JSON.parse(localStorage.getItem(CAP_KEY) || '[]')); } catch { caps = []; }
function setCaps(list) {
caps = list;
try { localStorage.setItem(CAP_KEY, JSON.stringify(caps)); } catch {}
refreshCapInfo();
}
window.getCaptions = () => caps;
window.captionAt = function (t) {
if (!caps.length) return NO_CAPTION;
let i = -1;
for (let k = 0; k < caps.length; k++) {
if (t >= caps[k].start && t < caps[k].end) { i = k; break; }
if (caps[k].start > t) break;
}
if (i < 0) return NO_CAPTION;
const s = caps[i];
const dur = s.end - s.start;
const fade = Math.min(0.15, dur / 3);
let word = -1;
const words = s.words.map((w, k) => {
const on = t >= w.start, now = on && t < w.end;
if (now) word = k;
return { w: w.w, start: w.start, end: w.end, p: clamp((t - w.start) / Math.max(0.001, w.end - w.start)), on, now };
});
return {
active: true, text: s.text, index: i, start: s.start, end: s.end,
p: clamp((t - s.start) / dur), a: clamp(Math.min((t - s.start) / fade, (s.end - t) / fade)),
words, word,
};
};
const capCard = document.createElement('div');
capCard.className = 'card';
capCard.id = 'capCard';
capCard.innerHTML = `
<div class="card-head">
<div class="card-title"><i class="fa-solid fa-closed-captioning"></i> Kapsyen untuk composition</div>
</div>
<p class="note">Kapsyen yang dimuat tersedia di kode sebagai <code>C</code> (kapsyen aktif) dan <code>captions</code> (semua segmen). Pilih template Kapsyen di tab Editor untuk contohnya.</p>
<div class="note" id="capInfo"></div>
<div class="row-actions">
<button class="btn outlined" id="capImport"><i class="fa-solid fa-file-import"></i> Impor .srt</button>
<button class="btn outlined" id="capClear"><i class="fa-solid fa-trash"></i> Hapus</button>
</div>
<input type="file" id="capFile" accept=".srt,text/plain" hidden>`;
const txAnchor = $('txFile') && $('txFile').closest('.card');
if (txAnchor) txAnchor.after(capCard); else $('page-render').appendChild(capCard);
function refreshCapInfo() {
let msg;
if (!caps.length) {
msg = 'Belum ada kapsyen. Transkripsi audio lalu tekan "Pakai sebagai kapsyen", atau impor file .srt.';
} else {
const words = caps.reduce((n, s) => n + s.words.length, 0);
const last = caps[caps.length - 1].end;
msg = `${caps.length} segmen, ${words} kata, sampai ${last.toFixed(1)} detik.`;
if (last > state.dur + 0.05) msg += ` Durasi video ${state.dur} detik lebih pendek, jadi kapsyen setelah itu tidak tampil. Ubah durasi atau config.`;
}
$('capInfo').textContent = msg;
$('capClear').disabled = !caps.length;
}
if ($('txUseCap')) {
$('txUseCap').onclick = () => {
const d = window.getLastTranscript && window.getLastTranscript();
if (!d) return;
const list = fromTranscript(d);
if (!list.length) return toast('Tidak ada segmen yang bisa dijadikan kapsyen', 'warn', 'closed-captioning');
setCaps(list);
toast(`Kapsyen dimuat: ${list.length} segmen`, 'success', 'closed-captioning');
};
}
$('capImport').onclick = () => $('capFile').click();
$('capFile').onchange = async e => {
const f = e.target.files[0];
e.target.value = '';
if (!f) return;
if (f.size > 2 * 1024 * 1024) return toast('File SRT terlalu besar (maks 2 MB)', 'error');
const list = parseSrt(await f.text());
if (!list.length) return toast('Tidak ada kapsyen yang terbaca. Pastikan formatnya .srt', 'error');
setCaps(list);
toast(`Kapsyen diimpor: ${list.length} segmen`, 'success', 'file-import');
};
$('capClear').onclick = async () => {
if (!caps.length) return;
const ok = await confirmBox('Hapus kapsyen?', 'Kapsyen yang dimuat akan dihapus. Hasil transkripsi di atas tidak ikut terhapus.', { icon: 'trash', kind: 'danger', okText: 'Hapus', okClass: 'danger' });
if (!ok) return;
setCaps([]);
toast('Kapsyen dihapus', 'warn', 'trash');
};
refreshCapInfo();
const _showTab = window.showTab;
window.showTab = function (name) {
const r = _showTab.apply(this, arguments);
if (name === 'render') refreshCapInfo();
return r;
};
function stripCode(src) {
let out = '', i = 0, st = 'code', q = '';
const stack = [];
const n = src.length;
while (i < n) {
const c = src[i], d = src[i + 1];
if (st === 'code') {
if (c === '/' && d === '/') { st = 'line'; out += '  '; i += 2; continue; }
if (c === '/' && d === '*') { st = 'block'; out += '  '; i += 2; continue; }
if (c === '"' || c === "'" || c === '`') { st = 'str'; q = c; out += c; i++; continue; }
if (stack.length) {
if (c === '{') stack[stack.length - 1]++;
else if (c === '}') {
if (stack[stack.length - 1] === 0) { stack.pop(); st = 'str'; q = '`'; out += ' '; i++; continue; }
stack[stack.length - 1]--;
}
}
out += c; i++; continue;
}
if (st === 'line') { if (c === '\n') { st = 'code'; out += '\n'; } else out += ' '; i++; continue; }
if (st === 'block') {
if (c === '*' && d === '/') { st = 'code'; out += '  '; i += 2; continue; }
out += c === '\n' ? '\n' : ' '; i++; continue;
}
if (c === '\\') { out += ' ' + (d === '\n' ? '\n' : ' '); i += 2; continue; }
if (q === '`' && c === '$' && d === '{') { stack.push(0); st = 'code'; out += '  '; i += 2; continue; }
if (c === q) { st = 'code'; out += c; i++; continue; }
if (c === '\n') { if (q !== '`') st = 'code'; out += '\n'; i++; continue; }
out += ' '; i++;
}
return out;
}
const lineOf = (src, idx) => src.slice(0, Math.max(0, idx)).split('\n').length;
const RULES = [
{ re: /\bMath\s*\.\s*random\b/, level: 'error', msg: 'Math.random() membuat hasil render berbeda tiap frame. Pakai rnd(i, k) yang berbasis seed.' },
{ re: /\bDate\s*\.\s*now\b|\bnew\s+Date\b|\bperformance\s*\.\s*now\b/, level: 'error', msg: 'Date/performance.now() tidak boleh dipakai. Animasi hanya boleh bergantung pada t.' },
{ re: /\bfetch\s*\(|\bXMLHttpRequest\b|\bWebSocket\b/, level: 'error', msg: 'Permintaan jaringan tidak diizinkan di composition.' },
{ re: /\brequire\s*\(|(^|[^.\w$])import(?![\w$])\s*(\(|[\w{*])/, level: 'error', msg: 'import/require tidak didukung. Kode ini hanya berupa body fungsi.' },
{ re: /\bAudioContext\b|\bwebkitAudioContext\b|\bnew\s+Audio\s*\(/, level: 'error', msg: 'Kode audio tidak didukung. Pakai blok /* timeline [...] */ untuk efek suara.' },
{ re: /\bnew\s+Image\s*\(/, level: 'error', msg: 'new Image() tidak bisa dirender. Deklarasikan prop bertipe image lalu pakai P.nama.' },
{ re: /\bdocument\s*\.|\bwindow\s*\.|\blocalStorage\b|\bsessionStorage\b|\bnavigator\s*\./, level: 'error', msg: 'Akses DOM/browser tidak diizinkan di composition.' },
{ re: /\bsetTimeout\s*\(|\bsetInterval\s*\(|\brequestAnimationFrame\s*\(/, level: 'error', msg: 'Timer/animasi asinkron tidak jalan saat render. Hitung semuanya dari t.' },
{ re: /\beval\s*\(|\bnew\s+Function\s*\(/, level: 'error', msg: 'eval/new Function tidak boleh dipakai.' },
];
const PROP_TYPES = ['text', 'color', 'range', 'number', 'checkbox', 'image'];
const CFG_KEYS = ['durasi', 'rasio', 'resolusi', 'kualitas', 'fps', 'loopAudio', 'volUtama', 'volEfek'];
function findBlock(code, name, needSpace) {
const re = new RegExp('\\/\\*\\s*' + name + (needSpace ? '(?=[\\s{])' : '') + '([\\s\\S]*?)\\*\\/');
const m = code.match(re);
if (!m) return null;
return { json: m[1], start: m.index + m[0].length - 2 - m[1].length, line: lineOf(code, m.index) };
}
function parseBlock(code, blk, label, issues) {
try { return JSON.parse(blk.json); }
catch (e) {
const pm = /position (\d+)/.exec(e.message);
const line = pm ? lineOf(code, blk.start + (+pm[1])) : blk.line;
issues.push({ level: 'error', line, msg: `Blok ${label} bukan JSON valid: ${e.message}. Cek koma, tanda kutip ganda, dan kurung.` });
return undefined;
}
}
function lintStatic(code, effDur) {
const issues = [];
const stripped = stripCode(code);
const lines = stripped.split('\n');
RULES.forEach(rule => {
const hits = [];
lines.forEach((ln, i) => { if (rule.re.test(ln)) hits.push(i + 1); });
if (hits.length) issues.push({ level: rule.level, line: hits[0], lines: hits, msg: rule.msg });
});
const wrap = stripped.match(/(?:^|\n)\s*(?:async\s+)?function\s+(render|draw|frame|main|animate|update)\s*\(/);
if (wrap) {
const calls = (stripped.match(new RegExp('\\b' + wrap[1] + '\\s*\\(', 'g')) || []).length;
if (calls < 2) issues.push({ level: 'error', line: lineOf(stripped, wrap.index), msg: `Fungsi ${wrap[1]}() didefinisikan tetapi tidak pernah dipanggil, jadi frame akan kosong. Kode harus berupa body fungsi, bukan function ${wrap[1]}() { ... }.` });
}
if (!/\b(fillRect|clearRect)\s*\(\s*0\s*,\s*0\s*,\s*W\s*,\s*H\s*\)/.test(stripped) && !/\bdrawImage\s*\([^)]*,\s*0\s*,\s*0\s*,\s*W\s*,\s*H\s*\)/.test(stripped)) {
issues.push({ level: 'warn', msg: 'Tidak ada ctx.fillRect(0, 0, W, H). Tanpa itu frame sebelumnya bisa menumpuk. Mulai tiap frame dengan latar penuh.' });
}
const saves = (stripped.match(/\.save\s*\(\s*\)/g) || []).length;
const restores = (stripped.match(/\.restore\s*\(\s*\)/g) || []).length;
if (saves !== restores) issues.push({ level: 'warn', msg: `ctx.save() muncul ${saves} kali tetapi ctx.restore() ${restores} kali. Ketidakseimbangan membuat state canvas bocor antar frame.` });
let propKeys = null;
const pb = findBlock(code, 'props', false);
if (pb) {
const arr = parseBlock(code, pb, 'props', issues);
if (arr !== undefined) {
if (!Array.isArray(arr)) issues.push({ level: 'error', line: pb.line, msg: 'Blok props harus berupa array [ ... ].' });
else {
propKeys = new Set();
arr.forEach((it, i) => {
const tag = `Props item ke-${i + 1}`;
if (!it || typeof it !== 'object') return issues.push({ level: 'error', line: pb.line, msg: `${tag} bukan objek.` });
if (typeof it.key !== 'string' || !/^[A-Za-z_$][\w$]*$/.test(it.key)) issues.push({ level: 'error', line: pb.line, msg: `${tag}: "key" harus nama variabel yang valid.` });
else if (propKeys.has(it.key)) issues.push({ level: 'error', line: pb.line, msg: `Key props "${it.key}" dipakai dua kali. Nilai yang satu menimpa yang lain.` });
else propKeys.add(it.key);
if (!PROP_TYPES.includes(it.type)) issues.push({ level: 'error', line: pb.line, msg: `${tag} ("${it.key}"): type harus salah satu dari ${PROP_TYPES.join(', ')}.` });
if (!('value' in it)) issues.push({ level: 'error', line: pb.line, msg: `${tag} ("${it.key}"): "value" wajib ada (boleh "" untuk image).` });
if (it.type === 'range' && !(isFinite(it.min) && isFinite(it.max))) issues.push({ level: 'error', line: pb.line, msg: `Props "${it.key}" bertipe range butuh min dan max berupa angka.` });
});
}
}
}
if (propKeys) {
if (!/\bP\b(?!\s*[.\[])/.test(stripped)) {
const used = new Set();
let m; const re = /\bP\s*\.\s*([A-Za-z_$][\w$]*)/g;
while ((m = re.exec(stripped))) used.add(m[1]);
const unknown = [...used].filter(k => !propKeys.has(k));
if (unknown.length) issues.push({ level: 'warn', msg: `Kode memakai ${unknown.map(k => 'P.' + k).join(', ')} tetapi tidak dideklarasikan di blok props. Nilainya akan undefined.` });
}
} else if (!pb && /\bP\s*\.\s*[A-Za-z_$]/.test(stripped)) {
issues.push({ level: 'warn', msg: 'Kode memakai P.xxx tetapi tidak ada blok /* props [...] */.' });
}
const cb = findBlock(code, 'config', true);
if (cb) {
const cfg = parseBlock(code, cb, 'config', issues);
if (cfg !== undefined) {
if (!cfg || typeof cfg !== 'object' || Array.isArray(cfg)) issues.push({ level: 'error', line: cb.line, msg: 'Blok config harus berupa objek { ... }.' });
else {
Object.keys(cfg).forEach(k => { if (!CFG_KEYS.includes(k)) issues.push({ level: 'warn', line: cb.line, msg: `Config: kunci tidak dikenal "${k}".` }); });
if (cfg.durasi !== undefined && !(+cfg.durasi > 0)) issues.push({ level: 'error', line: cb.line, msg: 'Config: durasi harus angka lebih dari 0.' });
if (cfg.rasio !== undefined && !['1:1', '16:9', '9:16', '4:5'].includes(cfg.rasio)) issues.push({ level: 'error', line: cb.line, msg: 'Config: rasio harus 1:1, 16:9, 9:16, atau 4:5.' });
if (cfg.resolusi !== undefined && ![480, 720, 1080, 1440, 2160].includes(+cfg.resolusi)) issues.push({ level: 'error', line: cb.line, msg: 'Config: resolusi harus 480, 720, 1080, 1440, atau 2160.' });
if (cfg.kualitas !== undefined && !['low', 'medium', 'high', 'ultra'].includes(cfg.kualitas)) issues.push({ level: 'error', line: cb.line, msg: 'Config: kualitas harus low, medium, high, atau ultra.' });
if (cfg.fps !== undefined && !(Number.isInteger(+cfg.fps) && +cfg.fps >= 1 && +cfg.fps <= 120)) issues.push({ level: 'error', line: cb.line, msg: 'Config: fps harus bilangan bulat 1 sampai 120.' });
['volUtama', 'volEfek'].forEach(k => { if (cfg[k] !== undefined && !(+cfg[k] >= 0 && +cfg[k] <= 2)) issues.push({ level: 'error', line: cb.line, msg: `Config: ${k} harus 0 sampai 2.` }); });
if (cfg.loopAudio !== undefined && typeof cfg.loopAudio !== 'boolean') issues.push({ level: 'error', line: cb.line, msg: 'Config: loopAudio harus true atau false.' });
}
}
}
const tb = findBlock(code, 'timeline', false);
if (tb) {
const tl = parseBlock(code, tb, 'timeline', issues);
if (tl !== undefined) {
if (!Array.isArray(tl)) issues.push({ level: 'error', line: tb.line, msg: 'Blok timeline harus berupa array [ ... ].' });
else {
const names = window.SFX_NAMES;
const unknown = new Set();
let late = 0;
tl.forEach((ev, i) => {
if (!ev || typeof ev.t !== 'number' || !(ev.t >= 0)) return issues.push({ level: 'error', line: tb.line, msg: `Timeline event ke-${i + 1}: "t" harus angka dan tidak negatif.` });
if (typeof ev.n !== 'string') return issues.push({ level: 'error', line: tb.line, msg: `Timeline event ke-${i + 1}: "n" (nama efek) wajib berupa teks.` });
if (names && !names.has(ev.n)) unknown.add(ev.n);
if (ev.v !== undefined && typeof ev.v !== 'number') issues.push({ level: 'error', line: tb.line, msg: `Timeline event ke-${i + 1}: "v" harus angka 0 sampai 2.` });
if (ev.t >= effDur) late++;
});
if (unknown.size) issues.push({ level: 'error', line: tb.line, msg: `Nama efek tidak ada: ${[...unknown].map(n => '"' + n + '"').join(', ')}. Cari nama yang benar di Render > Efek suara > Katalog efek.` });
if (late) issues.push({ level: 'warn', line: tb.line, msg: `${late} efek ada di luar durasi video (${effDur} detik) dan akan diabaikan.` });
}
}
}
return issues;
}
function lintDynamic(code, effDur) {
const issues = [];
let fn;
try { fn = window.compile(code); }
catch (e) { return [{ level: 'error', msg: 'Error sintaks: ' + e.message }]; }
const d = dims();
const sc = 160 / Math.max(d.W, d.H);
const W = Math.max(2, Math.round(d.W * sc / 2) * 2), H = Math.max(2, Math.round(d.H * sc / 2) * 2);
const c = document.createElement('canvas');
c.width = W; c.height = H;
const g = c.getContext('2d', { willReadFrequently: true });
const props = { ...propValues };
const draw = t => { g.setTransform(1, 0, 0, 1, 0, 0); fn(g, t, W, H, effDur, props); };
const hash = () => {
const px = g.getImageData(0, 0, W, H).data;
let h = 0;
for (let i = 0; i < px.length; i += 28) h = (h * 31 + px[i] + px[i + 1] * 3 + px[i + 2] * 7 + px[i + 3] * 13) | 0;
return h;
};
const flat = () => {
const px = g.getImageData(0, 0, W, H).data;
for (let i = 4; i < px.length; i += 4) {
if (px[i] !== px[0] || px[i + 1] !== px[1] || px[i + 2] !== px[2] || px[i + 3] !== px[3]) return false;
}
return true;
};
const t0 = effDur * 0.37, t1 = effDur * 0.8;
try {
[0, t0, t1, effDur * 0.999].forEach(draw);
} catch (e) {
issues.push({ level: 'error', msg: `Error saat dijalankan: ${e.name}: ${e.message}` });
return issues;
}
try {
const clear = () => { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H); };
clear(); draw(t0); const h1 = hash(); const empty = flat();
clear(); draw(t1); draw(t0); const h2 = hash();
if (h1 !== h2) issues.push({ level: 'warn', msg: `Gambar untuk t yang sama (${t0.toFixed(2)} dtk) berbeda saat dirender ulang. Kemungkinan kode bergantung pada frame sebelumnya, angka acak, atau waktu nyata. Render akan sulit diprediksi.` });
if (empty) issues.push({ level: 'warn', msg: `Frame pada ${t0.toFixed(2)} dtk hanya satu warna polos. Pastikan ada yang digambar.` });
} catch {}
return issues;
}
function lintAll(code) {
const cb = findBlock(code, 'config', true);
let effDur = state.dur;
if (cb) { try { const c = JSON.parse(cb.json); if (+c.durasi > 0) effDur = +c.durasi; } catch {} }
const issues = lintStatic(code, effDur);
issues.push(...lintDynamic(code, effDur));
return issues;
}
window.lintCode = lintAll;
function showLint(issues) {
const errs = issues.filter(i => i.level === 'error').length;
const warns = issues.length - errs;
let cls = 'ok', head = 'Tidak ada masalah ditemukan.';
if (errs) { cls = 'bad'; head = `${errs} error${warns ? `, ${warns} peringatan` : ''}`; }
else if (warns) { cls = 'mid'; head = `${warns} peringatan`; }
const items = issues
.sort((a, b) => (a.level === b.level ? 0 : a.level === 'error' ? -1 : 1))
.map(i => {
const where = i.lines ? (i.lines.length > 1 ? `Baris ${i.lines.slice(0, 5).join(', ')}${i.lines.length > 5 ? ', ...' : ''}` : `Baris ${i.lines[0]}`) : (i.line ? `Baris ${i.line}` : '');
return `<div class="lint-item ${i.level}"><i class="fa-solid fa-${i.level === 'error' ? 'circle-xmark' : 'triangle-exclamation'}"></i><div>${esc(i.msg)}${where ? `<span class="ln">${where}</span>` : ''}</div></div>`;
}).join('');
$('lintOut').innerHTML = `<div class="lint-sum ${cls}">${esc(head)}</div>${items ? `<div class="lint-list">${items}</div>` : ''}`;
return { errs, warns };
}
$('lintRun').onclick = () => {
const r = showLint(lintAll($('code').value));
if (!r.errs && !r.warns) toast('Kode lolos pemeriksaan', 'success', 'circle-check');
};
const renderBtn = $('render');
const prevRender = renderBtn.onclick;
renderBtn.onclick = async function (e) {
if (busy) return;
const issues = lintAll($('code').value);
const r = showLint(issues);
if (r.errs) {
const first = issues.filter(i => i.level === 'error').slice(0, 2).map(i => i.msg).join(' | ');
const ok = await confirmBox(
'Ada error di kode',
`${r.errs} error ditemukan. ${first} Render tetap dilanjutkan?`,
{ icon: 'triangle-exclamation', okText: 'Tetap render', okClass: 'danger' }
);
if (!ok) { showTab('editor'); return; }
} else if (r.warns) {
toast(`${r.warns} peringatan di kode. Lihat Editor > Cek kode.`, 'warn', 'triangle-exclamation');
}
return prevRender.call(renderBtn, e);
};
})();
