
# Code → Video

Code → Video is a lightweight, self-hosted web application that generates MP4 videos from JavaScript canvas code. Write a composition once, preview it in the browser, and render it on the server with FFmpeg. The application is designed to run on Android through Termux, but it works on any system with Node.js and FFmpeg installed.

> **Latest update: 15 December 2026.** See [What's New](#whats-new-15-december-2026) below.

---

## What's New (15 December 2026)

### New
- **Keep screen awake while rendering.** The app now requests a Wake Lock during render and re-acquires it when you come back to the tab. It only works on `localhost` or HTTPS; otherwise you get a one-time notice.
- **Code check.** New "Cek kode" card in the Editor tab, and the same check runs automatically before every render. It flags rule violations (`Math.random`, `Date`, `fetch`, `import`, DOM access, timers, ...), broken `props` / `config` / `timeline` JSON (with the line number), unknown sound effect names, duplicate prop keys, unbalanced `save()` / `restore()`, and runs a few test frames to catch runtime errors and frames that depend on previous frames. Errors ask for confirmation before rendering; warnings are shown as a toast.
- **Captions.** Transcribe audio (Groq Whisper, now with word-level timestamps) and press "Pakai sebagai kapsyen", or import an `.srt` file. Compositions get `C` (active caption, with per-word timing and fade) and `captions` (all segments). New **Kapsyen** template with karaoke-style word highlighting.
- **Built-in helpers** available in every composition: `rnd`, `clamp`, `lerp`, `prog`, `easeIn`, `easeOut`, `easeInOut`, `TAU`, `fitImage`, `wrapText`. Defining your own function or const with the same name still works.

### Fixed
- `docs.md`: the full example had invalid props JSON (missing comma), a duplicate `warna` key, and a background fill that erased the logo. Rewritten and verified with the new code check.
- `docs.md`: the numbered effects row said 314; the correct count is 286 (total of 532 effects is unchanged).
- `docs.md`: effect audio length is described consistently (follows the video duration unless "Config dari kode" is off). Table of contents now lists every section.
- Server now listens on `127.0.0.1` by default. To open it from another device on the same network: `HOST=0.0.0.0 node server.js` (there is no login, so avoid public networks). `PORT` can also be set.
- Service worker pre-caches `extra.js`, `media.js`, and `plus.js` (cache version bumped to `v2`).
- Missing FFmpeg now fails immediately with "run: pkg install ffmpeg" instead of timing out.
- A stalled browser is detected after 45 seconds instead of 20, so very heavy compositions are not cancelled by mistake.

---

> **Latest update: 2 December 2026.** See [What's New](#whats-new-2-december-2026) below.

---

## What's New (2 December 2026)

### New features

| Area | Update |
|------|--------|
| **Render config in code** | A new `/* config {...} */` block sets duration, aspect ratio, resolution, quality, FPS, audio loop, and volumes straight from the composition. The render settings and the sound-effect audio length follow the code automatically. A switch in the Render tab turns this off. |
| **Sound-effect timeline** | A new `/* timeline [...] */` block lists sound effects by time. The audio is generated in the browser and **built automatically when you press Render**. Each event can have its own volume (`"v"`). |
| **532 synthetic sound effects** | Whoosh, pop, click, kick, snare, hi-hat, explosion, laser, bells, arpeggios, typing, risers, impacts, glitches, jingles, and more. All generated with the Web Audio API, with no external files. A searchable catalog with preview playback is built into the Render tab. |
| **Separate volume controls** | Main audio and sound effects have their own volume sliders (0 to 200%), mixed by FFmpeg so one never changes the other. |
| **Audio transcription (Groq)** | Upload audio and transcribe it with Groq Whisper (`whisper-large-v3-turbo`). Export as `.srt`, `.json`, or `.txt`. The API key is entered in Settings and stored in the browser's `localStorage`. See [Transcription with Groq](#transcription-with-groq). |
| **Settings tab** | Groq API key management and storage tools. |
| **Storage cleanup** | Usage overview plus one-tap cleanup: temporary files, videos older than 7 days, render history, app cache, all videos, or all data. Temporary files older than 24 hours are removed automatically every hour. |
| **Gallery thumbnails** | Videos appear as lightweight thumbnails and only load when tapped. Only one video decodes at a time. |
| **Video Range requests** | The server supports HTTP Range for smooth playback and seeking of large videos. |
| **Auto-open Gallery** | When a render finishes, the app opens the Gallery automatically instead of showing the result in the Render tab. |
| **Render history card** | A card at the top of the Render tab shows running and recent renders. It reappears after a page reload while a render is still running. |
| **System info dropdown** | RAM, swap, temperature, disk space, and Node/FFmpeg memory. It only polls while open, and CPU usage was intentionally removed. |
| **Unlimited custom duration** | Any duration above 0 seconds is accepted. A warning appears above 120 seconds. |
| **Android-style UI and PWA** | Material 3 style layout with a bottom navigation bar, template dropdown, per-tab scroll position, snackbar notifications, and an installable PWA (manifest, service worker, icons). |
| **GitHub-style docs** | The Docs tab renders `docs.md` as Markdown. The same file works as a skill for AI agents. A more detailed `skill.md` is also provided. |

### Reliability and memory improvements

- **Batch frame upload.** Frames are sent as raw RGBA in batches of about 8 MB (`/api/batch`) and streamed straight to FFmpeg. A 4K frame is about 33 MB, so 4K sends one frame per batch and server memory stays flat. This replaces the old one-request-per-frame `/api/frame`.
- **Crash recovery.** The code, props, and render settings are autosaved as a draft and restored after the tab crashes. If a render was interrupted unexpectedly, the app warns you on the next launch.
- **Lighter after rendering.** The large canvas is released after a render, and the Gallery opens 0.8 seconds later so memory can settle.
- **Clean failures.** A failed, aborted, or interrupted render deletes its half-written video. The server also removes leftovers when it restarts.
- **Disk protection.** A render is refused with a clear message if less than 300 MB of disk is free.
- **Missing audio is an error.** If an audio file is no longer on the server, the render stops with a message instead of silently rendering without sound.
- **Server stability.** Uncaught errors are logged instead of crashing the server, and the stale-render timeout is now 20 seconds.

### Compatibility notes

- **Node.js 18 or later is now required.** Transcription uses the built-in `fetch`, `FormData`, and `Blob`.
- Existing compositions keep working. The `config` and `timeline` blocks are optional.
- Sound effects cannot be written as audio code inside a composition. They are declared in the `timeline` block.

---

## Features

- Canvas 2D composition editor with built-in templates (2D and 3D)
- Automatic property panel generated from a JSON schema embedded in the composition
- Live preview with deterministic, time-based animation
- Frame-by-frame rendering in the browser, encoded to H.264 MP4 by FFmpeg on the server
- Render settings that can be controlled from the code (`config` block)
- Optional main audio track with looping and volume control
- Sound-effect timeline with 532 built-in effects and per-event volume
- Audio transcription with Groq Whisper, exported as SRT, JSON, or TXT
- Resolution up to 4K, four quality presets, 24/30/60 FPS, and unlimited custom duration
- Render history that persists across page reloads
- Video gallery with thumbnails, download, move, and delete actions
- Storage cleanup tools and automatic cleanup of temporary files
- Local storage of saved compositions, plus import and export as JSON files
- Installable as a PWA

## Requirements

- Node.js 18 or later
- FFmpeg, including `ffmpeg` and `ffprobe`, available in `PATH`
- A modern browser with Canvas 2D and Web Audio support
- Internet access to load Font Awesome and the Markdown renderer from a CDN (optional; the app stays functional without them)
- Internet access and a Groq API key for transcription (optional)

### Installing on Termux (Android)

```bash
pkg update && pkg upgrade -y
pkg install -y nodejs ffmpeg git
node -v                # must be v18 or newer
termux-setup-storage   # required only if you want to move videos to shared storage
```

## Installation

```bash
git clone https://github.com/Frhanz79/code-video.git
cd code-video
node server.js
```

The server starts on port 3000. Open `http://localhost:3000` in your browser. On a phone running Termux, open the same address in Chrome or Firefox. To install it as an app, use the browser menu and choose **Install app** or **Add to Home screen**.

The application has no npm dependencies. It uses only Node.js built-in modules.

## Project Structure

```
code-video/
├── server.js        HTTP server, job management, FFmpeg control, storage cleanup, Groq proxy
├── gen-icons.js     Generates the PWA icons
├── public/
│   ├── index.html   Application layout
│   ├── style.css    Styling
│   ├── app.js       Client logic: preview, rendering, gallery, props, drafts
│   ├── extra.js     Settings, config block, sound effects, timeline, transcription, docs rendering
│   ├── templates.js Built-in composition templates
│   ├── docs.md      Composition reference (also usable as an AI skill)
│   ├── manifest.json PWA manifest
│   ├── sw.js        Service worker
│   └── icons/       PWA icons
├── output/          Rendered videos (created automatically)
│   └── thumbs/      Gallery thumbnails (created automatically)
├── tmp/             Temporary audio files (created automatically)
└── jobs.json        Render history (created automatically)
```

## Usage

1. **Editor:** Select a template or write your own composition. The property panel updates automatically.
2. **Render:** Use **Preview** to check the animation. Settings follow the `config` block if the composition has one. Select **Render**. The sound-effect audio is generated automatically.
3. **Gallery:** Play, download, move, or delete rendered videos. The app opens here when a render finishes.
4. **Saved:** Store compositions in the browser, or export them as `.json` files.
5. **Docs:** View, copy, or download the composition reference.
6. **Settings:** Add your Groq API key and manage storage.

Keep the browser tab open and the screen active during rendering. The server stops a render if it receives no frames for 20 seconds.

## Composition Format

A composition is the body of a JavaScript function. The following variables are available:

| Name  | Type   | Description                                      |
|-------|--------|--------------------------------------------------|
| `ctx` | object | 2D canvas rendering context                      |
| `t`   | number | Current time in seconds                          |
| `W`   | number | Frame width in pixels                            |
| `H`   | number | Frame height in pixels                           |
| `D`   | number | Total video duration in seconds                  |
| `P`   | object | Current values of the properties                 |

A composition can start with up to three optional blocks, in this order: `props`, `config`, `timeline`.

### Props

A JSON array in a comment block that builds the property panel:

```js
/* props [
  {"key":"color","label":"Color","type":"color","value":"#f472b6"},
  {"key":"speed","label":"Speed","type":"range","min":0.2,"max":3,"step":0.1,"value":1}
] */
```

Supported property types are `text`, `color` (`#rrggbb` only), `range`, `number`, and `checkbox`.

### Config

A JSON object that sets the render settings from the code:

```js
/* config {"durasi":10,"rasio":"16:9","resolusi":1080,"kualitas":"high","fps":30} */
```

| Key         | Valid values                                  | Effect                                              |
|-------------|-----------------------------------------------|-----------------------------------------------------|
| `durasi`    | number greater than 0 (seconds)               | Video duration. Also the sound-effect audio length. |
| `rasio`     | `"1:1"`, `"16:9"`, `"9:16"`, `"4:5"`          | Aspect ratio                                        |
| `resolusi`  | `480`, `720`, `1080`, `1440`, `2160`          | Longest side in pixels                              |
| `kualitas`  | `"low"`, `"medium"`, `"high"`, `"ultra"`      | Encoding quality                                    |
| `fps`       | integer from 1 to 120                         | Frames per second                                   |
| `loopAudio` | `true` or `false`                             | Loop the main audio if it is shorter                |
| `volUtama`  | number from 0 to 2                            | Main audio volume                                   |
| `volEfek`   | number from 0 to 2                            | Sound-effect volume                                 |

All keys are optional. Keys you leave out keep the manual setting. The **Config from code** switch in the Render tab turns this feature off.

### Timeline

A JSON array of sound events:

```js
/* timeline [
  {"t":0.15,"n":"whoosh-03","v":0.6},
  {"t":4.55,"n":"klik-05"},
  {"t":7.1,"n":"ding-kristal-e5","v":0.7}
] */
```

| Field | Meaning                                                    |
|-------|------------------------------------------------------------|
| `t`   | Start time in seconds. Events at or after the duration are ignored. |
| `n`   | Effect name. It must match the catalog exactly.            |
| `v`   | Optional volume from 0 to 2 (default 1).                   |

Both `config` and `timeline` must be valid JSON: double quotes, no trailing commas, and no comments inside. Do not use other block comments that start with the words `props`, `config`, or `timeline`.

### Rules for Compositions

- Animation must depend only on `t`. Do not use `Date.now()`, `performance.now()`, or `Math.random()`. Use a seeded hash function when randomness is needed.
- Do not keep state between frames. Compute everything from `t`.
- Draw the entire frame on every call, starting with a background fill.
- Wrap the composition in `ctx.save()` and `ctx.restore()`, because canvas state such as `globalAlpha` persists between frames.
- Do not use `import`, `require`, `fetch`, `AudioContext`, or DOM access.
- Do not use external images or fonts. `drawImage` with remote URLs will taint the canvas and prevent rendering.
- Express sizes and positions relative to `W`, `H`, or `D` so that the composition works at any resolution and aspect ratio.

Refer to `public/docs.md` in the application for the complete reference and examples.

## Sound Effects

There are **532** built-in effects. Numbers are always two digits (`01`, not `1`). The in-app catalog (Render tab, **Sound effects** card) lets you search, preview, and copy each effect as JSON.

| Family      | Name pattern                                                   | Count |
|-------------|----------------------------------------------------------------|-------|
| Classic     | `whoosh`, `pop`, `beep`, `ding`, `laser`, `klik`, `kick`, `ledakan` | 8 |
| Tones       | `nada-{sine\|square\|sawtooth\|triangle}-{note}{4\|5}`         | 96    |
| Bells       | `ding-{ding\|lonceng\|kristal}-{note}5`                        | 36    |
| Sweeps      | `sapu-{naik\|turun}-{wave}-{1..6}`                             | 48    |
| Arpeggios   | `arpeggio-{mayor\|minor\|skala\|turun}-{note}`                 | 48    |
| Jingles     | `jingle-sukses-{1..5}`, `jingle-error-{1..5}`                  | 10    |
| Numbered    | `pop`, `klik`, `whoosh`, `kick`, `snare`, `hat`, `tom`, `ledakan`, `laser`, `alarm`, `sirene`, `ketik`, `tetes`, `bubble`, `zap`, `fmbel`, `riser`, `impact`, `glitch` with `-01` upward | 286 |

`{note}` is one of `c`, `cs`, `d`, `ds`, `e`, `f`, `fs`, `g`, `gs`, `a`, `as`, `b`. Example names: `whoosh-07`, `klik-05`, `ding-kristal-e5`, `arpeggio-mayor-g`, `impact-04`.

Sync tips:

- Sweep sounds (`whoosh`, `riser`) should start 0.1 to 0.25 seconds before the visual movement.
- Hit sounds (`klik`, `pop`, `impact`, `ding`) should start exactly when the visual event happens.
- Keep no more than three effects active at the same time.

## Render Settings

| Setting      | Options                                                              |
|--------------|----------------------------------------------------------------------|
| Resolution   | 480p, 720p, 1080p, 1440p, 2160p (longest side)                       |
| Aspect ratio | 1:1, 16:9, 9:16, 4:5                                                 |
| Quality      | Low (ultrafast, CRF 28), Medium (veryfast, CRF 23), High (medium, CRF 20), Ultra (slow, CRF 16) |
| FPS          | 24, 30, 60 in the UI (1 to 120 through the `config` block or API)    |
| Duration     | 3, 5, 10 seconds, or any custom value above 0                        |

Maximum frame size is 3840 × 2160. Width and height must be even numbers. Durations above 120 seconds trigger a warning because rendering takes significantly longer and uses more memory.

## Audio

Audio is optional. Supported formats include MP3, WAV, M4A, OGG, AAC, and FLAC, with a maximum file size of 60 MB.

- **Main audio:** upload a file in the Audio card. Enable **Loop audio** to repeat a shorter track. A longer track is trimmed to the video length. Volume ranges from 0 to 200%.
- **Sound effects:** generated from the `timeline` block. The audio length equals the video duration when **Config from code** is on. It is rebuilt automatically when you press Render if the timeline or duration changed.
- Both tracks are mixed by FFmpeg with independent volumes.

---

## Transcription with Groq

The app can transcribe audio to text with Groq's hosted Whisper model (`whisper-large-v3-turbo`). It produces plain text, timed segments, and downloadable `.srt`, `.json`, and `.txt` files. Transcription is optional and uses its own upload, separate from the render audio.

### Step 1: Create a Groq account

1. Open [console.groq.com](https://console.groq.com) in your browser.
2. Sign up or log in. You can use Google, GitHub, or an email address.
3. Confirm your email if Groq asks for it.

### Step 2: Create an API key

1. In the Groq console, open **API Keys** from the left menu (or go directly to [console.groq.com/keys](https://console.groq.com/keys)).
2. Tap **Create API Key**.
3. Enter a name you will recognize, for example `code-video-termux`. If the form asks for an expiration, choose one or leave it empty.
4. Tap **Submit**.
5. **Copy the key right away.** Groq shows the full key only once. It starts with `gsk_`.

> Button labels and layout may change slightly over time. If you cannot find an option, look for "API Keys" in the console menu.

### Step 3: Add the key to the app

1. In Code → Video, open the **Settings** tab.
2. Paste the key into **Groq API key**.
3. Tap **Save**. The field shows a masked version such as `gsk_••••abcd`.

The key is stored in your browser's `localStorage` on this device. To remove it, tap **Delete key**.

### Step 4: Transcribe

1. Open the **Render** tab and find the **Transcription** card.
2. Tap **Choose file** and select an audio file (maximum 25 MB).
3. Choose the spoken language, or leave it on **Automatic**.
4. Tap **Transcribe** and wait about 10 to 60 seconds.
5. Copy the text, or download `.srt`, `.json`, or `.txt`.

Groq accepts `flac`, `mp3`, `mp4`, `mpeg`, `mpga`, `m4a`, `ogg`, `wav`, and `webm`. Other formats may be rejected.

### Limits and privacy

- **File size:** the app limits transcription files to 25 MB, which matches the free-tier limit. Cut longer audio into parts first.
- **Rate limits:** Groq limits requests and audio minutes per account. If you hit a limit, wait and try again.
- **Privacy:** the audio is sent to Groq's servers for processing. Do not transcribe audio you are not comfortable sharing.
- **Key handling:** the key is sent from your browser to your own Termux server in a request header and forwarded to Groq. The server does not save it. Never share the key or commit it to a repository. If it leaks, delete it in the Groq console and create a new one.

### Troubleshooting transcription

| Message or symptom | Cause and fix |
|--------------------|---------------|
| `Invalid key format (must start with gsk_)` | The pasted text is incomplete or has extra characters. Copy the full key again. |
| `API key Groq belum diisi atau tidak valid` | No key is saved, or the format is wrong. Save it in Settings. |
| Error mentioning an invalid API key (401) | The key was deleted, expired, or mistyped. Create a new key. |
| Error mentioning rate limits (429) | Too many requests. Wait a minute and retry. |
| `file terlalu besar untuk Groq (maks 25 MB)` | The file is above 25 MB. Compress or split it. |
| `tidak bisa terhubung ke Groq` | No internet connection on the phone, or Groq is unreachable. |
| `audio tidak ditemukan` | The temporary file was cleaned up. Upload the audio again. |
| `fetch is not defined` in the Termux console | Node.js is older than 18. Update with `pkg upgrade nodejs`. |

---

## Storage and Cleanup

Rendered videos are saved to `output/` and appear in the Gallery. To move a video to the device's shared Movies folder, use the **Move** action. The default destination is `~/storage/shared/Movies/CodeVideo`. Destinations must be located inside `~/storage`. Moved videos no longer appear in the application's Gallery but are visible in the device's gallery app.

**Settings > Storage** shows how much space videos, thumbnails, temporary files, and history use, plus the free disk space. Available actions:

| Action | What it removes |
|--------|-----------------|
| Clean temporary files | Uploaded audio, timeline audio, and transcription files (the main audio must be uploaded again) |
| Delete videos older than 7 days | Videos and their thumbnails |
| Delete render history | The history list only. Videos stay. |
| Clear app cache | The PWA offline cache. Reload afterwards. |
| Delete all videos | Every video in the Gallery |
| Delete all data | Videos, thumbnails, temporary files, and history |

Saved compositions, the code draft, and your API key are never removed by these actions. Cleanup is refused while a render is running. Temporary files older than 24 hours are also removed automatically every hour.

## API Overview

| Method | Endpoint                        | Purpose                                      |
|--------|---------------------------------|----------------------------------------------|
| GET    | `/api/config`                   | Default destination and storage status       |
| GET    | `/api/system`                   | RAM, swap, temperature, disk, process memory |
| GET    | `/api/storage`                  | Storage usage for the app                    |
| POST   | `/api/cleanup`                  | Delete data (`tmp`, `videos`, `thumbs`, `jobs`, `all`) |
| GET    | `/api/jobs`                     | Render history and active job                |
| DELETE | `/api/jobs/:id`                 | Remove a finished job from history           |
| GET    | `/api/videos`                   | List rendered videos                         |
| GET    | `/api/thumb/:name`              | Video thumbnail (created on first request)   |
| DELETE | `/api/videos/:name`             | Delete a rendered video                      |
| POST   | `/api/videos/:name/move`        | Move a video to shared storage               |
| GET    | `/output/:name`                 | Stream or download a video (supports Range)  |
| POST   | `/api/audio`                    | Upload an audio track                        |
| POST   | `/api/audio-url`                | Download an audio track from a direct link   |
| POST   | `/api/audio-delete`             | Delete a temporary audio file                |
| POST   | `/api/tx-upload`                | Upload a file for transcription              |
| POST   | `/api/transcribe`               | Transcribe with Groq (key in `X-Groq-Key`)   |
| POST   | `/api/start`                    | Start a render job                           |
| POST   | `/api/batch`                    | Send a batch of raw RGBA frames              |
| POST   | `/api/finish`                   | Finalize encoding                            |
| POST   | `/api/abort`                    | Cancel the active render                     |

## Troubleshooting

| Problem | Fix |
|---------|-----|
| Browser shows "Aw, Snap!" or "Yah!" and the page crashes | The browser tab ran out of memory. Use a lower resolution or quality, close other tabs, and reload. Your code is restored from the autosaved draft. |
| Render stops partway | The screen turned off, the tab went to the background, or the server received no frames for 20 seconds. Keep the screen on and the tab visible. |
| `SyntaxError: Identifier 'http' has already been declared` | `server.js` contains duplicated content. Replace the whole file with a single clean copy. |
| "Penyimpanan hampir penuh" when rendering | Less than 300 MB of disk is free. Clean up in **Settings > Storage**. |
| No sound effects in the video | Check that the `timeline` block is valid JSON and every `t` is below the duration. The status line under **Sound effects** shows errors. |
| Config is not applied | Check that **Config from code** is on, and that the block is valid JSON. The card shows what was applied or the error. |
| Cannot move videos to shared storage | Run `termux-setup-storage` once and allow the permission. |
| Old files still appear after an update | Hard-reload with Ctrl + Shift + R, or use **Clear app cache** in Settings. |

## Limitations

- Only one render can run at a time.
- Render speed depends on the device. High resolutions, high FPS, and long durations take considerably longer on mobile hardware, and 4K needs a lot of memory.
- The browser performs the drawing, so the render stops if the tab is closed, the screen turns off, or the connection to the server is lost.
- Compositions cannot load external resources or write audio code. Sounds come from the built-in effect catalog.
- Sound effects are synthesized, so they are variations of 25 sound families rather than 532 unique recordings.
- Transcription needs internet access, a Groq API key, and files of 25 MB or less.

## License

This project is licensed under the MIT License. See the `LICENSE` file for details.
