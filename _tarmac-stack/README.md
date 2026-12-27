# Tarmac Stack

A physics engine for towing real aircraft with a tug and towbar, and a small game built on it.

    npm install
    npm run dev        # http://localhost:5173
    npm test           # physics, data and level checks
    npm run looks      # compares pictures of the built game, see "Looking at the picture"
    npm run typecheck
    npm run build      # static site in dist/

## Layout

- `src/engine` is the simulation. It has no graphics or browser code, so it also runs in Node. It uses Rapier for rigid bodies and collisions.
  - `specs.ts`: aircraft, towbars, tugs and surfaces. Add an aircraft by adding an entry here.
  - `airframe.ts`: turns a spec into a 3D shape, used for both collisions and drawing.
  - `body.ts`: tyres. `towbar.ts`: bar, ring joint, pins and limits. `world.ts`: the fixed 240 Hz step, hooking, contacts, clearances, save and restore.
- `src/render` draws a world with Three.js.
- `src/game` holds the jobs, controls and instruments. `scripts/solve.ts` finds a parking plan for each job: `scripts/run-ts.sh scripts/solve.ts src/game/plans.json`.

## Minimal use

```ts
const world = await TowWorld.create();
const spec = AIRCRAFT.g58, tug = tugFor(spec), pose = { x: 0, z: 0, yaw: 0 };
world.setTug(tug, tugPoseFor(spec, tug, pose));
const baron = world.addAircraft('baron', 'g58', pose);
world.step(); world.hook(); baron.parkingBrake = false;
world.tug.throttle = -0.2;            // back the tug away: this pulls
world.advance(1 / 60);                // call once per frame
for (const e of world.drainEvents()) console.log(e);
```

## How the tow joint works

- Plane end: two pins either side of the nose gear. The bar hinges up and down. Swinging it sideways turns the nose wheel, so bar angle counts against the tow limit.
- Tug end: ring on ring. No force passes until the clearance is used up, then the rings bear on each other to pull or push. `world.extraPlay` adds slack.
- Gears: three, each forward and back. `world.tug.gear` is 1, 2 or 3 and stays as picked. The tug takes reverse by itself when the throttle goes negative, and `world.tug.lever` says where the lever stands. First pulls hardest and is slowest; third is the opposite and coasts far. `GEARS` and `REVERSE` in `vehicles.ts` set the speeds and the pull (estimates). First in reverse is what all of reverse used to be, so the proven jobs back up in first. `haste` says how quickly a gear gathers speed: gently until the slack is out, then quicker in a higher gear, and quicker still with nothing on the bar. The game sets it every frame. Changing gear going forward cuts drive for a moment; `betterGear` says when another one would suit.
- Taildragger: the bar is a triangle fixed to both main legs, so the ring is the only pivot and the tailwheel casters.
- Pins shear at `pinAxial` and `pinTurn`; the event's `cause` says why. Passing `maxTowAngle` raises an `oversteer` event.

## What is measured and what is estimated

Tow loads follow 14 CFR 25.509. The 84 kN pin is a published figure for a 737/A320 bar; bars for larger aircraft use the same share of the 25.509 load. Light-aircraft bars break at the full 25.509 load, an estimate, since no published rating was found. Tow limits have a `limitSource` when one was found, and the rest are estimates. Lengths, spans and weights mostly follow published figures. Gear positions, body profiles, tug sizes, tyre stiffness, friction and nose weight share are partly or wholly estimates.

Not modelled: the bar colliding with other objects, wind, fuel slosh, or the bar's up-and-down motion as a force (it is drawn, not simulated).

### The slope of the ramp

`src/engine/apron.ts` says how the ramp lies. `SLOPED` in it is the one switch for all of it: the picture, the physics and the buttons. It is off, so the ramp is level and nothing rolls. The rest of this part is about the game with it on. By the public laser survey (USGS 3DEP, 1 m) the main ramp falls 2.2 % to the east, very evenly. In front of `east1` it falls 0.6 % east and 1.1 % away from the door, at `east2` 1.5 % and 1.6 %, eased in over 12 m outside the door. Hangar floors are level, and so are the lessons at the training computer.

- Physics: `TowWorld.slope` pulls on every body (`slide` in `body.ts`). An aircraft starts to roll at 1.6 % (`START.aircraft`, an estimate): rolling drag is 1.2 % and it takes a little more to get going. A Q400 that got away on just under 1 degree (AAIB Bulletin 10/2020, G-JECK) bounds it from above, and the game matches its 70 m in about 65 s. A standing tug holds itself and what it tows.
- Picture: jobs are worked out and drawn on flat ground, and that is the plane of the ramp. The airport and sky lean instead, and the camera with them (`Airfield.stand`). On foot it is the other way round, because walking goes by the level floors. The slope at the two hangar sites is in the physics only.
- `lay` in `stoop.ts` joins the ramp to the level building.
- In the game: the bar can be dropped with the brakes off, by holding the button for a second (on level ground the button waits for the brakes). With its brakes off and no tug, an aircraft that points up or down the slope rolls. Across it, it stays. If the driver does not set the brakes, the line crew chocks it after 40 m, or before it reaches a parked plane, and after 2 m in First tow.
- Arrivals and the 737 turnaround lie on the slope too. A pilot who taxies in holds the aircraft with the brakes and gives more or less power (`climb` in `arrival.ts`), and is never taken for a runaway. A 737 that is dropped on the lane with its brakes off rolls east. The bag carts and the lavatory cart have no weight in the physics: they follow their tug and stand still without it.

This is a game. Use the aircraft's own placard and manual for real towing.

## Errors
`game/trouble.ts` catches errors in the loop, the buttons and loading, and a lost WebGL context, and shows them with a copy button. It also writes each step and, every few seconds, the current place to localStorage. A page that dies cannot report itself, so the next visit tells the player what it was doing and goes back there.

## Driving feel and guides
- `Tug.pace` scales gear speeds and `Tug.pickUp` caps how fast the pedal builds speed (m/s²). The game sets both from Throttle strength in the menu.
- `drive(tug, dt, feet, orders)` in `engine/vehicles.ts` is how everything on wheels is driven, from the pushback tug to the fuel truck: pedal, wheel, gears and brakes. A machine differs by its `TugSpec` only: weight, `maxSpeed`, `reverse` and `response`. Don't set `pace`, `pickUp` or `speedLimit` anywhere else; a job that has to slow somebody down passes `limit`. The snow plow is driven by it too, with quicker `pedals` in its spec; `SnowGame.drive` only shapes the wheel, so that a straight line is easy to hold. A tug that somebody on foot climbs into is driven by it too, in a small world of its own (`src/walk/tug-drive.ts`). The golf cart, the Subaru and the snow blower (`src/snow/blower.ts`) are not in the physics, and have their own way of moving.
- Trucks and crew on the ramp share `src/truck`: how they drive, how far things are apart on the ground and the way round them (`nav.ts`), and the person who gets out (`walker.ts`).
- `predictPath` rolls the hooked rig forward on geometry. The game draws wingtip and tail tracks from it, red where they would hit something. It never affects the physics.
- `game/crew.ts` is the optional ground crew that calls stop before the nose gear limit or a folded tug (76 degrees, shown on the dial as Fold). When it holds the tug it picks one way out, direction and wheel, and never stops the tug on that way.
- Jobs can have `parked` aircraft, which stay on stand and must not be touched.
- Hookup: `Towbar.ring()` says where the tug's ring sits relative to the bar's two rings, and `opening` is the largest pin that would pass the three holes. All rings have 64 mm holes and the pin is 50 mm, so it fits within 14 mm of centre, which is also the joint's free play. Drawn sizes come from the same numbers. `TowWorld.seated` is set once the pin would drop through. Driving past centre raises `bar-bump`.
- `render/driver.ts` is the driver, an invented person built from code. Views: driver (drag or tap Left, Behind, Right to look around), chase, top and rings. The player's pick is kept between jobs. The face shows only on the start and result cards.

## Shift and exhausts

`SHIFT` in `src/game/levels.ts` is the main progression. Each entry sets `hookup`, so the level opens as a hookup round and, once the pin is in, carries straight on as a move of the same aircraft. Results are kept in the browser, and the game opens at the first aircraft not yet parked. `HOOKUPS` (practice) and `LEVELS` (stacking) are in the menu.

`src/render/exhausts.ts` holds the exhausts and intakes per type, each with a note on its source or that it is an estimate.

## Hangar doors

Every hangar has a `door` in `levels.ts` and starts shut. Its panels (four to six by width, one rail each) all roll to the right, seen from the ramp, and stack in front of a bay beside the opening, within the width of the building. The button above Stop, or O, opens it from anywhere, also during the hookup.

- `Door.tick` runs once a frame from `main.ts`, not in the physics step, so the door also moves while the job is held for a walk. Its colliders are solid for aircraft and tug at every moment.
- The door never touches anything by itself. Opening, it waits; shutting, it only starts with a clear path and opens again when something comes. During a job the driver's button only opens. On foot, the push buttons at each jamb work both ways.
- `sweep()` is the space it still needs. The guide lines on the ramp and the crew's shout use it for the moment the aircraft will be there, so an early start gives no warning.
- `ROLL` and `RISE` in `engine/door.ts` set the speed. Now 14 to 27 seconds, less than the tow to the door. `test/door.test.ts` checks every hangar.

## Stack the hangar

Six hangars, 3 to 7 aircraft (`STACKS` in `src/game/levels.ts`). `src/game/stacks.json` holds one proven arrangement and
order for each, found by `scripts/stack.ts`; the tests check that every aircraft goes straight in, in that order, and that
its tug gets out. The player is free to do it another way.

- `src/engine/stack.ts` cuts each aircraft into pieces with a height range, so a low wing may stand under a high one.
- `src/game/board.ts` is the plan board. Its plan is drawn on the hangar floor.
- The repair bill is a game rule, not real prices: see `repair` in `src/game/main.ts`.

## King Airs

The King Air C90GTi is plane 2 of the shift and the King Air 350 is plane 7. Length, span, height, track, tail span, propeller and
weights are published figures (sources in `src/engine/specs.ts`). The 350's wheelbase, the nacelle shapes and
the exhaust positions are estimates: the real tow limit is on the placard on the nose gear.

Tow limits for the Bonanza (10), Baron (15), King Airs (30), Avanti (60), PC-12 (70), Citations (90) and the Falcon 900 (90) come from a lineman's list at
brycedbell.wordpress.com, which names no sources of its own. The TTx, Caravan, Air Tractor, ATR, 737 and 777 limits are still estimates.

Falcon 900: tyres and weights are from the EASA type certificate data sheet and published figures. The shape, wheelbase and engine and tail
positions are measured off a dimensioned four-view drawing of the 900DX (getoutlines.com). The kink in the wing's leading edge is left out.

The readout panel folds to two lines with a tap anywhere on it, or the I key. The choice is kept between visits (`tarmac-panel2`); on a short screen it starts folded. On touch screens `Game.clear()` measures the area no control covers and `TowScene.free` centres every shot in it.

Dropping the bar while the aircraft can still roll takes a one-second hold. Parked more than 10 degrees off the line of the space is not a clean tow.

Drawing speed: `src/render/lean.ts` joins small parts and shares corners after a job is loaded, the shadow picture is taken on every other frame and only when something moved, and `render/gfx/quality.ts` lowers the resolution when frames run slow. Three quick taps on the game's name in the menu, or F, show the numbers (`src/game/readout.ts`).

Sound asks for the `playback` audio session so an iPhone's silent switch does not mute it, and starts on touch release. The engine (`src/game/engine-sound.ts`) plays one pulse per power stroke, so its note is the firing rate: a 2.5 litre four in all three tugs, even in the white one, a little rough in the burgundy one and lumpy in the green one, with settings for each in `ENGINES`. The engine speeds are estimates. Real tugs have no reversing beeper, so there is none, and the clearance pips stay quiet in reverse. Not tried on a real iPhone. The Falcon 900 bar length (4.4 m) is an estimate.

The Bonanza is the V-tail V35B. Its size, weights, track and tail span are published figures; the wheelbase, V angle and side profile are estimates. Its job is still stored as `shift-g36`, so finished jobs stay ticked.

## Citation Encore

`c56e` is the house jet of Jacob's Jet Center, the game's own jet center. `render/encore.ts` draws it, and `OWN` in `render/aircraft-mesh.ts`
hands over to it. Size, wheelbase, track, tyres and weights are Jane's figures for the Encore. The 90 degree tow limit is the lineman's list
figure for Citations in general: no figure for the Encore itself was found. The body shape, nose overhang, engine position and window
places are fitted by eye.

## The airport

The game stands at Billings Logan (KBIL), on the Edwards Jet Center ramps. x is west and z is north.

- `render/billings.ts` draws the land, buildings, town, sky and lamps. `render/billings-data.ts` holds the baked data. `tools/billings` has the scripts that made it.
- `render/sign.ts` draws the signs of Jacob's Jet Center, the game's own name for the place. Letters: Sorts Mill Goudy, SIL Open Font License.
- `render/hangar.ts` draws the hangar round the physics walls and cuts away what blocks the camera.
- `render/hangar-door.ts` draws the door, `engine/door.ts` is the solid one, and `game/hangar-door.ts` has its button, the advice on the panel, the crew's warning and its sound.
- `Level.site` picks the place: `ramp`, `east1` or `east2`. Grip comes from Surface, unless the player lets the weather set it.
- The airfield is one even slope of 0.9 %, the main runway's published figure, eased into the level work pads (`field` in `billings.ts`). The survey is not used for it: that climbs about twice as much towards the terminal, and beside a level pad it looked like a hill. The land outside `FIELD` runs back to its real height. `ground()` is the one source of heights, so anything placed with it follows.
- `render/runways.ts` has the three runways: FAA ends, widths, end heights and standard markings. The pavement is worked out in the ground's shader, the paint is one set of strips.
- `render/infield.ts` has what lies between the pavements: how far a point is from the nearest one (`clearing`), the shape of the ditches (`dip`) and the clumps of prairie grass. `ground()` takes the ditches off its height, and the ground's shader colours the grass, greener down in a ditch. Paint and pavement lie on `drawn()`, the height of the mesh.
- Real: ground heights outside the airfield, land colour, runways, taxiways, roads, building outlines and the tower's height.
- Estimated: other building heights, doors, wall colours, lamps, the fuel farm, and where planes are parked. The big hangars' work area is drawn level. The terminal has 7 m concourses and a hall 3 m higher, scaled from a photo. The grass edge above the town is up to 7 m lower than life (`BRINK`) so that the town shows, and mountains past 60 km are drawn 1.6 times as tall (`LIFT`).
- Scenery is not in the physics: aircraft can pass through it.

## Parked planes

`render/parked-planes.ts` draws every plane that is only scenery. `PARKED` lists type, paint, place and dressing (covers, ropes, cloth, cones):
edit it to move, add or remove planes. Bodies, wings and tails come from `engine/specs.ts`, so they follow changes there. Each line
is one draw call, all planes share one picture for paint, and their shadows are painted on the ground for the sun's direction.

`Airfield.place` gets the ground a job needs and leaves out planes that would stand in it. `ParkedPlanes.clear` can also hide whole lines by name.
Paint schemes are invented and carry no registration. Windows, cowlings and covers are fitted by eye. The Cessna 172 and Piper Archer are scenery only.

## Tug

`render/tug-mesh.ts` draws every tug from its `TugSpec`: an open, slab-sided tractor in a matte sprayed liner, whose grain is painted in code.

There are three tugs of the same shape, `TugSpec.style`: burgundy; a dark green one that `styledTug` makes from the same spec with the factors in `GREEN` (more power, and pull that comes on faster, so it jerks a little); and a white one in plain smooth paint that drives exactly like the burgundy. They apply to every size. The player picks on the start card or in the menu, and the choice is kept (`tarmac-tug`).

Only the burgundy tug has a tired engine (`game/engine-life.ts`). It tires on a long or heavy tow, and while it idles for over about 40 seconds or lugs a load that will not move at full lever, coughs for 5 seconds with a hint, and dies if nobody helps. How much towing it takes is drawn anew for each job (`HAUL`), so a short job never meets it and a shift of 13 does about once. After a cough on a long tow the lever must be let go for a moment; a rest with the lever let go beforehand cools it too. Ordinary driving puts idling and lugging right. It waits while the rings are being lined up or the crew holds the tug, and time before the first touch of the lever does not count. Dead means no pull and a gentle brake; `Start engine` (key E) takes about a second. The amber engine light, on the dash and beside the camera buttons, comes on when it runs hot and blinks a code while it coughs: two flashes for idling, three for too much work. Words explain it the first two times.

The engine pulls through a torque converter: `Tug.rpm` rises first and the pull follows. `Tug.load` is how hard it works, 0 to 1. Idle and governed speed are estimates (`REVS`). `headlamps(spec)` in `render/tug-mesh.ts` says where the front and tail lamps sit; lights should take their place from it. `render/dash.ts` is the instrument plate: oil pressure, fuel, volts and temperature, hour meter, light switch, horn button and key.

 `tugLayout` places the seat, wheel arches and the leaning-out view, so the driver fits and the front tyres clear at full lock at any size. The collision box is unchanged. Wheelbases are longer than before, with more steering lock, so the turning circle is the same.

The hitch ring is where `Tug.hitch` says. The spring-loaded pin waits behind the ring and is hidden while the bar shows the same pin dropping in. The close cameras look down steeply enough to see the holes over the nose.

## The Navy Hornet

`f18` is a two-seat F/A-18D: plane 11 of the shift, a visitor parked at the end of the row in the King Air C90 and Citation 560 jobs, and in the free tow list.

- Published (fas.org, F/A-18C/D): length, span, height, track, wheelbase, tail span and weights. Outlines are measured off a three-view drawing at getoutlines.com.
- Estimated: where the wheels sit under the body, tyre sizes, fuel tanks, the 6.1 m towbar and the 75 degree tow limit. 75 degrees is how far the nose wheel steers in its high mode; no towing limit was found.
- `render/hornet-mesh.ts` builds it, apart from the other aircraft. It joins its parts by material (about 20 draw calls) and tags them with `userData.finish` and `userData.moves`.
- The canopy stands open while the chocks are in and shuts for the tow. That is only a look: the open canopy is not in the collision shape.
- Markings are generic: the grey national star and NAVY, with no aircraft number or unit.
- New spec fields any aircraft can use: `fin.pair` (two leaning fins), `strake` (wing root extension) and `pods` (tanks). They count for collisions.


## How the planes are drawn

- `engine/specs.ts` holds each body as stations (distance aft of the nose, bottom, top, width), so what you see is what collides.
- `render/plane/` holds the shared parts: `skin.ts` (glass, doors and windows that follow the body), `gear.ts`, `engines.ts`, `parts.ts`.
- `render/plane/types/<id>.ts` is one plane's paint, windows, gear, engines and fairings. Its `source` says what was measured and what is estimated.
- `node scripts/planes.mjs out.jpg q400,b350 nose,gear,quarter` draws a contact sheet. Views: pov, nose, gear, quarter, tail, side, front, top.
- Every material needs `userData.finish`, and anything that turns or hides needs `userData.moves = true`. The rest is joined by material to save draw calls.
- After changing a body or wing, run the tests. If a hangar fails, solve it again: `scripts/run-ts.sh scripts/stack.ts src/game/stacks.json <id>`.

## Looking into the main building

`render/rooms.ts` shows the lobby and the line crew's room behind the ramp windows, by day and at sunset. The rooms are not built: each pane follows the line of sight to the sides of a box and reads a small sheet of flat pictures, with the desk and chairs on a plane of their own in front. It costs one draw call and about 8 MB of picture memory. Without WebP the old glass stays.

`rooms-picture.ts` is taken from the walk-in lobby by `tools/lobby/rooms.mjs` in the lobby prototype, not drawn by hand. The windows repeat the measurements in `Buildings.office`: change both together.

The shelves under the bar in the line room hold two novels, *Catching Fire* and *Mockingjay* (`src/lobby/books.ts`, `covers()` in `mesh.ts`). The covers are our own drawings. Keep them unlike any real edition.

## Driver view and the slack in the hitch

`scene.ts` draws the tow limit a second time for the driver (`lanes` past the tug on both sides, `ahead` under the aircraft), only in the driver view and only while hooked. White is where the bar points now, and red is the limit. The lines beside the tug are moved out by half its width.

When the slack runs out, the engine reports a `clunk` with the speed at which the rings met. `slam` in `main.ts` turns that into the clang (`sound.ts`), the dip of the nose and the shudder of the driver's head (`jolt` in `scene.ts`). The load on the pin comes from the engine and is not touched. The dip is drawn larger than the engine's own, which is about half a degree at most.

## On foot

`Get up` shows when the tug and every aircraft stand still (`src/walk/foot.ts`). It loads `src/walk/together.ts`, freezes the world as it is, and hands the frames to `Walk` until the walker sits down again, by the button at the tug, a tap on it, or `Back to tug`. Nothing in the job changes meanwhile, not even the clock. The walker gets up with empty hands: the weed sprayer stands behind the line crew's room (`SPRAYER` in `src/walk/place.ts`), and the spray button and the weed count show only while it is held. `Shift`, the Run button, or a thumb pushed past the ring makes the walker run, and a run that lasts becomes a sprint. Whoever on the ramp sees it complains (`src/game/people/running.ts`): soon the first time, then less and less often.

- Getting off and on is shown from outside and takes three to four seconds; a tap or a key skips it. `src/render/climb.ts` is both movements as numbers, `climb` for getting off and `board` for getting on, where he leans on the hood and the wheel before he steps up. `driver.ts` puts the body on it, and `src/walk/mount.ts` has the camera, the timing and the skip. With something parked against the open side, or with less movement asked for on the device, it is left out and the walk starts and ends as it did before.
- `place.ts` knows what is solid, from the same aircraft patches, parked planes, buildings and hangar walls the game draws. No drawing in it.
- While somebody walks, two of the parked planes have their engines running: the King Air and the charter 737 marked `runs` in `PARKED`. `danger.ts` knows where that is dangerous (the propeller's circle, and 10 ft round an airliner's intake, from Boeing's "Engine Hazard Areas") and when to warn. The crew calls out twice (`src/game/people/danger.ts`) and the engine gets louder. Whoever walks on gets a black screen with one line (`strike.ts`), never a picture of it, and is back a few steps earlier; the job that waits is failed (`struck` in the stats) and is not saved as done. The crew, wheels and tapped walks keep out of that ground (`keepOff`). `NearPlanes.run` draws the engines, `engines.ts` is their sound. A plane waved in never does this: there the marshaller jumps clear.
- The golf cart, the crew's Subaru (`wagon.ts`) and the spare tugs by the shack can be driven. `rides.ts` knows what there is to drive (`RIDES`), where each stands, and how the light ones move (`Drive`): the rear wheels follow the front ones, they slide along what they hit, and they brake by themselves for people. The Subaru handles like a car: it is quicker in every way, and its body leans in bends and dips when it brakes (`Springs`). A tug is the job's tug (`TugDrive` in `tug-drive.ts`): same physics, tyres, `drive`, gears and pedal strength, so what changes there changes here. It adds only what is solid nearby, and that it stops for people. The cart and the Subaru have no gears to pick. On snow and ice they move by what each of their four tyres holds (`slip.ts`): one friction budget for pulling, braking and the bend, so wheels spin, the tail steps out and steering catches it. `ROAD` in `rides.ts` is the only question asked of the ground: friction and rolling drag at a point. `main.ts` answers it from the snow layer, and another snow model can answer instead. In return each wheel tells `Tracks` how many metres its tread slid and which way it points. No drawing in it. Speeds are estimates. `garage.ts` is the picture: turning wheels, driver, lamps, engine sound, and the view from the seat or from behind (`View`, or V), which it remembers on the device. To add something, `keep` it in `RIDES`, give it a rig in `garage.ts` with its nose along +x and the driver at -z, and set `mesh` to the still picture. Everything stays where it was left when the walk ends, and is then solid for the job too (`solidify`). It also stays when the same job is set up again (`stay`, `resume`). The next job starts with everything in its place. The crew steps aside for it (`rolling` in `ramp.ts`), and the hangar door waits for it.
- The tow tugs (`slides` in their spec) lock and spin their wheels on snow and ice, in a job and on foot. In `solveTyre` (`engine/body.ts`) a tyre that is asked for more than it holds below `SLICK` friction gets a tread speed of its own (`Grip`), and the ground then only holds it against the way it slides. So locked wheels do not steer, and an airplane on the bar slowly pushes a tug that brakes too hard in a bend round. Nothing else decides that a tug slides. Letting go of the pedals takes only part of the grip (`EASED`, and `FREE` once it slides), and the crew keeps off the brakes while the tug slides (`skids` in `main.ts`): that is the way out, and driving on pulls the rig straight. Dry and wet pavement, the plow and the trucks are as they were.
- The Subaru's speedometer and rev counter work (`render/clocks.ts`): speed in mph, and the same engine speed that one hears. They sit just in front of the dials in `wagon.ts`, which are only a picture for whoever looks in from outside.
- Walking and driving go as far as `keepIn` in `billings.ts` says: the ramp, and north of it the airfield along the long runway (`AIRFIELD`). `limits` in `place.ts` is the same edge as blocks, for wheels. Those blocks are marked `edge`: nothing stands there, so the camera behind the car must not stop at them.
- A job is worked out on a flat plane, and out on the airfield the ground is not flat. `lay()` in `scene.ts` moves the tug, what it tows and the camera onto the real ground just before a picture is drawn, and puts them back after it (`swell.ts`). Close to the job's own areas nothing moves.
- The PC-12 and the King Airs are towed with a red strap from a propeller blade to the exhaust (`render/plane/strap.ts`), so that the propeller can't turn into the tug. `held` in the engine's spec is the angle, and also makes the tug hit only the blades (`heldBlades`) instead of the whole circle. The hangar planner still keeps the whole circle free, and so does a propeller that can turn (`live`, `served`).
- What the game keeps in the browser is listed in `src/game/start-over.ts`, as progress or as a setting. "Start over" in the menu erases the progress and loads the page again. A new name has to go into one of the lists, or a test fails.
- `src/lobby/toys.ts` makes the toy airplanes in the lobby's cabinet, the only thing in it. Where they stand is `toys` in `room.ts`, and the front row is `models` in `mesh.ts`, where each parked aircraft takes the place of a toy.
- `src/lobby/reception.ts` is the woman at the front desk, a university student in her mid twenties: her lines, when she says them, and her voice. She looks up and says hello once each time you come in, by the time of day; "Say hello" at the desk gets another line. She is invented. Her body is `render/people`, baked from MakeHuman's free shapes (CC0) by `tools/people` (`cast.py` has her looks), and her voice is the computer voice Kokoro-82M (Apache 2.0, voice af_heart). Both are packed by `tools/people/embed.mjs` and loaded only near or in the lobby; without them the lobby works as before. Her chair is `HER` in `room.ts`. She sits on the front of it with her arms on the desk: the poses `paperwork`, `sitdesk`, `sitwave` and `sittell` place her wrists in metres (`on` in `poses.ts`), so breathing does not lift her hands. She has every finger by itself (`fingers` in `cast.py`), and the loose hair at the front of her ponytail is made in `tools/people/hair.py`. Anybody else can have the hands: set `fingers=True` and bake them again.
- `src/lobby` holds the rooms of the main building, loaded at the first door. `light.ts` is baked for one exact version of `room.ts`: after a change there, run `scripts/run-ts.sh tools/lobby/bake.ts`.
- The build now splits: `dist/` has `game.js` and several `part-*.js` with a hash in the name. All of them have to be published together.

`render/angle-dial.ts` shows the same angle on a stamped metal plate over the nose wheel, in the driver view while hooked; `angle-looks.ts` draws it. It is on unless switched off in the menu.

## The people at Jacob's

Ten invented people, none modelled on anybody. `src/game/people` holds who they are (`cast.ts`), what they say (`lines.ts`), when they say it (`talk.ts`, no screen code, tested) and the radio, card quotes and meeting page (`people.ts`). `src/render/people` holds the figures: `asset.ts` fetches one, `person.ts` moves it, `poses.ts` lists the gestures, `ramp.ts` decides where they stand and keeps them out of the way of wings. The game only reports events to `People`.

Each person is one mesh with one picture, so one draw and one more for the shadow, in three levels of detail (about 20,000, 5,500 and 1,200 triangles). Their files are in `public/people`, 600 to 900 KB each, fetched when a job needs them. They are baked by `tools/people` from MakeHuman's CC0 shapes: `MH=/path/to/makehuman/data/ python3 bake.py name outdir`, then `raw.py outdir name`, then `lod.mjs outdir name public/people` (needs `meshoptimizer`). `faces.webp` is a sheet of ten faces by four moods, photographed from the finished figures.

### Male Dartin
The lineman who does nothing. His name stands once, in `src/game/people/cast.ts`; everything he says is in `dartin.ts`, swear words with stars. He is invented: tall, about sixty, big grey mustache, a knitted hat two sizes too large and dirty, baggy clothes (`beanie`, `baggy` and `grime` in `tools/people/cast.py`).
- He complains when you come in (`enter`), when you walk past his chair (`pass`), while he sits (`mutter`) and now and then over the radio while you tow (`window`). None of it stops a tow, and no line comes back before the others in its list have had a turn.
- He sits in `DARTINS`, a chair in the line room (`src/lobby/room.ts`). `People.regular` seats him, answers when you talk to him, and shouts when you carry the sprayer in. The room's light is baked, so he has a shader of his own indoors (`inside` in `asset.ts`).
- He slouches (`slouch` in `poses.ts`) and dozes off after nine quiet seconds (`doze`); talking wakes him. A line in `dartin.ts` can name the gesture that goes with it. `creak` in `cast.ts` is how stiffly he gets up and walks.
- `Temper` decides when he has had enough: about 110 seconds of towing or 50 of standing still, later for the next time. Then `Ramp.send` walks him to a free place by the tug that the camera can see. He keeps clear of wings like the others. On jobs at a hangar he only uses the radio, unless he is hired.

What they do out there is in three files. `render/people/yard.ts` keeps the ground: a spare tug by the wall, a truck that fuels one of the parked airplanes, its hose, and a way to walk between all of it round everything solid. `render/people/chores.ts` hands out the work: chocks, fuel, a walk round an airplane, a look at a tire, a fuel sample, a lean on the golf cart. `ramp.ts` moves them, two at work and the rest with the job, and has them leave the path of a tow up to three seconds ahead. In snow or cold they wear the `<name>-winter` files, on the same bones, and walk in short flat steps.

## Training computer

Sit down at the training desk in the line room and the computer comes on. Each lesson can be read, watched, answered and tried, in any order, and every step can be skipped.
`src/training/` is fetched only when somebody sits down. `course.ts` holds the words, the quizzes (the first answer is the right one) and the practice levels; `films.ts` the
films, which are scripts for the real tug and physics and are played live, so there is no video to download; `pictures.ts` the drawings; `desk.ts` the screen; `school.ts` the game's side.
While the computer is on, the player's job and weather are put aside, and both come back at log off.

To add a lesson: write a film in `films.ts`, then an entry in `LESSONS`, and take its name off `LATER`. The tests play every film to its end and check that it does what its captions say.

## Looking at the picture

`npm test` checks rules, physics and shapes. It never sees a finished picture, so `npm run build && npm run looks` does: it plays fixed scenes in the built game (`scripts/looks/scenes.mjs`), compares each with the one kept in `test/looks`, and looks for flicker in three ways:

- `creep`: the camera moves by less than a pixel at a time. Edges change once, surfaces that fight change back and forth.
- `shade`: the grid of the shadow picture slides along. Where a surface shades itself, stripes run over it.
- `swap`: everything solid is drawn in the opposite order. Where that shows, nothing says which surface is in front, and a graphics chip may settle it anew in every frame.

All of it takes about 10 minutes; `npm run looks -- screen-` alone takes one. Run it before every update, after `npm test`. If something differs, open `looks/index.html`: before, now, and where. Changed on purpose? `npm run looks -- --accept name,name` keeps the new pictures, and still fails for every other scene. `--accept all` takes them all, but more flicker than before is only taken with `--accept-flicker`. `npm run looks -- hangar` runs only scenes with that in their name.

Three kinds of scenes work in their own way:

- `people-`: the crew, passengers and the front desk. Everybody is fetched first and set out a second time, so that they stand the same in every run. All other scenes leave people out.
- `screen-`: words and buttons, without the world behind them and in the real letters (`test/looks/fonts`, SIL Open Font License). Who says what is up to the dice, so for the picture everybody says the same line. Besides the comparison it fails, whatever was accepted, on writing that is cut off or lies on other writing, and on buttons that are covered or off the screen.
- `flying-`: snow off the blade and from the sky. No two flakes fall alike, so the share of the picture, the brightness and the place are measured (`test/looks/air.json`). Wide limits: this finds snow that is missing, sooty or somewhere else, not small changes. The other snow scenes leave it out.

It draws with Chrome's software renderer, so a fault that only an Apple chip shows can still slip through; `swap` is there for the most common kind. When a player finds a fault in the picture, add a scene that shows it before fixing it.

## On the website

This folder is the source. Jekyll skips folders that start with an underscore, so nothing here is published. The game people play is in
`../tarmac-stack/`, served at `/tarmac-stack/`. `npm run site` builds it from this source. Do not edit it by hand. Every script has its content in its name. The files of the last four builds that went live stay too, listed in `builds.json`, so that a page opened
before an update still finds its own. Commit the whole folder.

The "Tarmac Stack" job in GitHub Actions runs on every pushed branch. It tests the game, builds the website with the game from that branch,
opens both in Chrome and keeps screenshots of what it saw. It never deploys.

Try an idea on its own branch, cut from `main`:

- Change only `_tarmac-stack/`. The job builds the game itself, so leave `../tarmac-stack/` out: two branches that both rebuild it would always conflict.
- When an idea is chosen for the live game, run `npm run site` and commit `../tarmac-stack/` as the last step before merging.
  The job warns while the committed game differs from the source, and on `main` it fails.
- Patches made against the original source zip apply here with `git apply --directory=_tarmac-stack <patch>` (add `-p2` if their paths start with `a/tarmac/`).
- Hired (menu, or the page where you meet him), he brings a chair, sits near the box and does nothing. He moves the chair if a wing comes near.

