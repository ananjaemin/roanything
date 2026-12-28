import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fingerprint, openProject, OUT, parse, projectFiles, runLuau, saveResult } from "./project.mjs";
import { ensureTools } from "./tools.mjs";

export const percent = (value) => `${Math.round(value * 100)}%`;

// A bot stops after this many games when its verdict is clear. The last look is always at all games that were asked for.
export const LOOKS = [150, 500];
// Chance that luck alone moves one end of the likely range past the true win rate. Three looks make it 5%.
const LUCK = 0.05 / 3;

// Chance of at most this many wins when this is the true win rate
function atMost(wins, games, rate) {
	let log = games * Math.log1p(-rate);
	let sum = Math.exp(log);
	for (let i = 1; i <= wins; i++) {
		log += Math.log(((games - i + 1) * rate) / (i * (1 - rate)));
		sum += Math.exp(log);
	}
	return sum;
}

// The highest win rate that still explains so few wins
function highest(wins, games) {
	let [low, high] = [wins / games, 1];
	for (let i = 0; i < 30 && low < 1; i++) {
		const middle = (low + high) / 2;
		if (atMost(wins, games, middle) > LUCK) low = middle;
		else high = middle;
	}
	return high;
}

// Where the true win rate probably is, given this many games (exact binomial, Clopper-Pearson)
const interval = (wins, games) => [1 - highest(games - wins, games), highest(wins, games)];

// The same for people. Rounded outwards, so that it never looks inside the wanted range when it is not.
export function likely({ wins, games }) {
	const [least, most] = interval(wins, games);
	return [`${Math.floor(least * 100)}%`, `${Math.ceil(most * 100)}%`];
}

// "ok" needs the whole likely range inside the wanted one. A win rate of 18% where 20-60% is wanted passes less than once
// in 200 runs, and still only about 2% of the time in ten --fresh runs, so nothing has to count the runs.
export function judge({ wins, games, stalled, low, high }, last = true) {
	if (stalled > 0) return "never ends";
	const [least, most] = interval(wins, games);
	if (least >= low && most <= high) return "ok";
	if (most < low) return "too hard";
	if (least > high) return "too easy";
	// No number of games proves exactly 0% or 100%. Not one game that went the other way has to be enough.
	if (last && ((high === 0 && wins === 0) || (low === 1 && wins === games))) return "ok";
	return "unclear";
}

// What to do about bots without a verdict. Nothing when another bot failed: that has to be fixed first.
function nextStep(bots, fresh) {
	const unclear = bots.filter((bot) => bot.verdict === "unclear");
	if (unclear.length === 0 || bots.some((bot) => bot.verdict !== "ok" && bot.verdict !== "unclear")) return undefined;
	const names = unclear.map((bot) => `"${bot.name}"`).join(", ");
	return unclear[0].games < 2000
		? `Cannot tell yet for ${names}: too close to the edge of the wanted range. Next: roanything sim --games 2000${fresh ? " --fresh" : ""}`
		: `Still cannot tell for ${names} after ${unclear[0].games} games. Next: change a number to move the win rate away from the edge, or widen the wanted range`;
}

// The round worth looking at: a surprising win when it is too easy, a loss when it is too hard
function exampleSeed(bot) {
	if (bot.stalled > 0) return bot.stalledSeed;
	return bot.verdict === "too easy" ? bot.wonSeed : bot.lostSeed;
}

// Writes another value for one number and counts how often it was found
export function swap(source, name, value) {
	const number = new RegExp(`(?<![\\w.]|\\w\\.)((?:Rules\\.)?${name}\\s*(?::\\s*number\\s*)?=\\s*)-?[\\d.][\\w.]*`, "g");
	let times = 0;
	const changed = source.replace(number, (_, before) => {
		times++;
		return before + value;
	});
	return { changed, times };
}

// Plays until each bot has a clear verdict or has used all games. Later looks play the first games again, which gives the
// same results and leaves nothing to add up.
function playGames(tools, root, games = "default", firstSeed = 1, print = () => {}) {
	const output = join(root, OUT, "sim-output.json");
	let bots = [];
	for (const look of [...LOOKS, 1e9]) {
		const open = bots.filter((bot) => bot.verdict === "unclear").map((bot) => bot.name);
		rmSync(output, { force: true });
		const done = runLuau(tools, root, "sim", [games, firstSeed, look, ...open].map(String), 1800);
		if (!done.ok) throw new Error(done.output);
		if (done.output) print(done.output);
		const { most, bots: played } = JSON.parse(readFileSync(output, "utf8"));
		const now = new Map(played.map((bot) => [bot.name, { ...bot, verdict: judge(bot, look >= most) }]));
		bots = open.length > 0 ? bots.map((bot) => now.get(bot.name) ?? bot) : [...now.values()];
		if (look >= most || bots.every((bot) => bot.verdict !== "unclear")) break;
	}
	return bots;
}

// Plays a copy of the rules in which one number is different
function playWith(tools, root, name, value, games, firstSeed) {
	const copy = join(root, OUT, "try");
	rmSync(copy, { recursive: true, force: true });
	mkdirSync(join(copy, OUT), { recursive: true });
	for (const part of ["src/shared", "sim", ".luaurc"]) if (existsSync(join(root, part))) cpSync(join(root, part), join(copy, part), { recursive: true });
	let found = 0;
	for (const file of ["src/shared", "sim"].flatMap((folder) => projectFiles(copy, folder)).filter((path) => path.endsWith(".luau"))) {
		const { changed, times } = swap(readFileSync(join(copy, file), "utf8"), name, value);
		if (times > 0) writeFileSync(join(copy, file), changed);
		found += times;
	}
	if (found !== 1) throw new Error(`--try needs exactly one "${name} = number" in src/shared or sim, but found ${found}`);
	const bots = playGames(tools, copy, games, firstSeed);
	rmSync(copy, { recursive: true, force: true });
	return bots;
}

function compare(tools, root, text, games, firstSeed) {
	const [, name, values] = text.match(/^([A-Za-z_]\w*)=(-?[\d.]+(?:,-?[\d.]+)*)$/) ?? [];
	if (!name) throw new Error("--try needs NAME=1,2,3");
	for (const value of values.split(",")) {
		const bots = playWith(tools, root, name, value, games, firstSeed);
		console.log(`${name}=${value}  ${bots.map((bot) => `${bot.name} ${percent(bot.wins / bot.games)}${{ ok: "", unclear: "?" }[bot.verdict] ?? "!"}`).join(", ")}`);
	}
	console.log("! misses the wanted range or never ends, ? is too close to its edge to tell without more --games. Nothing was changed or saved: edit the number, then run sim again.");
	return true;
}

export async function sim(args) {
	const { options } = parse(args, { games: "number", seed: "number", bot: "text", fresh: "flag", try: "text" });
	if (options.games && Number(options.games) < 100) throw new Error("--games needs at least 100 to say anything");
	if (Boolean(options.bot) !== Boolean(options.seed)) throw new Error("--bot and --seed go together");
	const { root } = openProject();
	if (!existsSync(join(root, "sim", "game.luau"))) throw new Error("No sim/game.luau. See the example made by: roanything init");
	const tools = await ensureTools();

	if (options.bot) {
		const shown = runLuau(tools, root, "sim", ["show", options.bot, options.seed], 120);
		console.log(shown.output);
		return shown.ok;
	}

	const firstSeed = options.fresh ? 1_000_000 + Math.floor(Math.random() * 1_000_000_000) : 1;
	if (options.try) return compare(tools, root, options.try, options.games, firstSeed);

	const tested = fingerprint(root, "sim");
	let bots;
	try {
		bots = playGames(tools, root, options.games, firstSeed, console.log);
	} catch (error) {
		console.log(error.message);
		saveResult(root, "sim", tested, { ok: false, error: error.message, bots: [] });
		return false;
	}

	const width = Math.max(...bots.map((bot) => bot.name.length));
	console.log(`${"bot".padEnd(width)}   games   wins   likely      wanted      seconds`);
	for (const bot of bots) {
		const wanted = `${percent(bot.low)}-${percent(bot.high)}`;
		console.log(
			`${bot.name.padEnd(width)}   ${String(bot.games).padStart(5)}   ${percent(bot.wins / bot.games).padStart(4)}   ${likely(bot).join("-").padEnd(9)}   ${wanted.padEnd(9)}   ${bot.seconds.toFixed(0).padStart(6)}   ${bot.verdict}`,
		);
	}
	for (const { name, games, endings } of bots.filter((bot) => bot.endings)) {
		const most = Object.entries(endings).sort((a, b) => b[1] - a[1]).slice(0, 6);
		console.log(`How it ended for "${name}": ${most.map(([ending, times]) => `${ending} ${percent(times / games)}`).join(", ")}`);
	}
	console.log(`Rounds ${firstSeed}-${firstSeed + Math.max(...bots.map((bot) => bot.games)) - 1}${options.fresh ? " (fresh)" : ""}. A bot stops early when its verdict is clear.`);
	for (const bot of bots) {
		const seed = bot.verdict === "ok" || bot.verdict === "unclear" ? null : exampleSeed(bot);
		if (seed) console.log(`See why: roanything sim --bot "${bot.name}" --seed ${seed}`);
	}
	const ok = bots.every((bot) => bot.verdict === "ok");
	const next = nextStep(bots, options.fresh);
	if (next) console.log(next);
	saveResult(root, "sim", tested, { ok, fresh: Boolean(options.fresh), next, bots });
	return ok;
}
