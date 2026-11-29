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

const frameStatuses = [];
for (let i = 1; i <= 121; i++) {
  const name = 'frame_' + String(i).padStart(3, '0') + '.webp';
  const res = await fetch(base + '/assets/' + name);
  frameStatuses.push(res.status);
  if (res.status !== 200) fail(name + ' HTTP ' + res.status);
}
if (frameStatuses.every((status) => status === 200)) ok('121 frames HTTP 200');

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--hide-scrollbars']
});

async function settle(page, progress, minFrame, maxFrame) {
  await page.evaluate((p) => {
    const track = document.querySelector('[data-hero-track]');
    const scrollable = track.offsetHeight - window.innerHeight;
    window.scrollTo(0, Math.max(0, scrollable * p));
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

await desktop.evaluate(() => document.getElementById('produit').scrollIntoView({ block: 'center' }));
await desktop.click('[data-add]');
await desktop.waitForSelector('.drawer.is-open');
await desktop.click('.drawer [data-line-qty="1"]');
await desktop.waitForTimeout(150);
const qty = await desktop.locator('.line .stepper span').innerText();
if (qty.trim() !== '2') fail('cart qty ' + qty);
else ok('cart quantity 2');
await shot(desktop, 'desktop_cart_drawer.png');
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
  window.scrollTo(0, track.offsetHeight + 40);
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
