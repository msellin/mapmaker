# Mapmaker (working title)

Send a boat into the fog, get back to work, and come home to something on your map that shouldn't be there.

A prototype that answers one question: **do people still care about a clue after an hour of their own work?**

> Spoilers: `src/story.ts` and `docs/` give away the mystery. Don't send this repository to testers.

## Run
```
npm install
npm run dev        # http://localhost:5180
npm test           # game rules, played through by bots
npm run typecheck
npm run build      # dist/index.html, one self-contained file
```

| Address | What it does |
|---|---|
| `/` | Workday version: short trips at first, then growing to 10-30 minutes each |
| `/?mode=short` | Every trip is short |
| `/?dev` | Adds "Finish trip" and "Start over" buttons |

The small always-on-top window needs Chrome or Edge on a computer, and an `https` or `localhost` address. Elsewhere the game works in a normal tab.

To play without a server: `npm run build`, then open `dist/index.html` in a browser.

## Code map
| File | What |
|---|---|
| src/story.ts | Every place, clue and word of the story |
| src/engine.ts | Rules: where the boat gets to, what it finds, trip times, what a find changes. No drawing, no clock of its own |
| src/draw.ts | The paper map |
| src/main.ts | Buttons, saving, pop-out window |
| src/results.ts | Turns the event log into the "Copy results" text |

## Docs
- docs/test-day.md: how to run the test, what to ask, how to read the answers
- docs/design.md: rules of the game and the mystery (spoilers)
- dev/active/: plan, context and task list
