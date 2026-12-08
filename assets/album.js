"use strict";

const gate = document.querySelector("#gate");
const input = document.querySelector("#access");
const gallery = document.querySelector("#gallery");
const message = document.querySelector("#message");
const viewer = document.querySelector("#viewer");
const picture = document.querySelector("#picture");
const back = document.querySelector("#letter-link");
let photos = [];
let current = 0;
let payloadPromise;

function bytes(base64) {
  return Uint8Array.from(atob(base64), character => character.charCodeAt(0));
}

function payload() {
  if (!payloadPromise) {
    payloadPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "assets/album-data.js";
      script.onload = () => resolve(bytes(window.albumPayload));
      script.onerror = () => { payloadPromise = null; script.remove(); reject(new Error("load")); };
      document.head.append(script);
    });
  }
  return payloadPromise;
}

function display(index) {
  current = (index + photos.length) % photos.length;
  const photo = photos[current];
  picture.src = photo.url;
  picture.alt = photo.alt;
  document.querySelector("#picture-title").textContent = photo.title;
  document.querySelector("#position").textContent = (current + 1) + " из " + photos.length;
}

function render(records) {
  const cards = document.createDocumentFragment();
  photos = records.map((record, index) => {
    const url = URL.createObjectURL(new Blob([bytes(record.data)], {type:"image/jpeg"}));
    const card = document.createElement("button");
    card.type = "button";
    card.className = "print";
    card.setAttribute("aria-haspopup", "dialog");
    const img = document.createElement("img");
    img.src = url;
    img.alt = record.alt;
    img.width = record.width;
    img.height = record.height;
    const label = document.createElement("span");
    label.textContent = record.title;
    card.append(img,label);
    card.addEventListener("click", () => { display(index); viewer.showModal(); });
    cards.append(card);
    return {title:record.title,alt:record.alt,url};
  });
  gallery.replaceChildren(cards);
}

async function unlock(key) {
  if (photos.length) return;
  if (!/^[a-zA-Z0-9_-]{43}$/.test(key)) {
    message.textContent = "Проверь, что личная ссылка скопирована целиком.";
    return;
  }
  const button = gate.querySelector("button");
  if (button.disabled) return;
  button.disabled = true;
  message.textContent = "Открываем фотографии…";
  try {
    const packed = await payload();
    const secret = await crypto.subtle.importKey("raw", bytes(key.replace(/-/g,"+").replace(/_/g,"/")), "AES-GCM", false, ["decrypt"]);
    const plain = await crypto.subtle.decrypt({name:"AES-GCM",iv:packed.subarray(0,12)},secret,packed.subarray(12));
    const rows = JSON.parse(new TextDecoder().decode(plain));
    render(rows);
    back.href = "index.html#k=" + key;
    if (location.hash !== "#k="+key) location.hash = "k="+key;
    input.value = "";
    gate.hidden = true;
    message.textContent = "";
  } catch (error) {
    gate.hidden = false;
    message.textContent = error.message === "load" ? "Фотографии не загрузились. Попробуй ещё раз." : "Альбом не открылся. Проверь личную ссылку.";
  } finally {
    button.disabled = false;
  }
}

gate.addEventListener("submit", event => {
  event.preventDefault();
  const value = input.value.trim();
  const match = /(?:^|#k=)([a-zA-Z0-9_-]{43})$/.exec(value);
  unlock(match ? match[1] : "");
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
function openPersonalLink() {
  const match = /^#k=([a-zA-Z0-9_-]{43})$/.exec(location.hash);
  if (match && !photos.length) {
    gate.hidden = true;
    unlock(match[1]);
  }
}
window.addEventListener("hashchange", openPersonalLink);
openPersonalLink();
