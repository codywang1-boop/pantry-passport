// Runs the app page in Chrome's and Safari's engines with a pretend iPhone behind it.
//   npm test                          Chrome's engine (GitHub)
//   ENGINES=chromium,webkit npm test  both
//   PLAYWRIGHT=file:///.../index.mjs  use a Playwright that is already on this PC
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { join, dirname, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
const playwright = await import(process.env.PLAYWRIGHT || 'playwright');

const root = join(dirname(fileURLToPath(import.meta.url)), '..'), www = join(root, 'www');
const types = { html: 'text/html', js: 'text/javascript', json: 'application/json', png: 'image/png' };
const SHOTS = process.env.SHOTS;
let server, base;
before(async () => {
  if (SHOTS) await mkdir(SHOTS, { recursive: true });
  server = http.createServer(async (q, r) => {
    const f = normalize(new URL(q.url, 'http://x').pathname).slice(1) || 'index.html';
    try { const b = await readFile(join(www, f)); r.setHeader('content-type', types[f.split('.').pop()] || 'application/octet-stream'); r.end(b); }
    catch { r.statusCode = 404; r.end(); }
  }).listen(0);
  base = `http://localhost:${server.address().port}/`;
});
after(() => server?.close());

function fakeIphone(opts) {
  if (window.top !== window) return;
  window.calls = []; window.fire = {};
  const real = { addListener: (e, f) => { fire[e] = f; }, cameraState: async () => ({ camera: opts.camera || 'granted' }) };
  const plugin = new Proxy(real, { get: (t, k) => k in t ? t[k] : (...a) => { calls.push([k, a[0]]); return Promise.resolve(); } });
  window.Capacitor = { isNativePlatform: () => true, Plugins: { PantryNativeIOS: plugin } };
}

const DISH = { name: 'Test Tomato Eggs', native: '', cuisine: 'Chinese', region: 'Home-style', why: 'Quick.', time: 10, diff: 'Easy', uses: ['egg', 'tomato'], missing: ['scallion'], ingredients: [{ item: 'egg', amount: '3' }, { item: 'tomato', amount: '2' }, { item: 'scallion', amount: '1' }], steps: ['Cook.'] };
const RECIPE = { name: 'Scanned Soup', native: '', cuisine: 'Chinese', region: '', time: 30, diff: 'Easy', ingredients: [{ item: 'chicken', amount: '1 lb' }], steps: ['Simmer.'], notes: '' };

for (const engine of (process.env.ENGINES || 'chromium').split(',')) {
  let browser;
  const T = (name, fn) => test(`${engine}: ${name}`, async () => { browser ??= await playwright[engine].launch(); await fn(); });
  after(() => browser?.close());

  async function open({ ctx, size = { width: 375, height: 667 }, native = true, flags, ai = 'ok', ...opts } = {}) {
    ctx ??= await browser.newContext({ viewport: size, hasTouch: true });
    const page = await ctx.newPage(), errors = [], asked = [];
    page.on('pageerror', e => errors.push(String(e)));
    if (native) await page.addInitScript(fakeIphone, opts);
    if (flags) await page.route('**/build-flags.js', r => r.fulfill({ contentType: 'text/javascript', body: 'window.__PANTRY_TEST_PRO = true;' }));
    await page.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
    await page.route(/workers\.dev/, r => {
      const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
      if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 200, headers });
      const b = JSON.parse(r.request().postData()); asked.push(b);
      if (ai !== 'ok') return r.fulfill({ status: ai, headers, json: { error: 'x' } });
      const out = /fridge, pantry/.test(b.prompt) ? { ingredients: ['egg', 'tomato'] } : /ONE recipe/.test(b.prompt) ? RECIPE : { dishes: [DISH] };
      return r.fulfill({ headers, json: { text: '```json\n' + JSON.stringify(out) + '\n```' } });
    });
    await page.goto(base); await page.waitForFunction(() => document.getElementById('modeNote').textContent === '');
    return { page, ctx, errors, asked };
  }
  const shot = async (p, n) => SHOTS && await p.waitForTimeout(350) === undefined && p.screenshot({ path: join(SHOTS, `${engine}-${n}.png`) });
  const bill = (p, s) => p.evaluate(s => fire.billing({ ready: true, premium: false, pending: false, trialDays: 0, message: '', ...s }), s);
  const names = p => p.evaluate(() => calls.map(c => c[0]));
  const photo = () => readFile(join(www, 'icon-192.png')).then(buffer => ({ name: 'a.png', mimeType: 'image/png', buffer }));

  T('Premium: locked, App Store price and trial, bought, then ended', async () => {
    const { page, ctx, errors } = await open();
    await page.click('#openPrem');
    let text = await page.textContent('#paywall');
    assert.doesNotMatch(text, /Google|Android|\$|access code|undefined/); await shot(page, 'paywall-offline');
    await bill(page, { price: '4,99 €', trialDays: 14 });
    text = await page.textContent('#paywall');
    assert.match(text, /14 days free/); assert.match(text, /Then 4,99 € a month/); assert.match(text, /Settings app/); assert.match(text, /Privacy policy.*Terms of use/);
    await shot(page, 'paywall');
    await bill(page, { price: '4,99 €' });
    assert.match(await page.textContent('#buyPrem'), /Subscribe for 4,99 €\/month/);
    await page.click('#buyPrem'); assert.match(await page.textContent('#payStatus'), /the App Store/);
    await page.click('#restorePrem');
    const n = await names(page); assert.ok(n.includes('billingBuy') && n.includes('billingRestore'));
    await bill(page, { message: 'No active subscription found for this Apple Account.' });
    assert.match(await page.textContent('#payStatus'), /Apple Account/);
    await bill(page, { pending: true }); assert.match(await page.textContent('#payStatus'), /Waiting for approval/);
    await page.click('#closeSheet');
    await bill(page, {}); // coming back to the app must not open the offer again
    assert.equal(await page.evaluate(() => document.getElementById('overlay').classList.contains('open')), false);
    await bill(page, { premium: true });
    await page.click('#managePrem'); assert.ok((await names(page)).includes('manageSubscription'));
    await bill(page, {}); assert.equal(await page.locator('#openPrem').count(), 1);
    assert.deepEqual(errors, []); await ctx.close();
  });

  T('without Premium the photo buttons and AI show the offer; the recipe book is free', async () => {
    const { page, ctx, errors, asked } = await open();
    for (const [tab, id] of [['cook', 'cameraInput'], ['cook', 'photoInput'], ['mine', 'scanCamera'], ['mine', 'scanInput']]) {
      await page.click(`[data-view=${tab}]`);
      await page.locator(`label:has(#${id})`).click();
      assert.equal(await page.locator('.overlay.open #paywall').count(), 1, id);
      await page.click('#closeSheet');
    }
    await page.click('[data-view=cook]');
    await page.fill('#ingInput', 'eggs, tomatoes, rice'); await page.click('#addForm button'); await page.click('#goBtn');
    assert.match(await page.textContent('#results'), /Tomato & Egg Stir-fry/); assert.equal(asked.length, 0);
    await page.evaluate(() => { localStorage.setItem('pp_code_ok', CODE_HASH); }); await page.reload();
    assert.equal(await page.evaluate(() => isPremium()), false); // no unlock codes on iPhone
    assert.deepEqual(errors, []); await ctx.close();
  });

  T('main feature: photo, AI dishes, save, shopping list, reopen', async () => {
    let { page, ctx, errors, asked } = await open(); await bill(page, { premium: true });
    await page.setInputFiles('#photoInput', [await photo(), await photo()]); await page.click('#readTray');
    await page.waitForFunction(() => S.ings.includes('egg') && S.ings.includes('tomato'));
    assert.equal(asked[0].images.length, 2); assert.equal(asked[0].images[0].media_type, 'image/jpeg');
    await page.click('#goBtn'); await page.locator('.dish', { hasText: 'Test Tomato Eggs' }).click();
    await page.click('#saveBtn'); await page.click('#copyList');
    await page.waitForFunction(() => /copied/.test(document.getElementById('sheetStatus').textContent));
    assert.match((await page.evaluate(() => calls)).find(c => c[0] === 'copyText')[1].text, /scallion/);
    await shot(page, 'dish'); await page.click('#closeSheet');
    await page.click('[data-view=mine]'); await page.setInputFiles('#scanInput', await photo());
    await page.waitForFunction(() => document.getElementById('fName')?.value === 'Scanned Soup');
    await page.setInputFiles('#fPhoto', await photo()); await page.waitForSelector('#fPrev img'); await shot(page, 'form'); await page.click('#fSave');
    await page.waitForFunction(() => /Recipe added/.test(document.getElementById('mineStatus').textContent));
    assert.deepEqual(errors, []); await page.close();
    ({ page, errors } = await open({ ctx }));
    assert.match(await page.textContent('#chips'), /egg/); assert.match(await page.textContent('#savedList'), /Test Tomato Eggs/); assert.match(await page.textContent('#mineList'), /Scanned Soup/);
    assert.equal(await page.locator('#mineList img.thumb').count(), 1);
    assert.deepEqual(errors, []); await ctx.close();
  });

  T('AI server down: falls back to the recipe book', async () => {
    const { page, ctx, errors } = await open({ ai: 502 }); await bill(page, { premium: true });
    await page.fill('#ingInput', 'eggs, tomatoes'); await page.click('#goBtn');
    await page.waitForSelector('#results .dish'); assert.match(await page.textContent('#modeNote'), /built-in recipe book/);
    assert.deepEqual(errors, []); await ctx.close();
  });

  T('camera blocked: explains it; allowed: opens the camera', async () => {
    for (const camera of ['blocked', 'granted', 'ask']) {
      const { page, ctx, errors } = await open({ camera }); await bill(page, { premium: true });
      let opened = 0; page.on('filechooser', () => opened++);
      await page.locator('label:has(#cameraInput)').click(); await page.waitForTimeout(400);
      assert.equal(opened, camera === 'blocked' ? 0 : 1, camera);
      const text = await page.textContent('#photoStatus');
      if (camera === 'blocked') { assert.match(text, /Open the Settings app, find Pantry Passport/);
        const hidden = await page.evaluate(() => { const r = document.getElementById('photoStatus').getBoundingClientRect(), g = document.getElementById('goBtn').getBoundingClientRect(); return r.bottom > g.top || r.top < 0; });
        assert.equal(hidden, false, 'the Find dishes button covers the warning'); await shot(page, 'camera-blocked'); } else assert.equal(text, '');
      assert.deepEqual(errors, []); await ctx.close();
    }
  });

  T('a full phone says so instead of losing the recipe', async () => {
    const { page, ctx, errors } = await open();
    await page.evaluate(() => { let n = 1 << 20, i = 0; while (n > 8) { try { localStorage.setItem('fill' + i++, 'x'.repeat(n)); } catch { n >>= 1; } } });
    await page.click('[data-view=mine]'); await page.click('#newRecipe');
    await page.fill('#fName', 'Lost soup'); await page.fill('#fIngs', 'chicken'); await page.fill('#fSteps', 'Cook'); await page.click('#fSave');
    await page.waitForFunction(() => /Storage is full/.test(document.getElementById('fStatus')?.textContent || ''), null, { timeout: 3000 });
    assert.equal(await page.evaluate(() => mine.length), 0);
    assert.deepEqual(errors, []); await ctx.close();
  });

  T('fits small screens, no zoom when typing, no Android words', async () => {
    for (const size of [{ width: 320, height: 568 }, { width: 375, height: 667 }]) {
      const { page, ctx, errors } = await open({ size }); await shot(page, `home-${size.width}`);
      const wide = () => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      const words = [await page.innerText('body')];
      const spill = await page.evaluate(() => [...document.querySelectorAll('.card *')].filter(e => e.offsetParent && e.getBoundingClientRect().right > e.closest('.card').getBoundingClientRect().right + 1).map(e => e.className + ' ' + e.textContent.slice(0, 20)));
      assert.deepEqual(spill, [], 'runs off the card');
      assert.ok(await wide() <= 0, 'cook'); await page.click('#listAll'); assert.ok(await wide() <= 0, 'dishes'); await shot(page, `list-${size.width}`);
      await page.locator('#results .dish').first().click(); assert.ok(await wide() <= 0, 'sheet'); words.push(await page.innerText('body')); await page.click('#closeSheet');
      await page.click('[data-view=mine]'); await page.click('#newRecipe'); assert.ok(await wide() <= 0, 'form'); words.push(await page.innerText('body'));
      const small = await page.evaluate(() => [...document.querySelectorAll('input:not([type=file]):not([type=checkbox]),select,textarea')].filter(e => parseFloat(getComputedStyle(e).fontSize) < 16).map(e => e.id));
      assert.deepEqual(small, []); // iPhone zooms in on boxes with smaller text
      assert.doesNotMatch(words.join(' '), /google|android/i);
      assert.deepEqual(errors, []); await ctx.close();
    }
  });

  T('the simulator driver finishes both runs', async () => {
    const ctx = await browser.newContext({ viewport: { width: 375, height: 667 } });
    for (const phase of ['1', '2']) {
      const { page, errors, asked } = await open({ ctx }), log = [];
      page.on('console', m => log.push(m.text()));
      await bill(page, { ready: false, message: 'Premium isn’t available yet.' });
      await page.evaluate(() => { window.__SIM_PAUSE = 20; });
      await page.addScriptTag({ content: await readFile(join(root, 'scripts/sim-driver.js'), 'utf8') });
      for (let i = 0; i < 100 && !log.includes('SIMTEST done ' + phase); i++) await page.waitForTimeout(100);
      assert.ok(log.includes('SIMTEST done ' + phase), log.join('\n')); assert.deepEqual(log.filter(l => /FAIL/.test(l)), []);
      assert.equal(asked.length, 0); assert.deepEqual(errors, []); await page.close();
    }
    await ctx.close();
  });

  T('test build is unlocked; the website is unchanged', async () => {
    let o = await open({ flags: true }); assert.equal(await o.page.evaluate(() => isPremium()), true); assert.equal(await o.page.locator('#openPrem').count(), 0); await o.ctx.close();
    o = await open({ native: false }); assert.equal(await o.page.evaluate(() => typeof PantryNative), 'undefined');
    assert.equal(await o.page.isVisible('#premiumBar'), false); assert.equal(await o.page.evaluate(() => isPremium()), true);
    assert.deepEqual(o.errors, []); await o.ctx.close();
  });
}
