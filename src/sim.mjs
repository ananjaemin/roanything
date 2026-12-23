import { existsSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { fingerprint, openProject, OUT, parse, runLuau, saveResult } from "./project.mjs";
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

export async function sim(args) {
	const { options } = parse(args, { games: "number", seed: "number", bot: "text", fresh: "flag" });
	if (options.games && Number(options.games) < 100) throw new Error("--games needs at least 100 to say anything");
	if (Boolean(options.bot) !== Boolean(options.seed)) throw new Error("--bot and --seed go together");
	const { root } = openProject();
	if (!existsSync(join(root, "sim", "game.luau"))) throw new Error("No sim/game.luau. See the example made by: roblox-anything init");
	const tools = await ensureTools();

	if (options.bot) {
		const shown = runLuau(tools, root, "sim", ["1", "1", options.bot, options.seed], 120);
		console.log(shown.output);
		return shown.ok;
	}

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
	console.log(`${bots[0].games} games per bot, rounds ${firstSeed}-${firstSeed + bots[0].games - 1}${options.fresh ? " (fresh)" : ""}`);
	for (const bot of bots) {
		const seed = bot.verdict === "ok" ? null : exampleSeed(bot);
		if (seed) console.log(`See why: roblox-anything sim --bot "${bot.name}" --seed ${seed}`);
	}
	const ok = bots.every((bot) => bot.verdict === "ok");
	saveResult(root, "sim", tested, { ok, fresh: Boolean(options.fresh), bots });
	return ok;
}
