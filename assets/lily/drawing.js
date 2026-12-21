// The painted parts stay on the paper. Only the cutouts move when a page turns.
(() => {
  const grain = document.createElement("canvas");
  grain.width = grain.height = 192;
  const paper = grain.getContext("2d");
  const noise = paper.createImageData(192, 192);
  for (let i = 0; i < noise.data.length; i += 4) {
    const colour = Math.random() < .5 ? 220 : 0;
    noise.data[i] = noise.data[i + 1] = noise.data[i + 2] = colour;
    noise.data[i + 3] = 9 * Math.random();
  }
  paper.putImageData(noise, 0, 0);
  document.getElementById("book").style.setProperty("--grain", "url(" + grain.toDataURL() + ")");

  function ink(parent, width, height) {
    const canvas = document.createElement("canvas");
    canvas.width = width * 2;
    canvas.height = height * 2;
    parent.append(canvas);
    const context = canvas.getContext("2d");
    context.scale(2, 2);
    context.lineCap = "round";
    context.lineJoin = "round";
    context.strokeStyle = context.fillStyle = "#fffaee";
    return context;
  }

  function pen(ctx, path, width = 2.2) {
    ctx.lineWidth = width;
    ctx.stroke(new Path2D(path));
  }

  function star(ctx, x, y, radius) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(radius * .8, radius);
    ctx.fill(new Path2D("M0 -1 Q.1 -.13 .94 0 Q.1 .13 0 1 Q-.1 .13 -.94 0 Q-.1 -.13 0 -1"));
    ctx.restore();
  }

  function pearl(ctx, x, y, r = 5, heart = false) {
    ctx.save();
    ctx.translate(x, y);
    const glow = ctx.createRadialGradient(-r * .34, -r * .46, .1, 0, 0, r);
    glow.addColorStop(0, "#fff");
    glow.addColorStop(.24, "#fff7e8");
    glow.addColorStop(.65, "#c7b9b6");
    glow.addColorStop(.86, "#8f8587");
    glow.addColorStop(1, "#e4d7c9");
    ctx.fillStyle = glow;
    ctx.shadowColor = "#000b";
    ctx.shadowBlur = 6;
    ctx.shadowOffsetY = 4;
    if (heart) {
      ctx.scale(r / 10, r / 10);
      ctx.fill(new Path2D("M0 10 C-18 -3 -7 -14 0 -6 C8 -14 17 -2 0 10Z"));
    } else {
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function flourish(ctx, x, y, degrees, size) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(degrees * Math.PI / 180);
    ctx.scale(size, size);
    pen(ctx, "M0 0 C32 -2 57 -55 109 -36 C171 -13 181 -63 158 -59 C149 -58 155 -47 158 -51", 2.5);
    pen(ctx, "M57 -25 C100 -55 82 -96 65 -81 C55 -72 73 -64 69 -75", 2);
    pen(ctx, "M95 -39 C142 -33 156 19 127 14 C114 12 121 -2 126 5", 2.4);
    star(ctx, 107, -66, 6);
    star(ctx, 120, -73, 3.2);
    ctx.restore();
  }

  function kiss(ctx) {
    ctx.save();
    ctx.translate(81, 209);
    ctx.rotate(-.43);
    const stamp = new Path2D("M-38 0 Q-8 -31 0 -20 Q9 -33 38 0 Q16 -5 0 1 Q-16 -5 -38 0 M-36 3 Q0 44 36 3 Q10 1 0 6 Q-21 1 -36 3");
    ctx.fillStyle = "#d73529";
    ctx.strokeStyle = "#ffad94";
    ctx.fill(stamp);
    ctx.clip(stamp);
    for (let x = -34; x < 36; x += 2.8) {
      pen(ctx, "M" + x + " 0 l" + x * .26 + " " + (-6 - Math.random() * 18), .9);
      pen(ctx, "M" + x + " 3 l" + x * .17 + " " + (5 + Math.random() * 14), .7);
    }
    ctx.restore();
  }

  function decorate(page) {
    const ctx = ink(page, 400, 400);
    if (page.classList.contains("cover")) {
      pen(ctx, "M7 16 Q175 13 392 16 M16 6 Q13 180 16 394 M384 6 Q387 167 384 394 M7 384 Q211 381 393 384", 1.65);
      for (const x of [16, 384]) for (const y of [16, 384]) star(ctx, x, y, 7);
      return;
    }
    if (page.classList.contains("promise")) {
      kiss(ctx);
      pearl(ctx, 339, 195, 13, true);
      for (const [x,y] of [[38,37],[292,153],[103,266],[344,365]]) {
        star(ctx, x, y, 9);
        star(ctx, x + 12, y - 9, 4);
      }
      return;
    }
    if (page.classList.contains("garden")) {
      pearl(ctx, 42, 30, 13, true);
      pearl(ctx, 360, 28, 12, true);
      pearl(ctx, 50, 365, 12, true);
      return;
    }
    if (!page.classList.contains("back-page")) {
      ctx.translate(400, 0);
      ctx.scale(-1, 1);
    }
    if (page.classList.contains("final-page")) {
      flourish(ctx, 123, 108, 6, .77);
      flourish(ctx, 125, 92, 178, .63);
      flourish(ctx, 91, 295, -48, .85);
      flourish(ctx, 112, 288, 70, .69);
      flourish(ctx, 120, 267, 202, .65);
    } else if (page.classList.contains("gift-page")) {
      flourish(ctx, 123, 200, -8, .97);
      flourish(ctx, 143, 196, 39, .87);
      flourish(ctx, 112, 212, 171, .62);
      flourish(ctx, 262, 92, -110, .51);
      flourish(ctx, 305, 306, 147, .63);
      for (const [x,y] of [[52,43],[204,181],[35,337],[278,55],[336,96],[335,349]]) {
        star(ctx, x, y, 7);
        star(ctx, x + 11, y + 6, 4);
      }
    } else {
      flourish(ctx, 305, 213, 183, 1.18);
      flourish(ctx, 342, 142, 235, .62);
      flourish(ctx, 320, 244, 139, .83);
      pen(ctx, "M20 346 Q22 384 65 380 M20 366 Q34 362 31 387", 2);
      for (const [x,y] of [[254,68],[58,149],[197,211],[245,342],[339,359],[366,33]]) pearl(ctx, x, y);
    }
    for (const [x,y,r] of [[46,249,7],[32,262,3],[203,114,5],[234,282,7],[222,277,3],[186,374,4]]) star(ctx,x,y,r);
  }
  document.querySelectorAll(".page").forEach(decorate);
  document.querySelectorAll(".fold").forEach(fold => {
    const ctx = ink(fold, 258, 110);
    for (const x of [12,246]) for (const y of [11,98]) pearl(ctx,x,y,3.8);
    for (const x of [31,57,195,222]) {
      star(ctx, x, 16, 4.5);
      star(ctx, 253 - x, 94, 3.5);
    }
    pen(ctx, "M10 80 Q39 54 18 34 Q11 23 25 26 M248 30 Q219 56 240 76 Q247 87 233 84", 1.5);
  });
})();
