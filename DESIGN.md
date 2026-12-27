# How Pencilkeep is designed

A guide for reading the code. Each choice says what was decided, why, and what it cost.
Line numbers match the files as copied on 24 December 2026.

## Where things are

| File | What it does | Read it for |
|---|---|---|
| [index.html](index.html) | The website's front page. The tabletop doesn't need it | A page built with only HTML and CSS |
| [play.html](play.html) | The tabletop's page structure and all its styling | The paper look of buttons and panels, the phone layout |
| [engine.js](engine.js) | The 3D pencil renderer | How drawing is faked with maths |
| [art.js](art.js) | Paper minis and their stats | Adding a creature |
| [rules.js](rules.js) | 5.5e rules with no page code in them | Conditions, attacks, spell areas |
| [props.js](props.js) | Prop builder | Turning a list of shapes into a 3D object |
| [maps.js](maps.js) | Draws random battle maps | Procedural generation |
| [world.js](world.js) | Hex world map and travel | Hex grid maths |
| [binder.js](binder.js) | The adventure binder: chapters, scenes, notes and map links | Saving text while it's being typed |
| [monsters.js](monsters.js) | The 330 creatures of the free 5.5e rules, as data | Made by [tools/make-monsters.mjs](tools/make-monsters.mjs), so don't edit it by hand |
| [library.js](library.js) | Finding monsters, reading their stats and keeping your own | Showing the same list as a page and as a picker |
| [people.js](people.js) | The people of the adventure, their minis and their scenes | A link that is stored on one side only |
| [stickers.js](stickers.js) | Furniture stickers and painted backgrounds for the scene view | Drawing a whole room from a few lines |
| [stage.js](stage.js) | The scene view: layers, dragging, and what players see | Layers on a flat canvas |
| [encounter.js](encounter.js) | A scene's monsters, and setting them on its map | Finding clear floor for a whole group |
| [share.js](share.js) | Saving one mini, prop or map to a file, and adding one to a table | One cleaning step used both ways, so files can be trusted |
| [app.js](app.js) | Everything else: data, sharing, tools, panels | How the pieces connect |

Suggested order: `rules.js` (short, no graphics), then `art.js`, then `app.js` lines 1 to 170, then `engine.js`.

## The big choices

### 1. Every edit goes through one function
[`change()`](app.js#L76) receives a list of "set this document to this value". It remembers the old
values, applies the new ones, sends them to other players and redraws.

- **Why:** undo, saving and sharing work for every feature automatically. The prop builder and the world map
  needed no undo code of their own.
- **Cost:** a feature that skips `change()` silently loses all three.

### 2. The table is many small documents
Each mini, pencil stroke and place is its own document. The map is cut into pieces of 24 x 4 squares, with four
characters a square ([`code`](app.js#L40), [`mapDocs()`](app.js#L54)).

- **Why:** two people moving different minis never overwrite each other, and painting one wall sends a small piece
  of map, not all of it.
- **Cost:** if two people edit the *same* document at once, the last one wins.

### 3. Nothing that arrives is trusted
Shared data and opened files could hold anything, so numbers are clamped and lists are cut to size as they are read:
[`tok()`](app.js#L66) for minis, [`parseParts()`](props.js#L11) for props. Names are added as text, never as HTML.

- **Why:** one broken or hostile document shouldn't break everybody's page.

### 4. The pencil look is calculated, not painted
There are no texture images. In [engine.js](engine.js):

- **Shading** is [`hatch()`](engine.js#L58): parallel strokes with noise added to their position and width. Darker areas
  get a second layer at another angle, which is cross-hatching ([lines 112 to 116](engine.js#L112)).
- **Edges** are drawn [twice with different wobbles](engine.js#L167), like a sketched double line.
- **The wobble depends on where the line is** ([line 170](engine.js#L170)), so a wall keeps its shape when redrawn.
- **Distant strokes fade** ([line 139](engine.js#L139)). Without this, far-off trees turned into black blobs.

- **Why:** it stays sharp at any zoom, and new objects match the style with no art to make.
- **Cost:** shader code is hard to read, and it needs a browser with WebGL 2.

### 5. No libraries and no build step
- **Why:** you can open a file, change it, reload and see the result.
- **Cost:** about 400 lines of renderer that a library such as three.js would have supplied in part.

### 6. What you see is separate from what is true
Cutaway walls only look shorter. [`trueAt()` and `heightAt()`](app.js#L215) sit side by side: rules use the first and
drawing uses the second.

- **Why:** each player looks from a different angle, but climbing must cost the same for everyone.
- [`findRooms()`](app.js#L247) counts a square as indoors when at least 6 of 8 directions hit a wall, so a missing door doesn't
  stop a room from being a room.
- [`aimCut()`](app.js#L261) adds a little slack so a wall seen edge-on doesn't flicker up and down.

### 7. The map grows without moving anything
Squares may have negative coordinates ([line 14](app.js#L14)). Adding paper on the left makes `X0` smaller.

- **Why:** the alternative, shifting every mini, wall and drawing, would clash with someone moving a mini at that moment.

### 8. Many battle maps, without rewriting the tools
Extra maps put their own id and a `~` in front of their document ids. [`lens()`](app.js#L36) builds `S`, which holds only the
open map with the prefixes removed. `A` holds everything.

- **Why:** the tools already used `S`, so most of them never had to learn that several maps exist.

### 9. The rules advise, you decide
[`planMove()`](app.js#L750) finds the cheapest route to every square (Dijkstra's algorithm). Going too far shows a warning
instead of stopping you, and damage waits for **Apply**, **Half** or **Double**.

- **Why:** D&D is full of exceptions, and a tool that blocks a legal move is worse than one that misses an illegal one.
- [`net()`](app.js#L795) is a compact example of a rule as code: any Advantage plus any Disadvantage cancels out,
  however many of each there are.

### 10. Phones get their own layout
[`sheet()`](app.js#L967) allows one open panel at a time. Placing happens when the finger lifts, so starting a pinch
never drops a prop.

- A bug worth knowing: phones send a "click" after a tap. That click landed on the panel the tap had just opened and
  would have popped up the keyboard. The fix is one line at [`touchend`](app.js#L705).

### 11. A shared file is cleaned twice
`clean()` in [share.js](share.js) runs when a creation is saved and again when it's opened.

- **Why:** when saving, it leaves out what others shouldn't get: your heroes, the state of a fight, and anything on paper you
  cut off. When opening, it drops whatever it doesn't recognise, so a broken or hostile file can't harm the table.
- **Homemade props get a new letter** on the way in, because letters mean different things on different tables.
- **Files carry a version number,** so an older Pencilkeep can say it's too old instead of guessing.

### 12. The binder saves as you type
`flush()` in [binder.js](binder.js) keeps your words half a second after the last key, and when the page closes.

- **One stretch of typing is one Undo.** A pause of 15 seconds, or any other change, starts a new one. Without this, a paragraph
  would use up dozens of Undo steps.
- **The page is built once, then updated in place,** like the mini's card, so saving never moves the cursor.
- **A scene points to its map by id.** If the map is removed, the scene says so, and Undo mends the link.

### 13. Monsters are placed by walking, not by distance
`spots()` in [encounter.js](encounter.js) picks a clear square away from the heroes, then spreads outwards one step at a time.

- **Why:** squares that are close on paper can be on opposite sides of a wall. Walking keeps the group in one place.
- **Each scene holds a full copy of its monsters' stats,** so changing or removing a mini on a map never alters a prepared fight.
- **The difficulty guide is a plain function,** `fightLevel()` in [rules.js](rules.js). Its checks use the examples printed in the rules.

### 14. A monster is a mini that isn't on a map yet
The library, encounters, shared files and minis on a map all use the same cleaned data, from `cleanMini()` in [share.js](share.js).

- **Why:** anything made in one place works in the others with no converting.
- **Free-rules monsters only remember a name.** Their text is looked up in [monsters.js](monsters.js), so 30 goblins don't store 30 copies of it.
- **Your own monsters carry their text with them,** so a file you share is complete.
- **About 20 drawings cover 330 creatures.** A drawing marks some parts with `*`, and those take the creature's colour. One dragon drawing makes all ten kinds.

### 15. A person knows their scenes, but a scene doesn't know its people
[people.js](people.js) stores the link on the person only. A scene finds its people by asking everyone.

- **Why:** a link stored on both sides can disagree with itself. This way, removing a scene or a person never damages the other,
  and Undo brings the link back.
- **A person has one mini at a time.** The mini on the map remembers whose it is, so "Set on the map" for another scene moves
  it, wounds and all, instead of making a double.

### 16. The scene view is a flat paper theatre
[stage.js](stage.js) paints four layers from back to front: background, stickers behind, people, stickers in front.

- **Why flat:** a talking scene needs faces and mood, not distances. A plain canvas also works where the 3D table is slow.
- **The sheet is always 1600 x 900** in its own units, so a scene looks the same on a phone and a big screen.
- **A tap finds paper, not boxes.** It checks whether the picture has paper at that spot, so you can pick someone through the gap
  under a table.
- **People are linked, not copied.** The sheet only remembers who stands where, so a new picture or name shows up at once.
- **Your own picture is shrunk before it is saved,** because the browser only gives the whole table about 5 MB.

## What I would improve

- **`app.js` is too big.** It has 1,129 lines, many of them very long. Splitting out combat, dice and sharing would help most.
- **Hidden things aren't secret.** Every player's browser receives them and just doesn't draw them.
- **The checks cover the main paths, not everything.** Shared play and dice animation have none. See [CONTRIBUTING.md](CONTRIBUTING.md).
- **One comment is out of date.** [Line 28](app.js#L28) says five collections, but there are now nine.

## How it grew

It began as a map, minis and dice. Then came `rules.js` (5.5e rules), `props.js` (prop builder), `world.js` (world map) and
`maps.js` (maps for places). Cutaway walls, map size and the phone layout are in `app.js`, with some help from `engine.js`
and `play.html`.

## Running it

Double-click [play.html](play.html). It needs no internet: the fonts are in `fonts/`, with their licences.
To run it from a local web address instead, use this, then open http://localhost:8123/play.html

```powershell
python -m http.server 8123 --bind 127.0.0.1
```

This is the solo version. It saves by itself in your browser, and **Sheet**, then **Save to a file** makes a copy you can
keep or move to another computer. Each address (the file, `localhost`) has its own autosave, so use a file to move between them.
It has no shared play, and editing these files doesn't change the live artifact.

The name is Pencilkeep. To change it, edit `index.html`, `play.html` (the title, the heading and the opening
screen) and the saved file's name in `app.js` (`fileName`). The icon is [icon.svg](icon.svg).

## Small things to try

1. In `rules.js`, change the wording of a condition and hover over it on a mini's card.
2. In `engine.js` line 37, change `SUN` and watch the shadows move.
3. In `art.js`, copy the `knight` entry, rename it and change a colour. It appears in the Minis tray.
