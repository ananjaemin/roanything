import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { OUT, PACKAGE } from "./project.mjs";

export const script = (name) => readFileSync(join(PACKAGE, "src", "luau", `${name}.luau`), "utf8");

function mustBeBoolean(value, what) {
	if (typeof value !== "boolean") {
		throw new Error(`"${what}" got ${JSON.stringify(value)}, not true or false. Return a comparison, such as value === 3.`);
	}
	return value;
}

// Everything a play/*.mjs file can do. Each action goes to the log, so a failure shows what led to it.
export function createStage(studio, session, scenario, shots) {
	const log = [];
	const act = (text) => {
		log.push(text);
		console.log(`     ${text}`);
	};
	const counts = { checks: 0 };
	const many = session.clients.length > 1;
	const gone = new Set();
	const found = { errors: [], warnings: [] };

	const collectLog = async (label, id, side) => {
		const log = await studio.luau(id, side, "local log = _G.roAnythingLog return { errors = log.errors, warnings = log.warnings }");
		for (const kind of ["errors", "warnings"]) found[kind].push(...log[kind].map((message) => `${label}: ${message}`));
	};

	const createPlayer = (id, number) => {
		const who = many ? `player ${number}: ` : "";
		const input = (tool, actions) => studio.mcp.call(tool, { studio_id: id, datamodel_type: "Client", actions });
		return {
			client: (code) => studio.luau(id, "Client", code),
			async click(instance_path) {
				act(`${who}click ${instance_path}`);
				// Studio clicks where an invisible button would be and calls it a success
				if (instance_path.startsWith("LocalPlayer.")) await studio.luau(id, "Client", `local PATH = ${JSON.stringify(instance_path)}\n${script("reach")}`);
				await input("user_mouse_input", [
					{ action: "moveTo", instance_path },
					{ action: "wait", wait_time_ms: 100 },
					{ action: "mouseButtonClick", mouse_button: "left" },
				]);
			},
			async tap(path, ms = 50) {
				act(`${who}tap ${path}${ms > 50 ? ` ${ms}ms` : ""}`);
				await studio.luau(id, "Client", `local PATH, MS = ${JSON.stringify(path)}, ${Number(ms)}\n${script("reach")}\n${script("tap")}`);
			},
			async key(key_code, ms = 100) {
				act(`${who}key ${key_code} ${ms}ms`);
				// Studio waits for 10 seconds at most in one step
				const waits = [];
				for (let left = ms; left > 0; left -= 10_000) waits.push({ action: "wait", wait_time_ms: Math.min(left, 10_000) });
				await input("user_keyboard_input", [
					{ action: "keyDown", key_code },
					...waits,
					{ action: "keyUp", key_code },
				]);
			},
			// Turns the view of a walking character, like moving the mouse
			async turn(right, up = 0) {
				act(`${who}turn ${right} right, ${up} up`);
				await studio.luau(id, "Client", `local camera = workspace.CurrentCamera
local pitch, yaw = camera.CFrame:ToOrientation()
pitch = math.clamp(pitch + math.rad(${Number(up)}), -1.3, 1.3)
camera.CFrame = CFrame.new(camera.CFrame.Position) * CFrame.fromOrientation(pitch, yaw - math.rad(${Number(right)}), 0)
task.wait(0.1)`);
			},
			async shot(name, { from, at } = {}) {
				if (Boolean(from) !== Boolean(at)) throw new Error("shot needs both from and at, each as [x, y, z]");
				const view = from && { camera_position: from, look_at_position: at };
				const number = shots.reduce((most, shot) => Math.max(most, parseInt(shot.file, 10)), 0) + 1;
				const image = await studio.capture(id, "Client", number, view);
				const title = `${scenario}: ${who}${name}`;
				const file = `${String(number).padStart(2, "0")}-${title.replace(/[^\p{L}\p{N}]+/gu, "-")}.${image.end}`;
				writeFileSync(join(OUT, "shots", file), Buffer.from(image.data, "base64"));
				shots.push({ name: title, file, scenario });
				act(`${who}screenshot ${file}`);
			},
			async checkLayout({ ignore = [] } = {}) {
				const found = await studio.luau(id, "Client", script("layout"));
				const problems = found.problems.filter((problem) => !ignore.some((name) => problem.startsWith(name)));
				if (found.buttons + found.texts === 0) throw new Error("checkLayout found no buttons or texts. Wait until the interface is on screen.");
				if (problems.length > 0) throw new Error(`Layout at ${found.width}x${found.height}:\n${problems.join("\n")}`);
				counts.checks++;
				act(`${who}ok: layout of ${found.buttons} buttons at ${found.width}x${found.height}`);
			},
			async attackRemotes({ skip = [] } = {}) {
				const names = skip.map((name) => `[${JSON.stringify(name)}] = true`).join(", ");
				await studio.luau(session.server, "Server", "_G.roAnythingLog.attacked = true");
				const { names: hit, failures } = await studio.luau(id, "Client", `local SKIP = { ${names} }\n${script("attack")}`, 300);
				if (hit.length === 0) throw new Error("attackRemotes found no remotes in ReplicatedStorage or Workspace");
				if (failures.length > 0) throw new Error(`The server failed on bad input:\n${[...new Set(failures)].join("\n")}`);
				act(`${who}sent broken and repeated input to ${hit.join(", ")}`);
			},
			async leave() {
				if (!many) throw new Error("leave() needs: export const players = 2");
				await sleep(500);
				await collectLog(`player ${number}`, id, "Client");
				await studio.removePlayer(id);
				gone.add(id);
				act(`player ${number} left`);
			},
		};
	};

	const players = session.clients.map((id, index) => createPlayer(id, index + 1));
	return {
		log,
		counts,
		api: {
			...players[0],
			player(number) {
				if (!players[number - 1]) throw new Error(`There is no player ${number}. Set: export const players = ${number};`);
				return players[number - 1];
			},
			async join() {
				if (!many) throw new Error("join() needs: export const players = 2");
				await studio.addPlayer(session);
				const number = session.clients.length;
				await studio.luau(session.clients[number - 1], "Client", script("log"));
				players.push(createPlayer(session.clients[number - 1], number));
				act(`player ${number} joined`);
				return players[number - 1];
			},
			server: (code) => studio.luau(session.server, "Server", code),
			wait: (seconds) => sleep(seconds * 1000),
			async waitFor(what, test, seconds = 10) {
				const end = Date.now() + seconds * 1000;
				while (!mustBeBoolean(await test(), what)) {
					if (Date.now() > end) throw new Error(`Waited ${seconds}s but never saw: ${what}`);
					await sleep(200);
				}
				counts.checks++;
				act(`saw: ${what}`);
			},
			expect(condition, what) {
				if (!mustBeBoolean(condition, what)) throw new Error(`Expected: ${what}`);
				counts.checks++;
				act(`ok: ${what}`);
			},
		},
		// What it looked like when the script failed, as lines of text. The pictures go to the others.
		async describeFailure() {
			const lines = [];
			for (const [index, id] of session.clients.entries()) {
				if (gone.has(id)) continue;
				const who = many ? `player ${index + 1}: ` : "";
				try {
					lines.push(...(await studio.luau(id, "Client", script("state"))).map((line) => who + line));
					await players[index].shot("when it failed");
				} catch (error) {
					lines.push(`${who}could not look at the game: ${error.message}`);
				}
			}
			return lines;
		},
		async watchLog() {
			await studio.luau(session.server, "Server", script("log"));
			for (const id of session.clients) await studio.luau(id, "Client", script("log"));
		},
		// Errors and warnings from the game itself, on every side
		async readLog() {
			await sleep(3000); // let errors from the last action arrive
			await collectLog("server", session.server, "Server");
			for (const [index, id] of session.clients.entries()) {
				if (gone.has(id)) continue;
				await collectLog(many ? `player ${index + 1}` : "client", id, "Client");
				await studio.luau(id, "Client", script("unfold")); // for the next playtest
			}
			return found;
		},
	};
}
