<div align="center">

<img src="docs/assets/logo.svg" width="320" alt="Design Garage logo">

# Design Garage

**Plan the look of your Need for Speed Underground 2 car in your browser, then put it into your savegame.**

Body kits, rims, paint, vinyls and decals: only what the game offers for that car.
**Needs your own copy of the game:** the planner is built from your NFSU2 folder.
**Nothing to install, nothing uploaded.** Your savegame and game files never leave your computer.

[![Open in the browser](https://img.shields.io/badge/open-in%20the%20browser-2bb8e0)](https://botawesome.github.io/nfsu2-design-garage/)
[![License: Unlicense](https://img.shields.io/badge/license-Unlicense-1a1c19)](LICENSE)
![One HTML file](https://img.shields.io/badge/offline-one%20HTML%20file-2b2b2b)
![8 languages](https://img.shields.io/badge/languages-8-2b2b2b)

[**Open the tool**](https://botawesome.github.io/nfsu2-design-garage/) ·
[Planner](#planner) ·
[Savegame editor](#savegames) ·
[Build from source](#build-from-source)

</div>

Tuning, dyno and Auto Tune live in the sister tool [Dyno Garage](https://github.com/BotAwesome/nfsu2-dyno-garage).

<a name="planner"></a>
## Planner

Build the look of a car before you buy it: body kits and widebody, spoiler, mirrors, lamps, exhaust,
rims and brakes, the game's paints, four vinyl layers with three colours each, decals, neon, HUD and
audio – only the parts and colours the game offers for that car.

- **Your own game files.** The planner opens once you choose your NFSU2 folder (the one with `CARS` and
  `GLOBAL`): the car in 3D, a picture of every part and the decals. The models are read on your
  computer, nothing is uploaded, and this repository contains none of them. Audio, HUD, engine looks and
  some extras are saved but not drawn on the car. Chrome and Edge remember the folder.
- **Shuffle:** a random look for the whole car or just the open category; **Undo** takes it back.
- **Plans** are kept in your browser, with undo, and a look can be carried over to another car as far as
  its parts exist there.
- **Share** a design as a small JSON file or text, with a name and your name as author. It holds the car
  and the chosen parts, nothing else of your savegame; loading one only accepts parts the game offers
  for that car. Designs saved with Dyno Garage before the split still load.
- **Into your savegame:** onto one of your cars, or as a new car into a free slot; optionally all parts of
  that car are marked as bought. The file changes only when you press **Save**.

Edited cars may break the rules of an online service; use planned cars in your own game.

<a name="savegames"></a>
## Savegame editor

1. Press **Open my savegame** (or drop the file on it): a PC profile (`SAVEGAMES\NFS Underground 2\<name>\<name>`) or the ZIP backup exported by nfsu2.xyz.
2. Pick one of your cars: career, My Cars, or the extra garage slots of nfsu2.xyz.
3. Press **Save**. Chrome and Edge can write straight into the opened file (the original is downloaded as `.backup` first); otherwise the changed file is downloaded.

Close the game before replacing a profile.

| Action | What happens |
|---|---|
| **Add a car** (empty slot) / **Swap car** | any of the 31 cars arrives as from the dealer: stock, free. A locked career slot opens. |
| **Remove car** | the slot becomes free. One of the career slots 1–5 always keeps a car. |
| **Unlock all parts** (one career car or all) | every part is marked as bought for that car. |
| **Set money** | 0 to 999,999,999. |
| **Show shops on the map** | only the shops your career has already earned. |
| **Complete the career** | every race and photo goal counts as won, the story ends, shops, parts and dealer cars open. |

Only what you changed is written: the checksums are renewed and every other byte stays. The opened
savegame, with its unsaved changes, is kept in your browser, so a reload loses nothing.

## Checked against the game

`npm run game:verify` writes edited garages and random looks into artificial savegames and loads them
with the game's own code, without opening the game. How a planned car looks in the running game is not
checked automatically.

<a name="build-from-source"></a>
## Build from source

You need [Node.js](https://nodejs.org) 22.12 or newer.

```bash
npm install
npm run dev
```

| Command | What it does | Also needs |
|---|---|---|
| `npm test` | tests of the planner and the savegame handling | |
| `npm run build` | writes `dist/index.html`, the whole tool in one file | |
| `npm run deploy` | tests, builds and publishes the page | push access |
| `npm run extract:planner` | reads the part lists (names, colours, slots) | the unmodified game |
| `npm run game:verify` | loads written savegames with the game's code | a local snapshot of the game |
| `npm run game:stock` | reads dealer cars and career tables | a local snapshot of the game |
| `npm run game:render` | renders the car pictures from the installed game | the game, Python with numpy and Pillow |

| Path | What |
|---|---|
| `src/planner/` | choices per car, colours, designs, and the 3D view of the player's own game files |
| `src/save/` | savegame, garage, career and ZIP reading and writing |
| `src/physics/` | car packages and stock values the savegame needs |
| `src/ui/` | the interface, with its own symbols (`Glyph.jsx`) and logo (`Logo.jsx`) |
| `src/i18n/` | languages and units |
| `src/data/` | car, stock car, career and part list values read from the game |
| `src/assets/cars/` | rendered car pictures |
| `tools/headless/` | checks against the game without opening it |
| `tools/render/` | renders the car pictures; model and texture files are only read and never part of this repository |
| `test/` | tests with artificial savegames |

## Credits and license

The career rules follow the [NFSU2 Savegame Editor](https://github.com/hackch/NFSU2-Savegame-Editor) by hackch (MIT, see [THIRD-PARTY.md](THIRD-PARTY.md)). The tool is built with [React](https://react.dev), [Tailwind CSS](https://tailwindcss.com) and [Vite](https://vite.dev).

The code of this tool is released into the public domain ([Unlicense](LICENSE)): use, change and share it however you like, no credit needed.

This does not cover *Need for Speed Underground 2* itself: the game, its name, the car values read from its files (`src/data/`) and the pictures rendered from its car models (`src/assets/cars/`) belong to their owners. Unofficial fan tool, not affiliated with or endorsed by Electronic Arts.
