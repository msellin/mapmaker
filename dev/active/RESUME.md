# Resume here (saved 2026-12-22)

Paused by the owner while switching accounts. Everything is committed and pushed. Nothing is half done.

## Read first
README.md, docs/design.md (spoilers), docs/test-day.md, dev/active/freedom-plan.md

## Where we are
1. Prototype: built. The owner is playing it and sending notes.
2. Owner's notes so far, all handled: only one move at the start; a list is not exploring; wants a free world where you can do a lot; the boat sailed over land; the tool names meant nothing.
3. Not started: putting it online (the owner has NOT approved this yet), 2 watched openings, 5 workday testers, the decision.

## Next step
Ask the owner for more play notes: what did you try to do and couldn't, and can you choose between the three crew jobs without thinking? Fix those. Add no new features before that.

## Before testers
- The repo is public and contains the whole mystery. Make it private, or never share the link.
- Not tested: a real long trip (up to 30 min), Edge, Windows, touch, dragging inside the small always-on-top window.

## Practical
- Play: npm run build, then open dist/index.html?mode=short in Chrome. Add &dev for "Finish trip" and "Start over".
- Local servers on the owner's Mac get stopped after a few minutes by something unknown. Use the file.
- Checks: npm run typecheck && npm test && npm run build
- The owner prefers short, plain language.
- Later ideas, only if testing supports them: story in any order, trips from other islands, calling the boat home.
