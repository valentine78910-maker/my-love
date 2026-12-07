"use strict";

const canvas = document.querySelector("#art");
const ctx = canvas.getContext("2d");
const motion = matchMedia("(prefers-reduced-motion: reduce)");
const cover = document.querySelector("#cover");
const open = document.querySelector("#open");
const pause = document.querySelector("#pause");
const replay = document.querySelector("#replay");
const music = document.querySelector("#music");
const status = document.querySelector("#status");
const paragraphs = Array.from(document.querySelectorAll(".letter p"));
const finale = document.querySelector("#finale");
const notes = new Audio("assets/melody.mp3");
notes.loop = true;
notes.preload = "auto";

const musicVolume = .25;
const fadeSeconds = .65;
let musicContext;
let musicGain;
let volumeFrame;

const letterStarts = 2400;
const paragraphTimes = [0, 6500, 13900, 20200];
const finaleStarts = letterStarts + 26000;
const tau = Math.PI * 2;
const clamp = (x) => Math.max(0, Math.min(1, x));
const ease = (x) => 1 - (1 - clamp(x)) ** 3;
let active = false;
let paused = false;
let elapsed = 0;
let idle = 0;
let last = performance.now();
let stage = "cover";
let width, height, dpr;
let frozen = [];
let musicWanted = false;
let burstOrigin;

function switchScene(name) {
  stage = name;
  document.body.dataset.scene = name;
  for (const section of document.querySelectorAll(".scene")) {
    const current = section.id === name;
    section.classList.toggle("active", current);
    section.inert = !current;
    section.setAttribute("aria-hidden", String(!current));
  }
  if (name === "letter") status.textContent = "Письмо открыто.";
  if (name === "finale") status.textContent = "Финальная сцена.";
}

open.addEventListener("click", () => {
  if (active) return;
  measureBurstOrigin();
  active = true;
  elapsed = 0;
  pause.disabled = false;
  replay.disabled = false;
  pause.focus({ preventScroll: true });
  open.disabled = true;
  cover.classList.add("opening");
  notes.currentTime = 0;
  setMusic(true);
});

function setPaused(value) {
  paused = value;
  pause.title = value ? "Продолжить" : "Пауза";
  pause.setAttribute("aria-label", pause.title);
  pause.setAttribute("aria-pressed", String(value));
  if (value) {
    frozen = document.getAnimations().filter((animation) => {
      const target = animation.effect?.target;
      return target && !target.closest(".toolbar") && animation.playState === "running";
    });
    for (const animation of frozen) animation.pause();
  } else {
    for (const animation of frozen) {
      if (animation.playState === "paused") animation.play();
    }
    frozen = [];
  }
  syncMusic();
}

pause.addEventListener("click", () => setPaused(!paused));
replay.addEventListener("click", () => {
  setMusic(false);
  setPaused(false);
  notes.currentTime = 0;
  active = false;
  elapsed = 0;
  idle = 0;
  open.disabled = false;
  cover.classList.remove("opening");
  paragraphs.forEach((paragraph) => paragraph.classList.remove("visible"));
  finale.classList.remove("words", "ending");
  pause.disabled = true;
  replay.disabled = true;
  document.body.classList.add("resetting");
  switchScene("cover");
  // Reset the folds while the returning scene is still being restored.
  void cover.offsetWidth;
  document.body.classList.remove("resetting");
  status.textContent = "Открытка в начале.";
  open.focus({ preventScroll: true });
});

function prepareMusic() {
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  if (!AudioContext || musicContext || location.protocol === "file:") return;
  musicContext = new AudioContext();
  musicGain = musicContext.createGain();
  musicGain.gain.value = 0;
  musicContext.createMediaElementSource(notes).connect(musicGain);
  musicGain.connect(musicContext.destination);
}

function fadeInMusic() {
  if (musicGain) {
    const now = musicContext.currentTime;
    musicGain.gain.cancelScheduledValues(now);
    musicGain.gain.setValueAtTime(0, now);
    musicGain.gain.linearRampToValueAtTime(musicVolume, now + fadeSeconds);
    return;
  }
  const started = performance.now();
  function fade(now) {
    const progress = clamp((now - started) / (fadeSeconds * 1000));
    notes.volume = musicVolume * progress;
    if (progress < 1) volumeFrame = requestAnimationFrame(fade);
  }
  volumeFrame = requestAnimationFrame(fade);
}

function syncMusic() {
  cancelAnimationFrame(volumeFrame);
  if (!musicWanted || paused) {
    notes.pause();
    return;
  }
  prepareMusic();
  if (musicGain) {
    const now = musicContext.currentTime;
    musicGain.gain.cancelScheduledValues(now);
    musicGain.gain.setValueAtTime(0, now);
  } else {
    notes.volume = 0;
  }
  const resumed = musicContext?.resume();
  Promise.all([resumed, notes.play()]).then(() => {
    if (musicWanted && !paused) fadeInMusic();
  }).catch((error) => {
    if (!musicWanted || paused || error.name === "AbortError") return;
    setMusic(false);
    status.textContent = "Музыку не удалось воспроизвести.";
  });
}

function setMusic(value) {
  musicWanted = value;
  music.setAttribute("aria-pressed", String(value));
  music.title = value ? "Выключить музыку" : "Включить музыку";
  syncMusic();
}

music.addEventListener("click", () => setMusic(!musicWanted));

function measureBurstOrigin() {
  const rect = open.getBoundingClientRect();
  burstOrigin = { x: rect.left + rect.width / 2, y: rect.top + rect.height * .25 };
}

function resize() {
  width = canvas.clientWidth;
  height = canvas.clientHeight;
  dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (active && stage === "cover") measureBurstOrigin();
}
window.addEventListener("resize", resize);
resize();

function seeded(seed) {
  return () => {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

const random = seeded(785);
const makePoints = (count, create) => Array.from({ length: count }, create);
const stars = makePoints(160, () => ({
  x: random(), y: random(), size: .45 + random() ** 2 * 1.8,
  phase: random() * tau, strength: .24 + random() * .62
}));
const air = makePoints(42, () => ({
  x: random(), y: random(), size: 1.1 + random() * 4.2,
  phase: random() * tau, speed: .011 + random() * .019
}));
const burst = makePoints(90, (_, index) => ({
  angle: -Math.PI * (.06 + random() * .88),
  speed: 48 + random() * 195, size: 1 + random() * 5,
  phase: random() * tau, petal: index % 4 === 0, life: 1.5 + random() * .85
}));
const heart = makePoints(510, (_, index) => ({
  a: index / 510 * tau + (random() - .5) * .14,
  spread: index % 3 === 0 ? .7 + random() * .29 : .92 + random() * .16,
  x: random(), y: random(), delay: random() * .9, phase: random() * tau,
  size: .55 + random() ** 2 * 2.45
}));
const palette = [
  ["#fbe1eb", "#ce84a6", "#a85883"],
  ["#f9dbe3", "#e7a2ad", "#bd6786"],
  ["#efe4f7", "#bd9bcf", "#976bac"]
];

function sparkle(x, y, size, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y - size);
  ctx.quadraticCurveTo(x + size * .14, y - size * .13, x + size * .66, y);
  ctx.quadraticCurveTo(x + size * .13, y + size * .13, x, y + size);
  ctx.quadraticCurveTo(x - size * .13, y + size * .13, x - size * .66, y);
  ctx.quadraticCurveTo(x - size * .13, y - size * .13, x, y - size);
  ctx.fill();
}

function dot(x, y, r, color, target = ctx) {
  target.fillStyle = color;
  target.beginPath();
  target.arc(x, y, r, 0, tau);
  target.fill();
}

function petal(x, y, r, turn, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(turn);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, r * .8);
  ctx.bezierCurveTo(-r * 1.15, -.1 * r, -.65 * r, -r, .12 * r, -r);
  ctx.bezierCurveTo(.8 * r, -.63 * r, .8 * r, .15 * r, 0, r * .8);
  ctx.fill();
  ctx.restore();
}

function makeBlossom(radius, type, angle) {
  const size = Math.ceil(radius * 2.4);
  const image = document.createElement("canvas");
  image.width = image.height = size * 3;
  const ctx = image.getContext("2d");
  ctx.scale(3, 3);
  ctx.translate(size / 2, size / 2);
  ctx.rotate(angle);
  const [light, middle, dark] = palette[type];
  for (let layer = 0; layer < 2; layer++) {
    const r = radius * (layer ? .69 : 1);
    const count = layer ? 5 : 6;
    for (let i = 0; i < count; i++) {
      ctx.rotate(tau / count);
      const grad = ctx.createLinearGradient(0, 1, 0, -r);
      grad.addColorStop(0, dark);
      grad.addColorStop(.52, middle);
      grad.addColorStop(1, light);
      ctx.fillStyle = grad;
      ctx.strokeStyle = "#fff2f8ad";
      ctx.lineWidth = .55;
      ctx.beginPath();
      ctx.moveTo(0, 3);
      ctx.bezierCurveTo(-r * .5, -r * .24, -r * .54, -r * .79, -r * .19, -r * .97);
      ctx.bezierCurveTo(r * .13, -r * 1.1, r * .58, -r * .73, r * .37, -r * .45);
      ctx.quadraticCurveTo(r * .22, -r * .2, 0, 3);
      ctx.fill();
      ctx.stroke();
    }
    ctx.rotate(.27);
  }
  dot(0, 0, radius * .14, "#a86780", ctx);
  for (let i = 0; i < 10; i++) {
    const a = i * tau / 10;
    dot(Math.cos(a) * radius * .16, Math.sin(a) * radius * .16, radius * .042, i % 2 ? "#fff6d8" : "#dfb289", ctx);
  }
  return { image, size };
}

function leaf(x, y, bend, length, tint) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(bend);
  ctx.fillStyle = tint;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(-length * .7, -length * .26, -length * .48, -length * .69, 0, -length);
  ctx.bezierCurveTo(length * .39, -length * .65, length * .31, -length * .21, 0, 0);
  ctx.fill();
  ctx.strokeStyle = "#fff7ef9c";
  ctx.lineWidth = .8;
  ctx.beginPath();
  ctx.quadraticCurveTo(-length * .13, -length * .49, 0, -length * .9);
  ctx.stroke();
  ctx.restore();
}

const branches = [
  { x: 139, y: -248, r: 36, type: 0 },
  { x: 208, y: -140, r: 30, type: 1 },
  { x: 69, y: -192, r: 27, type: 2 },
  { x: 120, y: -320, r: 14, type: 2 },
  { x: 245, y: -88, r: 17, type: 0 },
  { x: 235, y: -208, r: 21, type: 1 },
  { x: 45, y: -276, r: 16, type: 1 },
  { x: 152, y: -172, r: 24, type: 2 }
];
const blossoms = branches.map(({ r, type }, i) => makeBlossom(r, type, i * .91));

function bouquet(x, y, scale, flip, growth, coverAmount, sway) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(flip * scale, scale);
  ctx.rotate(sway);
  branches.forEach(({ x: tipX, y: tipY }, i) => {
    const opening = i < 5
      ? Math.max(coverAmount, ease(growth * 1.85 - i * .12))
      : ease(growth * 2 - .45 - (i - 5) * .19);
    if (opening <= .01) return;
    const px = tipX * opening;
    const py = tipY * opening;
    ctx.globalAlpha *= opening;
    ctx.strokeStyle = i % 2 ? "#9b8b9b" : "#9c87a3";
    ctx.lineWidth = 1.05;
    ctx.beginPath();
    ctx.moveTo(-44, 35);
    ctx.bezierCurveTo(px * .38, py * .16, px * .62, py * .62, px, py);
    ctx.stroke();
    leaf(px * .5, py * .47, -.68, (31 + i % 3 * 7) * opening, "#a5a598a9");
    leaf(px * .76, py * .68, 1.02, (34 + i % 3 * 6) * opening, "#b2a1b5b4");
    if (i % 2 === 0) leaf(px * .93, py * .86, -.93, 26 * opening, "#b8aababa");
    const flower = blossoms[i];
    const size = flower.size * opening;
    ctx.drawImage(flower.image, px - size / 2, py - size / 2, size, size);
    ctx.globalAlpha /= opening;
  });
  ctx.restore();
}

function drawDay(time, storyTime, night) {
  ctx.save();
  ctx.globalAlpha = 1 - night;
  const mobile = width < 670;
  const scale = mobile ? Math.max(.41, Math.min(.61, width / 755)) : Math.min(1.37, width / 1000, height / 635);
  const growth = motion.matches ? Number(storyTime >= letterStarts) : ease(Math.max(storyTime - letterStarts, 0) / 7200);
  const coverAmount = mobile ? .83 : .94;
  const sway = .017 * Math.sin(time * .57);
  bouquet(mobile ? -23 : 12, height + 9, scale, 1, growth, coverAmount, sway);
  ctx.save();
  ctx.translate(width, 0);
  ctx.rotate(Math.PI);
  bouquet(mobile ? -21 : 18, 8, scale, 1, growth, coverAmount, -sway);
  ctx.restore();
  for (const p of air) {
    const x = p.x * width + Math.sin(p.phase + time * .47) * 25;
    const y = ((p.y + time * p.speed) % 1) * (height + 30) - 15;
    const fade = .45 + .38 * Math.sin(time + p.phase);
    ctx.globalAlpha = (1 - night) * fade;
    if (p.size > 3.8) sparkle(x, y, p.size * 1.25, "#c180a0");
    else dot(x, y, p.size * .67, "#fffdf9");
  }
  if (storyTime > 360 && storyTime < 2900) {
    const t = (storyTime - 360) / 1000;
    const { x: cx, y: cy } = burstOrigin;
    for (const p of burst) {
      const alpha = clamp((p.life - t) * 1.2) * clamp(t * 11);
      if (!alpha) continue;
      ctx.globalAlpha = alpha;
      const x = cx + Math.cos(p.angle) * p.speed * t;
      const y = cy + Math.sin(p.angle) * p.speed * t + 59 * t ** 2;
      if (p.petal) petal(x, y, p.size * 1.37, p.phase + t * 1.4, "#df9db7");
      else sparkle(x, y, p.size * 1.35, "#fffdfa");
    }
  }
  ctx.restore();
}

function drawNight(t, night, still) {
  const pulseTime = still ? 0 : t;
  const cx = width * .5;
  const cy = height * .431;
  const scale = Math.min(width * .85 / 36, height * .54 / 32, 19.8);
  ctx.save();
  for (const p of stars) {
    const alpha = p.strength * (.62 + .35 * Math.sin(pulseTime * 1.5 + p.phase));
    ctx.globalAlpha = night * alpha;
    if (p.size > 1.5) sparkle(p.x * width, p.y * height, p.size * 2.6, "#ffe8f9");
    else dot(p.x * width, p.y * height, p.size, "#f7deee");
  }
  ctx.globalAlpha = night * .69;
  const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, scale * 19);
  glow.addColorStop(0, "#f89da849");
  glow.addColorStop(.55, "#e387b227");
  glow.addColorStop(1, "#d075a900");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);
  const pulse = still ? 1 : 1 + .024 * Math.sin(t * 2.05) + .008 * Math.sin(t * 4.1);
  ctx.globalCompositeOperation = "lighter";
  for (const p of heart) {
    const progress = still ? 1 : ease((t - p.delay) / 3.9);
    const drift = still ? 0 : 1.8 * Math.sin(p.phase + t * 1.12);
    const a = p.a;
    const hx = cx + (16 * Math.sin(a) ** 3) * scale * p.spread * pulse;
    const hy = cy + (-13 * Math.cos(a) + 5 * Math.cos(2 * a) + 2 * Math.cos(3 * a) + Math.cos(4 * a) - 2.2) * scale * p.spread * pulse;
    const x = hx * progress + p.x * width * (1 - progress) + drift;
    const y = hy * progress + p.y * height * (1 - progress) + drift * .55;
    const alpha = night * (.29 + .61 * (Math.sin(p.phase + pulseTime * 2) * .5 + .5));
    ctx.globalAlpha = alpha * .18;
    dot(x, y, p.size * 2.74, "#e77cae");
    ctx.globalAlpha = alpha;
    dot(x, y, p.size, p.size > 1.8 ? "#ffe4e4" : "#f4a8cc");
  }
  ctx.restore();
}

function frame(now) {
  const step = Math.min(Math.max(0, now - last), 50);
  last = now;
  if (!paused && !document.hidden) {
    if (active) elapsed += step;
    else idle += step;
  }
  if (active) {
    if (elapsed >= finaleStarts && stage !== "finale") switchScene("finale");
    else if (elapsed >= letterStarts && stage === "cover") switchScene("letter");
    if (stage === "letter") {
      paragraphs.forEach((paragraph, i) => {
        if (elapsed - letterStarts >= paragraphTimes[i]) paragraph.classList.add("visible");
      });
    }
    if (stage === "finale") {
      if (elapsed - finaleStarts >= 3150) finale.classList.add("words");
      if (elapsed - finaleStarts >= 5200) finale.classList.add("ending");
    }
  }
  ctx.clearRect(0, 0, width, height);
  const t = Math.max(0, (elapsed - finaleStarts) / 1000);
  const night = ease(t / 3.4);
  if (night < 1) drawDay(motion.matches ? 0 : (idle + elapsed) / 1000, motion.matches && elapsed < letterStarts ? 0 : elapsed, night);
  if (night > 0) drawNight(t, night, motion.matches);
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
