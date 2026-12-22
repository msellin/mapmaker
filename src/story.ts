// Every place and every word of the story. Spoilers.
export type Tool = 'spyglass' | 'bell';
export type PlaceId =
  | 'kettle' | 'ring' | 'camp' | 'sea' | 'moved'
  | 'skerry' | 'reef' | 'sandbar' | 'high' | 'atoll'
  // surprises in open water: nothing on the map points to them
  | 'bottle' | 'whale' | 'mast' | 'wake' | 'ice' | 'buoy' | 'compass' | 'weed' | 'bells' | 'lantern';

export interface Place {
  x: number; y: number;
  r: number;              // coastline radius; 0 = open water
  option: string;         // its name while it is only a sight in the fog
  hint: string;
  core: string;           // what every boat reports
  spyglass: string;       // extra half, depends on the tool
  bell: string;
  mark: string;           // what gets written on the map
  drift?: true;           // a surprise: only found by going there
  later?: Record<Tool, string>; // what the tools show on a return, when the place itself has changed
  pace?: number;          // real trip time / promised time
}

export const WORLD = { w: 800, h: 600 };
export const HOME = { x: 110, y: 430, r: 44 };
/** Where the smoke ends up after the last find. */
export const LAST_SMOKE = { x: 235, y: 425 };

export const PLACES: Record<PlaceId, Place> = {
  kettle: {
    x: 270, y: 300, r: 34,
    option: 'Smoke on the horizon', hint: 'Nobody lives out there, as far as we know.',
    core: 'The smoke is steam. A hot spring, on bare rock. A warm current runs away from it to the north-east, strong enough to carry a boat.',
    spyglass: 'Through the glass: a second smoke, further out, where the current goes.',
    bell: 'Under the water: warm all the way down, and nothing grows.',
    mark: 'hot spring',
  },
  ring: {
    x: 450, y: 185, r: 40, pace: 0.75,
    option: 'A second smoke', hint: 'The warm current runs that way.',
    core: 'The current carried us the whole way. Another hot spring, and its current runs on to the east. Around the spring, someone has set a ring of stones.',
    spyglass: 'Through the glass: the stones are all the same size. Somebody chose them.',
    bell: 'Under the water: more stones, in a straight line, leading east.',
    mark: 'spring, ring of stones',
  },
  camp: {
    x: 690, y: 310, r: 42, pace: 1.4,
    option: 'A third smoke', hint: 'The furthest yet. A spring there would bring us home fast.',
    core: 'No spring. No current. The sea is cold here, and we had to row home. The smoke was a campfire, still burning, with nobody there. Beside it, pebbles were laid out on the sand. It took us a moment. It is our chart. There is one pebble too many.',
    spyglass: 'Through the glass: no hut, no path, no footprints but ours.',
    bell: 'Under the water: a groove where a keel was dragged out. It is fresh.',
    mark: 'campfire, cold sea',
  },
  sea: {
    x: 520, y: 430, r: 0,
    option: '', hint: '',
    core: 'Smoke, rising straight out of open water. There is no land under it. We went around it twice.',
    spyglass: 'Through the glass: something low and dark at the foot of the smoke. It turned when we turned.',
    bell: 'Under the water: no bottom. The sea is ice cold.',
    mark: 'smoke, no land',
    later: { spyglass: 'Through the glass: a scrap of burnt wood, going round and round.', bell: 'Under the water: a rope, cut clean. Something was anchored here.' },
  },
  moved: {
    x: 370, y: 455, r: 0,
    option: 'The smoke that moved', hint: 'Closer to home than it was.',
    core: 'Gone before we got there. A cork was floating in its place, with a strip of paper tied to it. On the paper is a drawing of a jetty. It is ours.',
    spyglass: 'Through the glass: smoke again. Behind us this time, between here and home.',
    bell: 'Under the water: a rope hanging straight down, cut at the end.',
    mark: 'cork, paper',
    later: { spyglass: 'Through the glass: a thin line of ash on the water, leading towards home.', bell: 'Under the water: a small anchor, left behind. The knot is one we use ourselves.' },
  },
  skerry: {
    x: 120, y: 240, r: 22,
    option: 'A dark shape, north', hint: 'Close. Probably rocks.',
    core: 'A skerry, just big enough for seals.',
    spyglass: 'Through the glass: the seals all lie facing east.',
    bell: 'Under the water: an old anchor line, cut clean.',
    mark: 'seals',
  },
  reef: {
    x: 270, y: 530, r: 26,
    option: 'White water, south', hint: 'Close. Something is breaking the waves.',
    core: 'A low reef, covered in nests.',
    spyglass: 'Through the glass: one nest is lined with torn paper.',
    bell: 'Under the water: a lead weight, the kind used to measure depth. Not one of ours.',
    mark: 'nests',
  },
  sandbar: {
    x: 400, y: 335, r: 24,
    option: 'A pale line, east', hint: 'It may only be light on the water.',
    core: 'A sandbar. It must be under water half the day.',
    spyglass: 'Through the glass: one line of footprints. They start at the water and end at the water.',
    bell: 'Under the water: a stake driven into the sand, with notches cut at even spaces.',
    mark: 'sandbar',
  },
  high: {
    x: 620, y: 110, r: 36,
    option: 'A tall shape, north-east', hint: 'Tall enough to see from far away.',
    core: 'A steep island with a flat top. We climbed it.',
    spyglass: 'Through the glass: from up here you can see every island we have drawn. The grass is worn flat, as if someone sat here often.',
    bell: 'Under the water: the rock goes straight down, with a row of iron rings at the waterline.',
    mark: 'high island',
  },
  atoll: {
    x: 710, y: 500, r: 30,
    option: 'A thin ring, south-east', hint: 'Far. It looks low and round.',
    core: 'A broken ring of land around still water.',
    spyglass: 'Through the glass: a mooring post. The rope marks on it are new.',
    bell: 'Under the water: an oar, with its blade painted like ours.',
    mark: 'atoll',
  },
  bottle: {
    x: 60, y: 130, r: 0, drift: true, option: 'something small, floating upright', hint: '',
    core: 'A bottle, floating upright.',
    spyglass: 'Through the glass: there is a note inside, folded small.',
    bell: 'Under the water: it is tied to a stone. Someone wanted it to stay here.',
    mark: 'bottle',
  },
  whale: {
    x: 235, y: 165, r: 0, drift: true, option: 'something large that came up and went down again', hint: '',
    core: 'A whale came up beside us, looked, and went down again.',
    spyglass: 'Through the glass: old scars along its back, in straight rows.',
    bell: 'Under the water: it was not alone. There were at least five.',
    mark: 'whales',
  },
  mast: {
    x: 350, y: 75, r: 0, drift: true, option: 'something thin, standing straight out of the sea', hint: '',
    core: 'The top of a mast, standing out of the sea.',
    spyglass: 'Through the glass: a scrap of flag. Not a country we know.',
    bell: 'Under the water: the whole ship is there, upright, with its lamps in place.',
    mark: 'mast',
  },
  wake: {
    x: 490, y: 55, r: 0, drift: true, option: 'a line on the water, going its own way', hint: '',
    core: 'The wake of a boat, crossing ours. No boat.',
    spyglass: 'Through the glass: the line of it bends, slowly, towards the south.',
    bell: 'Under the water: nothing. Whatever made it was light.',
    mark: 'a wake',
  },
  ice: {
    x: 745, y: 60, r: 0, drift: true, option: 'something pale, taller than the boat', hint: '',
    core: 'A block of ice, blue and very old.',
    spyglass: 'Through the glass: something dark is frozen in the middle.',
    bell: 'Under the water: it goes down much further than it goes up.',
    mark: 'ice',
  },
  buoy: {
    x: 560, y: 245, r: 0, drift: true, option: 'a spot of fresh paint, bobbing', hint: '',
    core: 'A buoy, freshly painted.',
    spyglass: 'Through the glass: a number on it. Seven.',
    bell: 'Under the water: a new chain, going down out of sight.',
    mark: 'buoy, no. 7',
  },
  compass: {
    x: 760, y: 205, r: 0, drift: true, option: 'a stretch where the compass would not settle', hint: '',
    core: 'The compass turned all the way around, twice, and then was fine.',
    spyglass: 'Through the glass: the sky was ordinary. We checked.',
    bell: 'Under the water: a black slope of iron stone.',
    mark: 'compass spins',
  },
  weed: {
    x: 625, y: 400, r: 0, drift: true, option: 'something wide and green', hint: '',
    core: 'A raft of weed, big enough to walk on. Crabs live on it.',
    spyglass: 'Through the glass: the crabs have carried shells into a circle.',
    bell: 'Under the water: roots, hanging like a forest.',
    mark: 'weed raft',
  },
  bells: {
    x: 470, y: 565, r: 0, drift: true, option: 'a sound we could not place', hint: '',
    core: 'We heard a bell. It stopped when we stopped.',
    spyglass: 'Through the glass: nothing that could hold a bell.',
    bell: 'Under the water: the sound is louder down there.',
    mark: 'a bell',
  },
  lantern: {
    x: 130, y: 562, r: 0, drift: true, option: 'something made of paper', hint: '',
    core: 'A paper lantern on the water, burnt out.',
    spyglass: 'Through the glass: a row of them, drifting in from the east.',
    bell: 'Under the water: a dozen more, sunk, all the same make.',
    mark: 'lantern',
  },
};

/** Open water. Every empty trip still says something about where to look next. */
export const EMPTY = {
  birds: { text: 'birds, to the {dir}. Birds need land.', mark: 'birds' },
  smoke: { text: 'a thread of smoke, to the {dir}.', mark: 'smoke' },
  nothing: { text: 'Through the glass: water, all the way around.', mark: 'nothing' },
  plain: { text: '', mark: 'nothing' },
  shallow: { text: 'Under the water: the bottom is close here. There must be land nearby.', mark: 'shallow' },
  sand: { text: 'Under the water: sand, a long way down. Land is not very far.', mark: 'sand' },
  deep: { text: 'Under the water: no bottom at all.', mark: 'deep' },
  cold: { text: 'Under the water: the sea is much colder here than it should be.', mark: 'cold' },
};
export const LOG = {
  open: ['Open water.', 'Nothing here but sea.', 'Open water, and a slow swell.'],
  turned: 'We went as far as we could, then turned back. Open water all the way.',
  met: 'We never got where you sent us. We ran into something first.',
  again: 'We went back.',
  same: 'Nothing has changed.',
  gone: 'We went back. The smoke is gone. It is only water now.',
  passed: 'On the way we passed ',
  leftLand: 'We left {it} on the shore.',
  leftSea: 'We anchored a small float and left {it} on it.',
  markSame: 'What we left is just as we left it.',
};

export const MOVED_NOTE =
  'On the way home we passed the place where the sea was smoking. The smoke is not there any more. It is here, closer to us.';

export const TOOLS: Record<Tool, { name: string; act: string; what: string }> = {
  spyglass: { name: 'Spyglass', act: 'Look around', what: 'With a spyglass. Helps you see where to go next.' },
  bell: { name: 'Diving bell', act: 'Look under water', what: 'With a diving bell. Finds what is hidden below.' },
};

/** Things to leave behind. Each is answered three times. The first answer could still be the sea. */
export type MarkKind = 'lamp' | 'stones' | 'note';
export const MARKS: Record<MarkKind, { name: string; yours: string; it: string; replies: [string, string, string] }> = {
  lamp: { name: 'A lamp', yours: 'Your lamp', it: 'the lamp', replies: [
    'The lamp we left is out. The wind, probably.',
    'The lamp we left is burning again. Someone has filled it.',
    'There are two lamps now. The second one is not ours.'] },
  stones: { name: 'Three stones', yours: 'Your three stones', it: 'the stones', replies: [
    'One of the stones we left has slipped. The swell, probably.',
    'The stones we left are stacked again, the largest on top. No wave does that.',
    'There are four stones now. The fourth is set apart from ours, to the {dir}.'] },
  note: { name: 'A note', yours: 'Your note', it: 'the note', replies: [
    'The note we left is damp and lies face down. The wind, probably.',
    'The note we left has been folded. We did not fold it.',
    'A second paper is tied to our note. It is a chart of these waters, in another hand.'] },
};
/** The other chart uses the names the player gave. */
export const THEIR_CHART = 'One place on it is called \u201c{name}\u201d.';
export const THEIR_CHART_PLAIN = 'Our home is on it.';
export const UNDER_DRAWING = 'Under it, in careful letters: \u201c{name}\u201d.';
