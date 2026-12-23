# Roblox game project

Use the `roblox-anything` skill in `.agents/skills/roblox-anything/SKILL.md` (Claude Code: `.claude/skills/`).

- `src/shared`: game rules in plain Luau. No Roblox services, so bots and tests can run them.
- `src/server`: owns the game state and validates everything players send.
- `src/client`: draws the state and sends input.
- `tests/`, `sim/`, `play/`: rule tests, bot games, Studio playtests.

The example game (catch the firefly) is there to be replaced. Delete this line when it is gone.
