// The Skyhawk and the Archer are added to AIRCRAFT there, so that their looks never come without their shape.
import '../../../tiedown/planes.ts';
import type { Look } from '../looks.ts';
import { c172 } from './c172.ts';
import { p28a } from './p28a.ts';
import { ttx } from './ttx.ts';
import { v35 } from './v35.ts';
import { g58 } from './g58.ts';
import { pc12 } from './pc12.ts';
import { c208 } from './c208.ts';
import { at8t } from './at8t.ts';
import { p180 } from './p180.ts';
import { c90 } from './c90.ts';
import { b350 } from './b350.ts';
import { c560 } from './c560.ts';
import { c750 } from './c750.ts';
import { f900 } from './f900.ts';
import { glex } from './glex.ts';
import { q400 } from './q400.ts';
import { atr72 } from './atr72.ts';
import { b738 } from './b738.ts';
import { a20n } from './a20n.ts';
import { b77w } from './b77w.ts';

/** One file per aircraft type. */
export const LOOKS: Record<string, Look> = { c172, p28a, ttx, v35, g58, pc12, c208, at8t, p180, c90, b350, c560, c750, f900, glex, q400, atr72, b738, a20n, b77w };
