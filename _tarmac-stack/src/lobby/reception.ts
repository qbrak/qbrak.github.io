import * as THREE from 'three';
import type { Sound } from '../game/sound.ts';
import { AIR } from '../render/air.ts';
import { loadPerson, type RoomLight } from '../render/people/asset.ts';
import { Person } from '../render/people/person.ts';
import type { P } from '../walk/place.ts';
import { HER, LINE, N, OFFICE } from './room.ts';

/** What she says, as text and in voice-data.ts under the same key. A new line needs both: see tools/people/embed.mjs. */
export const LINES = {
  morning: 'Good morning! Welcome to Jacob\'s.', coffee: 'Morning! There\'s coffee, if you need some.', day: 'Hi there! Welcome to Jacob\'s.', help: 'Hello! Let me know if you need anything.', evening: 'Good evening! Come on in.', late: 'Hello! Long day, huh?', night: 'Oh, hello! You\'re up late.', again: 'Hi again!',
  what: 'Hi! What can I do for you?', line: 'The line room is down the corridor, past the stairs.', fly: 'Have a good one. Stay safe out there!',
} as const;
export type Said = keyof typeof LINES;
/** Two hellos for most times of day, taken in turn. */
export function hello(hour: number, visit: number): Said { const l: Said[] = hour < 4 || hour >= 21 ? ['night'] : hour < 11 ? ['morning', 'coffee'] : hour < 17 ? ['day', 'help'] : ['evening', 'late']; return l[visit % l.length]; }
/** Back within this many seconds and she only says "Hi again!" */ const AGAIN = 150;

/** The woman at the front desk. She does her paperwork, looks up when you come into the lobby and says hello, once for each time you come in. */
export class Reception {
  private p: Person | null = null; private want: object | null = null; private greeted = false; private visits = 0; private here = 0; private busy = 0; private left = -1e9; private asked = 0; private clips = new Map<Said, { b: AudioBuffer; loud: Float32Array }>(); private fetching = false;
  private playing: { t0: number; loud: Float32Array; gain: GainNode; pan: StereoPannerNode; s: AudioBufferSourceNode } | null = null;
  constructor(private sound: Pick<Sound, 'bus' | 'live'>, private tell: (text: string, seconds: number) => void) {}
  get there() { return !!this.p; }
  /** Seats her. `put` stands her in the rooms, which are built anew for every walk. */
  sit(put: (o: THREE.Object3D) => void, light: Pick<RoomLight, 'lamp' | 'sky'>) {
    const mine = this.want = {}; void loadPerson('reception').then(() => {
      if (this.want !== mine) return; const p = this.p = new Person('reception', 2); p.into({ ...light, window: new THREE.Vector3(0.1, 0.25, 1).normalize() }); p.root.position.y = 0.04; p.rest = 'paperwork'; p.feeling = 'plain'; p.seat = HER.h - 0.04; p.voice = () => this.mouth(); p.stand(HER.x, HER.z, HER.yaw); for (let i = 0; i < 40; i++) p.update(0.05); put(p.root);
    }).catch(e => console.warn(e)); /* Her day off: the lobby works without her. */
  }
  gone() { if (this.greeted) this.left = performance.now(); this.hush(); this.p?.dispose(); this.p = this.want = null; this.greeted = false; this.here = 0; }
  /** Every frame that the rooms can be seen. `eye` and `at` are in the airport's frame. */
  tick(dt: number, eye: THREE.Vector3, at: P, yaw: number, inside: boolean, ready: boolean) {
    const p = this.p; if (!p) return; const d = Math.hypot(at.x - HER.x, at.z - HER.z), lobby = inside && at.z < N - 0.15 && at.x > OFFICE.x0 && at.x > LINE.x1; if (inside) this.fetch();
    if (!inside) { if (this.greeted) { this.greeted = false; this.left = performance.now(); } this.here = 0; }
    this.here = lobby && d < 8 && ready ? this.here + dt : 0; const aim = ((HER.x - at.x) * Math.cos(yaw) - (HER.z - at.z) * Math.sin(yaw)) / Math.max(d, 0.1); /* Once they can see her, or after a moment. */ if (!this.greeted && this.here > (aim > 0.55 ? 0.35 : 2.2)) { this.greeted = true; this.say(performance.now() - this.left < AGAIN * 1000 ? 'again' : hello(AIR.hour, this.visits++), d > 2.4); }
    // Up from the papers while they talk, or while somebody stands at the desk and looks at her.
    this.busy -= dt; if (lobby && d < 2.6 && aim > 0.75) this.busy = Math.max(this.busy, 1.2); const up = inside && this.busy > 0; if (up) (p.look ??= new THREE.Vector3()).copy(eye); else p.look = null; p.rest = up ? 'sitdesk' : 'paperwork'; if (this.busy < 2 && p.talk <= 0) p.feeling = up ? 'smile' : 'plain';
    if (this.playing) this.place(eye, yaw); p.update(dt, Math.hypot(eye.x - HER.x, eye.z - HER.z));
  }
  /** Somebody at the desk says hello to her. */ talk() { this.greeted = true; this.say((['what', 'line', 'fly'] as const)[this.asked++ % 3], false); }
  private say(k: Said, wave: boolean) { const p = this.p; if (!p) return; const text = LINES[k], s = 1 + text.length * 0.055; p.feeling = 'smile'; p.talk = s - 0.6; this.busy = s + 3.5; if (wave) p.do('sitwave'); this.tell(`Front desk: "${text}"`, s + 1.6); this.speak(k); }

  /** The voice is unpacked when somebody comes in, and only once. */
  private fetch() {
    const bus = this.sound.bus; if (this.fetching || !bus) return; this.fetching = true;
    void import('./voice-data.ts').then(({ VOICE }) => Promise.all(Object.entries(VOICE).map(async ([k, v]) => { const s = atob(v), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); const b = await new Promise<AudioBuffer>((ok, no) => void bus.c.decodeAudioData(a.buffer, ok, no)?.catch(no)), d = b.getChannelData(0), n = Math.round(b.sampleRate / 50), loud = new Float32Array(Math.ceil(d.length / n)); for (let i = 0; i < d.length; i++) loud[i / n | 0] += d[i] * d[i] / n; const top = Math.sqrt(loud.reduce((m, q) => Math.max(m, q), 1e-9)); loud.forEach((q, i) => { loud[i] = Math.sqrt(q) / top; }); this.clips.set(k as Said, { b, loud }); }))).catch(e => { console.warn(e); this.fetching = false; });
  }
  private speak(k: Said) {
    this.hush(); const clip = this.clips.get(k), bus = this.sound.bus; if (!clip || !bus || !this.sound.live) return; const { c, out } = bus, s = c.createBufferSource(), gain = c.createGain(), pan = c.createStereoPanner(); gain.gain.value = 0; s.buffer = clip.b; s.connect(gain).connect(pan).connect(out); s.start(); const mine = this.playing = { t0: c.currentTime, loud: clip.loud, gain, pan, s }; if (this.p) this.p.talk = clip.b.duration; s.onended = () => { if (this.playing === mine) this.playing = null; pan.disconnect(); };
  }
  /** Softer from across the lobby, and from the side she is on. */
  private place(eye: THREE.Vector3, yaw: number) { const q = this.playing!, x = HER.x - eye.x, z = HER.z - eye.z, d = Math.hypot(x, z), t = q.s.context.currentTime; q.gain.gain.setTargetAtTime(1.5 / (1 + d * 0.28), t, 0.02); q.pan.pan.setTargetAtTime(d < 0.3 ? 0 : (x * Math.sin(yaw) + z * Math.cos(yaw)) / d * 0.6, t, 0.05); }
  /** How far her mouth is open, 0 to 1, or null when there is no sound to go by. */ private mouth() { const q = this.playing; if (!q) return null; const i = (q.s.context.currentTime - q.t0) * 50; return q.loud[Math.min(q.loud.length - 1, Math.max(0, i | 0))] ?? 0; }
  private hush() { const q = this.playing; this.playing = null; try { q?.s.stop(); } catch { /* not started */ } }
}
