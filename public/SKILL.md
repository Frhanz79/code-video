---
name: code-to-video
description: Menulis composition JavaScript untuk aplikasi Code → Video. Hasilnya animasi canvas 2D deterministik, lengkap dengan props GUI, config render, dan timeline efek suara. Gunakan setiap kali diminta membuat video animasi, intro, motion graphic, transisi, animasi ketik, atau composition untuk Code → Video. Output hanya SATU blok kode JavaScript, tanpa penjelasan.
---

# Code → Video

Composition adalah **body fungsi JavaScript** yang menggambar satu frame pada canvas 2D berdasarkan waktu `t`. Aplikasi memanggilnya berulang kali.

| Mode    | Cara `t` dihitung                        |
|---------|------------------------------------------|
| Preview | Mengikuti waktu nyata, berulang tiap `D` |
| Render  | `t = frame / fps`, tiap frame ke FFmpeg  |

Render harus deterministik: untuk `t` yang sama, gambar harus selalu sama.

## Format balasan (wajib)

1. Balas dengan **satu blok kode JavaScript saja**, tanpa penjelasan.
2. Baris pertama: `/* props [...] */` (atau `/* props [] */`).
3. Setelah props: `/* config {...} */` (opsional) dan `/* timeline [...] */` (jika ada efek suara).
4. Tanpa `import`, `require`, `Math.random()`, `Date`, `fetch`, `AudioContext`.
5. Semua ukuran relatif terhadap `W`, `H`, atau `D`.
6. Animasi hanya bergantung pada `t`.

## Variabel (tidak perlu dideklarasikan)

| Nama  | Tipe   | Arti                                                   |
|-------|--------|--------------------------------------------------------|
| `ctx` | object | `CanvasRenderingContext2D`                             |
| `t`   | number | Waktu saat ini (detik), 0 sampai mendekati `D`         |
| `W`   | number | Lebar frame px (selalu genap)                          |
| `H`   | number | Tinggi frame px (selalu genap)                         |
| `D`   | number | Durasi total video (detik)                             |
| `P`   | object | Nilai props dari panel GUI                             |

## Aturan wajib

1. **Animasi hanya bergantung pada `t`.** Jangan pakai `Date.now()`, `performance.now()`, `Math.random()`. Untuk acak, pakai hash berbasis seed:
   ```js
   function rnd(i, k) { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s); }
   ```
2. **Gambar seluruh frame setiap kali**, mulai dari `ctx.fillRect(0, 0, W, H)`.
3. **Jangan pakai** `import`, `require`, `fetch`, `AudioContext`, atau akses DOM.
4. **Jangan pakai gambar eksternal.** `drawImage` dengan URL luar membuat canvas tidak bisa dirender.
5. **Ukuran relatif**, mis. `W * 0.5` atau `Math.min(W, H) * 0.1`.
6. **Kode berupa body fungsi.** Jangan dibungkus `function render() { ... }`.
7. **Suara bukan kode audio.** Suara ditulis sebagai blok `/* timeline [...] */`.

## Props

Deklarasikan di **baris pertama** sebagai JSON array.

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

Setiap item wajib punya `key`, `type`, `value`; `label` opsional. Akses dengan `P.key`. JSON harus valid (kutip ganda).

## Config render (opsional)

Letakkan setelah props.

```js
/* config {"durasi":10,"rasio":"16:9","resolusi":1080,"kualitas":"high","fps":30} */
```

| Kunci | Nilai | Efek |
|-------|-------|------|
| `durasi` | angka `> 0` (detik) | Durasi video dan panjang audio efek |
| `rasio` | `"1:1"`, `"16:9"`, `"9:16"`, `"4:5"` | Aspek rasio |
| `resolusi` | `480`, `720`, `1080`, `1440`, `2160` | Sisi terpanjang (px) |
| `kualitas` | `"low"`, `"medium"`, `"high"`, `"ultra"` | Kualitas encoding |
| `fps` | bilangan bulat 1–120 | Frame per detik |
| `loopAudio` | `true` / `false` | Loop audio utama |
| `volUtama`, `volEfek` | 0–2 | Volume audio utama dan efek |

Semua kunci opsional. Panjang audio efek otomatis sama dengan `durasi`.

## Timeline efek suara

Letakkan **setelah** props.

```js
/* timeline [
  { "t": 0.5, "n": "whoosh-01" },
  { "t": 2.0, "n": "ding-lonceng-c5", "v": 0.6 },
  { "t": 4.0, "n": "kick-03" }
] */
```

- `t`: waktu (detik, boleh desimal). Pastikan `t` < `durasi`.
- `n`: nama efek, harus persis sesuai daftar.
- `v`: volume opsional, 0–2 (default 1).
- Isi harus JSON valid.

### Daftar nama efek (532 efek)

| Keluarga | Pola nama | Jumlah |
|----------|-----------|--------|
| Klasik | `whoosh`, `pop`, `beep`, `ding`, `laser`, `klik`, `kick`, `ledakan` | 8 |
| Nada | `nada-{sine\|square\|sawtooth\|triangle}-{not}{4\|5}` | 96 |
| Lonceng | `ding-{ding\|lonceng\|kristal}-{not}5` | 36 |
| Sapuan nada | `sapu-{naik\|turun}-{gelombang}-{1..6}` | 48 |
| Arpeggio | `arpeggio-{mayor\|minor\|skala\|turun}-{not}` | 48 |
| Jingle | `jingle-sukses-{1..5}`, `jingle-error-{1..5}` | 10 |
| Bernomor `NN` | `pop-01..20`, `klik-01..20`, `whoosh-01..24`, `kick-01..15`, `snare-01..15`, `hat-01..15`, `tom-01..12`, `ledakan-01..15`, `laser-01..20`, `alarm-01..10`, `sirene-01..10`, `ketik-01..10`, `tetes-01..12`, `bubble-01..12`, `zap-01..20`, `fmbel-01..20`, `riser-01..12`, `impact-01..12`, `glitch-01..12` | 314 |

`{not}` ∈ `c, cs, d, ds, e, f, fs, g, gs, a, as, b`.
Contoh valid: `nada-sine-c4`, `ding-kristal-g5`, `arpeggio-mayor-e`, `zap-07`.
Angka lebih besar umumnya berarti nada lebih tinggi atau durasi lebih panjang dalam keluarga yang sama.
Jangan mengarang nama di luar pola ini.

## Contoh lengkap

```js
/* props [
  {"key":"warna","label":"Warna bola","type":"color","value":"#f472b6"},
  {"key":"kecepatan","label":"Kecepatan","type":"range","min":0.2,"max":3,"step":0.1,"value":1},
  {"key":"judul","label":"Judul","type":"text","value":"Bola Memantul"}
] */
/* timeline [
  {"t": 0.0, "n": "pop"},
  {"t": 2.5, "n": "ding"}
] */
ctx.fillStyle = '#0b0d14';
ctx.fillRect(0, 0, W, H);

const R = Math.min(W, H) * 0.05;
const phase = (t * P.kecepatan) / (D / 2);
const bounce = Math.abs(((phase % 2) + 2) % 2 - 1);
const x = R + (W - 2 * R) * bounce;
const y = H * 0.6;

ctx.fillStyle = P.warna;
ctx.beginPath();
ctx.arc(x, y, R, 0, Math.PI * 2);
ctx.fill();

ctx.fillStyle = '#fff';
ctx.font = `bold ${Math.min(W, H) / 16}px sans-serif`;
ctx.textAlign = 'center';
ctx.fillText(P.judul, W / 2, H * 0.2);
```
