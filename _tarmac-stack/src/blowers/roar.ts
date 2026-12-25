/**
 * What a snow blower sounds like, computed: a big diesel (a rough low note that follows the revs), the roar of the fan and the hiss of snow in
 * the chute. One of these does for the whole convoy, as far off they run together. Nothing is made before it can be heard.
 */
interface Bus { c: AudioContext; out: GainNode }
export class Roar {
  private c: AudioContext | null = null; private all!: GainNode; private dull!: BiquadFilterNode; private motor!: GainNode; private notes: OscillatorNode[] = []; private fan!: GainNode; private fanTone!: BiquadFilterNode; private hiss!: GainNode; private beds: AudioScheduledSourceNode[] = [];
  /** `gain` is how loud it is here, 0 to 1; `clear` how much of the high part gets through, 0 far away to 1 close by; `rpm` and `flow` 0 to 1. */
  update(bus: Bus | null, gain: number, clear: number, rpm: number, flow: number) {
    if (!bus || bus.c.state !== 'running' || (gain < 0.004 && !this.c)) return; if (this.c !== bus.c) this.build(bus); const t = bus.c.currentTime, set = (p: AudioParam, v: number, k = 0.12) => p.setTargetAtTime(v, t, k);
    set(this.all.gain, gain, 0.2); set(this.dull.frequency, 260 + 6500 * clear * clear, 0.2); const f = 34 + 44 * rpm; this.notes.forEach((o, i) => set(o.frequency, f * [1, 1.5, 2.02][i], 0.08));
    set(this.motor.gain, 0.10 + 0.13 * rpm + 0.05 * flow); set(this.fan.gain, 0.34 * rpm ** 2 * (0.6 + 0.4 * flow)); set(this.fanTone.frequency, 190 + 420 * rpm - 90 * flow, 0.1); set(this.hiss.gain, 0.11 * flow * rpm, 0.1);
  }
  private build({ c, out }: Bus) {
    this.stop(); this.c = c; this.all = c.createGain(); this.all.gain.value = 0; this.dull = c.createBiquadFilter(); this.dull.type = 'lowpass'; this.all.connect(this.dull).connect(out); const n = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const noise = (type: BiquadFilterType, f: number, q: number) => { const s = c.createBufferSource(), k = c.createBiquadFilter(), g = c.createGain(); s.buffer = n; s.loop = true; k.type = type; k.frequency.value = f; k.Q.value = q; g.gain.value = 0; s.connect(k).connect(g).connect(this.all); s.start(0, Math.random()); this.beds.push(s); return [g, k] as const; };
    [this.fan, this.fanTone] = noise('bandpass', 400, 0.8); [this.hiss] = noise('highpass', 2400, 0.5); this.motor = c.createGain(); this.motor.gain.value = 0; const soft = c.createBiquadFilter(); soft.type = 'lowpass'; soft.frequency.value = 420; this.motor.connect(soft).connect(this.all);
    this.notes = [0.6, 0.3, 0.25].map(v => { const o = c.createOscillator(), g = c.createGain(); o.type = 'sawtooth'; o.frequency.value = 50; g.gain.value = v; o.connect(g).connect(this.motor); o.start(); this.beds.push(o); return o; });
  }
  stop() { const c = this.c; if (!c) return; const { all, dull, beds } = this; all.gain.setTargetAtTime(0, c.currentTime, 0.15); setTimeout(() => { for (const b of beds) b.stop(); all.disconnect(); dull.disconnect(); }, 900); this.c = null; this.beds = []; this.notes = []; }
}
/** How loud something is `d` metres away, and how much of its high part is left. */
export const heard = (d: number) => ({ gain: Math.min(1, 14 / Math.max(14, d)) ** 1.15, clear: Math.exp(-d / 130) });
