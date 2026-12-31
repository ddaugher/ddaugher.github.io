// Hero: one continuous route covers the field and steers around the portrait.
(function () {
  var field = document.getElementById("field");
  if (!field) return;
  var svg = field.querySelector("svg"), plan = field.querySelector(".plan"),
      done = field.querySelector(".done"), rover = field.querySelector(".rover"),
      photo = field.querySelector(".portrait");
  var still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  var W, H, size, at = { x: innerWidth < 600 ? 0.5 : 0.72, y: 0.5 }, length = 0, frame = 0;

  // Rows bend like water around a stone: solve Y * (1 - (R/r)^3) = a for Y.
  // The bend eases out to nothing at the row ends and at the top and bottom edges.
  function bend(x, row, cx, cy, R, m) {
    var c = row - cy, side = c < 0 ? -1 : 1, X = x - cx, a = Math.max(Math.abs(c), 7);
    var past = Math.abs(X) - R, room = Math.min(R * 6, (X < 0 ? cx - m : W - m - cx) - R);
    var u = Math.min(1, Math.max(0, past / Math.max(1, room))), v = Math.min(1, a / (side < 0 ? cy : H - cy));
    var lo = Math.max(a, Math.sqrt(Math.max(0, R * R - X * X))), hi = a + R * 1.2;
    for (var i = 0; i < 18; i++) {
      var Y = (lo + hi) / 2, r = Math.sqrt(X * X + Y * Y);
      if (Y * (1 - Math.pow(R / r, 3)) < a) lo = Y; else hi = Y;
    }
    return row + side * (hi - a) * (1 - u * u * (3 - 2 * u)) * (1 - v * v * v);
  }

  function route() {
    W = field.clientWidth; H = field.clientHeight;
    size = Math.min(200, Math.max(112, H * 0.42));
    var half = size / 2, cx = Math.min(W - half - 64, Math.max(half + 64, at.x * W)),
        cy = Math.min(H - half - 46, Math.max(half + 46, at.y * H));
    at.x = cx / W; at.y = cy / H;
    photo.style.setProperty("--d", size + "px");
    photo.style.transform = "translate(" + (cx - half) + "px," + (cy - half) + "px)";

    var rows = Math.round(H / 25), gap = H / rows, R = half + 15, m = gap / 2 + 14, d = "";
    for (var i = 0; i < rows; i++) {
      var y = gap * (i + 0.5), east = i % 2 === 0, prev = null;
      for (var s = 0, n = Math.ceil((W - 2 * m) / 7); s <= n; s++) {
        var t = east ? s / n : 1 - s / n, x = m + t * (W - 2 * m);
        var py = bend(x, y, cx, cy, R, m).toFixed(1);
        if (s === 0 && i > 0) d += "A" + gap / 2 + " " + gap / 2 + " 0 0 " + (east ? 0 : 1) + " " + x.toFixed(1) + " " + py;
        else d += (i + s === 0 ? "M" : "L") + x.toFixed(1) + " " + py;
      }
    }
    plan.setAttribute("d", d); done.setAttribute("d", d);
    length = done.getTotalLength();
  }

  function park(p) {
    var l = length * p, a = done.getPointAtLength(Math.max(0, l - 2)), b = done.getPointAtLength(l);
    done.style.strokeDasharray = l + " " + (length + 10);
    rover.setAttribute("transform", "translate(" + b.x + " " + b.y + ") rotate(" + Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI + ")");
  }

  function drive(ms) {
    cancelAnimationFrame(frame);
    if (still) return park(1);
    var t0 = performance.now();
    (function step(now) {
      var p = Math.min(1, Math.max(0.0005, (now - t0) / ms));
      park(p);
      if (p < 1) frame = requestAnimationFrame(step);
    })(t0);
  }

  function replan() { cancelAnimationFrame(frame); route(); park(1); }

  route(); drive(9000);

  var grab = null;
  photo.addEventListener("pointerdown", function (e) {
    grab = { x: e.clientX - at.x * W, y: e.clientY - at.y * H, moved: false };
    photo.setPointerCapture(e.pointerId);
  });
  photo.addEventListener("pointermove", function (e) {
    if (!grab) return;
    grab.moved = true;
    at.x = (e.clientX - grab.x) / W; at.y = (e.clientY - grab.y) / H;
    replan();
  });
  function drop() { if (grab && grab.moved) drive(5000); grab = null; }
  photo.addEventListener("pointerup", drop);
  photo.addEventListener("pointercancel", drop);
  photo.addEventListener("keydown", function (e) {
    var k = { ArrowLeft: [-16, 0], ArrowRight: [16, 0], ArrowUp: [0, -16], ArrowDown: [0, 16] }[e.key];
    if (!k) return;
    e.preventDefault(); at.x += k[0] / W; at.y += k[1] / H; replan();
  });
  var lastW = W;
  addEventListener("resize", function () { if (field.clientWidth !== lastW) { lastW = field.clientWidth; replan(); } });
})();

// Photo viewer: opens any link that points at an image.
(function () {
  var links = [].slice.call(document.querySelectorAll("main a[href]")).filter(function (a) {
    return /\.(jpe?g|png|gif|webp)$/i.test(a.pathname) && a.querySelector("img");
  });
  if (!links.length || !window.HTMLDialogElement) return;
  var box = document.createElement("dialog"), i = 0;
  box.className = "viewer";
  box.setAttribute("aria-label", "Photo viewer");
  box.innerHTML = '<img alt=""><div><p aria-live="polite"></p><button type="button">Previous</button><button type="button">Next</button><button type="button">Close</button></div>';
  document.body.appendChild(box);
  var img = box.querySelector("img"), text = box.querySelector("p"), b = box.querySelectorAll("button");
  b[0].hidden = b[1].hidden = links.length < 2;
  function show(n) {
    i = (n + links.length) % links.length;
    img.src = links[i].href;
    img.alt = links[i].querySelector("img").alt;
    text.textContent = links[i].title;
  }
  links.forEach(function (a, n) {
    a.addEventListener("click", function (e) {
      if (e.metaKey || e.ctrlKey || e.shiftKey) return;
      e.preventDefault(); show(n); box.showModal();
    });
  });
  b[0].onclick = function () { show(i - 1); };
  b[1].onclick = function () { show(i + 1); };
  b[2].autofocus = true;
  b[2].onclick = function () { box.close(); };
  img.onclick = function () { box.close(); };
  box.addEventListener("keydown", function (e) {
    if (e.key === "ArrowLeft") show(i - 1);
    if (e.key === "ArrowRight") show(i + 1);
  });
  box.addEventListener("close", function () { links[i].focus(); });
})();

// Comments load only when asked for.
(function () {
  var button = document.querySelector("[data-disqus]");
  if (!button) return;
  button.addEventListener("click", function () {
    var s = document.createElement("script");
    s.src = "https://" + button.dataset.disqus + ".disqus.com/embed.js";
    s.setAttribute("data-timestamp", +new Date());
    s.onerror = function () { button.disabled = false; button.textContent = "Comments didn't load. Try again"; };
    s.onload = function () { button.remove(); };
    button.disabled = true; button.textContent = "Loading comments";
    document.body.appendChild(s);
  });
})();
