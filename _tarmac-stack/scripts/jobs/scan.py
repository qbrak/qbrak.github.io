"""Runs pack.ts for several sizes at once. Usage: scan.py "id size seconds gap [flat]" ..."""
import os, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
def one(a):
    i, size, secs, gap, *f = a.split()
    return subprocess.run(["node", ".tmp/pack.mjs", i, secs, gap, "1", *f], env={**os.environ, **({"SIZE": size} if size != "-" else {})}, capture_output=True, text=True).stdout
with ThreadPoolExecutor(4) as p:
    for r in p.map(one, sys.argv[1:]): print(r, end="")
