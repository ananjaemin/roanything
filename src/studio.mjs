import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { StudioMcp } from "./mcp.mjs";
import { run } from "./project.mjs";
import { findStudio } from "./tools.mjs";

const WINDOWS = process.platform === "win32";
// Remembers the user's own device setting, in case we are killed before putting it back.
const OLD_DEVICE = join(homedir(), ".roanything", "old-device.json");
// Held by the one run that may use Studio on this computer. The others wait for it.
const LOCK = join(homedir(), ".roanything", "studio.lock");
const TURN_ON = `Studio opened, but its MCP server did not list it. In Roblox Studio:
  1. Log in.
  2. Open Assistant, then its settings, then MCP Servers, and turn on "Studio as MCP server".
  3. Turning that on may also turn on data sharing for prompts. Check that setting if you do not want it.
Then run this again.`;

function powershell(script) {
	return run("powershell.exe", ["-NoProfile", "-EncodedCommand", Buffer.from(script, "utf16le").toString("base64")], undefined, 60);
}

// Why Studio windows crashed since then, from Studio's own logs. A window that crashes says nothing to us.
export function crashes(since, folder = WINDOWS ? join(process.env.LOCALAPPDATA ?? "", "Roblox", "logs") : join(homedir(), "Library", "Logs", "Roblox")) {
	const reasons = new Set();
	try {
		for (const file of readdirSync(folder)) {
			if (!file.includes("_Studio_") || statSync(join(folder, file)).mtimeMs < since) continue;
			const reason = /RBXCRASH: (\S+)/.exec(readFileSync(join(folder, file), "utf8"))?.[1];
			if (reason) reasons.add(reason);
		}
	} catch {
		// No logs, no reason
	}
	return [...reasons];
}

// Studio draws nothing while the display is asleep, so screenshots and rendering would hang.
function wakeDisplay() {
	if (!WINDOWS) return run("/usr/bin/caffeinate", ["-u", "-t", "1"]);
	return powershell(`$m = Add-Type -PassThru -Name Mouse -Namespace Wake -MemberDefinition '[DllImport("user32.dll")] public static extern void mouse_event(uint f, int x, int y, uint d, System.UIntPtr e);'
$m::mouse_event(1, 1, 0, 0, [UIntPtr]::Zero); $m::mouse_event(1, -1, 0, 0, [UIntPtr]::Zero)`);
}

function running(pid) {
	try {
		process.kill(pid, 0);
		return true;
	} catch (error) {
		return error.code !== "ESRCH"; // EPERM: it runs, but belongs to somebody else
	}
}

// Creates the file, or returns false when somebody else has it.
function claim(file, text) {
	try {
		writeFileSync(file, text, { flag: "wx" });
		return true;
	} catch (error) {
		if (error.code === "EEXIST") return false;
		throw error;
	}
}

// Windows refuses to touch a file for a moment while another program reads or deletes it.
const busy = (error) => WINDOWS && ["EPERM", "EACCES", "EBUSY"].includes(error.code);

// Who has the lock, and whether it was left behind by a run that is gone. Nothing when there is no lock.
function readLock(file, graceMs, isAlive) {
	try {
		const text = readFileSync(file, "utf8");
		let holder;
		try {
			holder = JSON.parse(text);
		} catch {
			// half-written or broken
		}
		const pid = holder?.pid;
		if (Number.isInteger(pid) && pid > 0) return { holder, stale: !isAlive(pid) };
		return { stale: Date.now() - statSync(file).mtimeMs > graceMs };
	} catch (error) {
		if (error.code === "ENOENT") return;
		if (busy(error)) return { stale: false };
		throw error;
	}
}

// Deletes a lock that was left behind. Only one run at a time may do this, and it looks again first:
// otherwise a slow one could delete the new lock of a run that was faster.
function reap(file, graceMs, isAlive) {
	const reaper = `${file}.reap`;
	try {
		if (!claim(reaper, String(process.pid))) {
			// This takes milliseconds, so an old one is from a run that was killed. The next look tries again.
			if (Date.now() - statSync(reaper).mtimeMs > 10_000) rmSync(reaper, { force: true, maxRetries: 5, retryDelay: 50 });
			return false;
		}
		try {
			if (readLock(file, graceMs, isAlive)?.stale) rmSync(file, { force: true, maxRetries: 5, retryDelay: 50 });
		} finally {
			rmSync(reaper, { force: true, maxRetries: 5, retryDelay: 50 });
		}
		return true;
	} catch (error) {
		if (error.code === "ENOENT" || busy(error)) return false;
		throw error;
	}
}

// Waits until no other run uses Studio, however long that takes, and returns the function that lets the next one in.
export async function acquireStudioLock({ file = LOCK, label = "", pollMs = 1000, graceMs = 5000, isAlive = running, log = console.log, signal } = {}) {
	mkdirSync(dirname(file), { recursive: true });
	const token = randomUUID();
	const release = () => {
		try {
			if (JSON.parse(readFileSync(file, "utf8")).token !== token) return;
			rmSync(file, { force: true, maxRetries: 5, retryDelay: 50 });
		} catch {
			// Not ours any more. If it could not be deleted, the next run sees that we are gone.
		}
	};
	let told = false;
	let refused;
	for (;;) {
		signal?.throwIfAborted();
		try {
			if (claim(file, JSON.stringify({ pid: process.pid, token, label, startedAt: new Date().toISOString() }))) return release;
			refused = undefined;
		} catch (error) {
			refused ??= Date.now();
			if (!busy(error) || Date.now() - refused > graceMs) throw error;
		}
		const lock = readLock(file, graceMs, isAlive);
		if (lock?.stale && reap(file, graceMs, isAlive)) continue;
		if (lock?.holder && !lock.stale && !told) {
			told = true;
			log(`Waiting for Studio: ${lock.holder.label || "another run"} is using it (process ${lock.holder.pid}, ${file})`);
		}
		await sleep(pollMs, undefined, { signal });
	}
}

// Our own Studio process, with our own copy of the game. Windows that were already open are never touched.
export class Studio {
	#process;
	#place;
	#known = new Set();
	#token = `roanything-${process.pid}-${Date.now()}`;
	#closed = false;
	#server;
	#waiting = new AbortController();
	#release;

	constructor(place) {
		const found = findStudio();
		if (!found || !existsSync(found.mcp)) throw new Error("Roblox Studio not found. Install it from https://create.roblox.com and log in.");
		this.#place = place;
		this.program = found.studio;
		this.#server = found.mcp;
	}

	async #list() {
		return JSON.parse((await this.mcp.call("list_roblox_studios")).text).studios ?? [];
	}

	// Waits for its turn first. "keep" is for the window that is left when opening fails.
	async open(keep) {
		const release = await acquireStudioLock({ label: basename(this.#place), signal: this.#waiting.signal });
		if (this.#closed) {
			release();
			this.#waiting.signal.throwIfAborted();
		}
		this.#release = release;
		try {
			await this.#launch();
		} catch (error) {
			this.close(keep);
			throw error;
		}
	}

	async #launch() {
		// Not before our turn: all MCP servers on a computer share one connection
		this.mcp = new StudioMcp(this.#server);
		await this.mcp.start();
		const awake = wakeDisplay();
		if (!awake.ok) console.log(`Could not wake the display: ${awake.output}`);
		let failed;
		this.#process = spawn(this.program, [this.#place], { detached: true, stdio: "ignore" });
		this.#process.on("error", (error) => (failed = error));
		this.#process.unref();
		for (let second = 0; second < 120; second++) {
			if (failed) throw failed;
			this.edit = (await this.#list()).find((studio) => studio.file === basename(this.#place))?.id;
			if (this.edit) {
				if (existsSync(OLD_DEVICE)) this.oldDevice = JSON.parse(readFileSync(OLD_DEVICE, "utf8"));
				return;
			}
			await sleep(1000);
		}
		throw new Error(TURN_ON);
	}

	// Runs Luau and returns its value. Tables, numbers, strings and booleans arrive as real JavaScript values.
	async luau(id, side, code, seconds = 60) {
		const { text } = await this.mcp.call(
			"execute_luau",
			{
				studio_id: id,
				datamodel_type: side,
				timeout: seconds,
				code: `local ok, value = pcall(function()\n${code}\nend)
return "RESULT" .. game:GetService("HttpService"):JSONEncode({ ok = ok, value = if ok then value else tostring(value) })`,
			},
			seconds + 15,
		);
		const at = text.indexOf("RESULT{");
		if (at < 0) throw new Error(`Studio returned no result: ${text.slice(0, 500)}`);
		const result = JSON.parse(text.slice(at + 6));
		if (!result.ok) throw new Error(result.value);
		return result.value;
	}

	// Starts the game and returns the ids of the server and of each player's client.
	async start(players) {
		if (players === 1) {
			await this.mcp.call("start_stop_play", { studio_id: this.edit, is_start: true });
			await this.#until("the game to start", 60, () => this.#clientNumber(this.edit));
			return { server: this.edit, clients: [this.edit] };
		}
		this.#known = new Set((await this.#list()).map((studio) => studio.id));
		const session = { clients: [] };
		await this.luau(this.edit, "Edit", `task.spawn(function() game:GetService("StudioTestService"):ExecuteMultiplayerTestAsync(${players}, ${JSON.stringify(this.#token)}) end)`);
		await this.#waitForPlayers(session, players);
		return session;
	}

	async #waitForPlayers(session, players) {
		const start = Date.now();
		await this.#until(`${players} players to join`, 120, async () => {
			// Test windows have no file or name. The token tells ours from a test the user started.
			for (const { id, file, name } of await this.#list()) {
				if (this.#known.has(id) || file || name) continue;
				if (!session.server && (await this.#isOurServer(id))) session.server = id;
				else if (session.server) {
					const number = await this.#clientNumber(id, this.#token);
					if (number) session.clients[number - 1] = id;
				}
				if (session.server === id || session.clients.includes(id)) this.#known.add(id);
			}
			return session.server && session.clients.filter(Boolean).length === players;
		}).catch((error) => {
			const reasons = crashes(start);
			if (!reasons.length) throw error;
			const memory = reasons.includes("OutOfMemoryGraphics") ? " The computer is out of memory, often the paging file and not the graphics card. Every player is one more Studio window of about 3 GB: have fewer players at once, or close big programs." : "";
			throw new Error(`${error.message}. A Studio window crashed meanwhile: ${reasons.join(", ")}.${memory}`);
		});
		this.raise();
	}

	async addPlayer(session) {
		await this.luau(session.server, "Server", `game:GetService("StudioTestService"):AddPlayers(1)`);
		await this.#waitForPlayers(session, session.clients.length + 1);
	}

	async removePlayer(id) {
		// The window closes while it answers, so a lost answer is normal here.
		await this.luau(id, "Client", `task.defer(function() game:GetService("StudioTestService"):LeaveTest() end)`, 10).catch(() => {});
		await this.#until("the player to leave", 30, async () => !(await this.#list()).some((studio) => studio.id === id));
	}

	async expectOrientation(wanted) {
		const { x, y } = await this.luau(this.edit, "Client", "local size = workspace.CurrentCamera.ViewportSize return { x = size.X, y = size.Y }");
		if (wanted === (x > y ? "landscape" : "portrait")) return;
		throw new Error(`The game stayed at ${x}x${y} instead of turning to ${wanted}. Set StarterGui.ScreenOrientation to "Sensor" in default.project.json, or test only the direction the game supports.`);
	}

	async #clientNumber(id, token) {
		const ours = token ? `workspace:GetAttribute("RoAnythingTest") == ${JSON.stringify(token)}` : "true";
		try {
			const user = await this.luau(id, "Client", `return if game:IsLoaded() and game.Players.LocalPlayer and ${ours} then game.Players.LocalPlayer.UserId else nil`, 10);
			if (user === undefined || user === null) return 0;
			return user < 0 ? -user : 1; // multiplayer tests number the players -1, -2, ...
		} catch {
			return 0;
		}
	}

	async #isOurServer(id) {
		const token = JSON.stringify(this.#token);
		try {
			return await this.luau(id, "Server", `if game:GetService("StudioTestService"):GetTestArgs() ~= ${token} then return false end
workspace:SetAttribute("RoAnythingTest", ${token})
return true`, 10);
		} catch {
			return false;
		}
	}

	async #until(what, seconds, test) {
		const end = Date.now() + seconds * 1000;
		while (!(await test())) {
			if (Date.now() > end) throw new Error(`Waited ${seconds}s for ${what}`);
			await sleep(500);
		}
	}

	async stop({ server, clients }) {
		if (clients.length === 1 && server === this.edit) {
			await this.mcp.call("start_stop_play", { studio_id: this.edit, is_start: false });
			return;
		}
		// The server goes away while it answers, so a lost answer is normal here.
		await this.luau(server, "Server", `task.defer(function() game:GetService("StudioTestService"):EndTest("done") end)`, 10).catch(() => {});
		await this.#until("the test windows to close", 60, async () => {
			const open = new Set((await this.#list()).map((studio) => studio.id));
			return ![server, ...clients].some((id) => open.has(id));
		});
	}

	// Monitors and TVs cannot turn. That is only a problem when the script asked for a direction.
	async setDevice(device, orientation, asked) {
		const service = `game:GetService("StudioDeviceSimulatorService")`;
		this.oldDevice ??= await this.luau(this.edit, "Edit", `return ${service}:GetDeviceAsync()`);
		writeFileSync(OLD_DEVICE, JSON.stringify(this.oldDevice));
		await this.luau(this.edit, "Edit", `${service}:SetDeviceAsync(${JSON.stringify(device)})`);
		await this.luau(this.edit, "Edit", `
			local ok, why = pcall(function() ${service}:SetOrientationAsync(Enum.ScreenOrientation.${orientation}) end)
			if not ok and (${asked} or not string.find(tostring(why), "only be set on mobile", 1, true)) then error(why, 0) end`);
	}

	// The chosen device is a Studio setting that outlives our window, so it is put back.
	async restoreDevice() {
		if (this.oldDevice === undefined) return;
		await this.luau(this.edit, "Edit", `game:GetService("StudioDeviceSimulatorService"):SetDeviceAsync(${JSON.stringify(this.oldDevice)})`);
		this.oldDevice = undefined;
		rmSync(OLD_DEVICE, { force: true });
	}

	// The number of our Studio process. Studio may update itself while it opens, and then goes on as another process:
	// that one has our copy of the game in its command line.
	#pid() {
		// Only while it still runs: a finished process's number can belong to something else by now
		if (this.#process?.pid && this.#process.exitCode === null && this.#process.signalCode === null) return this.#process.pid;
		if (!WINDOWS || !this.#process?.pid) return;
		const place = basename(this.#place).replaceAll("'", "''");
		const { output } = powershell(`Get-CimInstance Win32_Process -Filter "Name='RobloxStudioBeta.exe'" | Where-Object { "$($_.CommandLine)".Contains('${place}') } | Sort-Object CreationDate | Select-Object -First 1 | ForEach-Object { "PID=$($_.ProcessId)" }`);
		return Number(/PID=(\d+)/.exec(output)?.[1]) || undefined;
	}

	// Covered windows stop drawing. Puts our windows on top, side by side.
	raise() {
		const pid = WINDOWS && this.#pid();
		if (!pid) return;
		powershell(`$w = Add-Type -PassThru -Name Win -Namespace Raise -MemberDefinition '[DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int w, int t, uint f); [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int c);'
Add-Type -AssemblyName System.Windows.Forms
$area = [Windows.Forms.Screen]::PrimaryScreen.WorkingArea
$ids = @(Get-CimInstance Win32_Process -Filter "ParentProcessId=${pid}" | ForEach-Object ProcessId)
$windows = @(Get-Process -Id $ids -ErrorAction SilentlyContinue | Where-Object MainWindowHandle | ForEach-Object MainWindowHandle)
if (-not $windows) { $windows = @((Get-Process -Id ${pid}).MainWindowHandle) }
$columns = [Math]::Ceiling([Math]::Sqrt($windows.Count)); $rows = [Math]::Ceiling($windows.Count / [Math]::Max(1, $columns))
for ($i = 0; $i -lt $windows.Count; $i++) {
  $wide = [int]($area.Width / $columns); $tall = [int]($area.Height / $rows)
  [void]$w::ShowWindow($windows[$i], 9)
  [void]$w::SetWindowPos($windows[$i], [IntPtr](-1), $area.X + ($i % $columns) * $wide, $area.Y + [Math]::Floor($i / $columns) * $tall, $wide, $tall, 0x10)
}`);
	}

	// Returns { data, end }: the picture in base64 and the ending for its file name.
	async capture(id, side, name, view) {
		const args = { studio_id: id, datamodel_type: side, capture_id: `ScreenCapture_${name}`, ...view };
		const take = () => this.mcp.call("screen_capture", args, 40);
		const { image } = await take().catch(() => {
			this.raise();
			return take();
		});
		if (!image) throw new Error("Studio returned no picture");
		return { data: image.data, end: image.mimeType === "image/png" ? "png" : "jpg" };
	}

	// Synchronous, so it also works while the program is being interrupted.
	close(keep) {
		if (this.#closed) return;
		this.#closed = true;
		this.#waiting.abort();
		try {
			this.#shut(keep);
		} finally {
			this.#release?.(); // last, so the next run does not meet our windows
		}
	}

	#shut(keep) {
		this.mcp?.close();
		if (keep) return;
		const pid = this.#pid();
		if (pid) {
			// Test servers and clients are child processes of our window
			if (WINDOWS) run("taskkill", ["/PID", String(pid), "/T", "/F"]);
			else {
				run("/usr/bin/pkill", ["-P", String(pid)]);
				this.#process.kill();
				// Studio takes a moment to end. Until we return, it stays in the process list as a zombie.
				run("/bin/sh", ["-c", `for i in $(seq 100); do case "$(ps -o stat= -p ${pid})" in ""|Z*) exit;; esac; sleep 0.1; done`]);
			}
		}
		for (const file of [this.#place, `${this.#place}.lock`]) {
			try {
				rmSync(file, { force: true, recursive: true, maxRetries: 20, retryDelay: 250 });
			} catch {
				console.log(`Could not delete ${file}`);
			}
		}
	}
}
