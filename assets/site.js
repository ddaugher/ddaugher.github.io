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

// Full-screen viewer: buttons, arrow keys, swipe.
(function () {
  var links = [].slice.call(document.querySelectorAll(".cover, .shot"));
  if (!links.length || !window.HTMLDialogElement) return;
  var box = document.createElement("dialog"), i = 0;
  box.className = "viewer";
  box.setAttribute("aria-label", "Photo viewer");
  box.innerHTML = '<img alt="" draggable="false"><div><p aria-live="polite"><span class="title"></span><span class="count"></span></p><button type="button">Previous</button><button type="button">Next</button><button type="button" autofocus>Close</button></div>';
  document.body.appendChild(box);
  var img = box.querySelector("img"), text = box.querySelector("p"), b = box.querySelectorAll("button");
  b[0].hidden = b[1].hidden = links.length < 2;
  function wrap(n) { return (n + links.length) % links.length; }
  function show(n) {
    i = wrap(n);
    img.src = links[i].href;
    img.alt = links[i].querySelector("img").alt;
    text.querySelector(".title").textContent = links[i].title;
    text.querySelector(".count").textContent = (i + 1) + " of " + links.length;
    [i + 1, i - 1].forEach(function (k) { new Image().src = links[wrap(k)].href; });
  }
  links.forEach(function (a, n) {
    a.addEventListener("click", function (e) {
      if (e.metaKey || e.ctrlKey || e.shiftKey) return;
      e.preventDefault(); show(n); box.showModal();
    });
  });
  b[0].onclick = function () { show(i - 1); };
  b[1].onclick = function () { show(i + 1); };
  b[2].onclick = function () { box.close(); };
  box.addEventListener("keydown", function (e) {
    if (e.key === "ArrowLeft") show(i - 1);
    if (e.key === "ArrowRight") show(i + 1);
  });
  var x = null;
  img.addEventListener("touchstart", function (e) { x = e.touches.length === 1 ? e.touches[0].clientX : null; }, { passive: true });
  img.addEventListener("touchend", function (e) {
    if (x === null) return;
    var d = e.changedTouches[0].clientX - x; x = null;
    if (Math.abs(d) > 50) show(d < 0 ? i + 1 : i - 1);
  });
  box.addEventListener("close", function () { links[i].focus({ preventScroll: false }); });
})();
