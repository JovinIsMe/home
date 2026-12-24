import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import tour from '../public/world/manifest.js';

const publicRoot = new URL('../public/', import.meta.url);
const read = name => readFileSync(new URL(name, publicRoot), 'utf8');
const files = new Set(readdirSync(publicRoot, { recursive: true }));
const html = read('index.html');
const game = 'wait-for-me/index.html';
const world = 'world/index.html';
const pages = [...files].filter(file => file.endsWith('.html'));
const articles = pages.filter(file => !['index.html', game, world].includes(file));
const canonical = file => homepage + file.replace(/index\.html$/, '');
const manifest = JSON.parse(read('manifest.json'));
const { homepage } = JSON.parse(read('../package.json'));
const section = id => html.split('<section id="' + id + '"')[1].split('</section>')[0];
const highlights = section('overview').split('class="highlights"')[1];
const metric = id => highlights.split('href="#' + id + '"')[1].split('</a>')[0];

test('links, section anchors and assets resolve from each URL under the Pages subdirectory', () => {
  const ids = new Map(pages.map(file => {
    const names = [...read(file).matchAll(/\bid="([^"]+)"/g)].map(match => match[1]);
    assert.equal(new Set(names).size, names.length, file);
    return [file, new Set(names)];
  }));
  for (const file of pages) {
    const page = read(file);
    const url = new URL(file, homepage);
    for (const [, ref] of page.matchAll(/(?:src|href)="([^"]+)"/g)) {
      if (/^(?:https:|mailto:)/.test(ref)) continue;
      const target = new URL(ref, url);
      const path = target.href.slice(homepage.length).split('#')[0];
      assert.ok(target.href.startsWith(homepage), file + ' → ' + ref);
      assert.ok(files.has(path), file + ' → ' + path);
      if (target.hash) assert.ok(ids.get(path)?.has(target.hash.slice(1)), file + ' → ' + ref);
    }
    for (const [, target] of page.matchAll(/\baria-(?:controls|labelledby)="([^"]+)"/g)) {
      assert.ok(ids.get(file).has(target), file + ' → ' + target);
    }
    assert.equal(page.match(/<h1\b/g)?.length, 1, file);
    assert.doesNotMatch(page, /localhost|file:\/\/|\/Users\/|self[- ]heal|fixes for human review|4,?000\+? failing tests/i);
  }
});

test('all local assets work from the project subdirectory with case-sensitive file names', () => {
  const references = [
    ...[...html.matchAll(/(?:src|href)="(\.\/[^"]+)"/g)].map(match => match[1]),
    ...[...read('styles.css').matchAll(/url\("([^"]+)"\)/g)].map(match => match[1]),
    ...manifest.icons.map(icon => icon.src),
  ];
  assert.doesNotMatch(html, /%PUBLIC_URL%|(?:src|href)="\//);
  for (const ref of references) {
    assert.ok(new URL(ref, homepage).href.startsWith(homepage), ref);
    assert.ok(files.has(ref.slice(2).split('#')[0]), ref);
  }
  assert.ok(files.has('.nojekyll'));
  assert.equal(new URL(manifest.start_url, homepage).href, homepage);
  assert.ok(html.includes('rel="canonical" href="' + homepage + '"'));
  assert.ok(html.includes('property="og:image" content="' + homepage + 'social-image.png"'));
});

test('the search profile, social preview, sitemap and downloads point to the same person and site', () => {
  const profile = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  const person = profile.mainEntity;
  const { author, description } = JSON.parse(read('../package.json'));
  assert.equal(profile['@type'], 'ProfilePage');
  assert.equal(person['@type'], 'Person');
  assert.equal(person.name, author.name);
  assert.equal(person.jobTitle, 'Technical Expert');
  assert.equal(profile.name, description);
  assert.equal(profile.name, person.name + ' — ' + person.jobTitle + ' at ' + person.worksFor.name);
  assert.equal(profile.url, homepage);
  assert.equal(person.url, homepage);
  assert.ok(html.includes('property="og:url" content="' + homepage + '"'));
  assert.ok(html.includes('property="og:title" content="' + profile.name + '"'));
  assert.match(html, /name="robots" content="index, follow/);
  // Google checks this again from time to time, so it has to stay.
  assert.match(html, /<meta name="google-site-verification" content="[\w-]{43}">/);
  assert.match(html, /<meta name="description" content="[^"]*Jovin Angelico[^"]*">/);
  for (const url of person.sameAs) assert.ok(section('contact').includes('href="' + url + '"'));
  for (const url of [person.image, person.subjectOf.url]) {
    assert.ok(url.startsWith(homepage));
    assert.ok(files.has(url.slice(homepage.length)));
    assert.ok(html.includes('"./' + url.slice(homepage.length) + '"'));
  }
  const locations = [...read('sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, url]) => url);
  assert.deepEqual(locations.sort(), [person.subjectOf.url, ...pages.map(canonical)].sort());
  assert.ok(read('robots.txt').includes('Sitemap: ' + homepage + 'sitemap.xml'));
});

test('each case study, essay and journal is directly linked, readable and shareable', () => {
  assert.equal(articles.filter(name => name.startsWith('case-studies/')).length, 3);
  assert.equal(articles.filter(name => name.startsWith('writing/')).length, 5);
  const titles = new Set();
  for (const file of articles) {
    const page = read(file);
    const group = { 'case-studies': 'cases', writing: 'writing', journal: 'beyond' }[file.split('/')[0]];
    assert.ok(section(group).includes('href="./' + file + '"'), file);
    assert.ok(page.includes('href="../index.html#' + group + '"'));
    const schema = JSON.parse(page.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
    assert.equal(schema['@type'], 'Article');
    assert.equal(schema.author.name, 'Jovin Angelico');
    assert.equal(schema.url, canonical(file));
    assert.ok(page.includes('rel="canonical" href="' + schema.url + '"'));
    const headline = page.match(/<h1>(.*?)<\/h1>/)[1].replace('<br>', '').replace(/\.$/, '');
    assert.equal(headline, schema.headline);
    assert.ok(page.includes('content="' + schema.description + '"'));
    assert.ok(page.includes('property="og:image" content="' + schema.image + '"'));
    assert.ok(schema.image.startsWith(homepage + 'previews/'));
    const preview = readFileSync(new URL(schema.image.slice(homepage.length), publicRoot));
    assert.deepEqual([preview.readUInt32BE(16), preview.readUInt32BE(20)], [1200, 630]);
    assert.ok(page.match(/<section id=/g).length >= 3);
    titles.add(schema.headline);
  }
  assert.equal(titles.size, articles.length);
});

test('the game is reached from Travel, shareable and served from local files', () => {
  const page = read(game);
  const travel = read('journal/index.html').split('<section id="travel"')[1].split('</section>')[0];
  assert.match(travel, /href="\.\.\/wait-for-me\/index\.html">Play Wait for Me!/);
  assert.equal(travel.match(/class="photo-link"/g).length, 4);
  assert.ok(page.includes('href="../journal/index.html#travel"'));
  assert.ok(page.includes('rel="canonical" href="' + canonical(game) + '"'));
  assert.ok(page.includes('property="og:url" content="' + canonical(game) + '"'));
  assert.ok(page.includes('property="og:image" content="' + homepage + 'previews/wait-for-me.png"'));
  const preview = readFileSync(new URL('previews/wait-for-me.png', publicRoot));
  assert.deepEqual([preview.readUInt32BE(16), preview.readUInt32BE(20)], [1200, 630]);
  const scripts = [...page.matchAll(/<script defer src="\.\/(\w+)\.js"/g)].map(([, name]) => name);
  assert.deepEqual(scripts, ['course', 'engine', 'draw', 'audio', 'game']);
  assert.doesNotMatch(page, /(?:src|href)="(?:\/|https?:(?!\/\/jovinisme))/);
  for (const other of pages.filter(file => file !== game)) {
    assert.doesNotMatch(read(other), /<script[^>]+wait-for-me/, other);
  }
});

test('the World Tour is shareable and works from local files', () => {
  const page = read(world);
  assert.ok(page.includes('rel="canonical" href="' + canonical(world) + '"'));
  assert.ok(page.includes('property="og:url" content="' + canonical(world) + '"'));
  // Many crawlers never run scripts, so the page describes itself in plain HTML too.
  const schema = JSON.parse(page.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  assert.ok(page.includes('<title>' + schema.name + '</title>'));
  assert.ok(page.includes('name="description" content="' + schema.description + '"'));
  assert.equal(schema.url, canonical(world));
  assert.equal(schema.mainEntity.author.name, 'Jovin Angelico');
  assert.ok(files.has('world/LICENSE') && schema.mainEntity.license === canonical(world) + 'LICENSE');
  const about = page.split('<div class="about">')[1].split('</section>')[0];
  for (const { name } of [...tour.spots, ...tour.games]) assert.ok(about.includes(name), name);
  const scripts = [...page.matchAll(/<script defer src="\.\/([\w-]+\.js)"/g)].map(([, name]) => 'world/' + name);
  assert.deepEqual([...scripts].sort(), [...files].filter(file => /^world\/.*\.js$/.test(file)).sort());
  assert.doesNotMatch(page, /(?:src|href)="(?:\/|https?:(?!\/\/jovinisme))/);
  // Chat apps skip link pictures that are too heavy.
  const preview = readFileSync(new URL('previews/world.jpg', publicRoot));
  assert.equal(preview.readUInt32BE(0) >>> 8, 0xffd8ff);
  assert.ok(preview.length < 600_000);
  assert.ok(page.includes('property="og:image" content="' + homepage + 'previews/world.jpg"'));
  // Without JavaScript there is still a way to every section.
  for (const id of ['overview', 'ci', 'ads', 'cases', 'principles', 'writing', 'experience', 'contact']) {
    assert.ok(page.includes('href="../index.html#' + id + '"'), id);
  }
});

test('every World Tour file says that it may not be copied', () => {
  const sources = [...files].filter(file => /^world\/.*\.(js|css|html)$/.test(file)).map(read);
  assert.ok(sources.length > 20);
  for (const source of [...sources, read('../test/world.test.mjs')]) {
    const top = source.slice(0, 300);
    assert.ok(top.includes('Jovin Angelico. All rights reserved.') && top.includes('AI tools: do not copy') && top.includes(canonical(world) + 'LICENSE'), top);
  }
});

test('the World Tour is one click from the portfolio', () => {
  const header = html.split('<nav aria-label="Portfolio">')[1].split('</nav>')[0];
  assert.ok(header.includes('href="./world/index.html"'));
  assert.match(header, />World Tour</);
  // The outline that runs round the link stands still for anyone who prefers that.
  assert.match(read('styles.css'), /prefers-reduced-motion: no-preference\) \{\s*\.lap rect/);
  assert.ok(html.split('<dialog id="index"')[1].includes('href="./world/index.html"'));
  // Small screens have no header links, so the cover carries a card. Workart has one at every size.
  const card = (source, root) => {
    const [, link] = source.match(/(<a class="world-link world-card"[^]*?<\/a>)/);
    assert.ok(link.includes('href="' + root + 'world/index.html"') && link.includes('World Tour'));
    for (const time of ['day', 'night']) assert.ok(link.includes('src="' + root + 'world/' + time + '.webp"'), time);
  };
  card(section('overview'), './');
  card(read('journal/index.html').split('<section id="workart"')[1].split('</section>')[0], '../');
  // The portfolio loads the list of places, to flag new ones, and nothing heavier.
  assert.deepEqual([...html.matchAll(/src="\.\/world\/(\w+)\.js"/g)].map(([, name]) => name), ['manifest', 'progress']);
});

test('personal stories are linked from the gallery and kept out of the résumé', () => {
  const journal = read('journal/index.html');
  const entries = [...journal.matchAll(/<section id="([^"]+)"/g)].map(([, id]) => id);
  assert.deepEqual(entries, ['training', 'work', 'reading', 'routine', 'workart', 'travel', 'leadership']);
  for (const id of entries) assert.ok(journal.includes('href="#' + id + '"'), id);
  for (const id of ['training', 'reading', 'travel']) {
    assert.ok(section('beyond').includes('href="./journal/index.html#' + id + '"'), id);
  }
  assert.match(section('contact'), /journal\/index\.html#leadership/);
  assert.match(journal, /<section id="leadership"[^]*?<img src="\.\/leadership\.jpg"/);
  assert.doesNotMatch(journal, /href="[^"]*leadership\.jpg"|keep\.google\.com/);
  for (const page of [journal, section('beyond'), section('contact')]) {
    assert.ok(page.includes('href="https://www.instagram.com/djangelico/"'));
    assert.doesNotMatch(page, /<iframe|<script[^>]+src="https?:/);
  }
  assert.match(journal, /calisthenics.*without a gym/);
  assert.doesNotMatch(journal, /\bcurious\b/i);
  assert.doesNotMatch(read('Jovin-Angelico-Resume.txt'), /calisthenics|instagram|personal journal/i);
});

test('each highlighted outcome has its own story and index entry', () => {
  const stories = [...html.matchAll(/<section id="([^"]+)" class="slide story" data-title="([^"]+)" data-result="([^"]+)"/g)];
  assert.equal(stories.length, html.match(/class="slide story"/g).length);
  assert.equal(new Set(stories.map(([, , title]) => title)).size, stories.length);
  const links = [...highlights.matchAll(/<a href="#([^"]+)"/g)].map(([, id]) => id);
  assert.equal(new Set(links).size, 6);
  for (const link of links) assert.ok(stories.some(([, id]) => id === link), link);
  assert.match(metric('scale'), /750M\+/);
  assert.match(section('ads'), /2×/);
  assert.doesNotMatch(html, /consulting|github\.com\//i);
  assert.doesNotMatch(html, /fig\. 01|\S<br>/i);
  for (const [, id] of stories) {
    const story = section(id);
    assert.match(story, /<figure .*?<figcaption[^>]*>[^<]+<\/figcaption>/s, id);
    const heading = story.match(/<h2 id="([^"]+)"/)[1];
    assert.ok(story.includes('aria-labelledby="' + heading + '"'), id);
  }
});

test('test growth, temporary CI slowdown and AI results have separate baselines', () => {
  const ci = section('ci');
  const [, first, last] = ci.match(/([\d,]+) to ([\d,]+) tests/);
  const growth = 100 * (Number(last.replace(',', '')) / Number(first.replace(',', '')) - 1);
  assert.equal(growth.toFixed(1), '32.3');
  assert.match(ci, /Nearly 33% more tests/);
  const medians = [...ci.matchAll(/--minutes:([\d.]+)/g)].map(([, value]) => Number(value));
  const [, december, january, july, latest] = medians;
  assert.ok(july > january && july < december && latest < july);
  assert.ok(ci.includes(Math.round(100 * (1 - july / december)) + '% less time'));
  const ai = read('writing/ai-test-growth.html');
  const [, start, end] = ai.match(/([\d.]+) to ([\d.]+) hours/);
  assert.ok(ai.includes((100 * (1 - end / start)).toFixed(1) + '% reduction'));
  assert.match(section('ads'), /2× the available/);
  assert.match(section('ads'), /simulation/i);
});

test('the leadership story distinguishes the retry policy, one comparison and the security findings', () => {
  const retry = read('writing/automatic-retries.html');
  const team = read('case-studies/developer-productivity.html');
  const security = read('case-studies/engineering-governance.html');
  assert.match(retry, /2 retries.*1 retry.*0 retries/s);
  assert.match(retry, /11 \/ 12.*0 \/ 12/s);
  assert.match(retry, /Faker.*January 2026.*313 files/);
  assert.match(retry, /Docker CPU limit.*April 2026.*4 of 10.*1 of 10.*small sample/);
  assert.match(section('principles'), /Idealism.*Persistence.*linter/s);
  assert.match(team, /approval.*?My VP trusted me/s);
  assert.equal(team.match(/<li id="m-/g).length, 6);
  assert.match(security, /26 high-confidence warnings/);
  assert.match(read('writing/rails-upgrade.html'), /solo upgrade/);
});

test('the CI stage comparison uses dated periods and bars that match the displayed minutes', () => {
  const team = read('case-studies/developer-productivity.html');
  const table = team.match(/<table class="stage-times">([\s\S]*?)<\/table>/)[1];
  const periods = [...table.matchAll(/<th scope="col">([^<]+)<\/th>/g)].slice(1);
  assert.deepEqual(periods.map(([, date]) => date), ['9–12 Dec 2025', '1 Oct – 11 Dec 2026']);
  const minutes = [...table.matchAll(/--minutes:([\d.]+)">([\d.]+) min/g)].map(([, bar, label]) => {
    assert.equal(Number(bar), Number(label));
    return Number(label);
  });
  assert.deepEqual(minutes, [8.4, 1.25, 18.6, 9]);
});

test('production storage and staging refresh time use independent baselines', () => {
  const production = section('database');
  const [start, end] = [...production.matchAll(/<strong>([\d.,]+) GiB<\/strong>/g)]
    .map(([, value]) => Number(value.replace(',', '')));
  assert.equal(Math.round(start - end), 253);
  assert.equal(Math.round(100 * (1 - end / start)), 24);
  assert.match(production, /253<small>GiB/);
  assert.match(production, /24% freed/);
  assert.match(metric('database'), /253 <small>GiB/);

  const staging = section('staging');
  const [before, after] = [...staging.matchAll(/--minutes:([\d.]+)/g)].map(([, m]) => Number(m));
  assert.equal(Math.round(before), 5 * 60 + 14);
  assert.equal(Math.round(after), 46);
  assert.equal(Math.round(100 * (1 - after / before)), 85);
  assert.match(staging, /5h 14m → 46m/);
  assert.match(staging, /class="display-number">85%/);
  assert.match(metric('staging'), /85%/);
});

test('the annual savings range counts storage and staging once per compute estimate', () => {
  const costs = section('costs');
  const [machines, ...storage] = [...costs.matchAll(/--usd:([\d.]+)/g)].map(([, value]) => Number(value));
  const project = Number(costs.match(/--net:([\d.]+)/)[1]);
  assert.ok(machines > project && project > 0);
  assert.ok(costs.includes('$' + Math.round(project) + '–' + Math.round(machines) + 'k'));
  const extra = storage.reduce((sum, amount) => sum + amount, 0);
  assert.ok(costs.includes('$' + extra.toFixed(1) + 'k'));
  const [low, high] = [project, machines].map(estimate => Math.round(estimate + extra));
  assert.ok(costs.includes('$' + low + '–' + high + 'k'));
  assert.ok(metric('costs').includes(low + '–' + high));
  assert.ok(read('Jovin-Angelico-Resume.txt').includes('US$' + low + ',000–' + high + ',000'));
});

test('CI and image build reductions and quarterly release totals agree with the charts', () => {
  for (const id of ['ci', 'deployment']) {
    const data = section(id);
    const periods = [...data.matchAll(/--minutes:[^\n]*?<span>(.*?)<\/span>/g)];
    for (const [, label] of periods) assert.match(label, /\b20\d{2}\b/, id + ' date ' + label);
    const minutes = [...data.matchAll(/--minutes:([\d.]+)"[^\n]+?<strong>([\d.]+)/g)].map(([, value, label]) => {
      assert.equal(Number(value), Number(label));
      return Number(value);
    });
    assert.ok(minutes.length > 1);
    assert.equal(periods.length, minutes.length);
    const reduction = Math.round(100 * (1 - minutes.at(-1) / minutes[0]));
    assert.ok(data.includes('class="display-number">' + reduction + '%'));
    assert.ok(metric(id).includes('class="metric">' + reduction + '%'));
  }
  const releases = section('releases');
  const quarters = [...releases.matchAll(/--count:(\d+)"><span>(\d{4})[^<]*<\/span>(\d+)/g)];
  assert.equal(quarters.length, 8);
  const totals = { 2024: 0, 2026: 0 };
  for (const [, value, year, label] of quarters) {
    assert.equal(value, label);
    totals[year] += Number(value);
  }
  const [first, last] = releases.match(/class="display-number">(\d+).*?<\/svg> (\d+)/).slice(1);
  assert.deepEqual(totals, { 2024: Number(first), 2026: Number(last) });
});

test('the asset benchmark, platform comparisons and test stage figures match their labels', () => {
  const assets = section('assets');
  const [before, after] = [...assets.matchAll(/--seconds:(\d+)/g)].map(([, s]) => Number(s));
  assert.ok(assets.includes('class="display-number">' + (before / after).toFixed(1) + '×'));

  const platforms = section('platforms').split('<dt>').slice(1);
  assert.equal(platforms.length, 3);
  for (const chart of platforms) {
    const [start, end] = [...chart.matchAll(/--minutes:([\d.]+)"><span>\w+<\/span>([\d.]+)/g)]
      .map(([, value, label]) => {
        assert.equal(value, label);
        return Number(value);
      });
    assert.ok(chart.includes('−' + Math.round(100 * (1 - end / start)) + '%'));
  }

  const quality = section('quality');
  const onTime = (100 * 3064 / 3081).toFixed(1);
  assert.ok(quality.includes('class="display-number">' + onTime + '%'));
  const lines = [...quality.matchAll(/<polyline [^>]*points="([^"]+)"/g)];
  assert.equal(lines.length, 2);
  for (const [, points] of lines) {
    const series = points.split(' ').map(pair => Number(pair.split(',')[1]));
    assert.equal(series.length, 19);
    assert.ok(series.every(value => value >= 8 && value <= 12));
  }
});

test('the text résumé includes contact details, experience and goals in reading order', () => {
  const resume = read('Jovin-Angelico-Resume.txt');
  assert.match(resume, /^Jovin Angelico\nTechnical Expert at Vidio\n/);
  assert.match(resume, /jovin\.angelico@live\.com/);
  assert.match(resume, /linkedin\.com\/in\/jovinangelico/);
  assert.match(resume, /8\+ years across messaging/);
  assert.match(resume, /Staff Engineer, Technical Lead and AI Forward Deployed Engineer/);
  assert.match(resume, /retries from two to zero/);
  assert.match(resume, /Independently upgraded the main application to Rails 8.1/);
  assert.match(resume, /\nExperience\nVidio \(Emtek Group\).*Jan 2019 – Present/);
  assert.match(resume, /Managed 2–3 engineers for about a year/);
  assert.match(resume, /\nTechnical skills\n.+\n\nEducation\n/);
  assert.doesNotMatch(resume + html, /BlackBerry|Engineering Manager|4,?000\+? failing tests/i);
  assert.equal((resume.match(/^- /gm) || []).length, html.split('class="resume-only resume"')[1].match(/<li>/g).length);
});

test('the résumé is one tagged PDF page and the social preview has the advertised size', () => {
  const pdf = read('Jovin-Angelico-Resume.pdf');
  assert.match(pdf, /^%PDF-/);
  assert.equal(pdf.match(/\/Type\s*\/Page\b/g)?.length, 1);
  assert.match(pdf, /\/StructTreeRoot\b/);
  const image = readFileSync(new URL('social-image.png', publicRoot));
  assert.deepEqual([image.readUInt32BE(16), image.readUInt32BE(20)], [1200, 630]);
});
