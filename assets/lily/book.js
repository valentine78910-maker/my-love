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
let closedScale, spreadScale, lastScale, availableHeight;
let auto = false;
let paused = false;
let turn = null;
let dragging = null;
let waitTime = 0;
let frame = 0;
let lastTick = 0;
let activeSpread = -1;
let repeating = false;

function measure() {
  const {width, height} = surface.getBoundingClientRect();
  const short = height < 470 && width > height;
  availableHeight = height;
  closedScale = Math.min(width * .70 / 400, height * .54 / 400, 1.24);
  spreadScale = Math.min(width * .94 / 830, height * (short ? .58 : .56) / 400, 1.32);
  lastScale = Math.min(spreadScale, height * .65 / 550);
  draw();
}

// Each leaf has a front and back. Its stacking order switches exactly edge-on.
function turnLeaves(p) {
  leaves.forEach((leaf, i) => {
    const angle = ease(clamp((p - i - .10) / .81));
    const turned = angle >= .5;
    const depth = turned ? i : end - i;
    leaf.style.zIndex = 1 + depth;
    leaf.style.transform = "rotateY(" + (-180 * angle) + "deg)";
    leaf.style.setProperty("--shade", Math.sin(angle * Math.PI) * .46);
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
    const fraction = Math.min(clamp((p - i - .49) / .51), clamp(1 - (p - i - 1) / .34));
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
  const opened = ease(clamp((position - .16) / .51));
  const final = ease(clamp(position - 3));
  const midTurn = Math.sin(Math.PI * position) ** 2;
  const scale = blend(blend(closedScale, spreadScale, opened), lastScale, final) * (1 - midTurn * .04);
  const tilt = [-9,-3,3,-4,-2];
  const page = Math.floor(position);
  const angle = blend(tilt[page], tilt[Math.min(end,page + 1)], ease(position - page));
  const pitch = 5 + opened * 4 + 9 * midTurn;
  const shift = -200 * (1 - opened);
  book.style.transform = "translateY(-8px) scale(" + scale + ") perspective(2400px) " +
    "rotateZ(" + angle + "deg) rotateX(" + pitch + "deg) translateX(" + shift + "px)";
  const space = (250 + 36 * final) * scale + (availableHeight < 470 ? 18 : 50);
  controlsBar.style.setProperty("--offset", Math.min(availableHeight / 2 - 35, space) + "px");
  turnLeaves(position);
  popups(position);
  const visible = Math.round(position);
  if (visible !== activeSpread) {
    activeSpread = visible;
    dots.forEach((dot,i) => dot.classList.toggle("active", i + 1 === visible));
  }
}

function controls() {
  const closed = position === 0 && !turn;
  const finished = position === end && !turn;
  const playing = auto && !paused;
  byId("start").hidden = !closed;
  byId("playback").hidden = closed;
  byId("restart").hidden = closed;
  byId("next").classList.toggle("again", finished);
  byId("next").setAttribute("aria-label", finished ? "Повторить" : "Дальше");
  const toggle = byId("toggle");
  toggle.hidden = finished;
  toggle.classList.toggle("paused", !playing);
  toggle.setAttribute("aria-label", playing ? "Пауза" : "Продолжить показ");
  surface.setAttribute("aria-label", closed ? "Открыть книжку" : finished ? "Повторить" : "Перелистнуть страницу");
  if (!turn) byId("status").textContent = descriptions[Math.round(position)];
}

function schedule() {
  if (frame || document.hidden || dragging || paused || (!turn && !auto)) return;
  lastTick = performance.now();
  frame = requestAnimationFrame(tick);
}

function tick(now) {
  frame = 0;
  if (document.hidden || dragging || paused) return;
  const delta = Math.max(0, now - lastTick);
  lastTick = now;
  if (turn) {
    turn.elapsed += delta;
    const progress = clamp(turn.elapsed / turn.duration);
    position = blend(turn.from, turn.to, progress);
    if (progress === 1) {
      position = turn.to;
      turn = null;
      if (repeating && !position) return start();
      waitTime = 2150;
      if (position === end || !position) auto = false;
      controls();
    }
    draw();
  } else if (auto) {
    waitTime -= delta;
    if (waitTime <= 0) return moveTo(position + 1, true);
  }
  if (turn || auto) frame = requestAnimationFrame(tick);
}

function moveTo(goal, play = false, replay = false) {
  const to = clamp(goal, end);
  repeating = replay;
  paused = false;
  auto = play;
  const distance = Math.abs(to - position);
  if (reduced.matches || distance < .001) {
    position = to;
    turn = null;
    waitTime = 3200;
    if (!position || position === end) auto = false;
    draw();
  } else {
    const duration = distance > 1 ? 440 * distance : Math.max(230, distance * (play ? 1180 : 880));
    turn = {from:position, to, elapsed:0, duration};
  }
  controls();
  schedule();
}

function start() { moveTo(1, !reduced.matches); }
function forward() {
  if (position === 0 && !turn) return start();
  if (position === end && !turn) return moveTo(0, !reduced.matches, !reduced.matches);
  moveTo(Math.floor(position) + 1);
}
function previous() { moveTo(Math.ceil(position) - 1); }
function togglePlay() {
  if (position === 0 && !turn) return start();
  if (position === end && !turn) return moveTo(0);
  if (auto && !paused) {
    paused = true;
  } else {
    paused = false;
    auto = true;
    if (!turn && waitTime < 300) waitTime = 300;
    schedule();
  }
  controls();
}

byId("start").onclick = start;
byId("next").onclick = forward;
byId("previous").onclick = previous;
byId("restart").onclick = () => moveTo(0);
byId("toggle").onclick = togglePlay;
surface.addEventListener("click", event => {
  if (event.detail === 0) forward();
});
surface.addEventListener("pointerdown", event => {
  if (!event.isPrimary || event.button !== 0) return;
  surface.setPointerCapture(event.pointerId);
  dragging = {id:event.pointerId, x:event.clientX, start:position, moved:false};
});
surface.addEventListener("pointermove", event => {
  if (dragging?.id !== event.pointerId) return;
  const dx = dragging.x - event.clientX;
  if (Math.abs(dx) < 9 && !dragging.moved) return;
  dragging.moved = true;
  if (reduced.matches) return;
  const distance = Math.min(375, surface.clientWidth * .66);
  position = clamp(dragging.start + Math.max(-1, Math.min(1, dx / distance)), end);
  draw();
});
function release(event) {
  if (dragging?.id !== event.pointerId) return;
  const {x,start,moved} = dragging;
  dragging = null;
  const dx = x - event.clientX;
  if (event.type === "pointercancel" || event.type === "lostpointercapture") {
    if (moved) moveTo(Math.round(start));
    else schedule();
  } else if (moved || Math.abs(dx) > 12) {
    const offset = Math.abs(dx) > 28 ? Math.sign(dx) : 0;
    moveTo(Math.round(start) + offset);
  } else if (start > 0 && x < surface.clientWidth * .43) previous();
  else forward();
}
for (const name of ["pointerup","pointercancel","lostpointercapture"]) surface.addEventListener(name, release);
document.addEventListener("keydown", event => {
  if (event.altKey || event.metaKey || event.ctrlKey) return;
  if (event.key === "ArrowRight") forward();
  else if (event.key === "ArrowLeft") previous();
  else if (event.key === "Home") moveTo(0);
  else if (event.key === " " && event.target === document.body) togglePlay();
  else return;
  event.preventDefault();
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    cancelAnimationFrame(frame);
    frame = 0;
  } else schedule();
});
window.addEventListener("resize", measure);
measure();
controls();
book.classList.add("ready");
