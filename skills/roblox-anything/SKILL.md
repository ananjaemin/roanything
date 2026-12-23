---
name: roblox-anything
description: Build or change a Roblox game in this project and prove it works. Use for any request to make, design, balance, test or fix a Roblox game here.
---

# Roblox Anything

Turn an idea into a small Roblox game, then prove it works with real runs. Reading the code is not proof.

## Order of work

1. **Agree on the game.** In a few lines: what the player does every few seconds, how a round is won and lost, how long it takes, how many players, and what is different from similar games. Look for similar Roblox games first. Do not copy names, characters, art or a whole rule set. Ask only what changes the game; choose the rest yourself.
2. **Rules first.** Write them in `src/shared` as plain Luau: no `game`, services, `Random` or `task`. Keep state in a table, pass time and seeds in. This is what lets bots and tests play the real rules.
3. **Tests.** In `tests/*.luau`: winning, losing, same seed gives same result, and broken input changes nothing.
4. **Bots.** In `sim/game.luau`: a bot that does nothing, one that acts at random, a beginner and a practiced player. Choose the wanted win rates before you look at the results. Doing nothing and random play should almost never win. If better play does not win more often, fix the rules, not the ranges.
5. **Server, then client.** The server owns the state. The client draws it and sends input.
6. **Playtest.** In `play/*.mjs`: start, a few real actions by click or key, an ending, and a second round.
7. **Report**, then have a person play.

Start with the smallest version that can be fun. Add saving, purchases and more content only after people want another round.

## Commands

Run them in the project folder. Each one exits with an error when something is wrong.

| Command | When |
|---|---|
| `roblox-anything check --fix` | After every change. Formats `src`, then runs lint, types, safety rules, tests and the build |
| `roblox-anything sim` | After changing rules or numbers. `--games 2000` for steadier numbers |
| `roblox-anything play` | After changing server, client or interface. Opens its own Studio window and closes it afterwards |
| `roblox-anything report` | At the end. Writes `.roblox-anything/report.html` and marks results older than the code |

Look at the screenshots in `.roblox-anything/shots` yourself. A passing run can still look bad: text over the board, glare, things too dark or too small.

## Playtest scripts

A file exports one async function that receives:

- `client(code)`, `server(code)`: run Luau there and get the returned text. Use `return tostring(...)`.
- `click(path)`: a real mouse click, for example `click("LocalPlayer.PlayerGui.Game.Play")`.
- `key("W", ms)`: hold a key.
- `waitFor(description, test, seconds)`, `expect(condition, description)`, `wait(seconds)`, `shot(name)`.

Use clicks and keys for what players do. Use `server` and `client` to read state or set up a situation, not to skip the thing you are testing. Any error in the game's own log fails the run.

Each call into Studio takes a moment, so timed games need a slower clock. The example reads a `TimeScale` attribute in Studio only.

## Roblox rules that matter

- Treat every remote argument as `unknown`: check type, range, whole numbers and NaN. Limit how often each player can send.
- Never let the client decide score, rewards or purchases.
- Unreliable remote events drop payloads over roughly 1000 bytes. Send large state in parts or as a `buffer`.
- The default chat window covers the top left and swallows clicks there. Keep controls away from it or turn it off. The top bar covers the first 58 pixels.
- Make buttons large enough for thumbs and usable without a keyboard. Many players are on phones.
- Do not add paid random items or sell advantages unless the user asks for it.

## Limits

- Do not publish, spend Robux, buy ads, or change account or Studio settings unless the user asks for that action.
- Never ask for or store a Roblox password or login cookie.
- Say what was not tested. These tools cannot tell whether a game is fun, how it feels on a real phone, or how it behaves with many players.
