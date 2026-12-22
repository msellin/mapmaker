# Context: mapmaker prototype

## Decisions
- The map is the whole game; home is only a jetty. Two outside reviews agreed. A harbour scene would look like Idyll Isle on Steam.
- One tool per trip. Supplies were cut because range is nearly always worth taking.
- Players must use a rule (smoke = current) before it breaks.
- Opening and workday are one test, because nobody can forget a clue they never cared about.
- Free sailing replaced the list of places after the owner's first play (2026-12-22). Freedom is the main goal.
- Separate from PING: no shared look, code or audience.
- Steam is the likely home if the test passes. The web version is the test.

## State, 2026-12-22
- Free-sailing version built. 400 curious bots all finish; random clicking rarely does, which is fine.
- Local servers on this Mac get stopped (SIGTERM) by something unknown after a few minutes. Open dist/index.html instead.
- Played through in the browser; always-on-top window checked in Chrome on a Mac. Not tried: Edge, Windows, a real 20-30 minute trip, phones.
- Not online yet. Testers need an https address for the small window.

## Next
Owner plays the free-sailing version, and may bring ideas from another AI. Then: put it online, find 7 testers, follow docs/test-day.md.

## 2026-12-22, freedom build
Steps 0-3 of freedom-plan.md are built. Next: the owner plays, then says what they tried and could not do. Old saves still load. Not tested: a real long trip, Edge, Windows, touch, the small window with dragging.
