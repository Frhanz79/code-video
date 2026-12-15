# Code → Video

> Dokumen ini adalah **skill** untuk AI agent. Berikan seluruh isi dokumen ini
> saat meminta composition. Balas dengan **satu blok kode** saja.

## Daftar isi

- [Gambaran umum](#gambaran-umum)
- [Variabel](#variabel)
- [Aturan wajib](#aturan-wajib)
- [Helper bawaan](#helper-bawaan)
- [Props](#props)
- [Config render](#config-render)
- [Timeline efek suara](#timeline-efek-suara)
- [Gambar](#gambar)
- [Kapsyen](#kapsyen)
- [Contoh lengkap](#contoh-lengkap)
- [Format balasan AI](#format-balasan-ai)
- [Cek kode](#cek-kode)
- [Transkripsi](#transkripsi)
- [Galeri dan penyimpanan](#galeri-dan-penyimpanan)
- [Batasan](#batasan)

---

## Gambaran umum

Composition adalah **body fungsi JavaScript** yang menggambar satu frame pada canvas 2D
berdasarkan waktu `t`. Aplikasi memanggil fungsi ini berulang kali:

| Mode    | Cara `t` dihitung                                  |
|---------|----------------------------------------------------|
| Preview | Mengikuti waktu nyata, berulang tiap `D`           |
| Render  | `t = frame / fps`, setiap frame dikirim ke FFmpeg  |

> **Penting:** render harus deterministik. Untuk `t` yang sama, gambar harus selalu sama.

---

## Variabel

| Nama  | Tipe   | Arti                                                      |
|-------|--------|-----------------------------------------------------------|
| `ctx` | object | Context canvas 2D (`CanvasRenderingContext2D`)            |
| `t`   | number | Waktu saat ini dalam detik, dari `0` sampai mendekati `D` |
| `W`   | number | Lebar frame dalam piksel (selalu genap)                   |
| `H`   | number | Tinggi frame dalam piksel (selalu genap)                  |
| `D`   | number | Durasi total video dalam detik                            |
| `P`   | object | Nilai props dari panel GUI                                |
| `C`   | object | Kapsyen yang aktif pada waktu `t` (lihat [Kapsyen](#kapsyen)) |
| `captions` | array | Semua segmen kapsyen yang dimuat (kosong jika tidak ada) |

Composition **tidak** perlu mendeklarasikan `ctx`, `t`, `W`, `H`, `D`, `P`, `C`, atau `captions`.
Helper seperti `rnd`, `clamp`, dan `easeOut` juga sudah tersedia (lihat bagian berikutnya).

---

## Aturan wajib

1. **Animasi hanya bergantung pada `t`.** Jangan pakai `Date.now()`, `performance.now()`, atau `Math.random()`.
   Untuk angka acak, gunakan fungsi hash berbasis seed:

   ```js
   function rnd(i, k) { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s); }
   ```

2. **Gambar seluruh frame setiap kali**, mulai dari `ctx.fillRect(0, 0, W, H)`.
3. **Jangan pakai** `import`, `require`, `fetch`, `AudioContext`, atau akses DOM.
4. **Jangan pakai gambar eksternal.** `drawImage` dengan URL luar membuat canvas tidak bisa dirender.
5. **Ukuran relatif.** Hitung dari `W` dan `H`, misalnya `W * 0.5` atau `Math.min(W, H) * 0.1`.
6. **Kode berupa body fungsi.** Jangan membungkus dengan `function render() { ... }`.
7. **Suara tidak ditulis sebagai kode audio.** Suara ditulis sebagai blok `/* timeline [...] */` (lihat bagian Timeline).
8. **Jangan bergantung pada frame sebelumnya.** Hasil untuk `t` tertentu harus selalu sama, apa pun yang digambar sebelumnya. Jangan membuat jejak dengan tidak membersihkan kanvas.
9. **Jangan pakai** `setTimeout`, `setInterval`, atau `requestAnimationFrame`. Semua dihitung dari `t`.

---

## Helper bawaan

Fungsi berikut sudah tersedia di semua composition. **Tidak perlu** ditulis ulang.

| Nama | Arti |
|------|------|
| `rnd(i, k = 0)` | Angka acak 0 sampai 1 berbasis seed (deterministik) |
| `clamp(v, a = 0, b = 1)` | Batasi `v` ke rentang `a` sampai `b` |
| `lerp(a, b, x)` | Interpolasi linear dari `a` ke `b` |
| `prog(t, a, b)` | Progres 0 sampai 1 saat waktu bergerak dari `a` ke `b` |
| `easeIn(p)`, `easeOut(p)`, `easeInOut(p)` | Kurva percepatan untuk `p` 0 sampai 1 |
| `TAU` | `Math.PI * 2` |
| `fitImage(img, x, y, w, h, cover)` | Gambar `img` ke kotak; `cover = true` memenuhi kotak |
| `wrapText(teks, lebarMaks)` | Pecah teks jadi array baris, memakai `ctx.font` yang aktif |

Contoh: `ctx.globalAlpha = easeOut(prog(t, 0, 1));` memunculkan elemen selama 1 detik pertama.

Boleh menulis `const clamp = ...` atau `function rnd() {...}` sendiri. Versi milikmu yang dipakai dan tidak terjadi error.

---

## Props

Deklarasikan di **baris pertama** sebagai blok `/* props [...] */` berisi JSON array.

```js
/* props [
  {"key":"judul","label":"Judul","type":"text","value":"Halo Dunia"},
  {"key":"warna","label":"Warna","type":"color","value":"#f472b6"},
  {"key":"ukuran","label":"Ukuran","type":"range","min":10,"max":200,"step":1,"value":80},
  {"key":"jumlah","label":"Jumlah","type":"number","min":1,"max":50,"step":1,"value":10},
  {"key":"aktif","label":"Bayangan","type":"checkbox","value":true}
] */
```

| `type`     | Field tambahan       | Nilai di `P`       |
|------------|----------------------|--------------------|
| `text`     | —                    | `string`           |
| `color`    | —                    | `string` `#rrggbb` |
| `range`    | `min`, `max`, `step` | `number`           |
| `number`   | `step` (opsional)    | `number`           |
| `checkbox` | —                    | `boolean`          |
| `image`    | `value` (boleh `""`) | `HTMLImageElement` atau `null` |

Setiap item wajib punya `key`, `type`, dan `value`. `label` opsional.
Akses dengan `P.key`. Jika tidak ada blok props, `P` tetap objek kosong.

---

## Config render

Blok `config` membuat pengaturan render **mengikuti kode**. Letakkan setelah blok props.

```js
/* config {"durasi":10,"rasio":"16:9","resolusi":1080,"kualitas":"high","fps":30} */
```

| Kunci | Nilai | Efek |
|-------|-------|------|
| `durasi` | angka `> 0` (detik) | Durasi video, sekaligus panjang audio efek |
| `rasio` | `"1:1"`, `"16:9"`, `"9:16"`, `"4:5"` | Aspek rasio |
| `resolusi` | `480`, `720`, `1080`, `1440`, `2160` | Sisi terpanjang (px) |
| `kualitas` | `"low"`, `"medium"`, `"high"`, `"ultra"` | Kualitas encoding |
| `fps` | bilangan bulat 1 sampai 120 | Frame per detik |
| `loopAudio` | `true` / `false` | Loop audio utama |
| `volUtama`, `volEfek` | 0 sampai 2 | Volume audio utama dan efek |

- Semua kunci opsional. Kunci yang tidak ditulis tidak mengubah pengaturan manual.
- Panjang audio efek **otomatis sama dengan `durasi`**, dan audio timeline dibuat otomatis saat **Render** ditekan.
- Audio utama dipotong sesuai `durasi`, atau diulang jika `loopAudio` bernilai `true`.
- Saklar **Config dari kode** di tab Render bisa mematikan fitur ini.

---

## Timeline efek suara

Efek suara ditulis di **blok timeline** dalam kode yang sama. Aplikasi membaca blok ini
dan membuat audio dari daftar efek tersebut. Letakkan **setelah** blok props.

```js
/* timeline [
  { "t": 0.5, "n": "whoosh-01" },
  { "t": 2.0, "n": "ding-lonceng-c5", "v": 0.6 },
  { "t": 4.0, "n": "kick-03" }
] */
```

- `t`: waktu dalam detik (angka, boleh desimal).
- `n`: nama efek (lihat tabel di bawah). Nama harus persis.
- `v`: volume efek, opsional, 0 sampai 2 (default 1).
- Isi blok **harus JSON valid** dengan tanda kutip ganda.
- Panjang audio efek otomatis sama dengan durasi video. Jika saklar **Config dari kode** dimatikan, panjangnya bisa diatur manual di kartu **Efek suara** di tab Render.

### Daftar nama efek (532 efek)

| Keluarga | Pola nama | Jumlah |
|----------|-----------|--------|
| Klasik | `whoosh`, `pop`, `beep`, `ding`, `laser`, `klik`, `kick`, `ledakan` | 8 |
| Nada | `nada-{sine\|square\|sawtooth\|triangle}-{not}{4\|5}` | 96 |
| Lonceng | `ding-{ding\|lonceng\|kristal}-{not}5` | 36 |
| Sapuan nada | `sapu-{naik\|turun}-{gelombang}-{1..6}` | 48 |
| Arpeggio | `arpeggio-{mayor\|minor\|skala\|turun}-{not}` | 48 |
| Jingle | `jingle-sukses-{1..5}`, `jingle-error-{1..5}` | 10 |
| Bernomor `NN` | `pop-01..20`, `klik-01..20`, `whoosh-01..24`, `kick-01..15`, `snare-01..15`, `hat-01..15`, `tom-01..12`, `ledakan-01..15`, `laser-01..20`, `alarm-01..10`, `sirene-01..10`, `ketik-01..10`, `tetes-01..12`, `bubble-01..12`, `zap-01..20`, `fmbel-01..20`, `riser-01..12`, `impact-01..12`, `glitch-01..12` | 286 |

`{not}` adalah salah satu dari: `c`, `cs`, `d`, `ds`, `e`, `f`, `fs`, `g`, `gs`, `a`, `as`, `b`.
Contoh nama valid: `nada-sine-c4`, `ding-kristal-g5`, `arpeggio-mayor-e`, `zap-07`.

Angka makin besar umumnya berarti nada makin tinggi atau durasi makin panjang dalam keluarga yang sama.
Tab **Render > Efek suara > Katalog efek** bisa dipakai untuk mencari dan memutar semua efek.

### Cara memakai timeline di render

1. Tulis blok `/* timeline [...] */` di kode editor.
2. Buka tab **Render**, kartu **Efek suara**, lalu tekan **Buat audio timeline**.
3. Render memakai audio utama dan audio timeline sekaligus.

> Setiap kali timeline berubah, tekan **Buat audio timeline** lagi agar perubahan ikut render.

---

## Gambar

Untuk logo, foto, atau ikon dari pengguna, deklarasikan prop bertipe `image`. Aplikasi menampilkan tombol unggah, lalu `P.key` berisi gambar siap pakai atau `null` jika belum ada.

```js
/* props [
  {"key":"logo","label":"Logo","type":"image","value":""}
] */
function fitImage(img, x, y, w, h, cover) {
  const r = (cover ? Math.max : Math.min)(w / img.naturalWidth, h / img.naturalHeight);
  const iw = img.naturalWidth * r, ih = img.naturalHeight * r;
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  ctx.drawImage(img, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih);
  ctx.restore();
}
if (P.logo) fitImage(P.logo, W * 0.3, H * 0.3, W * 0.4, H * 0.2, false);
```

- Selalu cek `if (P.logo)` dan sediakan tampilan cadangan.
- Jangan memakai `new Image()` atau URL gambar eksternal.
- Format PNG, JPEG, WebP, GIF (frame pertama), maksimal 15 MB. Disarankan maksimal 4096 px.

---

## Kapsyen

Kapsyen dari transkripsi (atau file `.srt`) bisa dipakai langsung di composition. Muat dulu di tab **Render**:
transkripsi audio lalu tekan **Pakai sebagai kapsyen**, atau tekan **Impor .srt**. Kapsyen tersimpan di browser.

Variabel `C` berisi kapsyen yang aktif pada waktu `t`:

| Kunci | Arti |
|-------|------|
| `C.active` | `true` bila ada kapsyen pada `t`, `false` di celah antar segmen |
| `C.text` | Teks lengkap segmen |
| `C.index` | Nomor segmen (mulai 0), `-1` bila tidak aktif |
| `C.start`, `C.end` | Waktu mulai dan selesai segmen (detik) |
| `C.p` | Progres segmen, 0 sampai 1 |
| `C.a` | Opasitas untuk fade masuk dan keluar, 0 sampai 1 |
| `C.words` | Array kata. Tiap kata: `w` (teks), `start`, `end`, `p` (progres kata), `on` (sudah mulai diucapkan), `now` (sedang diucapkan) |
| `C.word` | Indeks kata yang sedang diucapkan, `-1` bila tidak ada |

`captions` berisi semua segmen: `[{ start, end, text, words }]`. Array ini kosong bila belum ada kapsyen,
jadi selalu cek `captions.length` dan sediakan tampilan cadangan.

```js
if (C.active) {
  ctx.globalAlpha = C.a;
  ctx.fillStyle = '#fff';
  ctx.font = 'bold ' + (Math.min(W, H) / 12) + 'px sans-serif';
  ctx.textAlign = 'center';
  wrapText(C.text, W * 0.8).forEach((baris, i) => ctx.fillText(baris, W / 2, H * 0.7 + i * H * 0.08));
  ctx.globalAlpha = 1;
}
```

Template **Kapsyen** di tab Editor adalah contoh lengkap dengan sorotan kata yang sedang diucapkan.
Jika Groq tidak mengirim waktu per kata, waktu kata dibagi rata menurut panjang kata di dalam segmen.

---

## Contoh lengkap

Bola memantul dengan props, config, helper, dan timeline:

```js
/* props [
  {"key":"judul","label":"Judul","type":"text","value":"Bola Memantul"},
  {"key":"warna","label":"Warna bola","type":"color","value":"#f472b6"},
  {"key":"latar","label":"Warna latar","type":"color","value":"#0b0d14"},
  {"key":"kecepatan","label":"Kecepatan","type":"range","min":0.2,"max":3,"step":0.1,"value":1}
] */
/* config {"durasi":6,"rasio":"16:9","resolusi":720,"fps":30} */
/* timeline [
  {"t": 0.0, "n": "pop"},
  {"t": 1.0, "n": "ding", "v": 0.6}
] */
const u = Math.min(W, H);

// latar penuh, selalu digambar di awal tiap frame
ctx.fillStyle = P.latar;
ctx.fillRect(0, 0, W, H);

// bola memantul kiri-kanan
const R = u * 0.05;
const phase = (t * P.kecepatan) / (D / 2);
const bounce = Math.abs(((phase % 2) + 2) % 2 - 1);
ctx.fillStyle = P.warna;
ctx.beginPath();
ctx.arc(R + (W - 2 * R) * bounce, H * 0.6, R, 0, TAU);
ctx.fill();

// judul muncul perlahan selama 1 detik pertama
ctx.save();
ctx.globalAlpha = easeOut(prog(t, 0, 1));
ctx.fillStyle = '#fff';
ctx.font = 'bold ' + (u / 16) + 'px sans-serif';
ctx.textAlign = 'center';
ctx.fillText(P.judul, W / 2, H * 0.2);
ctx.restore();
```

---

## Format balasan AI

Minta balasan dalam bentuk berikut:

1. **Kode saja**, dalam satu blok, tanpa penjelasan panjang.
2. Baris pertama berisi `/* props [...] */` (atau `/* props [] */`).
3. Blok `/* timeline [...] */` jika ada efek suara, ditempatkan setelah props.
4. Tanpa `import`, `require`, `Math.random()`, `Date`, `fetch`, atau `AudioContext`.
5. Semua ukuran relatif terhadap `W`, `H`, atau `D`.
6. Animasi hanya bergantung pada `t`.

**Contoh prompt:**

> Buatkan composition untuk aplikasi Code → Video mengikuti skill terlampir.
> Tema: logo lingkaran yang membesar lalu muncul teks nama perusahaan, dengan efek
> whoosh di awal dan ding saat teks muncul. Props: warna latar, warna lingkaran, teks.
> Balas dengan kode saja.

---

## Cek kode

Kartu **Cek kode** di tab Editor memeriksa kode sebelum dirender. Pemeriksaan yang sama otomatis berjalan saat **Render** ditekan.
Kode yang dihasilkan AI sebaiknya lolos tanpa error.

| Jenis | Yang diperiksa |
|-------|----------------|
| Error | `Math.random`, `Date`, `performance.now`, `fetch`, `import`/`require`, `AudioContext`, `new Image`, akses DOM, timer, `eval` |
| Error | Blok `props`, `config`, `timeline` bukan JSON valid, key props ganda, nama efek yang tidak ada |
| Error | Fungsi pembungkus seperti `function render()` yang tidak pernah dipanggil, error saat kode dijalankan |
| Peringatan | Tidak ada `fillRect(0, 0, W, H)`, `save()` dan `restore()` tidak seimbang, `P.xxx` yang tidak ada di props |
| Peringatan | Gambar untuk `t` yang sama berubah-ubah (bergantung pada frame sebelumnya), frame polos satu warna |

Jika ada error saat Render ditekan, aplikasi bertanya dulu apakah tetap dilanjutkan.

---

## Transkripsi

Kartu **Transkripsi** di tab Render memakai Groq (`whisper-large-v3-turbo`).
File transkripsi diunggah terpisah dan tidak ikut render.

1. Isi API key di tab **Setelan** (diawali `gsk_`).
2. Pilih file (maks 25 MB), pilih bahasa, lalu tekan **Transkripsi**.
3. Unduh hasil sebagai `.srt`, `.json`, atau `.txt`, atau tekan **Pakai sebagai kapsyen** untuk dipakai di composition.

---

## Galeri dan penyimpanan

- Setelah render selesai, aplikasi **otomatis membuka tab Galeri**.
- Video disimpan di `output/` dan tampil di Galeri.
- Tombol **Pindah** menyalin video ke `Movies/CodeVideo` di penyimpanan HP.
  Jalankan `termux-setup-storage` sekali terlebih dahulu.
- Composition bisa disimpan di tab **Simpan** (di browser) atau diekspor sebagai `.json`.

---

## Batasan

- Render 4K dan durasi panjang butuh waktu lama dan RAM besar. Untuk tes, gunakan 480p atau 720p.
- Preview dan render butuh server Termux yang aktif.
- Render berjalan di browser, jadi layar dan tab harus tetap aktif. Aplikasi meminta layar tetap menyala selama render, tetapi itu hanya bekerja di `localhost` atau HTTPS.
- Secara default server hanya menerima koneksi dari perangkat yang sama (`127.0.0.1`). Untuk membukanya dari perangkat lain di jaringan yang sama, jalankan `HOST=0.0.0.0 node server.js`. Server tidak memakai login, jadi jangan lakukan itu di jaringan publik.
- Efek suara hanya bisa dipilih dari daftar efek yang tersedia, tidak bisa dibuat dengan kode audio di dalam composition.
- Transkripsi butuh koneksi internet dan API key Groq.
