# The crowd

Bakes the passengers and ramp crew into `public/crowd/`. The game only reads the result, so this is needed only to change them.

1. `python3 -I tools/crowd/pictures.py <people> <work>` makes the half-size pictures without colour (needs numpy, scipy and pillow).
2. `npx esbuild tools/crowd/bake.ts --bundle --platform=node --format=esm --packages=external --outfile=tools/crowd/.bake.mjs`
3. `node tools/crowd/.bake.mjs <people> <work> public/crowd` (needs the package meshoptimizer), then delete `.bake.mjs`.

`<people>` is the folder `people` inside `people-files.zip` of the male-dartin prototype, `<work>` an empty folder.
