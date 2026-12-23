import { spawn } from "node:child_process";
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { pathToFileURL } from "node:url";
import { StudioMcp } from "./mcp.mjs";
import { listFiles, openProject, OUT, run, saveResult } from "./project.mjs";
import { ensureTools, findStudio } from "./tools.mjs";

const TURN_ON = `Studio opened, but its MCP server did not list it. In Roblox Studio:
  1. Log in.
  2. Open Assistant, then its settings, then MCP Servers, and turn on "Studio as MCP server".
  3. Turning that on may also turn on data sharing for prompts. Check that setting if you do not want it.
Then run this again.`;

// Studio draws nothing while the display is asleep, so screenshots and rendering would hang.
function wakeDisplay() {
	if (process.platform === "darwin") return run("/usr/bin/caffeinate", ["-u", "-t", "1"]);
	const script = `$m = Add-Type -PassThru -Name Mouse -Namespace Wake -MemberDefinition '[DllImport("user32.dll")] public static extern void mouse_event(uint f, int x, int y, uint d, System.UIntPtr e);'
$m::mouse_event(1, 1, 0, 0, [UIntPtr]::Zero); $m::mouse_event(1, -1, 0, 0, [UIntPtr]::Zero)`;
	return run("powershell.exe", ["-NoProfile", "-EncodedCommand", Buffer.from(script, "utf16le").toString("base64")]);
}

async function waitForStudio(mcp, file) {
	for (let second = 0; second < 120; second++) {
		const { studios = [] } = JSON.parse((await mcp.call("list_roblox_studios")).text);
		const found = studios.find((studio) => studio.file === file);
		if (found) return found.id;
		await sleep(1000);
	}
	throw new Error(TURN_ON);
}

// What a play/*.mjs file receives. Each action is written to the log, so a failure shows what led to it.
function createStage(mcp, studio_id, shots, scenario, log) {
	const luau = async (datamodel_type, code) => (await mcp.call("execute_luau", { studio_id, datamodel_type, code })).text.trim();
	const act = (text) => {
		log.push(text);
		console.log(`     ${text}`);
	};
	const stage = {
		client: (code) => luau("Client", code),
		server: (code) => luau("Server", code),
		wait: (seconds) => sleep(seconds * 1000),
		async waitFor(what, test, seconds = 10) {
			const end = Date.now() + seconds * 1000;
			do {
				if (await test()) return act(`saw: ${what}`);
				await sleep(250);
			} while (Date.now() < end);
			throw new Error(`Waited ${seconds}s but never saw: ${what}`);
		},
		expect(condition, what) {
			if (!condition) throw new Error(`Expected: ${what}`);
			act(`ok: ${what}`);
		},
		async click(instance_path) {
			act(`click ${instance_path}`);
			await mcp.call("user_mouse_input", {
				studio_id,
				datamodel_type: "Client",
				actions: [
					{ action: "moveTo", instance_path },
					{ action: "wait", wait_time_ms: 100 },
					{ action: "mouseButtonClick", mouse_button: "left" },
				],
			});
		},
		async key(key_code, ms = 100) {
			act(`key ${key_code} ${ms}ms`);
			await mcp.call("user_keyboard_input", {
				studio_id,
				datamodel_type: "Client",
				actions: [
					{ action: "keyDown", key_code },
					{ action: "wait", wait_time_ms: ms },
					{ action: "keyUp", key_code },
				],
			});
		},
		async shot(name) {
			const { image } = await mcp.call("screen_capture", {
				studio_id,
				datamodel_type: "Client",
				capture_id: `ScreenCapture_${shots.length + 1}`,
			});
			if (!image) throw new Error("Studio returned no screenshot");
			const file = `${scenario}-${name}`.replace(/[^\w-]+/g, "-") + (image.mimeType === "image/png" ? ".png" : ".jpg");
			writeFileSync(join(OUT, "shots", file), Buffer.from(image.data, "base64"));
			shots.push({ name: `${scenario}: ${name}`, file });
			act(`screenshot ${file}`);
		},
	};
	return stage;
}

// Errors from the game itself, on either side, fail the run even when the scenario passed.
async function gameErrors(stage) {
	const code = `local out = {}
for _, entry in game:GetService("LogService"):GetLogHistory() do
	if entry.messageType == Enum.MessageType.MessageError then table.insert(out, entry.message) end
end
return game:GetService("HttpService"):JSONEncode(out)`;
	const errors = [];
	for (const side of ["server", "client"]) {
		const text = await stage[side](code);
		const list = text.match(/\[[\s\S]*\]/);
		if (!list) throw new Error(`Could not read the ${side} log: ${text.slice(0, 300)}`);
		for (const message of JSON.parse(list[0])) errors.push(`${side}: ${message}`);
	}
	return [...new Set(errors)];
}

export async function play(args) {
	const { root, name } = openProject();
	const only = args.find((arg) => !arg.startsWith("-"));
	const files = listFiles(root, "play", /\.mjs$/).filter((file) => !only || basename(file, ".mjs") === only);
	if (files.length === 0) throw new Error(only ? `No play/${only}.mjs` : "No play/*.mjs files");
	const found = findStudio();
	if (!found || !existsSync(found.mcp)) throw new Error("Roblox Studio not found. Install it from https://create.roblox.com and log in.");
	const tools = await ensureTools();

	rmSync(join(root, OUT, "shots"), { recursive: true, force: true });
	rmSync(join(root, OUT, "results", "play.json"), { force: true });
	mkdirSync(join(root, OUT, "shots"), { recursive: true });
	// A separate copy in its own Studio window: windows you already have open are never touched.
	const place = `${name}-play-${Date.now()}.rbxl`;
	const placePath = join(root, OUT, place);
	const built = run(tools.rojo, ["build", "default.project.json", "-o", placePath], root);
	if (!built.ok) throw new Error(built.output);

	const scenarios = [];
	const shots = [];
	const mcp = new StudioMcp(found.mcp);
	let window;
	let startError;
	try {
		await mcp.start();
		console.log("Opening Studio");
		const awake = wakeDisplay();
		if (!awake.ok) console.log(`Could not wake the display: ${awake.output}`);
		window = spawn(found.studio, [placePath], { detached: true, stdio: "ignore" });
		window.on("error", (error) => (startError = error));
		window.unref();
		const studio_id = await waitForStudio(mcp, place);
		for (const file of files) {
			const scenario = basename(file, ".mjs");
			const log = [];
			console.log(`     --- ${scenario}`);
			let problems = [];
			const stage = createStage(mcp, studio_id, shots, scenario, log);
			try {
				const { default: script } = await import(pathToFileURL(file).href);
				await mcp.call("start_stop_play", { studio_id, is_start: true });
				await stage.waitFor("game loaded", async () => {
					try {
						return /true/.test(await stage.client(`return game:IsLoaded() and game.Players.LocalPlayer ~= nil`));
					} catch {
						return false; // the client is not running yet
					}
				}, 60);
				try {
					await script(stage);
				} catch (error) {
					problems.push(error.message);
				}
				problems.push(...(await gameErrors(stage)));
			} catch (error) {
				problems.push(error.message);
			}
			try {
				await mcp.call("start_stop_play", { studio_id, is_start: false });
			} catch (error) {
				problems.push(`Could not stop the playtest: ${error.message}`);
			}
			scenarios.push({ name: scenario, ok: problems.length === 0, log, problems });
			console.log(`${problems.length === 0 ? "ok  " : "FAIL"} ${scenario}`);
			for (const problem of problems) console.log(problem.replace(/^/gm, "     "));
		}
	} catch (error) {
		throw startError ?? error;
	} finally {
		mcp.close();
		if (args.includes("--keep")) {
			console.log(`Studio left open with ${place}`);
		} else {
			window?.kill();
			await sleep(1500);
			rmSync(placePath, { force: true, maxRetries: 10, retryDelay: 500 });
			rmSync(`${placePath}.lock`, { force: true });
		}
	}
	const ok = scenarios.every((scenario) => scenario.ok);
	saveResult(root, "play", { ok, scenarios, shots });
	return ok;
}
