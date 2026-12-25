import { DOORS, type DoorId } from '../lobby/doors.ts';
import type { Lobby } from '../lobby/lobby.ts';
import { HEAD, block } from './place.ts';
import { RIDES, rim } from './rides.ts';
import { Mount } from './mount.ts';
import { Walk, type Host } from './walk.ts';

/** The walk with the doors of the main building in it. The rooms behind them are fetched at the first door. */
export function together(host: Host) {
  const walk = new Walk(host), mount = new Mount(host); walk.step = () => mount.spot(true); walk.aboard = from => mount.on(from); let rooms: Lobby | null = null;
  const lobby = async () => { if (!rooms) { const { Lobby } = await import('../lobby/lobby.ts'); rooms = new Lobby({ walk, regular: host.regular, sound: host.sound, jobs: () => host.jobs, models: () => host.models, rooms: host.scene.rooms, eye: () => host.scene.camera.position.clone().sub(walk.ground.position), play: id => { walk.stop(); host.play(id); }, train: lesson => void host.train(walk, lesson), camera: () => host.scene.camera }); walk.each.push(rooms.tick); } return rooms; };
  /** Straight to the training computer, wherever the walker is. */ walk.study = () => walk.cut(async () => (await lobby()).study());
  for (const id of Object.keys(DOORS) as DoorId[]) { const d = DOORS[id]; walk.doors.push({ near: p => (!walk.room && Math.hypot(p.x - d.out.x, p.z - d.out.z) < ('near' in d ? d.near : 1.9) ? d.text : null), enter: () => { void (async () => { const run = walk.run; try { const l = await lobby(); if (walk.run === run && !walk.room) l.enter(id); /* Or they went back to the tug while it was loading. */ } catch (e) { console.warn(e); if (walk.run === run) walk.tell('The door is stuck. Check the connection and try again, or go back to the tug and reload the page.'); } })(); } }); }
  // Fetch and build the rooms when somebody comes near the building, so that they can be seen through the windows and a door opens onto them at once.
  let asked = false, on: unknown = null; walk.each.push(() => { if (walk.room) return; /* Every walk builds them anew. */ if (on !== walk.ground) { on = walk.ground; asked = false; } const p = walk.at, near = p.x > -50 && p.x < 28 && p.z > -42 && p.z < 6; if (!near) { asked = false; return; } if (asked) return; asked = true; void lobby().then(async l => { await l.prepare(); if (!walk.active) return; const o = l.ready(); try { await host.scene.ready(o, l.mirror); } finally { l.done(o); } }).catch(e => console.warn(e)); });
  // The hangar door: solid where it hangs or stands, and worked by the push buttons at its jambs.
  let was = -1, of: unknown = null, told = false; const o = () => host.scene.airport.position, there = (p: { x: number; z: number }) => ({ x: p.x + o().x, z: p.z + o().z });
  walk.each.push(() => { const d = host.world.door; if (!d) return; d.walker = walk.room ? null : there(walk.at); if (d.blocked === 'walker' && !told) walk.tell('The door waits. Step out of its way.'); told = d.blocked === 'walker' || told && d.run !== 0; d.others = walk.garage.parked.map(b => ({ id: RIDES.get(b.ride!)!.kind.name, at: rim(b).map(there) })); if (of === walk.ground && was === d.open) return; of = walk.ground; was = d.open; walk.moved(d.patches().filter(p => p.lo < HEAD).map(p => block(p.pts.map(q => ({ x: q.x - o().x, z: q.z - o().z }))))); });
  walk.doors.push({ near: p => (walk.room || walk.garage.driving ? null : host.hangar.offer(there(p))), enter: () => host.hangar.use(t => walk.tell(t)) });
  return { walk, mount };
}
