# Plan: mapmaker prototype

**Question:** after an hour of their own work, do people remember the clue and want the answer?

**Done when:** one build runs a 5-minute opening and then a workday of long trips, survives being closed, stays on top in Chrome/Edge, and gives a results text.

## Phases
1. Rules and story as plain data, with automatic playthroughs
2. Paper map: coastlines that ink themselves, fog, boat, smoke
3. Pop-out window, saving, results text
4. Play it through in a real browser, both modes
5. (owner) Put it online, 2 watched testers, then 5 workday testers: docs/test-day.md

## Risks
| Risk | What we do |
|---|---|
| People forget the clue while working | This is what the test measures. Marks stay on the map; clicking one shows its log |
| Hidden tabs slow down timers | Trips use clock time, never counted ticks |
| Always-on-top is Chrome/Edge only | Choose testers who use those; elsewhere it runs in a tab |
| Nobody works out the pebbles | A wrong guess costs one trip and never blocks |
| Testers find the story in the public repository | Never send them the repository link |
