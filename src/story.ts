// Every place and every word of the story. Spoilers.
export type Tool = 'spyglass' | 'bell';
export type PlaceId =
  | 'kettle' | 'ring' | 'camp' | 'sea' | 'moved'
  | 'waterN' | 'waterS'
  | 'skerry' | 'reef' | 'sandbar' | 'high' | 'atoll';

export interface Place {
  x: number; y: number;
  r: number;              // coastline radius; 0 = open water
  option: string;         // how it is offered before you go
  hint: string;
  core: string;           // what every boat reports
  spyglass: string;       // extra half, depends on the tool
  bell: string;
  mark: string;           // what gets written on the map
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
    spyglass: '', bell: '',
    mark: 'hot spring',
  },
  ring: {
    x: 450, y: 185, r: 40, pace: 0.75,
    option: 'A second smoke', hint: 'Too far to row, but the warm current runs that way.',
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
    option: 'Open water, east', hint: 'Blank on the chart.',
    core: 'Smoke, rising straight out of open water. There is no land under it. We went around it twice.',
    spyglass: 'Through the glass: something low and dark at the foot of the smoke. It turned when we turned.',
    bell: 'Under the water: no bottom. The sea is ice cold.',
    mark: 'smoke, no land',
  },
  moved: {
    x: 370, y: 455, r: 0,
    option: 'The smoke that moved', hint: 'Closer to home than it was.',
    core: 'Gone before we got there. A cork was floating in its place, with a strip of paper tied to it. On the paper is a drawing of a jetty. It is ours.',
    spyglass: 'Through the glass: smoke again. Behind us this time, between here and home.',
    bell: 'Under the water: a rope hanging straight down, cut at the end.',
    mark: 'cork, paper',
  },
  waterN: {
    x: 300, y: 110, r: 0,
    option: 'Open water, north', hint: 'Blank on the chart.',
    core: 'Nothing. Flat water in every direction.',
    spyglass: 'Through the glass: more of the same.',
    bell: 'Under the water: grey sand, a long way down.',
    mark: 'nothing',
  },
  waterS: {
    x: 420, y: 565, r: 0,
    option: 'Open water, south', hint: 'Blank on the chart.',
    core: 'Nothing. A slow swell and no birds.',
    spyglass: 'Through the glass: an empty line where the sky starts.',
    bell: 'Under the water: weed, and nothing in it.',
    mark: 'nothing',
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
    option: 'A tall shape, north-east', hint: 'The second spring runs partway there.',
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
};

export const MOVED_NOTE =
  'On the way home we passed the place where the sea was smoking. The smoke is not there any more. It is here, closer to us.';

export const TOOLS: Record<Tool, { name: string; what: string }> = {
  spyglass: { name: 'Spyglass', what: 'what is on the surface' },
  bell: { name: 'Diving bell', what: 'what is below it' },
};
