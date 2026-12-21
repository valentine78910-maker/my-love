"use strict";

const byId = id => document.getElementById(id);
const book = byId("book");
const surface = byId("surface");
const leaves = [...book.querySelectorAll(".leaf")];
const panels = [...book.querySelectorAll(".fold")];
const projections = [...book.querySelectorAll(".decoration")];
const dots = [...document.querySelectorAll(".marks i")];
const controlsBar = document.querySelector(".controls");
const end = projections.length;
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const light = matchMedia("(max-width: 650px), (max-height: 470px), (pointer: coarse)");
const song = byId("song");
const sound = byId("sound");
// Vocal onsets in the trimmed TikTok audio (source starts at 5.20 s).
const cues = [.98, 4.14, 7.39, 10.51];
const clipLength = 13.63;
const lead = .98;
const shades = leaves.map(leaf => {
  const shade = document.createElement("div");
  shade.className = "shade";
  leaf.append(shade);
  return shade;
});
const clamp = (v, max = 1) => Math.max(0, Math.min(max, v));
const ease = t => t * t * (3 - 2 * t);
const blend = (from, to, p) => from + (to - from) * p;
const descriptions = [
  "Обложка с красной лилией и жемчужным сердцем.",
  "and if you go. Между страницами распускаются цветы.",
  "i wanna go with you. Из букета выглядывает котёнок.",
  "and if you die. Из коробочки появляется котёнок.",
  "i wanna die with you. Раскрывается бумажная гармошка."
];

function flower(parent, x, y, size, angle) {
  const image = new Image();
  image.src = "assets/lily/bloom.webp";
  image.alt = "";
  image.className = "bloom";
  image.style.width = image.style.height = size + "px";
  image.style.left = x - size / 2 + "px";
  image.style.top = y - size / 2 + "px";
  image.style.transform = "rotate(" + angle + "deg)";
  parent.append(image);
  return {image, x, y, angle};
}

for (const page of book.querySelectorAll(".gift-page, .final-page")) {
  const left = page.classList.contains("back-page");
  if (page.classList.contains("gift-page")) {
    flower(page, left ? 102 : 298, 199, 157, left ? 11 : -14);
  } else {
    flower(page, left ? 102 : 298, 102, 158, left ? -9 : 13);
    flower(page, left ? 127 : 273, 290, 181, left ? 17 : -8);
  }
}

const posy = [
  [353,146,153,-20], [457,144,157,15], [340,241,158,20],
  [455,246,170,-14], [398,192,160,1]
].map(args => flower(projections[0], ...args));
const bouquet = [
  [500,109,170,-18], [698,92,175,25], [739,172,159,9],
  [454,209,176,12], [540,228,190,-20], [668,198,193,10],
  [715,296,160,-13], [597,323,193,11], [466,313,154,-9]
].map(args => flower(projections[1], ...args));
const hood = book.querySelector(".hood");
const box = book.querySelector(".box");
const ginger = book.querySelector(".ginger");
const lip = book.querySelector(".lip");
const marker = book.querySelector(".marker");
// The kitten sits between the two layers of cut paper.
projections[1].insertBefore(hood, bouquet[3].image);

let position = 0;
let closedScale, spreadScale, lastScale, availableWidth;
let mode = "cover";
let turn = null;
let dragging = null;
let frame = 0;
let activeSpread = -1;
let resumeAfterHide = false;
let silent = false;
let playhead = 0;
let silentStart = 0;
let session = 0;
let loadingTimer = 0;
let dragFrame = 0;
const angles = [];
const amounts = [];

function measure() {
  const {width, height} = surface.getBoundingClientRect();
  const short = height < 470 && width > height;
  availableWidth = width;
  closedScale = Math.min(width * .70 / 400, height * .54 / 400, 1.24);
  spreadScale = Math.min(width * .94 / 830, height * (short ? .58 : .56) / 400, 1.32);
  lastScale = Math.min(spreadScale, height * .65 / 550);
  const offset = Math.max(270 * closedScale, 302 * lastScale, 266 * spreadScale);
  controlsBar.style.setProperty("--offset", Math.min(height / 2 - 33, offset + (short ? 16 : 43)) + "px");
  draw();
}

// The rotating sheet stays above both stacks. At the spine, swap its painted
// face and hinge, keeping the projected corners at the same coordinates.
function turnLeaves(p) {
  leaves.forEach((leaf, i) => {
    const show = p >= i - 1 && p <= i + 2;
    if (leaf.hidden !== !show) leaf.hidden = !show;
    if (!show) return;
    const angle = ease(clamp((p - i - .14) / .65));
    if (angles[i] === angle) return;
    angles[i] = angle;
    const turned = angle >= .5;
    leaf.classList.toggle("verso", turned);
    leaf.style.zIndex = angle > 0 && angle < 1 ? 7 : turned ? i + 1 : end - i + 1;
    leaf.style.transform = turned
      ? "rotateY(" + (180 * (1 - angle)) + "deg) translateX(-100%)"
      : "rotateY(" + (-180 * angle) + "deg)";
    shades[i].style.opacity = Math.sin(angle * Math.PI) * .46;
  });
  marker.style.transform = "rotate(-5deg) translateY(" + (-38 * clamp(p)) + "px)";
}

function spreadFlowers(group, amount, cx, cy) {
  group.forEach(({image,x,y,angle}, i) => {
    const t = ease(clamp(amount * 1.23 - .22 * i / group.length));
    const fold = 1 - t;
    const side = x < cx ? 1 : -1;
    const dx = (cx - x) * fold;
    const dy = (cy - y) * fold;
    image.style.transform = "translate(" + dx + "px," + dy + "px) " +
      "rotateY(" + (side * fold * 86) + "deg) rotateX(" + (-fold * 40) + "deg) " +
      "rotate(" + (angle + side * fold * 36) + "deg) scale(" + (.17 + .83 * t) + ")";
  });
}

function revealGift(amount) {
  const base = ease(clamp(amount * 1.6));
  const cat = ease(clamp((amount - .26) / .74));
  box.style.transform = "rotate(-6deg) rotateX(" + (77 * (1 - base)) +
    "deg) scale(" + (.35 + .65 * base) + "," + base + ")";
  lip.style.transform = "rotateX(" + (86 - base * 68) + "deg)";
  ginger.style.transform = "translateY(" + (78 * (1 - cat)) + "px) rotate(" +
    (4 + 12 * (1 - cat)) + "deg) scale(" + cat + ")";
}

// Calculate the shared hinges rather than sliding four independent rectangles.
function unfold(amount) {
  const open = ease(amount);
  const radians = (89.5 - 54 * open) * Math.PI / 180;
  const height = 146 * Math.cos(radians);
  const depth = 146 * Math.sin(radians);
  const group = projections[3];
  group.style.transform = "scaleX(" + (.38 + open * .62) + ")";
  panels.forEach((panel, i) => {
    const odd = i % 2;
    const offset = (i - 2) * height;
    panel.style.transform = "translate3d(0," + offset + "px," + (odd ? depth : 0) +
      "px) rotateX(" + (odd ? -radians : radians) + "rad)";
    panel.style.setProperty("--crease", (odd ? .74 : .22) + (1 - open) * .26);
  });
}

function popups(p) {
  projections.forEach((group, i) => {
    const fraction = Math.min(clamp((p - i - .61) / .39), clamp(1 - (p - i - 1) / .25));
    if (amounts[i] === fraction) return;
    amounts[i] = fraction;
    group.style.visibility = fraction > 0 ? "visible" : "hidden";
    if (!fraction) return;
    group.style.opacity = clamp(fraction * 4);
    if (i === 0) spreadFlowers(posy, fraction, 400, 200);
    if (i === 1) {
      spreadFlowers(bouquet, fraction, 557, 216);
      const cat = ease(clamp((fraction - .32) / .68));
      hood.style.transform = "translateY(" + (110 * (1 - cat)) +
        "px) rotate(" + (-12 * (1 - cat)) + "deg) scale(" + cat + ")";
    }
    if (i === 2) revealGift(fraction);
    if (i === 3) unfold(fraction);
  });
}

function draw() {
  // Reach the full spread width before the tip of the turning cover reaches the left edge.
  const opened = ease(clamp((position - .16) / .55));
  const final = ease(clamp(position - 3));
  const midTurn = light.matches ? 0 : Math.sin(Math.PI * position) ** 2;
  const scale = blend(blend(closedScale, spreadScale, opened), lastScale, final) * (1 - midTurn * .04);
  const tilt = light.matches ? [-7,-2,1,-2,-1] : [-9,-3,3,-4,-2];
  const page = Math.floor(position);
  const angle = blend(tilt[page], tilt[Math.min(end,page + 1)], ease(position - page));
  const pitch = 5 + opened * (light.matches ? 1 : 4) + 9 * midTurn;
  const shift = -200 * (1 - opened);
  book.style.transform = "translateY(-8px) scale(" + scale + ") perspective(2400px) " +
    "rotateZ(" + angle + "deg) rotateX(" + pitch + "deg) translateX(" + shift + "px)";
  turnLeaves(position);
  popups(position);
  const visible = Math.round(position);
  if (visible !== activeSpread) {
    activeSpread = visible;
    byId("status").textContent = descriptions[visible];
    dots.forEach((dot,i) => dot.classList.toggle("active", i + 1 === visible));
    if (mode === "playing") controls();
  }
}

function controls() {
  const closed = mode === "cover";
  const finished = mode === "finished";
  const playing = mode === "playing" || Boolean(turn?.resume);
  byId("start").hidden = !closed;
  byId("playback").hidden = closed;
  byId("restart").hidden = closed;
  const last = finished || (activeSpread === end && !turn);
  byId("next").classList.toggle("again", last);
  byId("next").setAttribute("aria-label", last ? "Повторить" : "Дальше");
  const toggle = byId("toggle");
  toggle.disabled = finished;
  toggle.classList.toggle("paused", !playing);
  toggle.setAttribute("aria-label", playing ? "Пауза" : "Продолжить показ");
  surface.setAttribute("aria-label", closed ? "Открыть книжку" : last ? "Повторить" : "Перелистнуть страницу");
  sound.classList.toggle("muted", song.muted || silent);
  sound.setAttribute("aria-label", silent ? "Загрузить музыку ещё раз" : song.muted ? "Включить звук" : "Выключить звук");
}

// One clock for music and paper. Holding a page costs no layout or paint.
function pageAt(time) {
  let page = 0;
  for (const onset of cues) {
    if (time >= onset) page++;
    else {
      if (!reduced.matches) page += clamp(1 - (onset - time) / lead);
      break;
    }
  }
  return page;
}

function schedule() {
  if (!frame && !document.hidden && (turn || mode === "playing")) {
    frame = requestAnimationFrame(tick);
  }
}

function cancelFrame() {
  cancelAnimationFrame(frame);
  frame = 0;
}

function captureTime() {
  if (mode !== "playing") return;
  if (silent) playhead = Math.min(clipLength, (performance.now() - silentStart) / 1000);
  else if (!song.seeking && song.readyState >= 1) playhead = song.currentTime;
}

function stop() {
  captureTime();
  session++;
  clearTimeout(loadingTimer);
  cancelFrame();
  turn = null;
  mode = "paused";
  song.pause();
}

function finish() {
  stop();
  mode = "finished";
  position = end;
  draw();
  controls();
}

function tick(now) {
  frame = 0;
  if (document.hidden) return;
  if (turn) {
    const t = clamp((now - turn.start) / turn.duration);
    position = blend(turn.from, turn.to, t);
    if (t >= 1) return settle();
    draw();
  } else if (mode === "playing") {
    captureTime();
    if (silent && playhead >= clipLength) return finish();
    const next = pageAt(playhead);
    if (next !== position) {
      position = next;
      draw();
    }
  }
  schedule();
}

function withoutAudio(id) {
  if (session !== id || mode !== "playing" || silent) return;
  captureTime();
  clearTimeout(loadingTimer);
  silent = true;
  song.pause();
  silentStart = performance.now() - playhead * 1000;
  controls();
  schedule();
}

function watchLoad(id) {
  clearTimeout(loadingTimer);
  loadingTimer = setTimeout(() => withoutAudio(id), 8000);
}

function play() {
  const id = ++session;
  mode = "playing";
  if (silent) {
    silentStart = performance.now() - playhead * 1000;
  } else {
    // Unlock playback in the same tap as opening the book on iOS.
    try {
      if (Math.abs(song.currentTime - playhead) > .015 || song.ended) song.currentTime = playhead;
      watchLoad(id);
      song.play().catch(() => withoutAudio(id));
    } catch { withoutAudio(id); }
  }
  controls();
  schedule();
}

song.addEventListener("playing", () => clearTimeout(loadingTimer));
song.addEventListener("waiting", () => {
  if (mode === "playing" && !silent) watchLoad(session);
});
song.addEventListener("ended", () => {
  if (mode === "playing" && !silent && song.ended) finish();
});
song.addEventListener("pause", () => {
  if (mode === "playing" && !silent && song.paused && !song.ended && !document.hidden) {
    stop();
    controls();
  }
});
song.addEventListener("error", () => withoutAudio(session));

function start() {
  stop();
  playhead = position = 0;
  if (song.error) song.load();
  silent = false;
  draw();
  play();
}

function settle() {
  const {to, resume} = turn;
  turn = null;
  position = to;
  playhead = to === 0 ? 0 : cues[to - 1];
  mode = to === 0 ? "cover" : "paused";
  draw();
  if (to && resume) play();
  else controls();
}

function moveTo(goal, resume = mode === "playing" || Boolean(turn?.resume)) {
  const to = clamp(goal, end);
  stop();
  const distance = Math.abs(to - position);
  const duration = distance > 1 ? 440 * distance : Math.max(175, distance * 810);
  turn = {from:position, to, start:performance.now(), duration, resume:to > 0 && resume};
  if (distance < .001 || reduced.matches) return settle();
  controls();
  schedule();
}

function forward() {
  if (mode === "cover" || mode === "finished") return start();
  if (activeSpread === end && !turn) return start();
  moveTo(Math.floor(position) + 1);
}
function previous() { moveTo(Math.ceil(position) - 1); }
function togglePlay() {
  if (mode === "cover" || mode === "finished") return start();
  if (turn) turn.resume = !turn.resume;
  else if (mode === "playing") stop();
  else play();
  controls();
}

byId("start").onclick = start;
byId("next").onclick = forward;
byId("previous").onclick = previous;
byId("restart").onclick = () => moveTo(0, false);
byId("toggle").onclick = togglePlay;
sound.onclick = () => {
  if (silent) {
    const resume = mode === "playing";
    stop();
    silent = false;
    song.muted = false;
    song.load();
    if (resume) play();
  } else song.muted = !song.muted;
  controls();
};

surface.addEventListener("click", event => {
  if (event.detail === 0) forward();
});
surface.addEventListener("pointerdown", event => {
  if (!event.isPrimary || event.button !== 0 || dragging) return;
  surface.setPointerCapture(event.pointerId);
  dragging = {id:event.pointerId, x:event.clientX, y:event.clientY, moved:false};
});

// A gesture that starts during an automatic turn can complete that leaf
// or put it back, but must not jump over the next spread.
function destination(from, direction) {
  if (!direction) return Math.round(from);
  return clamp(direction > 0 ? Math.floor(from) + 1 : Math.ceil(from) - 1, end);
}

function swipe(event) {
  const d = dragging;
  const dx = d.x - event.clientX;
  if (!d.moved) {
    if (Math.abs(dx) < 11 || Math.abs(dx) < Math.abs(d.y - event.clientY)) return;
    d.resume = mode === "playing" || Boolean(turn?.resume);
    d.cover = mode === "cover";
    d.start = position;
    d.finished = mode === "finished";
    d.moved = true;
    stop();
  }
  if (reduced.matches) return;
  const distance = Math.min(375, availableWidth * .66);
  const delta = Math.max(-1, Math.min(1, dx / distance));
  position = blend(d.start, destination(d.start, Math.sign(delta)), Math.abs(delta));
  if (!dragFrame) dragFrame = requestAnimationFrame(() => { dragFrame = 0; draw(); });
}

surface.addEventListener("pointermove", event => {
  if (dragging?.id === event.pointerId) swipe(event);
});
function release(event) {
  if (dragging?.id !== event.pointerId) return;
  const d = dragging;
  const cancelled = event.type !== "pointerup";
  if (!cancelled) swipe(event);
  cancelAnimationFrame(dragFrame);
  dragFrame = 0;
  dragging = null;
  const dx = d.x - event.clientX;
  if (d.moved) {
    const offset = !cancelled && Math.abs(dx) > 28 ? Math.sign(dx) : 0;
    const goal = destination(d.start, offset);
    if (d.finished && goal === end) return finish();
    if (d.cover && goal) {
      playhead = reduced.matches ? 0 : position * lead;
      draw();
      play();
    } else moveTo(goal, d.resume);
  } else if (!cancelled && Math.abs(d.y - event.clientY) < 20) {
    if (position > 0 && d.x < availableWidth * .43) previous();
    else forward();
  }
}
for (const name of ["pointerup","pointercancel","lostpointercapture"]) surface.addEventListener(name, release);
document.addEventListener("keydown", event => {
  if (event.altKey || event.metaKey || event.ctrlKey || event.repeat) return;
  if (event.key === "ArrowRight") forward();
  else if (event.key === "ArrowLeft") previous();
  else if (event.key === "Home") moveTo(0, false);
  else if (event.key === " " && event.target === document.body) togglePlay();
  else return;
  event.preventDefault();
});

document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    resumeAfterHide = mode === "playing";
    if (resumeAfterHide) stop();
    cancelFrame();
  } else {
    if (resumeAfterHide) play();
    resumeAfterHide = false;
    schedule();
  }
});
window.addEventListener("resize", measure);
measure();
controls();
book.classList.add("ready");
