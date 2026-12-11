# NFSU2 Design Garage

Web app (React, Vite, single-file build): plan the look of a Need for Speed Underground 2 car and write
it into a savegame. Split off from Dyno Garage (`../DynoOptimizer`) on 2026-12-05; `src/save/`,
`src/physics/`, `src/data/`, the car pictures and `tools/headless/` started as copies of it. A fix in the
savegame code belongs in both projects: compare the folders with `git diff --no-index`.
The owner wants to do as little by hand as possible: verify against the game yourself, headless.

## Commands

| Command | What it does | Needs |
|---|---|---|
| `npm test` | planner and savegame tests | nothing |
| `npm run build` | writes `dist/index.html` | nothing |
| `npm run game:verify` | the garage and career writing (`verify-save.mjs`) and random looks loaded by the game's own loader (`verify-planner.mjs`) | snapshot |
| `npm run game:stock` | regenerates `src/data/stockcars.json` and `career.json` | snapshot |
| `npm run game:render [-- CAR --out DIR]` | renders `src/assets/cars/*.webp` from `../CARS` (no running game) | Python, numpy, Pillow |
| `npm run extract:planner` | writes `src/data/planner.json` (names, colours, keys; no models) from `../GLOBAL/GLOBALB.BUN` and the `../CARS` tables | unmodified game |
| `npm run game:snapshot` | builds the helpers and copies the memory of the running game | game running once, VS C++ Build Tools |

Never ask the owner to look at the game or to drive it when the headless tools can answer.
`tools/headless/data/speed2.snapshot` is a hard link to the snapshot of Dyno Garage (about 800 MB, no
extra disk space). After `npm run game:snapshot` in either project the other one still holds the old
file: link it again. The snapshot stays local; do not copy or upload it.

## Car pictures (`tools/render/`)

Only the rendered pictures belong in the project. Never copy, commit or publish the game's model or
texture files or anything extracted from them (meshes, textures): decided by the owner.
`nfs.py` reads `GEOMETRY.BIN`/`TEXTURES.BIN` (JDLZ blocks; HUFF textures are skipped), parts are found
by the hash of their name (`<CAR>_KIT00_<PART>_A`). Car space: x forward, y left, z up; the wheel
model shows its face towards -y. Wheel positions come from the car type table in `GlobalB.lzc`.
The three custom cars are rendered the same way from a game folder whose `CARS/<car>` holds the mod's files
(`render_cars.py HS2000 INTEGRA IMPREZA25 --game <folder>`); their wheel places come from `src/data/newcars.json`.

## Headless helper

`tools/headless/dyno.exe` maps the snapshot into a new 32-bit process at the original addresses and
calls the game's functions (`oracle.mjs`). Its tuning commands are only used by Dyno Garage.

## Car planner (`src/planner/`, `src/ui/planner/`)

A car record holds 170 part keys (`records.js`); `model.js` names the slots and offers per car what the
game offers (`GLOBALB.BUN` part table and its slot table, chunk `0x34607`). Name hash:
`h = 0xffffffff; h = h*33 + c`, so a model or texture is `extend(partKey, suffix)`.

The app ships no models. 3D (`planner/game/`) reads them from the folder the player picks, in memory
only. Without that folder the planner does not open (`FolderGate.jsx`), decided by the owner on 2026-12-05:
without the game files the planner is of no use. Lamp models name stand-in textures
(`BRAKELIGHT_LEFT`, `HEADLIGHT_GLASS_RIGHT`, …) that the chosen style replaces; decal layout models name
`DUMMY_DECAL1..8`, one quad per position, filled with the brand's `_RECT` (windows: `_WIDE`) texture;
shared spoilers, mirrors, scoops and exhausts sit on mount markers (chunk `0x13401a`).

Car shader (`planner/game/gameShader.js`): where the chosen folder is the whole game folder, the car
effect is read from `speed2.exe` and translated to GLSL in memory, with the light materials of
`GLOBALB.BUN` and the garage's environment cube of `FRONTEND/PLATFORMS/Crib01.BIN` (camera space); the
light coefficients are ours. `garage.js` draws that platform file's models (24 byte points with baked
colour) around the car. Never put the shader, a listing or a translation
of it into the project: tests use made-up instructions.

Rims are offered by tyre size: byte `0xdc` of the car type table (23 to 34), not the stock rim's value.
Brakes are slot 27 only; cars the game saved keep slot 28 at the dealer's part.
Spinner rims (brand `SPINNER` in `WHEELS`) carry a second model, `<key>_SPIN_A`, whose face turns in
3D (`view.js`'s `motionOf`); the game needs no extra slot for this, so nothing is written beyond the
ordinary rim slots 29/30.

Doors, hood and trunk open on their own hinge, read from `CARS/<car>/PARTS_ANIMATIONS.bin`
(`game/poses.js`): each names one of the game's `<CAR>_ZAM_...` animations (`TRUNK_REG`, `HOOD_REG`,
`LEFT_DOOR_REG`/`_SCISSOR`/`_SUICIDE`, `LEFT_DOOR_WIDE1..4`) as unit quaternions; only the widest
rotation is kept. The Stage view poses the car to match the open choice (trunk audio, engine, door
style) and offers Doors/Hood/Trunk/Lights off/Bounce buttons. Neon draws as glowing tube geometry
between marker pairs the models carry (`FRONT/SIDE/REAR_NEON_n_START/END` under the car,
`CABIN_NEON_START/END_n` in the body, `ENGINE_NEON_START/END_n` on the engine,
`MARKER_TRUNK_NEON_START/END_n` on the trunk audio layout); "Lights off" dims the garage light so the
glow reads, and a pulsing neon colour brightens and dims with time. The trunk audio parts (slots 35-46,
collection `AUDIO`) sit on `MARKER_AUDIO_COMP_0..11` of the chosen audio layout model; subwoofers share
one model per brand and size (no model of their own, found by name).

`design.js` is the shared JSON (car, look slots, name, author); `readDesign` only lets through keys the
car offers, so a stranger's file cannot put anything else into a savegame. `random.js` throws looks from
the same offers. The opened savegame (`save/session.js`) and the game folder handle are kept in
IndexedDB (`keep.js`, database `design-garage`, apart from Dyno Garage's on the same site); the planner's
state in localStorage (`nfsu2-planner`, the key it had in Dyno Garage, so plans carry over). Design
files say `app: 'design-garage'`; `readDesign` still takes the older `dyno-garage`.

`tools/headless/verify-planner.mjs` (part of `game:verify`) writes random looks into synthetic profiles
and loads them with the game's own loader. How a planned car looks in the running game is not checked.
A browser check can stand in for the folder dialog with a made-up `window.showDirectoryPicker` that
reads `CARS/` through a local read-only server.

## Savegames (`src/save/`)

Profile = 54966 bytes with three EA CRC32 checksums; car records are described in `records.js`,
their positions in `profile.js`, adding/removing/unlocking cars in `slots.js`, career progress in
`career.js`. Write only what the player's action covers. The rating in a record is the stock rating:
never overwrite it. Treat the player's save files as read-only; test with copies or synthetic
profiles (`test/synthetic.js`).

nfsu2.xyz exports a ZIP: profile, `GARAGE.DAT` (career slots 6–10) and `MODPARTS.DAT`. Both carry an
FNV-1a 64 of the profile's cars part (`web.js`); renew it whenever the cars change, or the browser game
ignores the file.

| Address | Function (headless commands `newcar`, `dumpcars`, `cars`, `career`) |
|---|---|
| `0x5348e0` / `0x516b90` | buys a car into a career slot / creates it from the dealer's stock entry |
| `0x5166b0` / `0x516850` | saves / loads the player's cars |
| `0x529230` / `0x528a60` | loads the career / career statistics |
| `0x515360` / `0x5155a0` | is a part level open (EAX part, EDI level) / performance part bought |

In a hidden Browser pane Chromium holds back a dialog's `close` event until a frame is drawn; a
scripted browser check has to dispatch it on the closed dialog.

## Layout

The desktop target is a 1920×1080 monitor: at 125 % Windows scaling (what the owner uses) that is
about 1536×826 CSS px, at 100 % about 1920×950. Only the page scrolls: no column gets a scrollbar of its own. The exception is the
planner (`.page-fit`): it fills the window and only its list of choices (`.plan-scroll`) scrolls; under
32rem of height it becomes an ordinary page. Button classes sit in `@layer components`, so utilities on
a button win.
Pages are chosen by the address hash (`src/ui/usePage.js`).

Phone means narrower than 48rem (`PHONE` in `src/ui/useMedia.js`, the same width in `src/index.css`): pages
as a bottom bar. Check 320 and 375 px. The planner is three columns from 80rem, car and choices side by side
from 56rem, stacked below; on a phone its categories are one row of symbols and the stage keeps only its
symbol buttons (close the folder, copy and save the picture), no view buttons.

The owner wants no stock emoji: symbols come from `src/ui/Glyph.jsx`, the logo from `src/ui/Logo.jsx`.
Texts stay short.
Wording in all 8 languages: "savegame" (Spielstand) everywhere, never backup or profile for the whole thing; "open" =
pick a file, "download" = hand a file to the browser, "save" = write it; undo/redo in the planner, "reset part" per
item, "discard all" for everything; "random" for every dice; "slot" only for garage slots, decals have "positions".

## Versions and custom cars (Underground 2 Revived)

The player picks the game once (`prefs.version`: `original` = PC game, `revived` = nfsu2.xyz; `VersionAsk.jsx`,
switch in the top bar, `ui/version.js`). Original hides the custom cars, slots 6-20 hints and own-colour notes;
opening a nfsu2.xyz backup switches to Revived. Most players are on Revived.

Revived has three custom cars (HS2000 = S2000, INTEGRA, IMPREZA25). The profile holds each as the stock car it is
built on (RSX, RSX, IMPREZAWRX); `MODPARTS.DAT` names it per slot handle (kind 12: handle, car hash, base hash, 0, id,
tag, kind) and keeps its changed parts (kind 15: handle, four packed slot numbers, four keys, id). The tag is FNV-1a 64
over bytes 28..712 of the base car's record (`identityTag`). `savefile.js` (`withCustom`, `putCustomLook`) turns that
into a car with its own name and keys; the Savegame Editor tunes it as its base car (`physicsId`). Own colours are kind
11 entries by part slot and colour key (`customColours`). Brake discs are kind 19 under slot 0xff, key 0: an own colour
(flag 1 = Metallic, hue 0) or, in place of 0xff, the number of one of the eight finishes (1-8, rest 0; `DISC_PRESETS`).
A kind 15 entry with fewer than four parts fills up with slot 0xff, key 0. Own neon colours (underglow, engine, trunk)
are kind 11 on the neon's slot (0x9a...) with the chosen neon's key, flag 0; the nitrous flame is kind 5, key 0, the
colour's number (1-9, the shop's order red to white; read as `FLAME_SLOT` 0x100) where the slot would be. Gauges,
hydraulics, doors and nitrous purge are ordinary record keys (slots 160-166). A backup without MODPARTS2.DAT gets one
(header and head entry of MODPARTS.DAT, `newModParts`) when a car of slots 11-20 is written, as the game makes it.
UG1 parts are not in the record: it holds a stand-in (the hatch spoiler the UG1 one copies, no vinyl), and kind 0 keeps
the real one (handle, car hash, slot, UG1 key, stand-in, record tag; `modParts`). On a custom car that entry names the
base car's hash, like the record. Read from real backups of 2026-12-11, rewritten byte for byte. Not known: the tag of a
custom car's disc entry (kind 19 under the custom car's hash, not the record's tag), so the editor leaves its colours alone.
`tools/extract_newcars.mjs <folder>` writes `src/data/newcars.json` (names, part keys, numbers) from the mod's
`NEWCARS.DAT`; `data/custom.js` merges it. `tools/extract_ug1.mjs <folder>` writes `src/data/ug1.json` from
`UG1VINYLS.DAT` and `UG1SPOILERS.DAT`: 254 Underground 1 vinyls (key = hash of the part name, as the game's; some
for a few cars only) and 43 hatch spoilers on A3, CORSA, FOCUS, GOLF, PEUGOT, PEUGOT106 (key, the game's hatch spoiler
it copies, models in `CARS/SPOILER_HATCH/GEOMETRY_UG1.BIN`, drawn only where the chosen folder has that file).
`openPlanner(..., { revived })` offers them for Revived only, the vinyls on the 18 cars of Underground 1 only
(`vinylCars`; all car bits set means those, not every car). Their pictures (`<CAR>_<part name>` and `_MASK`) are in
nfsu2.xyz's vinyl packs `VINYLPACKS/CARS/<car>/VINYLS.BIN` (`nfs.vinylPack`): "VPAK", the game's texture pack up to its
data, then SLIM blocks found by the sizes in its table. SLIM (`nfs.unSlim`, `game/lzma.js`) is raw LZMA, header first,
pixels as ranks of the palette sorted by green, red, blue, alpha; the smaller mipmaps are left empty. Worked out from
the game module (read only, never run or changed). The packs are mod files like the models: `MODS` holds
`VINYLPACKS/CARS/<car>/VINYLS.BIN`, deploy puts them in `mods/VINYLPACKS/<car>/`, `files.js` reads them from there. The model files are not in the repository: `MODS=<folder> npm run deploy`
puts them on the page branch (`mods/<car>/`), `planner/game/files.js` reads them from there. The mods' licence needs
the author's approval before every public release.

The first visit shows one dialog (`VersionAsk.jsx`: a few lines on what the tool does, then the version question).
Revived players mostly have no PC game folder: the planner's gate (`FolderGate.jsx`) says so and points to the
Savegame Editor. Saving is one step in the planner: "Apply and save" (`ToSave.jsx`) puts the look into the garage and
calls `garage.askSave()`; the top bar's `SaveButton.jsx` answers it (a question for a file the browser may write, a
download otherwise). After a ZIP the status line names the way back into nfsu2.xyz (savegames, restore) and links to it.

## Savegame Editor (`src/ui/MyGarage.jsx`, `GarageSlots.jsx`, `CareerPanel.jsx`, `AdvancedPanel.jsx`)

Cars: copy / swap places / reset to series (`copyCar`, `swapCars`, `resetCar` in `savefile.js`, record conversion
`carRecord` in `records.js`; own colours of MODPARTS.DAT travel along; custom cars are excluded). Career: story stage
(`setStage`: the stages before it end with their ending event, the others open) and races per stage or one by one
(`setRaces`, `careerRaces`; races have no names in the game data, so they are numbered per kind). Backups from
nfsu2.xyz always show all 20 slots: `withGarageFiles` makes a missing GARAGE.DAT / GARAGE2.DAT (bound to the profile)
when a car first goes into slot 6-20. Profiles of a backup can be copied (`duplicateProfile`, names up to 7 chars) or
removed (`deleteProfile`); "Erweitert" shows the files and what saving will write. None of this is tested in the real
game; `game:verify`'s `career` command crashed in the headless tool on 2026-12-07 (not caused by the editor).
Dyno Garage carries the same editor: copy the save files, the three UI files and the i18n keys over.
