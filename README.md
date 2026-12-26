# <img src="icon.svg" width="36" alt=""> Pencilkeep

A 3D tabletop for roleplaying games that looks like you drew it in a notebook. Build battle maps, move paper minis,
roll paper dice and travel across a hex world map. Works with 5.5e rules.

![A crypt drawn in pencil on graph paper, with paper minis of heroes and monsters](docs/battle.webp)

## Start playing

1. Download this project as a ZIP and unzip it.
2. Double-click `play.html`.

That's all. There's no account and nothing to install, and it works without the internet. You need an up-to-date
browser that supports WebGL 2.

> **This is a solo version.** It runs on one screen: for a game master at the table, for sharing your screen or for playing alone.
> Playing together from different computers is planned, but doesn't work yet.

## What it does

- **Maps:** paint land, raise walls and hills, add props, or have a dungeon, village or castle drawn for you.
  Walls that block your view lower themselves.
- **Minis:** 11 paper cut-outs, or draw your own.
- **5.5e rules:** movement costs, attacks, conditions, death saves, spell areas and turn order. It advises, and you decide.
- **Prop builder:** stack paper shapes into your own furniture, statues and wagons.
- **World map:** a hex map with travel paces, roads, unexplored land and a journal. Each place can have its own battle map.
- **Phones:** a touch layout with pinch, twist and drag.

| World map | Prop builder | Phone |
|---|---|---|
| ![A hex map with forests, mountains, sea and roads](docs/world.webp) | ![Paper shapes stacked into a statue beside a knight](docs/props.webp) | ![The table on a phone, with tools along the bottom](docs/phone.webp) |

## Keeping your game

The table saves itself in your browser. To make a backup or move to another computer, choose **Sheet**, then **Save to a file**.
Do this before clearing your browser's data, which also clears the autosave.

## For the curious

It's plain JavaScript with no libraries and no build step.

- [DESIGN.md](DESIGN.md): how it works, and why it was made this way
- [CONTRIBUTING.md](CONTRIBUTING.md): how to change it and run the checks

## License

The code is under the [MIT License](LICENSE). The rules material and fonts have their own licenses, listed in [CREDITS.md](CREDITS.md).
This is an unofficial project, not affiliated with Wizards of the Coast.
