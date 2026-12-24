import * as THREE from 'three';
export type P3 = [number, number, number];
/** A rectangle of a texture: u0, v0, u1, v1, with v up. */ export type Cell = [number, number, number, number];
/** Collects flat quads into one mesh, each with its own colour and piece of texture, so a whole building is one draw call. */
export class Soup {
  private pos: number[] = []; private nor: number[] = []; private uv: number[] = []; private col: number[] = []; private c = new THREE.Color();
  constructor(readonly plain: Cell = [0, 0, 0, 0]) {}
  /** Corners anticlockwise as seen from the side that shows, starting bottom left. `shade` darkens each corner. `light` is the direction it is lit from, when that is not straight off the face. */
  quad(a: P3, b: P3, c: P3, d: P3, color: THREE.ColorRepresentation = '#fff', cell: Cell = this.plain, shade: [number, number, number, number] = [1, 1, 1, 1], light?: P3) {
    /* From the diagonals, so a corner may be doubled to make a triangle. */ const u = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], v = [d[0] - b[0], d[1] - b[1], d[2] - b[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1; this.c.set(color);
    const q = [a, b, c, d], t = [[cell[0], cell[1]], [cell[2], cell[1]], [cell[2], cell[3]], [cell[0], cell[3]]];
    for (const i of [0, 1, 2, 0, 2, 3]) { this.pos.push(...q[i]); if (light) this.nor.push(...light); else this.nor.push(n[0] / l, n[1] / l, n[2] / l); this.uv.push(...t[i]); this.col.push(this.c.r * shade[i], this.c.g * shade[i], this.c.b * shade[i]); }
    return this;
  }
  /** Box from its low corner to its high corner. `skip` leaves sides out: letters from "xXyYzZ". */
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, color: THREE.ColorRepresentation, skip = '') {
    const s = (k: string) => !skip.includes(k);
    if (s('Z')) this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], color); if (s('z')) this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], color);
    if (s('X')) this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], color); if (s('x')) this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], color);
    if (s('Y')) this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], color); if (s('y')) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], color); return this;
  }
  /** Flat polygon, points anticlockwise from above after `flip` is worked out here. */
  lid(pts: { x: number; z: number }[], y: number, color: THREE.ColorRepresentation) {
    this.c.set(color); for (const t of THREE.ShapeUtils.triangulateShape(pts.map(p => new THREE.Vector2(p.x, -p.z)), [])) { const [a, b, c] = t.map(i => pts[i]), up = (b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z) > 0; for (const p of up ? [a, b, c] : [a, c, b]) { this.pos.push(p.x, y, p.z); this.nor.push(0, 1, 0); this.uv.push(this.plain[0], this.plain[1]); this.col.push(this.c.r, this.c.g, this.c.b); } } return this;
  }
  /** Add another geometry in one colour. */
  add(g: THREE.BufferGeometry, m: THREE.Matrix4, color: THREE.ColorRepresentation) {
    const q = (g.index ? g.toNonIndexed() : g.clone()).applyMatrix4(m); if (!q.attributes.normal) q.computeVertexNormals(); this.c.set(color); const p = q.attributes.position, n = q.attributes.normal; for (let i = 0; i < p.count; i++) { this.pos.push(p.getX(i), p.getY(i), p.getZ(i)); this.nor.push(n.getX(i), n.getY(i), n.getZ(i)); this.uv.push(this.plain[0], this.plain[1]); this.col.push(this.c.r, this.c.g, this.c.b); } q.dispose(); return this;
  }
  geometry() { const g = new THREE.BufferGeometry(); for (const [k, a, n] of [['position', this.pos, 3], ['normal', this.nor, 3], ['uv', this.uv, 2], ['color', this.col, 3]] as const) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); return g; }
}
