# Security

## What RoAnything runs and touches

- **`play/*.mjs` scripts run on your machine with your user permissions.** Only run playtests you wrote or reviewed.
- **`setup` downloads pinned tool binaries** (Rojo, Lune, luau-lsp, selene, StyLua and `globalTypes.d.luau`) from their official GitHub releases and verifies their SHA-256 checksums before unpacking.
- **`model` uploads generated 3D models to your Roblox account** (private to you) through Roblox Studio's built-in MCP server. No other command writes to your Roblox account, publishes games or spends Robux.
- **No passwords or login cookies.** RoAnything never asks for, reads or stores your Roblox password or `.ROBLOSECURITY` cookie.
- **`research` treats Roblox game names and descriptions as untrusted data**, strips control characters and never executes them.

## Reporting a vulnerability

If you find a security issue, please use GitHub's private vulnerability reporting on [ananjaemin/roanything/security/advisories/new](https://github.com/ananjaemin/roanything/security/advisories/new) instead of opening a public issue.

For bugs that are not security-sensitive, open a regular [GitHub issue](https://github.com/ananjaemin/roanything/issues).
