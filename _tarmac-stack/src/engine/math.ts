/** Small allocation-friendly vector helpers. World axes: +X, +Y up, +Z. Yaw is a rotation about +Y. */
export interface V3 { x: number; y: number; z: number }
export interface Quat { x: number; y: number; z: number; w: number }
export const v3 = (x = 0, y = 0, z = 0): V3 => ({ x, y, z });
export const add = (a: V3, b: V3) => v3(a.x + b.x, a.y + b.y, a.z + b.z);
export const sub = (a: V3, b: V3) => v3(a.x - b.x, a.y - b.y, a.z - b.z);
export const scale = (a: V3, s: number) => v3(a.x * s, a.y * s, a.z * s);
export const dot = (a: V3, b: V3) => a.x * b.x + a.y * b.y + a.z * b.z;
export const cross = (a: V3, b: V3) =>
  v3(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
export const len = (a: V3) => Math.hypot(a.x, a.y, a.z);
export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
export const rad = (d: number) => (d * Math.PI) / 180;
export const deg = (r: number) => (r * 180) / Math.PI;
export const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** Horizontal unit vector for a heading. Yaw 0 faces +X, positive yaw turns left seen from above. */
export const heading = (yaw: number) => v3(Math.cos(yaw), 0, -Math.sin(yaw));
export const yawOf = (d: V3) => Math.atan2(-d.z, d.x);
export const quatFromYaw = (yaw: number): Quat => ({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) });
export function rotate(q: Quat, v: V3): V3 {
  const tx = 2 * (q.y * v.z - q.z * v.y), ty = 2 * (q.z * v.x - q.x * v.z), tz = 2 * (q.x * v.y - q.y * v.x);
  return v3(
    v.x + q.w * tx + q.y * tz - q.z * ty,
    v.y + q.w * ty + q.z * tx - q.x * tz,
    v.z + q.w * tz + q.x * ty - q.y * tx,
  );
}
export const unrotate = (q: Quat, v: V3) => rotate({ x: -q.x, y: -q.y, z: -q.z, w: q.w }, v);
