// Puts one bug at a time into the example game and counts how many the tool catches.
//   node test/planted-bugs.mjs check sim        (needs no Studio)
//   node test/planted-bugs.mjs play             (needs Roblox Studio)
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const CLI = fileURLToPath(new URL("../bin/roanything.mjs", import.meta.url));
const RECIPES = fileURLToPath(new URL("../skills/roanything/recipes/", import.meta.url));
const R = "src/shared/Rules.luau";
const S = "src/server/init.server.luau";
const C = "src/client/init.client.luau";
const B = "sim/game.luau";
const P = "src/server/Receipts.luau";
const SERVICES = 'local ReplicatedStorage = game:GetService("ReplicatedStorage")';

// [what is wrong, file, text to replace, replacement, words the output must contain, playtest to run]
const BUGS = {
	check: [
		["wrong property type", C, "status.TextScaled = true", 'status.TextScaled = "yes"', "FAIL types"],
		["misspelled property", C, "background.Name =", "background.Nmae =", "FAIL types"],
		["unused variable", S, "local TICK = 0.1", "local TICK = 0.1\nlocal unused = 1", "FAIL lint"],
		["syntax error", S, "local waited = 0", "local waited = = 0", "FAIL types"],
		["trusted client type", S, "player, cell: unknown", "player, cell: number", "unknown"],
		["server service on client", C, SERVICES, `${SERVICES}\nprint(game:GetService("ServerStorage"))`, "server-only"],
		["unprotected save", S, SERVICES, `${SERVICES}\ngame:GetService("DataStoreService"):GetDataStore("a"):SetAsync("k", 1)`, "pcall"],
		["receipt without memory", S, SERVICES, `${SERVICES}\ngame:GetService("MarketplaceService").ProcessReceipt = function()\n\treturn Enum.ProductPurchaseDecision.PurchaseGranted\nend`, "PurchaseId"],
		["no input check", R, "if cell ~= cell or cell % 1 ~= 0 or cell < 1 or cell > Rules.CELLS then", "if false then", "FAIL broken input"],
		["win never happens", R, "state.caught >= Rules.GOAL", "state.caught > Rules.GOAL + 5", "FAIL catching"],
		["purchase granted twice", P, "if not table.find(data.receipts, receipt.PurchaseId) then", "if true then", "FAIL the same purchase"],
		["purchase lost on failed save", P, "return deps.save(receipt.PlayerId)", "deps.save(receipt.PlayerId)\n\treturn true", "FAIL a failed save"],
		["old purchase forgotten", P, "table.insert(data.receipts, receipt.PurchaseId)", "table.insert(data.receipts, receipt.PurchaseId)\n\t\tif #data.receipts > 100 then\n\t\t\ttable.remove(data.receipts, 1)\n\t\tend", "FAIL an old purchase"],
		["full list grants anyway", P, "if #data.receipts >= Receipts.MOST then", "if false then", "FAIL a full list"],
	],
	sim: [
		["wrong taps are free", R, "MISS_COST = 0.6", "MISS_COST = -0.3", "too easy"],
		["time never runs out", R, "state.timeLeft -= seconds", "state.timeLeft -= 0", "never ends"],
		["far too fast", R, "LAST_WINDOW = 1.1", "LAST_WINDOW = 0.3", "too hard"],
		["far too slow", R, "LAST_WINDOW = 1.1", "LAST_WINDOW = 4", "too easy"],
		["one button wins", R, "if cell ~= state.target then", "if cell ~= state.target and cell ~= 13 then", "only taps the middle"],
		// Wins 37% of the first 500 rounds, but 35% of 5000: luck must not pass it
		["just outside the range", B, "win = { 0.2, 0.6 }", "win = { 0.36, 0.6 }", "unclear"],
		// Only round 300 has this seed after its start, so a bot that should never win must not stop after 150
		["a rare win", B, "Rules.step(state, SECONDS)", 'Rules.step(state, SECONDS)\n		if state.seed == 301 * 48271 then\n			state.phase = "won"\n		end', "too easy"],
		["misspelled status", B, "return state.phase", 'return if state.phase == "lost" then "lose" else state.phase', "status returned"],
		["missing win range", B, "win = { 0, 0.02 }", "win = { 0 }", "between 0 and 1"],
	],
	play: [
		["server error on tap", S, "	Rules.tap(seat.state, cell)", '	error("boom")', "boom", "one-player"],
		["late error after the last step", S, "		Rules.start(seat.state)", '		Rules.start(seat.state)\n		task.delay(2, error, "late boom")', "late boom", "phone-portrait"],
		["state never sent", S, "			stateEvent:FireClient(player, {", "			local _ = ({", "never saw", "one-player"],
		["client crash at start", C, 'gui.Parent = Players.LocalPlayer:WaitForChild("PlayerGui")', 'error("client boom")', "client boom", "one-player"],
		["a table crashes the server", S, "	Rules.tap(seat.state, cell)", '	if type(cell) == "table" then\n		error("table boom")\n	end\n	Rules.tap(seat.state, cell)', "table boom", "one-player"],
		["bad input crashes the server", S, "	Rules.tap(seat.state, cell)", "	Rules.tap(seat.state, (cell :: any) + 0)", "attempt to perform arithmetic", "one-player"],
		["chat covers the board", C, "field.Position = UDim2.fromScale(0.5, 0.98)", "StarterGui:SetCoreGuiEnabled(Enum.CoreGuiType.Chat, true)\nfield.AnchorPoint = Vector2.new(0, 1)\nfield.Position = UDim2.fromScale(0.02, 0.98)", "chat window", "one-player"],
		["button too small on phones", C, "play.Size = UDim2.fromOffset(220, 72)", "play.Size = UDim2.fromOffset(120, 24)", "too small", "phone"],
		["button off the screen", C, "play.Position = UDim2.fromScale(0.5, 0.55)", "play.Position = UDim2.fromScale(0.5, 1)", "off the screen", "phone"],
		["text over a button", C, "status.Position = UDim2.fromScale(0.5, 0.01)", "status.Position = UDim2.fromScale(0.5, 0.51)", "overlaps the button", "phone"],
		["one button on top of another", C, "play.Parent = gui", "play.Parent = gui\nlocal copy = play:Clone()\ncopy.Parent = gui", "Play and Play overlap", "phone"],
		["locked to landscape", "default.project.json", '"ScreenOrientation": "Sensor"', '"ScreenOrientation": "LandscapeSensor"', "instead of turning", "phone-portrait"],
		["breaks when someone leaves", S, "	seats[player] = nil", '	error("leave boom")', "leave boom", "two-players"],
		["one player's score goes to everyone", S, "			stateEvent:FireClient(player, {", "			stateEvent:FireAllClients({", "Play: it is not visible", "two-players"],
	],
};

const kinds = process.argv.slice(2);
if (kinds.length === 0 || kinds.some((kind) => !BUGS[kind])) {
	console.error("Usage: node test/planted-bugs.mjs check|sim|play ...");
	process.exit(2);
}
const base = mkdtempSync(join(tmpdir(), "roanything-bugs-"));
const cli = (cwd, ...args) => {
	const done = spawnSync(process.execPath, [CLI, ...args], { cwd, encoding: "utf8" });
	return { status: done.status, output: done.stdout + done.stderr };
};
let missed = 0;
let total = 0;
try {
	cli(base, "init", "game");
	const game = join(base, "game");
	copyFileSync(join(RECIPES, "Receipts.luau"), join(game, P));
	copyFileSync(join(RECIPES, "receipts.test.luau"), join(game, "tests", "receipts.luau"));
	for (const kind of kinds) {
		const clean = cli(game, kind);
		if (clean.status !== 0) throw new Error(`${kind} fails without any bug:\n${clean.output}`);
		if (kind === "sim" && !/^beginner +150 /m.test(clean.output)) throw new Error(`sim did not stop a clear bot early:\n${clean.output}`);
		console.log(`passes  ${kind}: no bug`);
		for (const [name, file, from, to, words, scenario] of BUGS[kind]) {
			const path = join(game, file);
			const original = readFileSync(path, "utf8");
			if (original.split(from).length !== 2) throw new Error(`"${name}" no longer matches ${file}`);
			writeFileSync(path, original.replace(from, () => to));
			const { status, output } = cli(game, kind, ...(scenario ? [scenario] : []));
			writeFileSync(path, original);
			const caught = status === 1 && output.includes(words);
			total++;
			if (!caught) missed++;
			console.log(`${caught ? "caught" : "MISSED"}  ${kind}: ${name}${caught ? "" : `\n${output}`}`);
		}
	}
} finally {
	rmSync(base, { recursive: true, force: true });
}
console.log(`${total - missed} of ${total} bugs caught`);
process.exitCode = missed === 0 ? 0 : 1;
