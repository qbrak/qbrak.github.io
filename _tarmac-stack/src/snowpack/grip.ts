/**
 * What a rubber tyre finds on the snow. Kept apart from the snow itself: another game may want other numbers,
 * tracks instead of tyres, or skis. Friction and drag are estimates.
 */
import type { Column } from './field.ts';

export type Ground = 'bare' | 'snow' | 'pack' | 'ice';
export interface Footing { /** Friction. */ mu: number; /** Rolling drag as a share of the load. */ rolling: number; /** What the wheel mostly stands on. */ ground: Ground }
/** Friction of each surface for rubber. */ export const MU = { bare: 0.8, snow: 0.36, pack: 0.31, ice: 0.13 };
/** Pack this heavy hides the pavement from a tyre, kg/m2: about what a blade leaves. */ export const COVERS = 1.1;

export function footing(c: Column, out: Footing = { mu: 0, rolling: 0, ground: 'bare' }): Footing {
  const hard = Math.min(1, c.pack / COVERS), soft = Math.min(1, c.depth / 0.03);
  let mu = MU.bare + (MU.pack - MU.bare) * hard; mu += (MU.ice - mu) * c.ice; mu += (MU.snow - mu) * soft * (1 - 0.45 * c.ice);
  out.mu = mu; out.rolling = 0.012 + 0.006 * hard + 0.42 * Math.min(c.depth, 0.6) * Math.min(1.5, c.density / 100);
  out.ground = c.depth > 0.025 ? 'snow' : c.ice > 0.45 ? 'ice' : c.pack > 0.5 ? 'pack' : 'bare'; return out;
}
