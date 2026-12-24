import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { chromium, firefox, webkit } from 'playwright-core';
import sirv from 'sirv';

let browser, server, site, testHome;
before(async () => {
  const serve = sirv('build');
  server = createServer((request, response) => {
    if (!request.url.startsWith('/home/')) return response.writeHead(404).end();
    request.url = request.url.slice('/home'.length);
    serve(request, response);
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  site = 'http://127.0.0.1:' + server.address().port + '/home/';
  const engine = { firefox, webkit, chrome: chromium }[process.env.BROWSER_ENGINE || 'chrome'];
  const options = { timeout: 20000 };
  if (engine === chromium) options.channel = 'chrome';
  if (engine === firefox && process.platform === 'darwin') {
    // Isolate Firefox's application data as well as its Playwright profile.
    testHome = await mkdtemp(join(tmpdir(), 'portfolio-firefox-'));
    await mkdir(join(testHome, 'Library', 'Application Support'), { recursive: true });
    // macOS protects these folders from removal if the browser creates them.
    await mkdir(join(testHome, 'Documents'));
    await mkdir(join(testHome, 'Downloads'));
    options.env = { ...process.env, HOME: testHome, CFFIXED_USER_HOME: testHome };
  }
  browser = await engine.launch(options);
});
after(async () => {
  await browser?.close();
  server?.close();
  if (testHome) await rm(testHome, { recursive: true, force: true });
});

async function visit(t, options = {}, fragment = '') {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce', ...options,
  });
  // Only a real failure waits this long. A busy computer needs the room.
  page.setDefaultTimeout(15000);
  const issues = [];
  page.on('pageerror', error => issues.push(error.message));
  page.on('response', response => { if (response.status() >= 400) issues.push(response.url()); });
  await page.route('**/*', route => {
    if (route.request().url().startsWith(site)) return route.continue();
    issues.push(route.request().url());
    return route.abort();
  });
  t.after(async () => {
    await page.close();
    assert.deepEqual(issues, []);
  });
  await page.goto(site + fragment);
  if (options.javaScriptEnabled !== false) await page.evaluate(() => document.fonts.ready);
  return page;
}

test('arrows, links, keyboard, modal index and résumé download', async t => {
  const page = await visit(t);
  const active = id => page.waitForSelector('#' + id + '.active');
  await active('overview');
  await page.click('.intro .button');
  await active('ci');
  await page.click('.next');
  await active('database');
  await page.keyboard.press('ArrowRight');
  await active('staging');
  await page.click('.next');
  await active('deployment');
  await page.click('.next');
  await active('assets');
  await page.click('.previous');
  await active('deployment');
  await page.click('.header-row a[href="#ads"]');
  await active('ads');
  assert.equal(await page.locator('#ads .demo-controls button').count(), 3);
  await page.click('.open-index');
  assert.equal(await page.locator('dialog nav a').count(), await page.locator('.slide').count());
  assert.match(await page.locator('dialog a[href="#staging"]').innerText(), /5h 14m → 46m/);
  await page.click('dialog a[href="#cases"]');
  await active('cases');
  assert.equal(await page.locator('.header-row [aria-current]').getAttribute('href'), '#cases');
  assert.equal(await page.locator('dialog').isVisible(), false);
  await page.keyboard.press('ArrowRight');
  await active('principles');
  await page.keyboard.press('ArrowRight');
  await active('writing');
  await page.click('.header-row a[href="#overview"]');
  await page.click('.highlights [href="#scale"]');
  await active('scale');
  assert.equal(await page.locator('.header-row [aria-current]').getAttribute('href'), '#ci');
  await page.click('.header-row a[href="#experience"]');
  await active('experience');
  const [text] = await Promise.all([
    page.waitForEvent('download'), page.click('#experience a[href$=".txt"]'),
  ]);
  assert.equal(text.suggestedFilename(), 'Jovin-Angelico-Resume.txt');
  assert.equal(await readFile(await text.path(), 'utf8'), await readFile('build/' + text.suggestedFilename(), 'utf8'));
  await page.keyboard.press('End');
  await active('contact');
  await page.locator('.portrait img').evaluate(img => img.decode());
  await page.click('.next');
  await active('overview');
  assert.ok(await page.locator('.previous').isDisabled());
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('.intro [download]')]);
  assert.equal(download.suggestedFilename(), 'Jovin-Angelico-Resume.pdf');
  assert.equal(await download.failure(), null);
  assert.deepEqual(await readFile(await download.path()), await readFile('build/' + download.suggestedFilename()));
});

test('all slide links keep the URL, section count, chart captions and index in sync', async t => {
  const page = await visit(t);
  const ids = await page.locator('.slide').evaluateAll(slides => slides.map(s => s.id));
  assert.equal(await page.locator('#total').innerText(), String(ids.length));
  for (const [i, id] of ids.entries()) {
    const hash = '#' + id;
    await page.click('.progress [href="' + hash + '"]');
    await page.waitForSelector(hash + '.active');
    assert.equal(page.url(), site + hash);
    assert.equal(await page.locator('#number').innerText(), String(i + 1).padStart(2, '0'));
    for (const selector of ['dialog nav', '.progress']) {
      assert.equal(await page.locator(selector + ' [aria-current]').getAttribute('href'), hash);
    }
    const heading = page.locator(hash + ' :is(h1, h2)').first();
    const rect = await heading.boundingBox();
    assert.ok(rect.y >= await page.locator('.masthead').evaluate(el => el.offsetHeight) - 1, id);
    if (await page.locator(hash + ' figure').count()) {
      const caption = page.locator(hash + ' figure figcaption');
      assert.ok(await caption.isVisible(), id);
      assert.ok((await caption.innerText()).trim(), id);
    }
  }
  await page.goBack();
  await page.waitForSelector('#beyond.active');
  assert.equal(page.url(), site + '#beyond');
  await page.goForward();
  await page.waitForSelector('#contact.active');
  assert.equal(page.url(), site + '#contact');
});

async function aligned(page, id, edge = 'top') {
  await page.waitForFunction(({ id, edge }) => {
    const active = document.querySelector('.slide.active');
    if (!active || active.id !== id) return false;
    const top = document.querySelector('.masthead').getBoundingClientRect().bottom;
    const bottom = document.querySelector('.controls').getBoundingClientRect().top;
    const box = active.getBoundingClientRect();
    const offset = edge === 'top' ? box.top - top : box.bottom - bottom;
    return Math.abs(offset) <= 2 && box.top <= top + 2 && box.bottom >= bottom - 2;
  }, { id, edge });
}

test('a wheel step, a large scroll and trackpad momentum each turn a single slide', async t => {
  const page = await visit(t, { reducedMotion: 'no-preference' });
  await page.waitForSelector('html.ready');
  const originalHistory = await page.evaluate(() => history.length);
  await page.mouse.move(325, 364);
  await page.mouse.wheel(0, 100);
  await aligned(page, 'ci');
  // A quiet interval distinguishes a new gesture from the previous flick.
  await page.waitForTimeout(230);
  await page.mouse.wheel(0, 2500);
  await aligned(page, 'database');
  await page.waitForTimeout(230);
  for (const amount of [2, 8, 18, 66, 132, 88, 54, 23, 6, 1]) {
    await page.mouse.wheel(0, -amount);
  }
  await aligned(page, 'ci');
  await page.waitForTimeout(230);
  assert.equal(await page.locator('.slide.active').getAttribute('id'), 'ci');
  assert.equal(await page.evaluate(() => history.length), originalHistory);
  await page.click('.open-index');
  await page.hover('dialog nav a:first-child');
  await page.mouse.wheel(0, 400);
  await page.waitForFunction(() => document.querySelector('dialog').scrollTop > 0);
  await page.keyboard.press('Escape');
  await aligned(page, 'ci');
});

test('tall slides expose their last line before advancing and on the way back', async t => {
  const page = await visit(t, { viewport: { width: 800, height: 640 } }, '#ci');
  await aligned(page, 'ci');
  await page.mouse.move(155, 265);
  await page.mouse.wheel(0, 1500);
  await aligned(page, 'ci', 'bottom');
  await page.waitForTimeout(230);
  await page.mouse.wheel(0, 100);
  await aligned(page, 'database');
  await page.waitForTimeout(230);
  await page.mouse.wheel(0, -100);
  await aligned(page, 'ci', 'bottom');
  const untouched = await page.evaluate(() => [
    { deltaY: 100, ctrlKey: true }, { deltaY: 20, deltaX: 100 }, { deltaY: -100, shiftKey: true },
  ].every(options => window.dispatchEvent(new WheelEvent('wheel', { cancelable: true, ...options }))));
  assert.ok(untouched);
});

test('phones scroll freely while the slide buttons keep working', async t => {
  const page = await visit(t, { viewport: { width: 390, height: 844 } }, '#ci');
  await aligned(page, 'ci');
  const snap = () => page.evaluate(() => getComputedStyle(document.documentElement).scrollSnapType);
  for (const [width, height, expected] of [
    [390, 844, 'none'], [667, 375, 'none'], [844, 390, 'none'], [768, 1024, 'y mandatory'], [1440, 900, 'y mandatory'],
  ]) {
    await page.setViewportSize({ width, height });
    assert.equal(await snap(), expected, width + ' × ' + height);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => document.querySelector('#ci').scrollIntoView());
  const start = await page.evaluate(() => scrollY);
  await page.mouse.move(155, 265);
  await page.mouse.wheel(0, 137);
  await page.waitForFunction(y => Math.abs(scrollY - y - 137) <= 1, start);
  await page.waitForTimeout(300);
  assert.ok(Math.abs(await page.evaluate(() => scrollY) - start - 137) <= 1);
  await page.click('.next');
  await aligned(page, 'database');
});

test('printing exposes the same single-column reading order as the text download', async t => {
  const page = await visit(t, { colorScheme: 'dark' });
  await page.emulateMedia({ media: 'print' });
  await page.evaluate(() => document.fonts.ready);
  const normalize = value => value.replace(/^- /gm, '').replace(/\s+/g, ' ').trim();
  const plain = await readFile('build/Jovin-Angelico-Resume.txt', 'utf8');
  assert.equal(normalize(await page.locator('body').innerText()), normalize(plain));
  assert.ok(await page.locator('address').isVisible());
  assert.equal(await page.locator('#overview').evaluate(el => getComputedStyle(el).position), 'static');
  assert.equal(await page.locator('.controls').isVisible(), false);
});

test('mobile links, saved theme, email copy and menu focus', async t => {
  const page = await visit(t, {
    viewport: { width: 390, height: 844 }, hasTouch: true,
    isMobile: browser.browserType() !== firefox, colorScheme: 'dark',
  }, '#planning');
  await page.waitForSelector('#planning.active');
  const theme = () => page.locator('html').getAttribute('data-theme');
  assert.equal(await theme(), 'dark');
  const grid = () => page.evaluate(() => getComputedStyle(document.body, '::before').backgroundImage);
  const night = await grid();
  assert.match(night, /linear-gradient/);
  await page.tap('.theme');
  await page.reload();
  assert.equal(await theme(), 'light');
  assert.match(await grid(), /linear-gradient/);
  assert.notEqual(await grid(), night);
  await page.tap('.menu');
  await page.keyboard.press('Escape');
  assert.equal(await page.locator(':focus').getAttribute('aria-controls'), 'index');
  await page.tap('.header-contact');
  await page.waitForSelector('#contact.active');
  // Keep the user's real clipboard untouched.
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: text => { window.copiedText = text; } },
    });
  });
  await page.tap('.copy');
  assert.equal(await page.evaluate(() => window.copiedText), await page.locator('.email a').textContent());
  assert.equal(await page.locator('.copy-status').textContent(), 'Email copied');
  await page.evaluate(() => { navigator.clipboard.writeText = () => Promise.reject(); });
  await page.tap('.copy');
  assert.equal(await page.evaluate(() => getSelection().toString()), await page.locator('.email a').textContent());
  assert.equal(await page.locator('.copy-status').textContent(), 'Email selected for copying');
});

// Drive the same touch coordinates across engines, including desktop Firefox.
function swipe(page, selector, dx, dy) {
  return page.locator(selector).evaluate((element, { dx, dy }) => {
    const start = { clientX: 190, clientY: 310 };
    const end = { clientX: start.clientX + dx, clientY: start.clientY + dy };
    element.dispatchEvent(Object.assign(new Event('touchstart', { bubbles: true }), { touches: [start] }));
    element.dispatchEvent(Object.assign(new Event('touchend', { bubbles: true }), { changedTouches: [end] }));
  }, { dx, dy });
}

test('horizontal swipes navigate while vertical gestures and interactive elements are left alone', async t => {
  const page = await visit(t, { viewport: { width: 390, height: 844 }, hasTouch: true }, '#ci');
  await page.waitForSelector('#ci.active');
  await swipe(page, '#ci .narrative', -70, -180);
  await swipe(page, '.header-contact', -140, 5);
  assert.equal(page.url(), site + '#ci');
  await swipe(page, '#ci .narrative', -140, 5);
  await page.waitForSelector('#database.active');
  await swipe(page, '#database .narrative', 140, 5);
  await page.waitForSelector('#ci.active');
});

test('cover and story layouts keep controls clear and fit each desktop slide on screen', async t => {
  const page = await visit(t);
  for (const [width, height] of [[320, 568], [360, 740], [375, 812], [390, 844], [430, 932],
    [600, 840], [620, 840], [621, 840], [667, 375], [700, 840], [701, 840], [760, 1024],
    [761, 1024], [768, 1024], [920, 840], [921, 840], [960, 720], [961, 720], [1024, 768],
    [1080, 720], [1120, 720], [1121, 720], [1260, 768], [1261, 768], [1280, 720], [1280, 800],
    [1366, 768], [1400, 810], [1401, 810], [1440, 810], [1440, 821], [1440, 900], [1512, 982], [1536, 864], [1600, 900],
    [1680, 1050], [1681, 1050], [1728, 950], [1920, 1080], [2560, 1440]]) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const layout = await page.evaluate(() => ({
      overflow: [...document.querySelectorAll('body, .slide, .visual, .bar, .highlights a, .timeline, .intro, .contact-copy, .control-row, .case-link, .principles-list a, .essays a')]
        .filter(el => el.scrollWidth > el.clientWidth + 1).map(el => el.id || el.className),
      collisions: [...document.querySelectorAll('.header-row, .control-row, .head-actions')].flatMap(row => {
        const visible = [...row.children].filter(el => el.clientWidth);
        return visible.slice(1).filter((el, i) =>
          el.getBoundingClientRect().left < visible[i].getBoundingClientRect().right - 1
        ).map(el => el.className || el.tagName);
      }),
      iconOverlap: [...document.querySelectorAll('.highlights a')].filter(link => {
        const icon = link.querySelector('svg').getBoundingClientRect();
        const range = document.createRange();
        range.selectNodeContents(link.querySelector('.metric'));
        return icon.width && range.getBoundingClientRect().right > icon.left;
      }).map(link => link.hash),
      cover: document.querySelector('#overview').getBoundingClientRect().bottom,
      footer: document.querySelector('.controls').getBoundingClientRect().top,
      heights: Object.fromEntries([...document.querySelectorAll('.slide')].map(el => [el.id, el.offsetHeight])),
      available: window.innerHeight - document.querySelector('.masthead').offsetHeight -
        document.querySelector('.controls').offsetHeight,
    }));
    assert.deepEqual(layout.overflow, [], 'overflow at width ' + width);
    assert.deepEqual(layout.collisions, [], 'overlapping controls at width ' + width);
    assert.deepEqual(layout.iconOverlap, [], 'metric and icon overlap at width ' + width);
    if (width >= 961 && height >= 720) {
      for (const [id, slideHeight] of Object.entries(layout.heights)) {
        const extra = slideHeight - layout.available;
        assert.ok(extra <= 2, `${id} extends ${extra}px behind controls at ${width}×${height}`);
      }
    }
    if ((width >= 1024 && height >= 720) || (width <= 430 && height >= 812)) {
      const overlap = Math.round(layout.cover - layout.footer);
      assert.ok(overlap <= 1, `cover extends ${overlap}px behind controls at ${width}×${height}`);
    }
  }
});

test('disabled JavaScript leaves content, links and a static illustration', { timeout: 12000 }, async t => {
  const page = await visit(t, { javaScriptEnabled: false });
  assert.ok(await page.locator('.poster').isVisible());
  assert.equal(await page.locator('.poster').evaluate(img => img.naturalWidth), 880);
  assert.equal(await page.locator('.theme').isVisible(), false);
  assert.equal(await page.locator('.story:visible').count(), await page.locator('.story').count());
  assert.ok(await page.locator('#ads .pitch-view').isVisible());
  assert.equal(await page.locator('.demo-controls').isVisible(), false);
  assert.ok(await page.locator('#experience [href$=".txt"]').isVisible());
  await page.click('.highlights a[href="#scale"]');
  assert.equal(page.url(), site + '#scale');
  assert.ok(await page.locator('#scale').isVisible());
  assert.ok(await page.locator('.email a').isVisible());
  await page.click('#cases .case-link:first-child');
  await page.waitForSelector('.milestones');
  assert.equal(await page.locator('.theme').isVisible(), false);
  await page.click('.reader-head .back');
  await page.waitForURL(site + 'index.html#cases');
  assert.equal(page.url(), site + 'index.html#cases');
  await page.click('#writing .essays a:first-child');
  await page.waitForSelector('.retry-steps');
  await page.click('.lint-examples summary');
  assert.ok(await page.locator('.lint-examples details[open] p').isVisible());
  await page.goto(site + 'journal/');
  assert.equal(await page.locator('.entries section:visible').count(), 7);
  await page.check('.mark-study input');
  assert.ok(await page.locator('.mark-study input').isChecked());
  await page.click('#travel .travel-strip a');
  await page.waitForURL(site + 'journal/walk.jpg');
});

test('the journal supports direct links, keyboard controls and a return to the right slide', async t => {
  const page = await visit(t, {
    colorScheme: 'light', viewport: { width: 390, height: 844 }, deviceScaleFactor: 3,
  }, '#beyond');
  await aligned(page, 'beyond');
  await page.click('.theme');
  await page.click('.journal-gallery a[href$="#travel"]');
  await page.waitForSelector('#travel:target');
  assert.equal(await page.locator('html').getAttribute('data-theme'), 'dark');
  assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).scrollSnapType), 'none');
  await page.locator('.travel-photo img').evaluate(img => img.decode());
  await page.locator('.travel-strip').scrollIntoViewIfNeeded();
  const thumbnails = await page.locator('.travel-strip img').evaluateAll(images =>
    Promise.all(images.map(async img => {
      await img.decode();
      return img.currentSrc.split('/').pop();
    })));
  assert.deepEqual(thumbnails, ['walk-small.jpg', 'gateway-small.jpg', 'lake-small.jpg']);
  await page.click('.contents a[href="#workart"]');
  await page.waitForSelector('.contents [href="#workart"][aria-current]');
  const opacity = () => page.locator('.drawing').evaluate(el => getComputedStyle(el, '::after').opacity);
  assert.equal(await opacity(), '0');
  await page.focus('.mark-study input');
  await page.keyboard.press('Space');
  assert.equal(await opacity(), '1');
  await page.click('.reader-head .back');
  await aligned(page, 'beyond');
  await page.click('.next');
  await aligned(page, 'contact');
  await page.click('.contact-copy p a');
  await page.waitForSelector('#leadership:target');
  const portrait = page.locator('#leadership img');
  await portrait.evaluate(img => img.decode());
  assert.equal(await portrait.getAttribute('src'), './leadership.jpg');
  assert.ok(await portrait.evaluate(img => img.tabIndex < 0 && !img.closest('a, button, [role="link"], [role="button"]')));
  const leadershipURL = page.url();
  await portrait.click();
  assert.equal(page.url(), leadershipURL);
  assert.equal(await page.locator('.photo-viewer').isVisible(), false);
  await page.click('.reader-head .header-contact');
  await aligned(page, 'contact');
});

test('the Travel viewer supports keys, buttons, swipes and returning to the selected photo', async t => {
  const page = await visit(t, { hasTouch: true }, 'journal/#travel');
  const viewer = page.getByRole('dialog', { name: 'Travel photographs' });
  const photos = page.locator('#travel .photo-link');
  assert.equal(await photos.count(), 4);
  const checkPhoto = async index => {
    const image = viewer.locator('img');
    await image.evaluate(img => img.decode());
    assert.equal(await image.getAttribute('src'), await photos.nth(index).getAttribute('href'));
    assert.equal(await image.getAttribute('alt'), await photos.nth(index).locator('img').getAttribute('alt'));
    assert.equal(await viewer.locator('.mono').innerText(), (index + 1) + ' / 4');
    assert.ok(await viewer.evaluate(el => el.scrollWidth <= el.clientWidth &&
      el.getBoundingClientRect().bottom <= innerHeight));
  };
  await photos.first().focus();
  await page.keyboard.press('Enter');
  await checkPhoto(0);
  await page.keyboard.press('ArrowLeft');
  await checkPhoto(3);
  await page.keyboard.press('ArrowRight');
  await checkPhoto(0);
  await viewer.getByRole('button', { name: 'Next photo' }).click();
  await checkPhoto(1);
  await viewer.getByRole('button', { name: 'Previous photo' }).click();
  await checkPhoto(0);
  await page.keyboard.press('Escape');
  await viewer.waitFor({ state: 'hidden' });
  assert.ok(await photos.first().evaluate(link => link === document.activeElement));
  await page.setViewportSize({ width: 320, height: 568 });
  await photos.nth(2).tap();
  await checkPhoto(2);
  await swipe(page, '.photo-frame img', -70, 180);
  await checkPhoto(2);
  await swipe(page, '.photo-frame img', -140, 5);
  await checkPhoto(3);
  await page.setViewportSize({ width: 667, height: 375 });
  await swipe(page, '.photo-frame img', 140, 5);
  await checkPhoto(2);
  await viewer.getByRole('button', { name: 'Close photos' }).tap();
  await viewer.waitFor({ state: 'hidden' });
  assert.equal(page.url(), site + 'journal/#travel');
});

test('the live TV illustration responds to clicks and keyboard input at the original AI anchor', async t => {
  const page = await visit(t, {}, '#ai');
  await page.waitForSelector('#ads.active');
  const steps = page.locator('.demo-controls button');
  const caption = page.locator('.broadcast .chart-note');
  assert.match(await caption.innerText(), /channel logo/);
  await steps.nth(1).click();
  assert.equal(await steps.nth(1).getAttribute('aria-pressed'), 'true');
  assert.match(await caption.innerText(), /cue/);
  await page.keyboard.press('ArrowRight');
  assert.equal(await steps.nth(2).evaluate(el => el === document.activeElement), true);
  assert.equal(await page.locator('.slide.active').getAttribute('id'), 'ads');
  assert.equal(await page.locator('.broadcast').getAttribute('data-phase'), '2');
  assert.equal(await page.locator('.ad-sample').evaluate(el => getComputedStyle(el).opacity), '1');
  await page.keyboard.press('ArrowLeft');
  assert.equal(await page.locator('.broadcast').getAttribute('data-phase'), '1');
  await steps.first().focus();
  await page.keyboard.press('Enter');
  assert.equal(await page.locator('.broadcast').getAttribute('data-phase'), '0');
  assert.equal(await page.locator('.demo-controls [aria-pressed=true]').count(), 1);
  assert.equal(await page.locator('.ad-sample').evaluate(el => getComputedStyle(el).opacity), '0');
});

test('case studies support milestone links, the fee example, and a return to the deck', async t => {
  const page = await visit(t, { colorScheme: 'light' });
  await page.click('.intro .pitch a');
  await page.waitForSelector('.date-nav');
  await page.click('.theme');
  await page.click('.date-nav a:last-child');
  await page.waitForSelector('.date-nav a[aria-current]');
  assert.match(await page.locator('.milestones :target').innerText(), /20%/);
  await page.click('.contents a:last-of-type');
  await page.waitForSelector('.contents a:last-of-type[aria-current]');
  assert.equal(await page.locator('#lasting h2').isVisible(), true);
  await page.click('.article-end a:first-child');
  await page.waitForSelector('#cases.active');
  assert.equal(await page.locator('html').getAttribute('data-theme'), 'dark');
  await page.click('.case-link:nth-child(2)');
  await page.waitForSelector('#fee:enabled');
  await page.focus('#fee');
  await page.keyboard.press('End');
  assert.equal(await page.locator('#fee-value').innerText(), '650');
  assert.equal(await page.locator('#remaining').innerText(), '50');
  await page.keyboard.press('Home');
  assert.equal(await page.locator('#remaining').innerText(), '600');
  await page.click('.reader-head .back');
  await page.waitForSelector('#cases.active');
  await page.click('.case-link:nth-child(3)');
  await page.waitForSelector('.warning-grid');
  assert.equal(await page.locator('.warning-grid span').count(), 26);
  await page.click('.article-end a:last-child');
  await page.waitForSelector('.retry-steps');
  await page.click('.reader-head .header-contact');
  await page.waitForSelector('#contact.active');
});

test('the retry story explains each guardrail with keyboard-accessible examples', async t => {
  const page = await visit(t, { viewport: { width: 320, height: 640 } }, 'writing/automatic-retries.html#prevention');
  const rules = page.locator('.lint-examples details');
  assert.equal(await rules.count(), 7);
  for (const rule of await rules.all()) {
    await rule.locator('summary').focus();
    await page.keyboard.press('Enter');
    assert.ok(await rule.locator('p').isVisible());
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.keyboard.press('Space');
    assert.ok(await rule.locator('p').isHidden());
  }
});

const readingLinks = '.case-link, .essays a, .beyond-copy .button';

test('every article and its illustrations fit desktop, tablet and phone widths', async t => {
  const page = await visit(t);
  const articles = await page.locator(readingLinks).evaluateAll(links => links.map(el => el.href));
  assert.equal(new Set(articles).size, 9);
  for (const url of articles) {
    await page.goto(url);
    await page.evaluate(() => document.fonts.ready);
    for (const [width, height] of [[320, 568], [390, 844], [768, 1024], [1024, 768], [1440, 900]]) {
      await page.setViewportSize({ width, height });
      const issues = await page.evaluate(() => {
        const check = 'body, .reader-head, .headline, .illustration, .illustration-number, .milestones, .calculator, .retry-steps, .stage-times th, .stage-times td, .article-end, .signature-row, section, .journal-cover, .journal-end, .entries, .contents, .leadership-quote, .travel-strip';
        const overflow = [...document.querySelectorAll(check)]
          .filter(el => el.scrollWidth > el.clientWidth + 1)
          .map(el => el.className || el.id || el.tagName);
        for (const row of document.querySelectorAll('.chart-pair > div')) {
          const bar = getComputedStyle(row, '::after');
          const fraction = parseFloat(getComputedStyle(row).getPropertyValue('--fraction') || 100);
          if (bar.gridColumnStart !== '1' || Math.abs(parseFloat(bar.width) - row.clientWidth * fraction / 100) > 1) {
            overflow.push('misaligned comparison bar');
          }
        }
        return overflow;
      });
      assert.deepEqual(issues, [], url + ' at ' + width);
    }
  }
});

test('blocked storage and an unavailable canvas preserve navigation, theme switching and the cover', async t => {
  const page = await visit(t, { colorScheme: 'light' });
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
    Object.defineProperty(window, 'localStorage', { get() { throw new Error('Unavailable'); } });
  });
  await page.reload();
  await page.locator('.poster').evaluate(img => img.decode());
  assert.ok(await page.locator('.poster').isVisible());
  assert.equal(await page.locator('.motion').isVisible(), false);
  await page.click('.theme');
  assert.equal(await page.locator('html').getAttribute('data-theme'), 'dark');
  await page.click('.next');
  await page.waitForSelector('#ci.active');
});

test('pictures load only when they are about to be seen', async t => {
  const phone = { width: 390, height: 844 };
  for (const [options, expected] of [
    [{ colorScheme: 'light', viewport: phone }, ['day.webp']],
    [{ colorScheme: 'dark', viewport: phone }, ['night.webp']],
    [{ colorScheme: 'dark' }, []],
  ]) {
    const page = await visit(t, options);
    const pictures = [];
    page.on('response', response => { if (/\.(png|jpg|webp)$/.test(response.url())) pictures.push(response.url().split('/').pop()); });
    await page.reload();
    await page.waitForSelector('#knot.rendered');
    if (expected.length) await page.waitForFunction(name => [...document.images].some(img => img.currentSrc.endsWith(name) && img.naturalWidth), expected[0]);
    assert.deepEqual(pictures, expected);
    if (options.viewport) {
      await page.evaluate(() => document.querySelector('.portrait img').scrollIntoView());
      await page.waitForFunction(() => document.querySelector('.portrait img').naturalWidth);
    }
  }
});

test('motion preferences and playback controls', async t => {
  const page = await visit(t);
  await page.waitForSelector('#knot.rendered');
  assert.equal(await page.locator('.poster').count(), 0);
  assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior), 'auto');
  const frame = () => page.locator('canvas').evaluate(el => el.toDataURL());
  const first = await frame();
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  assert.ok(first === await frame(), 'reduced motion should hold still');
  await page.click('.motion');
  await page.waitForFunction(original => document.querySelector('canvas').toDataURL() !== original, first);
  await page.click('.motion');
  assert.equal(await page.locator('.motion').getAttribute('aria-label'), 'Play animation');
  const paused = await frame();
  const { x, y, width, height } = await page.locator('#knot').boundingBox();
  await page.mouse.move(x + width / 2, y + height / 2);
  await page.mouse.down();
  await page.mouse.move(x + width * .7, y + height * .6, { steps: 3 });
  await page.mouse.up();
  assert.ok(paused !== await frame(), 'dragging rotates the stopped loop');
  assert.equal(await page.locator('.motion').getAttribute('aria-label'), 'Play animation');
});

test('animated navigation reveals the chart and respects a changed motion preference', async t => {
  const page = await visit(t, { reducedMotion: 'no-preference' });
  await page.waitForSelector('#knot.rendered');
  assert.equal(await page.locator('.motion').getAttribute('aria-label'), 'Pause animation');
  await page.click('.intro .button');
  await page.waitForSelector('#ci.active');
  const chart = page.locator('#ci .display-number');
  assert.equal(await chart.evaluate(el => getComputedStyle(el).animationName), 'reveal-number');
  await chart.evaluate(el => Promise.all(el.getAnimations().map(animation => animation.finished)));
  assert.equal(await chart.evaluate(el => getComputedStyle(el).opacity), '1');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.waitForSelector('.motion.paused');
  assert.equal(await chart.evaluate(el => getComputedStyle(el).animationName), 'none');
});

for (const colorScheme of ['light', 'dark']) {
  test('accessibility on desktop and mobile in ' + colorScheme + ' mode', async t => {
    const page = await visit(t, { colorScheme });
    await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' });
    const check = () => page.evaluate(async () => {
      const results = await window.axe.run();
      return results.violations.map(v => [v.id, v.nodes.map(n => n.target.join(' '))]);
    });
    assert.deepEqual(await check(), []);
    await page.setViewportSize({ width: 390, height: 844 });
    assert.deepEqual(await check(), []);
    await page.click('.menu');
    assert.deepEqual(await check(), []);
    const articles = await page.locator(readingLinks).evaluateAll(links => links.map(el => el.href));
    for (const url of articles) {
      await page.goto(url);
      await page.evaluate(() => document.fonts.ready);
      await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' });
      assert.deepEqual(await check(), [], url + ' on mobile');
      if (url.endsWith('/journal/index.html')) {
        await page.click('.travel-photo a');
        assert.deepEqual(await check(), [], 'Travel photo viewer');
        await page.keyboard.press('Escape');
      }
      await page.setViewportSize({ width: 1280, height: 800 });
      assert.deepEqual(await check(), [], url + ' on desktop');
      await page.setViewportSize({ width: 390, height: 844 });
    }
  });
}

test('the bus invitation and photo viewer remain independent', async t => {
  const page = await visit(t, { viewport: { width: 390, height: 844 } }, 'journal/index.html#travel');
  assert.equal(await page.locator('#travel .photo-link').count(), 4);
  await page.click('.travel-photo .photo-link');
  await page.getByRole('dialog', { name: 'Travel photographs' }).waitFor();
  await page.keyboard.press('Escape');
  await page.getByRole('link', { name: 'Play Wait for Me!' }).click();
  await page.waitForURL(site + 'wait-for-me/index.html');
  await page.getByRole('link', { name: 'Back to Travel' }).click();
  await page.waitForSelector('#travel:target');
  assert.equal(await page.locator('#leadership a img').count(), 0);
});

test('the game starts, pauses, resumes and retries from the keyboard', async t => {
  const page = await visit(t, {}, 'wait-for-me/');
  const time = () => page.locator('#time').innerText();
  assert.equal(await page.locator('h1').count(), 1);
  await page.locator('#hold').focus();
  await page.keyboard.down('Space');
  await page.waitForFunction(() => document.querySelector('#time').textContent !== '0.00');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Resume' }).waitFor();
  const paused = await time();
  await page.keyboard.up('Space');
  await page.waitForTimeout(200);
  assert.equal(await time(), paused);
  await page.getByRole('button', { name: 'Resume' }).click();
  assert.equal(await time(), paused);
  // Holding through the whole arc is always a miss.
  await page.keyboard.down('Space');
  await page.getByRole('heading', { name: 'Wound right back.' }).waitFor();
  await page.keyboard.up('Space');
  await page.keyboard.press('r');
  assert.equal(await time(), '0.00');
  assert.equal(await page.locator('#panel').isVisible(), false);
});

test('Space still plays after clicking a setting', async t => {
  const page = await visit(t, {}, 'wait-for-me/');
  for (const control of ['#sound', '#tap', '.theme']) {
    await page.click(control);
    assert.equal(await page.evaluate(() => document.activeElement.id), 'hold', control);
  }
  await page.keyboard.press('Space');
  await page.waitForFunction(() => document.querySelector('#time').textContent !== '0.00');
  assert.equal(await page.locator('#sound').getAttribute('aria-pressed'), 'true');
});

// The world draws every frame, so these tests ask the page rather than wait.
// Its clock slows down with the frame rate, so anything that takes time gets plenty.
const patient = { timeout: 60000 };
const tour = (page, code) => page.evaluate('(() => { const { me, map, store, targets, ui } = WorldTour.tour; ' + code + ' })()');
const saved = page => page.evaluate(() => JSON.parse(localStorage.getItem('world-tour:v1')));
// A dialog tells the page that it has closed a moment after the click that closed it.
const backInTheWorld = page => page.waitForFunction(() => WorldTour.tour.store.state.welcomed && document.activeElement.id === 'stage');
async function skipWelcome(page) {
  await page.getByRole('button', { name: 'Skip and wander' }).click();
  await backInTheWorld(page);
}

test('a first visit is welcomed, and progress survives a reload', async t => {
  const page = await visit(t, { reducedMotion: 'no-preference' }, 'world/');
  await page.getByRole('heading', { name: 'Welcome, explorer.' }).waitFor();
  await page.getByRole('button', { name: 'Show me around' }).click();
  for (let i = 0; i < 5; i++) await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('button', { name: 'Start exploring' }).click();
  await backInTheWorld(page);
  await page.keyboard.down('d');
  await page.waitForFunction(() => WorldTour.tour.store.state.steps);
  await page.keyboard.up('d');
  await page.getByRole('region', { name: 'Origin Plaza' }).waitFor();
  assert.deepEqual((await saved(page)).badges, ['first-steps']);
  await page.reload();
  assert.equal(await page.locator('#welcome').isVisible(), false);
  assert.ok((await saved(page)).seen.includes('spot:overview'));
});

test('E at the arcade cabinet opens Wait for Me!', async t => {
  const page = await visit(t, {}, 'world/');
  await skipWelcome(page);
  await tour(page, "const { x, y } = targets.find(({ kind }) => kind === 'page'); Object.assign(me, map.nearest(x + 3, y)); WorldTour.tour.walkTo(map.nearest(x + 1, y));");
  await page.waitForFunction(() => !WorldTour.tour.me.path);
  await page.keyboard.press('e');
  await page.waitForURL(site + 'wait-for-me/index.html');
});

test('scripts and styles get a new address whenever they change', async t => {
  for (const path of ['', 'world/']) {
    const page = await visit(t, {}, path);
    const files = await page.evaluate(() => [...document.querySelectorAll('script[src], link[rel="stylesheet"]')].map(el => el.src || el.href));
    assert.ok(files.length > 5);
    for (const file of files) assert.match(file, /\.(js|css)\?v=[0-9a-f]{10}$/);
  }
});

test('the map leads to a landmark, its orbs and the real section', async t => {
  const page = await visit(t, {}, 'world/');
  await skipWelcome(page);
  await page.locator('#stops button', { hasText: 'Inkwell Library' }).click();
  await page.getByRole('region', { name: 'Inkwell Library' }).waitFor();
  await page.getByRole('button', { name: /^Why I removed automatic test retries/ }).click();
  await page.locator('#note', { hasText: 'which result should you believe?' }).waitFor();
  assert.ok((await saved(page)).seen.includes('orb:writing/retries'));
  await page.getByRole('link', { name: 'Open the essays' }).click();
  await page.waitForURL(site + 'index.html#writing');
});

test('content added after a visit is flagged in the tour and on the portfolio', async t => {
  const page = await visit(t, {}, 'world/');
  await skipWelcome(page);
  await tour(page, "store.reach('steps'); store.discover('spot:impact');");
  // Pretend two orbs didn't exist last time.
  await page.evaluate(() => {
    const data = JSON.parse(localStorage.getItem('world-tour:v1'));
    data.version = 'earlier';
    data.known = data.known.filter(token => !/impact\/(ci|scale)@/.test(token));
    localStorage.setItem('world-tour:v1', JSON.stringify(data));
  });
  await page.goto(site + 'index.html');
  assert.equal(await page.locator('.header-row .world-link').getAttribute('data-fresh'), '2');
  await page.click('.header-row .world-link');
  await page.locator('.toast', { hasText: '2 new things to find' }).waitFor();
  assert.match(await page.locator('#stops button', { hasText: 'Pipeline Park' }).getAttribute('aria-label'), /new content, visited/);
  await tour(page, "store.discover('orb:impact/ci'); store.discover('orb:impact/scale');");
  assert.ok((await saved(page)).badges.includes('welcome-back'));
  assert.equal((await saved(page)).fresh.length, 0);
});

test('the postcard downloads as a picture and starting over clears the passport', async t => {
  const page = await visit(t, {}, 'world/#from=63.4.5.4.3');
  await page.locator('.guest', { hasText: 'explored 63% and found 4 hidden gems' }).waitFor();
  await skipWelcome(page);
  await tour(page, "store.findGem('duck');");
  await page.click('#open-share');
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download the picture' }).click()]);
  const picture = await readFile(await download.path());
  assert.deepEqual([picture.readUInt32BE(16), picture.readUInt32BE(20)], [1200, 630]);
  assert.match(await page.getByLabel('Text to share').inputValue(), /world\/#from=\d+\.1\./);
  await page.keyboard.press('Escape');
  await page.click('#open-passport');
  await page.getByRole('button', { name: 'Start over' }).click();
  await page.getByRole('button', { name: /Press again/ }).click();
  assert.deepEqual((await saved(page)).gems, []);
  await page.getByRole('heading', { name: 'Welcome, explorer.' }).waitFor();
});

test('sharing brings both the picture and the text', async t => {
  const page = await visit(t, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }, 'world/');
  await skipWelcome(page);
  // Stand in for the clipboard, the share menu and new tabs.
  await page.evaluate(() => {
    window.sent = [];
    Object.defineProperty(navigator, 'clipboard', { value: {
      writeText: async text => { sent.push(text); },
      write: async ([item]) => { sent.push((await item.getType('image/png')).type); },
    } });
    navigator.canShare = () => true;
    navigator.share = async ({ files, text }) => { sent.push(files[0].type, text); };
    window.open = url => { sent.push(decodeURIComponent(url)); return {}; };
  });
  await page.click('#open-share');
  assert.equal(await page.locator('#postcard .share-row .button').textContent(), 'Share picture and text');
  const text = /^I explored 0%[^]*world\/#from=/;
  for (const [name, first, second] of [
    ['Share picture and text', /^image\/png$/, text],
    ['LinkedIn', text, /^https:\/\/www\.linkedin\.com\/.*#from=/],
    ['X', /^image\/png$/, /^https:\/\/twitter\.com\/.*I explored 0%.*#from=/],
    ['WhatsApp', /^image\/png$/, /^https:\/\/wa\.me\/.*I explored 0%.*#from=/],
  ]) {
    await page.evaluate(() => { sent.length = 0; });
    await page.locator('#postcard .share-row > *', { hasText: name === 'X' ? /^X/ : name }).click();
    await page.waitForFunction(() => sent.length === 2);
    const [one, two] = await page.evaluate(() => sent);
    assert.match(one, first, name);
    assert.match(two, second, name);
  }
});

test('a mini game opens from its landmark, keeps the best score and hands control back', async t => {
  const page = await visit(t, {}, 'world/');
  await skipWelcome(page);
  await page.locator('#stops button', { hasText: 'Blueprint Yard' }).click();
  await page.getByRole('button', { name: /^Play Stack It/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Stack It' });
  await dialog.getByRole('button', { name: 'Play', exact: true }).click();
  // Line each block up with the one below, then let go.
  await page.waitForFunction(() => {
    const { game } = WorldTour.tour.arcade;
    const { moving, floors } = game.parts;
    if (moving) {
      moving[moving.axis] = moving.from;
      game.press();
    }
    return floors.length > 4;
  }, null, patient);
  await page.evaluate(() => { WorldTour.tour.arcade.game.over = true; });
  await dialog.getByRole('button', { name: 'Play again' }).waitFor();
  assert.ok((await saved(page)).scores.stack >= 4);
  assert.ok((await saved(page)).badges.includes('game-on'));
  await dialog.getByRole('button', { name: 'Back to the islands' }).click();
  await backInTheWorld(page);
});

test('a key held when a mini game pauses is let go', async t => {
  const page = await visit(t, {}, 'world/');
  await skipWelcome(page);
  await tour(page, "WorldTour.tour.arcade.open('flight');");
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await page.keyboard.down(' ');
  // It starts at 198 and rises. Up at the top it stays put, so go by where it is.
  await page.waitForFunction(() => WorldTour.tour.arcade.game.parts.owl.y < 180);
  await page.evaluate(() => dispatchEvent(new Event('blur')));
  await page.keyboard.up(' ');
  await page.getByRole('button', { name: 'Carry on' }).click();
  await page.waitForFunction(() => WorldTour.tour.arcade.game.parts.owl.v > 0);
});

test('a paper boat goes over the falls and away, with less motion too', async t => {
  const page = await visit(t, {}, 'world/');
  await skipWelcome(page);
  await tour(page, "const falls = targets.find(({ kind }) => kind === 'falls'); Object.assign(me, map.nearest(falls.x, falls.y)); WorldTour.tour.act(falls);");
  assert.ok(await tour(page, 'return Boolean(WorldTour.tour.world.boat);'));
  await page.waitForFunction(() => !WorldTour.tour.world.boat, null, patient);
});

test('the coaster takes a photo, and the booth frames and saves it', async t => {
  // With less motion there is no ride, only the picture.
  const page = await visit(t, {}, 'world/');
  await skipWelcome(page);
  await tour(page, "const ride = targets.find(({ kind }) => kind === 'ride'); Object.assign(me, map.nearest(ride.x + .4, ride.y + .4), { riding: 'waiting' }); ui.fold(true);");
  const booth = page.getByRole('dialog', { name: 'On the Build Loop' });
  await booth.getByLabel('Caption').fill('Hats on');
  await booth.getByRole('button', { name: 'Souvenir' }).click();
  await booth.getByRole('img', { name: 'Photo: Hats on, Pipeline Park' }).waitFor();
  const [download] = await Promise.all([page.waitForEvent('download'), booth.getByRole('button', { name: 'Download the picture' }).click()]);
  assert.equal(download.suggestedFilename(), 'world-tour-coaster.png');
  const picture = await readFile(await download.path());
  assert.deepEqual([picture.readUInt32BE(16), picture.readUInt32BE(20)], [1200, 900]);
  await page.keyboard.press('Escape');
  for (const badge of ['cheese', 'loop']) assert.ok((await saved(page)).badges.includes(badge), badge);
});

test('the balloon flies, takes photos and lands on solid ground', async t => {
  const page = await visit(t, {}, 'world/');
  await skipWelcome(page);
  await tour(page, "const pad = targets.find(({ kind }) => kind === 'balloon'); Object.assign(me, map.nearest(pad.x - 1, pad.y + .6)); WorldTour.tour.act(pad);");
  await page.getByRole('button', { name: /^Take a photo/ }).waitFor();
  const from = await tour(page, 'return me.x - me.y;');
  await page.keyboard.down('a');
  await page.waitForFunction(before => WorldTour.tour.me.x - WorldTour.tour.me.y < before - 3, from);
  await page.keyboard.up('a');
  await page.keyboard.press('Space');
  await page.keyboard.press('e');
  await page.getByRole('dialog', { name: 'From the balloon' }).waitFor();
  assert.ok(await tour(page, 'return !me.riding && map.walkable(me.x, me.y);'));
  assert.ok((await saved(page)).badges.includes('flyer'));
});

test('the balloon climbs, the jump lands on Powder Peak, and a run down is scored', async t => {
  const page = await visit(t, { reducedMotion: 'no-preference' }, 'world/');
  page.setDefaultTimeout(patient.timeout);
  await skipWelcome(page);
  await tour(page, "const pad = targets.find(({ kind }) => kind === 'balloon'); Object.assign(me, map.nearest(pad.x - 1, pad.y + .6)); WorldTour.tour.act(pad);");
  await page.getByRole('button', { name: /^Fly higher/ }).click();
  await page.getByRole('button', { name: /^Skydive/ }).waitFor();
  // Wait until the balloon is over the mountain.
  await page.waitForFunction(() => {
    const { me, map } = WorldTour.tour;
    const { x, y } = map.island('summit');
    return Math.hypot(me.x - x, me.y - y) < 4;
  });
  await page.keyboard.press('j');
  // The parachute waits for a press of its own.
  await page.waitForFunction(() => WorldTour.tour.dive.jumper.state === 'falling');
  await page.waitForFunction(() => !WorldTour.tour.me.riding);
  assert.equal(await tour(page, 'return map.zoneAt(me.x, me.y);'), 'summit');
  await tour(page, "WorldTour.tour.act(targets.find(({ gear }) => gear === 'ski'));");
  await page.keyboard.down('s');
  await page.waitForFunction(() => !WorldTour.tour.me.riding);
  await page.keyboard.up('s');
  await page.locator('#speech', { hasText: 'Coach Waddle, ski patrol' }).waitFor();
  assert.equal(await tour(page, 'return map.zoneAt(me.x, me.y);'), 'lodge');
  const { badges, scores, skied } = await saved(page);
  assert.ok(badges.includes('skydiver') && skied && scores.slope > 0);
});

test('the treehouse can be climbed from its card, and F works the flashlight', async t => {
  const page = await visit(t, { colorScheme: 'dark' }, 'world/');
  await skipWelcome(page);
  await page.locator('#stops button', { hasText: 'Principle Grove' }).click();
  await page.getByRole('button', { name: /^Climb to the treehouse/ }).click();
  await page.getByRole('button', { name: /^Ring the bell/ }).waitFor();
  assert.ok((await saved(page)).badges.includes('treetop'));
  await page.keyboard.press('e');
  await page.waitForFunction(() => !WorldTour.tour.me.riding);
  assert.ok(await tour(page, 'return map.canReach(me.x, me.y);'));
  const button = page.getByRole('button', { name: 'Flashlight' });
  await page.keyboard.press('f');
  assert.equal(await button.getAttribute('aria-pressed'), 'true');
  await button.click();
  assert.equal(await button.getAttribute('aria-pressed'), 'false');
});

test('the tour falls back to plain links without JavaScript or canvas', async t => {
  const plain = await visit(t, { javaScriptEnabled: false }, 'world/');
  assert.equal(await plain.locator('#places-list a').count(), 9);
  assert.equal(await plain.locator('#stage').isVisible(), false);
  const page = await visit(t, {}, 'index.html');
  await page.addInitScript(() => { HTMLCanvasElement.prototype.getContext = () => null; });
  await page.goto(site + 'world/');
  assert.ok(await page.locator('#places-list').isVisible());
  assert.equal(await page.locator('#stage').isVisible(), false);
});

for (const colorScheme of ['light', 'dark']) {
  test('the World Tour is accessible in ' + colorScheme + ' mode', async t => {
    const page = await visit(t, { colorScheme }, 'world/');
    await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' });
    const check = async name => assert.deepEqual(await page.evaluate(async () => {
      const results = await window.axe.run();
      return results.violations.map(v => [v.id, v.nodes.map(n => n.target.join(' '))]);
    }), [], name);
    await check('welcome');
    await skipWelcome(page);
    await tour(page, "store.reach('steps'); store.findGem('cat');");
    await page.locator('#stops button', { hasText: 'Campfire Cove' }).click();
    await page.getByRole('region', { name: 'Campfire Cove' }).waitFor();
    await check('world');
    for (const [button, dialog] of [['#open-passport', '#passport'], ['#open-share', '#postcard']]) {
      await page.click(button);
      await check(dialog);
      await page.keyboard.press('Escape');
    }
    await page.click('#open-places');
    await check('list');
    await page.keyboard.press('Escape');
    await page.setViewportSize({ width: 390, height: 844 });
    await check('phone');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  });
}
