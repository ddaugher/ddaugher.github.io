// Give each photo its true proportions so rows line up without cropping.
(function () {
  var walls = [].slice.call(document.querySelectorAll(".wall")), queued = false;

  // A last row that is at least two-thirds full stretches to the edge; a shorter one keeps its size.
  function finish() {
    queued = false;
    walls.forEach(function (wall) {
      var css = getComputedStyle(wall), gap = parseFloat(css.columnGap) || 0,
          room = wall.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight), used = 0;
      [].forEach.call(wall.children, function (shot) {
        var w = parseFloat(getComputedStyle(shot).flexBasis) || 0;
        used = used && used + gap + w <= room ? used + gap + w : w;
      });
      wall.style.setProperty("--rest", used / room >= 0.66 ? 0 : 10);
    });
  }
  function soon() { if (!queued) { queued = true; requestAnimationFrame(finish); } }

  document.querySelectorAll(".shot img").forEach(function (img) {
    function fit() {
      if (img.naturalWidth) img.parentNode.style.setProperty("--r", (img.naturalWidth / img.naturalHeight).toFixed(4));
      soon();
    }
    if (img.complete) fit(); else img.addEventListener("load", fit);
  });
  addEventListener("resize", soon);
})();

// The stage: each photo is rebuilt from the pixels of the one before it.
// Both photos are cut into the same number of grains. Grains are ranked by brightness,
// so the darkest grain of one photo flies to the darkest spot in the other, and so on.
(function () {
  var stage = document.getElementById("stage");
  if (!stage) return;
  var $ = function (q) { return stage.querySelector(q); };
  var links = [].slice.call(document.querySelectorAll(".shot")), total = links.length;
  var room = $(".room"), under = $(".under"), over = $(".over"), canvas = $("canvas"), title = $(".label h2"),
      count = $(".count"), hint = $(".hint"), strips = $(".strips"), root = document.documentElement;
  var still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  var GRAINS = innerWidth < 700 ? 26000 : 52000, MAX_DPR = Math.min(devicePixelRatio || 1, 2);
  var photos = links.map(function (a) {
    return { a: a, src: a.href, name: a.title, alt: a.querySelector("img").alt };
  });
  var now = Math.max(0, links.findIndex(function (a) { return "cover" in a.dataset; }));
  var asked = links.findIndex(function (a) { return "#" + a.dataset.key === location.hash; });
  if (asked >= 0) now = asked;

  /* ---- Reading a photo ---- */
  function load(i) {
    var p = photos[i];
    return p.ready || (p.ready = new Promise(function (ok, no) {
      var img = new Image();
      img.onload = function () { try { read(p, img); ok(p); } catch (e) { no(e); } };
      img.onerror = function () { p.ready = null; no(new Error("Photo didn't load")); };
      img.src = p.src;
    }));
  }

  function read(p, img) {
    p.r = img.naturalWidth / img.naturalHeight;
    var cols = Math.max(1, Math.round(Math.sqrt(GRAINS * p.r))), rows = Math.max(1, Math.floor(GRAINS / cols)), n = cols * rows;
    var c = document.createElement("canvas"); c.width = cols; c.height = rows;
    var g = c.getContext("2d", { willReadFrequently: true });
    g.imageSmoothingQuality = "high"; g.drawImage(img, 0, 0, cols, rows);
    var d = g.getImageData(0, 0, cols, rows).data, light = new Float32Array(n), order = new Uint32Array(n), k;
    for (k = 0; k < n; k++) { order[k] = k; light[k] = d[k * 4] * 0.3 + d[k * 4 + 1] * 0.59 + d[k * 4 + 2] * 0.11; }
    order.sort(function (a, b) { return light[a] - light[b]; });
    // Within a band of equal brightness, sort left to right so grains travel together.
    for (k = 0; k < n; k += 700) order.subarray(k, Math.min(n, k + 700)).sort(function (a, b) { return a % cols - b % cols; });
    p.cols = cols; p.rows = rows; p.data = d; p.order = order;
    colors(p, n);
  }

  function lch(r, g, b) {
    function f(v) { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }
    r = f(r); g = f(g); b = f(b);
    var l = Math.cbrt(0.4122 * r + 0.5363 * g + 0.0815 * b), m = Math.cbrt(0.2119 * r + 0.6807 * g + 0.1074 * b), s = Math.cbrt(0.0883 * r + 0.2817 * g + 0.63 * b);
    var A = 1.978 * l - 2.4286 * m + 0.4506 * s, B = 0.0259 * l + 0.7828 * m - 0.8087 * s;
    return [0.2105 * l + 0.7936 * m - 0.0041 * s, Math.sqrt(A * A + B * B), (Math.atan2(B, A) * 180 / Math.PI + 360) % 360];
  }

  // The wall color is the photo's strongest hue. The strip is its colors sorted by hue.
  function colors(p, n) {
    var bins = new Float32Array(36), chroma = new Float32Array(36), hits = new Float32Array(36), list = [], k, j;
    for (k = 0; k < n; k += Math.max(1, Math.floor(n / 4000))) {
      var c = lch(p.data[k * 4], p.data[k * 4 + 1], p.data[k * 4 + 2]), h = Math.floor(c[2] / 10) % 36;
      if (c[1] > 0.035) { 
        // The middle of the frame counts most, and tans count less: they are usually floor, wood or table.
        var x = (k % p.cols) / p.cols - 0.5, y = Math.floor(k / p.cols) / p.rows - 0.5;
        bins[h] += Math.pow(c[1], 4) * Math.exp(-(x * x + y * y) * 9) * (c[2] > 45 && c[2] < 105 ? 0.3 : 1); chroma[h] += c[1]; hits[h]++; }
      list.push([c[1] < 0.03 ? -1 : (c[2] + 60) % 360, c[0], k]);
    }
    var best = 0, top = -1;
    for (j = 0; j < 36; j++) { var v = bins[(j + 35) % 36] + 2 * bins[j] + bins[(j + 1) % 36]; if (v > top) { top = v; best = j; } }
    var C = hits[best] ? Math.min(0.17, chroma[best] / hits[best] * 1.6) : 0;
    var hue = best * 10 + 5;
    if (hue > 38 && hue < 105) hue = 36; // dark orange and yellow turn to mud; brick red doesn't
    p.bg = "oklch(0.42 " + C.toFixed(3) + " " + hue + ")";
    list.sort(function (a, b) { return Math.floor(a[0] / 20) - Math.floor(b[0] / 20) || a[1] - b[1]; });
    var bands = 26, css = [];
    for (j = 0; j < bands; j++) {
      k = list[Math.floor((j + 0.5) / bands * list.length)][2] * 4;
      css.push("rgb(" + p.data[k] + " " + p.data[k + 1] + " " + p.data[k + 2] + ") " + (j / bands * 100).toFixed(1) + "% " + ((j + 1) / bands * 100).toFixed(1) + "%");
    }
    p.tab.style.background = "linear-gradient(90deg," + css.join(",") + ")";
  }

  /* ---- Drawing grains ---- */
  var gl = still ? null : canvas.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: false }), U = {}, prog;
  function setup() {
    function shader(type, src) {
      var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      return s;
    }
    prog = gl.createProgram();
    gl.attachShader(prog, shader(gl.VERTEX_SHADER, [
      "attribute vec2 a, b; attribute vec3 ca, cb; attribute float s;",
      "uniform vec4 ra, rb; uniform vec2 res, size; uniform float t, way;",
      "varying vec3 c; varying float loose;",
      "void main() {",
      "  float side = way > 0. ? a.x : 1. - a.x;",
      "  float wait = mix(s, side, .55) * .42;",
      "  float p = clamp((t - wait) / .58, 0., 1.);",
      "  float e = p * p * (3. - 2. * p);",
      "  vec2 A = ra.xy + a * ra.zw, B = rb.xy + b * rb.zw, go = B - A;",
      "  float up = sin(3.14159 * p);",
      "  vec2 P = mix(A, B, e) + vec2(-go.y, go.x) * up * (s - .35) * .55;",
      "  float w = res.y * .055;",
      "  P += up * w * vec2(sin(P.y * 5. / res.y + s * 5. + t * 4.), cos(P.x * 5. / res.y + s * 4. - t * 3.));",
      "  c = mix(ca, cb, smoothstep(.7, 1., p)); loose = up;",
      "  gl_PointSize = (mix(size.x, size.y, e) + .8) * mix(1., .35 + s * .75, up);",
      "  gl_Position = vec4(P.x / res.x * 2. - 1., 1. - P.y / res.y * 2., 0., 1.);",
      "}"].join("\n")));
    gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, [
      "precision mediump float; varying vec3 c; varying float loose;",
      "void main() {",
      "  if (length(gl_PointCoord - .5) > mix(.75, .5, min(1., loose * 3.))) discard;",
      "  gl_FragColor = vec4(c, 1.);",
      "}"].join("\n")));
    gl.linkProgram(prog); gl.useProgram(prog);
    ["ra", "rb", "res", "size", "t", "way"].forEach(function (u) { U[u] = gl.getUniformLocation(prog, u); });
    var seeds = new Float32Array(GRAINS);
    for (var k = 0; k < GRAINS; k++) seeds[k] = Math.random();
    feed("s", seeds, 1);
  }
  var buffers = {};
  function feed(name, data, size) {
    var at = gl.getAttribLocation(prog, name);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffers[name] || (buffers[name] = gl.createBuffer()));
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, size, gl.FLOAT, false, 0, 0);
  }
  try { if (gl) setup(); } catch (e) { gl = null; }
  canvas.addEventListener("webglcontextlost", function (e) { e.preventDefault(); gl = null; canvas.style.visibility = "hidden"; });

  function place(p) {
    var W = room.clientWidth, H = room.clientHeight, pad = Math.min(36, W * 0.04), w = Math.min(W - 2 * pad, H * p.r), h = w / p.r;
    return [(W - w) / 2, (H - h) / 2, w, h];
  }
  function lay(img, p) {
    var q = place(p);
    if (img.src !== p.src) img.src = p.src;
    img.style.width = q[2] + "px"; img.style.height = q[3] + "px";
    img.style.transform = "translate(" + q[0] + "px," + q[1] + "px)";
  }

  /* ---- Moving between photos. pair.t runs from 0 (from) to 1 (to). ---- */
  var pair = null, frame = 0, top = 0;
  function join(from, to, way) {
    var A = photos[from], B = photos[to];
    pair = { from: from, to: to, way: way, t: 0 };
    lay(under, A); lay(over, B);
    over.alt = ""; under.alt = A.alt;
    if (!gl) return;
    var a = new Float32Array(GRAINS * 2), b = new Float32Array(GRAINS * 2), ca = new Float32Array(GRAINS * 3), cb = new Float32Array(GRAINS * 3);
    function fill(p, xy, rgb) {
      var n = p.order.length;
      for (var k = 0; k < GRAINS; k++) {
        var o = p.order[Math.min(n - 1, Math.floor(k * n / GRAINS))], x = o % p.cols, y = (o - x) / p.cols;
        xy[k * 2] = (x + 0.5) / p.cols; xy[k * 2 + 1] = (y + 0.5) / p.rows;
        rgb[k * 3] = p.data[o * 4] / 255; rgb[k * 3 + 1] = p.data[o * 4 + 1] / 255; rgb[k * 3 + 2] = p.data[o * 4 + 2] / 255;
      }
    }
    fill(A, a, ca); fill(B, b, cb);
    feed("a", a, 2); feed("b", b, 2); feed("ca", ca, 3); feed("cb", cb, 3);
    size();
  }
  function size() {
    top = stage.offsetTop;
    root.style.setProperty("--bar", top + "px");
    var w = stage.clientWidth, h = stage.clientHeight + top;
    canvas.style.width = w + "px"; canvas.style.height = h + "px"; canvas.style.top = -top + "px";
    if (canvas.width !== Math.round(w * MAX_DPR) || canvas.height !== Math.round(h * MAX_DPR)) {
      canvas.width = Math.round(w * MAX_DPR); canvas.height = Math.round(h * MAX_DPR);
    }
  }
  function ease(a, b, x) { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); }

  function draw(t) {
    pair.t = t;
    var A = photos[pair.from], B = photos[pair.to];
    paint(t <= 0 ? A.bg : t >= 1 ? B.bg : "color-mix(in oklab, " + B.bg + " " + (ease(0.15, 0.85, t) * 100).toFixed(1) + "%, " + A.bg + ")");
    // The caption squeezes shut and opens again as the next one.
    var name = t < 0.5 ? A : B, open = Math.abs(t - 0.5) * 2;
    if (title.dataset.of !== name.src) caption(name);
    var wide = ease(0, 0.8, open);
    title.style.fontStretch = 62 + 63 * wide + "%";
    title.style.maxWidth = 66 + 34 * wide + "%"; // narrow the box with the letters so lines break in the same place
    title.style.opacity = ease(0, 0.35, open);
    if (!gl) { under.style.opacity = 1 - t; over.style.opacity = t; return; }
    under.style.opacity = 1 - ease(0, 0.06, t); over.style.opacity = ease(0.93, 1, t);
    canvas.style.visibility = t > 0 && t < 1 ? "visible" : "hidden";
    if (t <= 0 || t >= 1) return;
    var ra = place(A), rb = place(B), d = MAX_DPR;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform4f(U.ra, ra[0] * d, (ra[1] + top) * d, ra[2] * d, ra[3] * d);
    gl.uniform4f(U.rb, rb[0] * d, (rb[1] + top) * d, rb[2] * d, rb[3] * d);
    gl.uniform2f(U.res, canvas.width, canvas.height);
    gl.uniform2f(U.size, Math.max(ra[2] / A.cols, ra[3] / A.rows) * d, Math.max(rb[2] / B.cols, rb[3] / B.rows) * d);
    gl.uniform1f(U.t, t); gl.uniform1f(U.way, pair.way);
    gl.drawArrays(gl.POINTS, 0, GRAINS);
  }
  function paint(color) { root.style.setProperty("--bg", color); }
  function caption(p) {
    title.textContent = p.name; title.dataset.of = p.src;
    title.style.setProperty("--n", Math.max(8, p.name.length));
    title.style.setProperty("--w", Math.max(5, Math.max.apply(0, p.name.split(" ").map(function (w) { return w.length; }))));
  }

  function run(to, done) {
    cancelAnimationFrame(frame);
    var from = pair.t, t0 = performance.now(), ms = Math.max(250, (still ? 300 : 2300) * Math.abs(to - from));
    var slow = from > 0; // released mid-drag: start at speed instead of easing in
    (function step(n) {
      var x = Math.min(1, Math.max(0, (n - t0) / ms)), e = slow ? 1 - (1 - x) * (1 - x) : x * x * (3 - 2 * x);
      draw(from + (to - from) * e);
      if (x < 1) frame = requestAnimationFrame(step); else { frame = 0; done(); }
    })(t0);
  }

  function settle(i) {
    now = i; pair = null;
    var p = photos[i];
    lay(under, p); under.alt = p.alt; under.style.opacity = 1; over.style.opacity = 0;
    canvas.style.visibility = "hidden";
    paint(p.bg); caption(p); title.style.fontStretch = title.style.maxWidth = ""; title.style.opacity = "";
    count.textContent = (i + 1) + " of " + total;
    photos.forEach(function (q, k) { if (k === i) q.tab.setAttribute("aria-current", "true"); else q.tab.removeAttribute("aria-current"); });
    var tab = p.tab; strips.scrollTo({ left: tab.offsetLeft - (strips.clientWidth - tab.offsetWidth) / 2, behavior: still ? "auto" : "smooth" });
    document.querySelector('meta[name="theme-color"]').content = getComputedStyle(document.body).backgroundColor;
    if (total > 1) { load(wrap(i + 1)).catch(skip); load(wrap(i - 1)).catch(skip); }
  }
  function skip() {}
  function wrap(i) { return (i + total) % total; }

  var wanted = 0;
  function go(i, way) {
    if (i === now && !pair) return;
    var ticket = ++wanted;
    finish();
    if (i === now) return;
    load(i).then(function () {
      if (ticket !== wanted || grab) return;
      hint.classList.add("gone");
      join(now, i, way || (i > now ? 1 : -1));
      run(1, function () { settle(i); remember(i); });
    }, function () { if (ticket === wanted) count.textContent = "That photo didn't load. Try again."; });
  }
  // A new request while grains are flying lands them first.
  function finish() {
    if (!pair) return;
    cancelAnimationFrame(frame); frame = 0;
    settle(pair.t > 0.5 || !grab ? pair.to : pair.from);
  }
  function remember(i) { try { history.replaceState(null, "", "#" + links[i].dataset.key); } catch (e) {} }

  /* ---- Controls ---- */
  photos.forEach(function (p, i) {
    var tab = p.tab = document.createElement("button");
    tab.type = "button"; tab.setAttribute("aria-label", (p.name || "Untitled photograph") + ", " + (i + 1) + " of " + total);
    tab.onclick = function () { go(i); };
    strips.appendChild(tab);
    p.a.addEventListener("click", function (e) {
      if (e.metaKey || e.ctrlKey || e.shiftKey) return;
      e.preventDefault();
      scrollTo({ top: 0, behavior: still ? "auto" : "smooth" });
      go(i);
    });
    // Color a strip as soon as its photo has loaded in All photos.
    var small = p.a.querySelector("img");
    if (total > 12) small.addEventListener("load", function () { load(i).catch(skip); });
  });
  $(".prev").onclick = function () { go(wrap(now - 1), -1); };
  $(".next").onclick = function () { go(wrap(now + 1), 1); };
  if (total < 2) { $(".turn").hidden = hint.hidden = strips.hidden = true; $(".turn").style.display = hint.style.display = strips.style.display = "none"; }
  addEventListener("keydown", function (e) {
    if (total < 2 || e.metaKey || e.ctrlKey || e.altKey || scrollY > innerHeight * 0.6) return;
    if (e.key === "ArrowLeft") go(wrap(now - 1), -1);
    if (e.key === "ArrowRight") go(wrap(now + 1), 1);
  });

  // Dragging moves the grains by hand; letting go finishes the move or puts them back.
  var grab = null;
  room.addEventListener("pointerdown", function (e) {
    if (total < 2 || e.button || !e.isPrimary || !photos[now].order) return;
    finish(); wanted++;
    grab = { x: e.clientX, id: e.pointerId, last: e.clientX, speed: 0 };
  });
  room.addEventListener("pointermove", function (e) {
    if (!grab || e.pointerId !== grab.id) return;
    var dx = e.clientX - grab.x, way = dx < 0 ? 1 : -1, to = wrap(now + way);
    if (Math.abs(dx) < 6 && !pair) return;
    if (!room.hasPointerCapture(e.pointerId)) room.setPointerCapture(e.pointerId);
    if (!photos[to].order) { load(to).catch(skip); return; }
    if (!pair || pair.way !== way) join(now, to, way);
    grab.speed = grab.speed * 0.6 + (e.clientX - grab.last) * 0.4; grab.last = e.clientX;
    draw(Math.min(0.995, Math.max(0.001, Math.abs(dx) / Math.max(260, room.clientWidth * 0.75))));
  });
  function drop(e) {
    if (!grab || e.pointerId !== grab.id) return;
    var g = grab, p = pair; grab = null;
    if (!p) { if (e.type === "pointerup" && Math.abs(e.clientX - g.x) < 6) go(wrap(now + 1), 1); return; }
    hint.classList.add("gone");
    var on = e.type === "pointerup" && (p.t > 0.3 || g.speed * -p.way > 5);
    run(on ? 1 : 0, function () { settle(on ? p.to : p.from); if (on) remember(p.to); });
  }
  room.addEventListener("pointerup", drop);
  room.addEventListener("pointercancel", drop);

  addEventListener("resize", function () {
    size();
    if (!photos[now].order) return;
    if (pair) { lay(under, photos[pair.from]); lay(over, photos[pair.to]); } else lay(under, photos[now]);
  });

  size();
  load(now).then(function () {
    settle(now);
    if (total <= 12) photos.forEach(function (p, i) { load(i).catch(skip); });
    if (document.fonts) document.fonts.ready.then(function () { if (!pair) lay(under, photos[now]); });
  }, function () { document.documentElement.className = ""; });
})();
