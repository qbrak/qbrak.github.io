import type { AircraftSpec } from '../engine/specs.ts';
import { spots, surfaces, type Spot, type Surf } from './surfaces.ts';

/**
 * What lies on the skin and what the hose does to it. No graphics, so it also runs in Node.
 * Snow is in centimetres, ice and frost in millimetres, protection as a share of a full coat.
 */
export type ToolId = 'air' | 'fan' | 'jet' | 'green';
export interface Tool { id: ToolId; name: string; /** Radius at the nozzle and how much it opens per metre. */ r0: number; open: number; /** Gallons a second. */ flow: number; snow: number; ice: number; heat: number }
/** Flows and rates are tuned for play. Real rigs pour more, for longer. */
export const TOOLS: Record<ToolId, Tool> = {
  air: { id: 'air', name: 'Air', r0: 0.17, open: 0.14, flow: 0, snow: 38, ice: 0, heat: 0 },
  fan: { id: 'fan', name: 'Fan', r0: 0.14, open: 0.115, flow: 0.55, snow: 6.5, ice: 4.2, heat: 1 },
  jet: { id: 'jet', name: 'Jet', r0: 0.075, open: 0.032, flow: 0.42, snow: 3, ice: 4.5, heat: 2.6 },
  green: { id: 'green', name: 'Type IV', r0: 0.16, open: 0.14, flow: 0.4, snow: 0.6, ice: 0.3, heat: 0.05 },
};
/** Clock minutes that pass in one second of play. */ export const PACE = 0.1;
export const SNOWY = 0.09, ICY = 0.07;
/** Ice thicker than this, in mm, only gives way where the skin under it is warm: stay on one spot, or work out from bare metal. */ const THICK = 0.7;

export interface Weather {
  /** Snow or freezing rain arriving, per clock hour: cm of snow, mm of ice. */ snowfall: number; drizzle: number;
  /** Minutes a coat of each fluid lasts, from the FAA holdover tables for these conditions. */ hot1: number; hot4: number;
  /** 0 wet and heavy, 1 dry powder. */ dry: number;
}
export interface Coat { snow?: number; ice?: number; /** Extra ice over the cold wing tanks. */ tanks?: number; /** Share of the skin left bare in patches. */ gaps?: number }
export interface Layer { surf: Surf; snow: Float32Array; ice: Float32Array; heat: Float32Array; run: Float32Array; t1: Float32Array; t4: Float32Array; /** Uneven wear of the fluid, cell by cell. */ wear: Float32Array; must: boolean; frostOk: boolean; total: number; /** Share still dirty, by area. */ dirt: number; /** Work left, counting how deep the snow is, 1 at the start. */ load: number; deep: number; cover: number; done: boolean; coated: boolean; busy: number; stale: boolean; sum: Float32Array; cnt: Float32Array; bare: Float32Array; thick: Float32Array }
export type Happening = { type: 'slab'; at: [number, number, number]; n: [number, number, number]; size: number; ice: number; snow: number } | { type: 'clean'; layer: Layer } | { type: 'coated'; layer: Layer } | { type: 'again'; layer: Layer; /** Lost its green to orange fluid, rather than its bare skin to snow. */ washed: boolean } | { type: 'fault'; spot: Spot; tool: ToolId } | { type: 'near'; spot: Spot };

const noise = (seed: number) => {
  const h = (x: number, y: number, z: number) => { let n = (x * 374761393 + y * 668265263 + z * 1274126177 + seed * 69069) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967295; }, s = (t: number) => t * t * (3 - 2 * t);
  return (x: number, y: number, z: number) => { const a = Math.floor(x), b = Math.floor(y), c = Math.floor(z), u = s(x - a), v = s(y - b), w = s(z - c), l = (p: number, q: number, t: number) => p + (q - p) * t; return l(l(l(h(a, b, c), h(a + 1, b, c), u), l(h(a, b + 1, c), h(a + 1, b + 1, c), u), v), l(l(h(a, b, c + 1), h(a + 1, b, c + 1), u), l(h(a, b + 1, c + 1), h(a + 1, b + 1, c + 1), u), v), w); };
};

export class Skin {
  readonly layers: Layer[]; readonly spots: Spot[]; readonly events: Happening[] = []; readonly used = { fan: 0, green: 0 };
  /** Fluid that has run off or missed, since last asked: x, z, amount, green or orange. */ readonly drips: [number, number, number, boolean][] = [];
  /** What the last spray did, for sound and steam: snow moved, ice melted, hits on bare metal. */ readonly bite = { snow: 0, ice: 0, bare: 0 };
  private exposure = new Map<Spot, number>(); private cooling = new Map<Spot, number>(); private clock = 0; private roll = 7; /** The section being worked on: whichever took most of the last spray. */ hand: Layer | null = null;
  constructor(readonly spec: AircraftSpec, readonly weather: Weather, coat: Coat, /** The whole aircraft has to be clean, fuselage too. */ readonly all: boolean, /** Bigger rigs: wider streams and more flow. */ readonly boost = 1, /** Names of the only parts this truck does. A second truck has already done the rest. */ only?: string[], seed = 3) {
    this.spots = spots(spec); const n = noise(seed);
    this.layers = surfaces(spec).map(surf => {
      const N = surf.area.length, f = () => new Float32Array(N), L: Layer = { surf, snow: f(), ice: f(), heat: f(), run: f(), t1: f(), t4: f(), wear: f(), must: only ? only.includes(surf.name) : all || surf.kind === 'wing' || surf.kind === 'tail' || surf.kind === 'fin', frostOk: surf.kind === 'body' || surf.kind === 'nacelle', total: 0, dirt: 1, load: 1, deep: 0, cover: 0, done: false, coated: false, busy: 0, stale: true, sum: new Float32Array(surf.patches), cnt: new Float32Array(surf.patches), bare: new Float32Array(surf.patches), thick: new Float32Array(surf.patches) };
      for (let k = 0; k < N; k++) {
        const x = surf.pos[k * 3], y = surf.pos[k * 3 + 1], z = surf.pos[k * 3 + 2], up = Math.max(0, surf.nor[k * 3 + 1]), a = n(x * 0.9, y * 0.9, z * 0.9), b = n(x * 3.1 + 9, y * 3.1, z * 3.1), c = n(x * 7 + 40, y * 7, z * 7);
        L.wear[k] = 0.75 + 0.5 * b; L.total += surf.area[k]; if (!surf.area[k]) continue;
        if (only && !L.must) { L.t1[k] = 1; continue; } if (surf.kind === 'body' && surf.nor[k * 3 + 1] < 0.12) continue; const lie = surf.kind === 'fin' ? 0.22 + 0.2 * a : Math.max(0, up - 0.12) / 0.88;
        L.snow[k] = Math.max(0, (coat.snow ?? 0) * lie * (0.62 + 0.5 * a + 0.28 * b));
        const tank = surf.kind === 'wing' ? Math.max(0, 1 - Math.abs(z) / (spec.span * 0.3)) : 0, bareness = (coat.gaps ?? 0) > a * 0.75 + b * 0.25 ? 0 : 1;
        L.ice[k] = Math.max(0, ((coat.ice ?? 0) * (0.5 + 0.7 * a + 0.35 * b + 0.15 * c) * (surf.kind === 'fin' ? 0.55 : 0.45 + 0.55 * up) + (coat.tanks ?? 0) * tank * (0.6 + 0.6 * a))) * bareness;
      }
      return L;
    });
    for (const L of this.layers) { for (let k = 0; k < L.snow.length; k++) L.deep += L.surf.area[k] * Math.max(0, L.snow[k] - SNOWY); this.measure(L); } this.events.length = 0;
  }
  gear(id: ToolId): Tool { const t = TOOLS[id], b = this.boost; return b === 1 ? t : { ...t, r0: t.r0 * b, open: t.open * b, flow: t.flow * b * 1.15 }; }
  private rnd() { return (this.roll = (this.roll * 16807) % 2147483647) / 2147483647; }
  dirty(L: Layer, k: number) { return L.snow[k] > (L.frostOk ? 0.2 : SNOWY) || L.ice[k] > (L.frostOk && !this.all ? 0.45 : ICY); }

  /** One frame of spray. `hit` is how far the stream travels before it strikes something. */
  spray(tool: ToolId, from: { x: number; y: number; z: number }, dir: { x: number; y: number; z: number }, hit: number, dt: number) {
    const T = this.gear(tool), w = this.weather, { x: ox, y: oy, z: oz } = from, { x: dx, y: dy, z: dz } = dir, hot = Math.max(0.3, Math.min(1, 1.18 - hit * 0.065)), rr = T.r0 + T.open * hit, norm = 0.36 * this.boost ** 2.4 / (rr * rr); this.bite.snow = this.bite.ice = this.bite.bare = 0;
    let most = 0; if (tool === 'green') this.used.green += T.flow * dt; else this.used.fan += T.flow * dt;
    for (const L of this.layers) {
      const s = L.surf, cx = s.c[0] - ox, cy = s.c[1] - oy, cz = s.c[2] - oz, ca = cx * dx + cy * dy + cz * dz, off = Math.sqrt(Math.max(0, cx * cx + cy * cy + cz * cz - ca * ca)); if (off > s.r + rr * 2 || ca < -s.r) continue; let touched = false, got = 0;
      for (let k = 0, q = 0; k < s.area.length; k++, q += 3) {
        if (!s.area[k]) continue; const px = s.pos[q] - ox, py = s.pos[q + 1] - oy, pz = s.pos[q + 2] - oz, al = px * dx + py * dy + pz * dz; if (al < 0.25 || al > hit + 0.9) continue;
        const d2 = px * px + py * py + pz * pz, r = T.r0 + T.open * al, p2 = (d2 - al * al) / (r * r); if (p2 > 2.6) continue;
        const face = -(s.nor[q] * px + s.nor[q + 1] * py + s.nor[q + 2] * pz) / Math.sqrt(d2); if (face < 0.04) continue;
        const f = Math.exp(-1.5 * p2) * norm * (0.4 + 0.6 * face) * dt; touched = true; got += f;
        if (tool === 'air') { if (L.snow[k] > 0) { const a = Math.min(L.snow[k], f * T.snow * (0.3 + 0.7 * w.dry) * Math.min(1, 1.25 - hit * 0.07)); L.snow[k] -= a; if (L.snow[k] < 0.05) L.snow[k] = 0; this.bite.snow += a * s.area[k]; } continue; }
        const h = hot * T.heat;
        if (L.snow[k] > 0) { const a = Math.min(L.snow[k], f * T.snow * hot); L.snow[k] -= a; L.heat[k] += f * h * 0.3; this.bite.snow += a * s.area[k]; }
        else if (L.ice[k] > 0) { const a = Math.min(L.ice[k], f * T.ice * hot * (L.ice[k] > THICK ? Math.min(1, 0.03 + L.heat[k] * 0.5) : 1)); L.ice[k] -= a; L.heat[k] += f * h * 0.45; this.bite.ice += a * s.area[k]; }
        else { L.heat[k] += f * h; this.bite.bare += f * s.area[k]; }
        if (tool === 'green') { if (L.snow[k] <= SNOWY && L.ice[k] <= ICY) L.t4[k] = Math.min(1, L.t4[k] + f * 5); } else { L.t1[k] = Math.min(1, L.t1[k] + f * 3); if (L.t4[k] > 0) L.t4[k] = Math.max(0, L.t4[k] - f * 2.5); L.run[k] = Math.min(1.5, L.run[k] + f * 0.75); }
      }
      if (touched) { L.busy = 4; L.stale = true; } if (got > most && !(tool === 'green' && L.frostOk)) { most = got; this.hand = L; }
    }
    for (const p of this.spots) {
      if (tool === 'air' && (p.kind === 'glass' || p.kind === 'prop')) continue;
      const px = p.at[0] - ox, py = p.at[1] - oy, pz = p.at[2] - oz, al = px * dx + py * dy + pz * dz, near = Math.sqrt(Math.max(0, px * px + py * py + pz * pz - al * al)), R = p.r + (T.r0 + T.open * al) * 0.45;
      if (al < 0.2 || al > hit + p.r + 0.35 || near > R + 0.3 || -(dx * p.face[0] + dy * p.face[1] + dz * p.face[2]) < 0.15) continue;
      if (near > R) { this.events.push({ type: 'near', spot: p }); continue; }
      const e = (this.exposure.get(p) ?? 0) + dt; this.exposure.set(p, e); this.events.push({ type: 'near', spot: p }); if (e > (tool === 'air' ? 0.9 : p.kind === 'glass' && tool !== 'jet' ? 1.8 : 0.55) && this.clock >= (this.cooling.get(p) ?? 0)) { this.exposure.set(p, 0); this.cooling.set(p, this.clock + 6); this.events.push({ type: 'fault', spot: p, tool }); }
    }
  }

  private acc = 0; private turn = 0;
  step(dt: number) {
    this.clock += dt; this.acc += dt; for (const [p, e] of this.exposure) this.exposure.set(p, Math.max(0, e - dt * 0.12));
    const h = 1 / 15; while (this.acc >= h) { this.acc -= h; for (const L of this.layers) { this.weatherOn(L, h); if (L.busy > 0) { L.busy -= h; this.soak(L, h); } } const L = this.layers[this.turn = (this.turn + 1) % this.layers.length]; if (L.stale) this.measure(L); }
  }
  /** Snow and drizzle land. Fluid soaks them up until it is spent. */
  private weatherOn(L: Layer, h: number) {
    const w = this.weather, m = h * PACE, snow = w.snowfall / 60 * m, rain = w.drizzle / 60 * m; if (!snow && !rain) return; const s = L.surf;
    for (let k = 0; k < s.area.length; k++) { if (!s.area[k]) continue; if (L.t4[k] > 0.25) { L.t4[k] -= m / w.hot4 * L.wear[k]; continue; } if (L.t1[k] > 0.25) { L.t1[k] -= m / w.hot1 * L.wear[k]; continue; } const up = Math.max(s.kind === 'fin' ? 0.3 : 0, s.nor[k * 3 + 1]); L.snow[k] = Math.min(14, L.snow[k] + snow * up * L.wear[k]); L.ice[k] += rain * (0.3 + 0.7 * up) * L.wear[k]; }
    L.stale = true;
  }
  /** Heat creeps through the skin, warm fluid runs down it, and ice that has lost its grip lets go. */
  private soak(L: Layer, h: number) {
    const s = L.surf, { nu, nv, area, flow, patch } = s, N = area.length, H = L.heat, R = L.run; let live = 0;
    const D = 0.16; for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const k = j * nu + i, a = H[k], r = i < nu - 1 ? H[k + 1] : a, d = j < nv - 1 ? H[k + nu] : a; if (a === 0 && r === 0 && d === 0) continue; const p = (r - a) * D, q = (d - a) * D; if (i < nu - 1) { H[k + 1] -= p; } if (j < nv - 1) H[k + nu] -= q; H[k] = Math.max(0, (a + p + q) * (1 - 0.42 * h) - 0.004 * h); if (H[k] > 0.01) live++; }
    for (let k = 0; k < N; k++) {
      const r = R[k]; if (r < 0.004) { if (r) { R[k] = 0; } continue; } live++; const go = r * Math.min(1, 9 * h), to = flow[k]; R[k] = r - go;
      if (to < 0) { if (area[k] && this.rnd() < go * area[k] * 9) this.drips.push([s.pos[k * 3], s.pos[k * 3 + 2], 0.5, false]); continue; }
      R[to] = Math.min(1.6, R[to] + go * 0.985); if (!area[to]) continue;
      if (L.snow[to] > 0) { const a = Math.min(L.snow[to], go * 0.17); L.snow[to] -= a; R[to] = Math.max(0, R[to] - a * 0.3); H[to] += go * 0.02; } else if (L.ice[to] > 0) { L.ice[to] = Math.max(0, L.ice[to] - go * 0.055); H[to] += go * 0.02; } else L.t1[to] = Math.min(1, L.t1[to] + go * 0.12);
    }
    L.sum.fill(0); L.cnt.fill(0); L.bare.fill(0); L.thick.fill(0);
    for (let k = 0; k < N; k++) { if (!area[k]) continue; const p = patch[k]; L.cnt[p]++; L.sum[p] += H[k]; if (L.snow[k] < 0.05 && L.ice[k] < 0.05) L.bare[p]++; else L.thick[p] += L.ice[k] + L.snow[k] * 0.22; }
    let off: Set<number> | null = null;
    for (let p = 0; p < s.patches; p++) { const n = L.cnt[p]; if (!n || L.thick[p] / n < 0.16) continue; const open = L.bare[p] / n; if (open > 0.05 && L.sum[p] / n > 0.2 + 0.035 * L.thick[p] / n - 0.1 * Math.min(1, open * 1.6) + 0.05 * ((p * 7919) % 13) / 13) (off ??= new Set()).add(p); }
    if (off) this.letGo(L, off);
    if (live) L.stale = true; else L.busy = Math.min(L.busy, 0.2);
  }
  private letGo(L: Layer, off: Set<number>) {
    const s = L.surf, m = new Map<number, number[]>(); for (const p of off) m.set(p, [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    for (let k = 0; k < s.area.length; k++) { const e = m.get(s.patch[k]); if (!e || !s.area[k]) continue; if (L.ice[k] > 0.05 || L.snow[k] > 0.05) { for (let q = 0; q < 3; q++) { e[q] += s.pos[k * 3 + q]; e[3 + q] += s.nor[k * 3 + q]; } e[6]++; e[7] += s.area[k]; e[8] += L.ice[k]; e[9] += L.snow[k]; } L.ice[k] = L.snow[k] = 0; L.heat[k] += 0.05; }
    for (const e of m.values()) if (e[6]) { const n = e[6], l = Math.hypot(e[3], e[4], e[5]) || 1; this.events.push({ type: 'slab', at: [e[0] / n, e[1] / n, e[2] / n], n: [e[3] / l, e[4] / l, e[5] / l], size: Math.sqrt(e[7]), ice: e[8] / n, snow: e[9] / n }); }
  }
  /** Works out how much is left. The last crumbs of a surface go by themselves. */
  private measure(L: Layer) {
    L.stale = false; const a = L.surf.area; let bad = 0, wet = 0, deep = 0; for (let k = 0; k < a.length; k++) { if (!a[k]) continue; deep += a[k] * Math.max(0, L.snow[k] - SNOWY); if (this.dirty(L, k)) bad += a[k]; else if (L.t4[k] > 0.25) wet += a[k]; }
    L.dirt = bad / L.total; L.cover = wet / L.total; L.load = L.deep > L.total * 0.3 ? 0.5 * L.dirt + 0.5 * Math.min(1, deep / L.deep) : L.dirt;
    if (!L.done && L.dirt < (L.frostOk ? 0.09 : 0.045)) { for (let k = 0; k < a.length; k++) if (this.dirty(L, k)) { L.snow[k] = 0; L.ice[k] = 0; L.t1[k] = Math.max(L.t1[k], 0.7); } L.dirt = L.load = 0; L.done = true; this.events.push({ type: 'clean', layer: L }); } else if (L.done && L.dirt > (L.frostOk ? 0.13 : 0.07)) { L.done = false; L.coated = false; this.events.push({ type: 'again', layer: L, washed: false }); } else if (L.coated && L.cover < 0.5) { L.coated = false; this.events.push({ type: 'again', layer: L, washed: true }); }
    if (!L.coated && L.done && L.cover > 0.95) { for (let k = 0; k < a.length; k++) if (a[k]) L.t4[k] = Math.max(L.t4[k], 0.8); L.coated = true; L.cover = 1; this.events.push({ type: 'coated', layer: L }); }
  }
  /** Look over every surface now rather than in turn. */ check() { for (const L of this.layers) this.measure(L); }
  get must() { return this.layers.filter(l => l.must); }
  /** Minutes until the first of the wings or tail stops being protected. */
  holdover() { const w = this.weather; if (!w.snowfall && !w.drizzle) return Infinity; let min = Infinity; for (const L of this.layers) { if (!L.must || L.frostOk) continue; let t = 0; const a = L.surf.area; for (let k = 0; k < a.length; k++) if (a[k]) t += a[k] * (this.dirty(L, k) ? 0 : Math.max(0, (L.t4[k] - 0.25) / 0.75) * w.hot4 + (L.t4[k] > 0.25 ? 0 : Math.max(0, (L.t1[k] - 0.25) / 0.75) * w.hot1)); min = Math.min(min, t / L.total); } return min; }
  /** The largest dirty area left near one spot, for "Find". With `coat`, clean skin still wanting green fluid counts. */
  worst(coat: boolean, near?: { x: number; z: number }, from = this.must): { layer: Layer; at: [number, number, number]; n: [number, number, number] } | null {
    let best = 0, res = null as ReturnType<Skin['worst']>;
    for (const L of from) { if (L.done && (!coat || L.coated || L.frostOk)) continue; const s = L.surf, sum = new Float32Array(s.patches), at = new Map<number, number>(); for (let k = 0; k < s.area.length; k++) if (s.area[k] && (this.dirty(L, k) || (coat && L.done && !L.coated && !L.frostOk && L.t4[k] <= 0.25))) { sum[s.patch[k]] += s.area[k]; if (!at.has(s.patch[k]) || this.rnd() < 0.2) at.set(s.patch[k], k); } for (const [p, k] of at) { const d = near ? Math.hypot(s.pos[k * 3] - near.x, s.pos[k * 3 + 2] - near.z) / 4 : 0, v = sum[p] * (near && d < 2 && L.dirt < 0.5 ? 8 : 1) / (1 + d * d); if (v <= best) continue; best = v; res = { layer: L, at: [s.pos[k * 3], s.pos[k * 3 + 1], s.pos[k * 3 + 2]], n: [s.nor[k * 3], s.nor[k * 3 + 1], s.nor[k * 3 + 2]] }; } }
    return res;
  }
}
