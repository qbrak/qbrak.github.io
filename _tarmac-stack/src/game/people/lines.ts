import type { Name } from '../../render/people/asset.ts';
import type { Feeling, PoseName } from '../../render/people/poses.ts';

/** Something said. `then` answers it. `for` limits it to certain aircraft, by id. */
export interface Line { who: Name; text: string; mood?: Feeling; act?: PoseName; then?: Line; for?: string[] }
const l = (who: Name, text: string, mood?: Feeling, act?: PoseName, then?: Line): Line => ({ who, text, ...(mood && { mood }), ...(act && { act }), ...(then && { then }) });
const on = (types: string, q: Line): Line => ({ ...q, for: types.split(' ') });

/** On the start card, by job. */
export const BRIEFS: Record<string, Line[]> = {
  'shift-g36': [l('neil', 'I\'m not going to watch. I\'m just going to stand right here, facing it.', 'worry'), l('walt', 'Start with the dentist\'s. If you scratch it he\'ll still smile. It\'s a habit.')],
  'shift-g36-tie': [l('neil', 'You did so well with the box! Now the tie-downs, please. I sleep better when it is tied to something.', 'smile'), l('lou', 'Good job. Now over the tie-downs. The ropes only reach if the airplane is over the holes.', 'smile')],
  'shift-c90': [l('cody', 'Three King Airs and a PC-12 in one row. I have taken forty photos.', 'grin'), l('lou', 'King Airs on the King Air line. That is why it is called that.', 'stern')],
  'shift-g58': [l('neil', 'I know the Baron isn\'t mine. I\'m thinking about it. Please keep it thinkable.', 'smile'), l('lou', 'Somebody left it on the taxi lane. Somebody has been spoken to.', 'stern')],
  'shift-c208': [l('roz', 'The walls don\'t move. I say that because of last week.', 'bored'), l('cody', 'I swept the hangar twice. Walt said that\'s once too many.')],
  'shift-at8t': [l('merle', 'She\'s a tractor with opinions. You\'ll get along.', 'smile'), l('merle', 'Don\'t mind the smell. It\'s only the weeds that are supposed to die.', 'grin')],
  'shift-pc12': [l('marlene', 'One engine, one propeller, one of you. Keep it simple.'), l('walt', 'I\'d do this one, but I\'ve just sat down.', 'bored')],
  'shift-b350': [l('vance', 'It is the small one we use for groceries. Be careful with it anyway.', 'stern'), l('lou', 'I measured the gap. Then I measured you driving. Please go slowly.', 'worry')],
  'shift-c560': [l('roz', 'I just closed the panels on that. I\'d like it to stay a finished job.', 'bored'), l('dot', 'The owner called. I said it was already parked. No pressure, dear.', 'smile')],
  'shift-c56e': [l('marlene', 'That\'s Jacob\'s. Nobody has met Jacob, and today is not the day to start.', 'stern'), l('walt', 'Jacob\'s own Encore. I once touched it. We don\'t talk about it.')],
  'shift-f900': [l('vance', 'Three engines. If you find yourself counting two, stop and call me.', 'stern'), l('roz', 'That tailplane droops. It was built like that. I checked, and then I checked who was driving.')],
  'shift-f18': [l('cody', 'They said I could stand near it. I\'m standing SO near it.', 'grin'), l('merle', 'Nice little sprayer. She can stay on our line. Where do you put the tanks?', 'smile')],
  'shift-q400': [l('walt', 'The Q400\'s mine. Always has been. But my back went out, so it\'s yours. Temporarily.', 'bored'), l('walt', 'I\'m letting you have the Q400. Write the date down, because it won\'t happen twice.', 'stern')],
  'shift-glex': [l('vance', 'Sixty million dollars. I\'ll be over here, breathing normally.', 'worry'), l('marlene', 'Last one. It costs more than the building, and I like the building.', 'stern')],
  'stack-club': [l('neil', 'You\'re putting it under another airplane\'s wing? On purpose?', 'worry')], 'stack-charter': [l('lou', 'Plan first, then tow. In the other order it\'s called an incident.')], 'stack-mixed': [l('roz', 'Five in. Whatever I need on Monday, put it in front. I won\'t know until Monday.', 'bored')],
  'stack-jacob': [l('marlene', 'The Encore, and four people who pay us. I\'d like to keep all five.', 'stern')], 'stack-q400': [l('walt', 'I park the Q400. You park the rest underneath. Fine, you park the Q400 too.', 'bored')], 'stack-packed': [l('dot', 'I told seven owners there was room. I never said it was a lot of room.', 'smile')],
  first: [l('cody', 'First tow? Me too! I mean, watching one.', 'grin')], slot: [l('neil', 'It\'s the one in the middle. It\'s mine. The shiny one.', 'worry')], pistons: [l('walt', 'Three little ones. In my day that was called lunch.')], triangle: [l('merle', 'No nose wheel. She keeps her nose where she wants it.', 'smile')],
  jets: [l('vance', 'Tuck the Citations around her, not the other way round.', 'stern')], full: [l('walt', 'There\'s a Q400 in that pile. I felt it before I saw it.')], airliners: [l('lou', 'Two Boeing-sized airplanes and an ATR. I brought a second clipboard.')],
  'j-under': [l('neil', 'Mine sleeps in there too? Next to the Caravan? Could you show me where next to it?', 'worry')],
  'j-ten': [l('lou', 'I did not leave it there. I would like that written down somewhere.', 'stern')],
  'j-corner': [l('roz', 'The fence went up on Tuesday. Nobody asked how the airplanes get in.', 'bored')],
  'j-tri': [l('merle', 'Backwards? She has never gone backwards in her life. Neither have I.', 'grin')],
  'j-mast': [l('walt', 'That mast was there first. It has more seniority than you do.', 'bored')],
  'j-duck': [l('cody', 'Someone parked a tug in there once and could not get it out till spring.', 'grin')],
  'j-diamond': [l('roz', 'I painted that box. I measured the box. Nobody told me what goes in it.', 'bored')],
  'j-parallel': [l('dot', 'My sister took her driving test nine times over this, dear. No airplane in it, either.', 'smile')],
  'j-low': [l('roz', 'There is a dent in that beam at just the height you would think. Do not add one.', 'bored')],
  'j-six': [l('marlene', 'The Encore leaves at six. I will be here at five, and I will be looking at the door.', 'stern')],
  'j-dig': [l('walt', 'The one you need is always the one at the back. That is not bad luck, that is aviation.', 'bored')],
  'j-beside': [l('vance', 'She fills the room. She does that everywhere.', 'stern')],
  'j-four': [l('lou', 'Four airplanes, and I have three opinions about the order. You go ahead.', 'stern')],
  'j-beam4': [l('cody', 'I walked in under the beam with my hand up. It is lower than it looks!', 'worry')],
  'j-full': [l('marlene', 'Full house tonight. I sold the last spot twice and then I unsold it.', 'smile')],
  'snow-first': [l('cody', 'It was all smooth when I got here. I only made one snow angel. Two.', 'grin')],
  'snow-tracks': [l('lou', 'I walked across it once and left the best tracks. Then the fuel truck came.', 'stern')],
  'snow-row': [l('lou', 'Under the packed snow there is ice. I found it at seven this morning, sitting down.', 'stern')],
  'snow-storm': [l('roz', 'By the time you reach the end it needs doing again at the start. That is the job.', 'bored')],
  'snow-morning': [l('walt', 'I remember a winter with real snow. We lost a fuel truck until April.', 'bored')],
  laststand: [l('roz', 'Lane, turn, gap. It\'s three things. People always try to do them all at once.')], hangar: [l('cody', 'If you hit a wall, is it the wall\'s fault? Asking for the test.', 'worry')], hookup: [l('roz', 'Five planes. I\'ve put five new pins out, and I\'m counting them after.', 'bored')], free: [l('walt', 'Nobody watching, no clock. That\'s how you spot a professional.')],
};
/** While you work, by what just happened. */
export const LINES = {
  hooked: [l('walt', 'First try. Don\'t let it get around, they\'ll give you more.'), l('roz', 'Clean hookup. The can stays shut.', 'smile'), l('lou', 'Pin in, no contact. I\'m writing that down in pen.', 'smile', 'write'), l('cody', 'That was so smooth! Do it again! Wait, don\'t.', 'grin', 'thumb'), l('dot', 'I heard nothing. That\'s the nicest sound there is.', 'smile')],
  rough: [l('roz', 'It\'s in. I could hear it going in from the shop.', 'bored'), l('walt', 'Hooked is hooked. We don\'t give points for style.'), l('lou', 'Pin in. Eventually. I left a gap on the form for the rest.', 'plain', 'write')],
  bump: [l('walt', 'That was the bar. You found it.', 'bored'), l('cody', 'Was that supposed to clunk?', 'worry'), l('roz', 'Gently. It\'s a towbar, not a doorbell.', 'bored'), l('lou', 'Contact with the bar. Small letters.', 'plain', 'write')],
  ram: [l('roz', 'I just straightened that bar.', 'stern', 'facepalm'), l('walt', 'I felt that in my chair.', 'surprise'), l('lou', 'Everybody stay calm. That means you, the one in the tug.', 'wince', 'stop'), l('marlene', 'I heard that in a closed office. On the phone. With the owner.', 'stern'), l('cody', 'Whoa! I mean, oh no!', 'surprise', 'heads')],
  miss: [l('walt', 'Pin goes in the hole. That\'s the whole trade secret.'), l('roz', 'Bigger hole or smaller pin, those are the only other ways.', 'bored'), l('cody', 'I do that with my house keys.', 'smile'), l('lou', 'All three rings have to line up. All three. I drew a picture once.', 'plain', 'point')],
  brakes: [l('roz', 'Brakes were on. Theirs. That\'s one pin for the can.', 'bored', 'facepalm'), l('walt', 'You can pull it with the brakes on. Once.', 'bored'), l('lou', 'Release brakes, then tow. It\'s step four. I laminated step four.', 'stern', 'facepalm')],
  snatch: [l('roz', 'You ran the slack out and yanked it. Pins hate a surprise.', 'stern', 'shrug'), l('walt', 'Take the slack up like you\'re waking a bear.')],
  coast: [l('roz', 'You stopped. It didn\'t. That\'s how you make a short pin.', 'bored', 'shrug'), l('walt', 'Brake early. The airplane hasn\'t heard about it yet.')],
  swing: [l('roz', 'Too fast round the corner. The pin went the short way.', 'bored', 'shrug'), l('lou', 'Slow down, THEN turn. The word order matters.', 'stern')],
  load: [l('roz', 'It snapped so the nose gear didn\'t have to. Say thank you to the pin.', 'plain', 'shrug'), l('walt', 'More lever isn\'t more tug.'), l('merle', 'On the farm we\'d use a bigger bolt. Then a bigger airplane.', 'grin')],
  turnpin: [l('roz', 'Turned it past the stops. That noise was the cheap part breaking.', 'stern', 'facepalm'), l('walt', 'It bends one way, then it bends every way.', 'bored')],
  contact: [l('dot', 'I\'ll get the insurance folder. I keep it on the desk now.', 'worry'), l('marlene', 'Stop. Get out. Look at it. Then come and look at me.', 'stern', 'facepalm'), l('lou', 'Stop the tow. Nobody moves. I need the long form.', 'stern', 'stop'), l('cody', 'I didn\'t see anything. I saw all of it.', 'surprise', 'heads'), l('walt', 'That\'ll buff out. I\'ve never seen one buff out, but that\'s what we say.', 'wince'), l('roz', 'Paint, I can do. Skin, I can do. Explaining it is your department.', 'bored', 'facepalm'),
    on('v35 g58 ttx', l('neil', 'I\'m fine. It\'s fine. I just need to lie down on the ramp.', 'wince', 'heads')), on('glex c750 f900 b350', l('vance', 'I am going to pretend to take a phone call now.', 'wince', 'facepalm')), on('at8t', l('merle', 'Eh. That\'s not even her worst one today.', 'smile', 'shrug')), on('c56e', l('marlene', 'That was Jacob\'s. I now have to find out who Jacob is.', 'wince', 'facepalm')), on('q400', l('walt', 'My Q400. Thirty-one years and you\'ve had it ten minutes.', 'wince')), on('f18', l('cody', 'Is it an act of war if it was me who screamed?', 'surprise', 'heads'))],
  tight: [l('lou', 'Easy, easy. That gap is a sheet of paper and a prayer.', 'worry', 'stop'), l('cody', 'I\'m holding my breath. It\'s helping, right?', 'worry', 'heads'), l('walt', 'Plenty of room. I\'m not looking, but plenty of room.'), l('roz', 'Closer than that and I need to bring my coffee can.', 'worry', 'folded'), on('v35 g58 ttx', l('neil', 'I can\'t feel my hands. Keep going.', 'worry', 'heads')), on('glex c750 f900 b350', l('vance', 'That is a wingtip. They come in pairs, and I\'d like to keep both.', 'worry', 'stop'))],
  limit: [l('roz', 'That\'s the red line on the nose gear. It isn\'t decoration.', 'stern', 'stop'), l('lou', 'Tow limit! Straighten out!', 'worry', 'stop'), l('walt', 'It turned farther than it turns. That\'s going to be a conversation.', 'wince')],
  fold: [l('walt', 'Jackknifed. Pull ahead, look at the sky, start over.', 'bored'), l('cody', 'It\'s hugging the airplane!', 'surprise', 'point'), l('merle', 'I do that with the grain trailer. Every fall.', 'smile')],
  tip: [l('roz', 'Nose wheel goes on the ground. It\'s in the name.', 'surprise', 'point'), l('cody', 'It\'s waving at us!', 'surprise', 'point')],
  cough: [l('roz', 'She\'s coughing. Be nice to her for a minute.', 'bored'), l('walt', 'That light\'s been on since spring. Today it means it.')],
  died: [l('roz', 'Give her a second. She does it for attention.', 'bored', 'shrug'), l('walt', 'Good. Break time.', 'smile'), l('cody', 'Did I do that? I was only looking at it.', 'worry', 'heads'), l('dot', 'Tug\'s dead again? I\'ll put the coffee on.', 'smile')],
  loose: [l('lou', 'Loose aircraft! Set the brakes!', 'surprise', 'stop'), l('cody', 'It\'s leaving! It\'s leaving without anybody!', 'surprise', 'point'), l('walt', 'It\'s rolling. I\'d get up, but you\'re closer.', 'surprise')],
  inside: [l('lou', 'It\'s in. Brakes, then the bar. You know I\'m watching.', 'smile', 'thumb'), l('walt', 'That\'s in. Leave it alone before you improve it.'), l('cody', 'It\'s in the box! It\'s IN the box!', 'grin', 'thumb'), l('roz', 'Good. Now walk away from it slowly.', 'smile')],
  idle: [l('walt', 'Nobody\'s moving. You\'re getting good at this.', 'smile'), l('dot', 'Are you still out there, dear, or did you come in for the cookies?', 'smile'), l('marlene', 'I can see you from my window. I can see you not moving.', 'stern', 'folded'), l('cody', 'Are we on break? Nobody tells me when it\'s break.', 'worry')],
  chat: [
    l('walt', 'Anybody seen the good chair?', 'plain', undefined, l('dot', 'You\'re in it, Walt.', 'smile')), l('cody', 'Front desk, where do we keep the prop wash?', 'smile', 'radio', l('dot', 'Next to the flight line, dear. Ask Walt for the key.', 'smile')), l('dot', 'There\'s a man in the lobby who says he\'s Jacob.', 'surprise', undefined, l('marlene', 'There\'s always a man in the lobby who says he\'s Jacob.', 'bored')),
    l('marlene', 'How many people are in the line room right now?', 'stern', undefined, l('walt', 'All of them. We\'re holding it down.')), l('lou', 'Who left a cone in the wrong place?', 'stern', 'radio', l('cody', 'How can a cone be in the wrong place?', 'worry')), l('roz', 'Whoever borrowed my ten millimetre socket has until noon.', 'stern', undefined, l('walt', 'It\'s after noon.', 'bored')),
    l('dot', 'Courtesy car is back. It has a canoe on it.', 'surprise', undefined, l('marlene', 'I don\'t want to know. Whose canoe?', 'stern')), l('cody', 'What does the most senior guy actually do?', 'smile', 'radio', l('walt', 'You\'re listening to it.', 'smile')), l('dot', 'Line, the caterer dropped off a tray for the wrong airplane.', 'plain', undefined, l('walt', 'I\'ll handle this one myself.', 'grin')),
    l('walt', 'Wind\'s from the west, forty tomorrow. Tie down anything you like. And Cody.', 'plain'), l('merle', 'Seventeen loads before breakfast. Then breakfast fought back.', 'smile'), l('dot', 'Somebody put decaf in the pilots\' pot. It\'s very quiet in here.', 'smile'), l('lou', 'Monthly safety reminder. It\'s weekly now.', 'stern', 'write'), l('roz', 'If anyone\'s looking for me, I\'m under something.', 'bored'),
    l('marlene', 'The line room microwave is not for headsets. Thank you.', 'stern'), l('vance', 'Front desk, my ice is cube-shaped. I asked for spheres.', 'stern', 'phone', l('dot', 'Give them a minute, Captain.', 'smile')), l('cody', 'Tower waved at me! I think it was tower. It was a tower.', 'grin', 'wave'), l('neil', 'I only came to wipe the dew off. That was at six.', 'smile'),
    on('q400', l('walt', 'Easy with her. She likes to be talked to. Not by you. By me.', 'worry')), on('q400', l('cody', 'Why does Walt always get the Q400?', 'smile', 'radio', l('walt', 'Because I always get the Q400.', 'bored'))), on('q400', l('walt', 'My back\'s feeling a bit better. Oh. No. There it goes.', 'wince')),
  ],
} satisfies Record<string, Line[]>;
export type Cue = keyof typeof LINES;
/** On the result card. */
export const ENDS = {
  clean: [l('walt', 'Not bad. I\'ve seen worse. I\'ve been worse.', 'smile'), l('marlene', 'No damage, no paperwork, no phone calls. I don\'t know what to do with my hands.', 'smile'), l('lou', 'Clean tow. I\'ve got nothing to write. It\'s a strange feeling.', 'smile'), l('cody', 'That was perfect! Can you teach me that? Can you teach me that NOW?', 'grin'), l('roz', 'I came out here for nothing. Best kind of trip.', 'smile'), l('dot', 'Come in and have a cookie. You\'ve earned the big one.', 'grin'),
    on('v35 g58 ttx', l('neil', 'It\'s straight. It\'s shiny. I may cry. Free check-up, any time.', 'grin')), on('glex c750 f900 b350', l('vance', 'Acceptable. Don\'t tell anyone I said something that warm.', 'smile')), on('at8t', l('merle', 'Prettier than I park her, and I use the whole field.', 'grin')), on('c56e', l('marlene', 'Jacob would be proud. I assume. He\'s never called.', 'smile')), on('q400', l('walt', 'Fine. That was fine. Don\'t get used to it, she\'s mine again tomorrow.', 'worry')), on('f18', l('cody', 'The Navy guy nodded at you. He NODDED at you.', 'grin'))],
  parked: [l('walt', 'It\'s parked. Nobody ever asks how.', 'plain'), l('lou', 'It\'s in the box. I have some notes. I have a page of notes.'), l('roz', 'In one piece. More or less one.', 'bored'), l('marlene', 'It\'s where it should be. Let\'s stop there.'), l('dot', 'All parked? Lovely. I\'ll tell them it went perfectly.', 'smile'), on('q400', l('walt', 'I\'d have done it in one go. From here.', 'bored'))],
  crooked: [l('lou', 'It\'s inside the lines. It\'s not friends with the lines.', 'worry'), l('walt', 'Tilt your head a little. There. Straight.', 'smile'), l('cody', 'Is it art?', 'smile')],
  damage: [l('marlene', 'It\'s parked, and I have a new folder. The folder has your name on it.', 'stern'), l('roz', 'I\'ve seen the wingtip. I\'ve cleared my afternoon.', 'bored'), l('dot', 'I told the owner it has a little more character now.', 'worry'), l('walt', 'You know what I do after one like that? I sit down.', 'plain'), on('v35 g58 ttx', l('neil', 'I have a drill, you know.', 'stern')), on('glex c750 f900 b350', l('vance', 'You will hear from someone. I can\'t say who.', 'stern')), on('at8t', l('merle', 'Now she matches the other side.', 'grin')), on('c56e', l('marlene', 'We\'ll tell Jacob it was hail.', 'worry'))],
  pins: [l('roz', 'Another one for the can. I\'m thinking of making a wind chime.', 'bored'), l('walt', 'Pins are cheap. Roz isn\'t.', 'smile')],
  home: [l('marlene', 'Go home. Take the bar with you, it knows you now.', 'stern'), l('roz', 'Three times. The bar would like a word with your supervisor.', 'stern'), l('walt', 'Sent home early. Some of us had to work years for that.', 'smile')],
} satisfies Record<string, Line[]>;
export type End = keyof typeof ENDS;
/** Said at the end of one job in place of the lines above, when it leads into the next. */
export const LEADS: Record<string, Partial<Record<End, Line[]>>> = {
  'shift-g36': { clean: [l('lou', 'Good job! That is what a box is for. Next, the same airplane, with its wings and tail over the three rings in the ground.', 'smile', 'thumb')], parked: [l('lou', 'Good job, it is in the box. Next, the same airplane, with its wings and tail over the three rings in the ground.', 'smile', 'thumb')], crooked: [l('lou', 'Good job, it is in the box. A bit sideways. Next, put it over the three rings in the ground, and straight.', 'smile', 'thumb')] },
};
