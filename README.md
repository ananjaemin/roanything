# Roblox Anything

[한국어](README.ko.md)

Tell your coding agent what Roblox game you want. This toolkit gives it a way to build the game and **prove that it works**: code checks, bots that measure difficulty, and playtests with real clicks in Roblox Studio.

It is free, runs on your own machine, and works with Claude Code, Codex and other agents that can run commands. There is no server and no account to create.

> Early version. Tested on Windows 11. macOS on Apple silicon is set up in the code but has not been tried.

## Start

You need [Node.js](https://nodejs.org) 22 or newer. For playtests you also need [Roblox Studio](https://create.roblox.com).

```sh
git clone https://github.com/ananjaemin/roblox-anything.git
cd roblox-anything
npm link

roblox-anything setup
roblox-anything init my-game
cd my-game
```

Open `my-game` in your coding agent and describe your game, for example: *"Make a 2-player game where one player holds the map and the other walks the maze."*

The new project contains a small working example (catch the firefly) and instructions for the agent.

## Commands

| Command | What it does |
|---|---|
| `init <folder>` | Creates a project with an example game and agent instructions |
| `setup` | Downloads the pinned Luau tools and looks for Roblox Studio |
| `check` | Format, lint, types, safety rules, rule tests, build. `--fix` formats the code |
| `sim` | Bots play hundreds of rounds in seconds, without Studio. Fails when a bot wins more or less often than you wanted |
| `play` | Opens the game in its own Studio window, runs your playtest script with real clicks and keys, takes screenshots, and fails on any error in the game's log |
| `report` | Puts the results and screenshots on one HTML page and marks results that are older than the code |

Example output of `sim`:

```
500 games per bot
bot             wins   wanted      seconds
does nothing      0%   0%-0%            7   ok
taps anywhere     0%   0%-2%            3   ok
beginner         37%   20%-60%         14   ok
practiced        90%   70%-98%         11   ok
```

## Playtests

`play` uses the MCP server built into Roblox Studio. Turn it on once: log in to Studio, open the Assistant settings, then **MCP Servers**, and turn on **Studio as MCP server**. Studio may turn on data sharing for prompts at the same time. Check that setting if you do not want it.

A playtest is a short script in `play/`:

```js
export default async function ({ client, click, waitFor, shot }) {
	await click("LocalPlayer.PlayerGui.Game.Play");
	await waitFor("round started", async () =>
		(await client(`return game.Players.LocalPlayer.PlayerGui.Game:GetAttribute("Phase")`)).includes("playing"));
	await shot("playing");
}
```

These scripts run on your computer with your permissions, like any test file. Only run ones you trust.

## What it cannot tell you

- Whether the game is fun. Let people play it.
- How it feels by touch on a real phone, or with many players at once.
- Whether the code is secure. The safety rules catch common mistakes, not every one.

It does not publish games, spend Robux or touch your account.

## Development

```sh
npm test
```

The tool has no npm dependencies. `setup` downloads [Rojo](https://github.com/rojo-rbx/rojo), [Lune](https://github.com/lune-org/lune), [luau-lsp](https://github.com/JohnnyMorganz/luau-lsp), [selene](https://github.com/Kampfkarren/selene) and [StyLua](https://github.com/JohnnyMorganz/StyLua) from their own GitHub releases into `~/.roblox-anything` and verifies their checksums. They keep their own licenses.

## License

[MIT](LICENSE). Games you make with it are yours, including the example code you build on.

Inspired by [Game-Anything](https://github.com/HKUDS/Game-Anything). No code from it is used. This is an independent project, not affiliated with or endorsed by Roblox Corporation.
