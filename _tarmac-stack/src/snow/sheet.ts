import type { SnowField, Tile } from '../snowpack/index.ts';
import { CELL, SnowLayer, TILE, type Tread } from './layer.ts';

/** Change of the untouched snow worth drawing anew, metres, and how many tiles of it are renewed in one frame. */ const STEP = 0.0015, MANY = 24;
/** Side of a tile of the model as the game uses it, metres. */ const SIDE = 2;

/**
 * What the drawing code sees of a `SnowField`: a window that goes along with the player, copied from the model in 25 cm cells, and the
 * 3 cm picture of treads, boots and thrown lumps, which is drawing only. Wheels and boots change nothing here but that picture.
 */
export class FieldSheet extends SnowLayer {
  /** Packed snow, kg/m2, that may be the film a blade left. It is not taken for a rut that stood high once, or a plowed lane would be white. */ protected film = 0;
  /** What was drawn last: version of the four tiles of the model under each tile here, and depth of the untouched snow. */ private seen: Float64Array; private at: Float32Array; private owed: Float32Array; private row = 0; private turn = 0; private flat = true;
  constructor(readonly field: SnowField, x: number, z: number, wide: number) {
    super(Math.round((x - wide / 2) / SIDE) * SIDE, Math.round((z - wide / 2) / SIDE) * SIDE, wide, wide); if (field.p.cell * field.p.tile !== SIDE || CELL / field.p.cell % 1) throw new Error('The sheet needs tiles of 2 m');
    this.seen = new Float64Array(this.tx * this.tz).fill(-1); this.at = new Float32Array(this.tx * this.tz).fill(-1); this.owed = new Float32Array(this.tz); this.fill({ powder: field.virgin.depth });
  }
  override shelter(cover: (x: number, z: number) => boolean) { super.shelter(cover); this.seen.fill(-1); }
  override follow(x: number, z: number) { const went = super.follow(x, z); if (went) this.seen.fill(-1); return went; }
  /** Only the picture: the model has its own tyres. */
  override press(x0: number, z0: number, x1: number, z1: number, width: number, load: number, slip = 0, dt = 1 / 60, tread: Tread = 'plain', rolled = 0, bend = 0) { if (load > 0) this.draw(x0, z0, x1, z1, width, load, slip * dt, tread, rolled, bend); }
  override print(x: number, z: number, yaw: number) { if (this.depthAt(x, z) > 0.008) this.boot(x, z, Math.cos(yaw), -Math.sin(yaw)); }
  /** New snow lies in the model already. Here it fills the marks. */
  override fall(depth: number) { for (let t = 0; t < this.tz; t++) this.owed[t] += depth; }
  override thaw() {}
  override settle() { /* One row of tiles in a frame. */ const t = this.row = (this.row + 1) % this.tz; if (this.owed[t] > 0) { this.bury(t, this.owed[t]); this.owed[t] = 0; } this.sync(); }
  /** Copy what changed in the model. */
  sync() {
    const F = this.field, V = F.virgin.depth, n = this.tx * this.tz; let left = this.flat ? n : MANY, next = -1; const from = this.turn; this.flat = false;
    for (let q = 0; q < n; q++) {
      const t = (from + q) % n, ix = Math.round((this.x0 + t % this.tx * TILE * CELL) / SIDE), iz = Math.round((this.z0 + ((t / this.tx) | 0) * TILE * CELL) / SIDE), a = F.tile(ix, iz), b = F.tile(ix + 1, iz), c = F.tile(ix, iz + 1), d = F.tile(ix + 1, iz + 1), now = (a?.version ?? 0) + (b?.version ?? 0) + (c?.version ?? 0) + (d?.version ?? 0);
      const worked = now !== this.seen[t], open = !(a && b && c && d) && Math.abs(this.at[t] - V) > STEP; if (!worked && !open) continue; /* Untouched snow can wait for its turn. Snow that somebody works in never does, or a pile shows behind the blade that pushes it. */ if (!worked && left-- <= 0) { if (next < 0) next = t; continue; }
      this.seen[t] = now; this.at[t] = V; this.copy(t, 0, 0, a); this.copy(t, 1, 0, b); this.copy(t, 0, 1, c); this.copy(t, 1, 1, d); this.stale[t] |= worked && now ? 5 : 1;
    }
    if (next >= 0) this.turn = next;
  }
  /** One tile of the model, or untouched snow, into a quarter of tile `t`. */
  private copy(t: number, qx: number, qz: number, T: Tile | null) {
    const F = this.field, v = F.virgin, { fresh, packed } = F.p, H = TILE / 2, i0 = t % this.tx * TILE + qx * H, j0 = ((t / this.tx) | 0) * TILE + qz * H, m = CELL / F.p.cell, M = m * m, most = v.depth + v.pack / packed;
    for (let j = 0; j < H; j++) for (let i = 0; i < H; i++) {
      const k = (j0 + j) * this.nx + i0 + i; if (!T) { const dry = this.dry?.[k]; this.powder[k] = dry ? 0 : v.depth; this.heap[k] = 0; this.pack[k] = dry ? 0 : v.pack / packed; this.ice[k] = dry ? 0 : v.ice; this.dent[k] = 0; continue; }
      let deep = 0, moved = 0, pack = 0, ice = 0, level = 0;
      for (let b = 0; b < m; b++) for (let a = 0; a < m; a++) {
        const o = (j * m + b) * T.n + i * m + a, d = T.depth[o], w = T.mass[o]; deep += d; if (w > 0) moved += d * Math.min(1, T.worked[o] / w); pack += T.pack[o]; ice += T.ice[o];
        /* How high it stood before it was pressed. The marks draw the rut into that. */ level += Math.max(d, Math.min(most, (w + Math.max(0, T.pack[o] - this.film)) / fresh));
      }
      moved = Math.min(moved, deep); this.powder[k] = (deep - moved) / M; this.heap[k] = moved / M; this.pack[k] = pack / M / packed; this.ice[k] = ice / M; this.dent[k] = (level - deep) / M;
    }
  }
}
