import { DARTIN } from './dartin.ts';
import type { Name } from '../../render/people/asset.ts';
import type { Feeling, PoseName } from '../../render/people/poses.ts';

/** Everyone here is invented. `rest` is how they stand when nothing happens, `habits` what they do now and then. */
export interface Role { name: string; job: string; about: string; rest: PoseName; habits: PoseName[]; /** Seat height in metres for somebody who will not get up. */ seat?: number; /** Old bones, 0 to 1. */ creak?: number; mood: Feeling; /** What they say on the page where you meet them. */ hello: string[] }
export const CAST: Record<Name, Role> = {
  gwen: { name: 'Marlene Talbot', job: 'General manager', rest: 'folded', habits: ['onehip', 'watch', 'pockets'], mood: 'plain', about: 'Runs the place. Has a budget, a clipboard and a chair that nobody else sits in. Signs every repair bill slowly, so you can watch.',
    hello: ['I am not checking up on you. I just happen to be standing here with a stopwatch.', 'You are doing fine. That is not a raise.', 'My door is always open. Knock first.', 'I have two rules. Don\'t bend the airplanes. I forget the other one, so that tells you something.'] },
  dot: { name: 'Dot Ferris', job: 'Front desk', rest: 'pockets', habits: ['sip', 'phone', 'onehip'], mood: 'smile', about: 'Answers the phone, the radio and most questions before they are asked. Bakes on Fridays. Knows who took the last cookie, and is waiting for you to say it.',
    hello: ['Front desk, this is Dot. Oh, it\'s you. Wipe your feet.', 'There are cookies. There were cookies.', 'I have worked here nineteen years and I still couldn\'t pick Jacob out of a crowd.', 'The courtesy car is out. The courtesy car is always out.'] },
  walt: { name: 'Walt Brandvold', job: 'Senior lineman, 31 years', rest: 'sitmug', habits: ['sitsip', 'sitfold', 'sit', 'sitsip'], seat: 0.42, mood: 'bored', about: 'Most senior man on the line. The Q400 is always his, and has been since before it was built. Everything else he supervises, from the chair.',
    hello: ['I would get up, but then somebody has to be the one who got up.', 'Seniority means I pick first. I pick sitting.', 'Thirty-one years. Never once been in a hurry, and never once been late. Think about that.', 'The Q400 is mine. It\'s not on paper. It doesn\'t have to be.'] },
  lou: { name: 'Lou Bascombe', job: 'Lineman, safety lead', rest: 'board', habits: ['write', 'write', 'watch'], mood: 'plain', about: 'Has read the manual. Wrote some of it. Will stop a tow for a loose cone, and has the form for it already filled in.',
    hello: ['Chocks, cones, wing walkers, brakes. In that order. I will quiz you.', 'I am not strict. The book is strict. I am holding the book.', 'There is a form for that.', 'I did my own walk-around on the vending machine. It failed.'] },
  cody: { name: 'Cody Renner', job: 'Lineman, first week', rest: 'hips', habits: ['pockets', 'phone', 'wave', 'stand'], mood: 'smile', about: 'Started on Monday. Has been sent to find prop wash, a left-handed towbar and the keys to the Hornet. Is still looking for two of them.',
    hello: ['Is it always this good? Don\'t tell me.', 'They sent me for a bucket of prop wash. I found one! It was soap.', 'I sat in the line room for six hours yesterday. I think I\'m getting the hang of it.', 'Do you wave back at the pilots, or is that weird?'] },
  roz: { name: 'Roz Delgado', job: 'Mechanic', rest: 'onehip', habits: ['folded', 'mug', 'sip', 'watch'], mood: 'bored', about: 'Fixes what you break. Keeps a coffee can of snapped shear pins on the bench with your name on it. It is her second can.',
    hello: ['If it squeaks, don\'t touch it. If it stopped squeaking, call me.', 'Shear pins are four dollars. My walk over here is ninety.', 'That tug and I have an understanding. It runs, and I don\'t look under the seat.', 'It is not a leak. It is how you know there is oil in it.'] },
  vance: { name: 'Capt. Preston Vance', job: 'Pilot, Global Express', rest: 'folded', habits: ['watch', 'phone', 'hips'], mood: 'stern', about: 'Flies a very large airplane for somebody he may not name, and will bring that up. Would like it parked in the shade, nose out, and soon.',
    hello: ['I can\'t say who I fly for. You would know the name.', 'She is sixty million dollars. I mention it only so that you know.', 'I asked for the quiet end of the ramp. This is an airport, they tell me.', 'I take my coffee at a hundred and fifty degrees. I\'ve told the front desk. Twice.'] },
  merle: { name: 'Merle Halvorsen', job: 'Pilot, Halvorsen Ag Air', rest: 'pockets', habits: ['hips', 'folded', 'thumb'], mood: 'smile', about: 'Sprays wheat from ten feet up in a yellow Air Tractor. Has flown under more power lines than he has paid for. Not worried about your towing.',
    hello: ['If it still flies, it isn\'t scratched.', 'Highest I got all week was forty feet. Nosebleed.', 'You\'re careful. That\'s nice. I land on a county road.', 'She smells like that on purpose. Mostly.'] },
  neil: { name: 'Dr. Neil Abara', job: 'Dentist, owns the Bonanza', rest: 'pockets', habits: ['phone', 'watch', 'folded', 'wave'], mood: 'worry', about: 'Half the town\'s teeth paid for that Bonanza. Washes it by hand. Cannot watch it being towed, and cannot look away either.',
    hello: ['Please don\'t take this the wrong way, but have you done this before?', 'I drill into people for a living and I\'m the one who\'s nervous.', 'You\'ve got good molars, by the way. I notice. I\'m sorry.', 'I bought it to relax.'] },
  dartin: { name: 'Male Dartin', job: 'Lineman, sitting', rest: 'slump', habits: ['scratch', 'stroke', 'scratch'], creak: 1, seat: 0.42, mood: 'stern', about: 'Lives in the line room, in the same chair. Has a mustache, a sandwich and an opinion. Says there are not enough guys here, and he should know: he is one of them.',
    hello: DARTIN.talk.map(q => q.text) },
};
/** Whose airplane is it? They come out to watch. */
export const OWNER: Record<string, Name> = { v35: 'neil', g58: 'neil', at8t: 'merle', c750: 'vance', f900: 'vance', glex: 'vance', b350: 'vance', c56e: 'gwen' };
/** Who is on the ramp for each job, besides Walt in his chair. */
const OUT: Record<string, Name[]> = {
  'shift-g36': ['neil', 'cody'], 'shift-g36-tie': ['neil', 'lou'], 'shift-c90': ['cody', 'lou'], 'shift-g58': ['neil', 'lou'], 'shift-c208': ['roz', 'cody'], 'shift-at8t': ['merle', 'lou'], 'shift-pc12': ['gwen', 'cody'], 'shift-b350': ['vance', 'lou'], 'shift-c560': ['roz', 'cody'], 'shift-c56e': ['gwen', 'roz', 'lou'], 'shift-f900': ['vance', 'cody'], 'shift-f18': ['cody', 'merle', 'lou'], 'shift-q400': ['cody', 'lou'], 'shift-glex': ['vance', 'gwen', 'lou'],
  'stack-club': ['neil', 'lou'], 'stack-charter': ['cody', 'lou'], 'stack-mixed': ['roz', 'cody'], 'stack-jacob': ['gwen', 'neil'], 'stack-q400': ['cody', 'roz'], 'stack-packed': ['gwen', 'neil', 'cody'], first: ['neil', 'cody'], slot: ['neil', 'lou'], pistons: ['neil', 'cody'], triangle: ['merle', 'lou'], jets: ['vance', 'lou'], full: ['vance', 'cody'], airliners: ['lou', 'cody'], heavy: ['gwen', 'cody', 'roz'], laststand: ['roz', 'lou'], hangar: ['roz', 'cody'],
};
export function crowd(id: string, types: string[]): Name[] { const own = types.map(t => OWNER[t]).find(Boolean); return OUT[id] ?? [...new Set<Name>([...(own ? [own] : []), 'cody', 'lou'])].slice(0, 2); }

/** The line crew's workers: they fuel, chock and look things over while others watch the tow. */ const HANDS: Name[] = ['cody', 'roz', 'lou', 'gwen'];
/** Who works out there during a job, besides those who walk with the tow. Two at most, so that a phone can draw everybody. */
export function hands(who: Name[]): Name[] { const free = who.slice(2).filter(n => HANDS.includes(n)); return [...free, ...HANDS.filter(n => !who.includes(n))].slice(0, 2); }
