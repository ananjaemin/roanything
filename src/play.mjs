import { existsSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import { basename, join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { pathToFileURL } from "node:url";
import { fingerprint, loadResult, openProject, OUT, parse, projectFiles, run, saveResult } from "./project.mjs";
import { createStage, script } from "./stage.mjs";
import { Studio } from "./studio.mjs";
import { ensureTools } from "./tools.mjs";

const ORIENTATIONS = { portrait: "Portrait", landscape: "LandscapeRight" };

async function loadScenario(root, file) {
	const { default: script, players = 1, device, orientation, language, ...rest } = await import(pathToFileURL(join(root, file)).href);
	if (Object.keys(rest).length > 0) throw new Error(`${file}: unknown setting ${Object.keys(rest)[0]}. Use players, device, orientation or language.`);
	if (typeof script !== "function") throw new Error(`${file} must export a default function`);
	if (!Number.isInteger(players) || players < 1 || players > 8) throw new Error(`${file}: players must be 1 to 8`);
	if (device && players > 1) throw new Error(`${file}: device works with one player only`);
	if (orientation && !device) throw new Error(`${file}: orientation needs a device`);
	if (orientation && !Object.hasOwn(ORIENTATIONS, orientation)) throw new Error(`${file}: orientation must be portrait or landscape`);
	if (language && typeof language !== "string") throw new Error(`${file}: language must be a locale such as "en-us"`);
	return { name: basename(file, ".mjs"), script, players, device, orientation: orientation ?? "landscape", asked: orientation !== undefined, language };
}

async function runScenario(studio, scenario, shots, first, loose) {
	const problems = [];
	let warnings = [];
	let session;
	let stage;
	try {
		if (scenario.device) await studio.setDevice(scenario.device, ORIENTATIONS[scenario.orientation], scenario.asked);
		else await studio.restoreDevice();
		// Studio does not let a script choose the test language, so the game reads it from here.
		await studio.luau(studio.edit, "Edit", `workspace:SetAttribute("Language", ${JSON.stringify(scenario.language) ?? "nil"})`);
		session = await studio.start(scenario.players);
		if (first && (await studio.luau(session.clients[0], "Client", script("unfold")))) {
			// The game did this, or an earlier playtest. Starting again shows which.
			await studio.stop(session);
			session = undefined;
			session = await studio.start(scenario.players);
		}
		if (scenario.device) await studio.expectOrientation(scenario.orientation);
		stage = createStage(studio, session, scenario.name, shots);
		await stage.watchLog();
		try {
			await scenario.script(stage.api);
			if (stage.counts.checks === 0) problems.push("The script checked nothing. Use waitFor, expect or checkLayout.");
		} catch (error) {
			problems.push(error.message, ...(await stage.describeFailure()));
		}
		const log = await stage.readLog();
		problems.push(...log.errors);
		warnings = log.warnings;
	} catch (error) {
		problems.push(error.message);
	}
	try {
		if (session) await studio.stop(session);
	} catch (error) {
		problems.push(`Could not stop the playtest: ${error.message}`);
	}
	problems.push(...loose.splice(0).map((error) => `A step was not awaited and failed: ${error?.message ?? error}`));
	return { name: scenario.name, ok: problems.length === 0, log: stage?.log ?? [], problems, warnings };
}

export async function play(args) {
	const { options, words } = parse(args, { keep: "flag" }, Infinity);
	const { root, name } = openProject();
	const files = projectFiles(root, "play").filter((file) => /^play\/[^/]+\.mjs$/.test(file));
	const wanted = files.filter((file) => words.length === 0 || words.includes(basename(file, ".mjs")));
	const unknown = words.find((word) => !files.includes(`play/${word}.mjs`));
	if (unknown || wanted.length === 0) throw new Error(unknown ? `No play/${unknown}.mjs` : "No play/*.mjs files");
	const scenarios = [];
	for (const file of wanted) scenarios.push(await loadScenario(root, file));
	const tools = await ensureTools();

	const tested = fingerprint(root, "play");
	// Running a few scripts again keeps the results of the others, as long as nothing has changed since.
	const last = loadResult(root, "play");
	const others = (name) => !scenarios.some((scenario) => scenario.name === name);
	const kept = last?.fingerprint === tested ? last.scenarios.filter((result) => others(result.name)) : [];
	const shots = kept.length > 0 ? last.shots.filter((shot) => others(shot.scenario) && existsSync(join(root, OUT, "shots", shot.file))) : [];
	mkdirSync(join(root, OUT, "shots"), { recursive: true });
	for (const file of readdirSync(join(root, OUT, "shots"))) {
		if (!shots.some((shot) => shot.file === file)) rmSync(join(root, OUT, "shots", file), { recursive: true });
	}
	rmSync(join(root, OUT, "results", "play.json"), { force: true });
	for (const old of readdirSync(join(root, OUT)).filter((file) => /-play-\d+\.rbxl(\.lock)?$/.test(file))) {
		try {
			rmSync(join(root, OUT, old)); // from a run that was killed
		} catch {
			// still open in Studio after "play --keep"
		}
	}
	const place = join(root, OUT, `${name}-play-${Date.now()}.rbxl`);
	const built = run(tools.rojo, ["build", "default.project.json", "-o", place], root);
	if (!built.ok) throw new Error(built.output);

	const studio = new Studio(place);
	// Ctrl+C must not leave Studio windows behind.
	const interrupted = async () => {
		console.error("\nStopped");
		await Promise.race([studio.restoreDevice().catch(() => {}), sleep(5000)]);
		studio.close();
		process.exit(1);
	};
	const events = ["SIGINT", "SIGTERM"];
	for (const event of events) process.once(event, interrupted);
	// Steps that a script did not await fail on their own, some only when Studio closes. They must not end the run.
	const loose = [];
	process.on("unhandledRejection", (error) => loose.push(error));

	const results = [];
	try {
		console.log("Opening Studio");
		await studio.open(options.keep);
		for (const scenario of scenarios) {
			console.log(`     --- ${scenario.name}`);
			const result = await runScenario(studio, scenario, shots, results.length === 0, loose);
			results.push(result);
			console.log(`${result.ok ? "ok  " : "FAIL"} ${result.name}`);
			for (const problem of result.problems) console.log(problem.replace(/^/gm, "     "));
			for (const warning of result.warnings) console.log(`     warning ${warning}`);
		}
		await studio.restoreDevice();
	} finally {
		studio.close(options.keep);
		if (options.keep) console.log(`Studio left open with ${basename(place)}`);
		for (const event of events) process.off(event, interrupted);
	}
	if (kept.length > 0) console.log(`Kept from the last run: ${kept.map((result) => `${result.name} (${result.ok ? "ok" : "failed"})`).join(", ")}`);
	const all = [...kept, ...results].sort((a, b) => a.name.localeCompare(b.name));
	const skipped = files.map((file) => basename(file, ".mjs")).filter((name) => !all.some((result) => result.name === name));
	saveResult(root, "play", tested, { ok: all.every((result) => result.ok), scenarios: all, shots, skipped });
	return results.every((result) => result.ok);
}
