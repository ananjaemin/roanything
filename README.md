# Roblox Anything

[한국어](README.ko.md)

Tell your coding agent what Roblox game you want. This toolkit gives it a way to build the game and **prove that it works**: code checks, bots that measure difficulty, and playtests in Roblox Studio with real clicks, touch, phone screens and several players.

It is free, runs on your own machine, and works with Claude Code, Codex and other agents that can run commands. There is no server and no account to create.

> Early version. Everything is tested on Windows 11. On macOS with Apple silicon, `check` and `sim` are tested automatically, but `play` has not been tried.

## Start

You need [Node.js](https://nodejs.org) 22 or newer. For playtests you also need [Roblox Studio](https://create.roblox.com).

```sh
git clone https://github.com/ananjaemin/roblox-anything.git
cd roblox-anything
npm link
cd ..

roblox-anything setup
roblox-anything init my-game
cd my-game
```

If Windows PowerShell refuses to run `npm` or `roblox-anything`, use the Command Prompt instead.

Open `my-game` in your coding agent and describe your game, for example: *"Make a 2-player game where one player holds the map and the other walks the maze."*

The new project contains a small working example (catch the firefly) and instructions for the agent.

## Commands

| Command | What it does |
|---|---|
| `init <folder>` | Creates a project with an example game and agent instructions |
| `setup` | Downloads the pinned Luau tools and looks for Roblox Studio |
| `check` | Format, lint, types, safety rules, rule tests, build. `--fix` formats the code |
| `sim` | Bots play hundreds of rounds in seconds, without Studio. Fails when a bot wins more or less often than you wanted |
| `play` | Opens the game in its own Studio window and runs your playtest scripts. Fails on any error in the game's log |
| `report` | Puts results and screenshots on one HTML page. Fails when something did not run, did not pass, or is older than the code |

Example output of `sim`:

```
bot                    wins   likely      wanted      seconds
does nothing             0%   0%-1%       0%-0%            7   ok
taps anywhere            0%   0%-1%       0%-2%            3   ok
beginner                37%   33%-41%     20%-60%         14   ok
practiced               90%   87%-92%     70%-98%         11   ok
only taps the middle     0%   0%-1%       0%-10%           1   ok
```

"Likely" is where the true win rate probably is, given the number of games. When a bot misses its range, `sim` names one round and `--bot` with `--seed` replays it step by step. `--fresh` uses rounds that were not used while tuning.

## Playtests

`play` uses the MCP server built into Roblox Studio. Turn it on once: log in to Studio, open the Assistant settings, then **MCP Servers**, and turn on **Studio as MCP server**. Studio may turn on data sharing for prompts at the same time. Check that setting if you do not want it.

A playtest is a short script in `play/`:

```js
export const players = 2;

export default async function ({ player, waitFor, expect }) {
	const caught = (number) =>
		player(number).client(`return game.Players.LocalPlayer.PlayerGui.Game:GetAttribute("Caught")`);

	await player(1).click("LocalPlayer.PlayerGui.Game.Play");
	await waitFor("player 1 starts at zero", async () => (await caught(1)) === 0);
	expect((await caught(2)) === 0, "player 2 has no points");
}
```

- `click`, `tap` and `key` act like a player. `client` and `server` read the game's state.
- `export const device = "iphone_13"` plays on a simulated phone, and `checkLayout()` finds buttons that are too small, overlapping, off the screen or under the chat window.
- With several players, `leave()` and `join()` test someone quitting or arriving late.
- `attackRemotes()` sends broken values and bursts to the server, as a cheater would.

The example project has scripts for one player, two players and a phone. All functions are listed in [SKILL.md](skills/roblox-anything/SKILL.md).

These scripts run on your computer with your permissions, like any test file. Only run ones you trust.

## What it cannot tell you

- Whether the game is fun. Let people play it.
- How it feels by touch on a real phone, or with many players at once.
- Whether the code is secure. The safety rules and `attackRemotes` catch common mistakes, not every one.
- Whether purchases work. Roblox's own purchase window cannot be clicked by a script.

It does not publish games, spend Robux or touch your account.

## Development

```sh
npm test                                # the tool itself
npm run bugs                            # plants bugs in the example game: are they caught?
node test/planted-bugs.mjs play         # the same in Roblox Studio
```

The tool has no npm dependencies. `setup` downloads [Rojo](https://github.com/rojo-rbx/rojo), [Lune](https://github.com/lune-org/lune), [luau-lsp](https://github.com/JohnnyMorganz/luau-lsp), [selene](https://github.com/Kampfkarren/selene) and [StyLua](https://github.com/JohnnyMorganz/StyLua) from their own GitHub releases into `~/.roblox-anything` and verifies their checksums. They keep their own licenses.

## License

[MIT](LICENSE). Games you make with it are yours, including the example code you build on.

Inspired by [Game-Anything](https://github.com/HKUDS/Game-Anything). No code from it is used. This is an independent project, not affiliated with or endorsed by Roblox Corporation.
