/* Character-select arena for HAIRCUT Gemini.
   Shared by the Shopify theme and the interactive preview.
   Voxel burst + hover / keyboard / tap lock-in. No external audio. */
(function () {
  var root = document.querySelector('[data-arcade]');
  if (!root) return;

  var stage = root.querySelector('[data-arcade-stage]');
  var plate = root.querySelector('[data-arcade-plate]');
  var bg = root.querySelector('.arena__bg');
  var canvas = root.querySelector('[data-arcade-canvas]');
  if (!stage || !plate || !bg || !canvas) return;

  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var narrowQuery = window.matchMedia('(max-width: 820px)');
  var ctx = canvas.getContext('2d', { alpha: true });
  var SRC_W = 1920;
  var SRC_H = 1080;
  var particles = [];
  var anchors = { p1: { x: 0, y: 0 }, p2: { x: 0, y: 0 } };
  var hot = null;
  var locked = null;
  var soundOn = true;
  var audioCtx = null;
  var raf = 0;
  var last = 0;
  var introUntil = 0;
  var ready = false;
  var cssW = 1;
  var cssH = 1;

  var CYAN = ['#e7fdff', '#00f0ff', '#067888'];
  var PINK = ['#ffd6ea', '#ff2a85', '#8d1248'];
  /* Positions matched to spawn-end.webp (1920×1080) so the cutouts
     replace the final cinema frame without a jump. */
  var CLIP = {
    p1: { x: 432, y: 176, h: 640 },
    p2: { x: 1254, y: 238, h: 580 }
  };
  var video = root.querySelector('.arena-intro-video');
  var replayBtn = root.querySelector('[data-replay]');
  var suppressTime = false;

  function parsePair(value, fallback) {
    if (!value) return fallback;
    var bits = value.split(',');
    var x = parseFloat(bits[0]);
    var y = parseFloat(bits[1]);
    if (!isFinite(x) || !isFinite(y)) return fallback;
    return { x: x, y: y };
  }

  var anchorImg = {
    p1: parsePair(stage.getAttribute('data-anchor-p1'), { x: 0.322, y: 0.742 }),
    p2: parsePair(stage.getAttribute('data-anchor-p2'), { x: 0.678, y: 0.742 })
  };

  function fighterEls() {
    return Array.prototype.slice.call(root.querySelectorAll('[data-fighter]'));
  }

  function playerMeta(id) {
    return {
      key: root.getAttribute('data-' + id + '-key') || id,
      title: root.getAttribute('data-' + id + '-title') || id,
      role: root.getAttribute('data-' + id + '-role') || '',
      price: root.getAttribute('data-' + id + '-price') || 'Tarif configuré sur Shopify',
      image: root.getAttribute('data-' + id + '-image') || '',
      variant: root.getAttribute('data-' + id + '-variant') || ''
    };
  }

  function ensureAudio() {
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try {
      if (!audioCtx) audioCtx = new AC();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      return audioCtx;
    } catch (err) {
      return null;
    }
  }

  function blip(freq, dur, type, delay) {
    if (!soundOn) return;
    var ac = ensureAudio();
    if (!ac) return;
    var t = ac.currentTime + (delay || 0);
    var osc = ac.createOscillator();
    var gain = ac.createGain();
    osc.type = type || 'square';
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.055, t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(t);
    osc.stop(t + dur + 0.03);
  }

  function playHover(id) {
    blip(id === 'p2' ? 740 : 988, 0.07, 'square', 0);
  }

  function playLock() {
    blip(523.25, 0.12, 'square', 0);
    blip(783.99, 0.16, 'square', 0.09);
    blip(1046.5, 0.32, 'triangle', 0.18);
  }

  function resizeCanvas() {
    var rect = stage.getBoundingClientRect();
    cssW = Math.max(1, rect.width);
    cssH = Math.max(1, rect.height);
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = Math.max(1, Math.round(cssW * dpr));
    var h = Math.max(1, Math.round(cssH * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    canvas.style.width = cssW + 'px';
    canvas.style.height = cssH + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function contentBottomLimit() {
    var stageRect = stage.getBoundingClientRect();
    var limit = stageRect.height - 8;
    var nodes = root.querySelectorAll('.arena__pick, [data-loadout]:not([hidden])');
    Array.prototype.forEach.call(nodes, function (el) {
      if (el.offsetParent === null) return;
      var top = el.getBoundingClientRect().top - stageRect.top;
      if (top > 40) limit = Math.min(limit, top - 10);
    });
    return limit;
  }

  function contentTopLimit() {
    var stageRect = stage.getBoundingClientRect();
    var limit = 0;
    var nodes = root.querySelectorAll('.arena__top, .arena__tabs, .hud');
    Array.prototype.forEach.call(nodes, function (el) {
      if (el.classList.contains('arena__tabs') && !narrowQuery.matches) return;
      var rect = el.getBoundingClientRect();
      if (rect.height < 2) return;
      limit = Math.max(limit, rect.bottom - stageRect.top);
    });
    return limit + 8;
  }

  function layout() {
    var rect = stage.getBoundingClientRect();
    var vw = rect.width;
    var vh = rect.height;
    if (!vw || !vh) return;
    var narrow = narrowQuery.matches;
    var scale;
    var tx;
    var ty;
    var pick = root.querySelector('.arena__pick');
    var tools = root.querySelector('.arena__tools');
    var loadouts = root.querySelectorAll('[data-loadout]');
    if (!narrow) {
      scale = Math.max(vw / SRC_W, vh / SRC_H);
      tx = (vw - SRC_W * scale) / 2;
      ty = (vh - SRC_H * scale) / 2;
      if (pick) { pick.style.top = ''; pick.style.bottom = ''; }
      if (tools) {
        tools.style.top = '';
        tools.style.bottom = '';
        tools.style.left = '';
        tools.style.right = '';
      }
      Array.prototype.forEach.call(loadouts, function (panel) {
        panel.style.top = '';
        panel.style.bottom = '';
        panel.style.maxHeight = '';
      });
    } else {
      var margin = 22;
      var leftSrc = 430;
      var rightSrc = 1252 + 176;
      var clipTopSrc = 174;
      var pedestalSrc = 930;
      scale = (vw - margin * 2) / (rightSrc - leftSrc);
      tx = margin - leftSrc * scale;
      var safe = 10;
      var badgeGap = 10;
      var badgeW = Math.floor((vw - safe * 2 - badgeGap) / 2);
      var huds = root.querySelectorAll('[data-hud]');
      Array.prototype.forEach.call(huds, function (hud) {
        hud.style.width = badgeW + 'px';
        hud.style.maxWidth = badgeW + 'px';
        hud.style.transform = 'none';
        hud.style.right = 'auto';
      });
      var hudH = huds.length ? huds[0].offsetHeight : 64;
      var pickH = pick ? pick.offsetHeight : 44;
      var toolsH = tools ? tools.offsetHeight : 34;
      var headerH = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--header')) || 64;
      var title = root.querySelector('.arena__title');
      var titleBottom = headerH + 28;
      if (title) titleBottom = Math.max(titleBottom, title.getBoundingClientRect().bottom - rect.top);
      var block = hudH + 8 + (pedestalSrc - clipTopSrc) * scale + 12 + pickH + 8 + toolsH;
      var availTop = titleBottom + 14;
      var hudTop;
      var pedestalBottom;
      if (locked) {
        var loadoutNeeded = 312;
        pedestalBottom = vh - loadoutNeeded - 8;
        ty = pedestalBottom - pedestalSrc * scale;
        var clipTopLocked = ty + clipTopSrc * scale;
        hudTop = clipTopLocked - hudH - 8;
        if (hudTop < availTop) {
          hudTop = availTop;
          ty = (hudTop + hudH + 8) - clipTopSrc * scale;
          pedestalBottom = ty + pedestalSrc * scale;
        }
      } else {
        var extra = Math.max(0, (vh - 16) - availTop - block);
        hudTop = availTop + extra * 0.5;
        ty = (hudTop + hudH + 8) - clipTopSrc * scale;
        pedestalBottom = ty + pedestalSrc * scale;
      }
      if (pick) {
        pick.style.top = Math.round(pedestalBottom + 12) + 'px';
        pick.style.bottom = 'auto';
      }
      if (tools) {
        if (locked) {
          tools.style.top = '';
          tools.style.bottom = '';
          tools.style.left = '';
          tools.style.right = '';
        } else {
          tools.style.top = Math.round(pedestalBottom + 12 + pickH + 8) + 'px';
          tools.style.bottom = 'auto';
          tools.style.left = '10px';
          tools.style.right = '10px';
        }
      }
      Array.prototype.forEach.call(loadouts, function (panel) {
        if (panel.hasAttribute('hidden')) {
          panel.style.top = '';
          panel.style.bottom = '';
          panel.style.maxHeight = '';
          return;
        }
        var panelTop = pedestalBottom + 10;
        panel.style.top = Math.round(panelTop) + 'px';
        panel.style.bottom = 'auto';
        panel.style.maxHeight = Math.max(140, vh - panelTop - 12) + 'px';
      });
      root._arcadeHudTop = hudTop;
      root._arcadeBadgeW = badgeW;
    }
    root.classList.toggle('is-narrow', narrow);
    plate.style.transform = 'translate(' + tx.toFixed(2) + 'px,' + ty.toFixed(2) + 'px) scale(' + scale.toFixed(5) + ')';
    var stageRect = stage.getBoundingClientRect();
    fighterEls().forEach(function (fighter) {
      var id = fighter.getAttribute('data-fighter');
      var footX = parseFloat(fighter.getAttribute('data-foot-x')) || 0.5;
      var footY = parseFloat(fighter.getAttribute('data-foot-y')) || 0.992;
      var r = fighter.getBoundingClientRect();
      anchors[id] = {
        x: r.left - stageRect.left + r.width * footX,
        y: r.top - stageRect.top + r.height * footY
      };
      var hud = root.querySelector('[data-hud="' + id + '"]');
      if (!hud) return;
      if (!narrow) {
        hud.style.width = '';
        hud.style.maxWidth = '';
        hud.style.transform = '';
        hud.style.right = '';
        var cx = r.left - stageRect.left + r.width / 2;
        var headerHDesktop = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--header')) || 72;
        var top = r.top - stageRect.top - hud.offsetHeight - 8;
        if (top < headerHDesktop + 8) top = headerHDesktop + 8;
        hud.style.left = cx.toFixed(2) + 'px';
        hud.style.top = top.toFixed(2) + 'px';
        return;
      }
      var safe = 10;
      var badgeWNow = root._arcadeBadgeW || Math.floor((vw - 30) / 2);
      hud.style.width = badgeWNow + 'px';
      hud.style.maxWidth = badgeWNow + 'px';
      hud.style.transform = 'none';
      hud.style.right = 'auto';
      hud.style.left = (id === 'p2' ? (vw - safe - badgeWNow) : safe).toFixed(2) + 'px';
      hud.style.top = (root._arcadeHudTop || 120).toFixed(2) + 'px';
    });
    resizeCanvas();
  }

  function spawnBurst(id, count, speed) {
    var origin = anchors[id];
    var palette = id === 'p2' ? PINK : CYAN;
    for (var i = 0; i < count; i++) {
      var angle = Math.random() * Math.PI * 2;
      var vel = (speed || 220) * (0.35 + Math.random());
      particles.push({
        x: origin.x + (Math.random() - 0.5) * 24,
        y: origin.y + (Math.random() - 0.5) * 12,
        vx: Math.cos(angle) * vel,
        vy: Math.sin(angle) * vel * 0.72 - 90,
        size: 4 + Math.random() * 8,
        life: 0.7 + Math.random() * 1.05,
        age: 0,
        palette: palette,
        spin: (Math.random() - 0.5) * 2.4,
        rise: false
      });
    }
  }

  function spawnSpark(id) {
    var origin = anchors[id];
    particles.push({
      x: origin.x + (Math.random() - 0.5) * 46,
      y: origin.y + (Math.random() - 0.2) * 8,
      vx: (Math.random() - 0.5) * 18,
      vy: -28 - Math.random() * 70,
      size: 3 + Math.random() * 4,
      life: 0.9 + Math.random() * 0.8,
      age: 0,
      palette: id === 'p2' ? PINK : CYAN,
      spin: (Math.random() - 0.5) * 1.2,
      rise: true
    });
  }

  function drawVoxel(p, alpha) {
    var s = Math.max(2, Math.round(p.size));
    var x = Math.round(p.x);
    var y = Math.round(p.y);
    var z = Math.round(s * 0.42);
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.moveTo(x, y - z);
    ctx.lineTo(x + s, y - z * 0.35);
    ctx.lineTo(x, y + z * 0.2);
    ctx.lineTo(x - s, y - z * 0.35);
    ctx.closePath();
    ctx.fillStyle = p.palette[0];
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x - s, y - z * 0.35);
    ctx.lineTo(x, y + z * 0.2);
    ctx.lineTo(x, y + z * 0.2 + s);
    ctx.lineTo(x - s, y - z * 0.35 + s);
    ctx.closePath();
    ctx.fillStyle = p.palette[1];
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x + s, y - z * 0.35);
    ctx.lineTo(x, y + z * 0.2);
    ctx.lineTo(x, y + z * 0.2 + s);
    ctx.lineTo(x + s, y - z * 0.35 + s);
    ctx.closePath();
    ctx.fillStyle = p.palette[2];
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  function tick(now) {
    var dt = last ? Math.min(0.034, (now - last) / 1000) : 0.016;
    last = now;
    ctx.setTransform(canvas.width / cssW, 0, 0, canvas.height / cssH, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);

    if (!reduced && root.getAttribute('data-phase') === 'live') {
      var ids = hot ? [hot] : ['p1', 'p2'];
      ids.forEach(function (id) {
        if (Math.random() < 0.55) spawnSpark(id);
      });
    }

    var next = [];
    for (var i = 0; i < particles.length; i++) {
      var p = particles[i];
      p.age += dt;
      if (p.age >= p.life) continue;
      p.vy += (p.rise ? 18 : 70) * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.985;
      var alpha = 1 - p.age / p.life;
      alpha = alpha * alpha;
      if (alpha > 0.02) drawVoxel(p, Math.min(1, alpha * 1.15));
      next.push(p);
    }
    if (next.length > 260) next = next.slice(next.length - 260);
    particles = next;
    raf = window.requestAnimationFrame(tick);
  }

  function startLoop() {
    if (raf || reduced) return;
    raf = window.requestAnimationFrame(tick);
  }

  function syncSkipLabel() {
    if (!replayBtn) return;
    var live = root.getAttribute('data-phase') === 'live';
    var skip = replayBtn.getAttribute('data-label-skip') || "PASSER L'INTRO";
    var again = replayBtn.getAttribute('data-label-replay') || "REJOUER L'INTRO";
    replayBtn.textContent = live ? again : skip;
  }

  function handoff() {
    if (root.getAttribute('data-phase') === 'live') return;
    suppressTime = false;
    root.setAttribute('data-phase', 'live');
    root.setAttribute('data-ready', '1');
    ready = true;
    syncSkipLabel();
    layout();
    startLoop();
    if (video) {
      window.setTimeout(function () {
        if (root.getAttribute('data-phase') === 'live') video.pause();
      }, 280);
    }
  }

  function onVideoTime() {
    if (suppressTime || reduced || !video) return;
    var t = video.currentTime || 0;
    if (t >= 4 && root.getAttribute('data-phase') === 'cinema') {
      root.setAttribute('data-phase', 'reveal');
      syncSkipLabel();
      if (video.muted) playLock();
    }
    if (t >= 5.75 && root.getAttribute('data-phase') !== 'live') handoff();
  }

  function playFromStart() {
    if (reduced || !video) {
      handoff();
      return;
    }
    suppressTime = true;
    particles = [];
    root.setAttribute('data-phase', 'cinema');
    syncSkipLabel();
    layout();
    video.muted = !soundOn;
    var begin = function () {
      var release = function () {
        suppressTime = false;
        onVideoTime();
      };
      try { video.pause(); } catch (err) { /* already idle */ }
      try {
        if (video.currentTime > 0.05) {
          video.addEventListener('seeked', function onSeek() {
            video.removeEventListener('seeked', onSeek);
            release();
          });
          video.currentTime = 0;
        } else {
          release();
        }
      } catch (err) {
        release();
      }
      var pending = video.play();
      if (pending && pending.catch) {
        pending.catch(function () {
          video.muted = true;
          var retry = video.play();
          if (retry && retry.catch) retry.catch(function () { handoff(); });
        });
      }
    };
    if (video.readyState >= 1) begin();
    else video.addEventListener('loadeddata', begin, { once: true });
  }

  function paintHot() {
    root.setAttribute('data-hot', hot || '');
    var huds = root.querySelectorAll('[data-hud]');
    Array.prototype.forEach.call(huds, function (hud) {
      hud.classList.toggle('is-hot', hud.getAttribute('data-hud') === hot);
    });
    var tabs = root.querySelectorAll('[data-arcade-tab]');
    Array.prototype.forEach.call(tabs, function (tab) {
      var on = tab.getAttribute('data-arcade-tab') === hot;
      tab.classList.toggle('is-on', on);
      tab.setAttribute('aria-selected', on ? 'true' : 'false');
    });
  }

  function setHot(id, play) {
    if (id === hot) return;
    hot = id;
    paintHot();
    if (play && id) playHover(id);
  }

  function syncBuy(id) {
    var handle = playerMeta(id).key;
    var input = document.querySelector('[data-product-buy] input[data-handle="' + handle + '"]');
    if (!input) return;
    input.checked = true;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function showLoadout(id) {
    var panels = root.querySelectorAll('[data-loadout]');
    Array.prototype.forEach.call(panels, function (panel) {
      if (panel.getAttribute('data-loadout') === id) panel.removeAttribute('hidden');
      else panel.setAttribute('hidden', '');
    });
  }

  function lock(id) {
    if (!id) return;
    var changed = locked !== id;
    locked = id;
    hot = id;
    root.setAttribute('data-locked', id);
    paintHot();
    showLoadout(id);
    syncBuy(id);
    layout();
    if (changed) playLock();
  }

  function arenaEngaged() {
    var rect = root.getBoundingClientRect();
    return rect.top < window.innerHeight * 0.45 && rect.bottom > window.innerHeight * 0.5;
  }

  fighterEls().forEach(function (fighter) {
    var id = fighter.getAttribute('data-fighter');
    fighter.addEventListener('pointerenter', function () { setHot(id, true); });
    fighter.addEventListener('pointerleave', function (event) {
      var next = event.relatedTarget && event.relatedTarget.closest
        ? event.relatedTarget.closest('[data-fighter]')
        : null;
      if (next) return;
      setHot(locked, false);
    });
    fighter.addEventListener('click', function () { lock(id); });
  });

  root.querySelectorAll('[data-lock]').forEach(function (btn) {
    if (btn.hasAttribute('data-fighter')) return;
    btn.addEventListener('click', function () {
      lock(btn.getAttribute('data-lock'));
    });
  });

  root.querySelectorAll('[data-arcade-tab]').forEach(function (tab) {
    tab.addEventListener('click', function () {
      var id = tab.getAttribute('data-arcade-tab');
      if (hot === id) lock(id);
      else setHot(id, true);
    });
  });

  if (replayBtn) {
    replayBtn.addEventListener('click', function () {
      if (root.getAttribute('data-phase') === 'live') playFromStart();
      else handoff();
    });
  }

  var soundBtn = root.querySelector('[data-sound]');
  if (soundBtn) {
    soundBtn.addEventListener('click', function () {
      soundOn = !soundOn;
      soundBtn.textContent = soundOn ? 'SON ON' : 'SON OFF';
      soundBtn.setAttribute('aria-pressed', soundOn ? 'true' : 'false');
      if (video) video.muted = !soundOn;
      if (soundOn) playHover('p1');
    });
  }

  if (video) {
    video.addEventListener('timeupdate', onVideoTime);
    video.addEventListener('ended', handoff);
    video.addEventListener('error', function () { handoff(); });
  }

  root.querySelectorAll('[data-arcade-add]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var id = btn.getAttribute('data-arcade-add');
      var meta = playerMeta(id);
      var panel = root.querySelector('[data-loadout="' + id + '"]');
      var status = panel ? panel.querySelector('[data-status]') : null;
      if (status) status.textContent = '';
      if (!window.HaircutCart) return;
      var preview = document.body.dataset.preview === 'true';
      var done = function () { window.HaircutCart.open(); };
      var fail = function (err) {
        if (status) status.textContent = err && err.message ? err.message : 'Ajout impossible.';
      };
      if (preview) {
        window.HaircutCart.addPreview({
          key: meta.key,
          title: meta.title,
          subtitle: meta.role,
          image: meta.image,
          priceLabel: meta.price
        }, 1).then(done).catch(fail);
        return;
      }
      if (!/^\d+$/.test(meta.variant)) {
        if (status) status.textContent = 'Associez un produit Shopify pour activer l’achat.';
        return;
      }
      window.HaircutCart.addShopify(meta.variant, 1).then(done).catch(fail);
    });
  });

  var packBtn = root.querySelector('[data-arcade-pack]');
  if (packBtn) {
    packBtn.addEventListener('click', function () {
      var input = document.querySelector('[data-product-buy] input[data-handle="pack-duo"]');
      if (input) {
        input.checked = true;
        input.dispatchEvent(new Event('change', { bubbles: true }));
      }
      var target = document.getElementById('produit');
      if (target) target.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
    });
  }

  root.querySelectorAll('[data-arcade-inspect]').forEach(function (link) {
    link.addEventListener('click', function (event) {
      var target = document.getElementById('inspection');
      if (!target) return;
      event.preventDefault();
      target.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
    });
  });

  document.addEventListener('keydown', function (event) {
    if (!arenaEngaged()) return;
    if (event.target && event.target.closest && event.target.closest('input, textarea, select')) return;
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      setHot('p1', true);
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      setHot('p2', true);
    } else if (event.key === 'Enter' && !event.repeat) {
      if (event.target && event.target.closest && event.target.closest('button, a')) return;
      if (!hot) return;
      event.preventDefault();
      lock(hot);
    }
  });

  window.__HAIRCUT_ARCADE = {
    get phase() { return root.getAttribute('data-phase'); },
    get hot() { return hot; },
    get locked() { return locked; },
    get anchors() { return anchors; },
    lock: lock,
    replay: playFromStart,
    skip: handoff,
    layout: layout
  };

  fighterEls().forEach(function (fighter) {
    var img = fighter.querySelector('img');
    if (!img || img.complete) return;
    img.addEventListener('load', layout);
  });

  paintHot();
  syncSkipLabel();
  if (reduced) handoff();
  else playFromStart();
  window.addEventListener('resize', layout);
  if (window.ResizeObserver) {
    var observer = new ResizeObserver(function () { layout(); });
    observer.observe(stage);
  }
  if (narrowQuery.addEventListener) narrowQuery.addEventListener('change', layout);
  else if (narrowQuery.addListener) narrowQuery.addListener(layout);

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      if (raf) window.cancelAnimationFrame(raf);
      raf = 0;
      last = 0;
    } else if (!reduced && ready) {
      startLoop();
    }
  });
})();
