# snowpack: snow as its own model

Snow on flat ground, with no knowledge of Tarmac Stack. It imports nothing: not the game, not the physics engine, not three.js.
Copy this folder into another project and it works. `test/snowpack.test.ts` hammers it without the game, and
`node scripts/snow-bench.mjs` builds a bare page to play with it.

## What a cell holds

The ground is a grid of 6.25 cm cells (a parameter). Each cell holds:

| Field | Unit | Meaning |
|---|---|---|
| `mass` | kg/m2 | loose snow |
| `depth` | m | how high that loose snow stands. Density is `mass / depth`: about 100 as it fell, 165 after it was pushed, up to 450 under a boot |
| `worked` | kg/m2 | how much of the loose snow has been moved. Untouched snow holds a vertical cut 15 cm high; moved snow slides to its angle of repose, and looks lumpy |
| `pack` | kg/m2 | snow that tyres bonded to the ground, at 520 kg/m3. A blade only scrapes it |
| `ice` | 0 to 1 | glaze on the pack |

Mass is the thing that is kept. Volume follows from it and from what happened to the snow, so "how big is the pile"
is never a separate rule that can disagree with "how much snow was there".

The ground has no edge. It is cut into tiles of 2 m, and a tile exists only where something touched the snow. Everywhere
else the snow is `virgin`: one column for the whole world, which falling and melting snow change in one step.

## The interface

```ts
const snow = new SnowField(params?, open?)   // open(x, z): false under a roof
snow.reset(depth)                            // start of a scene
snow.fall(kgPerM2, density?)                 // weather; 1 cm of fresh snow is about 1 kg/m2
snow.melt(kgPerM2)
snow.settle(dt)                              // let steep snow slide
snow.sample(x, z, out)                       // what lies at a point: depth, density, worked, pack, ice, height
footing(column)                              // grip and drag for a rubber tyre, kept apart in grip.ts

const tyre = new Tyre(snow, width)           // one per wheel; it remembers where it was
tyre.roll(x, z, pressure, slip, hx, hz)      // slip: metres the tread slid; (hx, hz): the way the wheel points
step(snow, x, z, fx, fz)                     // a boot
const blade = new Blade(snow, { half, tall, film, leak })
// { spill, plate, over, dense }: a box with side plates. It holds what lies level between the plates, up to half their
// length, and the slope ahead of that. The rest is partly pressed in (up to `dense`), runs over the plates into a ridge
// on each side, and a little (`over`) falls behind the edge. Without `spill`, the pile ahead grows on without end.
blade.move(edge, scrape, room)               // room > 0: a bucket that keeps snow
blade.ahead(edge)                            // kg standing in front, for the vehicle to feel
take(snow, ...) / deposit(snow, ...)         // a blower's intake and where its stream lands, a shovel, a dumped bucket
```

A renderer reads `snow.tiles()`: each tile has its arrays and a `version` that goes up when it changes. Tools can report
what they did as `Trace` events (tyre from A to B with width, slip and bend; boot at P), for detail finer than the cells,
such as tread and boot shapes. That detail is drawing, and is not in the model.

## Sliding and drifting

The model does not drive anything; it says what the tyre stands on and takes what the tyre does to it.
`footing(sample)` gives friction for loose snow (0.36), pack (0.31), ice (0.13) and cleared pavement (0.8), blended by
what lies there. A wheel that travels sideways (`hx, hz` differ from its path) sweeps a wider, smeared track and shoves
up to three times as much snow aside. A tread that slides (`slip`) digs loose and packed snow out and throws it behind
the wheel, down to a thin pack, and polishes that to ice. All of it is counted per metre slid, not per frame.

## Rules it keeps, and the tests that check them

- No kilogram appears or vanishes. `snow.ledger` counts what fell, melted, was taken and was put down, and
  `snow.balance()` is the difference to what lies there. After two minutes of cars, a plow, boots, dumping, shovelling,
  snowfall and thaw at once it is under a milligram.
- Pressing twice changes nothing: a tyre asks for a density, and snow that is already that dense is left alone.
- The same path gives the same snow at 30 and at 240 steps a second. Weather reaches the ground in fixed portions, sliding
  runs at its own fixed rate, and tools work on the ground they covered, not on the time that passed. Measured: 0.09 mm
  apart on average. Single cells at a rut wall can differ by the height of the wall, because the wall lands one cell over.
- No bad numbers: `snow.check()` lists every negative, NaN, impossible density or mass without depth.
- No spikes: at rest no cell stands higher above its neighbour than the angle of repose and a 15 cm cut allow.
- 15 to 20 cm on 15 x 30 ft is 630 to 840 kg and 6.3 to 8.4 m3 as it fell. One push leaves a pile of 4.2 to 5.8 m3
  (67 to 69%), about 1 m high, and 1 kg/m2 of film on the lane. The measured figure for processed snow is 60%
  (TRR 1387, 122 to 204 kg/m3).

Cost on the build machine: 0.4 ms a step in the long test, about 3 ms with three cars and a plow that never stop in 18 cm
of snow. Not yet measured on a phone.

## How tangled the game's snow is today

Less than feared in its imports, more in its ideas. `src/snow/layer.ts` imports nothing either. But:

- It keeps three depths with fixed densities and converts between them in a dozen places. Mass is something the tests
  add up afterwards. Packed snow is capped at 9 cm, and what is over the cap is dropped.
- Drawing lives inside it: `marks` (a 3 cm picture that means rut, thrown ridge or blade streak depending on the
  value), `dent`, boot and tread shapes, and `stale` flags that the drawing code clears, so there can be one reader only.
- It is tied to the frame: `settle` "once or twice a frame", `fall` "call it every frame", cooling counted in frames.
- It is a window that follows the player, with a store of tiles it left behind, instead of ground that is simply there.
- Around it, `dig.ts` is job, hints, scoring, flying powder and wing snow in one file; weather measures snow from 0 to 1
  instead of in metres; and thin snow is painted by a second renderer in `render/gfx/ground.ts`.

## Moving the game onto it, in steps that each keep the game working

1. Done: the model, its tests and the bench, beside the game. Nothing in the game uses it yet.
2. Ordinary weather (`weather-snow.ts`), in two halves.
   Done: the new model runs under every wheel and boot through `src/snow/weather-field.ts`, snowfall and thaw reach it
   in kg/m2, and the grip the towing physics feels comes from it. `WeatherSnow.model` hands out the field (heights,
   `worked` as "disturbed") and `model.watch` the `Trace` events. The old `SnowLayer` still runs beside it, only for the picture.
   Open: the drawing reads the new model, and then the old layer goes from weather snow.
   Cars that are driven about get their grip from it too, and their sliding wheels smear, dig and polish it.
3. Done: the snow jobs. Plow, loader, blower and the shovelling crew act on the model through `src/snow/job-sheet.ts`.
   It keeps the calls the jobs always made (`scoop`, `take`, `add`, `fill`, `press`, `print`, `squash`) and carries each
   out on the model: a `Blade` with side plates, `take` and `deposit`, `lay`, tyres, steps, `flatten`. Scoring, hints and
   the picture read a 25 cm copy of the model (`src/snow/sheet.ts`). The jobs run the model at 12.5 cm cells, which the
   picture cannot tell from 6 cm, at about 1.6 ms a frame while plowing on the build machine.
4. Open: `layer.ts` is no longer the snow anywhere, but the copy that is drawn still has its shape, and the 3 cm picture
   of treads lives in it. It can go once the drawing reads the model's tiles directly. Weather still speaks from 0 to 1.

## Not in it yet

- The film a blade leaves is even. The streaks of a worn edge would be drawn from a blade `Trace`, which does not exist yet.
- An angled blade that casts snow to one side.
- Walls of buildings: `barriers` takes fixed lines already, but nothing sets them.
- Tiles far away are let go only when the caller asks (`forget`); their tracks are then gone for good.
- Wind drift, and fresh snow getting denser as it ages.
- Densities, the pressure curve and friction are estimates.
