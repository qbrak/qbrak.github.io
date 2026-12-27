/** A phone that is locked, or an app that is switched away from, does not always say that the finger left the glass. The lever would stay pushed, and the tug would drive off by itself later. So every finger is lifted when the page goes. */
interface Down { target: EventTarget; type: string }
type Page = Pick<EventTarget, 'addEventListener'>;

export class Fingers {
  private down = new Map<number, Down>();
  constructor(win: Page, private cancel: (id: number, d: Down) => void = (pointerId, { target, type }) => { target.dispatchEvent(new PointerEvent('pointercancel', { pointerId, pointerType: type, bubbles: true })); }) {
    win.addEventListener('pointerdown', e => { const p = e as PointerEvent; if (p.target) this.down.set(p.pointerId, { target: p.target, type: p.pointerType }); }, { capture: true });
    for (const t of ['pointerup', 'pointercancel']) win.addEventListener(t, e => { this.down.delete((e as PointerEvent).pointerId); }, { capture: true });
  }
  /** Each control hears that its own finger has gone, the same way as from the system. */
  lift() { const all = [...this.down]; this.down.clear(); for (const [id, d] of all) this.cancel(id, d); }
}
