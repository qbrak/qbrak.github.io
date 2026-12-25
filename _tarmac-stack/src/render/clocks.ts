import * as THREE from 'three';

/** What the car's instruments show. `speed` is in metres a second, either way. */
export interface ClockReading { rpm: number; speed: number }
export const MPH = 2.23694;
/** The plate, metres, and the two dials that work: middle across the plate, radius, end of the scale, a number every `step`, marks in between, and where the red begins. */
const W = 0.352, H = 0.116, PX = 1408;
export const DIALS = { revs: { x: -0.073, r: 0.054, end: 7, step: 1, marks: 2, red: 6, unit: 'x1000 rpm' }, speed: { x: 0.049, r: 0.054, end: 80, step: 20, marks: 4, red: Infinity, unit: 'mph' } };
/** Fuel and temperature stay where they are. */ const SMALL = [{ x: -0.152, name: 'FUEL', ends: ['E', 'F'], at: 0.7 }, { x: 0.14, name: 'TEMP', ends: ['C', 'H'], at: 0.46 }], SMALL_R = 0.022;
/** Angle of the needle for a share of the scale, counter-clockwise from three o'clock as the driver sees it. The dials begin at the lower left and go round 250 degrees. */
export const turnOf = (u: number) => (215 - 250 * Math.min(1, Math.max(0, u))) * Math.PI / 180;
const smallTurn = (u: number) => (150 - 120 * u) * Math.PI / 180;
const INK = '#eef0ea', RED = '#e0402a', NEEDLE = '#ff6a2c';

let art: THREE.MeshStandardMaterial | null = null;
/** The plate with everything on it that does not move, printed once. */
function plate() {
  if (art) return art; art = new THREE.MeshStandardMaterial({ roughness: 0.5 }); /* Tests have no page to draw on. */ if (typeof document === 'undefined') return art;
  const c = document.createElement('canvas'), k = PX / W; c.width = PX; c.height = Math.round(H * k); const g = c.getContext('2d')!, X = (x: number) => (x + W / 2) * k, Y = c.height / 2;
  g.fillStyle = '#0b0d0e'; g.fillRect(0, 0, c.width, c.height); g.textAlign = 'center'; g.textBaseline = 'middle';
  const mark = (x: number, a: number, r0: number, r1: number, w: number, s: string) => { g.strokeStyle = s; g.lineWidth = w * k; g.beginPath(); g.moveTo(X(x) + Math.cos(a) * r0 * k, Y - Math.sin(a) * r0 * k); g.lineTo(X(x) + Math.cos(a) * r1 * k, Y - Math.sin(a) * r1 * k); g.stroke(); }, ring = (x: number, r: number) => { g.strokeStyle = '#8d9293'; g.lineWidth = 0.0014 * k; g.beginPath(); g.arc(X(x), Y, r * k, 0, 7); g.stroke(); }, text = (t: string, x: number, y: number, size: number, s = INK) => { g.fillStyle = s; g.font = `700 ${Math.round(size * k)}px "Segoe UI", Roboto, Helvetica, Arial, sans-serif`; g.fillText(t, X(x), Y - y * k); };
  for (const d of Object.values(DIALS)) {
    ring(d.x, d.r); if (d.red < d.end) { g.strokeStyle = RED; g.lineWidth = 0.004 * k; g.beginPath(); g.arc(X(d.x), Y, (d.r - 0.004) * k, -turnOf(d.red / d.end), -turnOf(1)); g.stroke(); }
    const n = d.end / d.step * d.marks; for (let i = 0; i <= n; i++) { const v = i * d.step / d.marks, a = turnOf(v / d.end), big = i % d.marks === 0; mark(d.x, a, d.r * (big ? 0.8 : 0.87), d.r * 0.96, big ? 0.0018 : 0.001, v >= d.red ? RED : INK); if (big) text(String(v), d.x + Math.cos(a) * d.r * 0.61, Math.sin(a) * d.r * 0.61, 0.0115, v >= d.red ? RED : INK); }
    text(d.unit, d.x, -d.r * 0.68, d.unit.length > 4 ? 0.0062 : 0.0085, '#c3c8c4');
  }
  for (const s of SMALL) { ring(s.x, SMALL_R); for (let i = 0; i <= 4; i++) mark(s.x, smallTurn(i / 4), SMALL_R * (i % 2 ? 0.8 : 0.7), SMALL_R * 0.94, 0.001, INK); for (const e of [0, 1]) text(s.ends[e], s.x + (e ? 1 : -1) * SMALL_R * 0.62, SMALL_R * 0.02, 0.0062); text(s.name, s.x, -SMALL_R * 0.6, 0.0056, '#c3c8c4'); mark(s.x, smallTurn(s.at), 0, SMALL_R * 0.74, 0.0014, NEEDLE); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; art.map = t; /* A little light of its own, so that it can be read in the shade of the hood and at night. */ art.emissive.set('#ffffff'); art.emissiveMap = t; art.emissiveIntensity = 0.28; return art;
}

/** Rev counter and speedometer of the Subaru, in front of the ones drawn on its dashboard. Origin in the middle of the plate, faces +Z, x to the driver's right. */
export class Clocks {
  readonly root = new THREE.Group(); private at = { revs: 0, speed: 0 }; private needles: Record<'revs' | 'speed', THREE.Mesh>;
  constructor() {
    const face = new THREE.Mesh(new THREE.PlaneGeometry(W, H), plate()), red = new THREE.MeshStandardMaterial({ color: NEEDLE, roughness: 0.5, emissive: NEEDLE, emissiveIntensity: 0.45 }), black = new THREE.MeshStandardMaterial({ color: '#1a1c1d', roughness: 0.6 }); face.receiveShadow = true; this.root.add(face); this.root.name = 'wagon clocks';
    const needle = (d: { x: number; r: number }) => { const l = d.r * 0.92, m = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-l * 0.2, -0.0019, 0, l, -0.0008, 0, l, 0.0008, 0, -l * 0.2, -0.0019, 0, l, 0.0008, 0, -l * 0.2, 0.0019, 0], 3)), red); m.geometry.computeVertexNormals(); m.position.set(d.x, 0, 0.003); m.rotation.z = turnOf(0); const hub = new THREE.Mesh(new THREE.CircleGeometry(0.0062, 20), black); hub.position.set(d.x, 0, 0.004); this.root.add(m, hub); return m; };
    this.needles = { revs: needle(DIALS.revs), speed: needle(DIALS.speed) };
  }
  /** The needles go to what the car does, a little behind it as needles are. */
  update(dt: number, r: ClockReading) { const k = 1 - Math.exp(-dt * 12), want = { revs: r.rpm / 1000 / DIALS.revs.end, speed: Math.abs(r.speed) * MPH / DIALS.speed.end }; for (const q of ['revs', 'speed'] as const) { this.at[q] += (want[q] - this.at[q]) * k; this.needles[q].rotation.z = turnOf(this.at[q]); } }
  /** What can be read off the dials now. */ get shown() { return { rpm: this.at.revs * DIALS.revs.end * 1000, mph: this.at.speed * DIALS.speed.end }; }
}
