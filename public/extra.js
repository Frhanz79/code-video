// Fitur tambahan: Setelan (API key, penyimpanan), volume, 500+ efek suara sintetis, config render dari kode,
// timeline dari kode editor, katalog efek, transkripsi, dan dokumentasi Markdown. Dimuat setelah app.js.
(function () {
  const KEY_STORE = 'codevideo.groqKey';
  const LANG_STORE = 'codevideo.groqLang';
  const VOL_STORE = 'codevideo.volumes';
  const CFG_STORE = 'codevideo.followConfig';
  const MODEL_LABEL = 'whisper-large-v3-turbo';
  const SR = 44100;
  const LANGS = [
    ['', 'Otomatis'], ['id', 'Indonesia'], ['en', 'Inggris'], ['ja', 'Jepang'],
    ['ko', 'Korea'], ['zh', 'Mandarin'], ['ar', 'Arab'], ['es', 'Spanyol'],
    ['fr', 'Prancis'], ['de', 'Jerman'],
  ];
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmtB = b => b >= 1073741824 ? (b / 1073741824).toFixed(2) + ' GB'
    : b >= 1048576 ? (b / 1048576).toFixed(1) + ' MB'
    : b >= 1024 ? Math.round(b / 1024) + ' KB' : b + ' B';

  // VOLUME
  const vols = { main: 1, sfx: 1 };
  try { Object.assign(vols, JSON.parse(localStorage.getItem(VOL_STORE) || '{}')); } catch {}
  const saveVols = () => localStorage.setItem(VOL_STORE, JSON.stringify(vols));

  let sfxAudio = null; // { id, name, duration } audio timeline di server
  let sfxSig = '';     // tanda tangan timeline + durasi yang sudah dibuat

  window.getMainVolume = () => vols.main;
  window.getSfxPayload = () => (sfxAudio ? { id: sfxAudio.id, volume: vols.sfx } : null);

  // SETELAN
  const getKey = () => localStorage.getItem(KEY_STORE) || '';
  const maskKey = k => (k.length > 8 ? k.slice(0, 4) + '••••' + k.slice(-4) : '••••');

  const settingsPage = document.createElement('section');
  settingsPage.className = 'page';
  settingsPage.id = 'page-settings';
  settingsPage.innerHTML = `
    <div class="card">
      <div class="card-title"><i class="fa-solid fa-key"></i> API key Groq</div>
      <div class="save-row">
        <input id="gKey" class="field" type="password" placeholder="gsk_..." autocomplete="off" spellcheck="false">
        <button class="btn outlined" id="gShow" title="Tampilkan"><i class="fa-solid fa-eye"></i></button>
      </div>
      <div class="row-actions">
        <button class="btn filled" id="gSave"><i class="fa-solid fa-floppy-disk"></i> Simpan</button>
        <button class="btn text danger-txt" id="gClear"><i class="fa-solid fa-trash"></i> Hapus key</button>
      </div>
      <div class="settings-state" id="gState"></div>
      <p class="note">Key disimpan di localStorage browser ini. Key hanya dikirim ke server Termux saat transkripsi, dan tidak disimpan di server. Buat key di console.groq.com.</p>
    </div>

    <div class="card" id="storCard">
      <div class="card-head">
        <div class="card-title"><i class="fa-solid fa-database"></i> Penyimpanan</div>
        <button class="btn text" id="stRefresh"><i class="fa-solid fa-arrows-rotate"></i> Muat ulang</button>
      </div>
      <div class="sys-grid" id="stGrid" style="margin-top:12px"></div>
      <p class="note">Video hasil render, file audio sementara, dan thumbnail memakai ruang di Termux. Komposisi tersimpan, draf kode, dan API key tidak ikut terhapus. Penghapusan ditolak saat render berjalan.</p>
      <div class="stor-actions">
        <button class="btn outlined" id="stTmp"><i class="fa-solid fa-broom"></i> Bersihkan file sementara</button>
        <button class="btn outlined" id="stOld"><i class="fa-solid fa-calendar-xmark"></i> Hapus video lebih dari 7 hari</button>
        <button class="btn outlined" id="stJobs"><i class="fa-solid fa-clock-rotate-left"></i> Hapus riwayat render</button>
        <button class="btn outlined" id="stCache"><i class="fa-solid fa-rotate"></i> Bersihkan cache aplikasi</button>
        <button class="btn danger" id="stVideos"><i class="fa-solid fa-film"></i> Hapus semua video</button>
        <button class="btn danger" id="stAll"><i class="fa-solid fa-trash"></i> Hapus semua data</button>
      </div>
    </div>

    <div class="card">
      <div class="card-title"><i class="fa-solid fa-circle-info"></i> Model transkripsi</div>
      <p class="note">Model: <b>${MODEL_LABEL}</b> lewat Groq. Batas file untuk paket gratis adalah 25 MB.</p>
    </div>`;
  document.querySelector('main').appendChild(settingsPage);

  const nav = document.querySelector('nav.bottomnav');
  const navBtn = document.createElement('button');
  navBtn.className = 'nav-item';
  navBtn.dataset.tab = 'settings';
  navBtn.innerHTML = '<span class="ind"><i class="fa-solid fa-gear"></i></span><span>Setelan</span>';
  nav.appendChild(navBtn);
  nav.style.gridTemplateColumns = 'repeat(6, 1fr)';
  navBtn.addEventListener('click', () => {
    showTab('settings');
    $('pageTitle').textContent = 'Setelan';
  });

  function refreshKeyState() {
    const k = getKey();
    $('gState').className = 'settings-state' + (k ? '' : ' none');
    $('gState').innerHTML = k
      ? `<i class="fa-solid fa-circle-check"></i> Tersimpan: ${esc(maskKey(k))}`
      : `<i class="fa-solid fa-circle-xmark"></i> Belum ada key`;
  }
  $('gShow').onclick = () => { const i = $('gKey'); i.type = i.type === 'password' ? 'text' : 'password'; };
  $('gSave').onclick = () => {
    const v = $('gKey').value.trim();
    if (!/^gsk_[A-Za-z0-9]{10,}$/.test(v)) return toast('Format key tidak valid (harus diawali gsk_)', 'error');
    localStorage.setItem(KEY_STORE, v);
    $('gKey').value = '';
    refreshKeyState();
    updateTxInfo();
    toast('API key disimpan', 'success', 'key');
  };
  $('gClear').onclick = async () => {
    const ok = await confirmBox('Hapus API key?', 'Key Groq akan dihapus dari perangkat ini.', { icon: 'trash', kind: 'danger', okText: 'Hapus', okClass: 'danger' });
    if (!ok) return;
    localStorage.removeItem(KEY_STORE);
    refreshKeyState();
    updateTxInfo();
    toast('API key dihapus', 'warn', 'trash');
  };

  // PENYIMPANAN
  function statItem(label, value, wide = false) {
    return `<div class="sys-item${wide ? ' wide' : ''}"><div class="k">${label}</div><div class="v">${value}</div></div>`;
  }

  async function loadStorage() {
    try {
      const s = await (await fetch('/api/storage', { cache: 'no-store' })).json();
      const items = [
        statItem('Video', `${s.videos.count} file<br><small>${fmtB(s.videos.bytes)}</small>`),
        statItem('Thumbnail', `${s.thumbs.count} file<br><small>${fmtB(s.thumbs.bytes)}</small>`),
        statItem('File sementara', `${s.tmp.count} file<br><small>${fmtB(s.tmp.bytes)}</small>`),
        statItem('Riwayat render', `${s.jobs} item`),
      ];
      if (s.disk) items.push(statItem('Disk bebas', `${fmtB(s.disk.free)} <small>dari ${fmtB(s.disk.total)}</small>`, true));
      $('stGrid').innerHTML = items.join('');
    } catch {
      $('stGrid').innerHTML = statItem('Penyimpanan', 'Gagal memuat info', true);
    }
  }

  // Setelah file sementara dihapus, id audio di browser tidak berlaku lagi
  function resetTempState() {
    audio = null;
    renderAudio();
    sfxAudio = null;
    sfxSig = '';
    txFile = null;
    lastTx = null;
    $('txFileRow').hidden = true;
    $('txOut').hidden = true;
    updateTxInfo();
    $('tlStatus').textContent = '';
  }

  async function cleanup(target, extra, title, text, okText) {
    const ok = await confirmBox(title, text, { icon: 'trash', kind: 'danger', okText, okClass: 'danger' });
    if (!ok) return;
    try {
      const r = await fetch('/api/cleanup', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ target, ...extra }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || 'gagal');
      if (target === 'tmp' || target === 'all') resetTempState();
      if (target === 'jobs' || target === 'all') refreshJobs();
      toast(d.files ? `${d.files} file dihapus, ${fmtB(d.bytes)} dibebaskan` : 'Selesai. Tidak ada file yang perlu dihapus.', 'success', 'trash');
      loadStorage();
    } catch (e) {
      toast('Gagal: ' + e.message, 'error');
    }
  }

  $('stRefresh').onclick = loadStorage;
  $('stTmp').onclick = () => cleanup('tmp', {}, 'Bersihkan file sementara?',
    'Audio yang sudah diunggah, audio timeline, dan file transkripsi akan dihapus. Audio timeline dibuat ulang otomatis saat Render, tetapi audio utama perlu diunggah lagi.', 'Bersihkan');
  $('stOld').onclick = () => cleanup('videos', { olderThanDays: 7 }, 'Hapus video lama?',
    'Semua video yang berumur lebih dari 7 hari akan dihapus permanen.', 'Hapus');
  $('stJobs').onclick = () => cleanup('jobs', {}, 'Hapus riwayat render?',
    'Daftar riwayat render dikosongkan. Video di Galeri tidak ikut terhapus.', 'Hapus');
  $('stVideos').onclick = () => cleanup('videos', {}, 'Hapus semua video?',
    'Semua video di Galeri akan dihapus permanen. Pindahkan dulu ke penyimpanan HP jika masih dibutuhkan.', 'Hapus semua');
  $('stAll').onclick = () => cleanup('all', {}, 'Hapus semua data?',
    'Semua video, thumbnail, file sementara, dan riwayat render akan dihapus permanen. Komposisi tersimpan, draf kode, dan API key tetap aman.', 'Hapus semua');
  $('stCache').onclick = async () => {
    try {
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map(k => caches.delete(k)));
      }
      toast('Cache aplikasi dibersihkan. Muat ulang halaman untuk mengambil file terbaru.', 'success', 'rotate');
    } catch (e) {
      toast('Gagal membersihkan cache: ' + e.message, 'error');
    }
  };

  // PUSTAKA EFEK SUARA (532 efek sintetis)
  function noise(c, d, t0) {
    const n = Math.ceil(c.sampleRate * d);
    const b = c.createBuffer(1, n, c.sampleRate);
    const ch = b.getChannelData(0);
    for (let i = 0; i < n; i++) ch[i] = Math.random() * 2 - 1;
    const s = c.createBufferSource();
    s.buffer = b;
    s.start(t0);
    return s;
  }

  function tone(c, type, f0, f1, dur, gain, t0) {
    const o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t0);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(c.destination);
    o.start(t0);
    o.stop(t0 + dur + 0.02);
  }

  function nz(c, t0, d, type, f0, f1, q, gain, atk) {
    const s = noise(c, d, t0), f = c.createBiquadFilter(), g = c.createGain();
    f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t0);
    if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(f1, t0 + d);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + atk);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
    s.connect(f).connect(g).connect(c.destination);
  }

  const SFX = {};
  const CAT_LABEL = {
    klasik: 'Klasik (8 awal)', nada: 'Nada', ding: 'Lonceng', sapu: 'Sapuan nada', pop: 'Pop',
    klik: 'Klik', whoosh: 'Whoosh', kick: 'Kick', snare: 'Snare', hat: 'Hi-hat', tom: 'Tom',
    ledakan: 'Ledakan', laser: 'Laser', arpeggio: 'Arpeggio', alarm: 'Alarm', sirene: 'Sirene',
    ketik: 'Ketik', tetes: 'Tetes', bubble: 'Gelembung', zap: 'Zap FM', fmbel: 'Bel FM',
    riser: 'Riser', impact: 'Impact', glitch: 'Glitch', jingle: 'Jingle',
  };
  const add = (cat, name, dur, build) => { SFX[name] = { cat, label: name, dur, build }; };
  const pad2 = n => String(n).padStart(2, '0');
  const fq = semi => 261.63 * Math.pow(2, semi / 12);
  const NOTES = ['c', 'cs', 'd', 'ds', 'e', 'f', 'fs', 'g', 'gs', 'a', 'as', 'b'];
  const WAVES = ['sine', 'square', 'sawtooth', 'triangle'];
  const hash = (a, b) => { const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return s - Math.floor(s); };

  // Klasik
  add('klasik', 'whoosh', 1.2, (c, d, t0) => nz(c, t0, d, 'bandpass', 300, 3000, 1.5, 0.9, d * 0.4));
  add('klasik', 'pop', 0.25, (c, d, t0) => tone(c, 'sine', 600, 120, 0.2, 0.9, t0));
  add('klasik', 'beep', 0.3, (c, d, t0) => tone(c, 'square', 1000, 1000, 0.25, 0.25, t0));
  add('klasik', 'ding', 1.5, (c, d, t0) => { tone(c, 'sine', 880, 880, 1.4, 0.5, t0); tone(c, 'sine', 1760, 1760, 1.0, 0.15, t0); });
  add('klasik', 'laser', 0.6, (c, d, t0) => tone(c, 'sawtooth', 1600, 200, 0.5, 0.35, t0));
  add('klasik', 'klik', 0.1, (c, d, t0) => nz(c, t0, d, 'highpass', 2000, 2000, 1, 0.8, 0.003));
  add('klasik', 'kick', 0.6, (c, d, t0) => tone(c, 'sine', 150, 40, 0.5, 1.0, t0));
  add('klasik', 'ledakan', 2.0, (c, d, t0) => nz(c, t0, d, 'lowpass', 1500, 80, 1, 1, 0.01));

  // Nada: 4 gelombang x 24 not = 96
  WAVES.forEach(w => [4, 5].forEach(oct => NOTES.forEach((nn, i) => {
    const f = fq(i + (oct - 4) * 12);
    add('nada', `nada-${w}-${nn}${oct}`, 0.4, (c, d, t0) => tone(c, w, f, f, 0.35, w === 'sine' ? 0.5 : 0.2, t0));
  })));

  // Lonceng: 3 jenis x 12 not = 36
  [['ding', [1, 2], [0.5, 0.15], 1.4], ['lonceng', [1, 2.76, 5.4], [0.45, 0.25, 0.1], 1.8], ['kristal', [1, 3, 6], [0.4, 0.2, 0.1], 0.9]]
    .forEach(([v, mult, gains, len]) => NOTES.forEach((nn, i) => {
      const f = fq(i + 12);
      add('ding', `ding-${v}-${nn}5`, len + 0.1, (c, d, t0) => mult.forEach((m, k) => tone(c, 'sine', f * m, f * m, len * (1 - k * 0.15), gains[k], t0)));
    }));

  // Sapuan nada: 2 x 4 x 6 = 48
  const RANGES = [[200, 800], [300, 1200], [400, 2000], [100, 3000], [800, 4000], [50, 500]];
  ['naik', 'turun'].forEach(dir => WAVES.forEach(w => RANGES.forEach(([a, b], k) => {
    const f0 = dir === 'naik' ? a : b, f1 = dir === 'naik' ? b : a;
    add('sapu', `sapu-${dir}-${w}-${k + 1}`, 0.55, (c, d, t0) => tone(c, w, f0, f1, 0.5, w === 'sine' ? 0.45 : 0.22, t0));
  })));

  for (let i = 0; i < 20; i++) {
    const f0 = 400 + i * 60, f1 = 80 + i * 8, len = 0.12 + (i % 5) * 0.03;
    add('pop', `pop-${pad2(i + 1)}`, len + 0.05, (c, d, t0) => tone(c, 'sine', f0, f1, len, 0.9, t0));
  }
  for (let i = 0; i < 20; i++) {
    const hp = 1000 + i * 400, len = 0.03 + (i % 4) * 0.02;
    add('klik', `klik-${pad2(i + 1)}`, len + 0.03, (c, d, t0) => nz(c, t0, len, 'highpass', hp, hp, 1, 0.8, 0.002));
  }
  let wi = 0;
  ['naik', 'turun'].forEach(dir => [0.6, 1.0, 1.6].forEach(len => [0.8, 2, 4, 8].forEach(q => {
    const f0 = dir === 'naik' ? 200 : 4000, f1 = dir === 'naik' ? 4000 : 200;
    add('whoosh', `whoosh-${pad2(++wi)}`, len + 0.1, (c, d, t0) => nz(c, t0, len, 'bandpass', f0, f1, q, 0.9, len * 0.45));
  })));
  for (let i = 0; i < 15; i++) {
    const f0 = 100 + i * 12, f1 = 35 + (i % 5) * 5, len = 0.35 + (i % 3) * 0.1;
    add('kick', `kick-${pad2(i + 1)}`, len + 0.1, (c, d, t0) => { tone(c, 'sine', f0, f1, len, 1.0, t0); nz(c, t0, 0.02, 'highpass', 3000, 3000, 1, 0.3, 0.002); });
  }
  for (let i = 0; i < 15; i++) {
    const bp = 1500 + i * 100, f = 180 + i * 8;
    add('snare', `snare-${pad2(i + 1)}`, 0.3, (c, d, t0) => { nz(c, t0, 0.2, 'bandpass', bp, bp, 1.2, 0.8, 0.002); tone(c, 'triangle', f, f * 0.6, 0.12, 0.5, t0); });
  }
  for (let i = 0; i < 15; i++) {
    const hp = 6000 + i * 300, len = 0.05 + (i % 3) * 0.07;
    add('hat', `hat-${pad2(i + 1)}`, len + 0.03, (c, d, t0) => nz(c, t0, len, 'highpass', hp, hp, 1, 0.5, 0.002));
  }
  for (let i = 0; i < 12; i++) {
    const f = 120 + i * 25;
    add('tom', `tom-${pad2(i + 1)}`, 0.5, (c, d, t0) => tone(c, 'sine', f, f * 0.6, 0.4, 0.8, t0));
  }
  for (let i = 0; i < 15; i++) {
    const lp = 800 + i * 150, len = 1.2 + i * 0.1;
    add('ledakan', `ledakan-${pad2(i + 1)}`, len + 0.1, (c, d, t0) => nz(c, t0, len, 'lowpass', lp, 60, 1, 1, 0.01));
  }
  for (let i = 0; i < 20; i++) {
    const w = ['sawtooth', 'square', 'triangle'][i % 3], f0 = 1000 + i * 150, f1 = 100 + i * 10, len = 0.3 + (i % 5) * 0.1;
    add('laser', `laser-${pad2(i + 1)}`, len + 0.05, (c, d, t0) => tone(c, w, f0, f1, len, 0.3, t0));
  }
  [['mayor', [0, 4, 7, 12]], ['minor', [0, 3, 7, 12]], ['skala', [0, 2, 4, 5, 7]], ['turun', [12, 7, 4, 0]]]
    .forEach(([nm, pat]) => NOTES.forEach((nn, i) => {
      add('arpeggio', `arpeggio-${nm}-${nn}`, pat.length * 0.08 + 0.35, (c, d, t0) => pat.forEach((s, k) => tone(c, 'triangle', fq(i + s), fq(i + s), 0.3, 0.3, t0 + k * 0.08)));
    }));
  for (let i = 0; i < 10; i++) {
    const fa = 600 + i * 40, fb = 800 + i * 40;
    add('alarm', `alarm-${pad2(i + 1)}`, 0.85, (c, d, t0) => { for (let k = 0; k < 6; k++) tone(c, 'square', k % 2 ? fa : fb, k % 2 ? fa : fb, 0.1, 0.18, t0 + k * 0.12); });
  }
  for (let i = 0; i < 10; i++) {
    const lo = 400 + i * 20, hi = 900 + i * 40;
    add('sirene', `sirene-${pad2(i + 1)}`, 1.6, (c, d, t0) => {
      const o = c.createOscillator(), g = c.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(lo, t0);
      for (let k = 0; k < 3; k++) {
        o.frequency.linearRampToValueAtTime(hi, t0 + k * 0.5 + 0.25);
        o.frequency.linearRampToValueAtTime(lo, t0 + k * 0.5 + 0.5);
      }
      g.gain.setValueAtTime(0.3, t0);
      g.gain.linearRampToValueAtTime(0.0001, t0 + 1.5);
      o.connect(g).connect(c.destination);
      o.start(t0); o.stop(t0 + 1.55);
    });
  }
  for (let i = 0; i < 10; i++) {
    const count = 5 + (i % 4);
    add('ketik', `ketik-${pad2(i + 1)}`, count * 0.12 + 0.1, (c, d, t0) => {
      let t = t0;
      for (let k = 0; k < count; k++) {
        nz(c, t, 0.04, 'bandpass', 2500 + ((k * 7 + i * 3) % 5) * 400, 2500 + ((k * 7 + i * 3) % 5) * 400, 3, 0.6, 0.002);
        t += 0.07 + (i % 3) * 0.02 + ((k * 13 + i) % 3) * 0.01;
      }
    });
  }
  for (let i = 0; i < 12; i++) {
    const f0 = 1400 + i * 100;
    add('tetes', `tetes-${pad2(i + 1)}`, 0.25, (c, d, t0) => tone(c, 'sine', f0, 600, 0.18, 0.6, t0));
  }
  for (let i = 0; i < 12; i++) {
    const f0 = 300 + i * 40, f1 = 700 + i * 70;
    add('bubble', `bubble-${pad2(i + 1)}`, 0.2, (c, d, t0) => tone(c, 'sine', f0, f1, 0.14, 0.6, t0));
  }
  for (let i = 0; i < 20; i++) {
    const f = 200 + i * 60, mr = 1 + (i % 4), depth = 300 + i * 40, len = 0.35 + (i % 4) * 0.05;
    add('zap', `zap-${pad2(i + 1)}`, len + 0.05, (c, d, t0) => {
      const o = c.createOscillator(), m = c.createOscillator(), mg = c.createGain(), g = c.createGain();
      o.type = 'sine'; m.type = 'sine';
      o.frequency.setValueAtTime(f, t0);
      o.frequency.exponentialRampToValueAtTime(f * 0.3, t0 + len);
      m.frequency.value = f * mr;
      mg.gain.setValueAtTime(depth, t0);
      mg.gain.exponentialRampToValueAtTime(1, t0 + len);
      m.connect(mg).connect(o.frequency);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.4, t0 + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + len);
      o.connect(g).connect(c.destination);
      o.start(t0); m.start(t0); o.stop(t0 + len + 0.02); m.stop(t0 + len + 0.02);
    });
  }
  for (let i = 0; i < 20; i++) {
    const f = 300 + i * 40, ratio = 1.4 + (i % 5) * 0.3;
    add('fmbel', `fmbel-${pad2(i + 1)}`, 1.3, (c, d, t0) => {
      const o = c.createOscillator(), m = c.createOscillator(), mg = c.createGain(), g = c.createGain();
      o.type = 'sine'; m.type = 'sine';
      o.frequency.value = f; m.frequency.value = f * ratio;
      mg.gain.setValueAtTime(f * 3, t0);
      mg.gain.exponentialRampToValueAtTime(1, t0 + 1.2);
      m.connect(mg).connect(o.frequency);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.45, t0 + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.2);
      o.connect(g).connect(c.destination);
      o.start(t0); m.start(t0); o.stop(t0 + 1.25); m.stop(t0 + 1.25);
    });
  }
  for (let i = 0; i < 12; i++) {
    const len = 1.5 + i * 0.15, q = 1 + (i % 4) * 2;
    add('riser', `riser-${pad2(i + 1)}`, len + 0.1, (c, d, t0) => nz(c, t0, len, 'bandpass', 200, 6000, q, 0.7, len * 0.9));
  }
  for (let i = 0; i < 12; i++) {
    const len = 1.0 + i * 0.05;
    add('impact', `impact-${pad2(i + 1)}`, len + 0.1, (c, d, t0) => { nz(c, t0, len, 'lowpass', 2000, 60, 1, 1, 0.005); tone(c, 'sine', 70, 30, 0.6, 0.9, t0); });
  }
  for (let i = 0; i < 12; i++) {
    add('glitch', `glitch-${pad2(i + 1)}`, 0.5, (c, d, t0) => {
      for (let k = 0; k < 8; k++) {
        const f = 200 + hash(i + 1, k) * 2000;
        tone(c, k % 2 ? 'square' : 'sawtooth', f, f, 0.04, 0.2, t0 + k * 0.045);
      }
    });
  }
  [0, 2, 4, 5, 7].forEach((root, i) => {
    add('jingle', `jingle-sukses-${i + 1}`, 0.9, (c, d, t0) => [0, 4, 7].forEach((s, k) => tone(c, 'triangle', fq(root + s + 12), fq(root + s + 12), k === 2 ? 0.5 : 0.18, 0.35, t0 + k * 0.12)));
    add('jingle', `jingle-error-${i + 1}`, 0.5, (c, d, t0) => [5, 0].forEach((s, k) => tone(c, 'square', fq(root + s), fq(root + s), 0.18, 0.2, t0 + k * 0.15)));
  });

  const SFX_KEYS = Object.keys(SFX);
  const SFX_COUNT = SFX_KEYS.length;

  function withGain(c, v) {
    const g = c.createGain();
    g.gain.value = v;
    g.connect(c.destination);
    return new Proxy(c, {
      get(t, p) {
        if (p === 'destination') return g;
        const x = t[p];
        return typeof x === 'function' ? x.bind(t) : x;
      },
    });
  }

  function encodeWav(buf) {
    const ch = buf.getChannelData(0), n = ch.length;
    const ab = new ArrayBuffer(44 + n * 2), v = new DataView(ab);
    const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVE');
    w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, buf.sampleRate, true); v.setUint32(28, buf.sampleRate * 2, true);
    v.setUint16(32, 2, true); v.setUint16(34, 16, true);
    w(36, 'data'); v.setUint32(40, n * 2, true);
    let o = 44;
    for (let i = 0; i < n; i++, o += 2) {
      const s = Math.max(-1, Math.min(1, ch[i]));
      v.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    }
    return new Blob([ab], { type: 'audio/wav' });
  }

  // Durasi panjang memakai 22 kHz agar memori tetap kecil (efek sintetis tetap jernih)
  async function buildTimelineBlob(events, len) {
    const sr = len > 240 ? 22050 : SR;
    const c = new OfflineAudioContext(1, Math.ceil(len * sr), sr);
    events.forEach(ev => {
      const sp = SFX[ev.n];
      if (sp && ev.t >= 0 && ev.t < len) sp.build(withGain(c, ev.v), sp.dur, ev.t);
    });
    return encodeWav(await c.startRendering());
  }

  async function uploadBlob(blob, name, type, endpoint = '/api/audio') {
    const r = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': type, 'X-Filename': encodeURIComponent(name) },
      body: blob,
    });
    const d = await r.json();
    if (!r.ok) throw new Error(d.error || 'gagal');
    return d;
  }

  const fmtDurT = s => {
    s = Math.round((s || 0) * 10) / 10;
    const m = Math.floor(s / 60), r = (s - m * 60).toFixed(1);
    return m ? `${m}:${r.padStart(4, '0')}` : `${r} dtk`;
  };
  const fmtT = s => {
    s = Math.max(0, s || 0);
    const m = Math.floor(s / 60), r = (s % 60).toFixed(1).padStart(4, '0');
    return `${String(m).padStart(2, '0')}:${r}`;
  };
  const fmtSrt = s => {
    s = Math.max(0, s || 0);
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = Math.floor(s % 60);
    const ms = Math.round((s - Math.floor(s)) * 1000);
    const p = (n, l = 2) => String(n).padStart(l, '0');
    return `${p(h)}:${p(m)}:${p(sec)},${p(ms, 3)}`;
  };

  // VOLUME AUDIO UTAMA
  const audioCard = $('audioEmpty').closest('.card');
  const mainVolBlock = document.createElement('div');
  mainVolBlock.className = 'vol-block';
  mainVolBlock.innerHTML = `
    <div class="sub">Volume audio utama</div>
    <div class="vol-row">
      <i class="fa-solid fa-volume-high"></i>
      <input type="range" id="mainVol" min="0" max="200" step="5">
      <span class="val" id="mainVolVal"></span>
    </div>`;
  audioCard.appendChild(mainVolBlock);
  const showMainVol = () => { $('mainVol').value = Math.round(vols.main * 100); $('mainVolVal').textContent = Math.round(vols.main * 100) + '%'; };
  $('mainVol').addEventListener('input', () => { vols.main = +$('mainVol').value / 100; saveVols(); showMainVol(); });
  showMainVol();

  // KARTU EFEK SUARA + KATALOG
  const catOptions = ['<option value="">Semua kategori</option>']
    .concat(Object.keys(CAT_LABEL).map(k => `<option value="${k}">${CAT_LABEL[k]}</option>`)).join('');

  const tlCard = document.createElement('div');
  tlCard.className = 'card';
  tlCard.innerHTML = `
    <div class="card-head">
      <div class="card-title"><i class="fa-solid fa-wave-square"></i> Efek suara</div>
      <span class="opt">${SFX_COUNT} efek</span>
    </div>
    <p class="note">Timeline ditulis di blok <code>/* timeline [...] */</code> pada kode editor. Tiap event boleh punya <code>"v"</code> (0 sampai 2). Audio dibuat otomatis saat Render ditekan. Tombol di bawah untuk membuat manual.</p>

    <div class="sub">Volume efek suara</div>
    <div class="vol-row">
      <i class="fa-solid fa-bell"></i>
      <input type="range" id="sfxVol" min="0" max="200" step="5">
      <span class="val" id="sfxVolVal"></span>
    </div>

    <div class="tl-len">
      <span>Panjang audio</span>
      <input type="number" id="tlLen" class="field" min="1" step="0.5" value="10">
      <span>detik</span>
    </div>
    <div class="note" id="tlLenNote"></div>
    <div class="row-actions">
      <button class="btn filled" id="tlBuild"><i class="fa-solid fa-wand-magic-sparkles"></i> Buat audio timeline</button>
      <button class="btn text danger-txt" id="tlClear"><i class="fa-solid fa-trash"></i> Hapus audio timeline</button>
    </div>
    <div class="note" id="tlStatus"></div>

    <div class="sub">Katalog efek</div>
    <input id="cgSearch" class="field" placeholder="Cari nama, mis. ding, kick, arpeggio" autocomplete="off" spellcheck="false">
    <div class="select-wrap" style="margin-top:8px">
      <select id="cgCat" class="field">${catOptions}</select>
      <i class="fa-solid fa-chevron-down"></i>
    </div>
    <div class="note" id="cgInfo"></div>
    <div id="cgList" class="cg-list"></div>`;
  audioCard.after(tlCard);

  const showSfxVol = () => { $('sfxVol').value = Math.round(vols.sfx * 100); $('sfxVolVal').textContent = Math.round(vols.sfx * 100) + '%'; };
  $('sfxVol').addEventListener('input', () => { vols.sfx = +$('sfxVol').value / 100; saveVols(); showSfxVol(); });
  showSfxVol();

  // ---- Katalog ----
  const CG_LIMIT = 80;
  function renderCatalog() {
    const q = $('cgSearch').value.trim().toLowerCase();
    const cat = $('cgCat').value;
    const all = SFX_KEYS.filter(k => (!cat || SFX[k].cat === cat) && (!q || k.includes(q)));
    const shown = all.slice(0, CG_LIMIT);
    $('cgInfo').textContent = `${all.length} efek cocok dari ${SFX_COUNT}` + (all.length > CG_LIMIT ? `, menampilkan ${CG_LIMIT} pertama. Persempit pencarian.` : '.');
    $('cgList').innerHTML = shown.map(k => `
      <div class="cg-row" data-n="${esc(k)}">
        <div class="cg-txt"><div class="cg-name">${esc(k)}</div><div class="cg-meta">${esc(CAT_LABEL[SFX[k].cat])} · ${SFX[k].dur.toFixed(2)} dtk</div></div>
        <button class="icon-btn cg-play" title="Putar"><i class="fa-solid fa-play"></i></button>
        <button class="icon-btn cg-copy" title="Salin JSON"><i class="fa-solid fa-copy"></i></button>
      </div>`).join('') || '<div class="empty">Tidak ada efek yang cocok.</div>';
  }
  $('cgSearch').addEventListener('input', renderCatalog);
  $('cgCat').addEventListener('change', renderCatalog);

  let prevCtx = null;
  function preview(name) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!prevCtx) prevCtx = new AC();
    if (prevCtx.state === 'suspended') prevCtx.resume();
    const sp = SFX[name];
    sp.build(withGain(prevCtx, Math.min(2, vols.sfx)), sp.dur, prevCtx.currentTime + 0.02);
  }

  $('cgList').addEventListener('click', async e => {
    const row = e.target.closest('.cg-row');
    if (!row) return;
    const name = row.dataset.n;
    if (e.target.closest('.cg-play')) {
      try { preview(name); } catch (err) { toast('Gagal memutar: ' + err.message, 'error'); }
    } else if (e.target.closest('.cg-copy')) {
      const snippet = `{ "t": 0, "n": "${name}" }`;
      try { await navigator.clipboard.writeText(snippet); }
      catch {
        const ta = document.createElement('textarea');
        ta.value = snippet; document.body.appendChild(ta); ta.select();
        document.execCommand('copy'); ta.remove();
      }
      toast('Disalin: ' + snippet, 'success', 'copy');
    }
  });
  renderCatalog();

  // CONFIG RENDER DARI KODE EDITOR
  let follow = localStorage.getItem(CFG_STORE) !== '0';

  const cfgCard = document.createElement('div');
  cfgCard.className = 'card';
  cfgCard.innerHTML = `
    <div class="card-head">
      <div class="card-title"><i class="fa-solid fa-file-code"></i> Config dari kode</div>
      <label class="switch" title="Ikuti config kode"><input type="checkbox" id="cfgFollow"><span></span></label>
    </div>
    <p class="note">Tulis <code>/* config {"durasi":10,"rasio":"16:9","fps":30} */</code> di kode editor. Durasi, rasio, resolusi, kualitas, fps, dan panjang audio efek otomatis mengikuti. Kunci opsional: <code>resolusi</code>, <code>kualitas</code>, <code>loopAudio</code>, <code>volUtama</code>, <code>volEfek</code>.</p>
    <div class="note" id="cfgStatus"></div>`;
  $('hint').closest('.card').before(cfgCard);
  $('cfgFollow').checked = follow;

  const RATIO_OK = ['1:1', '16:9', '9:16', '4:5'];
  const SIZE_OK = [480, 720, 1080, 1440, 2160];
  const Q_OK = ['low', 'medium', 'high', 'ultra'];
  const FPS_PRESET = [24, 30, 60];
  const CFG_KEYS = ['durasi', 'rasio', 'resolusi', 'kualitas', 'fps', 'loopAudio', 'volUtama', 'volEfek'];

  function extractConfig(src) {
    const m = src.match(/\/\*\s*config(?=[\s{])([\s\S]*?)\*\//);
    if (!m) return { found: false, cfg: null, error: null };
    let o;
    try { o = JSON.parse(m[1]); }
    catch (e) { return { found: true, cfg: null, error: 'Blok config bukan JSON valid: ' + e.message }; }
    if (!o || typeof o !== 'object' || Array.isArray(o)) return { found: true, cfg: null, error: 'Blok config harus berupa objek {...}' };
    return { found: true, cfg: o, error: null };
  }

  function cfgSummary() {
    const d = dims();
    return `${state.dur} dtk · ${d.W}×${d.H} (${state.ratio}, ${state.size}p) · ${QUALITY_LABEL[state.quality]} · ${state.fps} fps`;
  }

  function applyConfig() {
    const r = extractConfig($('code').value);
    const box = $('cfgStatus');
    if (!follow) { box.textContent = 'Mengikuti config dimatikan. Pengaturan manual dipakai.'; return r; }
    if (!r.found) { box.textContent = 'Tidak ada blok /* config */ di kode. Pengaturan manual dipakai.'; return r; }
    if (r.error) { box.textContent = r.error; return r; }
    if (busy) return r;

    const c = r.cfg, warn = [];
    Object.keys(c).forEach(k => { if (!CFG_KEYS.includes(k)) warn.push(`kunci tidak dikenal: ${k}`); });

    if (c.durasi !== undefined) {
      const d = +c.durasi;
      if (!(d > 0)) warn.push('durasi harus angka lebih dari 0');
      else if ([3, 5, 10].includes(d)) setChip('dur', String(d));
      else { setChip('dur', 'custom'); $('durInput').value = d; applyCustomDur(true); }
    }
    if (c.rasio !== undefined) {
      if (RATIO_OK.includes(c.rasio)) setChip('ratio', c.rasio);
      else warn.push('rasio harus salah satu dari ' + RATIO_OK.join(', '));
    }
    if (c.resolusi !== undefined) {
      if (SIZE_OK.includes(+c.resolusi)) setChip('size', String(+c.resolusi));
      else warn.push('resolusi harus salah satu dari ' + SIZE_OK.join(', '));
    }
    if (c.kualitas !== undefined) {
      if (Q_OK.includes(c.kualitas)) setChip('quality', c.kualitas);
      else warn.push('kualitas harus salah satu dari ' + Q_OK.join(', '));
    }
    if (c.fps !== undefined) {
      const n = +c.fps;
      if (FPS_PRESET.includes(n)) setChip('fps', String(n));
      else if (Number.isInteger(n) && n >= 1 && n <= 120) {
        state.fps = n;
        document.querySelectorAll('[data-group="fps"] .chip').forEach(x => x.classList.remove('active'));
        refreshInfo();
      } else warn.push('fps harus bilangan bulat 1 sampai 120');
    }
    if (c.loopAudio !== undefined) {
      if (typeof c.loopAudio === 'boolean') {
        if (audio) { audio.loop = c.loopAudio; $('loopAudio').checked = c.loopAudio; }
      } else warn.push('loopAudio harus true atau false');
    }
    if (c.volUtama !== undefined) {
      const v = +c.volUtama;
      if (v >= 0 && v <= 2) { vols.main = v; saveVols(); showMainVol(); } else warn.push('volUtama harus 0 sampai 2');
    }
    if (c.volEfek !== undefined) {
      const v = +c.volEfek;
      if (v >= 0 && v <= 2) { vols.sfx = v; saveVols(); showSfxVol(); } else warn.push('volEfek harus 0 sampai 2');
    }
    if (typeof refreshAudioNote === 'function') refreshAudioNote();
    syncTlLen();
    box.textContent = 'Diterapkan: ' + cfgSummary() + (warn.length ? ' — Peringatan: ' + warn.join('; ') : '');
    return r;
  }

  function syncTlLen() {
    const el = $('tlLen');
    if (!el) return;
    el.disabled = follow;
    if (follow) el.value = state.dur;
    $('tlLenNote').textContent = follow ? 'Mengikuti durasi video dari config (tidak bisa diubah manual).' : 'Atur manual. Samakan dengan durasi video.';
  }

  const _refreshInfo = window.refreshInfo;
  window.refreshInfo = function () {
    const r = _refreshInfo.apply(this, arguments);
    syncTlLen();
    return r;
  };

  const _showTab = window.showTab;
  window.showTab = function (name) {
    const r = _showTab.apply(this, arguments);
    if (name === 'render') { applyConfig(); updateTimelineInfo(); }
    if (name === 'settings') loadStorage();
    return r;
  };

  $('cfgFollow').onchange = () => {
    follow = $('cfgFollow').checked;
    localStorage.setItem(CFG_STORE, follow ? '1' : '0');
    applyConfig();
    syncTlLen();
    updateTimelineInfo();
  };

  // EKSTRAK TIMELINE DARI KODE EDITOR
  function extractTimeline(src) {
    const m = src.match(/\/\*\s*timeline\s*([\s\S]*?)\*\//);
    if (!m) return { events: [], error: null, found: false };
    let arr;
    try { arr = JSON.parse(m[1]); }
    catch (e) { return { events: [], error: 'blok timeline bukan JSON valid: ' + e.message, found: true }; }
    if (!Array.isArray(arr)) return { events: [], error: 'blok timeline harus berupa array', found: true };
    const bad = arr.find(x => !x || typeof x.t !== 'number' || !SFX[x.n] || (x.v !== undefined && typeof x.v !== 'number'));
    if (bad) return { events: [], error: `event tidak valid: ${JSON.stringify(bad)} (cek t, nama efek, dan v)`, found: true };
    return {
      events: arr.map(x => ({ t: Math.max(0, x.t), n: x.n, v: x.v === undefined ? 1 : Math.min(2, Math.max(0, x.v)) })),
      error: null, found: true,
    };
  }

  const currentLen = () => (follow ? state.dur : Math.max(1, parseFloat($('tlLen').value) || 10));

  function updateTimelineInfo() {
    const r = extractTimeline($('code').value);
    if (!r.found) $('tlStatus').textContent = 'Belum ada blok /* timeline */ di kode editor.';
    else if (r.error) $('tlStatus').textContent = r.error;
    else {
      const len = currentLen();
      const out = r.events.filter(e => e.t >= len).length;
      $('tlStatus').textContent = `Ditemukan ${r.events.length} efek di timeline editor.` +
        (out ? ` ${out} efek berada di luar durasi ${len} dtk dan akan diabaikan.` : '');
    }
  }

  let codeTimer = null;
  $('code').addEventListener('input', () => {
    clearTimeout(codeTimer);
    codeTimer = setTimeout(() => { applyConfig(); updateTimelineInfo(); }, 400);
  });
  $('tplSelect').addEventListener('change', () => setTimeout(() => { applyConfig(); updateTimelineInfo(); }, 50));

  async function dropSfxAudio() {
    if (!sfxAudio) { sfxSig = ''; return; }
    const id = sfxAudio.id;
    sfxAudio = null;
    sfxSig = '';
    try {
      await fetch('/api/audio-delete', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id }),
      });
    } catch {}
  }

  // Membuat audio timeline dari kode editor. Hasil: 'ok' | 'none' | 'error'
  async function buildSfx(force) {
    const r = extractTimeline($('code').value);
    if (r.error) { $('tlStatus').textContent = r.error; toast(r.error, 'error'); return 'error'; }
    if (!r.found) {
      await dropSfxAudio();
      $('tlStatus').textContent = 'Belum ada blok /* timeline */ di kode editor. Render tanpa efek suara.';
      return 'none';
    }
    const len = currentLen();
    const events = r.events.filter(ev => ev.t < len).sort((a, b) => a.t - b.t);
    const skipped = r.events.length - events.length;
    if (!events.length) {
      await dropSfxAudio();
      $('tlStatus').textContent = 'Tidak ada efek di dalam durasi video. Render tanpa efek suara.';
      return 'none';
    }
    const sig = JSON.stringify([events, len]);
    if (!force && sfxAudio && sig === sfxSig) return 'ok';

    $('tlStatus').textContent = 'Membuat audio timeline...';
    const blob = await buildTimelineBlob(events, len);
    const d = await uploadBlob(blob, 'Timeline efek.wav', 'audio/wav');
    await dropSfxAudio();
    sfxAudio = { id: d.id, name: 'Timeline efek', duration: d.duration };
    sfxSig = sig;
    $('tlStatus').textContent = `Audio timeline ${events.length} efek, ${len} detik, siap dirender.` +
      (skipped ? ` ${skipped} efek di luar durasi diabaikan.` : '');
    return 'ok';
  }

  $('tlBuild').onclick = async () => {
    if (busy) return;
    $('tlBuild').disabled = true;
    try {
      applyConfig();
      const st = await buildSfx(true);
      if (st === 'ok') toast('Audio timeline siap dipakai', 'success', 'music');
      else if (st === 'none') toast('Tidak ada efek untuk dibuat', 'warn', 'plus');
    } catch (err) {
      $('tlStatus').textContent = '';
      toast('Gagal membuat audio: ' + err.message, 'error');
    } finally {
      $('tlBuild').disabled = false;
    }
  };

  $('tlClear').onclick = async () => {
    if (busy) return;
    const ok = await confirmBox('Hapus audio timeline?', 'Audio timeline yang sudah dibuat akan dihapus. Audio dibuat ulang otomatis saat Render ditekan. Blok timeline di kode tidak berubah.', { icon: 'trash', kind: 'danger', okText: 'Hapus', okClass: 'danger' });
    if (!ok) return;
    await dropSfxAudio();
    $('tlStatus').textContent = 'Audio timeline dihapus.';
    toast('Audio timeline dihapus', 'warn', 'trash');
  };

  // RENDER: terapkan config dan siapkan audio otomatis
  const renderBtn = $('render');
  const origRender = renderBtn.onclick;
  let preparing = false;
  renderBtn.onclick = async function (e) {
    if (busy || preparing) return;
    preparing = true;
    renderBtn.disabled = true;
    try {
      applyConfig();
      const st = await buildSfx(false);
      if (st === 'error') { renderBtn.disabled = false; return; }
    } catch (err) {
      renderBtn.disabled = false;
      toast('Gagal menyiapkan audio timeline: ' + err.message, 'error');
      return;
    } finally {
      preparing = false;
    }
    renderBtn.disabled = false;
    return origRender.call(renderBtn, e);
  };

  // TRANSKRIPSI
  const LANG_OPTS = LANGS.map(([v, l]) => `<option value="${v}">${l}</option>`).join('');
  const txCard = document.createElement('div');
  txCard.className = 'card';
  txCard.innerHTML = `
    <div class="card-head">
      <div class="card-title"><i class="fa-solid fa-closed-captioning"></i> Transkripsi</div>
      <span class="opt">Groq Whisper</span>
    </div>
    <p class="note">Upload audio khusus transkripsi. File ini tidak otomatis dipakai sebagai audio render.</p>
    <input type="file" id="txFile" accept="audio/*,video/mp4,video/webm" hidden>
    <div class="row-actions"><button class="btn outlined" id="txPick"><i class="fa-solid fa-file-audio"></i> Pilih file</button></div>
    <div class="audio-row" id="txFileRow" hidden style="margin-top:12px">
      <i class="fa-solid fa-file-audio"></i>
      <div class="txt"><div class="name" id="txFileName"></div><div class="meta" id="txFileMeta"></div></div>
    </div>
    <div class="select-wrap" style="margin-top:12px">
      <select id="txLang" class="field">${LANG_OPTS}</select>
      <i class="fa-solid fa-chevron-down"></i>
    </div>
    <div class="row-actions"><button class="btn filled" id="txRun"><i class="fa-solid fa-language"></i> Transkripsi</button></div>
    <div class="note" id="txInfo"></div>
    <div class="note" id="txStatus"></div>

    <div id="txOut" hidden>
      <div class="sub">Teks</div>
      <pre class="doc" id="txText"></pre>
      <div class="sub">Segmen dengan waktu</div>
      <pre class="doc" id="txSegs"></pre>
      <div class="sub">Unduh hasil</div>
      <div class="row-actions">
        <button class="btn outlined" id="txSrt"><i class="fa-solid fa-closed-captioning"></i> .srt</button>
        <button class="btn outlined" id="txJson"><i class="fa-solid fa-file-code"></i> .json</button>
        <button class="btn outlined" id="txTxt"><i class="fa-solid fa-file-lines"></i> .txt</button>
      </div>
      <div class="sub">Pakai di render</div>
      <p class="note">Salin isi SRT lalu tempel ke prop bertipe text di composition.</p>
      <div class="row-actions"><button class="btn tonal" id="txUseSrt"><i class="fa-solid fa-copy"></i> Salin isi .srt</button></div>
    </div>`;
  tlCard.after(txCard);

  let txFile = null;
  let lastTx = null;

  function buildSrt(d) {
    return (d.segments || []).map((s, i) =>
      `${i + 1}\n${fmtSrt(s.start)} --> ${fmtSrt(s.end)}\n${(s.text || '').trim()}\n`).join('\n');
  }
  function updateTxInfo() {
    const k = getKey();
    let msg;
    if (!txFile) msg = 'Pilih file audio untuk ditranskripsi.';
    else if (!k) msg = 'API key Groq belum diisi. Buka tab Setelan.';
    else msg = `Siap ditranskripsi dengan ${MODEL_LABEL}.`;
    $('txInfo').textContent = msg;
    $('txRun').disabled = !txFile || !k;
  }
  function renderTx(d) {
    lastTx = d;
    $('txOut').hidden = false;
    $('txText').textContent = d.text || '(kosong)';
    $('txSegs').textContent = (d.segments || [])
      .map(s => `${fmtT(s.start)} → ${fmtT(s.end)}  ${(s.text || '').trim()}`).join('\n') || '(tidak ada segmen)';
  }

  $('txPick').onclick = () => $('txFile').click();
  $('txFile').onchange = async e => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 25 * 1024 * 1024) return toast('File lebih dari 25 MB. Potong dulu audionya.', 'error');
    toast('Mengunggah file untuk transkripsi...', 'info', 'cloud-arrow-up');
    try {
      const d = await uploadBlob(file, file.name, file.type || 'audio/mpeg', '/api/tx-upload');
      txFile = d;
      $('txFileName').textContent = d.name;
      $('txFileMeta').textContent = fmtDurT(d.duration);
      $('txFileRow').hidden = false;
      updateTxInfo();
      toast('File siap ditranskripsi', 'success', 'closed-captioning');
    } catch (err) {
      toast('Gagal unggah: ' + err.message, 'error');
    }
  };

  $('txRun').onclick = async () => {
    if (!txFile || busy) return;
    const k = getKey();
    if (!k) return toast('Isi API key Groq di tab Setelan dulu', 'warn', 'key');
    $('txRun').disabled = true;
    $('txStatus').textContent = 'Mengirim audio ke Groq... bisa 10 sampai 60 detik.';
    try {
      const r = await fetch('/api/transcribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Groq-Key': k },
        body: JSON.stringify({ audioId: txFile.id, language: $('txLang').value }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || 'gagal');
      renderTx(d);
      $('txStatus').textContent = 'Selesai.';
      toast('Transkripsi selesai', 'success', 'closed-captioning');
    } catch (err) {
      $('txStatus').textContent = '';
      toast('Transkripsi gagal: ' + err.message, 'error');
    } finally {
      updateTxInfo();
    }
  };

  function saveFile(name, text, type) {
    const blob = new Blob([text], { type });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  const baseName = () => (txFile ? txFile.name.replace(/\.[^.]+$/, '') : 'transkripsi');

  $('txSrt').onclick = () => { if (lastTx) saveFile(baseName() + '.srt', buildSrt(lastTx), 'application/x-subrip;charset=utf-8'); };
  $('txJson').onclick = () => {
    if (!lastTx) return;
    const payload = { model: MODEL_LABEL, language: lastTx.language, duration: lastTx.duration, text: lastTx.text, segments: lastTx.segments };
    saveFile(baseName() + '.json', JSON.stringify(payload, null, 2), 'application/json;charset=utf-8');
  };
  $('txTxt').onclick = () => { if (lastTx) saveFile(baseName() + '.txt', lastTx.text || '', 'text/plain;charset=utf-8'); };
  $('txUseSrt').onclick = async () => {
    if (!lastTx) return;
    const srt = buildSrt(lastTx);
    try { await navigator.clipboard.writeText(srt); }
    catch {
      const ta = document.createElement('textarea');
      ta.value = srt; document.body.appendChild(ta); ta.select();
      document.execCommand('copy'); ta.remove();
    }
    toast('Isi SRT disalin', 'success', 'copy');
  };

  // DOKUMENTASI: Markdown ala GitHub
  const CSS_MD = 'https://cdnjs.cloudflare.com/ajax/libs/github-markdown-css/5.5.1/github-markdown-dark.min.css';
  const JS_MARKED = 'https://cdnjs.cloudflare.com/ajax/libs/marked/12.0.2/marked.min.js';
  function loadOnce(tag, attrs) {
    return new Promise(res => {
      const el = document.createElement(tag);
      Object.assign(el, attrs);
      el.onload = el.onerror = res;
      document.head.appendChild(el);
    });
  }
  const mdReady = (async () => {
    await loadOnce('link', { rel: 'stylesheet', href: CSS_MD });
    await loadOnce('script', { src: JS_MARKED });
  })();

  const pre = $('docText');
  pre.hidden = true;
  const docMd = document.createElement('div');
  docMd.id = 'docMd';
  docMd.className = 'markdown-body';
  pre.after(docMd);

  let lastRaw = '';
  const obs = new MutationObserver(async () => {
    const raw = pre.textContent;
    if (!raw || raw === lastRaw) return;
    lastRaw = raw;
    await mdReady;
    docMd.innerHTML = window.marked ? marked.parse(raw) : '<pre>' + esc(raw) + '</pre>';
  });
  obs.observe(pre, { childList: true, characterData: true, subtree: true });

  // INIT
  $('txLang').value = localStorage.getItem(LANG_STORE) || '';
  $('txLang').addEventListener('change', () => localStorage.setItem(LANG_STORE, $('txLang').value));
  refreshKeyState();
  updateTxInfo();
  syncTlLen();
  applyConfig();
  updateTimelineInfo();
})();
