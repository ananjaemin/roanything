import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fingerprint, openProject, OUT, parse, projectFiles, runLuau, saveResult } from "./project.mjs";
import { ensureTools } from "./tools.mjs";

export const percent = (value) => `${Math.round(value * 100)}%`;

// 95% Wilson interval: where the true win rate probably is, given this many games
export function interval(wins, games) {
	const z = 1.96;
	const rate = wins / games;
	const spread = z * Math.sqrt((rate * (1 - rate)) / games + (z * z) / (4 * games * games));
	const middle = rate + (z * z) / (2 * games);
	const scale = 1 + (z * z) / games;
	return [Math.max(0, (middle - spread) / scale), Math.min(1, (middle + spread) / scale)];
}

export function judge({ wins, games, stalled, low, high }) {
	if (stalled > 0) return "never ends";
	const rate = wins / games;
	if (rate >= low && rate <= high) return "ok";
	const [least, most] = interval(wins, games);
	if (least <= high && most >= low) return "unclear, use more --games";
	return rate < low ? "too hard" : "too easy";
}

// The round worth looking at: a surprising win when it is too easy, a loss when it is too hard
function exampleSeed(bot) {
	if (bot.stalled > 0) return bot.stalledSeed;
	return bot.wins / bot.games > bot.high ? bot.wonSeed : bot.lostSeed;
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

// Plays a copy of the rules in which one number is different
function playWith(tools, root, name, value, games) {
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
	const done = runLuau(tools, copy, "sim", [games, "1"], 1800);
	if (!done.ok) throw new Error(done.output);
	const { bots } = JSON.parse(readFileSync(join(copy, OUT, "sim-output.json"), "utf8"));
	rmSync(copy, { recursive: true, force: true });
	return bots;
}

function compare(tools, root, text, games) {
	const [, name, values] = text.match(/^([A-Za-z_]\w*)=(-?[\d.]+(?:,-?[\d.]+)*)$/) ?? [];
	if (!name) throw new Error("--try needs NAME=1,2,3");
	for (const value of values.split(",")) {
		const bots = playWith(tools, root, name, value, games);
		console.log(`${name}=${value}  ${bots.map((bot) => `${bot.name} ${percent(bot.wins / bot.games)}${judge(bot) === "ok" ? "" : "!"}`).join(", ")}`);
	}
	console.log("! is outside the wanted range. Nothing was changed or saved: edit the number, then run sim again.");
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
		const shown = runLuau(tools, root, "sim", ["1", "1", options.bot, options.seed], 120);
		console.log(shown.output);
		return shown.ok;
	}

	if (options.try) return compare(tools, root, options.try, options.games ?? "default");

	const tested = fingerprint(root, "sim");
	const output = join(root, OUT, "sim-output.json");
	rmSync(output, { force: true });
	const firstSeed = options.fresh ? 1_000_000 + Math.floor(Math.random() * 1_000_000_000) : 1;
	const done = runLuau(tools, root, "sim", [options.games ?? "default", String(firstSeed)], 1800);
	if (done.output) console.log(done.output);
	if (!done.ok) {
		saveResult(root, "sim", tested, { ok: false, error: done.output, bots: [] });
		return false;
	}

	const bots = JSON.parse(readFileSync(output, "utf8")).bots.map((bot) => ({ ...bot, verdict: judge(bot) }));
	const width = Math.max(...bots.map((bot) => bot.name.length));
	console.log(`${"bot".padEnd(width)}   wins   likely      wanted      seconds`);
	for (const bot of bots) {
		const [least, most] = interval(bot.wins, bot.games).map(percent);
		const wanted = `${percent(bot.low)}-${percent(bot.high)}`;
		console.log(
			`${bot.name.padEnd(width)}   ${percent(bot.wins / bot.games).padStart(4)}   ${`${least}-${most}`.padEnd(9)}   ${wanted.padEnd(9)}   ${bot.seconds.toFixed(0).padStart(6)}   ${bot.verdict}`,
		);
	}
	for (const { name, games, endings } of bots.filter((bot) => bot.endings)) {
		const most = Object.entries(endings).sort((a, b) => b[1] - a[1]).slice(0, 6);
		console.log(`How it ended for "${name}": ${most.map(([ending, times]) => `${ending} ${percent(times / games)}`).join(", ")}`);
	}
	console.log(`${bots[0].games} games per bot, rounds ${firstSeed}-${firstSeed + bots[0].games - 1}${options.fresh ? " (fresh)" : ""}`);
	for (const bot of bots) {
		const seed = bot.verdict === "ok" ? null : exampleSeed(bot);
		if (seed) console.log(`See why: roanything sim --bot "${bot.name}" --seed ${seed}`);
	}
	const ok = bots.every((bot) => bot.verdict === "ok");
	saveResult(root, "sim", tested, { ok, fresh: Boolean(options.fresh), bots });
	return ok;
}
