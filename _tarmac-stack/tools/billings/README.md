# How billings-data.ts is made

Run in one working folder: `ov.py` (Overture Maps outlines and roads), `sat.py` and `mosaic.py` (Sentinel-2, 8 October 2025), `polar.py` (helper: resampling to rings around the ramp), then `bake.py`, `emit.py` and `dots.py`, in that order. `dots.py` appends to the file `emit.py` writes. Needs numpy, Pillow, rasterio, pyarrow and s3fs. Paths at the top of each script may need changing.

Sources: Mapzen terrain tiles on AWS (USGS and others), Copernicus Sentinel-2 on AWS, Overture Maps 2026-12-16.0 (includes OpenStreetMap data under the ODbL). No photos or Google imagery are used.
