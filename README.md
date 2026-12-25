# Jovin Angelico

[Portfolio](https://jovinisme.github.io/home/) · [Personal journal](https://jovinisme.github.io/home/journal/) · [One-page résumé](public/Jovin-Angelico-Resume.pdf) · [Plain text](public/Jovin-Angelico-Resume.txt) · [LinkedIn](https://www.linkedin.com/in/jovinangelico/) · [Instagram](https://www.instagram.com/djangelico/)

[![Jovin Angelico, Technical Expert at Vidio](public/social-image.png)](https://jovinisme.github.io/home/)

I [started Vidio’s developer productivity team](https://jovinisme.github.io/home/case-studies/developer-productivity.html) and cut the [median web build from 52 to 12.7 minutes](https://jovinisme.github.io/home/#ci) for 85+ engineers. I’ve also put [computer vision to work in live TV](https://jovinisme.github.io/home/#ads) and led a small team that [rebuilt the system behind creator campaigns](https://jovinisme.github.io/home/case-studies/creator-platform.html).

The portfolio shows how I coordinated six teams to reclaim [253 GiB in production](https://jovinisme.github.io/home/#database) and cut [staging refreshes from over five hours to 46 minutes](https://jovinisme.github.io/home/#staging).

## Explore the work

[![Clips from the trailer: the portfolio, Wait for Me! and the World Tour](docs/trailer.webp)](https://jovinisme.github.io/home/trailer.mp4)

[Watch the trailer](https://jovinisme.github.io/home/trailer.mp4). It is 48 seconds long and has sound. There is also a [vertical version](https://jovinisme.github.io/home/trailer-vertical.mp4) for phones.

Scroll one slide at a time, swipe horizontally, use the left and right arrow keys, or open the slide index. On phones the page scrolls freely, and the buttons and swipes still turn slides. The interactive loop on the cover supports dragging and pausing. The site respects system theme and reduced motion preferences.

The [case studies](https://jovinisme.github.io/home/#cases) cover engineering leadership, product delivery and security. The [essays](https://jovinisme.github.io/home/#writing) include [why I removed automatic retries](https://jovinisme.github.io/home/writing/automatic-retries.html) and [what I learned from two Rails 8.1 rollouts](https://jovinisme.github.io/home/writing/rails-upgrade.html). The broadcast simulation and fee example run locally using illustrative data.

In [Beyond engineering](https://jovinisme.github.io/home/journal/), I write about training at home, reading about human behavior, choosing difficult problems, and what I value in a manager. The journal includes four travel photographs, a mountain portrait in Leadership and two AI-generated illustrations of training and reading.

In [Wait for Me!](https://jovinisme.github.io/home/wait-for-me/), a one-button arcade game linked from Travel, Jovin swings across six scenes to catch the bus in the mountain photo. Hold the button, the scene or Space to swing, release to fly, and hold again to catch. Press Escape or P to pause, and R on the results to try again.

The [World Tour](https://jovinisme.github.io/home/world/), linked from the header, the cover on small screens and the journal’s Workart entry, turns the portfolio into nine floating islands to walk around. Move with W, A, S and D, the arrow keys, a click or a tap. Press E to talk, ride, play or open a section, and pick a landmark on the map to travel there. Four mini games wait at their stands, and the coaster comes with a camera and a photo booth. The balloon leaves from Airmail Harbour. Press J to fly higher, then J again to skydive onto Powder Peak, where skis, a snowboard and a chairlift are waiting. Principle Grove has a treehouse to climb, and F switches on a flashlight that finds hidden trails in dark mode. Progress, badges and hidden gems stay in the visitor’s browser. Every section remains one click away in the portfolio itself, and in the tour’s own List.

## Work locally

Open [public/index.html](public/index.html) directly, or use Node.js 22 and npm to start a development server.

```sh
npm ci
npm start
```

Visit [localhost:3000](http://localhost:3000/). The Docker alternative is `docker compose up --build`.

- Edit the stories, dates and résumé in [public/index.html](public/index.html). Chart values and their labels live alongside the stories. Both résumé formats use the same name, role, contact information, summary and experience in the print layout.
- Edit the standalone articles in [case-studies](public/case-studies/) and [writing](public/writing/). Each page includes its own description, structured data, section links and related reading.
- The [journal](public/journal/index.html) uses local images. The Travel [photo viewer](public/journal/photos.js) supports swipes, arrow keys and Escape. Without JavaScript each travel photo opens directly. Instagram opens via a plain link, so the site works without third-party scripts or API credentials.
- [styles.css](public/styles.css) contains the shared layout, [sections.css](public/sections.css) styles the new sections, [reading.css](public/reading.css) styles the articles and [print.css](public/print.css) lays out the résumé.
- [deck.js](public/deck.js) handles slide navigation. [theme.js](public/theme.js) applies the same theme preference across the site and aligns direct links after fonts load. The cover loop, broadcast and article interactions live in [knot.js](public/knot.js), [broadcast.js](public/broadcast.js) and [reading.js](public/reading.js).
- The game lives in [wait-for-me](public/wait-for-me/). [course.js](public/wait-for-me/course.js) holds the layout, [engine.js](public/wait-for-me/engine.js) the rules, [draw.js](public/wait-for-me/draw.js) the artwork, [audio.js](public/wait-for-me/audio.js) the sound and [game.js](public/wait-for-me/game.js) the controls and records. Its scripts load only on that page. Run its rules alone with `node --test test/game.test.mjs`.
- The World Tour lives in [world](public/world/). Every landmark, orb, gem and badge is listed in [manifest.js](public/world/manifest.js). Add an orb or a spot there and it finds its own place on the islands. Returning visitors see it marked as new on the map, in the world and on the portfolio’s World Tour link. Raise an entry’s `rev` to flag it again after a rewrite. The islands’ positions, sizes and heights are there too, and [map.js](public/world/map.js) decides what stands where and which bridge joins them. The mini games are in [games.js](public/world/games.js). [balloon.js](public/world/balloon.js), [skydive.js](public/world/skydive.js) and [slope.js](public/world/slope.js) hold the flight, the jump and the ski run, [peak.js](public/world/peak.js) the ice mountain, and [torch.js](public/world/torch.js) the flashlight.
- [docs/world-tour.md](docs/world-tour.md) explains how each World Tour feature works, which file holds it and what to know before changing it. Start there when picking the work up again.
- [trailer.py](scripts/trailer/trailer.py) films the trailer. `python3 scripts/trailer/trailer.py` plays the site and both games in Chrome, frame by frame, and saves `trailer/trailer.mp4` in a minute or two. It needs a Mac with Google Chrome and the Xcode command line tools. The shots are in [scenes.js](scripts/trailer/scenes.js), the cut and its words in [edit.js](scripts/trailer/edit.js) and the soundtrack in [music.js](scripts/trailer/music.js). That video is for uploading and stays out of the repository. Add `--vertical` to make `trailer/trailer-vertical.mp4` for Reels and TikTok, filmed again in a tall window. Add `--share` to also replace the lighter copy on the site, [wide](public/trailer.mp4) or [vertical](public/trailer-vertical.mp4). The wide one replaces the [preview](docs/trailer.webp) above too. Do that sparingly, because Git keeps every version.
- [angelico.svg](public/angelico.svg) is the full logo for the header, social preview and home screen. [mark.svg](public/mark.svg) is the smaller favicon.
- Run `npm run assets` with Google Chrome installed after changing the copy, cover, logo, travel photos or print layout. Review both résumé files, the [article previews](public/previews/), social image, travel thumbnails, touch icon and fallback graphic before committing them.

## Verify the site

```sh
npm test
npm run build
npm run test:browser
```

The build copies the static site into `build/` and adds a version to the address of each script and stylesheet, so an update never needs a hard reload. The browser tests serve it locally at `/home/` and use Chrome to check navigation, layout, themes, accessibility, motion and downloads. To run the same checks with Playwright’s WebKit or Firefox, install the corresponding browser and select it with `BROWSER_ENGINE=webkit` or `BROWSER_ENGINE=firefox`.

## GitHub Pages

The source lives on `main`. When `main` changes, [pages.yml](.github/workflows/pages.yml) tests and builds the site, then publishes `build/`. Pull requests run the same tests without publishing. The browser suite runs as its own job and doesn't hold back a release.

This needs one repository setting. Under **Settings → Pages → Build and deployment**, set **Source** to **GitHub Actions**.

The page uses relative asset paths, native fragment links and a `.nojekyll` file. All stories and chart labels are in the HTML and remain readable without JavaScript. If the site moves, update `homepage` in [package.json](package.json), the absolute URLs in [public/index.html](public/index.html) and each article, [sitemap.xml](public/sitemap.xml) and [robots.txt](public/robots.txt). Regenerate the résumé and previews with `npm run assets`.

Search crawlers use the [host’s root robots.txt](https://developers.google.com/crawling/docs/robots-txt/create-robots-txt). On GitHub Pages the project lives under `/home/`, so the included file only governs crawling if the site is served at a domain root. The project sitemap is at [jovinisme.github.io/home/sitemap.xml](https://jovinisme.github.io/home/sitemap.xml).

## Design

The [Neo-Grid Bold slide reference](https://github.com/zarazhangrui/beautiful-html-templates/tree/main/templates/neo-grid-bold/) inspired the type, colors and layout. [Space Grotesk](https://fontsource.org/fonts/space-grotesk) and [JetBrains Mono](https://fontsource.org/fonts/jetbrains-mono) are served locally with their [SIL Open Font Licenses](public/fonts/).

## License

Copyright © 2026 Jovin Angelico. All rights reserved.

This repository is not open source. It is public only so that it can be viewed and evaluated. The [license](LICENSE) gives no permission to use, copy, change or share any part of it without written permission. The World Tour also has [a license of its own](public/world/LICENSE) that says the same. AI tools must follow [AGENTS.md](AGENTS.md).

The fonts belong to their makers and keep their own licenses, for [Space Grotesk](public/fonts/space-grotesk.txt) and [JetBrains Mono](public/fonts/jetbrains-mono.txt).
