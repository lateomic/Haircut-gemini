/* Scroll-scrubbed studio sequence for HAIRCUT Gemini.
   Shared by the Shopify theme and the interactive preview. */
(function () {
  var root = document.querySelector('[data-scroll-hero]');
  if (!root) return;

  var track = root;
  var sticky = root.querySelector('[data-hero-sticky]');
  var canvas = root.querySelector('[data-hero-canvas]');
  var poster = root.querySelector('[data-hero-poster]');
  var loadBar = root.querySelector('[data-hero-load-bar]');
  var loadWrap = root.querySelector('[data-hero-load]');
  if (!sticky || !canvas) return;

  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var frameCount = Math.max(1, parseInt(root.getAttribute('data-frame-count') || '121', 10));
  var template = root.getAttribute('data-frame-template') || '';
  var images = new Array(frameCount);
  var loadedCount = 0;
  var target = 0;
  var current = 0;
  var shown = -1;
  var raf = 0;
  var lastTime = 0;
  var canvasW = 0;
  var canvasH = 0;
  var ctx = canvas.getContext('2d');

  function beatNodes(name) {
    return Array.prototype.slice.call(root.querySelectorAll('[data-beat="' + name + '"]'));
  }

  var beats = {
    intro: beatNodes('intro'),
    design: beatNodes('design'),
    macro: beatNodes('macro'),
    cue: beatNodes('cue')
  };

  function frameSrc(index) {
    var n = String(index + 1).padStart(3, '0');
    return template.replace('frame_001', 'frame_' + n);
  }

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function windowed(p, start, end) {
    var fade = 0.05;
    if (p < start - fade || p > end + fade) return 0;
    if (p < start) return clamp((p - (start - fade)) / fade, 0, 1);
    if (p > end) return clamp(1 - (p - end) / fade, 0, 1);
    return 1;
  }

  function beatOpacity(name, p) {
    if (name === 'intro') {
      if (p <= 0.22) return 1;
      if (p >= 0.28) return 0;
      return 1 - (p - 0.22) / 0.06;
    }
    if (name === 'cue') {
      if (p <= 0.015) return 1;
      if (p >= 0.08) return 0;
      return 1 - (p - 0.015) / 0.065;
    }
    if (name === 'design') return windowed(p, 0.3, 0.55);
    if (name === 'macro') return windowed(p, 0.65, 0.94);
    return 0;
  }

  function placeBeat(nodes, opacity, progress, anchor) {
    if (!nodes) return;
    var list = nodes.length != null ? nodes : [nodes];
    var entering = progress < anchor;
    var y = entering ? (1 - opacity) * 16 : (1 - opacity) * -12;
    list.forEach(function (el) {
      if (!el) return;
      el.style.opacity = String(opacity);
      el.style.transform = 'translate3d(0,' + y.toFixed(2) + 'px,0)';
      el.style.visibility = opacity < 0.02 ? 'hidden' : 'visible';
    });
  }

  function updateCopy(p) {
    placeBeat(beats.intro, beatOpacity('intro', p), p, 0);
    placeBeat(beats.cue, beatOpacity('cue', p), p, 0);
    placeBeat(beats.design, beatOpacity('design', p), p, 0.3);
    placeBeat(beats.macro, beatOpacity('macro', p), p, 0.65);
  }

  /* Fit the frame height to the stage. Mobile crops the black side
     margins so the clipper stays large; ultrawide keeps #000 side bars. */
  function destRect(img) {
    var portrait = canvasW / canvasH < 0.85;
    var scale = portrait
      ? (canvasH / img.naturalHeight) * 0.8
      : (canvasH / img.naturalHeight) * 1.012;
    var dw = img.naturalWidth * scale;
    var dh = img.naturalHeight * scale;
    return {
      dx: (canvasW - dw) / 2,
      dy: portrait ? canvasH * 0.09 : (canvasH - dh) / 2,
      dw: dw,
      dh: dh
    };
  }

  function revealBlack() {
    var frame = ctx.getImageData(0, 0, canvasW, canvasH);
    var px = frame.data;
    var limit = 11;
    for (var i = 0; i < px.length; i += 4) {
      if (px[i] <= limit && px[i + 1] <= limit && px[i + 2] <= limit) px[i + 3] = 0;
    }
    ctx.putImageData(frame, 0, 0);
  }

  function draw(img, progress) {
    if (!img || !img.naturalWidth || !canvasW) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvasW, canvasH);
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, canvasW, canvasH);
    var r = destRect(img);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, r.dx, r.dy, r.dw, r.dh);

    var cx = canvasW / 2;
    var cy = canvasH * 0.5;
    var inner = Math.min(canvasW, canvasH) * 0.42;
    var outer = Math.max(canvasW, canvasH) * 0.72;
    var g = ctx.createRadialGradient(cx, cy, inner, cx, cy, outer);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,0.34)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, canvasW, canvasH);
    if (progress < 0.32) revealBlack();

    if (poster) poster.classList.add('is-hidden');
    sticky.classList.add('is-live');
  }

  function nearest(progress) {
    var ideal = Math.round(clamp(progress, 0, 1) * (frameCount - 1));
    if (images[ideal]) return ideal;
    var best = -1;
    var bestD = Infinity;
    for (var i = 0; i < frameCount; i++) {
      if (!images[i]) continue;
      var d = Math.abs(i - ideal);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return best;
  }

  function paint(progress) {
    var index = nearest(progress);
    if (index < 0) return;
    var intro = progress < 0.32;
    if (index === shown && canvasW && intro === paint.intro) return;
    shown = index;
    paint.intro = intro;
    draw(images[index], progress);
    canvas.setAttribute('data-frame', String(index + 1));
  }

  function resize() {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var rect = sticky.getBoundingClientRect();
    var w = Math.max(1, Math.round(rect.width));
    var h = Math.max(1, Math.round(rect.height));
    canvasW = Math.round(w * dpr);
    canvasH = Math.round(h * dpr);
    if (canvas.width !== canvasW || canvas.height !== canvasH) {
      canvas.width = canvasW;
      canvas.height = canvasH;
    }
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';
    shown = -1;
    if (reduced) {
      paint(0);
    } else {
      paint(current);
    }
  }

  function measure() {
    var rect = track.getBoundingClientRect();
    var scrollable = track.offsetHeight - window.innerHeight;
    if (scrollable <= 0) {
      target = 0;
      return;
    }
    var scrolled = clamp(-rect.top, 0, scrollable);
    target = scrolled / scrollable;
  }

  function tick(now) {
    var dt = lastTime ? Math.min(48, now - lastTime) : 16.7;
    lastTime = now;
    var ease = 1 - Math.pow(0.86, dt / 16.67);
    current += (target - current) * ease;
    if (Math.abs(target - current) < 0.00035) current = target;
    paint(current);
    updateCopy(current);
    raf = window.requestAnimationFrame(tick);
  }

  function updateLoad() {
    if (!loadBar) return;
    var pct = (loadedCount / frameCount) * 100;
    loadBar.style.width = pct.toFixed(1) + '%';
    if (loadedCount >= frameCount && loadWrap) loadWrap.classList.add('is-done');
  }

  function loadImage(index) {
    if (images[index] || index < 0 || index >= frameCount) return Promise.resolve(false);
    return new Promise(function (resolve) {
      var img = new Image();
      img.decoding = 'async';
      img.onload = function () {
        images[index] = img;
        loadedCount += 1;
        updateLoad();
        if (loadedCount === 1) paint(reduced ? 0 : current);
        resolve(true);
      };
      img.onerror = function () {
        resolve(false);
      };
      img.src = frameSrc(index);
    });
  }

  function pool(indexes, limit) {
    var queue = indexes.slice();
    var workers = [];
    var n = Math.max(1, limit);
    for (var w = 0; w < n; w++) {
      workers.push((async function () {
        while (queue.length) {
          var i = queue.shift();
          await loadImage(i);
        }
      })());
    }
    return Promise.all(workers);
  }

  async function preload() {
    await loadImage(0);
    paint(0);
    var priority = [];
    for (var i = 0; i < frameCount; i += 6) {
      if (i !== 0) priority.push(i);
    }
    await pool(priority, 6);
    var rest = [];
    for (var j = 0; j < frameCount; j++) {
      if (!images[j]) rest.push(j);
    }
    await pool(rest, 8);
    window.__HAIRCUT_HERO.complete = true;
  }

  function drawPosterSoon() {
    if (!poster) return;
    var paintPoster = function () {
      if (images[0] || !poster.naturalWidth) return;
      draw(poster, 0);
    };
    if (poster.complete && poster.naturalWidth) paintPoster();
    else poster.addEventListener('load', paintPoster, { once: true });
  }

  window.__HAIRCUT_HERO = {
    frameCount: frameCount,
    get progress() { return current; },
    get target() { return target; },
    get frame() { return shown < 0 ? 0 : shown + 1; },
    get index() { return shown; },
    get loaded() { return loadedCount; },
    complete: false
  };

  drawPosterSoon();
  resize();

  if (reduced) {
    root.classList.add('is-reduced');
    document.documentElement.classList.add('is-reduced');
    updateCopy(0);
    preload();
    window.addEventListener('resize', resize);
    return;
  }

  measure();
  updateCopy(current);
  window.addEventListener('scroll', measure, { passive: true });
  window.addEventListener('resize', function () {
    resize();
    measure();
  });
  if (window.ResizeObserver) {
    var observer = new ResizeObserver(function () {
      resize();
      measure();
    });
    observer.observe(sticky);
  }
  preload();
  raf = window.requestAnimationFrame(tick);

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      if (raf) window.cancelAnimationFrame(raf);
      raf = 0;
      lastTime = 0;
    } else if (!raf && !reduced) {
      raf = window.requestAnimationFrame(tick);
    }
  });
})();
