/** The jet center as the camera behind the tug meets it, in metres from the airport's own zero: its front, its two sides, and how high the front wall and the ridge behind it are. */
const FRONT = -12.6, WEST = -33, EAST = 15, EAVE = 8.4, RIDGE = 11.4, BACK = 3.5;
type P = { x: number; y: number; z: number };
const soft = (v: number) => { const u = Math.min(1, Math.max(0, v)); return u * u * (3 - 2 * u); };

/** How far the camera has to come forward so that the building does not stand between it and the tug: 0 with a free view, and it grows without a jump. `o` is where the airport's zero lies. */
export function pastEaves(cam: P, tug: P, o: { x: number; z: number }) {
  const front = o.z + FRONT, deep = front - cam.z; if (deep <= 0 || tug.z <= front) return 0;
  const at = (z: number) => { const u = (tug.z - z) / (tug.z - cam.z); return { x: tug.x + (cam.x - tug.x) * u, y: 0.5 + (cam.y - 0.5) * u }; };
  const wall = at(front), over = deep > BACK ? at(front - BACK).y - RIDGE : Infinity, beside = Math.max(o.x + WEST - wall.x, wall.x - o.x - EAST);
  return (deep + 0.6) * soft(deep / 0.6) * soft(1 - beside / 3) * soft(1 - Math.min(wall.y - EAVE, over) / 2.5);
}
