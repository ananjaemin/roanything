# Contributing

Bug reports, fixes and test cases are welcome.

## Setup

You need Node.js 22 or newer, and Roblox Studio if you are changing `play` or `model`.

```sh
git clone https://github.com/ananjaemin/roanything.git
cd roanything
npm link
roanything setup
```

## Checks

Run these before opening a pull request:

```sh
npm test                                # unit tests
npm run bugs                            # 23 planted bugs for check and sim
node test/planted-bugs.mjs play         # 14 planted bugs in Roblox Studio (when touching play/studio)
```

## Guidelines

- **Zero npm dependencies.** Keep the toolkit on Node.js built-ins.
- **Keep rules pure Luau.** Nothing under `template/src/shared/` should depend on Roblox services, so tests and bots run the exact same code players get.
- **Prove every fix.** If you fix a bug or add a check, add a test in `test/cli.test.mjs` or a planted bug in `test/planted-bugs.mjs`.
- **Keep pull requests focused.** One change per PR, passing CI on both Windows and macOS.
