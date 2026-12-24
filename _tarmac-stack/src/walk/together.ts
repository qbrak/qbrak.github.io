import { DOORS, type DoorId } from '../lobby/doors.ts';
import type { Lobby } from '../lobby/lobby.ts';
import { Walk, type Host } from './walk.ts';

/** The walk with the doors of the main building in it. The rooms behind them are fetched at the first door. */
export function together(host: Host) {
  const walk = new Walk(host); let rooms: Lobby | null = null;
  const lobby = async () => { if (!rooms) { const { Lobby } = await import('../lobby/lobby.ts'); rooms = new Lobby({ walk, jobs: () => host.jobs, play: id => { walk.stop(); host.play(id); } }); walk.each.push(rooms.tick); } return rooms; };
  for (const id of Object.keys(DOORS) as DoorId[]) { const d = DOORS[id]; walk.doors.push({ near: p => (!walk.room && Math.hypot(p.x - d.out.x, p.z - d.out.z) < 1.9 ? d.text : null), enter: () => walk.cut(async () => { try { const l = await lobby(); if (walk.active) l.enter(id); /* Or they went back to the tug while it was loading. */ } catch (e) { console.warn(e); walk.tell('The door is stuck. Check the connection and try again.'); } }) }); }
  return walk;
}
