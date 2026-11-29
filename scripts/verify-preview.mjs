import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import path from 'node:path';

const base = process.env.PREVIEW_URL || 'http://127.0.0.1:4317';
const outDir = process.env.SHOT_DIR || '/opt/cursor/artifacts';
mkdirSync(outDir, { recursive: true });

const failures = [];
function fail(message) {
  failures.push(message);
  console.error('FAIL ' + message);
}
function ok(message) {
  console.log('OK   ' + message);
}

for (const asset of ['arena-bg.webp', 'player1-gemini.webp', 'player2-gemini-one.webp', 'spawn-intro.mp4', 'spawn-poster.webp', 'spawn-end.webp']) {
  const res = await fetch(base + '/assets/' + asset);
  if (res.status !== 200) fail(asset + ' HTTP ' + res.status);
  else ok(asset + ' HTTP 200');
}

const frameStatuses = [];
for (let i = 1; i <= 121; i++) {
  const name = 'frame_' + String(i).padStart(3, '0') + '.webp';
  const res = await fetch(base + '/assets/' + name);
  frameStatuses.push(res.status);
  if (res.status !== 200) fail(name + ' HTTP ' + res.status);
}
if (frameStatuses.every((status) => status === 200)) ok('121 frames HTTP 200');

const rangeRes = await fetch(base + '/assets/spawn-intro.mp4', { headers: { Range: 'bytes=0-1023' } });
const rangeType = rangeRes.headers.get('content-type') || '';
if ((rangeRes.status === 206 || rangeRes.status === 200) && /video\/mp4/i.test(rangeType)) {
  ok('spawn-intro.mp4 ' + rangeRes.status + ' ' + rangeType);
} else {
  fail('spawn-intro.mp4 range ' + rangeRes.status + ' ' + rangeType);
}

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--hide-scrollbars', '--autoplay-policy=no-user-gesture-required']
});

async function settle(page, progress, minFrame, maxFrame) {
  await page.evaluate((p) => {
    const track = document.querySelector('[data-hero-track]');
    const scrollable = track.offsetHeight - window.innerHeight;
    const top = track.getBoundingClientRect().top + window.scrollY;
    window.scrollTo(0, top + Math.max(0, scrollable * p));
  }, progress);
  const start = Date.now();
  let hero = null;
  while (Date.now() - start < 8000) {
    hero = await page.evaluate(() => window.__HAIRCUT_HERO && ({
      progress: window.__HAIRCUT_HERO.progress,
      frame: window.__HAIRCUT_HERO.frame,
      loaded: window.__HAIRCUT_HERO.loaded
    }));
    if (hero && Math.abs(hero.progress - progress) < 0.025 && hero.frame >= minFrame && hero.frame <= maxFrame) return hero;
    await page.waitForTimeout(80);
  }
  return hero;
}

async function shot(page, name) {
  const file = path.join(outDir, name);
  await page.screenshot({ path: file, fullPage: false });
  console.log('SHOT ' + file);
}

const consoleErrors = [];

async function audit(page, label) {
  const start = Date.now();
  let ready = false;
  while (Date.now() - start < 45000) {
    ready = await page.evaluate(() => Boolean(window.__HAIRCUT_HERO && window.__HAIRCUT_HERO.complete && window.__HAIRCUT_HERO.loaded >= 121));
    if (ready) break;
    await page.waitForTimeout(150);
  }
  if (!ready) fail(label + ' frames not fully loaded');
  else ok(label + ' preload complete');
}

const desktop = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
desktop.on('pageerror', (err) => consoleErrors.push('pageerror ' + err.message));
desktop.on('console', (msg) => {
  if (msg.type() === 'error') consoleErrors.push('console ' + msg.text());
});
await desktop.goto(base + '/', { waitUntil: 'domcontentloaded', timeout: 60000 });
await desktop.evaluate(() => document.fonts.ready);
await desktop.waitForFunction(() => {
  const video = document.querySelector('.arena-intro-video');
  const phase = document.querySelector('#arena').getAttribute('data-phase');
  return video && video.readyState >= 2 && phase === 'cinema' && video.currentTime > 0.15 && !video.seeking;
}, { timeout: 20000 });
await desktop.evaluate(() => new Promise((resolve) => {
  const video = document.querySelector('.arena-intro-video');
  video.pause();
  video.addEventListener('seeked', () => resolve(), { once: true });
  video.currentTime = 2.35;
}));
await desktop.waitForTimeout(150);
const meltHud = await desktop.evaluate(() => getComputedStyle(document.querySelector('.hud--p1')).visibility);
if (meltHud !== 'hidden') fail('HUD visible during voxel melt');
else ok('HUD hidden during melt');
await shot(desktop, 'intro_voxel_melt.png');
await desktop.evaluate(() => {
  const video = document.querySelector('.arena-intro-video');
  video.currentTime = 5.85;
});
await desktop.waitForFunction(() => document.querySelector('#arena').getAttribute('data-phase') === 'live', { timeout: 8000 });
await desktop.waitForFunction(() => {
  const imgs = Array.from(document.querySelectorAll('#arena .fighter img, #arena .arena__bg'));
  return imgs.length === 3 && imgs.every((img) => img.complete && img.naturalWidth > 0);
}, { timeout: 8000 });
const placed = await desktop.evaluate(() => {
  const bg = document.querySelector('.arena__bg').getBoundingClientRect();
  function box(sel, expect) {
    const r = document.querySelector(sel).getBoundingClientRect();
    return {
      x: (r.left - bg.left) / bg.width * 1920,
      y: (r.top - bg.top) / bg.height * 1080,
      h: r.height / bg.height * 1080,
      expect
    };
  }
  return {
    p1: box('[data-fighter="p1"]', { x: 430, y: 174, h: 646 }),
    p2: box('[data-fighter="p2"]', { x: 1252, y: 237, h: 584 })
  };
});
async function badgeStack(page) {
  return page.evaluate(() => {
    return Array.from(document.querySelectorAll('.player-badge')).map((badge) => {
      const pips = badge.querySelector('.hud__bar').getBoundingClientRect();
      const role = badge.querySelector('.hud__role').getBoundingClientRect();
      return {
        label: badge.querySelector('.hud__player').textContent.trim(),
        gap: role.top - pips.bottom
      };
    });
  });
}

async function bladeGap(page) {
  return page.evaluate(() => {
    const badge = document.querySelector('.hud--p1.player-badge, .hud--p1');
    const img = document.querySelector('[data-fighter="p1"] img');
    const badgeBox = badge.getBoundingClientRect();
    const blade = img.getBoundingClientRect();
    return blade.top - badgeBox.bottom;
  });
}

function closeTo(name, got) {
  const e = got.expect;
  const dx = Math.abs(got.x - e.x);
  const dy = Math.abs(got.y - e.y);
  const dh = Math.abs(got.h - e.h);
  const worst = Math.max(dx, dy, dh);
  if (worst > 2) fail(name + ' off spawn-end Δ' + worst.toFixed(2) + ' ' + JSON.stringify(got));
  else ok(name + ' handoff Δ ' + worst.toFixed(2) + 'px (x ' + dx.toFixed(2) + ', y ' + dy.toFixed(2) + ', h ' + dh.toFixed(2) + ')');
}
closeTo('desktop P1', placed.p1);
closeTo('desktop P2', placed.p2);
await shot(desktop, 'intro_handoff_select.png');
await shot(desktop, 'arcade_desktop_select.png');
await shot(desktop, 'polish_desktop_arena.png');
const desktopGap = await bladeGap(desktop);
if (desktopGap < 12) fail('desktop blade clearance ' + desktopGap.toFixed(1) + 'px');
else ok('desktop blade clearance ' + desktopGap.toFixed(1) + 'px');
for (const row of await badgeStack(desktop)) {
  if (row.gap < 2) fail('desktop ' + row.label + ' subtitle overlaps pips by ' + row.gap.toFixed(1) + 'px');
  else ok('desktop ' + row.label + ' subtitle gap ' + row.gap.toFixed(1) + 'px');
}
await desktop.click('[data-replay]');
await desktop.waitForFunction(() => {
  const video = document.querySelector('.arena-intro-video');
  const phase = document.querySelector('#arena').getAttribute('data-phase');
  return phase === 'cinema' && video && video.currentTime < 0.6 && video.muted === false;
}, { timeout: 8000 });
ok('replay restarts unmuted cinema');
await desktop.click('[data-replay]');
await desktop.waitForFunction(() => document.querySelector('#arena').getAttribute('data-phase') === 'live', { timeout: 8000 });
ok('PASSER L\'INTRO hands off');

const desktopAlign = await desktop.evaluate(() => {
  const stage = document.querySelector('[data-arcade-stage]').getBoundingClientRect();
  const anchors = window.__HAIRCUT_ARCADE.anchors;
  function foot(sel) {
    const el = document.querySelector(sel);
    const r = el.getBoundingClientRect();
    const fx = Number(el.getAttribute('data-foot-x'));
    const fy = Number(el.getAttribute('data-foot-y'));
    return {
      x: r.left - stage.left + r.width * fx,
      y: r.top - stage.top + r.height * fy,
      left: r.left - stage.left,
      right: r.right - stage.left,
      top: r.top,
      bottom: r.bottom,
      h: r.height,
      w: r.width
    };
  }
  const names = Array.from(document.querySelectorAll('.hud__name, .arena__title, .hud__player, .hud__role, .arena__pick .arcade-btn'));
  return {
    anchors,
    p1: foot('[data-fighter="p1"]'),
    p2: foot('[data-fighter="p2"]'),
    vw: stage.width,
    vh: stage.height,
    clipped: names.filter((n) => n.scrollWidth > n.clientWidth + 2).map((n) => n.textContent.trim())
  };
});
function near(a, b) { return Math.abs(a - b) <= 6; }
if (!near(desktopAlign.p1.x, desktopAlign.anchors.p1.x) || !near(desktopAlign.p1.y, desktopAlign.anchors.p1.y)) {
  fail('desktop P1 foot off pedestal ' + JSON.stringify(desktopAlign.p1) + ' anchor ' + JSON.stringify(desktopAlign.anchors.p1));
} else ok('desktop P1 grounded');
if (!near(desktopAlign.p2.x, desktopAlign.anchors.p2.x) || !near(desktopAlign.p2.y, desktopAlign.anchors.p2.y)) {
  fail('desktop P2 foot off pedestal ' + JSON.stringify(desktopAlign.p2));
} else ok('desktop P2 grounded');
if (desktopAlign.p1.left < -8 || desktopAlign.p2.right > desktopAlign.vw + 8 || desktopAlign.p1.h < 180 || desktopAlign.p2.h < 180) {
  fail('desktop fighters clipped or small ' + JSON.stringify({ p1: desktopAlign.p1, p2: desktopAlign.p2 }));
} else ok('desktop both fighters visible');
if (desktopAlign.clipped.length) fail('desktop HUD clipped ' + desktopAlign.clipped.join(' | '));
else ok('desktop HUD text fits');
await shot(desktop, 'arcade_desktop_select.png');

await desktop.click('[data-lock="p1"]:not([data-fighter])');
await desktop.waitForSelector('[data-loadout="p1"]:not([hidden])');
const p1Lock = await desktop.evaluate(() => ({
  locked: document.querySelector('#arena').getAttribute('data-locked'),
  copy: document.querySelector('[data-loadout="p1"] .loadout__copy').textContent,
  price: document.querySelector('[data-loadout="p1"] .loadout__price').textContent
}));
if (p1Lock.locked !== 'p1' || !/CLASSIC/.test(p1Lock.copy) || !/Tarif configuré sur Shopify/.test(p1Lock.price)) {
  fail('desktop P1 lock ' + JSON.stringify(p1Lock));
} else ok('desktop P1 locked');
const p1Cover = await desktop.evaluate(() => {
  const f = document.querySelector('[data-fighter="p1"]').getBoundingClientRect();
  const l = document.querySelector('[data-loadout="p1"]').getBoundingClientRect();
  const overlap = Math.max(0, Math.min(f.bottom, l.bottom) - Math.max(f.top, l.top));
  return overlap / f.height;
});
if (p1Cover > 0.12) fail('desktop loadout covers P1 ' + p1Cover);
else ok('desktop loadout clears P1');
await shot(desktop, 'arcade_desktop_p1_locked.png');
await desktop.waitForTimeout(520);
await shot(desktop, 'polish_desktop_p1_locked.png');
const desktopLockedGap = await bladeGap(desktop);
if (desktopLockedGap < 12) fail('desktop locked blade clearance ' + desktopLockedGap.toFixed(1) + 'px');
else ok('desktop locked blade clearance ' + desktopLockedGap.toFixed(1) + 'px');

await desktop.click('[data-fighter="p2"]');
await desktop.waitForSelector('[data-loadout="p2"]:not([hidden])');
const p2Lock = await desktop.evaluate(() => ({
  locked: document.querySelector('#arena').getAttribute('data-locked'),
  alt: document.querySelector('[data-fighter="p2"] img').alt,
  src: document.querySelector('[data-fighter="p2"] img').getAttribute('src'),
  copy: document.querySelector('[data-loadout="p2"] .loadout__copy').textContent
}));
if (p2Lock.locked !== 'p2' || !/player2-gemini-one/.test(p2Lock.src) || !/sans levier/.test(p2Lock.alt + p2Lock.copy)) {
  fail('desktop P2 lock ' + JSON.stringify(p2Lock));
} else ok('desktop P2 locked without side lever');
await shot(desktop, 'arcade_desktop_p2_locked.png');

await desktop.click('[data-loadout="p2"] [data-arcade-add]');
await desktop.waitForSelector('.drawer.is-open');
const arcadeCart = await desktop.locator('.line h3').innerText();
const arcadeCount = await desktop.locator('[data-cart-count]').first().innerText();
if (!/Gemini One/.test(arcadeCart) || arcadeCount.trim() !== '1') fail('arcade cart ' + arcadeCart + ' count ' + arcadeCount);
else ok('arcade cart Gemini One');
await desktop.click('.drawer [data-line-qty="1"]');
await desktop.waitForTimeout(150);
const arcadeQty = await desktop.locator('.line .stepper span').innerText();
if (arcadeQty.trim() !== '2') fail('arcade cart qty ' + arcadeQty);
else ok('arcade cart quantity 2');
await desktop.click('[data-line-remove]');
await desktop.waitForTimeout(200);
await desktop.click('.drawer__close');

await desktop.keyboard.press('ArrowLeft');
const hotLeft = await desktop.evaluate(() => document.querySelector('#arena').getAttribute('data-hot'));
if (hotLeft !== 'p1') fail('arrow left hot ' + hotLeft);
else ok('keyboard left selects P1');

await audit(desktop, 'desktop');

let hero = await settle(desktop, 0, 1, 2);
if (!hero || hero.frame !== 1) fail('desktop start frame ' + JSON.stringify(hero));
else ok('desktop frame 1');
const ink = await desktop.evaluate(() => {
  const canvas = document.querySelector('[data-hero-canvas]');
  const ctx = canvas.getContext('2d');
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  let n = 0;
  for (let i = 0; i < data.length; i += 32) {
    if (data[i] > 18 || data[i + 1] > 18 || data[i + 2] > 18) n += 1;
  }
  return n;
});
if (ink < 50) fail('desktop hero looks empty (' + ink + ')');
else ok('desktop hero has image detail (' + ink + ')');
await shot(desktop, 'desktop_hero_start.png');

hero = await settle(desktop, 0.45, 45, 70);
if (!hero) fail('desktop mid did not settle');
else ok('desktop mid frame ' + hero.frame);
await shot(desktop, 'desktop_hero_mid.png');

hero = await settle(desktop, 0.85, 95, 121);
if (!hero) fail('desktop macro did not settle');
else ok('desktop macro frame ' + hero.frame);
await shot(desktop, 'desktop_hero_macro.png');

await desktop.evaluate(() => document.getElementById('produit').scrollIntoView({ block: 'center' }));
await desktop.waitForTimeout(400);
const switched = await desktop.evaluate(() => {
  const one = document.querySelector('input[data-handle="gemini-one"]');
  one.checked = true;
  one.dispatchEvent(new Event('change', { bubbles: true }));
  const pack = document.querySelector('input[data-handle="pack-duo"]');
  pack.checked = true;
  pack.dispatchEvent(new Event('change', { bubbles: true }));
  return {
    title: document.querySelector('[data-product-title]').textContent,
    focus: document.querySelector('[data-variant-photo]').getAttribute('data-focus')
  };
});
if (switched.title !== 'Pack Duo' || switched.focus !== 'center') fail('variant switch ' + JSON.stringify(switched));
else ok('variant switch Pack Duo');
await desktop.evaluate(() => {
  const gemini = document.querySelector('input[data-handle="gemini"]');
  gemini.checked = true;
  gemini.dispatchEvent(new Event('change', { bubbles: true }));
});
await desktop.evaluate(() => document.querySelector('.duo-grid').scrollIntoView({ block: 'end' }));
await desktop.waitForTimeout(250);
await shot(desktop, 'desktop_duo_product.png');
await desktop.setViewportSize({ width: 1440, height: 1100 });
const sectionSpan = await desktop.evaluate(() => {
  const duo = document.getElementById('duo');
  const prod = document.getElementById('produit');
  return {
    top: duo.offsetTop,
    height: prod.offsetTop + prod.offsetHeight - duo.offsetTop
  };
});
await desktop.setViewportSize({ width: 1440, height: Math.min(Math.max(sectionSpan.height + 8, 1100), 3200) });
await desktop.evaluate(() => {
  const y = document.getElementById('duo').offsetTop;
  window.scrollTo(0, y);
});
await desktop.waitForTimeout(400);
await shot(desktop, 'polish_desktop_sections.png');
await desktop.setViewportSize({ width: 1440, height: 900 });

await desktop.evaluate(() => document.getElementById('produit').scrollIntoView({ block: 'center' }));
await desktop.click('[data-add]');
await desktop.waitForSelector('.drawer.is-open');
await desktop.click('.drawer [data-line-qty="1"]');
await desktop.waitForTimeout(150);
const qty = await desktop.locator('.line .stepper span').innerText();
if (qty.trim() !== '2') fail('cart qty ' + qty);
else ok('cart quantity 2');
await shot(desktop, 'desktop_cart_drawer.png');
await shot(desktop, 'polish_desktop_cart.png');
await desktop.click('[data-line-remove]');
await desktop.waitForTimeout(200);
const empty = await desktop.locator('.drawer__empty').count();
if (!empty) fail('cart did not empty');
else ok('cart remove');
await desktop.click('.drawer__close');

const menu = await desktop.locator('.burger');
await menu.click({ force: true }).catch(() => {});

const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const mobileErrors = [];
mobile.on('pageerror', (err) => mobileErrors.push(err.message));
mobile.on('console', (msg) => {
  if (msg.type() === 'error') mobileErrors.push(msg.text());
});
await mobile.goto(base + '/', { waitUntil: 'domcontentloaded', timeout: 60000 });
await mobile.waitForFunction(() => {
  const video = document.querySelector('.arena-intro-video');
  const phase = document.querySelector('#arena').getAttribute('data-phase');
  return video && video.readyState >= 2 && phase === 'cinema' && video.currentTime > 0.15 && !video.seeking;
}, { timeout: 20000 });
await mobile.evaluate(() => new Promise((resolve) => {
  const video = document.querySelector('.arena-intro-video');
  video.pause();
  video.addEventListener('seeked', () => resolve(), { once: true });
  video.currentTime = 2.35;
}));
await mobile.waitForTimeout(150);
await shot(mobile, 'intro_mobile.png');
await mobile.evaluate(() => { document.querySelector('.arena-intro-video').currentTime = 5.85; });
await mobile.waitForFunction(() => {
  const arena = document.querySelector('#arena');
  const imgs = Array.from(document.querySelectorAll('#arena .fighter img, #arena .arena__bg'));
  return arena && arena.getAttribute('data-phase') === 'live'
    && imgs.every((img) => img.complete && img.naturalWidth > 0);
}, { timeout: 15000 });
const mobileAlign = await mobile.evaluate(() => {
  const stage = document.querySelector('[data-arcade-stage]').getBoundingClientRect();
  const anchors = window.__HAIRCUT_ARCADE.anchors;
  function box(sel) {
    const el = document.querySelector(sel);
    const r = el.getBoundingClientRect();
    const fx = Number(el.getAttribute('data-foot-x'));
    const fy = Number(el.getAttribute('data-foot-y'));
    return {
      x: r.left - stage.left + r.width * fx,
      y: r.top - stage.top + r.height * fy,
      left: r.left,
      right: r.right,
      top: r.top,
      h: r.height,
      w: r.width
    };
  }
  const names = Array.from(document.querySelectorAll('.hud__name, .arena__title, .hud__role, .arena__pick .arcade-btn, .arena__tabs button'));
  return {
    anchors,
    p1: box('[data-fighter="p1"]'),
    p2: box('[data-fighter="p2"]'),
    vw: window.innerWidth,
    vh: window.innerHeight,
    clipped: names.filter((n) => n.scrollWidth > n.clientWidth + 2).map((n) => n.textContent.trim())
  };
});
if (Math.abs(mobileAlign.p1.x - mobileAlign.anchors.p1.x) > 8 || Math.abs(mobileAlign.p2.x - mobileAlign.anchors.p2.x) > 8) {
  fail('mobile feet off pedestals ' + JSON.stringify(mobileAlign));
} else ok('mobile fighters grounded');
if (mobileAlign.p1.left < 16 || mobileAlign.p2.right > mobileAlign.vw - 8 || mobileAlign.p1.h < 120 || mobileAlign.p2.h < 120) {
  fail('mobile fighters clipped or lever tight ' + JSON.stringify(mobileAlign));
} else ok('mobile both fighters framed, P1 left ' + Math.round(mobileAlign.p1.left) + 'px');
const mobilePlate = await mobile.evaluate(() => {
  const bg = document.querySelector('.arena__bg').getBoundingClientRect();
  function box(sel) {
    const el = document.querySelector(sel);
    const r = el.getBoundingClientRect();
    return {
      x: (r.left - bg.left) / bg.width * 1920,
      y: (r.top - bg.top) / bg.height * 1080,
      h: r.height / bg.height * 1080,
      expect: {
        x: Number(el.getAttribute('data-plate-x')),
        y: Number(el.getAttribute('data-plate-y')),
        h: Number(el.getAttribute('data-plate-h'))
      }
    };
  }
  return { p1: box('[data-fighter="p1"]'), p2: box('[data-fighter="p2"]') };
});
closeTo('mobile P1', mobilePlate.p1);
closeTo('mobile P2', mobilePlate.p2);
if (mobileAlign.clipped.length) fail('mobile HUD clipped ' + mobileAlign.clipped.join(' | '));
else ok('mobile HUD text fits');
const mobileChrome = await mobile.evaluate(() => {
  const badges = Array.from(document.querySelectorAll('.player-badge')).map((badge) => {
    const rect = badge.getBoundingClientRect();
    return {
      left: rect.left,
      right: rect.right,
      text: badge.innerText.replace(/\s+/g, ' ').trim(),
      overflow: badge.scrollWidth > badge.clientWidth + 1
    };
  });
  return {
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
    tabs: document.querySelectorAll('.arena__tabs button').length
      ? getComputedStyle(document.querySelector('.arena__tabs')).display
      : 'none',
    badges
  };
});
if (mobileChrome.scrollWidth > mobileChrome.innerWidth) {
  fail('mobile horizontal scroll ' + mobileChrome.scrollWidth + ' > ' + mobileChrome.innerWidth);
} else ok('mobile scrollWidth ' + mobileChrome.scrollWidth + ' <= ' + mobileChrome.innerWidth);
if (mobileChrome.tabs !== 'none') fail('mobile P1/P2 tabs still visible');
else ok('mobile duplicate tabs hidden');
mobileChrome.badges.forEach((badge) => {
  if (badge.left < 8 || badge.right > 382 || badge.overflow) {
    fail('mobile badge overflow ' + JSON.stringify(badge));
  } else ok('mobile badge in frame ' + badge.text + ' [' + badge.left.toFixed(1) + ', ' + badge.right.toFixed(1) + ']');
});
await shot(mobile, 'arcade_mobile_select.png');
await shot(mobile, 'polish_mobile_arena.png');
const mobileGap = await bladeGap(mobile);
if (mobileGap < 10) fail('mobile blade clearance ' + mobileGap.toFixed(1) + 'px');
else ok('mobile blade clearance ' + mobileGap.toFixed(1) + 'px');
for (const row of await badgeStack(mobile)) {
  if (row.gap < 2) fail('mobile ' + row.label + ' subtitle overlaps pips by ' + row.gap.toFixed(1) + 'px');
  else ok('mobile ' + row.label + ' subtitle gap ' + row.gap.toFixed(1) + 'px');
}
await mobile.tap('[data-lock="p1"]:not([data-fighter])');
await mobile.waitForSelector('[data-loadout="p1"]:not([hidden])');
await mobile.waitForTimeout(520);
await shot(mobile, 'polish_mobile_p1_locked.png');
const mobileLockedGap = await bladeGap(mobile);
if (mobileLockedGap < 10) fail('mobile locked blade clearance ' + mobileLockedGap.toFixed(1) + 'px');
else ok('mobile locked blade clearance ' + mobileLockedGap.toFixed(1) + 'px');
await mobile.tap('[data-loadout="p1"] [data-arcade-add]');
await mobile.waitForSelector('.drawer.is-open');
const mobileCart = await mobile.locator('.line h3').innerText();
if (!/Gemini/.test(mobileCart)) fail('mobile arcade cart ' + mobileCart);
else ok('mobile arcade cart ' + mobileCart);
await mobile.tap('[data-line-remove]');
await mobile.waitForTimeout(200);
await mobile.tap('.drawer__close');
await audit(mobile, 'mobile');
await mobile.click('[data-menu-open]');
const menuOpen = await mobile.locator('[data-menu]:not([hidden])').count();
if (!menuOpen) fail('mobile menu did not open');
else ok('mobile menu');
await mobile.click('[data-menu-close]');
hero = await settle(mobile, 0, 1, 3);
if (!hero || hero.frame > 3) fail('mobile start ' + JSON.stringify(hero));
else ok('mobile start frame ' + hero.frame);
await shot(mobile, 'mobile_hero_start.png');
hero = await settle(mobile, 0.85, 95, 121);
if (!hero) fail('mobile macro did not settle');
else ok('mobile macro frame ' + hero.frame);
await shot(mobile, 'mobile_hero_macro.png');

await mobile.evaluate(() => {
  const one = document.querySelector('input[data-handle="gemini-one"]');
  one.checked = true;
  one.dispatchEvent(new Event('change', { bubbles: true }));
  const track = document.querySelector('[data-hero-track]');
  window.scrollTo(0, track.offsetTop + track.offsetHeight + 40);
});
await mobile.waitForTimeout(400);
await mobile.click('[data-sticky-add]');
await mobile.waitForSelector('.drawer.is-open');
const mobileTitle = await mobile.locator('.line h3').innerText();
if (!/Gemini One/.test(mobileTitle)) fail('mobile add ' + mobileTitle);
else ok('mobile sticky add ' + mobileTitle);

await browser.close();

const errors = consoleErrors.concat(mobileErrors).filter((line) => !/favicon/i.test(line));
if (errors.length) fail('console errors:\n' + errors.join('\n'));
else ok('no console errors');

if (failures.length) {
  console.error('\n' + failures.length + ' failure(s)');
  process.exit(1);
}
console.log('\nVerification passed');
