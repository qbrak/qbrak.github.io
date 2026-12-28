import type { Line } from './lines.ts';
import type { Feeling, PoseName } from '../../render/people/poses.ts';

/** Male Dartin sits in the line room. This is everything he says, and how long he puts up with you. His name is in cast.ts, and only there. */
const d = (text: string, mood: Feeling = 'stern', act?: PoseName): Line => ({ who: 'dartin', text, mood, ...(act && { act }) });
/** The rule for a list: `first` says how many are always said in this order before the rest get their turn. */
export const DARTIN = {
  /** When you talk to him. */
  talk: [d('F*** off.', 'stern', 'shoo'), d('I wanna go fishin.', 'bored', 'fish'), d('Would you like some bear meat?', 'smile', 'offer'), d('There is not enough guys here.', 'bored', 'palms'),
    d('It\'s good bear meat. Mostly bear.', 'smile', 'offer'), d('I\'m on break. I been on break since March.', 'bored'), d('Do you see a f***ing sign here that says Information?'), d('Close the f***ing door. You\'re letting the work in.'),
    d('I\'d help you, but I\'m sitting down, as any f***ing idiot can see.', 'bored'), d('Fish don\'t ask you sh**. That\'s what I like about fish.', 'smile', 'stroke'), d('Somebody oughta do something about that ramp. Not me. Somebody.', 'bored'), d('Is it Friday? No? Well, f***.', 'worry')],
  /** To himself, or to anybody who can't get away. */
  mutter: [d('There is not enough guys here.', 'bored', 'palms'), d('Not enough f***ing guys. Look at this place. One guy, sitting here, all by himself.', 'stern'), d('Where the f*** is everybody? There\'s work to do.', 'stern'), d('Trout are biting. I can feel it in my f***ing knee.', 'smile', 'fish'), d('If that phone rings, I\'m not f***ing here.', 'bored'),
    d('Coffee\'s sh** again. I only had five.', 'stern'), d('This f***ing chair squeaks. I told them in 2009.', 'stern'), d('It\'s too hot in here. Now it\'s too cold. Make up your f***ing mind.', 'wince'), d('My back hurts. My knee hurts. My f***ing hair hurts.', 'wince', 'heads'), d('They want me to wear a vest. I got a hat. That\'s enough f***ing safety.', 'stern', 'folded'),
    d('Who took my pen? I wasn\'t gonna use it, but who the f*** took it?', 'stern', 'palms'), d('Six o\'clock they want me here. Six! I been late every f***ing day since.', 'bored'), d('That clock\'s wrong. It said the same f***ing thing yesterday.', 'stern'), d('Training video. Lesson three. I\'m in f***ing lesson zero, and I like it there.', 'bored'),
    d('Nobody says thank you. I don\'t do anything, but f***, nobody says it.', 'worry', 'shrug'), d('They pay me by the hour, and the hours are too f***ing long.', 'bored')],
  /** You come through the door. */
  enter: [d('Oh, f***. It\'s you.', 'bored'), d('Wipe your f***ing feet. Somebody has to not clean that.', 'stern', 'point'), d('What now? I just sat down. In March.', 'stern'), d('If it\'s work, I didn\'t f***ing see you.', 'bored'), d('Door! F***! Were you born on a ramp?', 'stern', 'out'), d('You again. Don\'t they have a f***ing airplane for you?', 'stern'), d('Did you bring lunch? No? Then what the f*** are you for?', 'worry', 'palms'), d('Quiet! Some of us are on the f***ing clock here.', 'wince', 'shoo')],
  /** You walk past his chair. */
  pass: [d('Watch the f***ing feet. I need those for sitting.', 'stern', 'point'), d('You\'re walking too loud.', 'wince', 'heads'), d('Back and forth, back and forth. You\'re making me f***ing tired.', 'bored', 'facepalm'), d('You\'re letting a draft in just by f***ing walking.', 'stern', 'shoo'), d('That\'s my light you\'re standing in.', 'stern', 'shoo'), d('Don\'t touch my f***ing cooler.', 'stern', 'point'), d('Slow down. You\'re making the rest of us look bad.', 'bored', 'palms')],
  /** Over the radio, from his chair, while you tow. Nobody asked him. */
  window: [d('I can see you from here. I wish I f***ing couldn\'t.', 'bored'), d('Whoever\'s beeping out there, cut that sh** out. I\'m resting.', 'stern'), d('Somebody tell the f***ing jets I\'m on break.', 'stern'), d('Is anybody making coffee, or do I have to f***ing sit here?', 'worry'), d('There is not enough guys here. I counted. It was f***ing me.', 'bored'), d('That airplane\'s in my view. I was looking at a f***ing mountain.', 'stern'), d('You\'re out there in the fresh air, and I\'m stuck in this f***ing chair. Unfair.', 'worry')],
  /** You come in with the weed killer. */
  spray: [d('Get this f***ing sh** out of here! People eat here!', 'surprise', 'out'), d('I said out! I got a f***ing sandwich open!', 'stern', 'out'), d('That sh** kills weeds! What do you think it does to f***ing bologna?', 'surprise'), d('Are you deaf? Out! And take the f***ing bug juice with you!', 'stern', 'out'), d('Point that at my lunch again and I\'ll f***ing stand up. I mean it.', 'stern', 'out')],
  /** Through the door, when you are slow. */
  door: [d('Oh, for f*** sake. Now I gotta get up.', 'bored'), d('What the f*** is taking so long out there?'), d('Nobody touch my chair. I gotta go yell at somebody.'), d('I can hear you being slow from in here.', 'bored')],
  /** Face to face. It does not have to make sense. */
  rant: [d('What the f*** are you doing? No, don\'t tell me. I don\'t give a sh**.', 'stern', 'shrug'), d('I\'ve seen f***ing glaciers tow faster than that!', 'stern', 'point'), d('Who the f*** taught you to drive? I did? Well, sh**.', 'surprise', 'facepalm'), d('You\'re doing it all f***ing wrong! What are you doing, anyway?', 'stern', 'point'),
    d('In \'84 we didn\'t do it like that. In \'84 we didn\'t f***ing do it at all.', 'stern', 'shrug'), d('Left! Your other f***ing left! What do you mean, you\'re not moving?', 'stern', 'point'), d('And another thing! F***. I forgot the other thing.', 'worry', 'heads'), d('Somebody ate my f***ing sandwich, and I think it was that airplane.', 'stern', 'point'),
    d('It\'s a tug, not a f***ing canoe!', 'stern', 'heads'), d('I walked all the way out here to tell you to hurry the f*** up. Now my knee hurts.', 'wince', 'facepalm'), d('The wind\'s from the west, and that\'s your f***ing fault too!', 'stern', 'point'), d('My grandmother tows faster than you, and she\'s f***ing dead.', 'stern', 'shrug'),
    d('Forty years I been sitting in there, and I never seen such sh**.', 'stern', 'folded'), d('Who parked the f***ing mountains there?', 'surprise', 'point'), d('Move the f***ing thing! Or don\'t! See if I give a sh**!', 'stern', 'shrug'), d('Why is it so f***ing bright out here?', 'wince', 'watch'), d('There\'s trout out there getting old, and I\'m standing here with you.', 'worry', 'shrug')],
  back: [d('That\'s enough f***ing work for today.', 'bored'), d('F*** it. I\'m going back in. My chair\'s getting cold.', 'bored'), d('There. I helped.', 'smile'), d('I need a sit-down after that.', 'bored')],
  /** He is on your crew now. */
  hired: [d('Hired? F***. Where do I sit?', 'worry'), d('Fine, I\'m on the f***ing crew. I brought my own chair.', 'bored')],
  fired: [d('You can\'t fire me. I don\'t f***ing do anything.', 'smile'), d('Good. I was gonna go fishin anyway.', 'smile')],
  crew: [d('I\'m supervising. It\'s f***ing exhausting.', 'bored'), d('There is not enough guys here.', 'bored'), d('You missed a spot. I don\'t know where. Somewhere.', 'bored'), d('I\'d walk the wing for you, but it\'s all the way over there.', 'bored'), d('Don\'t look at me. I\'m only here so there\'s enough f***ing guys.', 'stern'), d('Is it lunch yet? Well, what the f*** time is it?', 'worry'), d('Looks good from here. I got my eyes closed, but it looks good.', 'smile')],
  /** A wing comes for his chair. */ scoot: [d('I just f***ing sat down!', 'surprise'), d('Hey! There\'s a guy working here! Sort of!', 'surprise')],
} satisfies Record<string, Line[]>;
export type Mood = keyof typeof DARTIN;
/** These come first and in this order, every time you start talking to him. */ const FIRST: Partial<Record<Mood, number>> = { talk: 4, spray: 5, mutter: 1 };

/** Picks his lines: the ones that must be said first, then the others by chance, none again before all have had a turn. */
export class Mouth {
  private left = new Map<Mood, Line[]>(); private seen = new Set<Mood>();
  constructor(private random: () => number = Math.random) {}
  next(m: Mood): Line {
    let l = this.left.get(m); if (!l?.length) { const all: Line[] = [...DARTIN[m]], n = this.seen.has(m) ? 0 : FIRST[m] ?? 0, rest = all.splice(n); for (let i = rest.length - 1; i > 0; i--) { const j = Math.floor(this.random() * (i + 1)); [rest[i], rest[j]] = [rest[j], rest[i]]; } l = [...all, ...rest]; this.left.set(m, l); this.seen.add(m); } return l.shift()!;
  }
  /** From the top again. */ restart(m: Mood) { this.left.delete(m); this.seen.delete(m); }
}

/**
 * How long he puts up with a tug that just stands there. Going slowly is how it should be done, so a tug that moves calms him
 * down, and a stop to look round is free. Only standing about for longer wears him out. A pin in or an airplane in its box buys
 * some time, and he is in no hurry to come out twice.
 */
export class Temper {
  private t = 0; private stood = 0; private limit = 60;
  /** A new job. */ calm() { this.t = this.stood = 0; this.limit = Math.min(this.limit, 200); }
  please(s = 45) { this.t = Math.max(0, this.t - s); }
  /** True when he has had enough. */
  step(dt: number, moving: boolean) {
    if (moving) { this.stood = 0; this.t = Math.max(0, this.t - dt); return false; }
    if ((this.stood += dt) < LOOK_ROUND) return false; this.t += dt; if (this.t < this.limit) return false; this.t = 0; this.limit = Math.min(420, this.limit + 130); return true;
  }
}
/** Seconds that anybody may stand still to look at the wings or the rings. */ const LOOK_ROUND = 30;
