/** What the turnaround needs on the page: the bar with the clock, the list of jobs, the radio and the veil for a walk. It is only there while the turnaround is played, and wears the green and cream of the other signs. */
const UNDER = `<button id="shiftbar" aria-label="The list for this turnaround"><b id="shiftclock">5:30</b><span id="shiftnow"></span><span id="shiftby"></span></button>`;
const OVER = `<div id="veil"></div><div id="shiftsheet" hidden><div class="card"><header><h1>This turnaround</h1><button id="shiftclose">Back</button></header><div id="shiftlist"></div></div></div>`;
const HEAD = `<button id="shiftgo" hidden></button>`, SAID = `<div id="shiftradio" role="status"><b></b><span></span></div>`;
/** Buttons that are the thing to do now: cream, as everywhere. */ const NOW = ':is(.fuel-part .next,.load-part .next,.lav-part .hot,.power-part button,#work>button,.sheetlet .hold,.sheetlet .go)';
const CSS = `
/* The parts were made for a page with other names for its colours. */
#work, .ramp-job .sheetlet { --tar: #1f5e4a; --dim: #c9d3c6; --sign: #ece8d8; --stop: #b8321f; color: var(--cream); font-family: var(--text); }
.ramp-job .sheetlet { --ink: #ece8d8; border-radius: 8px; box-shadow: 0 0 0 1.5px #1b2320, inset 0 0 0 4px var(--green), inset 0 0 0 5.5px var(--cream); padding: 18px 16px; }
.ramp-job :is(#work, .sheetlet) button { --face: var(--green); --line: var(--cream); background: var(--face); color: var(--line); border-radius: 6px; font-weight: 700; padding: 3px 12px 0; box-shadow: 0 0 0 1.5px #1b2320, inset 0 0 0 2px var(--face), inset 0 0 0 3.5px var(--line); }
.ramp-job .sheetlet button { box-shadow: inset 0 0 0 1.5px var(--line); } .ramp-job .sheetlet .pair button.on { --face: #2f7d4c; }
.ramp-job.ramp-job ${NOW} { --face: var(--cream); --line: var(--green); color: #1b2320; }
.ramp-job.ramp-job .sheetlet .hold.held { --face: #fbf9f0; } .ramp-job #work button:is(:disabled, [aria-disabled=true], .off) { opacity: .6; }
.ramp-job .track { background: var(--deep); } .ramp-job .lav-part { --lb: #1f5e4a; --lt: #1f5e4a; --ly: #ece8d8; --lr: #ece8d8; color: var(--cream); }

/* Its levers share a class with the two sticks of the tug, but they are handles in a slot with their words inside. */
.ramp-job .lav-part .pad { box-shadow: 0 0 0 1.5px #1b2320, inset 0 0 0 2px var(--green), inset 0 0 0 3.5px var(--cream); } .ramp-job .lav-part .pad::before { content: none; } .ramp-job .lav-part .pad i { background: none; } .ramp-job .lav-part .pad i::before { background: var(--cream); box-shadow: 0 0 0 1.5px #1b2320, inset 0 0 0 4px var(--cream), inset 0 0 0 6px var(--green); } .ramp-job .lav-part .pad small { position: static; background: none; color: var(--cream); padding: 0; opacity: 1; font-size: 14px; line-height: 1.15; }
.ramp-job .lav-info { color: var(--cream); } .ramp-job .lav-info.boxed { background: #1b2320ee; border-radius: 6px; } .ramp-job .lav-info small { color: inherit; font-size: 14px; } .ramp-job .lav-info .chips span { font-size: 14px; }

/* Along the top: the menu, then the bar, and under both of them the words. */
.ramp-job #shiftbar { position: fixed; left: calc(var(--sl) + var(--edge) + 58px); right: calc(var(--sr) + var(--edge)); max-width: 420px; top: calc(var(--st) + 6px); min-height: 50px; display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 10px; text-align: left; padding: 6px 12px 3px; line-height: 1.15; }
#shiftclock { font-size: 21px; } #shiftnow { font-size: 15px; font-weight: 600; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; } #shiftby { font-size: 14px; font-weight: 600; opacity: .85; white-space: nowrap; }
#shiftbar.late #shiftby { background: var(--red); color: #fff; opacity: 1; border-radius: 4px; padding: 4px 6px 2px; }
.ramp-job #mid { top: calc(var(--st) + 64px); } .ramp-job #mid#mid > * { margin-top: 0; }
.ramp-job #shiftgo { --face: var(--cream); --line: var(--green); color: var(--ink); pointer-events: auto; justify-self: end; min-height: 48px; }
#shiftradio { --face: var(--green); --line: var(--cream); display: none; background: var(--face); color: var(--line); border-radius: 6px; box-shadow: 0 0 0 1.5px var(--ink), inset 0 0 0 2px var(--face), inset 0 0 0 3.5px var(--line); padding: 10px 14px 8px; font-size: 15px; line-height: 1.28; max-width: 100%; } #shiftradio.on { display: block; } #shiftradio b { display: block; font-size: 14px; color: var(--amber); } #shiftradio.bad { --face: var(--red); } #shiftradio.bad b { color: inherit; }
.ramp-job :is(#skygo, #planit, #getup, #corner), .ramp-job[data-seat]:not([data-seat=tug]) .tugs { display: none !important; }

/* On its result the remarks are sentences: the words on the left keep to one line, and those on the right get the rest. */
.turn #result #rows { grid-template-columns: max-content minmax(0, 1fr); } .turn #result #rows b { text-wrap: balance; margin-right: 0; } .turn #result #verdict { white-space: normal; text-wrap: balance; }

/* The list, and the veil over a walk. */
#shiftsheet { position: fixed; inset: 0; background: #164536cc; display: grid; place-items: start center; padding: calc(var(--st) + 12px) 12px 12px; overflow: auto; touch-action: pan-y; /* Over the panels of the jobs. */ z-index: 3; } #shiftsheet .card { max-width: 480px; }
#shiftsheet header { display: flex; justify-content: space-between; align-items: center; gap: 10px; } #shiftsheet h1 { font-size: 27px; padding: 0; } #shiftlist { display: grid; }
#shiftlist .line { display: flex; gap: 8px; align-items: center; border-bottom: 1px solid #1f5e4a40; } #shiftlist .line > button:first-child { flex: 1; display: grid; gap: 1px; text-align: left; border: 0; border-radius: 0; color: var(--ink); padding: 8px 2px 6px; font-size: 17px; opacity: 1; } #shiftlist .line > button:first-child:disabled { color: var(--soft); }
#shiftlist span { font-size: 15px; font-weight: 400; color: var(--soft); } #shiftlist .late span { color: var(--red); font-weight: 600; } #shiftlist .done b::before { content: ""; display: inline-block; width: 11px; height: 11px; margin: 0 9px 1px 3px; transform: rotate(45deg); background: var(--green); } #shiftlist .skip { flex: none; font-size: 15px; min-height: 44px; }
#veil { position: fixed; inset: 0; display: grid; place-items: center; padding: 24px; text-align: center; background: var(--green); color: var(--cream); font: 25px/1.25 var(--name); opacity: 0; transition: opacity .35s; pointer-events: none; z-index: 4; } #veil.on { opacity: 1; }

/* The buttons of the job in hand stand where the tug has its own two. */
#work { position: fixed; inset: 0; pointer-events: none; } #work > button, .ramp-job :is(.fuel-part, .load-part, .power-part.wheel) { position: absolute; left: calc(var(--sl) + var(--edge)); right: calc(var(--sr) + var(--edge) + 88px); bottom: calc(var(--base) + 82px); max-width: 420px; }
/* Room for the word at the top of the lever. */ body.ramp-job:not(.afoot) :is(#work > button, .fuel-part, .load-part, .power-part.wheel, .lav-part .wheel) { right: calc(var(--sr) + var(--edge) + 124px); }
#work button { pointer-events: auto; touch-action: none; min-height: 48px; } #work > button { white-space: normal; line-height: 1.15; }
.fuel-part { display: flex; flex-wrap: wrap; gap: 8px; pointer-events: none; } .fuel-part p, .turn .power-part p { display: none; } .fuel-part button { flex: 1 1 40%; text-wrap: balance; } .ramp-job .load-part { pointer-events: none; }
.ramp-job .lav-part { --lav-low: max(16px, calc(var(--sb) + 6px)); --lav-go: calc(var(--base) + 82px); }
.ramp-job .lav-part :is(.low, .wheel) { left: calc(var(--sl) + var(--edge)); } .ramp-job .lav-part .low { right: calc(var(--sr) + var(--edge) + 100px); } .ramp-job .lav-part .lever { right: calc(var(--sr) + var(--edge)); }
:is(.afoot, .ramp-job[data-seat=chocks]) #gear, .afoot :is(#steer, #drive, #brake) { display: none !important; } .ramp-job.afoot :is(.fuel-part, .load-part) { right: calc(var(--sr) + var(--edge)); bottom: max(16px, calc(var(--sb) + 6px)); }
.ramp-job .load-part .facts span { background: #1b2320; font-size: 14px; border-radius: 4px; padding: 5px 8px 2px; } .ramp-job .load-part .facts .no { background: var(--red); } .ramp-job .load-part .tag { background: var(--cream); color: #1b2320; border-top-color: var(--red); }
/* Which way to turn the wheel, on the steering line itself. */
#steer::after { position: absolute; top: 50%; translate: 0 -50%; background: var(--amber); color: #1b2320; font: 700 15px/1 var(--text); border-radius: 4px; box-shadow: 0 0 0 1.5px #1b2320; padding: 7px 9px 4px; } #steer[data-turn="1"]::after { content: "\\2190  Left"; left: 0; } #steer[data-turn="-1"]::after { content: "Right  \\2192"; right: 0; }

/* In a truck there is no towbar to read and one camera. */
.ramp-job[data-seat]:not([data-seat=tug]) :is(#acts, #eyes, #extra, #tow, #box, #gap) { display: none !important; }
.ramp-job[data-seat=wands] :is(#left, #right) { display: none !important; }
/* With the wands: who is coming and what you show, and the two wing walkers beside it. */
/* Under the button to the next job, which comes up once the engines are off. */ @media (orientation: portrait), (min-height: 561px) { .ramp-job .msh.shut .tell { top: calc(var(--st) + 194px) !important; } }
.ramp-job .msh { font-family: var(--text); } .ramp-job .msh div { border-radius: 6px; } .ramp-job .msh .who { top: calc(var(--st) + 64px); left: calc(var(--sl) + var(--edge)); } .ramp-job .msh .who span { color: var(--amber); } .ramp-job .msh .tell { top: calc(var(--st) + 138px); background: var(--cream); color: #1b2320; box-shadow: inset 0 0 0 2px var(--cream), inset 0 0 0 3.5px var(--green); font-size: 15px; padding: 10px 14px 8px; } .ramp-job .msh .show { bottom: max(20px, calc(var(--sb) + 8px)); }
.ramp-job[data-seat=wands] #mid { top: calc(var(--st) + 222px); width: calc(100vw - 172px); }
/* The way to the next job stands at the right edge here too, not over the airplane. */ .ramp-job[data-seat=wands] #shiftgo { position: absolute; top: -84px; right: -74px; }
.wing-tag { position: absolute; top: calc(var(--st) + 222px); width: 66px; height: 88px; border: 3px solid var(--c); border-radius: 6px; pointer-events: none; z-index: 1; } .wing-tag:first-child { right: calc(var(--sr) + 10px); } .wing-tag:not(:first-child) { left: calc(var(--sl) + 10px); } .wing-tag span { position: absolute; left: 0; right: 0; top: 100%; margin-top: 4px; text-align: center; font-size: 14px; font-weight: 700; color: #fff; text-shadow: 0 1px 3px #000; }

@media (orientation: landscape) and (max-height: 560px) {
  .ramp-job #shiftbar { right: auto; width: min(330px, 42vw); } .ramp-job #mid { top: calc(var(--st) + 6px); left: calc(var(--sl) + var(--edge) + 66px + min(330px, 42vw)); right: calc(var(--sr) + var(--edge)); transform: none; width: auto; justify-items: start; } .ramp-job #shiftgo { justify-self: start; }
  .ramp-job[data-seat=tug] #mid { justify-items: center; } .ramp-job #mid #toast { position: static; width: auto; }
  #work > button, .ramp-job :is(.fuel-part, .load-part, .power-part.wheel), .ramp-job.afoot :is(.fuel-part, .load-part) { right: auto; width: 310px; } .ramp-job .load-part { gap: 6px; } .ramp-job .load-part .facts { gap: 4px; font-size: 13px; } .ramp-job .load-part .tag { padding: 6px 12px; } .ramp-job .load-part .tag b { font-size: 36px; } #work button { min-height: 44px; }
  /* The panel of the lav: three in a row, or it does not fit under the bar. */
  .ramp-job .lav-part { --lav-low: max(8px, var(--sb)); } .ramp-job .lav-part :is(.low, .wheel) { right: auto; } .ramp-job .lav-part .low { bottom: var(--lav-low); } .ramp-job .lav-part .lever { bottom: var(--lav-low); } .ramp-job .lav-part .acts { grid-template-columns: repeat(3, 1fr); } .ramp-job .lav-part .acts button { font-size: 14px; padding: 3px 5px 0; } .ramp-job .lav-part .twist { height: 48px; } .ramp-job .lav-info.boxed { padding: 4px 10px; }
  .ramp-job .msh .who { top: calc(var(--st) + 64px); } .ramp-job .msh .tell { top: calc(var(--st) + 8px); left: calc(var(--sl) + var(--edge) + 72px + min(330px, 42vw)); right: auto; margin: 0; transform: none; max-width: calc(100vw - var(--sl) - var(--sr) - 2 * var(--edge) - 236px - min(330px, 42vw)); } .ramp-job[data-seat=wands] #mid { top: calc(var(--st) + 88px); right: calc(var(--sr) + 164px); width: auto; } .ramp-job[data-seat=wands] #shiftgo { position: static; }
  .wing-tag, .wing-tag:not(:first-child) { top: calc(var(--st) + 8px); } .wing-tag:not(:first-child) { left: auto; right: calc(var(--sr) + 84px); }
}
@media (hover: hover) and (pointer: fine) and (min-width: 800px) { #work > button, .ramp-job :is(.fuel-part, .load-part, .power-part.wheel) { bottom: 20px; right: auto; width: 400px; }
  .ramp-job #shiftbar { left: calc(var(--sl) + var(--edge) + 70px); } .ramp-job .msh .who { top: calc(var(--st) + 74px); }
  /* The keys of the towing tug mean nothing with the wands, and in a truck only these do. */
  .ramp-job[data-seat]:not([data-seat=tug]) #keys { font-size: 0; } .ramp-job[data-seat]:not([data-seat=tug]) #keys::after { content: "W S drive, A D steer, 1 2 3 gears, Space brake"; font-size: 15px; } .ramp-job[data-seat]:not([data-seat=tug]) #keys.gone { opacity: 1; } .ramp-job:is([data-seat=wands], [data-seat=chocks], .afoot) #keys { display: none; }
}
`;
let style: HTMLStyleElement | null = null; const parts: Element[] = [];
const make = (html: string) => { const t = document.createElement('template'); t.innerHTML = html; const q = [...t.content.children]; parts.push(...q); return q; };
/** The bar and the buttons lie under the game's own controls, the list and the veil over them, and the words join the game's own at the top. */
export function openPage() {
  if (parts.length) return; style = document.createElement('style'); style.textContent = CSS; document.head.append(style); const $ = (id: string) => document.getElementById(id)!;
  $('hud').prepend(...make(UNDER)); $('hud').append(...make(OVER)); $('mid').prepend(...make(HEAD)); $('mid').append(...make(SAID));
}
export function closePage() { style?.remove(); style = null; for (const p of parts.splice(0)) p.remove(); }
