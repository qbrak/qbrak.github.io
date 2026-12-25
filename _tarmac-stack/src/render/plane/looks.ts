import type { Details } from './details.ts';
import type { Cabin } from './inside.ts';
import type { Fan, NacelleStation, Prop } from './engines.ts';
import type { MainLeg, NoseLeg } from './gear.ts';
import type { Door, Louvres, Pane, Row } from './skin.ts';

/** A stripe along the side. y and h are [front, back] heights and widths in metres; `ease` above 1 keeps it level and lifts it late. */
export interface Stripe { color: string; from: number; to: number; y: [number, number]; h: [number, number]; ease?: number }
/** An egg-shaped fairing: centre as distance aft of the nose, height and distance out, then length, height and width. */
export interface Fairing { at: [d: number, y: number, z: number]; size: [l: number, h: number, w: number]; color?: string; both?: boolean; /** Pitch in degrees, nose up. */ tilt?: number; /** 2 is an ellipse across, more is boxier, as for wing-to-body fairings. */ square?: number; /** Facets round it. */ seg?: number }
/**
 * How one type is painted and fitted out. Distances d are metres aft of the nose, heights are above the ground. Anything
 * left out gets a plain default. The body's own shape is in engine/specs.ts, because it is also what collides.
 */
export interface Look {
  /** Where the shapes come from, and what is estimated. */ source?: string;
  base: string; belly: string; stripe: string; tail: string;
  /** Height of the paint line under the body and where it starts, sweeping up from the keel. */ bellyLine?: { y: number; from: number; full: number; to?: number };
  /** Exhaust soot on the body: metres aft where it starts, its length, height above the ground, width, how far it climbs, and the side if only one (1 is right). */ soot?: { d: number; len: number; y: number; h: number; rise?: number; side?: 1 | -1 }[];
  stripes?: Stripe[]; /** Matt panel ahead of the windshield: from, to, width. */ glare?: { from: number; to: number; w: number; color?: string };
  /** Nose cone in another colour, up to this distance. */ radome?: { to: number; color: string };
  /** Windshield and side windows, front to back. */ panes: Pane[]; rim?: string; cabin?: Row[]; louvres?: Louvres; frame?: string; doors?: Door[];
  nose?: NoseLeg; main?: MainLeg; prop?: Prop; nacelle?: NacelleStation[]; nacelleColor?: string; /** Second colour on top of the nacelle, down to this height at the front and back, about the engine's centre, with a line below it. */ nacelleTop?: { color: string; y: [number, number]; line?: string }; fan?: Fan;
  /** Leading edges: rubber boots or bare metal. */ edges?: { wing?: 'boot' | 'metal'; tail?: 'boot' | 'metal'; from?: number; depth?: number }; wingColor?: string; /** Winglets. */ tipColor?: string; stabColor?: string;
  /** Fillet ahead of the fin: where it starts on the roof, and how far up the fin it ends (0 to 1). */ dorsal?: { from: number; up: number; /** 1 rises straight, more stays low and lifts late (default 1.8). */ ease?: number; color?: string; /** Its top edge as [distance aft of the nose, height] points, front to back, for a long low strake. Replaces the plain curve and blends into the sides of the fin. */ line?: [d: number, y: number][] };

  /** Cuts between flaps and ailerons, as shares of the half span. */ flaps?: { u?: number; from?: number; cuts: number[] };
  fairings?: Fairing[];
  /** Straight struts between two points, both [distance aft, height, distance out]: length along the aircraft and thickness of the bar. */ struts?: { a: [number, number, number]; b: [number, number, number]; w: number; t: number; color?: string; both?: boolean }[];
  /** Flat fins such as strakes under the tail: corners going round as [distance aft, height, distance out]. */ plates?: { at: [d: number, y: number, z: number][]; t?: number; color?: string; both?: boolean }[];
  /** What is seen through the windows. */ inside?: Cabin;
  /** Other paint jobs for the same type, each as colours to swap. The first plane of a kind may wear any of them. */ schemes?: Record<string, string>[];
  /** Aerials, lights, probes and other small things. */ details?: Details;
  /** Seams painted round the body, as distances aft of the nose. Left out, they are spread evenly. */ seams?: number[];
}
