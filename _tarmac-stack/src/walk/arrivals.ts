/** A plane on its way in. Places are metres in the airport's frame: x west, z north. */
export interface Arrival { id: string; type: string; /** Seconds until it lands. */ eta: number; x: number; z: number; /** 0 is west, a quarter turn is south. */ heading: number }
/** Who knows what is coming in. Until live traffic puts its list here, the radar in the line room shows `invented`. */
export const flights: { list: (() => readonly Arrival[]) | null } = { list: null };

const TYPES = [['C172', 55], ['CRJ2', 105], ['PC12', 85], ['B738', 110], ['DH8D', 95], ['C208', 62], ['SR22', 70], ['A320', 110]] as const, LAST = 1000, MANY = 6;
/** Where a plane is `eta` seconds before it lands, coming from `from`: straight on, then round onto the long runway from the east. */
function at(eta: number, from: number, v: number) { const d = eta * v, k = Math.min(1, d / 26000), turn = Math.PI + 0.38, a = turn + Math.atan2(Math.sin(from - turn), Math.cos(from - turn)) * k * k * (3 - 2 * k); return { x: Math.cos(a) * d, z: -Math.sin(a) * d }; }
/** Made-up flights at time `t`, seconds: always the same ones for the same time, one landing every few minutes. */
export function invented(t: number): Arrival[] {
  return Array.from({ length: MANY }, (_, k) => { const s = t + k * LAST / MANY, n = Math.floor(s / LAST) * MANY + k, eta = LAST - s % LAST, [type, v] = TYPES[(n * 5 + 3) % TYPES.length], from = n * 2.39996 + 0.6, p = at(eta, from, v), q = at(Math.max(0, eta - 5), from, v); return { id: `made-up-${n}`, type, eta, ...p, heading: Math.atan2(-(q.z - p.z), q.x - p.x) }; });
}
