/* Animasi "Perkenalan Raka" — dibuat dari timestamp ElevenLabs (ind).
 * Deterministik: semua visual dihitung dari waktu t (detik), jadi bisa di-seek/render per frame.
 * API:  CodeVideo.render(ctx, t)  |  CodeVideo.width/height/fps/duration
 * Jika dijalankan langsung di halaman dengan <canvas id="stage">, akan autoplay (preview).
 */
(function () {
  const W = 1280, H = 720, FPS = 30, DURATION = 137.28;

  // ---------- TIMELINE (detik, dari JSON) ----------
  const T = {
    s1: [0.08, 3.02],
    s2: [4.1, 15.2],   walk: [8.66, 10.66], wave: 11.76,
    s3: [16.64, 32.74], point: 17.02, badge: 19.16,
    s4: [33.86, 83.18], bell: 39.46, hand: 42.24, board: 43.36, tubes: 45.52,
    hi5: 48.26, glitch: [56.6, 64.18], game: [64.18, 83.18], jump: 68.76,
    levelup: 71.06, confetti4: 72.78,
    s5: [84.22, 114.96], laptop: 87.56, zoom: [92.72, 98], stage: 95.16,
    climax: 100.02, rocket: 111.98,
    s6: [116.06, 137.28], thumb: 119.32, wink: 120.6, confetti6: 122.14,
    bye: [124.42, 125.2], cymbal: 131.9, fade: [135.42, 137.28],
  };

  // Subtitle/dialog (kata pertama–terakhir dari word timestamps)
  const CAPTIONS = [
    [14.02, 15.2,  "Halo, semuanya!"],
    [28.3,  32.74, "Namaku Raka Pratama, siswa kelas 8 di SMP Nusantara."],
    [50.86, 55.62, "Setiap hari aku semangat belajar di sekolah, apalagi pas pelajaran sains."],
    [77.74, 83.18, "Hobiku adalah main game. Seru banget! Bisa melatih strategi dan ketemu teman baru."],
    [104.78, 111.36, "Cita-citaku jadi game developer. Aku mau bikin game buatan sendiri yang bisa dimainkan banyak orang."],
    [128.6, 131.1, "Terima kasih sudah menonton. Sampai jumpa."],
  ];

  // ---------- HELPERS ----------
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const prog = (t, a, b) => clamp((t - a) / (b - a));
  const lerp = (a, b, k) => a + (b - a) * k;
  const easeOut = k => 1 - Math.pow(1 - k, 3);
  const easeInOut = k => (k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
  const bounce = k => { const n = 7.5625, d = 2.75;
    if (k < 1 / d) return n * k * k;
    if (k < 2 / d) return n * (k -= 1.5 / d) * k + .75;
    if (k < 2.5 / d) return n * (k -= 2.25 / d) * k + .9375;
    return n * (k -= 2.625 / d) * k + .984375; };
  const rnd = s => { const x = Math.sin(s * 127.1) * 43758.5453; return x - Math.floor(x); };
  const within = (t, a, b) => t >= a && t < b;

  function rect(c, x, y, w, h, col, r = 0) {
    c.fillStyle = col; c.beginPath();
    c.roundRect ? c.roundRect(x, y, w, h, r) : c.rect(x, y, w, h); c.fill();
  }
  function circle(c, x, y, r, col) { c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }
  function text(c, s, x, y, size, col, align = "center", weight = 700) {
    c.font = `${weight} ${size}px system-ui, sans-serif`; c.fillStyle = col;
    c.textAlign = align; c.textBaseline = "middle"; c.fillText(s, x, y);
  }
  function star(c, x, y, r, col, rot) {
    c.save(); c.translate(x, y); c.rotate(rot); c.fillStyle = col; c.beginPath();
    for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5, rr = i % 2 ? r * .45 : r;
      c.lineTo(Math.sin(a) * rr, -Math.cos(a) * rr); }
    c.closePath(); c.fill(); c.restore();
  }
  function confetti(c, t0, t, n, pixel) {
    const k = t - t0; if (k < 0 || k > 4) return;
    for (let i = 0; i < n; i++) {
      const x = rnd(i + 1) * W, y = -20 + k * (140 + rnd(i + 9) * 220) + Math.sin(k * 3 + i) * 20;
      c.fillStyle = `hsl(${Math.floor(rnd(i + 5) * 360)} 90% 60%)`;
      pixel ? c.fillRect(x, y, 10, 10) : c.fillRect(x, y, 8, 14);
    }
  }

  // ---------- KARAKTER RAKA ----------
  // pose: {x, y, scale, step, wave(0-1), arm('down'|'point'|'up'|'thumb'), wink, sit}
  function raka(c, p) {
    const { x, y, scale = 1, step = 0, wave = 0, arm = "down", wink = false, sit = false } = p;
    c.save(); c.translate(x, y); c.scale(scale, scale);
    const bob = Math.sin(step * 6) * 4 * (step > 0 ? 1 : 0);
    c.translate(0, bob);
    // kaki
    if (!sit) { const s = Math.sin(step * 6) * 14;
      rect(c, -22 + s, 80, 18, 60, "#2b3a67", 6); rect(c, 4 - s, 80, 18, 60, "#2b3a67", 6); }
    else { rect(c, -30, 90, 70, 18, "#2b3a67", 6); }
    // ransel oranye
    rect(c, -48, -20, 28, 90, "#ff8a1f", 10);
    // badan
    rect(c, -32, -20, 64, 100, "#3d7cf0", 14);
    // lengan
    c.save(); c.strokeStyle = "#f2c9a0"; c.lineWidth = 14; c.lineCap = "round";
    c.beginPath();
    if (arm === "up") { c.moveTo(30, -5); c.lineTo(52 + Math.sin(wave * 14) * 10, -70); }
    else if (arm === "point") { c.moveTo(24, 0); c.lineTo(-6, 18); }
    else if (arm === "thumb") { c.moveTo(30, 0); c.lineTo(62, -30); }
    else { c.moveTo(30, 0); c.lineTo(38, 50 + Math.sin(step * 6) * 6); }
    c.stroke(); c.restore();
    // kepala
    circle(c, 0, -62, 36, "#f2c9a0");
    c.fillStyle = "#2a1f1a"; c.beginPath(); c.arc(0, -72, 37, Math.PI, 0); c.fill();
    // mata & senyum
    circle(c, 12, -62, 4, "#222");
    wink ? rect(c, -18, -64, 12, 3, "#222") : circle(c, -12, -62, 4, "#222");
    c.strokeStyle = "#a33"; c.lineWidth = 3; c.beginPath(); c.arc(0, -48, 10, .15 * Math.PI, .85 * Math.PI); c.stroke();
    c.restore();
  }

  // ---------- LATAR ----------
  function sky(c, top, bot) { const g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, top); g.addColorStop(1, bot); c.fillStyle = g; c.fillRect(0, 0, W, H); }
  function school(c, col = "#8a6f5a") {
    rect(c, 360, 260, 560, 300, col, 6);
    for (let i = 0; i < 6; i++) for (let j = 0; j < 2; j++) rect(c, 400 + i * 85, 300 + j * 110, 50, 60, "#ffe9a8", 4);
    rect(c, 600, 460, 80, 100, "#5a4636", 4);
  }
  function ground(c, col) { rect(c, 0, 560, W, 160, col); }

  // ---------- SCENE 1 : matahari terbit ----------
  function scene1(c, t) {
    const k = easeOut(prog(t, T.s1[0], T.s1[1]));
    sky(c, `hsl(${lerp(250, 200, k)} 60% ${lerp(25, 65, k)}%)`, `hsl(${lerp(20, 40, k)} 90% ${lerp(40, 75, k)}%)`);
    circle(c, 640, lerp(600, 330, k), 90, "#ffd54a");
    school(c); ground(c, "#5f9e5a");
    text(c, "Pagi Hari", W / 2, 110, 64, "#fff");
  }

  // ---------- SCENE 2 : Raka berjalan & melambai ----------
  function scene2(c, t) {
    sky(c, "#8fd3ff", "#e8f7ff"); school(c); ground(c, "#5f9e5a");
    // burung
    for (let i = 0; i < 3; i++) { const bx = ((t * 60 + i * 300) % (W + 100)) - 50, by = 120 + i * 40 + Math.sin(t * 5 + i) * 10;
      c.strokeStyle = "#333"; c.lineWidth = 3; c.beginPath();
      c.moveTo(bx - 12, by); c.quadraticCurveTo(bx, by - 10 * Math.sin(t * 12 + i), bx + 12, by); c.stroke(); }
    const walkK = prog(t, T.walk[0], T.walk[1]);
    const x = t < T.walk[0] ? -80 : lerp(-80, 640, easeInOut(walkK));
    const walking = within(t, T.walk[0], T.walk[1]);
    raka(c, { x, y: 420, scale: 1.2, step: walking ? t : 0,
      arm: t >= T.wave ? "up" : "down", wave: t - T.wave });
    // not musik
    if (t > T.s2[0]) for (let i = 0; i < 3; i++) text(c, "♪", 1000 + i * 50, 200 - ((t * 40 + i * 30) % 80), 36, "rgba(80,60,160,.7)");
  }

  // ---------- SCENE 3 : papan nama stiker ----------
  function scene3(c, t) {
    sky(c, "#ffd6e8", "#fff3d6"); ground(c, "#f2dcb3");
    raka(c, { x: 640, y: 440, scale: 1.2, arm: t >= T.point ? "point" : "down" });
    const k = bounce(prog(t, T.badge, T.badge + 1.0));
    if (k > 0) {
      c.save(); c.translate(900, 260); c.rotate(-.08); c.scale(k, k);
      rect(c, -190, -60, 380, 120, "#fff", 22);
      c.strokeStyle = "#ff5c8a"; c.lineWidth = 8; c.strokeRect(-186, -56, 372, 112);
      text(c, "RAKA PRATAMA", 0, -10, 42, "#222");
      text(c, "Kelas 8 · SMP Nusantara", 0, 30, 24, "#555", "center", 500);
      c.restore();
      for (let i = 0; i < 6; i++) { const a = t * 2 + i * Math.PI / 3;
        star(c, 900 + Math.cos(a) * 250, 260 + Math.sin(a) * 110, 14, "#ffcf33", a * 2); }
    }
  }

  // ---------- SCENE 4 : kelas + dunia game ----------
  function classroom(c, t) {
    sky(c, "#fff5dc", "#ffe4b0"); ground(c, "#c9a574");
    rect(c, 140, 120, 560, 260, "#1f5b44", 10); rect(c, 140, 380, 560, 10, "#8a6f5a");
    if (t > T.board) { const k = prog(t, T.board, T.board + 3);
      c.strokeStyle = "#fff"; c.lineWidth = 4; c.beginPath(); c.moveTo(180, 220);
      for (let i = 0; i < k * 20; i++) c.lineTo(180 + i * 22, 220 + Math.sin(i) * 30); c.stroke(); }
    // tabung sains berasap
    if (t > T.tubes) { const cols = ["#ff5c8a", "#4cd964", "#4aa8ff"];
      for (let i = 0; i < 3; i++) { const bx = 820 + i * 90;
        rect(c, bx, 340, 46, 110, cols[i], 8);
        for (let s = 0; s < 4; s++) circle(c, bx + 23 + Math.sin(t * 3 + s + i) * 12, 330 - ((t * 50 + s * 25) % 100), 10 + s * 3, "rgba(255,255,255,.5)"); } }
    const hi = t >= T.hi5;
    raka(c, { x: hi ? 760 : 480, y: 440, scale: 1.1, arm: hi ? "up" : (t >= T.hand ? "up" : "down"), wave: t });
    if (hi) { circle(c, 880, 470, 30, "#f2c9a0"); rect(c, 850, 500, 60, 80, "#e0457b", 10);
      text(c, "TOS!", 820, 330, 40, "#ff5c8a"); }
    if (within(t, T.bell, T.bell + 1.2)) text(c, "🔔 KRING!", W / 2, 70, 56, "#d9534f");
  }
  function glitch(c, t, a, b) {
    const k = prog(t, a, b), n = 14;
    for (let i = 0; i < n; i++) { const y = rnd(i + Math.floor(t * 20)) * H, h = 10 + rnd(i + 3) * 60;
      c.fillStyle = `rgba(${i % 2 ? "0,255,230" : "255,0,200"},${.35 * Math.sin(k * Math.PI)})`;
      c.fillRect(rnd(i + 7) * 100 - 50, y, W, h); }
  }
  function gameWorld(c, t) {
    sky(c, "#12082e", "#3a0f6b");
    c.strokeStyle = "rgba(0,255,220,.25)"; c.lineWidth = 2;
    for (let i = 0; i < 20; i++) { c.beginPath(); c.moveTo(i * 70 - (t * 40) % 70, 0); c.lineTo(i * 70 - (t * 40) % 70, H); c.stroke(); }
    ground(c, "#0e1a3a"); c.fillStyle = "#00ffd0"; c.fillRect(0, 560, W, 6);
    // Raka di kursi (kiri) memakai headset
    raka(c, { x: 260, y: 450, scale: .9, sit: true });
    rect(c, 222, 380, 76, 8, "#ff33cc", 4);
    // layar game + pahlawan pixel
    rect(c, 520, 150, 640, 360, "#000", 8);
    const hx = 600 + (t * 120) % 480, jump = t >= T.jump ? Math.abs(Math.sin((t - T.jump) * 4)) * 90 : 0;
    rect(c, hx, 440 - jump, 36, 36, "#ffe14a");
    for (let i = 0; i < 4; i++) { const cx = 680 + i * 110;
      circle(c, cx, 360 + Math.sin(t * 5 + i) * 6, 10, "#ffd633"); }
    if (t > T.levelup) { const k = bounce(prog(t, T.levelup, T.levelup + 0.8));
      c.save(); c.translate(840, 250); c.scale(k, k); text(c, "LEVEL UP!", 0, 0, 56, "#00ffd0"); c.restore(); }
    confetti(c, T.confetti4, t, 70, true);
  }
  function scene4(c, t) {
    if (t < T.glitch[0]) classroom(c, t);
    else if (t < T.glitch[1] - 1) { classroom(c, t); glitch(c, t, T.glitch[0], T.glitch[1] - 1); }
    else { gameWorld(c, t); if (t < T.glitch[1] + 1) glitch(c, t, T.glitch[1], T.glitch[1] + 1); }
  }

  // ---------- SCENE 5 : awan mimpi + panggung ----------
  function scene5(c, t) {
    const zoom = 1 - .45 * easeInOut(prog(t, T.zoom[0], T.zoom[1]));
    sky(c, "#b9a6ff", "#ffd1f3");
    for (let i = 0; i < 6; i++) circle(c, (i * 260 + t * 20) % (W + 200) - 100, 100 + (i % 3) * 120, 70, "rgba(255,255,255,.7)");
    c.save(); c.translate(W / 2, H / 2 + 60); c.scale(zoom, zoom); c.translate(-W / 2, -H / 2 - 60);
    rect(c, 420, 420, 440, 24, "#555", 6); // meja
    rect(c, 520, 340, 240, 80, "#222", 6);
    raka(c, { x: 640, y: 380, scale: 1, sit: true });
    if (t > T.laptop) { // hologram kode & sketsa
      c.fillStyle = "rgba(0,255,220,.8)"; c.font = "22px monospace"; c.textAlign = "left";
      ["const raka = new Game();", "raka.jump();", "raka.play();"].forEach((l, i) =>
        c.fillText(l.slice(0, Math.floor(prog(t, T.laptop + i * .6, T.laptop + i * .6 + 1.5) * l.length)), 460, 250 - i * 34));
      rect(c, 760, 150, 80, 80, "rgba(255,200,0,.6)", 10); }
    c.restore();
    if (t > T.stage) { const k = prog(t, T.stage, T.stage + 2);
      c.globalAlpha = k; rect(c, 0, 600, W, 120, "#2a1a4a");
      for (let i = 0; i < 24; i++) { circle(c, 30 + i * 54, 640 + (i % 3) * 18 + Math.sin(t * 6 + i) * 4 * (t > T.climax ? 2 : 1), 18, `hsl(${i * 30} 60% 50%)`); }
      c.globalAlpha = 1; }
    if (t > T.climax) for (let i = 0; i < 20; i++) star(c, rnd(i) * W, 80 + rnd(i + 4) * 300 + Math.sin(t * 3 + i) * 8, 10, "#fff", t + i);
    if (t > T.rocket) { const k = prog(t, T.rocket, T.s5[1]);
      rect(c, 1100, lerp(700, -120, easeInOut(k)), 30, 60, "#ff5c5c", 6);
      for (let i = 0; i < 18; i++) { const a = rnd(i) * 6.28, r = k * 160 * (1 + rnd(i + 2));
        circle(c, 1000 + Math.cos(a) * r, 200 + Math.sin(a) * r, 4, `hsl(${i * 20} 100% 60%)`); } }
  }

  // ---------- SCENE 6 : penutup ----------
  function scene6(c, t) {
    sky(c, "#ffb347", "#ffe29a"); school(c, "#9b7452"); ground(c, "#6aa35e");
    raka(c, { x: 640, y: 430, scale: 1.3, arm: t >= T.thumb ? "thumb" : "down", wink: within(t, T.wink, T.wink + 0.6) });
    confetti(c, T.confetti6, t, 80, false);
    if (t >= T.bye[0]) { const k = bounce(prog(t, T.bye[0], T.bye[0] + .9));
      c.save(); c.translate(W / 2, 140); c.scale(k, k); text(c, "Sampai jumpa", 0, 0, 78, "#fff"); c.restore(); }
    if (t >= T.cymbal && t < T.cymbal + .3) { c.fillStyle = "rgba(255,255,255,.5)"; c.fillRect(0, 0, W, H); }
    if (t >= T.fade[0]) { c.fillStyle = `rgba(20,60,160,${easeInOut(prog(t, T.fade[0], T.fade[1]))})`; c.fillRect(0, 0, W, H); }
  }

  // ---------- KOMPOSISI ----------
  function render(c, t) {
    c.clearRect(0, 0, W, H);
    if (t < T.s2[0]) scene1(c, t);
    else if (t < T.s3[0]) scene2(c, t);
    else if (t < T.s4[0]) scene3(c, t);
    else if (t < T.s5[0]) scene4(c, t);
    else if (t < T.s6[0]) scene5(c, t);
    else scene6(c, t);
    // caption
    for (const [a, b, s] of CAPTIONS) if (t >= a && t <= b) {
      rect(c, 80, 620, W - 160, 70, "rgba(0,0,0,.6)", 14);
      text(c, s, W / 2, 655, s.length > 60 ? 24 : 30, "#fff", "center", 600);
    }
  }

  const api = { width: W, height: H, fps: FPS, duration: DURATION, timeline: T, captions: CAPTIONS, render };
  (typeof window !== "undefined" ? window : globalThis).CodeVideo = api;
  if (typeof module !== "undefined") module.exports = api;

  // Autoplay preview bila ada <canvas id="stage">
  if (typeof document !== "undefined") {
    const cv = document.getElementById("stage");
    if (cv) { cv.width = W; cv.height = H; const c = cv.getContext("2d"); const t0 = performance.now();
      (function loop() { render(c, ((performance.now() - t0) / 1000) % DURATION); requestAnimationFrame(loop); })(); }
  }
})();
