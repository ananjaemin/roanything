import { copyFileSync, existsSync, readFileSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { openProject, option, OUT, run, saveResult } from "./project.mjs";
import { ensureTools } from "./tools.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const percent = (value) => `${Math.round(value * 100)}%`;

export function judge(bot) {
	if (bot.stalled > 0) return `${bot.stalled} games never ended`;
	if (bot.winRate < bot.low) return "too hard";
	if (bot.winRate > bot.high) return "too easy";
	return "ok";
}

export async function sim(args) {
	const { root } = openProject();
	if (!existsSync(join(root, "sim", "game.luau"))) throw new Error("No sim/game.luau. See the example made by: roblox-anything init");
	const games = option(args, "--games");
	if (args.includes("--games") && !/^[1-9]\d*$/.test(games ?? "")) throw new Error("--games needs a whole number above 0");
	const tools = await ensureTools();

	const output = join(root, OUT, "sim-output.json");
	rmSync(output, { force: true });
	copyFileSync(join(HERE, "sim.luau"), join(root, OUT, "sim.luau"));
	const done = run(tools.lune, ["run", `${OUT}/sim.luau`, ...(games ? [games] : [])], root);
	if (done.output) console.log(done.output);
	if (!done.ok) {
		saveResult(root, "sim", { ok: false, error: done.output, bots: [] });
		return false;
	}

	const data = JSON.parse(readFileSync(output, "utf8"));
	const bots = data.bots.map((bot) => ({ ...bot, verdict: judge(bot) }));
	const width = Math.max(...bots.map((bot) => bot.name.length), 3);
	console.log(`${data.games} games per bot\n${"bot".padEnd(width)}   wins   wanted      seconds`);
	for (const bot of bots) {
		const wanted = `${percent(bot.low)}-${percent(bot.high)}`;
		console.log(`${bot.name.padEnd(width)}   ${percent(bot.winRate).padStart(4)}   ${wanted.padEnd(9)}   ${bot.seconds.toFixed(0).padStart(6)}   ${bot.verdict}`);
	}
	const ok = bots.every((bot) => bot.verdict === "ok");
	saveResult(root, "sim", { ok, games: data.games, bots });
	return ok;
}
