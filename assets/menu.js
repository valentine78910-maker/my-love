"use strict";

const album = document.querySelector("#choose-album");

function updateAlbumLink() {
  const personal = /^#k=[A-Za-z0-9_-]{43}$/.test(location.hash);
  album.href = "album.html" + (personal ? location.hash : "");
}
updateAlbumLink();
window.addEventListener("hashchange", updateAlbumLink);