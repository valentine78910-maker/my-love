"use strict";

const gate = document.querySelector("#gate");
const access = document.querySelector("#access");
const message = document.querySelector("#message");
const gallery = document.querySelector("#gallery");
const viewer = document.querySelector("#viewer");
const picture = document.querySelector("#picture");
const position = document.querySelector("#position");
const records = [];
const photos = new Map();
const encoder = new TextEncoder();
window.albumPhotoData = Object.create(null);
let key;
let catalogData;
let refreshing = false;
let current = 0;

function script(src) {
  return new Promise((resolve, reject) => {
    const node = document.createElement("script");
    node.src = src;
    node.onload = () => { node.remove(); resolve(); };
    node.onerror = () => { node.remove(); reject(new Error("network")); };
    document.head.append(node);
  });
}
function bytes(text) {
  return Uint8Array.from(atob(text), ch => ch.charCodeAt(0));
}
async function decrypt(cipherKey, encoded, label) {
  const packed = bytes(encoded);
  return crypto.subtle.decrypt({name:"AES-GCM", iv:packed.subarray(0,12), additionalData:encoder.encode(label)},
    cipherKey, packed.subarray(12));
}
async function catalog() {
  await script("assets/album-index.js?t=" + Date.now());
  return window.albumIndex;
}

async function photoURL(id) {
  const item = photos.get(id);
  if (!item.urlPromise) {
    item.urlPromise = (async () => {
      await script("assets/gallery/" + id + ".js");
      const data = window.albumPhotoData[id];
      delete window.albumPhotoData[id];
      const plain = await decrypt(key, data, id);
      return URL.createObjectURL(new Blob([plain], {type:"image/jpeg"}));
    })().catch(error => { item.urlPromise = null; throw error; });
  }
  return item.urlPromise;
}
async function loadPreview(card) {
  const img = card.querySelector("img");
  try { img.src = await photoURL(card.dataset.photo); }
  catch { message.textContent = "Не удалось загрузить фото. Нажми на снимок, чтобы попробовать ещё раз."; }
}
const observer = "IntersectionObserver" in window
  ? new IntersectionObserver(entries => {
      for (const entry of entries) if (entry.isIntersecting) {
        observer.unobserve(entry.target);
        loadPreview(entry.target);
      }
    }, {rootMargin:"450px"})
  : null;

async function display(index) {
  current = (index + records.length) % records.length;
  const item = records[current];
  picture.removeAttribute("src");
  picture.alt = item.alt;
  document.querySelector("#picture-title").textContent = item.title;
  position.textContent = (current + 1) + " из " + records.length;
  try {
    const url = await photoURL(item.id);
    if (item === records[current]) picture.src = url;
    photos.get(item.id).img.src = url;
  } catch {
    if (item === records[current]) picture.alt = "Фото не загрузилось. Проверь подключение.";
  }
}

function append(recordsFromServer) {
  for (const item of recordsFromServer) {
    if (photos.has(item.id)) continue;
    const index = records.length;
    const card = document.createElement("button");
    card.type = "button";
    card.className = "print";
    card.dataset.photo = item.id;
    card.setAttribute("aria-haspopup", "dialog");
    const img = document.createElement("img");
    Object.assign(img, {alt:item.alt, width:item.width, height:item.height});
    const label = document.createElement("span");
    label.textContent = item.title;
    card.append(img, label);
    card.addEventListener("click", () => { display(index); viewer.showModal(); });
    records.push(item);
    photos.set(item.id, {img, urlPromise:null});
    gallery.append(card);
    if (observer) observer.observe(card);
    else loadPreview(card);
  }
  if (viewer.open) position.textContent = (current + 1) + " из " + records.length;
}
async function readRecords(cipherKey, settings) {
  const data = await decrypt(cipherKey, settings.data, "album-index-v1");
  return JSON.parse(new TextDecoder().decode(data));
}
async function refresh() {
  if (!key || refreshing || document.hidden) return;
  refreshing = true;
  try {
    const settings = await catalog();
    if (settings.data !== catalogData) {
      append(await readRecords(key, settings));
      catalogData = settings.data;
    }
  } catch { /* Retry on focus or the next refresh. */ }
  finally { refreshing = false; }
}

gate.addEventListener("submit", async event => {
  event.preventDefault();
  const button = gate.querySelector("button");
  if (button.disabled || !gate.reportValidity()) return;
  button.disabled = true;
  access.removeAttribute("aria-invalid");
  message.textContent = "Открываем альбом…";
  try {
    const settings = await catalog();
    const material = await crypto.subtle.importKey("raw", encoder.encode(access.value), "PBKDF2", false, ["deriveKey"]);
    const candidate = await crypto.subtle.deriveKey({name:"PBKDF2", hash:"SHA-256",
      iterations:settings.iterations, salt:bytes(settings.salt)}, material, {name:"AES-GCM", length:256}, false, ["decrypt"]);
    const data = await readRecords(candidate, settings);
    key = candidate;
    catalogData = settings.data;
    access.value = "";
    gate.hidden = true;
    message.textContent = "";
    append(data);
    gallery.querySelector("button")?.focus({preventScroll:true});
  } catch (error) {
    if (error.name === "OperationError") {
      message.textContent = "Неверный пароль. Попробуй ещё раз.";
      access.setAttribute("aria-invalid", "true");
      access.focus();
      access.select();
    } else {
      message.textContent = "Не удалось открыть альбом. Проверь подключение и попробуй ещё раз.";
    }
  } finally { button.disabled = false; }
});
document.querySelector("#close").addEventListener("click", () => viewer.close());
document.querySelector("#prev").addEventListener("click", () => display(current - 1));
document.querySelector("#next").addEventListener("click", () => display(current + 1));
viewer.addEventListener("keydown", event => {
  if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
    event.preventDefault();
    display(current + (event.key === "ArrowRight" ? 1 : -1));
  }
});
window.addEventListener("focus", refresh);
document.addEventListener("visibilitychange", refresh);
setInterval(refresh, 20000);