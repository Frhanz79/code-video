(function () {
const $ = id => document.getElementById(id);
const NAMES_KEY = 'codevideo.mediaNames';
const MAX_BYTES = 15 * 1024 * 1024;
const BIG_PIXELS = 4096 * 4096;
const mediaUrl = id => '/media/' + encodeURIComponent(id);
const fmtB = b => b >= 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB';
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const names = () => { try { return JSON.parse(localStorage.getItem(NAMES_KEY)) || {}; } catch { return {}; } };
const saveName = (id, n) => { const o = names(); o[id] = n; try { localStorage.setItem(NAMES_KEY, JSON.stringify(o)); } catch {} };
const dropName = id => { const o = names(); delete o[id]; try { localStorage.setItem(NAMES_KEY, JSON.stringify(o)); } catch {} };
const cache = new Map();
const loading = new Map();
function loadImage(id) {
if (!id) return Promise.resolve(null);
if (cache.has(id)) return Promise.resolve(cache.get(id));
if (loading.has(id)) return loading.get(id);
const p = new Promise(res => {
const img = new Image();
img.onload = () => { cache.set(id, img); loading.delete(id); res(img); };
img.onerror = () => { loading.delete(id); res(null); };
img.src = mediaUrl(id);
});
loading.set(id, p);
return p;
}
function imageKeys(code) {
const schema = parseProps(code);
return Array.isArray(schema) ? schema.filter(x => x && x.type === 'image' && x.key).map(x => x.key) : [];
}
async function ensureImages() {
const missing = [];
await Promise.all(imageKeys($('code').value).map(async k => {
const id = propValues[k];
if (!id) return;
if (!(await loadImage(id))) missing.push(k);
}));
return missing;
}
const _compile = window.compile;
window.compile = function (code) {
const fn = _compile(code);
const keys = imageKeys(code);
if (!keys.length) return fn;
return function (ctx, t, W, H, D, P) {
const Q = { ...P };
for (let i = 0; i < keys.length; i++) Q[keys[i]] = cache.get(P[keys[i]]) || null;
return fn(ctx, t, W, H, D, Q);
};
};
function drawThumb(box, img) {
const c = document.createElement('canvas');
const s = 112;
c.width = s; c.height = s;
const g = c.getContext('2d');
const r = Math.min(s / img.naturalWidth, s / img.naturalHeight);
const w = img.naturalWidth * r, h = img.naturalHeight * r;
g.drawImage(img, (s - w) / 2, (s - h) / 2, w, h);
box.innerHTML = '';
box.appendChild(c);
}
function buildImageRow(row, item) {
row.classList.add('img-prop');
row.innerHTML = '';
const label = document.createElement('label');
label.textContent = item.label || item.key;
const ctl = document.createElement('div');
ctl.className = 'img-ctl';
ctl.innerHTML = `
<div class="img-thumb"><i class="fa-regular fa-image"></i></div>
<div class="img-info"><div class="img-name"></div><div class="img-meta"></div></div>
<div class="img-btns">
<button class="btn outlined img-pick" type="button"><i class="fa-solid fa-upload"></i> Unggah</button>
<button class="icon-btn danger img-clear" type="button" title="Lepas gambar"><i class="fa-solid fa-xmark"></i></button>
</div>
<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden>`;
row.appendChild(label);
row.appendChild(ctl);
const thumb = ctl.querySelector('.img-thumb');
const nameEl = ctl.querySelector('.img-name');
const metaEl = ctl.querySelector('.img-meta');
const pick = ctl.querySelector('.img-pick');
const clear = ctl.querySelector('.img-clear');
const file = ctl.querySelector('input[type=file]');
async function refresh() {
const id = propValues[item.key];
if (!id) {
thumb.innerHTML = '<i class="fa-regular fa-image"></i>';
nameEl.textContent = 'Belum ada gambar';
metaEl.textContent = '';
clear.hidden = true;
return;
}
clear.hidden = false;
nameEl.textContent = names()[id] || id;
metaEl.textContent = 'Memuat...';
const img = await loadImage(id);
if (propValues[item.key] !== id) return;
if (!img) {
thumb.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i>';
metaEl.textContent = 'File tidak ditemukan di server. Unggah ulang.';
return;
}
drawThumb(thumb, img);
metaEl.textContent = `${img.naturalWidth}×${img.naturalHeight}`;
}
pick.onclick = () => { if (!busy) file.click(); };
clear.onclick = () => {
if (busy) return;
propValues[item.key] = '';
scheduleDraft();
refresh();
};
file.onchange = async e => {
const f = e.target.files[0];
e.target.value = '';
if (!f) return;
if (f.size > MAX_BYTES) return toast('Gambar maksimal 15 MB', 'error');
if (!/^image\/(png|jpeg|webp|gif)$/.test(f.type) && !/\.(png|jpe?g|webp|gif)$/i.test(f.name)) {
return toast('Format harus PNG, JPEG, WebP, atau GIF', 'error');
}
pick.disabled = true;
metaEl.textContent = 'Mengunggah...';
try {
const r = await fetch('/api/media', {
method: 'POST',
headers: { 'Content-Type': f.type || 'application/octet-stream', 'X-Filename': encodeURIComponent(f.name) },
body: f,
});
const d = await r.json();
if (!r.ok) throw new Error(d.error || 'gagal');
saveName(d.id, f.name);
const img = await loadImage(d.id);
if (!img) throw new Error('gambar tidak bisa dibaca browser');
propValues[item.key] = d.id;
scheduleDraft();
await refresh();
if (img.naturalWidth * img.naturalHeight > BIG_PIXELS) {
toast('Resolusi gambar sangat besar dan bisa memberatkan memori. Disarankan maksimal 4096 px.', 'warn', 'triangle-exclamation');
} else {
toast('Gambar siap dipakai', 'success', 'image');
}
} catch (err) {
toast('Gagal mengunggah: ' + err.message, 'error');
refresh();
} finally {
pick.disabled = false;
}
};
refresh();
}
const _renderPropsGrid = window.renderPropsGrid;
window.renderPropsGrid = function (schema) {
_renderPropsGrid.apply(this, arguments);
if (!Array.isArray(schema)) return;
const rows = $('propsGrid').querySelectorAll(':scope > .prop');
schema.forEach((item, i) => {
if (item && item.type === 'image' && rows[i]) buildImageRow(rows[i], item);
});
};
const renderBtn = $('render');
const prevRender = renderBtn.onclick;
renderBtn.onclick = async function (e) {
if (busy) return;
renderBtn.disabled = true;
let missing = [];
try { missing = await ensureImages(); }
finally { renderBtn.disabled = false; }
if (missing.length) {
const ok = await confirmBox(
'Gambar tidak ditemukan',
`Gambar untuk prop "${missing.join('", "')}" tidak ada di server. Video akan dirender tanpa gambar tersebut. Lanjutkan?`,
{ icon: 'triangle-exclamation', okText: 'Lanjutkan', okClass: 'primary' }
);
if (!ok) return;
}
return prevRender.call(renderBtn, e);
};
const lib = document.createElement('div');
lib.className = 'card';
lib.innerHTML = `
<div class="card-head">
<div class="card-title"><i class="fa-solid fa-images"></i> Gambar unggahan</div>
<button class="btn text" id="mdRefresh"><i class="fa-solid fa-arrows-rotate"></i> Muat ulang</button>
</div>
<div id="mdList"></div>
<div class="row-actions">
<button class="btn danger" id="mdClear"><i class="fa-solid fa-trash"></i> Hapus semua gambar</button>
</div>
<p class="note">Gambar dipakai oleh prop bertipe image di kode composition. Menghapus gambar membuat composition yang memakainya tampil tanpa gambar sampai diunggah ulang. "Hapus semua data" di Penyimpanan tidak menghapus gambar.</p>`;
const anchor = $('storCard');
if (anchor) anchor.after(lib); else $('page-settings').appendChild(lib);
async function loadLibrary() {
const box = $('mdList');
try {
const list = await (await fetch('/api/media', { cache: 'no-store' })).json();
const total = list.reduce((a, x) => a + x.size, 0);
if (!list.length) { box.innerHTML = '<div class="empty"><i class="fa-regular fa-image"></i>Belum ada gambar</div>'; return; }
const nm = names();
box.innerHTML = `<div class="note" style="margin:10px 0 4px">${list.length} gambar · ${fmtB(total)}</div>` +
list.map(x => `
<div class="saved-row" data-id="${esc(x.id)}">
<div class="txt">
<div class="name">${esc(nm[x.id] || x.id)}</div>
<div class="meta">${fmtB(x.size)} · ${esc(x.id)}</div>
</div>
<button class="icon-btn danger md-del" title="Hapus"><i class="fa-solid fa-trash"></i></button>
</div>`).join('');
} catch {
box.innerHTML = '<div class="empty"><i class="fa-solid fa-triangle-exclamation"></i>Gagal memuat daftar gambar</div>';
}
}
function afterDelete() {
loadLibrary();
syncProps(true);
}
$('mdRefresh').onclick = loadLibrary;
$('mdList').addEventListener('click', async e => {
const btn = e.target.closest('.md-del');
if (!btn) return;
const id = btn.closest('.saved-row').dataset.id;
const ok = await confirmBox('Hapus gambar?', 'Gambar ini akan dihapus permanen dari server.',
{ icon: 'trash', kind: 'danger', okText: 'Hapus', okClass: 'danger' });
if (!ok) return;
try {
const r = await fetch('/api/media/' + encodeURIComponent(id), { method: 'DELETE' });
const d = await r.json();
if (!r.ok) throw new Error(d.error || 'gagal');
cache.delete(id); dropName(id);
toast('Gambar dihapus', 'warn', 'trash');
afterDelete();
} catch (err) {
toast('Gagal menghapus: ' + err.message, 'error');
}
});
$('mdClear').onclick = async () => {
const ok = await confirmBox('Hapus semua gambar?', 'Semua gambar unggahan dihapus permanen. Composition yang memakainya akan tampil tanpa gambar sampai diunggah ulang.',
{ icon: 'trash', kind: 'danger', okText: 'Hapus semua', okClass: 'danger' });
if (!ok) return;
try {
const r = await fetch('/api/media/clear', { method: 'POST' });
const d = await r.json();
if (!r.ok) throw new Error(d.error || 'gagal');
cache.clear();
try { localStorage.removeItem(NAMES_KEY); } catch {}
toast(d.files ? `${d.files} gambar dihapus, ${fmtB(d.bytes)} dibebaskan` : 'Tidak ada gambar untuk dihapus', 'success', 'trash');
afterDelete();
} catch (err) {
toast('Gagal: ' + err.message, 'error');
}
};
const _showTab = window.showTab;
window.showTab = function (name) {
const r = _showTab.apply(this, arguments);
if (name === 'settings') loadLibrary();
return r;
};
loadLibrary();
syncProps(true);
})();
