# Contributing

Thanks for helping! There is no build step: edit a file, reload `play.html` and look.

## Before you start

Read [DESIGN.md](DESIGN.md). It says which file does what and why. The most important rule is that every edit to the
table goes through `change()` in `app.js`, which is what makes undo and saving work.

## Checks

You need [Node](https://nodejs.org) 22 or newer, and Chrome or Edge. There is nothing to install.

```
npm test
```

| File | What it checks |
|---|---|
| `tests/rules.test.mjs` | Attacks, saves, areas, stats and drawn maps |
| `tests/files.test.mjs` | Nothing is missing from the pages or the download |
| `tests/site.test.mjs` | The front page fits every screen and its buttons work |
| `tests/save.test.mjs` | Saving, opening and autosave, offline |
| `tests/share.test.mjs` | Saving, previewing and adding one creation, and refusing bad files |
| `tests/binder.test.mjs` | Writing, ordering and linking scenes, undo, and hiding them from players |
| `tests/library.test.mjs` | Finding monsters, keeping your own, files, reloads and damaged entries |
| `tests/people.test.mjs` | People's pages, their scenes and minis, undo, damaged entries, and hiding them from players |
| `tests/stage.test.mjs` | The scene view's layers, dragging, what players see, your own pictures, and phones |
| `tests/encounter.test.mjs` | Preparing monsters, the difficulty guide and setting them on every kind of map |
| `tests/play.test.mjs` | Moving, damage, undo, linked maps and travel |
| `tests/phone.test.mjs` | The phone layout and touch controls |

If your browser isn't found, set the `CHROME` environment variable to its path.
After changing how something looks, `npm run screenshots` remakes the pictures in `docs/`.

## The website

`npm run site` gathers the front page, the tabletop and a fresh download ZIP into `site/`. On GitHub, the **Website** action
runs the checks, does the same and puts the result online. It only runs when someone starts it.

## Easy first changes

- **Add a mini:** copy an entry in `art.js`. It appears in the Minis tray by itself.
- **Add a sticker or a background for the scene view:** copy an entry in `stickers.js`. It appears in the tray by itself.
- **Add a starter prop:** see `SAMPLES` in `props.js`.
- **Add a kind of battle map:** see `sketchBattle` in `maps.js`.

Only add monsters and rules text from the SRD 5.2.1, or your own. Other books aren't free to share.
