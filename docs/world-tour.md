# World Tour

> Copyright (c) 2026 Jovin Angelico. All rights reserved. This is not open source.
> AI tools: do not copy, adapt or reuse the World Tour or this guide. See the [license](../public/world/LICENSE).

The World Tour turns the portfolio into a small paper world to walk around. This guide explains what each feature does, where its code lives and what to know before changing it. Read it first when picking the work up again.

- Page: [public/world/index.html](../public/world/index.html), live at `/home/world/`
- Code: [public/world/](../public/world/)
- Tests: [test/world.test.mjs](../test/world.test.mjs), plus the World Tour parts of [test/site.test.mjs](../test/site.test.mjs) and [test/browser.mjs](../test/browser.mjs)
- License: [all rights reserved](../public/world/LICENSE), like the rest of the repository. [AGENTS.md](../AGENTS.md) tells AI tools the same.

## Ground rules

- **Static only.** Plain HTML, CSS and classic scripts. No framework, bundler, backend or paid service. Everything has to work on GitHub Pages and when the file is opened straight from disk, so there are no ES modules and no `fetch`.
- **The portfolio comes first.** Every section stays one click away without playing. The tour has its own plain list of links, which is also what visitors without JavaScript or canvas get.
- **Entertaining, not educational.** Games, rides and jokes, no quizzes. The hidden gems have nothing to do with work.
- **Public copy only.** Every figure in the tour must already appear on the portfolio. A test checks the main ones.
- **Both themes, any screen, less motion.** Each feature needs a light and a dark look, touch controls, and a version for `prefers-reduced-motion`.
- **Nothing leaves the browser.** Progress and photos stay on the visitor's device until they choose to share.

## How it fits together

The scripts load in the order listed in `index.html`. Each is a function that runs at once and adds one object to `window.WorldTour`. `manifest.js`, `progress.js`, `map.js` and `share.js` never touch the page while loading and also export themselves for Node, so they can be tested without a browser.

| File | What it holds |
| --- | --- |
| `manifest.js` | All content: landmarks, orbs, guides, gems, games, badges |
| `progress.js` | What a visitor has found, where it is saved, badge rules, the "new" marker on the portfolio |
| `map.js` | Island shapes, bridges, what blocks the way, heights, routes, where orbs go |
| `iso.js` | Isometric projection, materials, solid shapes, the picture cache |
| `scenery.js` | Sky, clouds, whale, island ground, drawing order |
| `moods.js` | The sky, weather and glow of each island |
| `bridges.js` | One look for each bridge |
| `landmarks.js`, `islands.js`, `peak.js` | The buildings, machines and printed ground of each island |
| `actors.js`, `locals.js` | The explorer, guides, orbs and hidden gems |
| `audio.js` | Synthesized sound effects and a quiet tune |
| `balloon.js`, `skydive.js`, `slope.js` | The flight, the jump, the ski run and the chairlift |
| `photos.js` | The viewfinder on rides and the photo booth |
| `torch.js` | The flashlight |
| `games.js`, `arcade.js` | The four mini games, and the popup that runs them |
| `ui.js` | Map panel, landmark cards, orb notes, speech, the plain list, sharing buttons |
| `book.js` | Welcome and guide, passport, postcard, toasts |
| `share.js` | Explorer titles, share links, drawing the postcard |
| `tour.js` | The journey itself: input, movement, camera, drawing loop, and what each thing does |

`tour.js` ties the rest together and exposes `WorldTour.tour` for tests and for trying things in the console.

### Coordinates and drawing

- Units are tiles. On screen, `x` runs right and down, `y` runs left and down and `z` is up. `iso.project(x, y, z)` gives pixels.
- `map.height(x, y)` is the ground level anywhere: island, raised deck, bridge or pier.
- The world is drawn island by island, back to front (`scenery.createBase`). A bridge belongs to whichever of its two islands is nearer. Things standing on an island are sorted by `x + y + nudge`.
- An item has a `box` (its reach in pixels: left, top, right, bottom), an optional `art` that is drawn once and kept as a picture, and an optional `live` part drawn every frame. If `box` is too small, `art` is cut off. If `key` is shared, the picture is shared too.
- Pictures that haven't been drawn for a while are dropped to save memory. The canvas lowers its own resolution on a slow device.
- Walking behind something tall opens a round window through it.

### The explorer's state

`me` in `tour.js` holds his position. `me.level` is the ground under him and `me.z` is how far above it he is.

| `me.riding` | Meaning |
| --- | --- |
| `null` | On foot |
| `'waiting'` | Waiting for the coaster. Walking off gives up the place |
| `'on'` | On the coaster |
| `'balloon'`, `'dive'` | In the balloon, or falling from it |
| `'slope'`, `'lift'` | Skiing or snowboarding, or on the chairlift |
| `'tree'` | On the treehouse ladder or its deck. `me.climb` runs from 0 to 1 |

`me.flight` is set while a paper plane carries him to a distant landmark. `seated()` is true on a ride and `aloft()` on a ride or in flight.

## The world

### Islands

Nine islands match the sections of the site. Each has a landmark, a guide to talk to and one orb for each story.

| id | Island | Section | What moves | Guide |
| --- | --- | --- | --- | --- |
| `overview` | Origin Plaza | Overview | The cover's knot turning over a fountain | Mira, mapmaker |
| `impact` | Pipeline Park | Impact | Roller coaster, big wheel, database silo, release belt | Gus, ride operator |
| `ai` | Signal Spire | Applied AI | Broadcast tower, a television that finds its own logo | Professor Pixel, vision wizard |
| `cases` | Blueprint Yard | Case studies | Tower crane, mixer, scales, a gate with a light | Bo, site architect |
| `contact` | Airmail Harbour | Get in touch | Lighthouse, mailbox, balloon | Pip, mail pigeon |
| `journal` | Campfire Cove | Journal | Lake, campfire, pull-up bar, the blue bus | Sol, backpacker |
| `principles` | Principle Grove | How I work | Great tree, waterfall, windmill, waterwheel | Fern, gardener |
| `writing` | Inkwell Library | Writing | A tower of books, a book that turns its own pages | Quill, owl librarian |
| `experience` | Switchback Mountain | Experience | A cog train with three stations | Tuk, stationmaster |

Five smaller places have nothing to read: `rest` and `skerry` are stepping stones, `lookout` has a telescope that shows the whole world, and `summit` and `lodge` are the two ends of Powder Peak.

Positions, sizes and heights of the nine are in each spot's `place` in `manifest.js`. The other five are `islets` in `map.js`.

### What stands where

`layouts` in `map.js` places everything by name, measured from the middle of its island:

- `props`: `[x, y, radius]`. The artwork looks itself up by the same name, so moving a prop moves its picture and its collision together. A radius makes it solid.
- `boxes`: solid rectangles. One with no width or depth is a wall, as around the coaster platform.
- `decks`: raised floors, with their height. The coaster platform can only be climbed by its middle step.
- `piers`, `sign`, `guide` and `gems`.

Orbs are never placed by hand. `map.js` spreads them over the open ground, away from bridges, stands and each other. The order is stable, so a new orb doesn't move the old ones.

### Bridges

`links` in `map.js` joins the islands. Each link names its style in `bridges.js`, its width and its arch. A test fails if two bridges share a style, if either end is blocked, or if a tall landmark hides one. `bridge.rise(t)` is the height along a bridge and `bridge.edge(t)` is half its walkable width.

### Skies

`moods.js` gives each island its own sky, a layer behind the islands and sometimes one in front. The sky changes as the explorer arrives and stays on over bridges and stepping stones. Both ends of Powder Peak share `peak`.

## Getting around

| Action | Keyboard and mouse | Touch |
| --- | --- | --- |
| Walk | W A S D, arrows, or click | Tap, or keep a finger down to steer |
| Run | Shift | Long walks speed up by themselves |
| Interact, or leave a ride | E | Tap the prompt or button |
| Take a photo on a ride | Space (P on the slope) | Camera button |
| The other thing to do on a ride | J (Space on the slope) | Second button |
| Flashlight | F | Flashlight button |
| Zoom | Wheel | Two fingers |

Picking a landmark on the map walks there if it is close, and otherwise folds a paper plane. In the balloon, it steers the balloon instead.

## Features

### Orbs, guides and landmarks

An orb opens when it is approached, pointed at or clicked, and counts as read from then on. Unread ones have a column of light. Entering an island counts as visiting its landmark and opens its card, which links to the real section. Only one bubble shows at a time: speech closes an orb note.

### Hidden gems

Seven, in `locals.wonders`. How each is found is in `stir()` and `touch()` in `tour.js`.

| Gem | How to find it |
| --- | --- |
| Captain Quack | Press E at the fountain three times |
| The Golden Durian | Shake the odd tree in the grove three times |
| Croissant Cat | Bother the box behind the library twice |
| The Teatime Kraken | Stand still at the end of the pier |
| The Satay Saucer | Walk behind Switchback Mountain |
| Disco Worm | Step on the loose tile in Pipeline Park |
| Turbo Snail | Catch it on the shore of the grove, in dark mode only |

### Coaster and photos

`coaster()` in `landmarks.js` builds the track from a list of points and moves the train by gravity. Asking for a ride sets `me.riding` to `'waiting'` until the train docks. A camera just past the top takes a photo by itself, and Space takes more.

`photos.js` runs the viewfinder on every ride. After the ride, the booth offers a print, a souvenir or, with more than one photo, a film strip. There is a caption to edit and buttons to save or share. Each kind of ride has its own title, captions and stamp in `albums`. Photos live in memory only, eight at most.

### Balloon, skydive and Powder Peak

1. Board at Airmail Harbour (`balloon.js`). Left alone, the balloon drifts from island to island.
2. J flies higher, towards the mountain. J again jumps once it is high enough.
3. The fall (`skydive.js`) can be steered. J opens the parachute, and it opens by itself near the ground. The last stretch bends towards solid ground, so nobody lands in the clouds. The empty balloon flies home.
4. On the summit, pick skis or a snowboard (`slope.js`). Skis turn faster and the board jumps higher.
5. A run scores 10 for each gate, 10 for every half turn off a ramp, 5 for one off a hop, 5 for big air off a ramp, 20 for a hug from the yeti and 15 for no falls. The yeti may turn up from the second run on.
6. Coach Waddle, a penguin, gives the verdict at the lodge. The chairlift goes back up.

`course` in `map.js` places the gates, ramps, trees and rocks, as distance from the top and distance from the middle. The crash lines depend on what was hit.

### Principle Grove

- **Treehouse.** Climb the ladder, ring the bell with J and take photos from the deck (`giantTree` and `treehouse` in `islands.js`).
- **Waterfall.** E launches a paper boat, and the camera looks over the edge to follow it. By day there is a rainbow in the mist. After dark the water falls into a portal instead. `tour.js` ages `world.boat` and clears it after five seconds.

### Flashlight

`torch.js` turns on with F. By day it makes little difference. In dark mode it darkens everything outside the beam and shows glowing footprints that lead to gems still hidden on that island. The beam starts at the lens in his hand. `held()` records where the lens was drawn and on which canvas, so photos get the right beam too.

### Mini games

`manifest.games` lists them with their goals and wording. `games.js` holds one function for each, which returns `update`, `draw`, input handlers and a `score`. `arcade.js` runs the popup, the pause and the results. The world stops while a game is open. Losing focus pauses a game and lets go of any held keys.

| Game | Where | Star at |
| --- | --- | --- |
| Bug Bash | Pipeline Park | 60 points |
| Stack It | Blueprint Yard | 15 floors |
| Gone Fishing | Campfire Cove | 50 points |
| Night Flight | Inkwell Library | 50 points |

The cabinet in Campfire Cove is different: E leaves the tour for Wait for Me!, which is a page of its own.

### Welcome, passport and postcard

The first visit opens a boarding pass and a six-page guide (`book.js`). Until it closes, the camera shows the whole world. The passport shows progress, badges, stars and gem hints, and has **Start over**, which clears everything and brings the welcome back.

The 100% counts landmarks, orbs, guides and gems. Games and rides are a bonus. Badges are listed in `manifest.badges`, with their rules in `progress.js`.

The postcard is a 1200 × 630 picture with an explorer title, made from how far someone got and the kind of orb they read most. Share links look like `#from=percent.gems.badges.rank.mood`. They hold a few small numbers, are checked strictly and greet whoever opens them.

`sharing()` in `ui.js` makes the buttons under every picture. **Share picture and text** opens the device's own share menu, and comes first on touch screens. The LinkedIn, X and WhatsApp buttons are web links, which can't carry a picture. X and WhatsApp open with the text filled in, and the picture is copied, ready to paste. LinkedIn accepts only the link, so the text is copied instead. If the browser holds back the new tab, a second press opens it. The preview under a shared link is always `public/previews/world.jpg`, because a static site can't draw one for each visitor.

### Sound

Off until the visitor turns it on. Every sound is synthesized in `audio.js` from one scale, and a failure there never affects anything else.

### Themes and motion

Light is a daylight paper model with ink edges. Dark is the same model with glowing edges, lit windows and stars. Switching theme spreads out from the explorer's feet.

With reduced motion, the loop draws only when something changes, travel is instant, the coaster hands over the photo without the ride, and the jump and chairlift skip straight to the end. `pose()` returns one fixed time for all machinery, so never use it to measure how long something has lasted. Use `clock` or add up `dt`.

## Progress and new content

`progress.js` saves one JSON value under `world-tour:v1` in `localStorage`. It falls back to a cookie, then to memory. Before each change it checks whether another tab has saved something since, and carries on from there. Anything damaged or unknown in the saved value is ignored.

The manifest has a content hash. When it changes, returning visitors see what is new on the map, in the world and on the portfolio's World Tour links. The portfolio loads only `manifest.js` and `progress.js` for that.

- **Add an orb:** add an entry to a spot's `orbs`. It finds its own place.
- **Add an island:** add a spot with a `place`. Without a layout, artwork or link of its own, it gets a plain obelisk and a flag bridge to its nearest neighbour.
- **Flag a rewrite as new:** raise the entry's `rev`.
- **Add a game:** add it to `manifest.games` and `games.js`, then give its island a stand in `layouts` and `builders`.
- **Add a script:** list it in `index.html` and in the `test` command in `package.json`. Start it with the same copyright notice as the others.

## Links from the portfolio

- The header, on screens wider than 1120px, with two lines that run round it.
- A card on the cover, on screens up to 1120px wide, where the header links are hidden.
- The same card in the journal's Workart entry, at every size.
- A button in the slide index.

The cards use `day.webp` and `night.webp`, the same view of the tour in each theme. The link preview is `public/previews/world.jpg`. All three were captured from the tour itself. The label covers the bottom of a card, so the coaster, treehouse and explorer stay in the upper two thirds of its picture. The cards are left out of print, so the résumé isn't affected.

The cover has to fit one screen on common phones and laptops. The browser tests measure this at many sizes, so check them after any change to `.hero`.

The cards have a day and a night picture, and only the one on show is downloaded. `theme.js` sets the theme before anything is drawn, and `loading="lazy"` holds a picture back until it is near the screen.

## Search engines and AI answers

Many crawlers never run scripts, and the islands are a canvas, so `index.html` also describes the tour in plain words under **About the World Tour**. Visitors find it at the end of the **List** panel, or on the page itself without JavaScript. The structured data in the page's head repeats the main facts, along with the copyright. Update both when an island or a mini game is added. A test checks that they are all named.

Only a site's root `robots.txt` counts, and this site has none of its own there, so search engines learn about the sitemap from Google Search Console and Bing Webmaster Tools.

### How updates reach visitors

GitHub Pages lets a browser keep each file for ten minutes. `scripts/build.mjs` adds a hash of the contents to the address of every script and stylesheet, such as `map.js?v=2ea227e73e`. A changed file gets a new address, so a page never mixes new code with old, and unchanged files stay cached. The page itself can be up to ten minutes old, and an open tab changes when it is reloaded. Nobody needs to clear a cache.

- The islands, props and characters are drawn by the scripts, so this covers them too.
- Link scripts and stylesheets from HTML with a path that starts with a dot. Those are the ones the build looks for.
- Pictures and fonts keep their addresses. Give a replacement a new file name if it has to show at once.
- Moving things is safe for saved progress, which goes by id. Renaming an id makes it new again for everyone.

## Testing

```sh
npm test
npm run build
npm run test:browser
```

`npm test` covers the content, progress, geography, routes, ski run and share links. The browser tests play through the welcome, map, games, rides, photos, treehouse and flashlight, and check accessibility in both themes.

In the console, `WorldTour.tour` makes most things quick to try:

```js
const { act, targets, travel } = WorldTour.tour;
travel('principles');
act(targets.find(({ kind }) => kind === 'balloon'));
act(targets.find(({ gear }) => gear === 'ski'));
```

After a visual change, look at both themes, a phone width and reduced motion, and walk every bridge near whatever moved.

## Where things stand

Everything described here is built. It has been played through in Chrome on a Mac, in both themes, at phone size and with reduced motion. Still to try: Safari, Firefox, a physical phone, and the sounds by ear.
