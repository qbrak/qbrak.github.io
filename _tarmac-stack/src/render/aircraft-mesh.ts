import * as THREE from 'three';
import { quality } from './gfx/quality.ts';
import { chockPair } from './chocks.ts';
import { buildEncore, type OwnModel } from './encore.ts';
import { addExhausts } from './exhausts.ts';
import { centreDuct, fuselageRings, mainGearX, noseX, panels, propX, rad, ringAngle, ringPoint, sectionPoints, sit, type Aircraft, type AircraftSpec, type Panel } from '../engine/index.ts';
import { V, finish, bar, blob, box, boot, cyl, dark, edge, hinge, join, lathe, legPaint, line, lip, loft, mesh, metal, paint, rubber, sectionAt, std, wingPoint } from './plane/parts.ts';
import { Skin, door, handle, louvres, panes, windows } from './plane/skin.ts';
import { cabinGlass, wellPaint } from './plane/inside.ts';
import { mainGear, mainWells, noseGear, wheel, type Wheel } from './plane/gear.ts';
import { details } from './plane/details.ts';
import { PanelPaint } from './plane/panels.ts';
import { fanFace, nacelle, nacelleTwo, nacelleWell, propeller, turbofan } from './plane/engines.ts';
import { strapMeshes } from './plane/strap.ts';
import type { Look } from './plane/looks.ts';
import { LOOKS } from './plane/types/index.ts';
import { buildHornet, CANOPY_OPEN } from './hornet-mesh.ts';

export { cyl, std, metal, dark, rubber, wheel };

/** Paint worked out elsewhere, for the planes that are parked on the ramp. */
export interface Coat {
  look: Look; /** Paints the body instead of the look's belly line and stripes: `X` and `row` give the place on the picture for metres aft of the nose and for the angle round the body. */ body(g: CanvasRenderingContext2D, X: (d: number) => number, row: (a: number) => number, H: number): void;
  /** Picture of the fin, or of both halves of a V-tail: chord across and root at the bottom, in this share of its width. */ fin: THREE.Texture; share: number; /** Glass with something behind it, such as sun shades. */ glass?: THREE.Material;
}
/** Paint on the body: colours only. Glass, doors and windows are shapes of their own. */
function livery(s: AircraftSpec, look: Look, skin: Skin, coat?: Coat) {
  const W = 2048, H = 512, c = document.createElement('canvas'), g = c.getContext('2d')!, col = W / s.length, /* The best quality asks for sharper edges on stripes and rivets. */ kx = quality.settings.best ? 2 : 1, ky = kx * kx; c.width = W * kx; c.height = H * ky; g.scale(kx, ky);
  g.fillStyle = look.base; g.fillRect(0, 0, W, H);
  // Column by column. Angles run up the canvas from the right side at 0, over the top at H/4, to the keel at 3H/4.
  const row = (a: number) => (a / (2 * Math.PI)) * H, strip = (x: number, a0: number, a1: number, fill: string) => { g.fillStyle = fill; for (const k of [-1, 0, 1]) g.fillRect(x, row(a0) + k * H, 1.5, row(a1) - row(a0)); };
  const belly = look.bellyLine ?? { y: s.fuselage.centreY - s.fuselage.height * 0.36, from: s.length * 0.05, full: s.length * 0.16 };
  const stripes = look.stripes ?? [{ color: look.stripe, from: s.length * 0.07, to: s.length * 0.95, y: [s.fuselage.centreY - s.fuselage.height * 0.13, s.fuselage.centreY + s.fuselage.height * 0.12], h: [0.03 * s.fuselage.height, 0.05 * s.fuselage.height], ease: 2.4 }];
  coat?.body(g, d => d * col, row, H); for (let x = 0; x < W; x += 1 / kx) {
    const d = (x + 0.5 / kx) / col, r = skin.at(d), side = (y0: number, y1: number, fill: string) => { const a = ringAngle(r, y0), b = ringAngle(r, y1); if (b > a) { strip(x, a, b, fill); strip(x, Math.PI - b, Math.PI - a, fill); } };
    if (!coat && d > belly.from && d < (belly.to ?? s.length)) { const t = Math.min(1, (d - belly.from) / (belly.full - belly.from)), low = r.y - r.ry, y = low + (belly.y - low) * Math.sqrt(1 - (1 - t) ** 2); if (y > low) { const a = ringAngle(r, y); strip(x, -Math.PI - a, a, look.belly); } }
    if (!coat) for (const q of stripes) if (d >= q.from && d <= q.to) { const t = (d - q.from) / (q.to - q.from), y = q.y[0] + (q.y[1] - q.y[0]) * t ** (q.ease ?? 1), h = (q.h[0] + (q.h[1] - q.h[0]) * t) / 2 * (q.from > 0.25 ? Math.min(1, (d - q.from) / 0.7) ** 0.7 : 1); /* It starts as a point. */ side(y - h, y + h, q.color); }
    if (look.glare && d >= look.glare.from && d <= look.glare.to) { const a = skin.angle([d, look.glare.w / 2, 'top']); strip(x, a, Math.PI - a, look.glare.color ?? '#23262a'); }
    if (look.radome && d <= look.radome.to) strip(x, 0, 2 * Math.PI, look.radome.color);
  }
  // Seams between skin panels: rings round the body and two lines along each side. Fainter where a pixel covers more metal.
  const faint = Math.min(0.42, 0.42 * col / 110), gap = s.length > 20 ? 2.4 : 1.25, ring = look.seams ?? Array.from({ length: Math.round(s.length / gap) }, (_, i) => s.length * 0.09 + i * gap).filter(d => d < s.length * 0.93);
  g.fillStyle = `rgba(52,58,66,${faint})`; for (const d of ring) g.fillRect(Math.round(d * col), 0, 1, H);
  for (let x = Math.round((ring[0] ?? 0) * col); x < (ring.at(-1) ?? 0) * col; x++) for (const a of [0.97, 0.27, -0.55]) { const y = row(a); for (const v of [y, H / 2 - y]) g.fillRect(x, Math.round(v + H) % H, 1, 1); }
  // A row of rivets on both sides of each seam. They are too fine to see on an airliner, and melt into the paint from a few metres off.
  if (col > 100) {
    g.fillStyle = `rgba(52,58,66,${0.5 * faint})`; const long = [0.97, 0.27, -0.55].flatMap(a => [row(a), H / 2 - row(a)]), x1 = Math.round((ring.at(-1) ?? 0) * col);
    for (const d of ring) for (const k of [-3, 3]) for (let y = 1; y < H; y += 4) g.fillRect(Math.round(d * col) + k, y, 1, 1);
    for (const y of long) for (const k of [-2, 2]) for (let x = Math.round((ring[0] ?? 0) * col) + 5; x < x1; x += 5) g.fillRect(x, (Math.round(y) + k + H) % H, 1, 1);
  }
  // Exhaust soot along the body: dense at the pipe, wider and thinner further back.
  for (const q of look.soot ?? []) for (let x = Math.round(q.d * col); x < (q.d + q.len) * col; x++) {
    const d = (x + 0.5) / col, t = (d - q.d) / q.len, r = skin.at(d), a = ringAngle(r, q.y + (q.rise ?? 0) * t), w = q.h * (0.6 + 0.9 * t) / (r.ry + r.rz), k = Math.min(1, t * 12) * (1 - t) ** 1.5;
    for (const k0 of q.side ? [q.side] : [1, -1]) { const c = row(k0 > 0 ? a : Math.PI - a), n = w * H / (2 * Math.PI); for (let y = Math.ceil(c - n); y <= c + n; y++) { g.fillStyle = `rgba(46,40,35,${0.36 * k * (1 - ((y - c) / n) ** 2) ** 1.5})`; g.fillRect(x, (y + H) % H, 1, 1); } }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapT = THREE.RepeatWrapping; t.flipY = false; t.anisotropy = 8; t.onUpdate = () => { c.width = c.height = 1; }; /* On the graphics chip now, so the canvas gives its memory back. */ return t;
}
function fuselage(s: AircraftSpec, look: Look, skin: Skin, coat?: Coat) {
  // A few rings ahead of the first one round off the tip.
  const tip = skin.rings[0], bulb = Math.min(tip.ry, tip.rz) * 0.45, rings = [...[80, 60, 40, 20].map(q => ({ ...tip, x: tip.x + bulb * Math.sin(rad(q)), ry: tip.ry * Math.cos(rad(q)), rz: tip.rz * Math.cos(rad(q)) })), ...skin.rings], seg = 40, pos: number[] = [], uv: number[] = [], idx: number[] = [], m = seg + 1, nx = noseX(s);
  for (const r of rings) for (let i = 0; i <= seg; i++) { const p = ringPoint(r, (i / seg) * Math.PI * 2); pos.push(r.x, p.y, p.z); uv.push(Math.max(0, (nx - r.x) / s.length), i / seg); }
  for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < seg; i++) { const a = j * m + i, b = a + 1, c = a + m, d = c + 1; idx.push(a, b, c, b, d, c); }
  // Close the tail end, flat. The dome on the nose is part of the rings.
  { const r = rings.at(-1)!, c = pos.length / 3, l = (rings.length - 1) * m; pos.push(r.x, r.y, 0); uv.push(1, 0.25); for (let i = 0; i < seg; i++) idx.push(l + i, l + i + 1, c, i + 1, i, c + 1); pos.push(rings[0].x, rings[0].y, 0); uv.push(0, 0.25); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const n = g.attributes.normal, v = new THREE.Vector3(); for (let j = 0; j < rings.length; j++) { const a = j * m, b = a + seg; v.set(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize(); n.setXYZ(a, v.x, v.y, v.z); n.setXYZ(b, v.x, v.y, v.z); }
  return mesh(g, finish(new THREE.MeshStandardMaterial({ map: livery(s, look, skin, coat), roughness: 0.32, metalness: 0.05 }), 'paint'));
}
/** `round` is how long the rounded end is, in metres, for a tip that is not joined to anything. */
function panelMesh(p: Panel, mat: THREE.Material, round = 0, art?: PanelPaint) {
  const to = (s: Panel['root']) => sectionPoints(s, 10).map(q => V(q.x, q.y, q.z)), a = to(p.root), b = to(p.tip);
  const at = (t: number) => a.map((q, i) => q.clone().lerp(b[i], t));
  // Round each section from the rear edge over the top to the front one, which is the point furthest forward, and back underneath.
  const front = a.reduce((m, q, i) => (q.x > a[m].x ? i : m), 0), round_ = (i: number) => { const u = Math.min(1, Math.max(0, (p.root.le.x - a[i % a.length].x) / p.root.chord)); return i <= front ? 0.5 - u / 2 : 0.5 + u / 2; };
  const lay = (rings: THREE.Vector3[][], ts: number[]) => { const g = loft(rings); if (art) { const m = a.length + 1, uv = new Float32Array(g.attributes.position.count * 2); ts.forEach((t, j) => { for (let i = 0; i < m; i++) uv.set(art.uv(p, t, round_(i)), (j * m + i) * 2); }); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); } return mesh(g, mat); };
  if (!round) return lay([0, 0.5, 1].map(at), [0, 0.5, 1]);
  // The end draws in from both edges, more from the front, and thins out.
  const c = Math.min(0.3, round / Math.hypot(p.tip.le.y - p.root.le.y, p.tip.le.z - p.root.le.z));
  const ends = [0, 0.35, 0.62, 0.82, 0.95, 1], cap = ends.map(u => { const t = 1 - c * (1 - u), k = Math.sqrt(1 - u * u * 0.985), q = sectionAt(p, t), x = q.le.x - q.chord * 0.62, l = 0.5 + 0.5 * k; return at(t).map(v => V(x + (v.x - x) * l, q.le.y + (v.y - q.le.y) * k, q.le.z + (v.z - q.le.z) * k)); });
  return lay([at(0), at(0.5), ...cap], [0, 0.5, ...ends.map(u => 1 - c * (1 - u))]);
}

/** Lays a picture over a panel by where each corner lies along the chord and up the span. */
function spread(m: THREE.Mesh, p: Panel, share: number) {
  const g = m.geometry, a = g.attributes.position, uv = new Float32Array(a.count * 2), up = V(0, p.tip.le.y - p.root.le.y, p.tip.le.z - p.root.le.z), l = up.lengthSq();
  for (let i = 0; i < a.count; i++) { const t = Math.min(1, Math.max(0, ((a.getY(i) - p.root.le.y) * up.y + (a.getZ(i) - p.root.le.z) * up.z) / l)), q = sectionAt(p, t); uv[i * 2] = Math.min(0.995, Math.max(0.005, (q.le.x - a.getX(i)) / q.chord)) * share; uv[i * 2 + 1] = Math.min(0.995, Math.max(0.005, 1 - t)); }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return m;
}

/** One of a type's paint jobs, always the same for the same aircraft. */
function scheme(look: Look, name: string): Look {
  const n = look.schemes?.length ?? 0; if (!n || !name) return look; let h = 7; for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0; const swap = look.schemes![(h ^ (h >>> 9)) % (n + 1) - 1]; if (!swap) return look;
  return JSON.parse(JSON.stringify({ ...look, schemes: undefined }), (_, v) => (typeof v === 'string' && swap[v]) || v) as Look;
}

/** Aircraft drawn by a file of their own instead of the shared shapes below. */
const OWN: Record<string, (s: AircraftSpec) => OwnModel> = { c56e: buildEncore };
export class AircraftMesh {
  /** Says whether chocks are in, when that is not the same as the parking brake. */ showChocks: boolean | null = null;
  readonly root = new THREE.Group(); private noseGear = new THREE.Group(); wheels: Wheel[] = []; private chocks = new THREE.Group(); private roll = 0; private last = { x: 0, z: 0 };
  private canopy: THREE.Object3D | null = null;
  constructor(readonly a: Aircraft, private coat?: Coat) {
    if (a.spec.id === 'f18') { const h = buildHornet(a.spec); this.root.add(h.body, this.noseGear, this.chocks); this.noseGear.position.x = a.spec.wheelbase; this.noseGear.add(h.nose); this.noseGear.userData.moves = this.chocks.userData.moves = true; this.wheels = h.wheels; for (const w of h.wheels) w.m.userData.moves = true; this.chocks.add(...h.chocks); this.canopy = h.canopy; h.canopy.rotation.z = a.parkingBrake ? CANOPY_OPEN : 0; return; }
    const own = OWN[a.spec.id]?.(a.spec);
    if (own) { this.root.add(own.body, this.chocks); this.chocks.userData.moves = true; own.noseGear.position.x = a.spec.wheelbase; this.root.add(this.noseGear = own.noseGear); this.wheels = own.wheels; this.lights(own.body, a.spec); for (const side of [-1, 1]) this.chock(a.spec, side * a.spec.track / 2, a.spec.gear.mainR); return; }
    // With a coat it is put together a bit at a time by whoever asked for it.
    const job = this.build(); if (coat) this.rest = job; else while (!job.next().done);
  }
  /** What is still to be put together. */ rest?: Generator<void, void>;
  private *build(): Generator<void, void> {
    const { a, coat } = this, s = a.spec, look = coat?.look ?? scheme(LOOKS[s.id] ?? LOOKS.v35, a.paint ?? ''), clear = coat?.glass ?? cabinGlass(s, look), frame = new THREE.Group(), white = paint(look.base), skin = Skin.of(s);
    this.root.add(frame);
    if (s.taildragger) { const r = rad(s.taildragger); frame.rotation.z = r; frame.position.set(Math.sin(r) * s.gear.mainR, s.gear.mainR * (1 - Math.cos(r)), 0); }
    frame.add(fuselage(s, look, skin, coat)); yield; frame.add(panes(skin, look.panes, look.rim ? paint(look.rim, 0.6) : undefined, clear));
    yield; for (const r of look.cabin ?? []) { frame.add(windows(skin, r, paint(look.frame ?? '#c3c7cb', 0.4, 0.2), clear)); yield; }
    for (const d of look.doors ?? []) frame.add(door(skin, d, line), handle(skin, d));
    if (look.louvres) frame.add(louvres(skin, look.louvres));
    yield; this.flying(frame, s, look, skin, white); yield; this.engines(frame, s, look, white); yield; this.tailEngine(frame, s, white);
    addExhausts(frame, s, s.engines.z && look.nacelleColor ? paint(look.nacelleColor) : white); /* The planes of the parked rows have no id, and bring a strap with their covers. */ if (this.a.id && !this.a.live && !this.a.served && s.engines.held !== undefined) frame.add(strapMeshes(s)); this.lights(frame, s);
    for (const f of look.fairings ?? []) for (const k of f.both ? [1, -1] : [1]) { const q = blob(V(noseX(s) - f.at[0], f.at[1], f.at[2] * k), ...f.size, paint(f.color ?? look.base), f.seg ?? (f.square ? 28 : 20), f.square); q.rotation.z = rad(f.tilt ?? 0); frame.add(q); }
    yield; frame.add(details(s, skin, look.details ?? {}, look.panes[0], !coat)); yield; this.gear(s, look, skin); { const w = mainWells(s, look.main ?? {}, skin); if (w) this.root.add(w); }
    if (look.main?.flaps && look.nacelle && s.engines.z) { const q = look.main.flaps, e = s.engines, [a, b] = [Math.min(q.from, q.to), Math.max(q.from, q.to)], mat = wellPaint(a, b, e.z - q.half, e.z + q.half, q.y + 0.45); for (const k of [1, -1]) this.root.add(nacelleWell(look.nacelle, a - e.x, b - e.x, q.half * 0.94, V(e.x, e.y, k * e.z), mat)); }
    const nx = noseX(s), at = ([d, y, z]: [number, number, number], k: number) => V(nx - d, y, z * k);
    for (const q of look.struts ?? []) for (const k of q.both ? [1, -1] : [1]) { const a = at(q.a, k), b = at(q.b, k), e = V(0, a.z - b.z, b.y - a.y).normalize(); frame.add(mesh(loft([a, b].map(c => Array.from({ length: 12 }, (_, i) => { const t = i / 12 * Math.PI * 2; return c.clone().add(V(Math.cos(t) * q.w / 2, 0, 0)).addScaledVector(e, Math.sin(t) * q.t / 2); })), 'both'), paint(q.color ?? look.base))); }
    for (const q of look.plates ?? []) for (const k of q.both ? [1, -1] : [1]) { const c = q.at.map(p => at(p, k)), n = c[1].clone().sub(c[0]).cross(c[2].clone().sub(c[0])).normalize().multiplyScalar((q.t ?? 0.03) / 2); frame.add(mesh(loft([c.map(p => p.clone().add(n)), c.map(p => p.clone().sub(n))], 'both'), paint(q.color ?? look.base))); }

    yield; join(this.noseGear, this.wheels.map(w => w.m)); join(this.chocks); this.noseGear.userData.moves = this.chocks.userData.moves = true; this.root.add(this.chocks); yield;
    join(this.root, [this.noseGear, this.chocks, ...this.props, ...this.wheels.map(w => w.m)]);
  }
  /** Wings and tail, with their leading edges, hinge lines and the fillet ahead of the fin. */
  private flying(f: THREE.Group, s: AircraftSpec, look: Look, skin: Skin, white: THREE.Material) {
    const wingColor = look.wingColor ?? (s.group === 'Airliners' || s.group === 'Jets' ? '#c3c9cf' : look.base), wing = paint(wingColor, 0.4, 0.15), all = panels(s), sheet = this.coat || !all.length ? null : new PanelPaint(s, look, all, { wing: wingColor, stab: look.stabColor ?? look.base, tail: look.tail }), tail = paint(look.tail), art = this.coat && finish(new THREE.MeshStandardMaterial({ map: this.coat.fin, roughness: 0.35, metalness: 0.05 }), 'paint'), stab = look.stabColor ? paint(look.stabColor) : white, e = look.edges ?? {}, coat = { boot, metal: lip };
    // Tips that end in the open are rounded off. Drawn inside the collision shape, so nothing sticks out of it.
    const tipLen = (p: Panel) => (/ wing$/.test(p.name) && !p.name.includes('inner') && !s.wing.winglet && !s.wing.rake) || /tailplane|wingtip|foreplane/.test(p.name) || (p.name === 'fin' && (s.fin.top ?? s.height) - s.stab.y > 0.5) ? p.tip.chord * 0.3 : 0;
    for (const p of all) {
      const end = tipLen(p) ? 1 - Math.min(0.3, tipLen(p) / Math.hypot(p.tip.le.y - p.root.le.y, p.tip.le.z - p.root.le.z)) : 0.995;
      const isWing = p.name.includes('wing') && !p.name.includes('tip'), isFin = p.name === 'fin', vee = p.name.includes('V-tail'), isStab = p.name.includes('tailplane');
      if (sheet?.has(p)) f.add(panelMesh(p, sheet.mat, tipLen(p), sheet)); else if (art && (isFin || vee)) f.add(spread(panelMesh(p, art, tipLen(p)), p, this.coat!.share)); else f.add(panelMesh(p, p.name.includes('tip') && look.tipColor ? paint(look.tipColor) : isFin || vee || (p.name.includes('tip') && !s.wing.rake) ? tail : p.name.includes('tip') || isWing ? wing : isStab ? stab : white, tipLen(p)));
      const inner = Math.min(0.9, (s.fuselage.width * 0.5) / Math.max(0.1, Math.abs(p.tip.le.z - p.root.le.z)) * (p.root.le.z ? 0 : 1)), size = Math.max(0.006, p.root.chord * 0.004);
      if (isWing && e.wing) f.add(edge(p, coat[e.wing], p.root.le.z ? 0 : Math.max(inner * 0.8, e.from ?? 0), end, e.depth ?? 0.05));
      if ((isFin || isStab || vee) && e.tail) f.add(edge(p, coat[e.tail], isFin ? look.dorsal?.up ?? 0.15 : inner * 0.3, Math.min(0.98, end), e.depth ?? 0.06));
      if (sheet) continue; // Its picture has the joints.
      if (isWing) f.add(hinge(p, look.flaps?.u ?? 0.74, p.root.le.z ? 0.01 : Math.max(inner, look.flaps?.from ?? 0), 0.96, p.name.includes('inner') ? [] : look.flaps?.cuts ?? [0.58], size));
      if (isFin || vee || isStab) f.add(hinge(p, isFin ? 0.66 : 0.64, isFin ? 0.12 : 0.1, 0.94, [], size));
    }
    const fin = panels(s).find(p => p.name === 'fin'), d = look.dorsal;
    if (fin && d?.line) {
      const l = d.line, n = 28, root = fin.root, tip = fin.tip, d0 = l[0][0], d1 = l.at(-1)![0], wide = root.thick * root.chord * 0.42, rings = Array.from({ length: n + 1 }, (_, i) => {
        const e = d0 + (d1 - d0) * i / n, x = noseX(s) - e; let j = 0; while (j < l.length - 2 && l[j + 1][0] < e) j++; const top = Math.max(skin.top(e) + 0.004, l[j][1] + (l[j + 1][1] - l[j][1]) * (e - l[j][0]) / (l[j + 1][0] - l[j][0])), low = skin.top(e) - 0.1, w = 0.012 + wide * i / n;
        // No thicker than the fin where the two overlap.
        const half = (y: number, w: number) => { const t = Math.max(0, (y - root.le.y) / (tip.le.y - root.le.y)), q = wingPoint(fin, t, 0, 1), c = root.chord + (tip.chord - root.chord) * t, u = (q.x - x) / c; return u > 0 ? Math.min(w, Math.abs(wingPoint(fin, t, Math.min(1, u), -1).z) - 0.004) : w; };
        const p = [[low, 1], [low + (top - low) * 0.6, 0.8], [top - Math.min(w * 0.4, (top - low) * 0.3), 0.45]].map(([y, k]) => [y, half(y, w * k)]); return [...p.map(([y, z]) => V(x, y, z)), V(x, top, 0), ...p.reverse().map(([y, z]) => V(x, y, -z))];
      });
      f.add(mesh(loft(rings, 'both'), tail));
    } else if (fin && d) {
      // Thin at the front, as thick as the fin where it meets it.
      const x0 = noseX(s) - d.from, rings: THREE.Vector3[][] = [], n = 14; for (let i = 0; i <= n; i++) { const t = i / n, end = wingPoint(fin, d.up, 0.06, 1), foot = wingPoint(fin, 0.02, 0.06, 1), x = x0 + (end.x - x0) * t, low = skin.top(noseX(s) - x) - 0.12, y = skin.top(d.from) + (end.y - skin.top(d.from)) * t ** (d.ease ?? 1.8), w = 0.015 + (Math.abs(foot.z) * 1.1 + 0.02) * t; rings.push([V(x, low, w), V(x, low + (y - low) * 0.6, w * 0.8), V(x, y - w * 0.4, w * 0.45), V(x, y, 0), V(x, y - w * 0.4, -w * 0.45), V(x, low + (y - low) * 0.6, -w * 0.8), V(x, low, -w)]); }
      f.add(mesh(loft(rings, 'both'), d.color ? paint(d.color) : white));
    }
  }
  private engines(f: THREE.Group, s: AircraftSpec, look: Look, white: THREE.Material) {
    const e = s.engines, cowl = look.nacelleColor ? paint(look.nacelleColor) : white;
    for (const side of e.z ? [-1, 1] : [0]) {
      const g = new THREE.Group(); g.position.set(e.x, e.y, side * e.z); f.add(g); const L = e.length / 2, r = e.r;
      if (side && !e.prop) g.add(turbofan(s, look.fan ?? {}, side, white, look.fan?.color ? paint(look.fan.color, 0.3, 0.1) : white));
      else if (side && e.prop && look.nacelleTop && look.nacelle) g.add(nacelleTwo(look.nacelle, look.nacelleTop, cowl));
      else if (side) g.add(nacelle(look.nacelle ?? (e.pusher ? [[-L, -r * 0.6, r * 0.6, r * 1.2], [-L * 0.5, -r, r, r * 1.9], [L * 0.3, -r * 1.1, r * 1.1, r * 2], [L * 0.8, -r * 0.7, r * 0.7, r * 1.4], [L, -r * 0.08, r * 0.08, r * 0.16]] : [[L, -r * 0.6, r * 0.6, r * 1.1], [L * 0.85, -r * 0.95, r * 0.9, r * 1.7], [L * 0.3, -r * 1.1, r * 1.1, r * 2], [-L * 0.45, -r * 0.95, r * 0.95, r * 1.7], [-L, -r * 0.1, r * 0.1, r * 0.16]]), cowl));
      if (e.prop) { const p = propeller(s, look.prop ?? {}); p.position.x = propX(s) - e.x; g.add(p); if (this.a.live || this.a.served) { /* All but the spinner, which looks the same at any angle. */ const b = new THREE.Group(); b.add(...p.children.slice(0, -1)); b.userData.moves = true; p.add(b); this.props.push(b); } }
    }
  }
  /** Tail engine: round intake on the fuselage ahead of the fin, a fairing back into the fin, and the nozzle at the tail end. */
  private tailEngine(f: THREE.Group, s: AircraftSpec, white: THREE.Material) {
    const c = s.engines.centre; if (!c) return; const add = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number) => { const q = mesh(geo, m, V(x, y, 0)); f.add(q); return q; };
    // Smooth the few duct stations into a curve before skinning them.
    const key = centreDuct(s), spine = new THREE.CatmullRomCurve3(key.map(r => V(r.x, r.y, 0)), false, 'centripetal'), size = new THREE.CatmullRomCurve3(key.map(r => V(r.x, r.ry, r.rz)), false, 'centripetal');
    const rings = Array.from({ length: 31 }, (_, i) => { const p = spine.getPoint(i / 30), z = size.getPoint(i / 30); return Array.from({ length: 32 }, (_, j) => { const a = (j / 32) * Math.PI * 2; return V(p.x, p.y + Math.sin(a) * z.y, Math.cos(a) * z.z); }); });
    add(loft(rings), white, 0, 0);
    add(lathe([[-0.3, c.r * 0.82], [-0.02, c.r * 0.87], [0.02, c.r * 0.94], [-0.03, c.r * 1.0], [-0.16, c.r * 1.03]]), lip, c.x, c.y);
    const hole = add(new THREE.CircleGeometry(c.r * 0.84, 28), dark, c.x - 0.28, c.y); hole.rotation.y = Math.PI / 2;
    const fan = fanFace(c.r * 0.84); fan.position.set(c.x - 0.2, c.y, 0); f.add(fan);
    // The pedestal the intake stands on, down to the roof.
    const roof = fuselageRings(s).reduce((a, r) => (Math.abs(r.x - c.x) < Math.abs(a.x - c.x) ? r : a)), y0 = roof.y + roof.ry - 0.15, h = c.y - c.r * 0.8 - y0;
    if (h > 0) f.add(box(c.duct * 0.5, h, c.r * 0.9, V(c.x - c.duct * 0.3, y0 + h / 2, 0), white));
    const e = fuselageRings(s).at(-1)!, r = Math.min(e.ry, e.rz);
    add(lathe([[0.45, r * 1.12], [0, r * 1.04], [-0.12, r * 0.98], [-0.12, r * 0.88], [0.25, r * 0.84]]), metal, e.x, e.y); const back = add(new THREE.CircleGeometry(r * 0.9, 28), dark, e.x + 0.05, e.y); back.rotation.y = -Math.PI / 2; add(lathe([[0.1, r * 0.4], [-0.3, 0.01]]), metal, e.x, e.y);
  }
  private lights(f: THREE.Group, s: AircraftSpec) {
    for (const p of panels(s)) if (p.name.endsWith(s.wing.winglet || s.wing.rake ? 'wingtip' : ' wing') && !p.name.includes('inner')) { const q = blob(V(p.tip.le.x - p.tip.chord * (s.wing.winglet ? 0.52 : 0.1) /* A winglet is rounded off, so its top is further back. */, p.tip.le.y, p.tip.le.z - Math.sign(p.tip.le.z) * 0.02), Math.max(0.16, s.span * 0.009), Math.max(0.05, s.span * 0.0024), Math.max(0.06, s.span * 0.003), p.name.startsWith('left') ? portLight : starLight, 12); q.castShadow = false; f.add(q); }
  }
  private gear(s: AircraftSpec, look: Look, skin: Skin) {
    const g = s.gear, xs = mainGearX(s), w = g.mainR * ((g.dual ?? s.length > 14.6) ? 1.5 : 1);
    for (const side of [-1, 1] as const) {
      this.wheels.push(...mainGear(s, look.main ?? {}, xs, side, look.base, this.root));
      if (!this.coat) this.chock(s, side * s.track / 2, w);
    }
    this.noseGear.position.set(s.wheelbase, 0, 0); this.root.add(this.noseGear);
    if (s.taildragger) this.tailWheel(s, skin);
    else this.wheels.push(...noseGear(s, look.nose ?? {}, skin, this.noseGear, this.root, look.base));
  }
  /** Castoring tail wheel: a fork under a swivel, on a leaf spring that runs back from the belly. */
  private chock(s: AircraftSpec, z: number, width: number) {
    const xs = mainGearX(s); chockPair(this.chocks, xs.at(-1)!, xs[0], z, s.gear.mainR, width, chock);
  }
  private tailWheel(s: AircraftSpec, skin: Skin) {
    const R = s.gear.noseR, r = R * 0.17, g = this.noseGear, q = wheel(R, R * 0.62), top = R * 2.25, w = R * 0.31 + r * 0.9; q.position.set(-R * 0.35, R, 0); this.wheels.push({ m: q, r: R });
    g.add(q, cyl(r * 1.5, V(0, top - r * 0.6, 0), V(0, top + R * 0.42, 0), legPaint, 16), cyl(r * 1.9, V(0, top + R * 0.12, 0), V(0, top + R * 0.2, 0), metal, 16), box(R * 0.62, r * 1.1, w * 2 + r, V(-R * 0.08, top - r * 0.8, 0), legPaint), cyl(r * 0.55, V(-R * 0.35, R, -w - r), V(-R * 0.35, R, w + r), metal, 12));
    for (const k of [1, -1]) g.add(bar(V(-R * 0.08, top - r * 0.6, k * w), V(-R * 0.35, R * 0.9, k * w), r * 2.6, r * 0.8, legPaint));
    const at = (d: number) => { const p = sit(s, { x: noseX(s) - d, y: skin.bottom(d), z: 0 }); return V(p.x, p.y, 0); }, d = noseX(s) - s.wheelbase, a = at(d - R * 5.2), end = V(s.wheelbase + r, top + R * 0.36, 0), n = 8, rings: THREE.Vector3[][] = [];
    for (let i = 0; i <= n; i++) { const t = i / n, p = a.clone().lerp(end, t); p.y -= Math.sin(t * Math.PI) * R * 0.22; const z = R * (0.34 - 0.14 * t), h = R * (0.16 - 0.06 * t); rings.push([V(p.x, p.y + h, z), V(p.x, p.y - h, z), V(p.x, p.y - h, -z), V(p.x, p.y + h, -z)]); }
    this.root.add(mesh(loft(rings, 'both'), metal));
  }
  /** The blades of each propeller, on an aircraft whose engines can run. */ readonly props: THREE.Group[] = [];
  /** Extra pitch on the nose strut after a jolt through the bar, radians, nose up. */ nod = 0;
  update(caster: number) {
    const b = this.a.body; this.root.position.set(b.pos.x, b.pos.y, b.pos.z); this.root.quaternion.set(b.rot.x, b.rot.y, b.rot.z, b.rot.w); if (this.nod) this.root.rotateZ(this.nod);
    const f = { x: Math.cos(b.yaw), z: -Math.sin(b.yaw) }, d = (b.pos.x - this.last.x) * f.x + (b.pos.z - this.last.z) * f.z; this.last = { x: b.pos.x, z: b.pos.z };
    if (Math.abs(d) < 2) this.roll -= d; for (const w of this.wheels) w.m.rotation.z = this.roll / w.r;
    this.noseGear.rotation.y = this.a.triangle ? caster + Math.PI : this.a.steer; this.chocks.visible = this.showChocks ?? (this.a.parkingBrake && !this.a.served);
    // The canopy stands open while the aircraft is chocked and shuts for the tow.
    if (this.canopy) { const to = this.a.parkingBrake ? CANOPY_OPEN : 0, r = this.canopy.rotation; r.z += Math.max(-0.008, Math.min(0.008, to - r.z)); }
  }
}
const portLight = new THREE.MeshBasicMaterial({ color: '#ff3b30' }), starLight = new THREE.MeshBasicMaterial({ color: '#2ee86b' }), chock = finish(std('#e6b417', 0.8), 'worn');
