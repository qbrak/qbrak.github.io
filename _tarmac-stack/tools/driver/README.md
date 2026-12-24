# The driver

`src/render/driver*.ts` and `cockpit.ts` are the driver and his controls. `driver-data.ts` is generated: do not edit it.

## Use
- `await loadDriver()` once before the first `TowScene.load`. `new DriverMesh()` throws without it.
- `new DriverMesh()` takes no arguments. It brings its own seat, wheel, column, pedals and gear lever. Its origin is the seat cushion, 0.3 m above the deck.
- Each frame, fill in `driver.scene` (steer, drive, speed, brake, and points in his own frame: nose, tipL, tipR, tail, goal, danger, gap, hooking) and call `driver.update(dt)`.
- `driver.pov = true` hides the head for a camera at `driver.eye`. `mind.bump()` makes him wince. `thumbsUp(on)`, `shiftGear()`, `mood` and `lookAt` direct him. Call `dispose()` when dropping him.

## Rebuild the data
The shapes, skin, hair and clothes start from MakeHuman's assets, released as CC0 1.0 (no credit required): https://static.makehumancommunity.org/about/license.html. The files were read from the Ubuntu 18.04 package `makehuman-data` 1.1.1, whose headers predate that release and still say AGPL.
Set `D` in `mh.py` to the unpacked `data/` folder and the paths in `build.sh`, then run it. `person.py` holds his proportions, `paint.py` his skin and clothes. Needs numpy, scipy and Pillow.
