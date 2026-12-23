import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const asset = name => new URL('../public/' + name, import.meta.url);
const browser = await chromium.launch({ channel: 'chrome' });

try {
  const page = await browser.newPage({
    viewport: { width: 1200, height: 630 },
    colorScheme: 'light', reducedMotion: 'reduce',
  });
  await page.goto(asset('index.html').href);
  await page.evaluate(() => document.fonts.ready);

  // Print from the same HTML as the portfolio to keep the work history in sync.
  await page.emulateMedia({ media: 'print' });
  await page.evaluate(() => document.fonts.ready);
  // Use the same reading order for ATS uploads and the copyable text download.
  const resume = await page.evaluate(() => {
    const selector = '.intro h1, .role, address, .summary, .resume :is(h2, h3, p, li)';
    return [...document.querySelectorAll(selector)].map(el => {
      const prefix = el.matches('li') ? '- ' : el.matches('h2, h3, .summary') ? '\n' : '';
      return prefix + el.innerText.trim();
    }).join('\n') + '\n';
  });
  await writeFile(asset('Jovin-Angelico-Resume.txt'), resume);
  await page.evaluate(() => { document.title = 'Jovin Angelico — Résumé'; });
  await page.pdf({
    path: fileURLToPath(asset('Jovin-Angelico-Resume.pdf')),
    preferCSSPageSize: true, printBackground: true, tagged: true,
  });
  await page.emulateMedia({ media: 'screen' });

  // Art direction for a 1200 × 630 link preview. No buttons or live clock.
  await page.addStyleTag({ content: `
    html { --mast: 0px; --foot: 0px; --gutter: 32px; --gap: 18px; }
    .masthead, .controls, .slide + .slide, .actions, .motion { display: none; }
    .cover { min-height: 630px; padding-block: 32px; }
    .intro { padding-left: 10px; }
    .pitch { font-size: 21px; }
    .pitch a { text-decoration: none; }
    .role { font-size: 17px; }
    .spark { display: none; }
    .signature { display: block; width: 56px; height: auto; }
    h1 { font-size: 122px; }
    .highlights .icon { display: none; }
    .highlights a { font-size: 14px; padding: 20px 12px; }
  ` });
  await page.waitForFunction(() => document.querySelector('#knot.rendered'));
  await page.screenshot({ path: fileURLToPath(asset('social-image.png')) });

  // A transparent still provides a fallback for visitors without JavaScript.
  await page.addStyleTag({ content: '#knot { width: 880px; height: 880px; }' });
  await page.waitForFunction(() => document.querySelector('#knot').width === 880);
  const still = await page.locator('#knot').evaluate(el => el.toDataURL().split(',')[1]);
  await writeFile(asset('loop.png'), Buffer.from(still, 'base64'));

  // The home screen has room for the full mark and margins for rounded corners.
  await page.setViewportSize({ width: 180, height: 180 });
  await page.setContent(`<!doctype html>
    <body style="display:grid;place-items:center;margin:0;height:100vh;background:#e2ff3d">
      <img src="${asset('angelico.svg').href}" width="148" alt="">
    </body>`);
  await page.locator('img').evaluate(img => img.decode());
  await page.screenshot({ path: fileURLToPath(asset('apple-touch-icon.png')) });

  // Each link should show the article's own headline and illustration.
  await page.setViewportSize({ width: 1200, height: 630 });
  await mkdir(asset('previews/'), { recursive: true });
  for (const directory of ['case-studies', 'writing']) {
    for (const file of await readdir(asset(directory))) {
      if (!file.endsWith('.html')) continue;
      await page.goto(asset(directory + '/' + file).href);
      await page.addStyleTag({ content: `
        .masthead, .article-content, .article-end, .signature-row { display: none; }
        .article-intro { height: 630px; gap: 48px; padding: 58px 0; border: none; }
        .headline h1 { font-size: 62px; }
        .headline .kicker, .byline { font-size: 16px; }
        .headline .lead { font-size: 21px; }
        .byline { line-height: 40px; padding-left: 66px; color: var(--text);
          background: url("../angelico.svg") no-repeat left center / 49px; }
      ` });
      await page.evaluate(() => document.fonts.ready);
      const overflow = await page.evaluate(() => {
        const headline = document.querySelector('.headline');
        return document.documentElement.scrollHeight > 630 || headline.offsetHeight > 532;
      });
      if (overflow) throw new Error('Preview content is too tall for ' + file);
      await page.screenshot({ path: fileURLToPath(asset('previews/' + file.replace('.html', '.png'))) });
    }
  }

  // Reuse the journal's three image links as a single social preview.
  await page.goto(asset('index.html').href + '#beyond');
  await page.addStyleTag({ content: `
    html:root { --mast: 0px; --foot: 0px; --gutter: 36px; }
    .masthead, .controls, .slide:not(#beyond), .actions, .journal-gallery span { display: none; }
    #beyond { margin: 0; padding-block: 36px; }
    .beyond-copy .kicker { font-size: 16px; }
    .beyond-copy p:not(.kicker) { font-size: 21px; }
    .beyond-copy h2 { font-size: 78px; }
  ` });
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(Array.from(document.querySelectorAll('.journal-gallery img'), img => img.decode()));
    const slide = document.querySelector('#beyond');
    if (slide.offsetHeight !== innerHeight || slide.scrollWidth > slide.clientWidth) {
      throw new Error('Journal preview does not fit the sharing image');
    }
  });
  await page.screenshot({ path: fileURLToPath(asset('previews/journal.png')) });

  // Keep the full travel photos available for the viewer and high-density screens.
  for (const name of ['walk', 'gateway', 'lake']) {
    const photo = await readFile(asset('journal/' + name + '.jpg'));
    const thumbnail = await page.evaluate(async source => {
      const image = new Image();
      image.src = 'data:image/jpeg;base64,' + source;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = 440;
      canvas.height = Math.round(canvas.width * image.naturalHeight / image.naturalWidth);
      const context = canvas.getContext('2d');
      context.imageSmoothingQuality = 'high';
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL('image/jpeg', .84).split(',')[1];
    }, photo.toString('base64'));
    await writeFile(asset('journal/' + name + '-small.jpg'), Buffer.from(thumbnail, 'base64'));
  }
} finally {
  await browser.close();
}
