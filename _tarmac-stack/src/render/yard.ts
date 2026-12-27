import * as THREE from 'three';
import { car } from './car-park.ts';
import type { Soup } from './soup.ts';

/**
 * What stands along the south edge of the ramp, east of the line crew's gate, after a photo taken from the line crew's room: pickups, old
 * fuel trucks, two de-icing trucks with their booms folded, two snow plows, and the poles along the road. Simple shapes, joined into the
 * ramp's own mesh. Places are worked out from the photo against the mapped buildings, good to a few metres.
 */
export type Vehicle = 'pickup' | 'tanker' | 'bowser' | 'boom';
/** Noses to the ramp, backs to the barriers. */ const OUT = -1.75;
/** Airport coordinates: x west, z north. `yaw` 0 points west. */
export const YARD: { kind: Vehicle; x: number; z: number; yaw: number; paint: string }[] = [
  { kind: 'pickup', x: -100.1, z: -152.4, yaw: OUT, paint: '#a5291f' }, { kind: 'pickup', x: -96.6, z: -151.8, yaw: OUT + 0.03, paint: '#1e2124' }, { kind: 'pickup', x: -93.2, z: -151.2, yaw: OUT, paint: '#d9dcdd' }, { kind: 'pickup', x: -89.9, z: -150.6, yaw: OUT - 0.02, paint: '#23272b' },
  { kind: 'tanker', x: -86, z: -149.2, yaw: OUT, paint: '#f1f1ee' }, { kind: 'bowser', x: -81.3, z: -148.4, yaw: OUT + 0.02, paint: '#f3f3f0' }, { kind: 'boom', x: -72.9, z: -147, yaw: OUT, paint: '#eceeed' }, { kind: 'boom', x: -69.4, z: -146.3, yaw: OUT - 0.02, paint: '#1f3f86' },
];
/** The two plows next to the gate: the middle of each machine, and the size of its blade in metres. Each is a mesh of its own, `plow-big` and `plow-small`, so a better model can take its place. */
export const PLOWS = [
  { name: 'plow-big', x: -56.6, z: -142.4, yaw: -1.5, paint: '#d9a514', blade: 7, high: 1.5, cab: true }, { name: 'plow-small', x: -63.9, z: -144.4, yaw: -1.62, paint: '#cf7d1c', blade: 3.5, high: 1.5, cab: false },
];
/** Light poles on the ramp with two arms. */ export const LAMPS: [number, number][] = [[-62, -20], [92, 6], [-53, -132.6], [26, -112]];
/** Along the road, outside the fence: lamps with one arm, and wooden power poles with the height of each. */
export const ROAD_LAMPS: [number, number][] = [[-91, -168.6], [-99.4, -170.2], [-152.4, -180.2]], POSTS: [number, number, number][] = [[-61.9, -163.8, 11.5], [-103.6, -171, 11.5], [-153.8, -180.9, 11.5], [-63.3, -153.6, 6]];
/** The hydrant, two yellow posts and a cabinet at the corner of the fence. */ export const CORNER = { hydrant: [-53, -139], posts: [[-52.6, -140.6], [-52.6, -141.6]], cabinet: [-52.8, -144.6] } as const;
/** Length and width on the ground of everything here that a person on foot walks round. */
export const FOOTPRINTS = [...YARD.map(v => ({ ...v, l: v.kind === 'pickup' ? 5.7 : 7.2, w: v.kind === 'pickup' ? 2 : 2.3 })), ...PLOWS.map(p => ({ ...p, l: 7.4, w: 2.8 })), ...PLOWS.map(p => ({ x: p.x + Math.cos(p.yaw) * 3.3, z: p.z - Math.sin(p.yaw) * 3.3, yaw: p.yaw, l: 1.4, w: p.blade }))];

type Put = (g: THREE.BufferGeometry, x: number, y: number, z: number, color: string, tip?: number) => void;
/** Adds parts in a machine's own frame: x forward, y up, z to its side. `tip` turns a part about z. */
const putter = (s: Soup, m: THREE.Matrix4): Put => (g, x, y, z, color, tip = 0) => s.add(g, new THREE.Matrix4().makeRotationZ(tip).setPosition(x, y, z).premultiply(m), color);
const box = (l: number, h: number, w: number) => new THREE.BoxGeometry(l, h, w), wheel = (r: number, w: number) => new THREE.CylinderGeometry(r, r, w, 12).rotateX(Math.PI / 2), TYRE = '#17181a', GLASS = '#20282e';

export function pickup(s: Soup, m: THREE.Matrix4, paint: string) {
  const at = putter(s, m); at(box(5.7, 0.5, 1.95), 0, 0.72, 0, paint); at(box(1.5, 0.3, 1.9), 2, 1.1, 0, paint); at(box(1.9, 0.62, 1.7), 0.35, 1.45, 0, GLASS); at(box(1.75, 0.07, 1.62), 0.3, 1.79, 0, paint);
  for (const e of [-0.9, 0.9]) { at(box(2, 0.42, 0.12), -1.75, 1.16, e, paint); at(box(0.06, 0.3, 0.2), -2.86, 0.95, e * 0.95, '#a3221c'); at(box(0.05, 0.18, 0.36), 2.86, 0.92, e * 0.8, '#e6e6de'); for (const x of [-1.75, 1.85]) at(wheel(0.4, 0.28), x, 0.4, e, TYRE); }
  at(box(0.1, 0.42, 1.8), -2.78, 1.16, 0, paint); at(box(0.05, 0.24, 1), 2.86, 0.9, 0, '#2a2d30'); for (const x of [-2.92, 2.9]) at(box(0.14, 0.16, 1.9), x, 0.55, 0, '#b9bcbd'); at(box(1.95, 0.03, 1.66), -1.75, 0.985, 0, '#33373a');
}
/** An old truck with a long nose, carrying a round tank, a boxy tank, or a boom with a basket. */
function truck(s: Soup, m: THREE.Matrix4, kind: Vehicle, paint: string) {
  const at = putter(s, m); at(box(6.8, 0.26, 1), 0, 0.82, 0, '#2b2e31'); at(box(1.5, 0.75, 1.8), 2.75, 1.3, 0, paint); at(box(0.06, 0.42, 1.3), 3.52, 1.3, 0, '#6d7274'); for (const e of [-0.78, 0.78]) at(box(0.06, 0.2, 0.22), 3.52, 1.3, e, '#efeee4'); at(box(0.16, 0.24, 2.1), 3.62, 0.78, 0, '#d9dbd9');
  at(box(1.35, 0.95, 2), 1.4, 1.4, 0, paint); at(box(1.25, 0.56, 1.86), 1.36, 2.14, 0, GLASS); at(box(1.35, 0.1, 1.96), 1.34, 2.46, 0, paint); for (const e of [-0.92, 0.92]) for (const x of [-2, 2.7]) at(wheel(0.48, 0.34), x, 0.48, e, TYRE);
  if (kind === 'tanker') { at(new THREE.CylinderGeometry(0.95, 0.95, 3.9, 14).rotateZ(Math.PI / 2), -1.35, 1.9, 0, paint); at(box(0.5, 0.9, 2.1), -3.1, 1.3, 0, '#c9ccca'); }
  else if (kind === 'bowser') { at(box(4, 1.25, 2.25), -1.35, 1.6, 0, paint); at(new THREE.CylinderGeometry(1.12, 1.12, 4, 14, 1, false, 0, Math.PI).scale(1, 1, 0.45).rotateX(-Math.PI / 2).rotateY(Math.PI / 2), -1.35, 2.2, 0, paint); for (const e of [-1.13, 1.13]) { at(box(0.9, 0.7, 0.03), 0, 1.4, e, '#3b4247'); at(box(0.5, 0.5, 0.03), -0.1, 2.05, e, '#b8352b'); } }
  else { const pale = '#eceeec'; at(box(3.7, 1.2, 2.2), -1.45, 1.5, 0, paint); at(box(2.4, 0.75, 1.7), -1.9, 2.45, 0, paint); at(box(0.7, 0.5, 0.7), -2.5, 3, 0, '#8b9296'); at(box(4.2, 0.26, 0.28), -0.5, 3.3, 0.18, pale, 0.03); at(box(3.4, 0.2, 0.22), -0.9, 3.6, -0.12, pale, -0.06); at(box(0.85, 1, 1.05), 1.85, 3.1, 0.1, pale); at(box(0.75, 0.05, 0.95), 1.85, 3.61, 0.1, '#33393d'); }
}
/** A wheel loader pushing a box blade. */
export function plow(s: Soup, m: THREE.Matrix4, p: (typeof PLOWS)[number]) {
  const at = putter(s, m), dark = '#2b2c2b'; for (const x of [-1.55, 1.35]) for (const e of [-1, 1]) { at(wheel(0.78, 0.56), x, 0.78, e, TYRE); at(wheel(0.36, 0.6), x, 0.78, e, p.paint); }
  at(box(4.6, 0.5, 1), -0.2, 1.05, 0, dark); at(box(2.2, 1, 1.5), -2.1, 1.75, 0, p.paint); at(box(0.1, 0.7, 1.2), -3.22, 1.75, 0, dark); at(box(1.1, 0.9, 1.2), 1, 1.6, 0, p.paint); for (const e of [-0.72, 0.72]) { at(box(2.3, 0.24, 0.16), 2, 1.25, e, p.paint, -0.35); at(box(1.6, 0.1, 0.1), 2, 1.65, e * 0.6, '#b9bcbd', -0.35); }
  at(box(1.25, p.cab ? 1.15 : 0.35, 1.35), -0.35, p.cab ? 2.65 : 2.1, 0, p.cab ? GLASS : dark); at(box(1.5, 0.13, 1.6), -0.35, 3.29, 0, p.paint); for (const x of [-0.98, 0.28]) for (const e of [-0.68, 0.68]) at(box(0.1, 1.35, 0.1), x, 2.6, e, p.paint); at(new THREE.CylinderGeometry(0.06, 0.06, 0.8, 6), -2, 2.6, 0.35, dark);
  const f = 3.05; at(box(0.12, p.high - 0.12, p.blade), f, p.high / 2 + 0.12, 0, p.paint); at(box(0.14, 0.14, p.blade), f + 0.02, 0.09, 0, dark); at(box(0.3, 0.14, p.blade), f + 0.1, p.high + 0.02, 0, p.paint); for (const e of [-0.28, 0.28]) at(box(0.14, p.high - 0.1, 0.16), f - 0.12, p.high / 2, e * p.blade, dark); if (p.blade > 5) for (const e of [-0.5, 0.5]) at(box(1.15, p.high - 0.1, 0.1), f + 0.55, p.high / 2 + 0.06, e * p.blade, p.paint);
}

/** Put the whole row on the ground, whose height `ground` gives, and hand back the plows to be drawn on their own. */
export function yard(s: Soup, ground: (x: number, z: number) => number, soup: () => Soup) {
  const M = (x: number, z: number, yaw = 0) => new THREE.Matrix4().makeRotationY(yaw).setPosition(x, ground(x, z), z), rod = (x: number, z: number, h: number, r: number, c: string, up = 0) => s.add(new THREE.CylinderGeometry(r * 0.75, r, h, 7), M(x, z).multiply(new THREE.Matrix4().makeTranslation(0, up + h / 2, 0)), c);
  for (const v of YARD) v.kind === 'pickup' ? car(s, M(v.x, v.z, v.yaw), 'pickup', v.paint) : truck(s, M(v.x, v.z, v.yaw), v.kind, v.paint);
  // Outside the fence, by the road: a white cargo trailer and two parked cars.
  { const at = putter(s, M(-136, -169.6, -0.18)); at(box(4.8, 2.1, 2.1), 0, 1.6, 0, '#eeefed'); at(box(1.4, 0.1, 0.1), 3, 0.55, 0, '#55595b'); for (const e of [-1, 1]) for (const x of [-0.8, 0]) at(wheel(0.34, 0.2), x, 0.34, e, TYRE); } pickup(s, M(-159, -174, -0.18), '#e8e9e6'); pickup(s, M(-151, -172.4, -0.18), '#26292c');
  // Power poles with a crossarm; the short one is a stub. Then the road lamps, each arm reaching over the road.
  for (const [x, z, h] of POSTS) { rod(x, z, h, 0.17, '#8b7358'); if (h < 9) continue; const at = putter(s, M(x, z, 1.75)); at(box(0.12, 0.14, 2.3), 0, h - 0.5, 0, '#7d6850'); for (const e of [-1, 0, 1]) at(box(0.09, 0.2, 0.09), 0, h - 0.33, e, '#cfd3d2'); if (x > -70) at(new THREE.CylinderGeometry(0.24, 0.24, 0.8, 8), 0.4, h - 1.9, 0, '#c3c8c9'); }
  for (const [x, z] of ROAD_LAMPS) { rod(x, z, 10, 0.12, '#6f6a5f'); const at = putter(s, M(x, z)); at(box(2.4, 0.08, 0.08), -1.15, 10.1, 0, '#6f6a5f', -0.1); at(box(0.7, 0.13, 0.28), -2.5, 10.24, 0, '#9ba1a3'); }
  const [hx, hz] = CORNER.hydrant; rod(hx, hz, 0.62, 0.16, '#e9e9e4'); rod(hx, hz, 0.2, 0.2, '#b3352a', 0.62); for (const [x, z] of CORNER.posts) rod(x, z, 1.1, 0.13, '#e2c21f'); { const [x, z] = CORNER.cabinet, at = putter(s, M(x, z)); at(box(1, 1.3, 2), 0, 0.65, 0, '#d9dcda'); at(box(0.03, 0.7, 0.8), 0.52, 0.65, 0.3, '#8d9496'); }
  return PLOWS.map(p => { const own = soup(); plow(own, M(p.x, p.z, p.yaw), p); return { name: p.name, soup: own }; });
}
